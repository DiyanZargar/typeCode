"""Deterministic pattern & hesitation-pause analyzer (zero AI)."""

from __future__ import annotations

from typing import Any

from backend.core.base import BaseAnalyzer
from backend.models.schemas import SessionSubmit
from backend.repositories.telemetry_repo import TelemetryRepository


CORE_COVERAGE_KEYS = list("abcdefghijklmnopqrstuvwxyz0123456789.,;/'-=[]|")


class AdaptiveEngine(BaseAnalyzer):
    """Detects recurring error patterns, substitutions, and unusual key hesitation pauses."""

    def __init__(self, telemetry_repo: TelemetryRepository, adaptive_cfg: dict[str, Any]) -> None:
        self.repo = telemetry_repo
        self.cfg = adaptive_cfg
        self.alpha = float(adaptive_cfg.get("ema_alpha", 0.25))
        self.baseline_ms = float(adaptive_cfg.get("latency_baseline_ms", 180.0))
        self.max_clamp_ms = float(adaptive_cfg.get("latency_max_clamp_ms", 1400.0))
        self.min_attempts = int(adaptive_cfg.get("min_attempts_for_pattern", 6))
        self.min_errors = int(adaptive_cfg.get("min_errors_for_pattern", 3))
        self.min_hesitations = int(adaptive_cfg.get("min_hesitations_for_pattern", 3))
        self.min_confusions = int(adaptive_cfg.get("min_confusion_for_pattern", 2))
        self.acc_weight = float(adaptive_cfg.get("accuracy_weight", 0.45))
        self.hes_weight = float(adaptive_cfg.get("hesitation_weight", 0.35))
        self.conf_weight = float(adaptive_cfg.get("confusion_weight", 0.20))
        self.weak_acc_threshold = float(adaptive_cfg.get("weak_accuracy_threshold", 93.0))

    def _compute_pattern_weakness(
        self,
        attempts: int,
        errors: int,
        hesitations: int,
        ema_accuracy: float,
        ema_latency_ms: float,
        confusion_hits: int,
    ) -> float:
        """Score genuine recurring weaknesses while filtering isolated one-off typos."""
        has_error_pattern = errors >= self.min_errors and ema_accuracy < self.weak_acc_threshold
        has_pause_pattern = hesitations >= self.min_hesitations or (
            attempts >= self.min_attempts and ema_latency_ms > self.baseline_ms * 1.9
        )
        has_confusion_pattern = confusion_hits >= self.min_confusions

        if not (has_error_pattern or has_pause_pattern or has_confusion_pattern):
            # Keep tiny residual score only if multiple attempts exist, never enough to hijack drills
            return round(min(0.08, (errors / max(1, attempts)) * 0.12), 4)

        acc_component = min(1.0, max(0.0, (100.0 - ema_accuracy) / 30.0)) if has_error_pattern else 0.0
        pause_ratio = min(1.0, hesitations / max(1, self.min_hesitations * 2.5))
        lat_excess = min(1.0, max(0.0, (ema_latency_ms - self.baseline_ms) / 400.0))
        hes_component = max(pause_ratio, lat_excess)
        conf_component = min(1.0, confusion_hits / 7.0) if has_confusion_pattern else 0.0

        raw = (
            self.acc_weight * acc_component
            + self.hes_weight * hes_component
            + self.conf_weight * conf_component
        )
        confidence = min(1.0, attempts / max(1, self.min_attempts))
        return round(min(1.0, raw * (0.5 + 0.5 * confidence)), 4)

    def ingest_session(self, submission: SessionSubmit) -> dict[str, Any]:
        """Update compact SQLite aggregates with session accuracy, hesitations, and substitutions."""
        existing_keys = self.repo.get_key_stat_map(submission.user_id)
        existing_bigrams = self.repo.get_bigram_stat_map(submission.user_id)
        existing_words = self.repo.get_word_stat_map(submission.user_id)

        for cp in submission.confusion_pairs:
            if cp.expected_char == cp.typed_char:
                continue
            self.repo.upsert_confusion_pair(
                user_id=submission.user_id,
                expected_char=cp.expected_char,
                typed_char=cp.typed_char,
                count_delta=cp.count,
            )

        all_confusions = self.repo.get_confusion_pairs(submission.user_id, limit=200)
        confusion_by_expected: dict[str, int] = {}
        for row in all_confusions:
            exp = row["expected_char"]
            confusion_by_expected[exp] = confusion_by_expected.get(exp, 0) + int(row["error_count"])

        # Adapt baseline latency smoothly toward user's own median speed
        session_median = float(submission.median_latency_ms or self.baseline_ms)

        for ks in submission.key_stats:
            session_acc = max(0.0, min(100.0, ((ks.attempts - ks.errors) / ks.attempts) * 100.0))
            session_lat = min(self.max_clamp_ms, max(40.0, ks.avg_latency_ms))
            prev = existing_keys.get(ks.key_char)

            if prev:
                total_attempts = int(prev["attempts"]) + ks.attempts
                total_errors = int(prev["errors"]) + ks.errors
                total_hesitations = int(prev.get("hesitation_count", 0)) + ks.hesitations
                ema_acc = (self.alpha * session_acc) + ((1.0 - self.alpha) * float(prev["ema_accuracy"]))
                ema_lat = (self.alpha * session_lat) + ((1.0 - self.alpha) * float(prev["ema_latency_ms"]))
            else:
                total_attempts = ks.attempts
                total_errors = ks.errors
                total_hesitations = ks.hesitations
                ema_acc = session_acc
                ema_lat = session_lat

            weakness = self._compute_pattern_weakness(
                attempts=total_attempts,
                errors=total_errors,
                hesitations=total_hesitations,
                ema_accuracy=ema_acc,
                ema_latency_ms=ema_lat,
                confusion_hits=confusion_by_expected.get(ks.key_char, 0),
            )
            self.repo.upsert_key_stat(
                user_id=submission.user_id,
                key_char=ks.key_char,
                attempts_delta=ks.attempts,
                errors_delta=ks.errors,
                hesitations_delta=ks.hesitations,
                ema_accuracy=ema_acc,
                ema_latency_ms=ema_lat,
                weakness_score=weakness,
            )

        for bg in submission.bigram_stats:
            session_lat = min(self.max_clamp_ms, max(40.0, bg.avg_latency_ms))
            session_acc = max(0.0, min(100.0, ((bg.attempts - bg.errors) / bg.attempts) * 100.0))
            prev_bg = existing_bigrams.get(bg.bigram)
            if prev_bg:
                total_attempts = int(prev_bg["attempts"]) + bg.attempts
                total_errors = int(prev_bg["errors"]) + bg.errors
                ema_lat = (self.alpha * session_lat) + ((1.0 - self.alpha) * float(prev_bg["ema_latency_ms"]))
                prev_acc = max(0.0, ((int(prev_bg["attempts"]) - int(prev_bg["errors"])) / max(1, int(prev_bg["attempts"]))) * 100.0)
                blended_acc = (self.alpha * session_acc) + ((1.0 - self.alpha) * prev_acc)
            else:
                total_attempts = bg.attempts
                total_errors = bg.errors
                ema_lat = session_lat
                blended_acc = session_acc

            is_slow_bg = total_attempts >= 4 and ema_lat > session_median * 1.95
            bg_weakness = self._compute_pattern_weakness(
                attempts=total_attempts,
                errors=total_errors,
                hesitations=self.min_hesitations if is_slow_bg else 0,
                ema_accuracy=blended_acc,
                ema_latency_ms=ema_lat,
                confusion_hits=total_errors,
            )
            self.repo.upsert_bigram_stat(
                user_id=submission.user_id,
                bigram=bg.bigram,
                attempts_delta=bg.attempts,
                errors_delta=bg.errors,
                ema_latency_ms=ema_lat,
                weakness_score=bg_weakness,
            )

        for ws in submission.word_stats:
            clean_word = ws.word.strip().lower()
            if len(clean_word) < 2:
                continue
            session_lat = min(self.max_clamp_ms, max(60.0, ws.avg_latency_ms))
            prev_w = existing_words.get(clean_word)
            if prev_w:
                total_attempts = int(prev_w["attempts"]) + ws.attempts
                total_pauses = int(prev_w["pause_count"]) + ws.pauses
                total_errors = int(prev_w["error_count"]) + ws.errors
                ema_lat = (self.alpha * session_lat) + ((1.0 - self.alpha) * float(prev_w["ema_latency_ms"]))
            else:
                total_attempts = ws.attempts
                total_pauses = ws.pauses
                total_errors = ws.errors
                ema_lat = session_lat

            word_acc = max(0.0, 100.0 - (total_errors / max(1, total_attempts)) * 30.0)
            w_score = self._compute_pattern_weakness(
                attempts=total_attempts,
                errors=total_errors,
                hesitations=total_pauses,
                ema_accuracy=word_acc,
                ema_latency_ms=ema_lat,
                confusion_hits=total_errors,
            )
            self.repo.upsert_word_stat(
                user_id=submission.user_id,
                word=clean_word,
                attempts_delta=ws.attempts,
                pause_delta=ws.pauses,
                error_delta=ws.errors,
                ema_latency_ms=ema_lat,
                weakness_score=w_score,
            )

        return self.analyze(submission.user_id)

    @staticmethod
    def build_session_snapshot(submission: SessionSubmit) -> dict[str, Any]:
        """Create a compact per-key summary for historical weakness graphing."""
        snapshot: dict[str, Any] = {}
        for ks in submission.key_stats:
            acc = round(max(0.0, min(100.0, ((ks.attempts - ks.errors) / ks.attempts) * 100.0)), 1)
            lat = round(ks.avg_latency_ms)
            if ks.errors > 0 or ks.hesitations > 0 or ks.key_char in submission.weak_keys_targeted or ks.attempts >= 3:
                snapshot[ks.key_char] = {
                    "acc": acc,
                    "lat": lat,
                    "err": ks.errors,
                    "hes": ks.hesitations,
                }
        # Bound snapshot size to top 24 keys per session
        if len(snapshot) > 24:
            ranked = sorted(
                snapshot.items(),
                key=lambda kv: (kv[1]["err"] * 3 + kv[1]["hes"] * 2, kv[1]["lat"]),
                reverse=True,
            )[:24]
            snapshot = dict(ranked)
        return snapshot

    def analyze(self, user_id: int) -> dict[str, Any]:
        """Return confirmed recurring patterns (never single-typo noise) for silent adaptation."""
        key_stats = self.repo.get_key_stats(user_id)
        all_confusions = self.repo.get_confusion_pairs(user_id, limit=30)
        # Filter confusion pairs to recurring patterns only (>= min_confusions)
        recurring_confusions = [
            cp for cp in all_confusions if int(cp["error_count"]) >= self.min_confusions
        ]

        weak_keys = [
            row
            for row in key_stats
            if float(row["weakness_score"]) >= 0.14
        ][:6]

        bigrams = [
            b for b in self.repo.get_bigram_stats(user_id, limit=25)
            if float(b["weakness_score"]) >= 0.14
        ][:12]

        hesitated_words = [
            w for w in self.repo.get_word_stats(user_id, limit=30)
            if int(w["pause_count"]) >= 2 or int(w["error_count"]) >= 2 or float(w["weakness_score"]) >= 0.14
        ][:15]

        stat_by_key = {row["key_char"]: row for row in key_stats}
        practiced = sum(1 for ch in CORE_COVERAGE_KEYS if ch in stat_by_key and int(stat_by_key[ch]["attempts"]) >= 3)
        mastered = sum(
            1 for ch in CORE_COVERAGE_KEYS
            if ch in stat_by_key and int(stat_by_key[ch]["attempts"]) >= 5 and float(stat_by_key[ch]["ema_accuracy"]) >= 92.0
        )

        recommended_focus = [k["key_char"] for k in weak_keys]
        for cp in recurring_confusions[:3]:
            if cp["expected_char"] not in recommended_focus:
                recommended_focus.append(cp["expected_char"])

        return {
            "weak_keys": weak_keys,
            "all_key_stats": key_stats,
            "confusion_pairs": recurring_confusions,
            "weak_bigrams": bigrams,
            "hesitated_words": hesitated_words,
            "coverage_pct": round((practiced / len(CORE_COVERAGE_KEYS)) * 100.0, 1),
            "mastery_pct": round((mastered / len(CORE_COVERAGE_KEYS)) * 100.0, 1),
            "recommended_focus_keys": recommended_focus[:8],
        }
