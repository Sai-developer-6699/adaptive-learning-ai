"""
tutor/services/evaluation_service.py

Core evaluation engine (TASK-009).

Two-layer evaluation pipeline:
  1. Deterministic concept matching  – regex word-boundary + alias support
  2. LLM narrative                   – Groq llama-3.3-70b-versatile for depth

When the LLM is unreachable the service falls back gracefully to a
keyword-only score with reduced confidence.
"""
from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass, field
from typing import Dict, List, Tuple

from asgiref.sync import async_to_sync

from tutor.agents.base import get_groq_client, parse_json_response

logger = logging.getLogger(__name__)


# ── Result dataclass ──────────────────────────────────────────────────────────

@dataclass
class EvaluationResult:
    """Immutable result of a single transcript evaluation."""

    semantic_score: int              # 0-100  (blended)
    concept_coverage_pct: float      # 0-100  (deterministic)
    llm_depth_score: int             # 0-100  (LLM)
    mentioned_concepts: list         # deterministic
    missing_concepts: list           # deterministic
    strengths: list                  # LLM narrative
    weaknesses: list                 # LLM narrative
    score_explanation: list          # deterministic, human-readable
    confidence: float                # 0.0-1.0
    recommended_topics: list         # LLM
    evaluator_model: str             # 'groq-llama-3.3' or 'keyword-fallback'
    latency_ms: int


# ── Service ───────────────────────────────────────────────────────────────────

class EvaluationService:
    """
    Singleton evaluation engine.

    Usage::

        from tutor.services.evaluation_service import evaluation_service

        result = evaluation_service.evaluate(
            transcript_text="...",
            rubric_guidelines="...",
            expected_keywords=["REST", "HTTP", {"concept": "Statelessness",
                                                 "aliases": ["stateless"]}],
        )
    """

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(EvaluationService, cls).__new__(cls)
        return cls._instance

    # ── Public API ────────────────────────────────────────────────────────

    def evaluate(
        self,
        transcript_text: str,
        rubric_guidelines: str,
        expected_keywords: list,
    ) -> EvaluationResult:
        """
        Evaluate a candidate transcript against a rubric.

        Parameters
        ----------
        transcript_text : str
            The full text of the candidate's spoken/written response.
        rubric_guidelines : str
            Free-text rubric that the LLM uses to judge depth.
        expected_keywords : list
            Either plain strings (``["REST", "HTTP"]``) or dicts with aliases
            (``[{"concept": "Statelessness", "aliases": ["stateless"]}]``).

        Returns
        -------
        EvaluationResult
        """
        start = time.monotonic()

        # Step 1 – deterministic concept matching
        mentioned, missing, coverage_pct = self._match_concepts(
            transcript_text, expected_keywords,
        )

        # Step 2 – LLM narrative (with graceful fallback)
        llm_data = self._get_llm_narrative(
            transcript_text, rubric_guidelines, mentioned, missing,
        )

        depth_score: int = llm_data.get("depth_score", 0)
        strengths: list = llm_data.get("strengths", [])
        weaknesses: list = llm_data.get("weaknesses", [])
        recommended_topics: list = llm_data.get("recommended_topics", [])
        llm_succeeded: bool = llm_data.get("_llm_succeeded", False)

        # Step 3 – score blending
        if llm_succeeded:
            semantic_score = round(0.70 * coverage_pct + 0.30 * depth_score)
            confidence = 0.85
            evaluator_model = "groq-llama-3.3"
        else:
            # Fallback: 100 % deterministic
            semantic_score = round(coverage_pct)
            confidence = 0.40
            evaluator_model = "keyword-fallback"

        # Step 4 – human-readable explanation
        score_explanation = self._build_score_explanation(
            mentioned, missing, depth_score,
        )

        latency_ms = int((time.monotonic() - start) * 1000)

        return EvaluationResult(
            semantic_score=semantic_score,
            concept_coverage_pct=coverage_pct,
            llm_depth_score=depth_score,
            mentioned_concepts=mentioned,
            missing_concepts=missing,
            strengths=strengths,
            weaknesses=weaknesses,
            score_explanation=score_explanation,
            confidence=confidence,
            recommended_topics=recommended_topics,
            evaluator_model=evaluator_model,
            latency_ms=latency_ms,
        )

    # ── Step 1: Deterministic concept matching ────────────────────────────

    def _match_concepts(
        self,
        transcript_text: str,
        expected_keywords: list,
    ) -> Tuple[List[str], List[str], float]:
        """
        Match expected concepts against the transcript using regex
        word-boundary searches (case-insensitive).

        ``expected_keywords`` may contain:
        - plain strings: ``"REST"``
        - dicts with aliases: ``{"concept": "Statelessness",
          "aliases": ["stateless", "does not maintain state"]}``

        Returns
        -------
        tuple[list[str], list[str], float]
            (mentioned, missing, coverage_pct)
        """
        mentioned: List[str] = []
        missing: List[str] = []

        for kw in expected_keywords:
            if isinstance(kw, dict):
                concept_name = kw.get("concept", "")
                aliases = kw.get("aliases", [])
                terms = [concept_name] + list(aliases)
            else:
                concept_name = str(kw)
                terms = [concept_name]

            found = any(
                re.search(
                    r"(?<!\w)" + re.escape(term) + r"(?!\w)",
                    transcript_text,
                    re.IGNORECASE,
                )
                for term in terms
                if term  # skip empty strings
            )

            if found:
                mentioned.append(concept_name)
            else:
                missing.append(concept_name)

        total = len(mentioned) + len(missing)
        coverage_pct = (len(mentioned) / total * 100) if total > 0 else 0.0

        return mentioned, missing, coverage_pct

    # ── Step 2: LLM narrative ─────────────────────────────────────────────

    def _get_llm_narrative(
        self,
        transcript_text: str,
        rubric_guidelines: str,
        mentioned_concepts: List[str],
        missing_concepts: List[str],
    ) -> Dict:
        """
        Call Groq for a depth/quality evaluation of the transcript.

        Uses ``llama-3.3-70b-versatile`` with low temperature for
        deterministic scoring.  Two retries with exponential back-off
        (1 s, 2 s).  On any failure the caller receives an empty result
        dict flagged with ``_llm_succeeded = False``.
        """
        prompt = (
            "You are an expert technical interviewer reviewing a candidate's response.\n"
            "\n"
            "Rubric Guidelines:\n"
            f"{rubric_guidelines}\n"
            "\n"
            "Transcript to evaluate:\n"
            f'"{transcript_text}"\n'
            "\n"
            f"The candidate mentioned these concepts: {mentioned_concepts}\n"
            f"The candidate missed these concepts: {missing_concepts}\n"
            "\n"
            "Evaluate the DEPTH and QUALITY of the candidate's explanations.\n"
            "Output ONLY valid JSON:\n"
            "{\n"
            '  "depth_score": <0-100>,\n'
            '  "strengths": ["strength 1", "strength 2"],\n'
            '  "weaknesses": ["weakness 1", "weakness 2"],\n'
            '  "recommended_topics": ["topic 1", "topic 2"]\n'
            "}\n"
            "\n"
            "Rules:\n"
            "- depth_score measures HOW WELL concepts were explained, not WHETHER they were mentioned\n"
            "- strengths/weaknesses must reference specific parts of the transcript\n"
            "- recommended_topics should address gaps for improvement"
        )

        max_retries = 2
        for attempt in range(max_retries + 1):
            try:
                result = self._call_groq(prompt)
                parsed = parse_json_response(result)

                # Validate minimum expected keys
                if "depth_score" not in parsed:
                    raise ValueError("LLM response missing 'depth_score' key")

                parsed["_llm_succeeded"] = True
                return parsed

            except Exception as exc:
                if attempt < max_retries:
                    backoff = 2 ** attempt  # 1 s, 2 s
                    logger.warning(
                        "EvaluationService LLM attempt %d failed (%r), "
                        "retrying in %ds",
                        attempt + 1,
                        exc,
                        backoff,
                    )
                    time.sleep(backoff)
                else:
                    logger.warning(
                        "EvaluationService LLM unavailable after %d attempts "
                        "(%r) – falling back to keyword scoring",
                        max_retries + 1,
                        exc,
                    )

        # Fallback payload
        return {
            "depth_score": 0,
            "strengths": [],
            "weaknesses": [],
            "recommended_topics": [],
            "_llm_succeeded": False,
        }

    def _call_groq(self, prompt: str) -> str:
        """
        Bridge the async ``groq.AsyncGroq`` client into synchronous Celery
        context via ``asgiref.sync.async_to_sync``.
        """
        client = get_groq_client()

        async def _async_call() -> str:
            response = await client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,
                max_tokens=400,
                timeout=10,
            )
            return response.choices[0].message.content

        return async_to_sync(_async_call)()

    # ── Step 4: Human-readable explanation ────────────────────────────────

    def _build_score_explanation(
        self,
        mentioned: List[str],
        missing: List[str],
        depth_score: int,
    ) -> List[str]:
        """
        Build a list of human-readable explanation lines summarising
        the evaluation.
        """
        explanation: List[str] = []

        for concept in mentioned:
            explanation.append(f"✓ Mentioned {concept}")
        for concept in missing:
            explanation.append(f"✗ Missed {concept}")

        if depth_score >= 80:
            explanation.append("✓ Strong depth of explanation")
        elif depth_score >= 50:
            explanation.append("~ Adequate depth, room for improvement")
        else:
            explanation.append("✗ Shallow explanation, needs more detail")

        return explanation


# ── Module-level singleton ────────────────────────────────────────────────────

evaluation_service = EvaluationService()
