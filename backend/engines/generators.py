"""Deterministic word, pseudo-word, quote, and 600-lesson curriculum generators (zero AI)."""

from __future__ import annotations

import random
import string
from collections import Counter
from typing import Any

from backend.core.base import BaseGenerator


class WordPracticeGenerator(BaseGenerator):
    """Generates typing prompts that silently adapt to recurring error patterns and hesitation pauses."""

    def __init__(
        self,
        words_data: dict[str, Any],
        quotes_data: list[dict[str, Any]],
        practice_cfg: dict[str, Any],
        adaptive_cfg: dict[str, Any],
    ) -> None:
        super().__init__(words_data, practice_cfg)
        self.quotes = quotes_data
        self.adaptive_cfg = adaptive_cfg
        phon = words_data.get("phonotactics", {})
        self.onsets: list[str] = list(phon.get("onsets", ["c", "v", "w", "e", "s", "t", "r"]))
        self.nuclei: list[str] = list(phon.get("nuclei", ["a", "e", "i", "o", "u"]))
        self.codas: list[str] = list(phon.get("codas", ["", "c", "v", "w", "n", "r", "t"]))
        self.punct_pool: list[str] = list(practice_cfg.get("punctuation_symbols", [".", ",", ";", "!", "?"]))
        self._words_by_char: dict[str, list[str]] = {
            ch: [w for w in self._dictionary if ch in w.lower()]
            for ch in string.ascii_lowercase
        }

    def _pick_coverage_words(
        self,
        count: int,
        existing_tokens: list[str],
        rng: random.Random,
    ) -> list[str]:
        """Select real dictionary words covering missing and under-represented keyboard keys."""
        if count <= 0:
            return []
        picked: list[str] = []
        char_counts: Counter[str] = Counter(
            c for tok in existing_tokens for c in tok.lower() if c.isalpha()
        )
        missing = [ch for ch in string.ascii_lowercase if char_counts[ch] == 0]
        rng.shuffle(missing)

        for ch in missing:
            if len(picked) >= count:
                break
            if char_counts[ch] > 0:
                continue
            pool = self._words_by_char.get(ch) or self._dictionary
            word = rng.choice(pool)
            picked.append(word)
            for c in word.lower():
                if c.isalpha():
                    char_counts[c] += 1

        while len(picked) < count:
            # Prefer a balance between rarest keys so far and uniform natural words
            if rng.random() < 0.55:
                rarest = min(string.ascii_lowercase, key=lambda c: (char_counts[c], rng.random()))
                pool = self._words_by_char.get(rarest) or self._dictionary
                word = rng.choice(pool)
            else:
                word = rng.choice(self._dictionary)
            picked.append(word)
            for c in word.lower():
                if c.isalpha():
                    char_counts[c] += 1

        return picked

    def build_pseudoword(
        self,
        target_chars: list[str],
        confusion_bigrams: list[str],
        rng: random.Random,
    ) -> str:
        """Synthesize a pronounceable non-dictionary 'good word' rich in target characters."""
        alpha_targets = [c.lower() for c in target_chars if c.isalpha()]
        if not alpha_targets:
            alpha_targets = ["e", "w", "c", "v"]

        matching_onsets = [o for o in self.onsets if any(t in o for t in alpha_targets)] or self.onsets
        matching_nuclei = [n for n in self.nuclei if any(t in n for t in alpha_targets)] or self.nuclei
        matching_codas = [c for c in self.codas if c and any(t in c for t in alpha_targets)] or [c for c in self.codas if c]

        syllables = rng.choice([1, 2, 2])
        parts: list[str] = []
        for idx in range(syllables):
            onset = rng.choice(matching_onsets if idx == 0 or rng.random() < 0.7 else self.onsets)
            nucleus = rng.choice(matching_nuclei if rng.random() < 0.75 else self.nuclei)
            coda = rng.choice(matching_codas) if (idx == syllables - 1 or rng.random() < 0.35) else ""
            parts.append(f"{onset}{nucleus}{coda}")

        word = "".join(parts)
        if confusion_bigrams and rng.random() < 0.35 and len(word) < 7:
            bg = rng.choice(confusion_bigrams)
            if bg.isalpha() and bg not in word:
                word = f"{word}{bg}"
        return word[:9]

    def _inject_numbers(
        self,
        tokens: list[str],
        weak_digits: list[str],
        rng: random.Random,
        ratio: float = 0.22,
    ) -> list[str]:
        result: list[str] = []
        digits = list("0123456789")
        unused_digits = digits.copy()
        rng.shuffle(unused_digits)
        for tok in tokens:
            result.append(tok)
            if rng.random() < ratio:
                length = rng.randint(2, 4)
                num_chars: list[str] = []
                for _ in range(length):
                    if weak_digits and rng.random() < 0.45:
                        num_chars.append(rng.choice(weak_digits))
                    elif unused_digits:
                        num_chars.append(unused_digits.pop())
                    else:
                        num_chars.append(rng.choice(digits))
                result.append("".join(num_chars))
        return result[: len(tokens)]

    def _apply_punctuation(
        self,
        tokens: list[str],
        weak_punct: list[str],
        rng: random.Random,
        ratio: float = 0.28,
    ) -> list[str]:
        result: list[str] = []
        active_pool = weak_punct if weak_punct else self.punct_pool
        general_cycle = list(self.punct_pool)
        rng.shuffle(general_cycle)
        for idx, tok in enumerate(tokens):
            updated = tok
            if idx == 0 or (idx > 0 and result[-1].endswith((".", "!", "?"))):
                updated = updated.capitalize()
            if rng.random() < ratio:
                if weak_punct and rng.random() < 0.45:
                    sym = rng.choice(active_pool)
                else:
                    if not general_cycle:
                        general_cycle = list(self.punct_pool)
                        rng.shuffle(general_cycle)
                    sym = general_cycle.pop()
                if sym in ("(", "[", "{"):
                    pair = {"(": ")", "[": "]", "{": "}"}[sym]
                    updated = f"{sym}{updated}{pair}"
                elif sym in ("\"", "'"):
                    updated = f"{sym}{updated}{sym}"
                elif sym in ("-", "_", "/", "|", "=", "+"):
                    partner = rng.choice(self._dictionary[:120])
                    updated = f"{updated}{sym}{partner}"
                else:
                    updated = f"{updated}{sym}"
            result.append(updated)
        return result

    def generate(
        self,
        mode: str = "words",
        word_count: int = 30,
        include_punctuation: bool = False,
        include_numbers: bool = False,
        focus_keys: list[str] | None = None,
        weakness_profile: dict[str, Any] | None = None,
        custom_text: str | None = None,
        seed: int | None = None,
    ) -> dict[str, Any]:
        rng = random.Random(seed)
        profile = weakness_profile or {}

        if mode == "custom" and custom_text and custom_text.strip():
            cleaned = " ".join(custom_text.strip().split())
            return {
                "mode": mode,
                "text": cleaned,
                "tokens": cleaned.split(" "),
                "targeted_keys": [],
                "source": "Custom",
            }

        if mode == "quote" and self.quotes:
            quote = rng.choice(self.quotes)
            return {
                "mode": "quote",
                "text": quote["text"],
                "tokens": quote["text"].split(" "),
                "targeted_keys": [],
                "source": quote.get("source", "Quote"),
            }

        target_weights: dict[str, float] = {}
        targeted_keys: list[str] = []

        if focus_keys:
            for k in focus_keys:
                target_weights[k] = 2.0
                target_weights[k.lower()] = 2.0
                targeted_keys.append(k)
        else:
            for wk in profile.get("weak_keys", []):
                ch = wk["key_char"]
                score = max(0.3, float(wk.get("weakness_score", 0.4)) * 3.0)
                target_weights[ch] = score
                target_weights[ch.lower()] = max(target_weights.get(ch.lower(), 0.0), score)
                if ch not in targeted_keys:
                    targeted_keys.append(ch)

        confusion_pairs = profile.get("confusion_pairs", [])
        confusion_bigrams: list[str] = []
        for cp in confusion_pairs[:8]:
            exp_c = cp["expected_char"].lower()
            typ_c = cp["typed_char"].lower()
            if exp_c.isalpha() and typ_c.isalpha():
                confusion_bigrams.append(f"{exp_c}{typ_c}")
                confusion_bigrams.append(f"{typ_c}{exp_c}")
                target_weights[exp_c] = target_weights.get(exp_c, 0.0) + 1.5
                target_weights[typ_c] = target_weights.get(typ_c, 0.0) + 0.8
                if cp["expected_char"] not in targeted_keys:
                    targeted_keys.append(cp["expected_char"])

        for bg in profile.get("weak_bigrams", [])[:6]:
            b = bg["bigram"].lower()
            if b.isalpha() and b not in confusion_bigrams:
                confusion_bigrams.append(b)

        weak_digits = [k for k in targeted_keys if k.isdigit()]
        weak_punct = [k for k in targeted_keys if k in self.punct_pool]

        tokens: list[str] = []
        has_patterns = bool(target_weights or confusion_bigrams)
        if has_patterns:
            # Blend confirmed weakness targeting (~48%) with guaranteed full-keyboard coverage (~52%)
            scored_words = sorted(
                self._dictionary,
                key=lambda w: self.score_token_for_targets(w, target_weights, confusion_bigrams),
                reverse=True,
            )
            top_pool = scored_words[: max(45, len(scored_words) // 5)]
            weak_ratio = float(self.adaptive_cfg.get("weak_word_ratio", 0.48))
            pseudo_ratio = float(self.adaptive_cfg.get("pseudoword_ratio", 0.22))
            weak_count = max(1, int(round(word_count * weak_ratio)))

            for _ in range(weak_count):
                if rng.random() < pseudo_ratio:
                    tokens.append(self.build_pseudoword(targeted_keys, confusion_bigrams, rng))
                else:
                    tokens.append(rng.choice(top_pool))

            tokens.extend(self._pick_coverage_words(word_count - len(tokens), tokens, rng))
            rng.shuffle(tokens)
        else:
            tokens.extend(self._pick_coverage_words(word_count, [], rng))
            rng.shuffle(tokens)

        if include_numbers:
            tokens = self._inject_numbers(tokens, weak_digits, rng)
        if include_punctuation:
            tokens = self._apply_punctuation(tokens, weak_punct, rng)

        text = self.join_tokens(tokens)
        return {
            "mode": mode,
            "text": text,
            "tokens": tokens,
            "targeted_keys": targeted_keys[:8],
            "source": "Adaptive English" if has_patterns else "English",
        }


class LessonGenerator(BaseGenerator):
    """Expands the 10-stage curriculum blueprint into 600 progressive touch-typing lessons."""

    def __init__(
        self,
        blueprint_data: dict[str, Any],
        words_data: dict[str, Any],
        practice_cfg: dict[str, Any],
        word_generator: WordPracticeGenerator,
    ) -> None:
        super().__init__(words_data, practice_cfg)
        self.word_generator = word_generator
        self.stages: list[dict[str, Any]] = []
        self.lessons: list[dict[str, Any]] = []
        self._by_id: dict[str, dict[str, Any]] = {}
        self._build_curriculum(blueprint_data)

    def _build_curriculum(self, blueprint_data: dict[str, Any]) -> None:
        global_order = 1
        for stage in blueprint_data.get("stages", []):
            stage_id = stage["id"]
            lesson_count = int(stage["lesson_count"])
            tracks = stage["tracks"]
            base_wpm = int(stage["base_wpm"])
            min_acc = float(stage["min_accuracy"])

            stage_lessons: list[str] = []
            for idx in range(lesson_count):
                track = tracks[min(len(tracks) - 1, (idx * len(tracks)) // lesson_count)]
                track_step = (idx % max(1, lesson_count // len(tracks))) + 1
                lesson_id = f"lesson-{global_order:03d}"
                # Make each lesson a comfortable medium length (~36-50 tokens)
                word_count = 36 + min(14, (idx * 14) // max(1, lesson_count - 1))
                target_wpm = base_wpm + ((idx * 14) // max(1, lesson_count - 1))

                lesson = {
                    "id": lesson_id,
                    "order": global_order,
                    "stage_id": stage_id,
                    "stage_order": int(stage["order"]),
                    "stage_title": stage["title"],
                    "finger_count": int(stage["finger_count"]),
                    "title": f"{track['title']} • Part {track_step}",
                    "description": stage["subtitle"],
                    "target_keys": list(track.get("keys", [])),
                    "tokens": list(track.get("tokens", [])),
                    "mode": track.get("mode", "mixed"),
                    "min_accuracy": min_acc,
                    "target_wpm": target_wpm,
                    "word_count": word_count,
                }
                self.lessons.append(lesson)
                self._by_id[lesson_id] = lesson
                stage_lessons.append(lesson_id)
                global_order += 1

            self.stages.append(
                {
                    "id": stage_id,
                    "order": int(stage["order"]),
                    "title": stage["title"],
                    "subtitle": stage["subtitle"],
                    "finger_count": int(stage["finger_count"]),
                    "lesson_count": lesson_count,
                    "lesson_ids": stage_lessons,
                }
            )

    def list_stages_with_progress(self, progress_map: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
        result: list[dict[str, Any]] = []
        for st in self.stages:
            completed = sum(1 for lid in st["lesson_ids"] if progress_map.get(lid, {}).get("completed"))
            stars = sum(int(progress_map.get(lid, {}).get("stars", 0)) for lid in st["lesson_ids"])
            result.append(
                {
                    "id": st["id"],
                    "order": st["order"],
                    "title": st["title"],
                    "subtitle": st["subtitle"],
                    "finger_count": st["finger_count"],
                    "lesson_count": st["lesson_count"],
                    "completed_count": completed,
                    "stars": stars,
                    "max_stars": st["lesson_count"] * 3,
                    "first_lesson_id": st["lesson_ids"][0] if st["lesson_ids"] else None,
                }
            )
        return result

    def list_lessons(
        self,
        progress_map: dict[str, dict[str, Any]],
        stage_id: str | None = None,
    ) -> list[dict[str, Any]]:
        enriched: list[dict[str, Any]] = []
        prev_completed = True
        for lesson in self.lessons:
            prog = progress_map.get(lesson["id"], {})
            completed = bool(prog.get("completed", 0))
            unlocked = prev_completed or completed
            prev_completed = completed

            if stage_id and lesson["stage_id"] != stage_id:
                continue

            enriched.append(
                {
                    "id": lesson["id"],
                    "order": lesson["order"],
                    "stage_id": lesson["stage_id"],
                    "stage_title": lesson["stage_title"],
                    "finger_count": lesson["finger_count"],
                    "title": lesson["title"],
                    "description": lesson["description"],
                    "target_keys": lesson["target_keys"],
                    "min_accuracy": lesson["min_accuracy"],
                    "target_wpm": lesson["target_wpm"],
                    "word_count": lesson["word_count"],
                    "attempts": int(prog.get("attempts", 0)),
                    "best_wpm": float(prog.get("best_wpm", 0.0)),
                    "best_accuracy": float(prog.get("best_accuracy", 0.0)),
                    "stars": int(prog.get("stars", 0)),
                    "completed": completed,
                    "unlocked": unlocked,
                }
            )
        return enriched

    def is_lesson_unlocked(self, lesson_id: str, progress_map: dict[str, dict[str, Any]]) -> bool:
        lesson = self._by_id.get(lesson_id)
        if not lesson:
            return False
        order = int(lesson["order"])
        if order <= 1:
            return True
        if progress_map.get(lesson_id, {}).get("completed"):
            return True
        prev_id = f"lesson-{order - 1:03d}"
        return bool(progress_map.get(prev_id, {}).get("completed"))

    def get_lesson(self, lesson_id: str) -> dict[str, Any] | None:
        return self._by_id.get(lesson_id)

    def generate(
        self,
        lesson_id: str,
        weakness_profile: dict[str, Any] | None = None,
        seed: int | None = None,
    ) -> dict[str, Any]:
        lesson = self._by_id.get(lesson_id)
        if not lesson:
            raise KeyError(f"Unknown lesson_id: {lesson_id}")

        # Deterministic per-lesson seed unless overridden, so Lesson N always stays consistent
        rng = random.Random(seed if seed is not None else lesson["order"] * 7919)
        mode = lesson["mode"]
        word_count = int(lesson["word_count"])
        target_keys = list(lesson["target_keys"])
        preset_tokens = list(lesson["tokens"])

        if mode == "adaptive":
            generated = self.word_generator.generate(
                mode="words",
                word_count=word_count,
                weakness_profile=weakness_profile,
                seed=seed,
            )
            return {**generated, "mode": "lesson", "lesson": lesson}

        if mode == "quote":
            generated = self.word_generator.generate(
                mode="quote",
                word_count=word_count,
                include_punctuation=True,
                seed=rng.randint(1, 100000),
            )
            return {**generated, "mode": "lesson", "lesson": lesson}

        if mode == "pseudoword":
            tokens = [self.word_generator.build_pseudoword(target_keys, [], rng) for _ in range(word_count)]
            text = self.join_tokens(tokens)
            return {
                "mode": "lesson",
                "text": text,
                "tokens": tokens,
                "targeted_keys": target_keys,
                "source": lesson["title"],
                "lesson": lesson,
            }

        if mode == "multiline":
            lines = []
            for _ in range(4):
                line_words = [rng.choice(preset_tokens) for _ in range(5)]
                lines.append(" ".join(line_words))
            text = "\n".join(lines)
            return {
                "mode": "lesson",
                "text": text,
                "tokens": text.split(),
                "targeted_keys": target_keys,
                "source": lesson["title"],
                "lesson": lesson,
            }

        if mode == "tabbed":
            lines = []
            for i in range(4):
                indent = "\t" if i % 2 == 1 else ""
                line_words = [rng.choice(preset_tokens) for _ in range(4)]
                lines.append(f"{indent}{' '.join(line_words)}")
            text = "\n".join(lines)
            return {
                "mode": "lesson",
                "text": text,
                "tokens": text.split(),
                "targeted_keys": target_keys,
                "source": lesson["title"],
                "lesson": lesson,
            }

        if preset_tokens:
            # Progressively emphasize later tokens within the track as lesson order increases
            tokens = [rng.choice(preset_tokens) for _ in range(word_count)]
            if lesson["stage_order"] >= 2 and mode == "mixed":
                alpha_targets = [k for k in target_keys if k.isalpha()]
                if len(alpha_targets) >= 3:
                    for idx in range(4, len(tokens), 5):
                        tokens[idx] = self.word_generator.build_pseudoword(alpha_targets, [], rng)
            text = self.join_tokens(tokens)
            return {
                "mode": "lesson",
                "text": text,
                "tokens": tokens,
                "targeted_keys": target_keys,
                "source": lesson["title"],
                "lesson": lesson,
            }

        generated = self.word_generator.generate(
            mode="words",
            word_count=word_count,
            focus_keys=target_keys,
            seed=rng.randint(1, 100000),
        )
        return {**generated, "mode": "lesson", "lesson": lesson}
