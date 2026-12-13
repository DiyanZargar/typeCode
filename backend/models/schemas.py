"""Pydantic request and response schemas for KeyForge API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class UserCreate(BaseModel):
    username: str = Field(..., min_length=1, max_length=32, pattern=r"^[a-zA-Z0-9_-]+$")
    display_name: str = Field(..., min_length=1, max_length=48)
    theme: str | None = None


class UserUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=48)
    theme: str | None = None
    daily_goal_minutes: int | None = Field(default=None, ge=5, le=240)
    weekly_goal_minutes: int | None = Field(default=None, ge=15, le=1200)
    target_wpm: int | None = Field(default=None, ge=15, le=250)
    target_accuracy: float | None = Field(default=None, ge=70.0, le=100.0)


class KeyStatInput(BaseModel):
    key_char: str = Field(..., min_length=1, max_length=8)
    attempts: int = Field(..., ge=1)
    errors: int = Field(..., ge=0)
    hesitations: int = Field(default=0, ge=0)
    avg_latency_ms: float = Field(..., ge=0.0, le=10000.0)


class ConfusionPairInput(BaseModel):
    expected_char: str = Field(..., min_length=1, max_length=8)
    typed_char: str = Field(..., min_length=1, max_length=8)
    count: int = Field(..., ge=1)


class BigramStatInput(BaseModel):
    bigram: str = Field(..., min_length=2, max_length=8)
    attempts: int = Field(..., ge=1)
    errors: int = Field(..., ge=0)
    avg_latency_ms: float = Field(..., ge=0.0, le=10000.0)


class WordStatInput(BaseModel):
    word: str = Field(..., min_length=1, max_length=32)
    attempts: int = Field(..., ge=1)
    pauses: int = Field(default=0, ge=0)
    errors: int = Field(default=0, ge=0)
    avg_latency_ms: float = Field(..., ge=0.0, le=10000.0)


class SessionSubmit(BaseModel):
    user_id: int = Field(..., ge=1)
    mode: Literal["time", "words", "quote", "code", "zen", "custom", "adaptive", "lesson", "learn_code", "complexity"]
    sub_mode: str = Field(default="standard", max_length=40)
    lesson_id: str | None = Field(default=None, max_length=64)
    course_language: str | None = Field(default=None, max_length=32)
    duration_seconds: float = Field(..., gt=0.1, le=7200.0)
    wpm: float = Field(..., ge=0.0, le=350.0)
    raw_wpm: float = Field(..., ge=0.0, le=400.0)
    accuracy: float = Field(..., ge=0.0, le=100.0)
    consistency: float = Field(default=100.0, ge=0.0, le=100.0)
    median_latency_ms: float = Field(default=180.0, ge=20.0, le=5000.0)
    total_chars: int = Field(..., ge=0)
    correct_chars: int = Field(..., ge=0)
    error_chars: int = Field(..., ge=0)
    weak_keys_targeted: list[str] = Field(default_factory=list)
    key_stats: list[KeyStatInput] = Field(default_factory=list)
    confusion_pairs: list[ConfusionPairInput] = Field(default_factory=list)
    bigram_stats: list[BigramStatInput] = Field(default_factory=list)
    word_stats: list[WordStatInput] = Field(default_factory=list)


class PracticeRequest(BaseModel):
    user_id: int = Field(default=1, ge=1)
    mode: Literal["time", "words", "quote", "code", "zen", "custom"] = "time"
    word_count: int = Field(default=30, ge=5, le=300)
    include_punctuation: bool = False
    include_numbers: bool = False
    language: str | None = Field(default=None, max_length=32)
    focus_keys: list[str] = Field(default_factory=list)
    custom_text: str | None = Field(default=None, max_length=4000)


class FlushRequest(BaseModel):
    user_id: int | None = Field(default=None, ge=1)
    keep_recent_sessions: int | None = Field(default=None, ge=0, le=500)
    prune_low_signal: bool = True
    reset_weakness_data: bool = False
    vacuum: bool = True
