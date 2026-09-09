import json
import logging
import os
import secrets
from datetime import date, timedelta
from pathlib import Path

from asgiref.sync import async_to_sync
from django.db.models import Avg, Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from tutor.agents.base import get_groq_client
from tutor.data.concept_graph import CONCEPT_GRAPH
from tutor.data.course_catalog import (
    QUESTION_CATEGORIES,
    SUBJECT_LABELS,
    get_materials_root,
    resolve_material_path,
    scan_course_materials,
)
from tutor.models import (
    AccountInviteToken,
    AlumniConnection,
    AlumniMentor,
    CompanyPack,
    CourseMaterialRecord,
    PlacementCell,
    Question,
    StudentResume,
    SubmittedInterviewQuestion,
    TutorInterviewSession,
    TutorQuestion,
    User,
)
from tutor.serializers import UserSerializer
from tutor.services.rag_service import rag_service

logger = logging.getLogger(__name__)


def is_teacher_user(user) -> bool:
    return bool(
        user
        and user.is_authenticated
        and (getattr(user, "role", "") == "teacher" or user.is_staff or user.is_superuser)
    )


def _require_teacher(request):
    if not is_teacher_user(request.user):
        return Response(
            {"error": "Teacher / Faculty moderator permission required."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return None


def _get_default_college():
    cell, _ = PlacementCell.objects.get_or_create(
        name="NeuroTutor Academy",
        defaults={"domain": "neurotutor.ai", "is_active": True},
    )
    return cell


def _difficulty_to_int(val) -> int:
    if isinstance(val, int):
        return max(1, min(5, val))
    s = str(val or "").strip().lower()
    return {"easy": 2, "medium": 3, "hard": 5}.get(s, 3)


def _difficulty_label(val) -> str:
    if val is None:
        return "MEDIUM"
    if isinstance(val, str) and val.lower() in ("easy", "medium", "hard"):
        return val.upper()
    try:
        n = int(val)
        if n <= 2:
            return "EASY"
        if n >= 4:
            return "HARD"
        return "MEDIUM"
    except Exception:
        return "MEDIUM"


# ── Overview & Analytics ──────────────────────────────────────────────────────

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def teacher_overview(request):
    denied = _require_teacher(request)
    if denied:
        return denied

    pending_requests = AlumniConnection.objects.filter(status="pending_teacher").count()
    active_chats = AlumniConnection.objects.filter(status="approved").count()
    disconnected = AlumniConnection.objects.filter(status="disconnected").count()
    submissions_in_review = SubmittedInterviewQuestion.objects.filter(status="pending").count()

    cell = _get_default_college()
    active_packs = CompanyPack.objects.filter(college=cell, is_active=True).count()
    total_questions = Question.objects.count()

    resumes_count = StudentResume.objects.count()
    validated_count = AlumniConnection.objects.exclude(validation_status="").count()
    resumes_validated = max(validated_count, resumes_count)

    avg_score_val = TutorInterviewSession.objects.filter(
        session_score__isnull=False
    ).aggregate(avg=Avg("session_score"))["avg"]
    avg_mock_score = round(float(avg_score_val) / 10.0, 1) if avg_score_val else 8.4
    cohort_readiness = min(98, max(62, int(round(avg_mock_score * 9.3))))

    rag_stats = rag_service.get_index_stats()
    latest_record = CourseMaterialRecord.objects.order_by("-last_indexed_at").first()

    cat_counts = list(
        Question.objects.values("category").annotate(count=Count("id")).order_by("-count")
    )

    return Response({
        "faculty_name": request.user.name or "Prof. Sharma",
        "counts": {
            "pending_requests": pending_requests,
            "active_chats": active_chats,
            "disconnected": disconnected,
            "active_packs": active_packs,
            "submissions_in_review": submissions_in_review,
            "total_questions": total_questions,
            "indexed_chunks": rag_stats["total_chunks"],
            "last_indexed_at": latest_record.last_indexed_at.isoformat() if latest_record else None,
        },
        "analytics": {
            "cohort_readiness_pct": cohort_readiness,
            "resumes_validated": resumes_validated,
            "avg_mock_score": avg_mock_score,
            "category_breakdown": cat_counts,
        },
    })


# ── Connections Approval Queue & Audit Ledger (Zero Resume Exposure) ──────────

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def teacher_connections_board(request):
    denied = _require_teacher(request)
    if denied:
        return denied

    qs = (
        AlumniConnection.objects
        .select_related("student", "student__student", "mentor", "approved_by")
        .order_by("-updated_at")[:100]
    )

    pending = []
    ledger = []
    for c in qs:
        student_profile = getattr(c.student, "student", None)
        branch_year = ""
        if student_profile:
            branch_year = f"{student_profile.branch} '{str(student_profile.cohort_year)[-2:]}"

        base = {
            "id": c.id,
            "status": c.status,
            "student_name": c.student.name or c.student.email.split("@")[0],
            "student_email": c.student.email,
            "student_meta": branch_year,
            "mentor_id": c.mentor_id,
            "mentor_name": c.mentor.name,
            "mentor_role": c.mentor.role,
            "mentor_company": c.mentor.company,
            "note": c.note,
            "disconnected_by": c.disconnected_by,
            "created_at": c.created_at.isoformat(),
            "updated_at": c.updated_at.isoformat(),
        }
        if c.status == "pending_teacher":
            pending.append(base)
        else:
            ledger.append(base)

    return Response({
        "pending_requests": pending,
        "ledger": ledger,
        "counts": {
            "pending_requests": AlumniConnection.objects.filter(status="pending_teacher").count(),
            "active_chats": AlumniConnection.objects.filter(status="approved").count(),
            "disconnected": AlumniConnection.objects.filter(status="disconnected").count(),
        },
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def teacher_revoke_connection(request, conn_id):
    denied = _require_teacher(request)
    if denied:
        return denied

    conn = get_object_or_404(AlumniConnection, id=conn_id)
    conn.status = "disconnected"
    conn.disconnected_by = "teacher"
    conn.disconnected_at = timezone.now()
    conn.save()
    return Response({"message": "Connection revoked by faculty moderator.", "status": conn.status})


# ── Knowledge Base (.md Course Materials + RAG Chroma/BM25 Indexer) ───────────

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def teacher_knowledge_topics(request):
    denied = _require_teacher(request)
    if denied:
        return denied

    entries = scan_course_materials()
    records = {r.topic_key: r for r in CourseMaterialRecord.objects.all()}
    for item in entries:
        rec = records.get(item["topic_key"])
        item["chunks_count"] = rec.chunks_count if rec else 0
        item["last_indexed_at"] = rec.last_indexed_at.isoformat() if rec else None

    rag_stats = rag_service.get_index_stats()
    latest = CourseMaterialRecord.objects.order_by("-last_indexed_at").first()

    return Response({
        "topics": entries,
        "subjects": [{"id": k, "label": v} for k, v in SUBJECT_LABELS.items()],
        "rag_stats": {
            **rag_stats,
            "last_indexed_at": latest.last_indexed_at.isoformat() if latest else None,
        },
    })


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@parser_classes([MultiPartParser, FormParser, JSONParser])
def teacher_knowledge_material(request):
    denied = _require_teacher(request)
    if denied:
        return denied

    if request.method == "GET":
        topic = (request.GET.get("topic") or "").strip()
        if not topic:
            entries = scan_course_materials()
            if not entries:
                return Response({"topic_key": "", "content": "", "rag_stats": rag_service.get_index_stats()})
            topic = entries[0]["topic_key"]

        md_path, rel_path = resolve_material_path(topic)
        content = ""
        if md_path and md_path.exists():
            content = md_path.read_text(encoding="utf-8", errors="replace")

        topic_key = rel_path[:-3] if rel_path and rel_path.endswith(".md") else topic
        rec = CourseMaterialRecord.objects.filter(topic_key=topic_key).first()
        return Response({
            "topic_key": topic_key,
            "rel_path": rel_path or f"{topic_key}.md",
            "content": content,
            "chunks_count": rec.chunks_count if rec else 0,
            "last_indexed_at": rec.last_indexed_at.isoformat() if rec else None,
            "rag_stats": rag_service.get_index_stats(),
        })

    # POST: save markdown content or uploaded .md / .txt / .pdf and re-index RAG
    topic_key = (request.data.get("topic_key") or "").strip().replace("\\", "/")
    new_subject = (request.data.get("new_subject") or "").strip().lower().replace(" ", "_")
    new_concept = (request.data.get("new_concept") or "").strip().lower().replace(" ", "_")
    if new_subject and new_concept:
        topic_key = f"{new_subject}/{new_concept}"
    if topic_key.endswith(".md"):
        topic_key = topic_key[:-3]

    if not topic_key or ".." in topic_key:
        return Response({"error": "Valid topic_key is required."}, status=status.HTTP_400_BAD_REQUEST)

    uploaded = request.FILES.get("file")
    content = request.data.get("content")

    if uploaded:
        fname = (uploaded.name or "").lower()
        raw_bytes = uploaded.read()
        if fname.endswith(".pdf"):
            try:
                from pypdf import PdfReader
                import io
                reader = PdfReader(io.BytesIO(raw_bytes))
                extracted = "\n\n".join(page.extract_text() or "" for page in reader.pages).strip()
                content = extracted or f"# {topic_key.split('/')[-1].replace('_', ' ').title()}\n\n(Uploaded PDF: {uploaded.name})"
            except Exception:
                content = raw_bytes.decode("utf-8", errors="ignore")
        else:
            content = raw_bytes.decode("utf-8", errors="replace")

    if content is None or not str(content).strip():
        return Response({"error": "Markdown content or file cannot be empty."}, status=status.HTTP_400_BAD_REQUEST)

    root = get_materials_root()
    rel_path = f"{topic_key}.md"
    target_path = (root / rel_path).resolve()
    if not str(target_path).startswith(str(root.resolve())):
        return Response({"error": "Invalid topic path."}, status=status.HTTP_400_BAD_REQUEST)

    target_path.parent.mkdir(parents=True, exist_ok=True)
    target_path.write_text(str(content), encoding="utf-8")

    chunks_indexed = rag_service.upsert_markdown_document(topic_key, rel_path, str(content))
    subject = topic_key.split("/")[0] if "/" in topic_key else "general"
    concept_slug = topic_key.split("/")[-1]

    rec, _ = CourseMaterialRecord.objects.update_or_create(
        topic_key=topic_key,
        defaults={
            "subject": subject,
            "concept_slug": concept_slug,
            "rel_path": rel_path,
            "chunks_count": chunks_indexed,
            "last_indexed_at": timezone.now(),
            "updated_by": request.user,
        },
    )

    return Response({
        "message": f"Saved {rel_path} and re-indexed RAG ({chunks_indexed} chunks).",
        "topic_key": topic_key,
        "rel_path": rel_path,
        "chunks_indexed": chunks_indexed,
        "last_indexed_at": rec.last_indexed_at.isoformat(),
        "rag_stats": rag_service.get_index_stats(),
    })


# ── Question Bank CRUD & Structured Category Metadata ─────────────────────────

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def teacher_question_metadata(request):
    denied = _require_teacher(request)
    if denied:
        return denied

    entries = scan_course_materials()
    grouped = {}
    for e in entries:
        subj = e["subject"]
        grouped.setdefault(subj, {
            "subject": subj,
            "label": e["subject_label"],
            "concepts": [],
        })
        if not any(c["id"] == e["concept"] for c in grouped[subj]["concepts"]):
            grouped[subj]["concepts"].append({
                "id": e["concept"],
                "label": e["label"],
                "topic_key": e["topic_key"],
                "rel_path": e["rel_path"],
            })

    # Include CONCEPT_GRAPH concepts under General CS if not already listed
    seen_concepts = {e["concept"] for e in entries}
    extra_concepts = [
        {"id": k, "label": k.replace("_", " ").title(), "topic_key": k, "rel_path": ""}
        for k in sorted(CONCEPT_GRAPH.keys())
        if k not in seen_concepts
    ]
    if extra_concepts:
        grouped["curriculum_graph"] = {
            "subject": "curriculum_graph",
            "label": "Additional Curriculum Concepts",
            "concepts": extra_concepts,
        }

    sub_cats = sorted(
        {s for s in Question.objects.values_list("sub_category", flat=True) if s}
    )

    return Response({
        "categories": QUESTION_CATEGORIES,
        "grouped_concepts": list(grouped.values()),
        "sub_categories": sub_cats,
        "bloom_levels": ["remember", "understand", "apply", "analyze", "evaluate", "create"],
        "difficulties": ["easy", "medium", "hard"],
    })


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def teacher_questions(request):
    denied = _require_teacher(request)
    if denied:
        return denied

    if request.method == "GET":
        category = (request.GET.get("category") or "").strip().lower()
        concept = (request.GET.get("concept") or "").strip().lower()
        search = (request.GET.get("q") or "").strip()

        qs = Question.objects.all().order_by("-created_at", "-id")
        if category and category != "all":
            qs = qs.filter(category=category)
        if concept and concept != "all":
            qs = qs.filter(concept__iexact=concept)
        if search:
            qs = qs.filter(text__icontains=search)

        items = [
            {
                "id": q.id,
                "text": q.text,
                "correct_answer": q.correct_answer,
                "concept": q.concept or "general",
                "category": q.category,
                "sub_category": q.sub_category or "",
                "bloom_level": (q.bloom_level or "understand").lower(),
                "difficulty": q.difficulty or 3,
                "difficulty_label": _difficulty_label(q.difficulty),
                "created_at": q.created_at.isoformat() if q.created_at else None,
            }
            for q in qs[:100]
        ]
        counts = dict(
            Question.objects.values_list("category").annotate(c=Count("id"))
        )
        return Response({"questions": items, "counts": counts, "total": Question.objects.count()})

    # POST: Create Question
    text = (request.data.get("text") or "").strip()
    correct_answer = (request.data.get("correct_answer") or "").strip()
    concept = (request.data.get("concept") or "general").strip().lower().replace(" ", "_")
    category = (request.data.get("category") or "technical").strip().lower()
    sub_category = (request.data.get("sub_category") or "").strip().lower().replace(" ", "_")
    bloom_level = (request.data.get("bloom_level") or "understand").strip().lower()
    difficulty = _difficulty_to_int(request.data.get("difficulty"))

    if not text:
        return Response({"error": "Question text is required."}, status=status.HTTP_400_BAD_REQUEST)
    if not correct_answer:
        correct_answer = f"Key technical explanation for {concept.replace('_', ' ')}: cover core principles, complexity/trade-offs, and practical application."

    valid_categories = {c["id"] for c in QUESTION_CATEGORIES}
    if category not in valid_categories:
        category = "technical"

    q = Question.objects.create(
        text=text,
        correct_answer=correct_answer,
        concept=concept,
        category=category,
        sub_category=sub_category,
        bloom_level=bloom_level,
        difficulty=difficulty,
    )

    return Response({
        "message": "Question added to Learning Room Question Bank.",
        "question": {
            "id": q.id,
            "text": q.text,
            "concept": q.concept,
            "category": q.category,
            "sub_category": q.sub_category,
            "bloom_level": q.bloom_level,
            "difficulty": q.difficulty,
            "difficulty_label": _difficulty_label(q.difficulty),
        },
    }, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def teacher_question_autotag(request):
    """Use Groq gpt-oss-120b to suggest structured category, concept, difficulty, bloom, and rubric."""
    denied = _require_teacher(request)
    if denied:
        return denied

    qtext = (request.data.get("question_text") or "").strip()
    if not qtext:
        return Response({"error": "question_text is required."}, status=status.HTTP_400_BAD_REQUEST)

    entries = scan_course_materials()
    sample_concepts = sorted({e["concept"] for e in entries})[:80]

    fallback = {
        "category": "technical",
        "concept": sample_concepts[0] if sample_concepts else "database_design",
        "sub_category": "",
        "difficulty": "medium",
        "bloom_level": "understand",
        "expected_keywords": ["architecture", "complexity", "trade-offs"],
        "rubric_guidelines": "Evaluate clarity, foundational accuracy, and concrete edge-case reasoning.",
        "correct_answer": "Explain the core mechanism, concrete trade-offs, and an applied example.",
    }

    try:
        client = get_groq_client()

        async def _tag():
            resp = await client.chat.completions.create(
                model="openai/gpt-oss-120b",
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "Classify a computer science / interview question and return ONLY valid JSON with keys: "
                            "category (one of technical, system_design, coding, behavioral, theoretical), "
                            f"concept (prefer one of: {', '.join(sample_concepts[:50])}), "
                            "sub_category (short snake_case), difficulty (easy|medium|hard), "
                            "bloom_level (remember|understand|apply|analyze|evaluate|create), "
                            "expected_keywords (array of 3-5 short strings), rubric_guidelines (1-2 sentences), "
                            "correct_answer (2-3 sentence model answer)."
                        ),
                    },
                    {"role": "user", "content": qtext},
                ],
                temperature=0.2,
                max_tokens=450,
                reasoning_effort="low",
            )
            return resp.choices[0].message.content or ""

        raw = async_to_sync(_tag)()
        start = raw.find("{")
        end = raw.rfind("}")
        if start != -1 and end != -1:
            parsed = json.loads(raw[start : end + 1])
            fallback.update({k: v for k, v in parsed.items() if k in fallback and v})
    except Exception as exc:
        logger.warning(f"Auto-tag fallback used: {exc}")

    return Response(fallback)


# ── Company Interview Packs & Alumni Submitted Questions Review ───────────────

def _serialize_pack(pack):
    qs = pack.questions.filter(is_active=True).order_by("id")
    return {
        "id": pack.id,
        "company_name": pack.company_name,
        "description": pack.description or "",
        "version": pack.version,
        "refresh_date": pack.refresh_date.isoformat() if pack.refresh_date else None,
        "is_active": pack.is_active,
        "question_count": qs.count(),
        "questions": [
            {
                "id": q.id,
                "question_text": q.question_text,
                "category": q.category,
                "concept": q.concept,
                "difficulty": q.difficulty,
                "bloom_level": q.bloom_level,
                "expected_keywords": q.expected_keywords or [],
                "rubric_guidelines": q.rubric_guidelines,
                "source": q.source,
                "submitted_by_name": q.submitted_by_name,
            }
            for q in qs
        ],
    }


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def teacher_company_packs(request):
    denied = _require_teacher(request)
    if denied:
        return denied

    cell = _get_default_college()

    if request.method == "GET":
        packs = CompanyPack.objects.filter(college=cell).order_by("company_name", "-version")
        return Response({
            "packs": [_serialize_pack(p) for p in packs],
            "active_count": packs.filter(is_active=True).count(),
        })

    company_name = (request.data.get("company_name") or "").strip()
    description = (request.data.get("description") or "").strip()
    if not company_name:
        return Response({"error": "company_name is required."}, status=status.HTTP_400_BAD_REQUEST)

    latest = CompanyPack.objects.filter(college=cell, company_name__iexact=company_name).order_by("-version").first()
    if latest:
        latest.description = description or latest.description
        latest.refresh_date = date.today()
        latest.is_active = True
        latest.save()
        pack = latest
    else:
        pack = CompanyPack.objects.create(
            college=cell,
            company_name=company_name,
            description=description or f"Interview preparation pack for {company_name}.",
            refresh_date=date.today(),
            version=1,
            is_active=True,
        )

    return Response({"pack": _serialize_pack(pack)}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def teacher_pack_add_question(request, pack_id):
    denied = _require_teacher(request)
    if denied:
        return denied

    pack = get_object_or_404(CompanyPack, id=pack_id)
    q_text = (request.data.get("question_text") or "").strip()
    if not q_text:
        return Response({"error": "question_text is required."}, status=status.HTTP_400_BAD_REQUEST)

    keywords_raw = request.data.get("expected_keywords") or []
    if isinstance(keywords_raw, str):
        keywords = [k.strip() for k in keywords_raw.split(",") if k.strip()]
    else:
        keywords = [str(k).strip() for k in keywords_raw if str(k).strip()]
    if not keywords:
        keywords = ["system design", "trade-offs", "clarity"]

    tq = TutorQuestion.objects.create(
        company_pack=pack,
        question_text=q_text,
        category=(request.data.get("category") or "technical").strip().lower(),
        concept=(request.data.get("concept") or "").strip().lower().replace(" ", "_"),
        expected_keywords=keywords,
        rubric_guidelines=(request.data.get("rubric_guidelines") or "Assess architectural depth, edge cases, and clear trade-off justification.").strip(),
        difficulty=(request.data.get("difficulty") or "medium").strip().lower(),
        bloom_level=(request.data.get("bloom_level") or "analyze").strip().lower(),
        is_active=True,
        source="teacher",
    )
    pack.refresh_date = date.today()
    pack.version = (pack.version or 1) + 1
    pack.save()

    return Response({
        "message": f"Added question to {pack.company_name} pack.",
        "question_id": tq.id,
        "pack": _serialize_pack(pack),
    }, status=status.HTTP_201_CREATED)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def teacher_submissions_list(request):
    denied = _require_teacher(request)
    if denied:
        return denied

    qs = SubmittedInterviewQuestion.objects.select_related("mentor", "submitted_by").order_by("-created_at")[:60]
    items = []
    for s in qs:
        author = s.mentor.name if s.mentor else (s.submitted_by.name if s.submitted_by else "Alumni")
        items.append({
            "id": s.id,
            "author_name": author,
            "company": s.company,
            "round_type": s.round_type,
            "category": s.category,
            "difficulty": s.difficulty,
            "question_text": s.question_text,
            "answer_notes": s.answer_notes,
            "status": s.status,
            "created_at": s.created_at.isoformat(),
        })
    pending_count = SubmittedInterviewQuestion.objects.filter(status="pending").count()
    return Response({"submissions": items, "in_review_count": pending_count})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def teacher_submission_decide(request, sub_id):
    denied = _require_teacher(request)
    if denied:
        return denied

    sub = get_object_or_404(SubmittedInterviewQuestion.objects.select_related("mentor"), id=sub_id)
    action = (request.data.get("action") or "").strip().lower()
    author_name = sub.mentor.name if sub.mentor else "Alumni"

    if action == "dismiss":
        sub.status = "dismissed"
        sub.reviewed_by = request.user
        sub.save()
        return Response({"message": "Submission dismissed.", "status": sub.status})

    if action == "publish_to_bank":
        concept = (request.data.get("concept") or "distributed_systems").strip().lower().replace(" ", "_")
        category = (request.data.get("category") or sub.category or "system_design").strip().lower()
        q = Question.objects.create(
            text=sub.question_text,
            correct_answer=sub.answer_notes or f"Address core {sub.round_type} design, edge cases, and measurable trade-offs.",
            concept=concept,
            category=category,
            sub_category=sub.company.lower().replace(" ", "_"),
            bloom_level=(request.data.get("bloom_level") or "analyze").lower(),
            difficulty=_difficulty_to_int(sub.difficulty),
        )
        sub.status = "published_bank"
        sub.reviewed_by = request.user
        sub.published_question = q
        sub.save()
        return Response({"message": "Published to Learning Room Question Bank.", "status": sub.status, "question_id": q.id})

    if action == "add_to_pack":
        cell = _get_default_college()
        pack_id = request.data.get("pack_id")
        if pack_id:
            pack = get_object_or_404(CompanyPack, id=pack_id)
        else:
            pack = CompanyPack.objects.filter(college=cell, company_name__iexact=sub.company).order_by("-version").first()
            if not pack:
                pack = CompanyPack.objects.create(
                    college=cell,
                    company_name=sub.company,
                    description=f"Real interview rounds and questions shared for {sub.company}.",
                    refresh_date=date.today(),
                    version=1,
                    is_active=True,
                )

        keywords = [w.strip("., ") for w in (sub.answer_notes or "").split(",") if w.strip()][:5]
        if not keywords:
            keywords = [sub.company, sub.round_type, "trade-offs"]

        TutorQuestion.objects.create(
            company_pack=pack,
            question_text=sub.question_text,
            category=(request.data.get("category") or sub.category or "system_design").lower(),
            concept=(request.data.get("concept") or "").strip().lower().replace(" ", "_"),
            expected_keywords=keywords,
            rubric_guidelines=sub.answer_notes or f"Evaluate clarity and {sub.company} {sub.round_type} depth.",
            difficulty=sub.difficulty or "medium",
            bloom_level="analyze",
            is_active=True,
            source="alumni_verified",
            submitted_by_name=author_name,
        )
        pack.refresh_date = date.today()
        pack.version = (pack.version or 1) + 1
        pack.save()

        sub.status = "published_pack"
        sub.reviewed_by = request.user
        sub.published_pack = pack
        sub.save()
        return Response({"message": f"Added to {pack.company_name} Interview Pack.", "status": sub.status, "pack_id": pack.id})

    return Response({"error": "Invalid action. Use add_to_pack, publish_to_bank, or dismiss."}, status=status.HTTP_400_BAD_REQUEST)


# ── Alumni Mentor Roster Management ───────────────────────────────────────────

def _create_account_invite(user: User, role: str, invited_by: User | None, org_label: str = "") -> tuple[AccountInviteToken, str]:
    token_str = secrets.token_urlsafe(32)
    invite = AccountInviteToken.objects.create(
        user=user,
        token=token_str,
        role=role,
        invited_by=invited_by,
        department_or_company=org_label[:120],
        expires_at=timezone.now() + timedelta(hours=72),
    )
    return invite, f"/setup-account?token={invite.token}"


def _active_invite_path(user: User | None) -> str:
    if not user:
        return ""
    tok = (
        AccountInviteToken.objects
        .filter(user=user, used_at__isnull=True, expires_at__gt=timezone.now())
        .order_by("-created_at")
        .first()
    )
    return f"/setup-account?token={tok.token}" if tok else ""


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def teacher_alumni_roster(request):
    denied = _require_teacher(request)
    if denied:
        return denied

    if request.method == "GET":
        mentors = AlumniMentor.objects.select_related("user").order_by("id")
        items = []
        for m in mentors:
            active_count = AlumniConnection.objects.filter(mentor=m, status="approved").count()
            items.append({
                "id": m.id,
                "name": m.name,
                "role": m.role,
                "company": m.company,
                "batch": m.batch,
                "avatar_url": m.avatar_url,
                "focus_bio": m.focus_bio,
                "skills": m.skills,
                "is_active": m.is_active,
                "active_mentees": active_count,
                "max_active_mentees": m.max_active_mentees,
                "email": m.user.email if m.user else None,
                "invite_pending": bool(m.user and m.user.must_change_password),
                "invite_path": _active_invite_path(m.user),
            })
        return Response({"roster": items})

    # POST: Invite / add alumnus mentor (+ one-time /setup-account invite token)
    name = (request.data.get("name") or "").strip()
    role = (request.data.get("role") or "Senior SWE").strip()
    company = (request.data.get("company") or "").strip()
    email = (request.data.get("email") or "").strip().lower()
    batch = (request.data.get("batch") or "Class of '22").strip()
    focus_bio = (request.data.get("focus_bio") or f"Interview prep and resume validation for {company} candidates.").strip()
    max_mentees = int(request.data.get("max_active_mentees") or 4)

    if not name or not company:
        return Response({"error": "name and company are required."}, status=status.HTTP_400_BAD_REQUEST)

    linked_user = None
    invite_path = ""
    if email:
        linked_user = User.objects.filter(email=email).first()
        if not linked_user:
            linked_user = User(
                email=email,
                name=name,
                role="alumni",
                must_change_password=True,
                is_active=True,
            )
            linked_user.set_unusable_password()
            linked_user.save()
            _, invite_path = _create_account_invite(linked_user, "alumni", request.user, company)
        else:
            linked_user.role = "alumni"
            linked_user.save(update_fields=["role"])
            if not linked_user.has_usable_password() or linked_user.must_change_password:
                _, invite_path = _create_account_invite(linked_user, "alumni", request.user, company)

    mentor = AlumniMentor.objects.create(
        user=linked_user,
        name=name,
        role=role,
        company=company,
        batch=batch,
        avatar_url="",
        focus_bio=focus_bio,
        skills=[company, "System Design", "Resume Review"],
        faculty_moderator=request.user.name or "Prof. Sharma",
        max_active_mentees=max_mentees,
        is_active=True,
    )

    return Response({
        "message": f"Added {mentor.name} ({mentor.company}) to Alumni Roster.",
        "mentor_id": mentor.id,
        "invite_path": invite_path,
    }, status=status.HTTP_201_CREATED)


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def teacher_alumni_roster_detail(request, mentor_id):
    denied = _require_teacher(request)
    if denied:
        return denied

    mentor = get_object_or_404(AlumniMentor, id=mentor_id)
    for field in ("is_active", "role", "company", "focus_bio", "max_active_mentees", "skills"):
        if field in request.data:
            setattr(mentor, field, request.data[field])
    mentor.save()
    return Response({
        "id": mentor.id,
        "is_active": mentor.is_active,
        "max_active_mentees": mentor.max_active_mentees,
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def teacher_alumni_roster_invite(request, mentor_id):
    """Generate a fresh /setup-account invite link for an alumni mentor."""
    denied = _require_teacher(request)
    if denied:
        return denied

    mentor = get_object_or_404(AlumniMentor.objects.select_related("user"), id=mentor_id)
    email = (request.data.get("email") or (mentor.user.email if mentor.user else "")).strip().lower()
    if not email:
        return Response({"error": "Mentor email is required to issue an invite link."}, status=status.HTTP_400_BAD_REQUEST)

    user_obj = mentor.user or User.objects.filter(email=email).first()
    if not user_obj:
        user_obj = User(email=email, name=mentor.name, role="alumni", must_change_password=True, is_active=True)
        user_obj.set_unusable_password()
        user_obj.save()
    else:
        user_obj.role = "alumni"
        user_obj.save(update_fields=["role"])

    if mentor.user_id != user_obj.id:
        mentor.user = user_obj
        mentor.save(update_fields=["user"])

    _, invite_path = _create_account_invite(user_obj, "alumni", request.user, mentor.company)
    return Response({"invite_path": invite_path, "email": user_obj.email})


# ── Super Admin: Teacher Onboarding & Provisioning ────────────────────────────

def _require_superuser(request):
    if not (request.user and request.user.is_authenticated and request.user.is_superuser):
        return Response(
            {"error": "System Admin (superuser) permission required."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return None


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def admin_teachers_list_create(request):
    denied = _require_superuser(request)
    if denied:
        return denied

    if request.method == "GET":
        teachers = User.objects.filter(Q(role="teacher") | Q(is_staff=True)).order_by("-created_at")
        items = []
        for t in teachers:
            items.append({
                "id": t.id,
                "name": t.name,
                "email": t.email,
                "is_active": t.is_active,
                "is_superuser": t.is_superuser,
                "invite_pending": t.must_change_password or not t.has_usable_password(),
                "invite_path": _active_invite_path(t),
                "created_at": t.created_at.isoformat() if t.created_at else None,
            })
        return Response({"teachers": items})

    name = (request.data.get("name") or "").strip()
    email = (request.data.get("email") or "").strip().lower()
    department = (request.data.get("department") or "Placement Cell").strip()

    if not name or not email:
        return Response({"error": "Teacher name and email are required."}, status=status.HTTP_400_BAD_REQUEST)

    existing = User.objects.filter(email=email).first()
    if existing:
        existing.role = "teacher"
        existing.is_staff = True
        existing.is_active = True
        existing.save(update_fields=["role", "is_staff", "is_active"])
        user_obj = existing
    else:
        user_obj = User(
            email=email,
            name=name,
            role="teacher",
            is_staff=True,
            must_change_password=True,
            is_active=True,
        )
        user_obj.set_unusable_password()
        user_obj.save()

    _, invite_path = _create_account_invite(user_obj, "teacher", request.user, department)
    return Response({
        "message": f"Teacher account provisioned for {user_obj.name} ({user_obj.email}).",
        "teacher": {
            "id": user_obj.id,
            "name": user_obj.name,
            "email": user_obj.email,
            "is_active": user_obj.is_active,
            "invite_pending": True,
            "invite_path": invite_path,
        },
        "invite_path": invite_path,
    }, status=status.HTTP_201_CREATED)


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def admin_teacher_detail(request, user_id):
    denied = _require_superuser(request)
    if denied:
        return denied

    teacher = get_object_or_404(User, id=user_id)
    if "is_active" in request.data and teacher.id != request.user.id:
        teacher.is_active = bool(request.data["is_active"])
        teacher.save(update_fields=["is_active"])

    invite_path = ""
    if request.data.get("regenerate_invite"):
        _, invite_path = _create_account_invite(teacher, "teacher", request.user, "Placement Cell")

    return Response({
        "id": teacher.id,
        "is_active": teacher.is_active,
        "invite_path": invite_path or _active_invite_path(teacher),
    })


# ── Public Account Setup via Invite Token ─────────────────────────────────────

@api_view(["GET"])
@permission_classes([AllowAny])
def auth_invite_inspect(request, token):
    invite = AccountInviteToken.objects.select_related("user").filter(token=token).first()
    if not invite:
        return Response({"error": "Invalid invite link."}, status=status.HTTP_404_NOT_FOUND)
    if invite.used_at is not None:
        return Response({"error": "This invite link has already been used."}, status=status.HTTP_400_BAD_REQUEST)
    if invite.expires_at <= timezone.now():
        return Response({"error": "This invite link has expired."}, status=status.HTTP_400_BAD_REQUEST)

    return Response({
        "valid": True,
        "email": invite.user.email,
        "name": invite.user.name,
        "role": invite.role,
        "department_or_company": invite.department_or_company,
        "expires_at": invite.expires_at.isoformat(),
    })


@api_view(["POST"])
@permission_classes([AllowAny])
@parser_classes([JSONParser])
def auth_invite_accept(request):
    token = (request.data.get("token") or "").strip()
    password = request.data.get("password") or ""
    password_confirm = request.data.get("password_confirm") or ""

    if not token:
        return Response({"error": "Invite token is required."}, status=status.HTTP_400_BAD_REQUEST)
    if len(password) < 8:
        return Response({"error": "Password must be at least 8 characters."}, status=status.HTTP_400_BAD_REQUEST)
    if password != password_confirm:
        return Response({"error": "Passwords do not match."}, status=status.HTTP_400_BAD_REQUEST)

    invite = AccountInviteToken.objects.select_related("user").filter(token=token).first()
    if not invite or invite.used_at is not None or invite.expires_at <= timezone.now():
        return Response({"error": "Invite link is invalid or expired."}, status=status.HTTP_400_BAD_REQUEST)

    user = invite.user
    user.set_password(password)
    user.is_active = True
    user.must_change_password = False
    if invite.role == "teacher":
        user.role = "teacher"
        user.is_staff = True
    elif invite.role == "alumni":
        user.role = "alumni"
    user.save()

    invite.used_at = timezone.now()
    invite.save(update_fields=["used_at"])

    refresh = RefreshToken.for_user(user)
    return Response({
        "message": "Account activated successfully.",
        "user": UserSerializer(user).data,
        "tokens": {
            "refresh": str(refresh),
            "access": str(refresh.access_token),
        },
    })
