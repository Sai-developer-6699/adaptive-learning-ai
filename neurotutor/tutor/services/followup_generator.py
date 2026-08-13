"""
tutor/services/followup_generator.py

Groq-powered conversational response generator.

Given a student transcript + DepthResult, produces:
  - acknowledgment  : A 1-sentence natural human-like reaction referencing the answer
  - question_text   : Either a targeted probe OR the next main question
  - response_type   : "probe" | "next" | "complete"

Model choice: llama-3.1-8b-instant (fastest Groq model, ~300-500ms TTFT)
Max tokens: 140 — enough for one acknowledgment + one question
Temperature: 0.75 — natural variety without hallucination
"""
from __future__ import annotations

import json
import logging
import random

from asgiref.sync import async_to_sync

from tutor.agents.base import get_groq_client

logger = logging.getLogger(__name__)


# ── System Prompt ─────────────────────────────────────────────────────────────

SYSTEM_PROMPT = """You are Daniel, a warm, professional campus placement technical interviewer.
A student just answered your question. Your task is to respond naturally as their interviewer.

RULES:
1. Write ONE short acknowledgment (max 12 words). Reference a keyword the student used if possible.
2. Based on the instruction, either probe deeper OR transition to the next question.
3. Sound human and conversational — never robotic or formulaic.
4. NEVER say "Great answer!" or "Excellent!" — be genuine and specific.
5. Vary your phrasing. Use: "I see", "Interesting", "Right", "Makes sense", "Got it", "I appreciate that".
6. When probing: reference a specific term from THEIR answer to show you were listening.
7. When transitioning: use natural connectors like "Let me build on that..." or "Moving on...".
8. Keep the question short — one focused question only. Never ask two questions at once.

OUTPUT: Always respond with ONLY valid JSON in this exact format:
{"acknowledgment": "...", "question": "...", "response_type": "probe" or "next"}
"""


# ── Deterministic Fallback Banks ──────────────────────────────────────────────

_FALLBACK_ACK = {
    "too_brief": [
        "I'd like to understand that a bit more clearly.",
        "Let's explore that further.",
        "I see — can you give me more detail on that?",
    ],
    "no_ownership": [
        "Got it. I want to understand your specific role here.",
        "Interesting — how did you personally contribute to that?",
        "Makes sense. What was your individual responsibility in that?",
    ],
    "no_result": [
        "Right — and what was the actual outcome of that decision?",
        "I see. What impact did that have on the final result?",
        "Good. Can you walk me through what happened because of that?",
    ],
    "insufficient_depth": [
        "Interesting. I want to understand the technical specifics a bit better.",
        "I see — can you explain the actual implementation details?",
        "Makes sense at a high level. Can you go one level deeper on that?",
    ],
    "deep": [
        "Right, solid reasoning there.",
        "Good — I can see you have real hands-on experience with this.",
        "Makes sense. That's a thorough explanation.",
        "I appreciate the detail. That's exactly the kind of thinking we look for.",
    ],
}

_FALLBACK_PROBE_Q = {
    "too_brief": "Can you walk me through that in more detail — specifically the steps you took?",
    "no_ownership": "How specifically did you contribute to that, compared to the rest of your team?",
    "no_result": "And what was the measurable outcome or impact of that approach?",
    "insufficient_depth": "Can you explain the technical implementation — what exactly did you build or change?",
}


# ── Generator ─────────────────────────────────────────────────────────────────

class FollowUpGenerator:
    """
    Singleton generator.

    Usage::

        from tutor.services.followup_generator import followup_generator

        result = followup_generator.generate(
            transcript="I used caching...",
            depth_result=depth_result,
            next_question_text="Tell me about a time you...",
            detected_keywords=["caching"],
        )
        # {"acknowledgment": "You mentioned caching — ", "question_text": "...", "response_type": "probe"}
    """

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def generate(
        self,
        transcript: str,
        depth_result,
        next_question_text: str,
        detected_keywords: list[str],
    ) -> dict:
        """
        Returns a dict: {acknowledgment, question_text, response_type}
        Falls back to deterministic responses if Groq is unavailable.
        Target latency: < 700ms.
        """
        kw_str = ", ".join(detected_keywords[:3]) if detected_keywords else "what you described"

        try:
            client = get_groq_client()
            user_msg = self._build_user_message(
                transcript, depth_result, next_question_text, kw_str
            )

            async def _call_followup():
                return await client.chat.completions.create(
                    model="openai/gpt-oss-120b",
                    messages=[
                        {"role": "system", "content": SYSTEM_PROMPT},
                        {"role": "user",   "content": user_msg},
                    ],
                    response_format={"type": "json_object"},
                    max_tokens=400,
                    reasoning_effort="low",
                    temperature=0.75,
                )

            resp = async_to_sync(_call_followup)()

            raw = resp.choices[0].message.content
            data = json.loads(raw)

            # Validate and clean output
            ack  = str(data.get("acknowledgment", "")).strip()
            qst  = str(data.get("question", next_question_text or "")).strip()
            rtyp = str(data.get("response_type", "next")).strip()

            if rtyp not in ("probe", "next", "complete"):
                rtyp = "probe" if depth_result.should_probe else "next"

            if not ack:
                ack = self._fallback_ack(depth_result.probe_reason)
            if not qst:
                qst = next_question_text or ""

            logger.info(
                "[FollowUpGenerator] Groq response — type=%s ack=%s",
                rtyp, ack[:60]
            )
            return {"acknowledgment": ack, "question_text": qst, "response_type": rtyp}

        except Exception as e:
            logger.warning("[FollowUpGenerator] Groq unavailable (%s). Using fallback.", e)
            return self._deterministic_fallback(
                depth_result, next_question_text, detected_keywords
            )

    # ── Private helpers ──────────────────────────────────────────────────────

    def _build_user_message(
        self, transcript: str, depth_result, next_q: str, kw_str: str
    ) -> str:
        excerpt = transcript.strip()[:600]

        if depth_result.should_probe:
            return (
                f'Student said: "{excerpt}"\n'
                f"Detected technical keywords in their answer: {kw_str}\n"
                f"Issue: {depth_result.probe_reason} (depth score: {depth_result.depth_score}/10)\n\n"
                f"Generate an acknowledgment that references one of their keywords, "
                f"then ask ONE targeted probing follow-up to check deeper understanding.\n"
                f'Set "response_type" to "probe".'
            )
        else:
            return (
                f'Student said: "{excerpt}"\n'
                f"Detected technical keywords: {kw_str}\n"
                f"Their answer was solid (depth score: {depth_result.depth_score}/10).\n\n"
                f"Generate a brief genuine acknowledgment, then naturally transition to "
                f"this next question:\n"
                f'"{next_q}"\n\n'
                f'Set "response_type" to "next".'
            )

    def _fallback_ack(self, probe_reason: str) -> str:
        bank = _FALLBACK_ACK.get(probe_reason, _FALLBACK_ACK["deep"])
        return random.choice(bank)

    def _deterministic_fallback(
        self, depth_result, next_question_text: str, keywords: list[str]
    ) -> dict:
        ack = self._fallback_ack(depth_result.probe_reason)
        kw_hint = f" You mentioned {keywords[0]}." if keywords else ""

        if depth_result.should_probe:
            probe_q = _FALLBACK_PROBE_Q.get(
                depth_result.probe_reason,
                "Can you explain that in a bit more technical detail?"
            )
            return {
                "acknowledgment": ack + kw_hint,
                "question_text": probe_q,
                "response_type": "probe",
            }
        else:
            return {
                "acknowledgment": ack,
                "question_text": next_question_text or "",
                "response_type": "next",
            }


# ── Singleton ─────────────────────────────────────────────────────────────────

followup_generator = FollowUpGenerator()
