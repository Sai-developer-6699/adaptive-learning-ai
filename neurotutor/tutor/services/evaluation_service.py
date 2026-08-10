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
from tutor.exceptions import LLMError, LLMRateLimitError, LLMModelError, LLMResponseParsingError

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
        try:
            llm_data = self._get_llm_narrative(
                transcript_text, rubric_guidelines, mentioned, missing,
            )
        except LLMError as exc:
            logger.warning(
                "EvaluationService LLM call failed with structured exception, falling back: %s",
                exc,
            )
            llm_data = {
                "depth_score": 0,
                "strengths": [],
                "weaknesses": [],
                "recommended_topics": [],
                "_llm_succeeded": False,
            }
        except Exception as exc:
            logger.exception("EvaluationService LLM call failed with unexpected exception, falling back")
            llm_data = {
                "depth_score": 0,
                "strengths": [],
                "weaknesses": [],
                "recommended_topics": [],
                "_llm_succeeded": False,
            }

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

    def _generate_variations(self, term: str) -> List[str]:
        term = term.strip().lower()
        variations = {term}
        
        # 1. Handle common database normal forms
        if term == "1nf":
            variations.update(["first normal form", "1nf", "1 nf"])
        elif term == "2nf":
            variations.update(["second normal form", "2nf", "2 nf"])
        elif term == "3nf":
            variations.update(["third normal form", "3nf", "3 nf"])
            
        # 2. Handle TCP-IP / TCP-UDP
        if "tcp-ip" in term or "tcp/ip" in term:
            variations.update(["tcp/ip", "tcp-ip", "tcp ip", "tcp", "ip"])
        if "tcp-udp" in term:
            variations.update(["tcp", "udp", "tcp/udp", "tcp-udp"])
            
        # 3. Handle OSI-Layers
        if "osi-layers" in term or "osi" in term:
            variations.update(["osi", "osi model", "osi layers"])
            
        # 4. Handle plural/singular and common suffixes
        if term.endswith("ies") and len(term) > 3:
            variations.add(term[:-3] + "y")
        if term.endswith("y") and len(term) > 1:
            variations.add(term[:-1] + "ies")
            variations.add(term[:-1] + "ic")  # e.g., atomicity -> atomic
            
        if term.endswith("es") and len(term) > 2:
            variations.add(term[:-2])
            variations.add(term[:-1])
        elif term.endswith("s") and not term.endswith("ss") and len(term) > 1:
            variations.add(term[:-1])
        else:
            variations.add(term + "s")
            variations.add(term + "es")
            
        if term.endswith("ency") and len(term) > 4:
            variations.add(term[:-4] + "ent")
            variations.add(term[:-4] + "ently")
            
        # Verb stems / adjectives
        if term.endswith("ing") and len(term) > 3:
            variations.add(term[:-3])
            variations.add(term[:-3] + "e")
        if term.endswith("ed") and len(term) > 2:
            variations.add(term[:-2])
            variations.add(term[:-1])
        if term.endswith("er") and len(term) > 2:
            variations.add(term[:-2])
            
        # Special cases in our dataset
        if "statelessness" in term:
            variations.update(["stateless", "statelessness"])
        if "atomicity" in term:
            variations.update(["atomic", "atomicity"])
        if "consistency" in term:
            variations.update(["consistent", "consistency", "consistently"])
        if "isolation" in term:
            variations.update(["isolate", "isolation", "isolated"])
        if "non-clustered" in term:
            variations.update(["non-clustered", "non clustered", "nonclustered"])
        if "three-way" in term:
            variations.update(["three-way", "three way", "3-way", "3 way"])
        if "connectionless" in term:
            variations.update(["connectionless", "connection-less"])
        if "status-codes" in term or "status" in term:
            variations.update(["status", "code", "codes", "status code", "status codes"])
            
        return sorted(list(variations), key=len, reverse=True)

    def _matches_term(self, variation: str, text: str) -> bool:
        if re.match(r'^[a-z0-9\s\-]+$', variation):
            pattern = r'\b' + r'[\s\-]+'.join(re.escape(word) for word in variation.split()) + r'\b'
            return bool(re.search(pattern, text, re.IGNORECASE))
        else:
            return variation.lower() in text.lower()

    def _match_concepts(
        self,
        transcript_text: str,
        expected_keywords: list,
    ) -> Tuple[List[str], List[str], float]:
        """
        Match expected concepts against the transcript using regex
        word-boundary searches (case-insensitive) with robust variations.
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

            # Generate all variations for all aliases
            all_terms_variations = []
            for t in terms:
                all_terms_variations.extend(self._generate_variations(t))

            found = False
            for var in all_terms_variations:
                if self._matches_term(var, transcript_text):
                    found = True
                    break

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
                    raise LLMResponseParsingError("LLM response missing 'depth_score' key")

                parsed["_llm_succeeded"] = True
                return parsed

            except Exception as exc:
                # Rotate GROQ API key dynamically
                try:
                    import os
                    from django.conf import settings
                    import tutor.agents.base as agents_base
                    
                    if not hasattr(self, "_original_keys") or self._original_keys is None:
                        k0 = os.getenv("GROQ_API_KEY")
                        k1 = os.getenv("GROQ_API_KEY_1")
                        # GROQ_API_KEY_2 is reserved for voice generation (TTSService)
                        self._original_keys = [k for k in [k0, k1] if k]
                    
                    keys = self._original_keys
                    if keys:
                        curr_key = os.getenv("GROQ_API_KEY")
                        next_idx = 0
                        if curr_key in keys:
                            next_idx = (keys.index(curr_key) + 1) % len(keys)
                        next_key = keys[next_idx]
                        
                        os.environ["GROQ_API_KEY"] = next_key
                        if hasattr(settings, "GROQ_API_KEY"):
                            settings.GROQ_API_KEY = next_key
                        agents_base._groq_client = None
                        logger.warning(f"EvaluationService rotated GROQ_API_KEY to key index {next_idx} due to exception: {exc}")
                except Exception as rot_err:
                    logger.error(f"Failed to rotate GROQ API key: {rot_err}")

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
                    logger.error(
                        "EvaluationService LLM failed after %d attempts (%r). Raising exception.",
                        max_retries + 1,
                        exc,
                    )
                    err_msg = str(exc).lower()
                    if "rate limit" in err_msg or "429" in err_msg or "rate_limit" in err_msg:
                        raise LLMRateLimitError(f"LLM Rate Limit Reached: {exc}") from exc
                    elif "model" in err_msg or "400" in err_msg or "not found" in err_msg:
                        raise LLMModelError(f"LLM Invalid Model or Bad Request: {exc}") from exc
                    else:
                        raise LLMError(f"LLM API Error: {exc}") from exc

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
                model="openai/gpt-oss-120b",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,
                max_tokens=800,
                reasoning_effort="low",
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
