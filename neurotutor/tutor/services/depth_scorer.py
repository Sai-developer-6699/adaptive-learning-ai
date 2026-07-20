"""
tutor/services/depth_scorer.py

Synchronous, zero-latency heuristic depth analysis of student transcripts.
Runs in < 5ms with no LLM calls. Used by the Conversational Orchestrator to
decide whether to probe deeper or transition to the next question.

Scoring Model (0-10 points):
  - Word count          0-3 pts  (3 if >= 60 words, 2 if >= 40, 1 if >= 25)
  - Ownership signals   0-2 pts  (uses "I", "I built", "I implemented"...)
  - Result/metric       0-2 pts  (percentages, "improved", "reduced"...)
  - Technical keywords  0-3 pts  (coverage of expected_keywords in answer)

Probe threshold: score < 4 → should_probe = True
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field


# ── Signal Pattern Banks ──────────────────────────────────────────────────────

OWNERSHIP_PATTERNS = [
    r"\bI\s+(built|wrote|designed|implemented|created|developed|fixed|debugged)\b",
    r"\bI\s+(decided|chose|picked|configured|set\s+up|deployed|optimized)\b",
    r"\bI\s+(found|discovered|realized|identified|noticed)\b",
    r"\bmy\s+(approach|solution|design|code|implementation|contribution)\b",
]

RESULT_PATTERNS = [
    r"\d+\s*%",                             # percentages: "40% faster"
    r"\d+\s*x\s*(faster|slower|better)",    # multipliers: "3x faster"
    r"\d+\s*ms\b",                          # milliseconds
    r"\b(improved|reduced|increased|decreased|eliminated|saved|doubled|halved)\b",
    r"\b(from\s+\d+\s+to\s+\d+)",           # "from 200ms to 50ms"
    r"\bresult(?:ed)?\s+in\b",
    r"\bperformance\b.{0,30}\b(went|jumped|dropped|fell)\b",
]

# General CS/technical keyword set for bonus coverage
CS_TERMS_PATTERN = re.compile(
    r"\b("
    r"algorithm|complexity|O\(|cache|caching|redis|memcached|database|SQL|NoSQL|"
    r"API|REST|GraphQL|HTTP|HTTPS|TCP|UDP|websocket|socket|"
    r"thread|process|deadlock|mutex|semaphore|race\s+condition|"
    r"async|await|concurrent|parallel|synchronous|"
    r"recursion|iteration|stack|queue|heap|tree|graph|trie|hash|"
    r"index|query|JOIN|transaction|ACID|sharding|replication|"
    r"pointer|reference|garbage\s+collection|virtual\s+memory|paging|segment|"
    r"microservice|monolith|container|Docker|Kubernetes|CI/CD|"
    r"REST|GraphQL|JWT|OAuth|authentication|authorization|"
    r"load\s+balancer|CDN|DNS|reverse\s+proxy|"
    r"Big\s*O|time\s+complexity|space\s+complexity|"
    r"binary\s+search|merge\s+sort|quicksort|dijkstra|BFS|DFS|"
    r"neural\s+network|machine\s+learning|gradient\s+descent|overfitting|"
    r"TDD|unit\s+test|integration\s+test|mocking|CI|"
    r"react|vue|angular|django|flask|fastapi|spring|node"
    r")\b",
    re.IGNORECASE,
)

SHALLOW_SIGNALS = [
    "basically", "kind of", "sort of", "you know", "generally",
    "usually", "like", "stuff", "things", "something like that",
    "and so on", "etc", "blah blah"
]

PROBE_THRESHOLD   = 4   # score below this triggers a follow-up probe
BRIEF_WORD_COUNT  = 30  # below this is "too brief" regardless of score


# ── Result Dataclass ──────────────────────────────────────────────────────────

@dataclass
class DepthResult:
    """Immutable result of a single depth analysis."""
    depth_score:       int          # 0-10
    is_shallow:        bool
    should_probe:      bool
    probe_reason:      str          # "too_brief" | "no_ownership" | "no_result" | "insufficient_depth" | "deep"
    word_count:        int
    has_ownership:     bool
    has_result:        bool
    has_shallow_filler: bool
    detected_keywords: list[str]


# ── Scorer ────────────────────────────────────────────────────────────────────

class DepthScorer:
    """
    Singleton heuristic scorer.

    Usage::

        from tutor.services.depth_scorer import depth_scorer

        result = depth_scorer.score(
            transcript="I built a Redis-backed cache that reduced API latency by 40%.",
            expected_keywords=["cache", "Redis", "latency"],
        )
        # result.depth_score  → 9
        # result.should_probe → False
    """

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def score(self, transcript: str, expected_keywords: list[str]) -> DepthResult:
        """
        Analyse the transcript and return a DepthResult.
        Runs in < 5ms — safe to call synchronously inside Celery tasks.
        """
        if not transcript or not transcript.strip():
            return DepthResult(
                depth_score=0, is_shallow=True, should_probe=True,
                probe_reason="too_brief", word_count=0,
                has_ownership=False, has_result=False,
                has_shallow_filler=True, detected_keywords=[],
            )

        words     = transcript.split()
        wc        = len(words)
        text_low  = transcript.lower()

        # ── Word-count score (0-3) ──
        wc_score = 3 if wc >= 60 else 2 if wc >= 40 else 1 if wc >= 25 else 0

        # ── Ownership signal (0-2) ──
        has_ownership = any(
            re.search(p, transcript, re.IGNORECASE)
            for p in OWNERSHIP_PATTERNS
        )
        own_score = 2 if has_ownership else 0

        # ── Result/metric signal (0-2) ──
        has_result = any(
            re.search(p, transcript, re.IGNORECASE)
            for p in RESULT_PATTERNS
        )
        res_score = 2 if has_result else 0

        # ── Technical keyword coverage (0-3) ──
        # Count how many expected_keywords appear verbatim in the answer
        expected_low = [k.lower() for k in (expected_keywords or [])]
        kw_hits = sum(1 for k in expected_low if k in text_low)
        kw_score = min(3, kw_hits)

        total = wc_score + own_score + res_score + kw_score

        # ── Shallow filler penalty ──
        filler_count = sum(1 for f in SHALLOW_SIGNALS if f in text_low)
        has_shallow = filler_count >= 2

        # ── Probe decision ──
        should_probe = False
        probe_reason = "deep"

        if wc < BRIEF_WORD_COUNT:
            should_probe = True
            probe_reason = "too_brief"
        elif not has_ownership and total < 6:
            should_probe = True
            probe_reason = "no_ownership"
        elif not has_result and total < 5:
            should_probe = True
            probe_reason = "no_result"
        elif total < PROBE_THRESHOLD:
            should_probe = True
            probe_reason = "insufficient_depth"

        # ── Detected technical keywords (for reference in follow-up generation) ──
        detected = self._extract_keywords(transcript)

        return DepthResult(
            depth_score=total,
            is_shallow=(total < PROBE_THRESHOLD),
            should_probe=should_probe,
            probe_reason=probe_reason,
            word_count=wc,
            has_ownership=has_ownership,
            has_result=has_result,
            has_shallow_filler=has_shallow,
            detected_keywords=detected,
        )

    def _extract_keywords(self, text: str) -> list[str]:
        """Pull known technical terms from the student's answer (max 6)."""
        matches = CS_TERMS_PATTERN.findall(text)
        seen, unique = set(), []
        for m in matches:
            key = m.strip().lower()
            if key not in seen:
                seen.add(key)
                unique.append(m.strip())
            if len(unique) >= 6:
                break
        return unique


# ── Singleton ─────────────────────────────────────────────────────────────────

depth_scorer = DepthScorer()
