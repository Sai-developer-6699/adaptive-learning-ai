import logging
import os
from django.conf import settings
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from tutor.agents.base import get_groq_client
from asgiref.sync import async_to_sync
from .models import (
    AlumniMentor,
    StudentResume,
    AlumniConnection,
    AlumniMessage,
    SubmittedInterviewQuestion,
)

logger = logging.getLogger(__name__)

DEFAULT_MENTORS = [
    {
        "name": "Priya Nair",
        "role": "Senior SWE",
        "company": "Stripe",
        "batch": "Class of '22",
        "avatar_url": "",
        "focus_bio": "Tips for cracking backend system design rounds and validating resume impact metrics.",
        "skills": ["Stripe", "System Design", "SQL", "Backend", "Distributed Systems"],
        "faculty_moderator": "Prof. Sharma",
    },
    {
        "name": "Rohan Mehta",
        "role": "Staff Engineer",
        "company": "Datadog",
        "batch": "Class of '20",
        "avatar_url": "",
        "focus_bio": "Debugging interview tips and resume bullet validation for systems and observability roles.",
        "skills": ["Datadog", "Systems", "Go", "Observability", "Performance"],
        "faculty_moderator": "Prof. Sharma",
    },
    {
        "name": "Ananya Rao",
        "role": "Product Engineer",
        "company": "Figma",
        "batch": "Class of '23",
        "avatar_url": "",
        "focus_bio": "Frontend interview prep, UI state machine tips, and portfolio/resume review for new grad roles.",
        "skills": ["Figma", "React", "TypeScript", "Frontend", "State Machines"],
        "faculty_moderator": "Prof. Sharma",
    },
    {
        "name": "Vikram Sethi",
        "role": "Backend SWE",
        "company": "Linear",
        "batch": "Class of '21",
        "avatar_url": "",
        "focus_bio": "Concise technical communication tips, API design feedback, and resume validation for backend candidates.",
        "skills": ["Linear", "API Design", "PostgreSQL", "Node.js", "GraphQL"],
        "faculty_moderator": "Prof. Sharma",
    },
    {
        "name": "Arjun Kapoor",
        "role": "Senior SDE",
        "company": "Google",
        "batch": "Class of '19",
        "avatar_url": "",
        "focus_bio": "DSA problem-solving cadence, coding round clarity, and resume project framing for FAANG.",
        "skills": ["Google", "Algorithms", "Python", "C++", "Distributed Systems"],
        "faculty_moderator": "Prof. Sharma",
    },
]


def _ensure_mentors_seeded():
    if not AlumniMentor.objects.exists():
        AlumniMentor.objects.bulk_create([AlumniMentor(**m) for m in DEFAULT_MENTORS])


def _serialize_resume(resume_obj):
    if not resume_obj:
        return None
    file_url = ""
    try:
        file_url = resume_obj.file.url if resume_obj.file else ""
    except Exception:
        file_url = ""
    return {
        "original_filename": resume_obj.original_filename,
        "file_url": file_url,
        "updated_at": resume_obj.updated_at.isoformat() if resume_obj.updated_at else None,
        "has_text": bool(resume_obj.extracted_text),
    }


def _extract_resume_text(uploaded_file) -> str:
    """Best-effort lightweight text extraction for contextual mentor feedback."""
    name = (uploaded_file.name or "").lower()
    try:
        uploaded_file.seek(0)
        raw = uploaded_file.read()
        uploaded_file.seek(0)
        if name.endswith(".txt"):
            return raw.decode("utf-8", errors="ignore")[:4000]
        if name.endswith(".pdf"):
            try:
                import io
                import pypdf
                reader = pypdf.PdfReader(io.BytesIO(raw))
                pages = [p.extract_text() or "" for p in reader.pages[:4]]
                return "\n".join(pages).strip()[:4000]
            except Exception:
                return ""
    except Exception:
        pass
    return ""


def _serialize_connection(conn, resume_obj=None):
    if not conn:
        return None
    approver_name = ""
    if conn.approved_by:
        approver_name = conn.approved_by.name or conn.approved_by.email.split("@")[0]
    elif conn.status == "approved":
        approver_name = conn.mentor.faculty_moderator
    return {
        "id": conn.id,
        "status": conn.status,
        "approved_by_name": approver_name or conn.mentor.faculty_moderator,
        "disconnected_by": conn.disconnected_by,
        "validation_status": conn.validation_status,
        "created_at": conn.created_at.isoformat(),
        "updated_at": conn.updated_at.isoformat(),
        "attached_resume": _serialize_resume(resume_obj),
    }


def _is_teacher(user) -> bool:
    return bool(
        user
        and user.is_authenticated
        and (getattr(user, "role", "") == "teacher" or user.is_staff or user.is_superuser)
    )


def _get_or_link_mentor_for_user(user):
    _ensure_mentors_seeded()
    mentor = AlumniMentor.objects.filter(user=user).first()
    if mentor:
        return mentor
    # Match by name if pre-seeded, or create a mentor profile for an alumni role user
    by_name = AlumniMentor.objects.filter(user__isnull=True, name__iexact=(user.name or "")).first()
    if by_name:
        by_name.user = user
        by_name.save(update_fields=["user"])
        return by_name
    if getattr(user, "role", "") == "alumni":
        return AlumniMentor.objects.create(
            user=user,
            name=user.name or user.email.split("@")[0],
            role="Senior Software Engineer",
            company="Tech Partner",
            batch="Class of '22",
            avatar_url="",
            focus_bio="Helping students validate resumes and prepare for technical interviews.",
            skills=["System Design", "Backend", "Resume Review"],
            faculty_moderator="Prof. Sharma",
            max_active_mentees=4,
            is_active=True,
        )
    return None


def _generate_alumni_reply(conn: AlumniConnection, student_message: str, resume_obj) -> str:
    """Generate a concise, realistic alumnus reply referencing the student's resume directly."""
    mentor = conn.mentor
    student_first = (conn.student.name or conn.student.email.split("@")[0]).split()[0]
    resume_note = (
        f"Student's attached resume file: {resume_obj.original_filename}."
        if resume_obj
        else "Student has not uploaded a resume file yet."
    )
    resume_excerpt = (
        f"\nResume excerpt:\n{resume_obj.extracted_text[:1200]}"
        if resume_obj and resume_obj.extracted_text
        else ""
    )

    history = list(conn.messages.order_by("-created_at", "-id")[:6])[::-1]
    history_text = "\n".join(
        f"{'Student' if m.sender_role == 'student' else mentor.name}: {m.body}"
        for m in history
    )

    prompt = (
        f"You are {mentor.name}, {mentor.role} at {mentor.company} ({mentor.batch}). "
        f"You are chatting directly with {student_first}, a student who was approved by {mentor.faculty_moderator} "
        f"to connect with you for interview-cracking tips and resume validation.\n"
        f"{resume_note}{resume_excerpt}\n\n"
        f"Recent conversation:\n{history_text}\n\n"
        f"Reply concisely in 2-4 practical sentences as {mentor.name}. Give actionable interview tips "
        f"for {mentor.company}/your domain or specific resume validation feedback. Do not use markdown headers."
    )

    try:
        client = get_groq_client()

        async def _call():
            resp = await client.chat.completions.create(
                model="openai/gpt-oss-120b",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.5,
                max_tokens=320,
                reasoning_effort="low",
                timeout=12,
            )
            return (resp.choices[0].message.content or "").strip()

        reply = async_to_sync(_call)()
        if reply:
            return reply
    except Exception as exc:
        logger.warning(f"Alumni AI reply failed, using fallback: {exc}")

    if resume_obj:
        return (
            f"Thanks {student_first}! Looking at your attached resume ({resume_obj.original_filename}), "
            f"make sure each project bullet quantifies latency, scale, or user impact before your {mentor.company} round. "
            f"For {mentor.role} interviews, practice explaining your architecture trade-offs clearly in 2 minutes."
        )
    return (
        f"Great question, {student_first}! For {mentor.company} {mentor.role} interviews, "
        f"focus on clear problem framing and measurable trade-offs. Feel free to upload your latest resume so I can validate your bullets directly."
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def alumni_directory(request):
    """List alumni mentors, student's connections, and student's current resume."""
    _ensure_mentors_seeded()
    mentors = list(AlumniMentor.objects.filter(is_active=True).order_by("id"))
    conns = {
        c.mentor_id: c
        for c in AlumniConnection.objects.filter(student=request.user).select_related("approved_by", "mentor")
    }
    resume_obj = StudentResume.objects.filter(user=request.user).first()

    from django.db.models import Count

    active_counts_by_mentor = dict(
        AlumniConnection.objects
        .filter(status="approved")
        .values_list("mentor_id")
        .annotate(c=Count("id"))
    )

    items = []
    active_count = 0
    pending_count = 0
    past_count = 0

    for m in mentors:
        conn = conns.get(m.id)
        conn_status = conn.status if conn else "available"
        if conn_status == "approved":
            active_count += 1
        elif conn_status == "pending_teacher":
            pending_count += 1
        elif conn_status in ("disconnected", "rejected"):
            past_count += 1

        slots_used = active_counts_by_mentor.get(m.id, 0)
        max_slots = m.max_active_mentees or 4
        is_full = slots_used >= max_slots

        # UI treats rejected/cancelled/disconnected as available to reconnect
        display_status = conn_status if conn_status in ("approved", "pending_teacher") else "available"

        last_msg = None
        if conn and conn_status in ("approved", "disconnected"):
            msg = conn.messages.order_by("-created_at", "-id").first()
            if msg:
                last_msg = {
                    "sender_role": msg.sender_role,
                    "sender_name": msg.sender_name,
                    "body": msg.body,
                    "created_at": msg.created_at.isoformat(),
                }

        items.append({
            "id": m.id,
            "name": m.name,
            "role": m.role,
            "company": m.company,
            "batch": m.batch,
            "avatar_url": m.avatar_url,
            "focus_bio": m.focus_bio,
            "skills": m.skills,
            "faculty_moderator": m.faculty_moderator,
            "slots_used": slots_used,
            "max_active_mentees": max_slots,
            "is_full": is_full,
            "connection_status": display_status,
            "raw_status": conn_status,
            "connection": _serialize_connection(conn, resume_obj) if conn else None,
            "last_message": last_msg,
        })

    return Response({
        "mentors": items,
        "counts": {
            "all": len(items),
            "active_chat": active_count,
            "pending_teacher": pending_count,
            "past_chat": past_count,
        },
        "resume": _serialize_resume(resume_obj),
        "faculty_moderator": "Prof. Sharma",
    })


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@parser_classes([MultiPartParser, FormParser])
def alumni_resume(request):
    """Get or upload/update the student's resume (directly visible to connected alumni)."""
    if request.method == "GET":
        resume_obj = StudentResume.objects.filter(user=request.user).first()
        return Response({"resume": _serialize_resume(resume_obj)})

    uploaded = request.FILES.get("file") or request.FILES.get("resume")
    if not uploaded:
        return Response({"error": "No resume file provided."}, status=status.HTTP_400_BAD_REQUEST)

    ext = os.path.splitext(uploaded.name)[1].lower()
    if ext not in (".pdf", ".doc", ".docx", ".txt"):
        return Response(
            {"error": "Unsupported file type. Upload PDF, DOC, DOCX, or TXT."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if uploaded.size > 5 * 1024 * 1024:
        return Response({"error": "Resume must be under 5MB."}, status=status.HTTP_400_BAD_REQUEST)

    extracted = _extract_resume_text(uploaded)
    resume_obj, _ = StudentResume.objects.get_or_create(
        user=request.user,
        defaults={
            "file": uploaded,
            "original_filename": uploaded.name,
            "extracted_text": extracted,
        },
    )
    if resume_obj.file and resume_obj.original_filename:
        # Delete old file if replacing
        try:
            old_path = resume_obj.file.path
            if os.path.exists(old_path) and resume_obj.file.name != uploaded.name:
                os.remove(old_path)
        except Exception:
            pass
    resume_obj.file = uploaded
    resume_obj.original_filename = uploaded.name
    resume_obj.extracted_text = extracted
    resume_obj.save()

    return Response({
        "message": "Resume updated. Connected alumni can view your latest resume directly.",
        "resume": _serialize_resume(resume_obj),
    }, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def alumni_connect(request):
    """Student requests connection with an alumnus -> launches pending_teacher request."""
    _ensure_mentors_seeded()
    mentor_id = request.data.get("mentor_id")
    note = (request.data.get("note") or "").strip()
    if not mentor_id:
        return Response({"error": "mentor_id is required."}, status=status.HTTP_400_BAD_REQUEST)

    mentor = get_object_or_404(AlumniMentor, id=mentor_id, is_active=True)

    active_slots = AlumniConnection.objects.filter(mentor=mentor, status="approved").count()
    max_slots = mentor.max_active_mentees or 4
    if active_slots >= max_slots:
        return Response(
            {
                "error": (
                    f"{mentor.name} is currently at full mentoring capacity ({active_slots}/{max_slots} active students). "
                    "Please wait until a chat disconnects or pick another alumnus."
                )
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    conn, created = AlumniConnection.objects.get_or_create(
        student=request.user,
        mentor=mentor,
        defaults={"status": "pending_teacher", "note": note},
    )

    if not created:
        if conn.status == "approved":
            return Response(
                {"error": "Connection is already approved.", "connection_id": conn.id},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if conn.status == "pending_teacher":
            return Response(
                {"error": "Request is already pending teacher approval.", "connection_id": conn.id},
                status=status.HTTP_400_BAD_REQUEST,
            )
        conn.status = "pending_teacher"
        conn.note = note
        conn.approved_by = None
        conn.approved_at = None
        conn.disconnected_by = ""
        conn.disconnected_at = None
        conn.save()

    resume_obj = StudentResume.objects.filter(user=request.user).first()
    return Response({
        "message": f"Request sent to {mentor.faculty_moderator} for approval.",
        "connection": _serialize_connection(conn, resume_obj),
    }, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def alumni_cancel_request(request, conn_id):
    """Student cancels a pending teacher-approval request."""
    conn = get_object_or_404(AlumniConnection, id=conn_id, student=request.user)
    if conn.status != "pending_teacher":
        return Response({"error": "Only pending requests can be cancelled."}, status=status.HTTP_400_BAD_REQUEST)

    conn.status = "cancelled"
    conn.save()
    return Response({"message": "Request cancelled.", "status": conn.status})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def alumni_disconnect(request, conn_id):
    """Either student, linked alumnus, or teacher can disconnect an active connection anytime."""
    conn = get_object_or_404(AlumniConnection.objects.select_related("mentor"), id=conn_id)
    is_student_owner = conn.student_id == request.user.id
    is_mentor_owner = conn.mentor.user_id == request.user.id
    if not (is_student_owner or is_mentor_owner or _is_teacher(request.user)):
        return Response({"error": "Not authorized to disconnect this chat."}, status=status.HTTP_403_FORBIDDEN)

    if conn.status not in ("approved", "pending_teacher"):
        return Response({"error": "Connection is not active."}, status=status.HTTP_400_BAD_REQUEST)

    actor = (request.data.get("by") or "").strip().lower()
    if actor not in ("student", "alumni", "teacher"):
        if is_mentor_owner or (_is_teacher(request.user) and not is_student_owner):
            actor = "alumni" if is_mentor_owner else "teacher"
        else:
            actor = "student"

    conn.status = "disconnected"
    conn.disconnected_by = actor
    conn.disconnected_at = timezone.now()
    conn.save()

    return Response({
        "message": f"Disconnected by {actor}. Chat is now closed.",
        "status": conn.status,
        "disconnected_by": conn.disconnected_by,
    })


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@parser_classes([JSONParser])
def alumni_connection_messages(request, conn_id):
    """Read or send direct chat messages (only when approved). Always includes latest attached resume."""
    conn = get_object_or_404(
        AlumniConnection.objects.select_related("mentor", "student", "approved_by"),
        id=conn_id,
    )
    is_student_owner = conn.student_id == request.user.id
    is_mentor_owner = conn.mentor.user_id == request.user.id
    if not (is_student_owner or is_mentor_owner or _is_teacher(request.user)):
        return Response({"error": "Not authorized to access this conversation."}, status=status.HTTP_403_FORBIDDEN)

    resume_obj = StudentResume.objects.filter(user=conn.student).first()

    if request.method == "GET":
        if is_mentor_owner:
            conn.alumni_last_read_at = timezone.now()
            conn.save(update_fields=["alumni_last_read_at"])
        elif is_student_owner:
            conn.student_last_read_at = timezone.now()
            conn.save(update_fields=["student_last_read_at"])

        msgs = [
            {
                "id": m.id,
                "sender_role": m.sender_role,
                "sender_name": m.sender_name,
                "body": m.body,
                "created_at": m.created_at.isoformat(),
            }
            for m in conn.messages.order_by("created_at", "id")
        ]
        return Response({
            "connection": _serialize_connection(conn, resume_obj),
            "attached_resume": _serialize_resume(resume_obj),
            "messages": msgs,
        })

    if conn.status != "approved":
        return Response(
            {"error": "Chat is only available when the connection is approved by the teacher."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    body = (request.data.get("body") or "").strip()
    if not body:
        return Response({"error": "Message body is required."}, status=status.HTTP_400_BAD_REQUEST)

    requested_role = (request.data.get("sender_role") or "").strip().lower()
    if is_mentor_owner and not is_student_owner:
        sender_role = "alumni"
    elif requested_role == "alumni" and _is_teacher(request.user):
        sender_role = "alumni"
    else:
        sender_role = "student"

    sender_name = (
        conn.mentor.name
        if sender_role == "alumni"
        else (conn.student.name or conn.student.email.split("@")[0])
    )

    msg = AlumniMessage.objects.create(
        connection=conn,
        sender_role=sender_role,
        sender_name=sender_name,
        body=body,
    )
    if sender_role == "alumni":
        conn.alumni_last_read_at = timezone.now()
        conn.save(update_fields=["alumni_last_read_at"])
    else:
        conn.student_last_read_at = timezone.now()
        conn.save(update_fields=["student_last_read_at"])

    created = [msg]

    # Auto-reply only for demo mentors not yet backed by a real logged-in alumni user
    should_autoreply = (
        sender_role == "student"
        and conn.mentor.user_id is None
        and request.data.get("auto_reply", True)
    )
    if should_autoreply:
        reply_text = _generate_alumni_reply(conn, body, resume_obj)
        alumni_msg = AlumniMessage.objects.create(
            connection=conn,
            sender_role="alumni",
            sender_name=conn.mentor.name,
            body=reply_text,
        )
        created.append(alumni_msg)

    return Response({
        "messages": [
            {
                "id": m.id,
                "sender_role": m.sender_role,
                "sender_name": m.sender_name,
                "body": m.body,
                "created_at": m.created_at.isoformat(),
            }
            for m in created
        ],
        "attached_resume": _serialize_resume(resume_obj),
    }, status=status.HTTP_201_CREATED)


# ── Intermediate Teacher Approval Queue (Teacher / Faculty Only) ──────────────

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def teacher_connection_requests(request):
    """Faculty moderator views pending/approved student-alumni connection requests (without sharing resumes)."""
    if not _is_teacher(request.user):
        return Response({"detail": "Teacher permission required."}, status=status.HTTP_403_FORBIDDEN)
    qs = (
        AlumniConnection.objects
        .select_related("student", "mentor", "approved_by")
        .order_by("-created_at")[:50]
    )
    items = []
    for c in qs:
        items.append({
            "id": c.id,
            "status": c.status,
            "student_name": c.student.name or c.student.email.split("@")[0],
            "student_email": c.student.email,
            "mentor_id": c.mentor_id,
            "mentor_name": c.mentor.name,
            "mentor_company": c.mentor.company,
            "mentor_role": c.mentor.role,
            "note": c.note,
            "created_at": c.created_at.isoformat(),
        })
    return Response({"requests": items})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def teacher_approve_request(request, conn_id):
    """Intermediate teacher approves connection -> unlocks direct student-alumni chat."""
    if not _is_teacher(request.user):
        return Response({"detail": "Teacher permission required."}, status=status.HTTP_403_FORBIDDEN)
    conn = get_object_or_404(AlumniConnection.objects.select_related("student", "mentor"), id=conn_id)

    if conn.status != "approved":
        active_slots = AlumniConnection.objects.filter(mentor=conn.mentor, status="approved").count()
        max_slots = conn.mentor.max_active_mentees or 4
        if active_slots >= max_slots:
            return Response(
                {
                    "error": (
                        f"Cannot approve: {conn.mentor.name} already has {active_slots}/{max_slots} active mentees. "
                        "Wait for an existing connection to disconnect or increase their cap in Alumni Roster."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

    conn.status = "approved"
    conn.approved_by = request.user
    conn.approved_at = timezone.now()
    conn.disconnected_by = ""
    conn.disconnected_at = None
    conn.save()

    # Seed initial mentor greeting if chat has no messages yet
    if not conn.messages.exists():
        student_first = (conn.student.name or conn.student.email.split("@")[0]).split()[0]
        resume_obj = StudentResume.objects.filter(user=conn.student).first()
        if resume_obj:
            intro = (
                f"Hi {student_first}! I reviewed your attached resume ({resume_obj.original_filename}). "
                f"Ask me anything about cracking {conn.mentor.company} {conn.mentor.role} interviews or validating your resume bullets."
            )
        else:
            intro = (
                f"Hi {student_first}! Glad to connect. Upload your resume anytime so I can validate it directly, "
                f"and let me know what {conn.mentor.company} interview rounds you are preparing for."
            )
        AlumniMessage.objects.create(
            connection=conn,
            sender_role="alumni",
            sender_name=conn.mentor.name,
            body=intro,
        )

    approver_name = request.user.name or request.user.email.split("@")[0]
    return Response({
        "message": f"Approved connection between {conn.student.email} and {conn.mentor.name}.",
        "status": conn.status,
        "approved_by_name": approver_name,
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def teacher_reject_request(request, conn_id):
    """Intermediate teacher declines a pending connection request."""
    if not _is_teacher(request.user):
        return Response({"detail": "Teacher permission required."}, status=status.HTTP_403_FORBIDDEN)
    conn = get_object_or_404(AlumniConnection, id=conn_id)
    conn.status = "rejected"
    conn.approved_by = request.user
    conn.save()
    return Response({"message": "Request declined.", "status": conn.status})


# ── Alumni Mentor Portal Endpoints ────────────────────────────────────────────

def _relative_age(dt) -> str:
    if not dt:
        return ""
    diff = timezone.now() - dt
    mins = max(1, int(diff.total_seconds() // 60))
    if mins < 60:
        return f"{mins}m ago"
    hrs = mins // 60
    if hrs < 24:
        return f"{hrs}h ago"
    return f"{hrs // 24}d ago"


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
@parser_classes([JSONParser])
def mentor_dashboard(request):
    """Alumni portal workspace: mentor profile, active/past student chats, unread counts."""
    mentor = _get_or_link_mentor_for_user(request.user)
    if not mentor:
        return Response({"error": "Alumni mentor profile not found for this account."}, status=status.HTTP_403_FORBIDDEN)

    if request.method == "PATCH":
        for field in ("role", "company", "batch", "focus_bio", "skills", "is_active", "max_active_mentees"):
            if field in request.data:
                setattr(mentor, field, request.data[field])
        mentor.save()

    conns = (
        AlumniConnection.objects
        .filter(mentor=mentor)
        .select_related("student", "approved_by")
        .order_by("-updated_at")
    )

    active_chats = []
    past_chats = []
    total_unread = 0

    for c in conns:
        resume_obj = StudentResume.objects.filter(user=c.student).first()
        unread_qs = c.messages.filter(sender_role="student")
        if c.alumni_last_read_at:
            unread_qs = unread_qs.filter(created_at__gt=c.alumni_last_read_at)
        unread = unread_qs.count() if c.status == "approved" else 0
        total_unread += unread

        resume_updated = bool(
            resume_obj and resume_obj.updated_at and (not c.resume_seen_at or resume_obj.updated_at > c.resume_seen_at)
        )
        approver_name = (
            (c.approved_by.name or c.approved_by.email.split("@")[0])
            if c.approved_by
            else mentor.faculty_moderator
        )

        item = {
            "id": c.id,
            "status": c.status,
            "student_name": c.student.name or c.student.email.split("@")[0],
            "student_email": c.student.email,
            "note": c.note,
            "approved_by_name": approver_name,
            "disconnected_by": c.disconnected_by,
            "validation_status": c.validation_status,
            "unread_count": unread,
            "resume_updated": resume_updated,
            "resume_updated_ago": _relative_age(resume_obj.updated_at) if resume_obj else "",
            "attached_resume": _serialize_resume(resume_obj),
            "created_at": c.created_at.isoformat(),
            "updated_at": c.updated_at.isoformat(),
        }

        if c.status == "approved":
            active_chats.append(item)
        elif c.status in ("disconnected", "rejected"):
            past_chats.append(item)

    return Response({
        "mentor": {
            "id": mentor.id,
            "name": mentor.name,
            "role": mentor.role,
            "company": mentor.company,
            "batch": mentor.batch,
            "avatar_url": mentor.avatar_url,
            "focus_bio": mentor.focus_bio,
            "skills": mentor.skills,
            "is_active": mentor.is_active,
            "max_active_mentees": mentor.max_active_mentees,
        },
        "stats": {
            "active_mentees": len(active_chats),
            "max_active_mentees": mentor.max_active_mentees,
            "unread_count": total_unread,
            "past_count": len(past_chats),
        },
        "active_chats": active_chats,
        "past_chats": past_chats,
    })


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def mentor_connection_resume(request, conn_id):
    """
    Auth-scoped direct student resume download/view.
    Allowed ONLY for the student owner or the currently approved connected alumnus.
    Teachers are explicitly denied (403) because resumes stay direct student <-> alumnus.
    """
    conn = get_object_or_404(AlumniConnection.objects.select_related("mentor", "student"), id=conn_id)
    is_student_owner = conn.student_id == request.user.id
    is_mentor_owner = conn.mentor.user_id == request.user.id

    if _is_teacher(request.user) and not (is_student_owner or is_mentor_owner):
        return Response(
            {"error": "Policy enforcement: teachers cannot open student resumes."},
            status=status.HTTP_403_FORBIDDEN,
        )
    if not (is_student_owner or (is_mentor_owner and conn.status == "approved")):
        return Response(
            {"error": "Resume is only visible directly when the connection is active and approved."},
            status=status.HTTP_403_FORBIDDEN,
        )

    resume_obj = StudentResume.objects.filter(user=conn.student).first()
    if not resume_obj or not resume_obj.file:
        return Response({"error": "Student has not uploaded a resume yet."}, status=status.HTTP_404_NOT_FOUND)

    if is_mentor_owner:
        conn.resume_seen_at = timezone.now()
        conn.save(update_fields=["resume_seen_at"])

    file_handle = resume_obj.file.open("rb")
    response = FileResponse(file_handle, as_attachment=False, filename=resume_obj.original_filename)
    return response


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@parser_classes([JSONParser])
def mentor_connection_validation_status(request, conn_id):
    """Alumnus marks resume validation status tag on an approved connection."""
    conn = get_object_or_404(AlumniConnection.objects.select_related("mentor"), id=conn_id)
    if conn.mentor.user_id != request.user.id:
        return Response({"error": "Only the connected alumnus can set resume validation status."}, status=status.HTTP_403_FORBIDDEN)
    if conn.status != "approved":
        return Response({"error": "Connection must be approved."}, status=status.HTTP_400_BAD_REQUEST)

    val = (request.data.get("validation_status") or "").strip().lower()
    allowed = {"", "needs_metrics", "format_clean", "interview_ready"}
    if val not in allowed:
        return Response({"error": "Invalid validation_status."}, status=status.HTTP_400_BAD_REQUEST)

    conn.validation_status = val
    conn.resume_seen_at = timezone.now()
    conn.save(update_fields=["validation_status", "resume_seen_at", "updated_at"])
    return Response({"validation_status": conn.validation_status})


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@parser_classes([JSONParser])
def mentor_submissions(request):
    """Alumni contribute real previously asked interview questions for Teacher review."""
    mentor = _get_or_link_mentor_for_user(request.user)
    if not mentor:
        return Response({"error": "Alumni account required."}, status=status.HTTP_403_FORBIDDEN)

    if request.method == "GET":
        qs = SubmittedInterviewQuestion.objects.filter(mentor=mentor).order_by("-created_at")
        items = [
            {
                "id": s.id,
                "company": s.company,
                "round_type": s.round_type,
                "category": s.category,
                "difficulty": s.difficulty,
                "question_text": s.question_text,
                "answer_notes": s.answer_notes,
                "status": s.status,
                "created_at": s.created_at.isoformat(),
            }
            for s in qs
        ]
        return Response({"submissions": items})

    company = (request.data.get("company") or mentor.company or "").strip()
    round_type = (request.data.get("round_type") or "System Design").strip()
    question_text = (request.data.get("question_text") or "").strip()
    answer_notes = (request.data.get("answer_notes") or "").strip()
    difficulty = (request.data.get("difficulty") or "medium").strip().lower()

    if not company or not question_text:
        return Response({"error": "company and question_text are required."}, status=status.HTTP_400_BAD_REQUEST)

    round_to_cat = {
        "system design": "system_design",
        "coding / dsa": "coding",
        "coding": "coding",
        "dsa": "coding",
        "behavioral / hr": "behavioral",
        "behavioral": "behavioral",
        "hr": "behavioral",
        "theoretical": "theoretical",
        "technical": "technical",
    }
    category = round_to_cat.get(round_type.lower(), "technical")

    sub = SubmittedInterviewQuestion.objects.create(
        mentor=mentor,
        submitted_by=request.user,
        company=company,
        round_type=round_type,
        category=category,
        difficulty=difficulty if difficulty in ("easy", "medium", "hard") else "medium",
        question_text=question_text,
        answer_notes=answer_notes,
        status="pending",
    )

    return Response({
        "message": "Submitted for teacher review.",
        "submission": {
            "id": sub.id,
            "company": sub.company,
            "round_type": sub.round_type,
            "category": sub.category,
            "difficulty": sub.difficulty,
            "question_text": sub.question_text,
            "answer_notes": sub.answer_notes,
            "status": sub.status,
            "created_at": sub.created_at.isoformat(),
        },
    }, status=status.HTTP_201_CREATED)
