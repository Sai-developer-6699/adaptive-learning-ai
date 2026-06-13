"""
Placement Readiness Index (PRI) Service — TASK-009

Computes and maintains a weighted readiness score for each student using
O(1) incremental aggregates stored on the StudentProfile model.

Formula
-------
    PRI = 0.50 * T_d + 0.20 * C_c + 0.15 * C_m + 0.15 * V_d

Where:
    T_d  – Technical Depth   (semantic evaluation average, 0-100)
    C_c  – Concept Coverage  (covered / expected concepts, 0-100)
    C_m  – Completion Rate   (completed / total sessions, 0-100)
    V_d  – Voice Delivery    (voice score average, 0-100)

All component values and the final PRI are clamped to [0, 100].
"""

from decimal import Decimal
import logging

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Weights
# ---------------------------------------------------------------------------
_W_TECHNICAL_DEPTH = 0.50
_W_CONCEPT_COVERAGE = 0.20
_W_COMPLETION_RATE = 0.15
_W_VOICE_DELIVERY = 0.15


class PRIService:
    """
    Singleton service that computes the Placement Readiness Index (PRI)
    from pre-aggregated fields on ``StudentProfile`` and incrementally
    updates those aggregates after every evaluation.
    """

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(PRIService, cls).__new__(cls)
            logger.info("PRIService initialised")
        return cls._instance

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def compute_pri(self, profile) -> dict:
        """
        Derive PRI and its four component scores from the profile's
        running aggregates.

        Parameters
        ----------
        profile : StudentProfile
            The student profile whose aggregate fields are read.

        Returns
        -------
        dict
            ``pri``, ``technical_depth``, ``concept_coverage``,
            ``completion_rate``, and ``voice_delivery`` — each rounded
            to one decimal place.
        """

        # -- Technical Depth (T_d) -----------------------------------------
        # Semantic scores are stored on a 0-10 scale; multiply by 10 → 0-100.
        if profile.total_semantic_count > 0:
            t_d = (
                float(profile.total_semantic_score_sum)
                / profile.total_semantic_count
            ) * 10.0
        else:
            t_d = 0.0

        # -- Concept Coverage (C_c) ----------------------------------------
        if profile.total_concepts_expected > 0:
            c_c = (
                profile.total_concepts_covered
                / profile.total_concepts_expected
            ) * 100.0
        else:
            c_c = 0.0

        # -- Completion Rate (C_m) -----------------------------------------
        if profile.total_sessions > 0:
            c_m = (
                profile.completed_sessions / profile.total_sessions
            ) * 100.0
        else:
            c_m = 0.0

        # -- Voice Delivery (V_d) ------------------------------------------
        # Voice scores are already on a 0-100 scale.
        if profile.total_voice_count > 0:
            v_d = (
                float(profile.total_voice_score_sum)
                / profile.total_voice_count
            )
        else:
            v_d = 0.0

        # Clamp all components to [0, 100]
        t_d = max(0.0, min(t_d, 100.0))
        c_c = max(0.0, min(c_c, 100.0))
        c_m = max(0.0, min(c_m, 100.0))
        v_d = max(0.0, min(v_d, 100.0))

        # Weighted composite
        pri = (
            _W_TECHNICAL_DEPTH * t_d
            + _W_CONCEPT_COVERAGE * c_c
            + _W_COMPLETION_RATE * c_m
            + _W_VOICE_DELIVERY * v_d
        )
        pri = max(0.0, min(pri, 100.0))

        logger.debug(
            "PRI computed — T_d=%.1f  C_c=%.1f  C_m=%.1f  V_d=%.1f  PRI=%.1f",
            t_d, c_c, c_m, v_d, pri,
        )

        return {
            "pri": round(pri, 1),
            "technical_depth": round(t_d, 1),
            "concept_coverage": round(c_c, 1),
            "completion_rate": round(c_m, 1),
            "voice_delivery": round(v_d, 1),
        }

    # ------------------------------------------------------------------

    def update_aggregates(self, profile, eval_result, voice_score, session) -> None:
        """
        Perform an O(1) incremental update of all PRI-related aggregates
        on *profile* and persist the result.

        Parameters
        ----------
        profile : StudentProfile
            The student profile to update (will be saved).
        eval_result : EvaluationResult
            Dataclass with ``semantic_score`` (0-100),
            ``mentioned_concepts`` and ``missing_concepts`` lists.
        voice_score : int | None
            Overall voice delivery score (0-100).  ``None`` when the
            audio quality was too low for reliable analysis.
        session : TutorInterviewSession
            The session that triggered this evaluation (used for future
            session-level tracking).
        """

        # -- Semantic aggregates -------------------------------------------
        # Store as 0-10 scale (semantic_score comes in as 0-100).
        profile.total_semantic_score_sum += Decimal(
            str(eval_result.semantic_score / 10.0)
        )
        profile.total_semantic_count += 1

        # -- Concept aggregates --------------------------------------------
        profile.total_concepts_covered += len(eval_result.mentioned_concepts)
        profile.total_concepts_expected += (
            len(eval_result.mentioned_concepts) + len(eval_result.missing_concepts)
        )

        # -- Voice aggregates (skip when score is unreliable) --------------
        if voice_score is not None:
            profile.total_voice_score_sum += Decimal(str(voice_score))
            profile.total_voice_count += 1

        # -- Strong / weak concept lists -----------------------------------
        profile.strong_concepts = list(
            set(profile.strong_concepts + eval_result.mentioned_concepts)
        )
        profile.weak_concepts = list(
            set(profile.weak_concepts + eval_result.missing_concepts)
        )
        # Newly mastered concepts should no longer appear as weak.
        profile.weak_concepts = [
            c for c in profile.weak_concepts
            if c not in eval_result.mentioned_concepts
        ]

        # -- Recompute PRI from updated aggregates -------------------------
        pri_data = self.compute_pri(profile)
        profile.readiness_index = Decimal(str(pri_data["pri"]))
        profile.latest_pri = profile.readiness_index

        # -- Improvement tracking ------------------------------------------
        # First PRI is set only once (on the very first evaluation).
        if profile.first_pri is None:
            profile.first_pri = profile.readiness_index

        # Best PRI — track the all-time high.
        if profile.best_pri is None or profile.readiness_index > profile.best_pri:
            profile.best_pri = profile.readiness_index

        # Improvement trend — delta from the first PRI.
        if profile.first_pri and profile.first_pri > 0:
            profile.improvement_trend = profile.readiness_index - profile.first_pri

        profile.save()

        logger.info(
            "Aggregates updated for profile %s — PRI=%.1f  best=%.1f  trend=%+.1f",
            profile,
            float(profile.readiness_index),
            float(profile.best_pri),
            float(profile.improvement_trend),
        )


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------
pri_service = PRIService()
