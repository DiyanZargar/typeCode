"""Complexity & DSA problem progress repository keyed by (user_id, language_id, problem_id)."""

from __future__ import annotations

from backend.core.base import BaseScopedProgressRepository


class ComplexityRepository(BaseScopedProgressRepository):
    table_name = "complexity_progress"
    scope_col = "language_id"
    item_col = "problem_id"
