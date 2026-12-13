"""Course progress repository for multi-language coding lessons."""

from __future__ import annotations

from typing import Any

from backend.core.base import BaseScopedProgressRepository


class CourseRepository(BaseScopedProgressRepository):
    table_name = "course_progress"
    scope_col = "language_id"
    item_col = "lesson_id"

    def get_completed_counts_by_language(self, user_id: int) -> dict[str, int]:
        return self.get_completed_counts_by_scope(user_id)

    def record_attempt(
        self,
        user_id: int,
        language_id: str,
        lesson_id: str,
        wpm: float,
        accuracy: float,
        min_accuracy: float = 80.0,
    ) -> dict[str, Any]:
        return super().record_attempt(
            user_id=user_id,
            scope_value=language_id,
            item_value=lesson_id,
            wpm=wpm,
            accuracy=accuracy,
            min_accuracy=min_accuracy,
        )
