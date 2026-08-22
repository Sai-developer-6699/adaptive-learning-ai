"""
Unified Course Material & Concept Taxonomy Catalog.

Dynamically scans `data/course_materials/**/*.md` so every concept/topic
resolves to its exact `.md` file without broken hardcoded paths, and exposes
grouped categories & subjects for both Student Practice and Teacher Knowledge Base.
"""

from pathlib import Path
from django.conf import settings

QUESTION_CATEGORIES = [
    {"id": "technical", "label": "Technical / Core CS"},
    {"id": "system_design", "label": "System Design"},
    {"id": "coding", "label": "Coding / DSA"},
    {"id": "behavioral", "label": "Behavioral / HR"},
    {"id": "theoretical", "label": "Theoretical / Concepts"},
]

SUBJECT_LABELS = {
    "programming_basics": "Programming Basics",
    "data_structures": "Data Structures",
    "algorithms": "Algorithms",
    "database_systems": "Database Systems",
    "operating_systems": "Operating Systems",
    "system_design": "System Design",
    "computer_networks": "Computer Networks",
    "security": "Security",
    "software_engineering": "Software Engineering",
    "cloud": "Cloud Computing",
    "devops": "DevOps",
}

CONCEPT_ALIASES = {
    "greedy": "greedy_algorithms",
    "searching": "searching_algorithms",
    "sorting": "sorting_algorithms",
    "conditionals": "control_flow",
    "data_types": "variables_and_datatypes",
    "oop": "solid_principles",
    "classes": "solid_principles",
    "inheritance": "design_patterns",
    "polymorphism": "design_patterns",
    "complexity_analysis": "time_complexity",
    "bfs": "graph_algorithms",
    "dfs": "graph_algorithms",
    "shortest_path": "graph_algorithms",
    "graphs": "graphs",
    "gcp": "gcp_basics",
    "azure": "azure_basics",
    "osi": "osi_model",
    "http": "http_https",
    "tcp_udp": "tcp_vs_udp",
    "routing": "routing_algorithms",
    "sockets": "socket_programming",
    "sql": "sql_basics",
}

# Preferred subject order when a filename exists in multiple folders (e.g. arrays.md)
SUBJECT_PRIORITY = [
    "data_structures",
    "algorithms",
    "database_systems",
    "system_design",
    "operating_systems",
    "computer_networks",
    "security",
    "software_engineering",
    "cloud",
    "devops",
    "programming_basics",
]


def get_materials_root() -> Path:
    base_dir = Path(getattr(settings, "BASE_DIR", Path(__file__).resolve().parents[2]))
    return base_dir / "data" / "course_materials"


def scan_course_materials() -> list[dict]:
    """Return every `.md` course material entry discovered on disk."""
    root = get_materials_root()
    if not root.exists():
        return []

    items = []
    for md_path in sorted(root.rglob("*.md")):
        rel = md_path.relative_to(root).as_posix()
        parts = rel.split("/")
        subject = parts[0] if len(parts) > 1 else "general"
        slug = md_path.stem
        topic_key = f"{subject}/{slug}" if len(parts) > 1 else slug
        items.append({
            "topic_key": topic_key,
            "subject": subject,
            "subject_label": SUBJECT_LABELS.get(subject, subject.replace("_", " ").title()),
            "concept": slug,
            "label": slug.replace("_", " ").title(),
            "rel_path": rel,
            "abs_path": str(md_path),
        })
    return items


def resolve_material_path(concept_or_topic: str) -> tuple[Path | None, str | None]:
    """
    Resolve either:
    - a full topic_key (`database_systems/indexing`),
    - a concept slug (`indexing`, `graph_algorithms`), or
    - an alias (`greedy`, `conditionals`, `data_types`, `osi`)
    to `(Path, rel_path)`.
    """
    if not concept_or_topic:
        return None, None

    raw = str(concept_or_topic).strip().replace("\\", "/").lower()
    if raw.endswith(".md"):
        raw = raw[:-3]

    root = get_materials_root()
    if "/" in raw:
        candidate = root / f"{raw}.md"
        if candidate.exists():
            return candidate, f"{raw}.md"
        raw = raw.split("/")[-1]

    normalized = raw.replace(" ", "_").replace("-", "_")
    target_slug = CONCEPT_ALIASES.get(normalized, normalized)

    entries = scan_course_materials()
    # Sort matching entries by subject priority so e.g. arrays prefers data_structures or exact match
    def _rank(entry):
        try:
            idx = SUBJECT_PRIORITY.index(entry["subject"])
        except ValueError:
            idx = 999
        return (0 if entry["concept"] == normalized else 1, idx, entry["rel_path"])

    exact_matches = [
        e for e in entries if e["concept"] in (normalized, target_slug)
    ]
    if exact_matches:
        best = sorted(exact_matches, key=_rank)[0]
        return Path(best["abs_path"]), best["rel_path"]

    # Fuzzy fallback if slug is a clear substring of an existing file
    partial_matches = [
        e for e in entries if normalized in e["concept"] or e["concept"] in normalized
    ]
    if partial_matches:
        best = sorted(partial_matches, key=_rank)[0]
        return Path(best["abs_path"]), best["rel_path"]

    return None, None
