"""SQLite data retention and compaction manager."""

from __future__ import annotations

from typing import Any

from backend.core.database import DatabaseManager
from backend.repositories.session_repo import SessionRepository
from backend.repositories.telemetry_repo import TelemetryRepository
from backend.repositories.user_repo import UserRepository


class RetentionManager:
    """Bounds SQLite storage footprint by pruning old sessions and low-signal telemetry."""

    def __init__(
        self,
        db: DatabaseManager,
        user_repo: UserRepository,
        session_repo: SessionRepository,
        telemetry_repo: TelemetryRepository,
        retention_cfg: dict[str, Any],
    ) -> None:
        self.db = db
        self.user_repo = user_repo
        self.session_repo = session_repo
        self.telemetry_repo = telemetry_repo
        self.cfg = retention_cfg

    def compact_user(
        self,
        user_id: int,
        keep_recent_sessions: int | None = None,
        prune_low_signal: bool = True,
        reset_weakness_data: bool = False,
        full_vacuum: bool = False,
    ) -> dict[str, Any]:
        """Run bounded retention cleanup for a single user and reclaim SQLite pages."""
        session_cap = (
            keep_recent_sessions
            if keep_recent_sessions is not None
            else int(self.cfg.get("max_sessions_per_user", 150))
        )
        pruned_sessions = self.session_repo.prune_excess_for_user(user_id, session_cap)

        pruned_telemetry = {"confusion_pairs": 0, "bigram_stats": 0, "key_stats": 0}
        reset_rows = 0
        if reset_weakness_data:
            reset_rows = self.telemetry_repo.clear_all_for_user(user_id)
        elif prune_low_signal:
            pruned_telemetry = self.telemetry_repo.prune_capped_tables(
                user_id=user_id,
                max_confusion_pairs=int(self.cfg.get("max_confusion_pairs_per_user", 120)),
                max_bigrams=int(self.cfg.get("max_bigrams_per_user", 200)),
                max_key_stats=int(self.cfg.get("max_key_stats_per_user", 110)),
                age_days=int(self.cfg.get("prune_min_attempts_age_days", 45)),
            )

        if full_vacuum:
            self.db.vacuum_full()
        else:
            self.db.vacuum_incremental()

        return {
            "user_id": user_id,
            "pruned_sessions": pruned_sessions,
            "pruned_telemetry": pruned_telemetry,
            "reset_telemetry_rows": reset_rows,
            "storage": self.db.get_storage_metrics(),
        }

    def maybe_auto_compact(self, user_id: int, total_sessions: int) -> bool:
        """Automatically compact every N sessions so local DB stays lightweight."""
        interval = max(1, int(self.cfg.get("auto_compact_every_n_sessions", 10)))
        if total_sessions > 0 and total_sessions % interval == 0:
            self.compact_user(user_id=user_id, full_vacuum=False)
            return True
        return False
