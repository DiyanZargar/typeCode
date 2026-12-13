"""Application dependency container wiring repositories, engines, and config."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from fastapi import Request

from backend.core.database import DatabaseManager
from backend.core.theme_registry import ThemeRegistry
from backend.engines.adaptive_engine import AdaptiveEngine
from backend.engines.complexity_engine import ComplexityRegistry
from backend.engines.course_engine import CourseRegistry
from backend.engines.generators import LessonGenerator, WordPracticeGenerator
from backend.engines.retention_manager import RetentionManager
from backend.repositories.complexity_repo import ComplexityRepository
from backend.repositories.course_repo import CourseRepository
from backend.repositories.lesson_repo import LessonRepository
from backend.repositories.session_repo import SessionRepository
from backend.repositories.telemetry_repo import TelemetryRepository
from backend.repositories.user_repo import UserRepository
from config.settings import AppSettings


def _load_json(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


@dataclass
class AppContainer:
    """Holds initialized singletons bound to FastAPI app.state."""

    settings: AppSettings
    db: DatabaseManager
    themes: ThemeRegistry
    keyboard_layout: dict[str, Any]
    user_repo: UserRepository
    session_repo: SessionRepository
    telemetry_repo: TelemetryRepository
    lesson_repo: LessonRepository
    course_repo: CourseRepository
    complexity_repo: ComplexityRepository
    adaptive_engine: AdaptiveEngine
    word_generator: WordPracticeGenerator
    lesson_generator: LessonGenerator
    course_registry: CourseRegistry
    complexity_registry: ComplexityRegistry
    retention_manager: RetentionManager

    @classmethod
    def build(cls, settings: AppSettings) -> AppContainer:
        db = DatabaseManager(settings.db_path, settings.database)
        themes = ThemeRegistry(
            themes_dir=settings.themes_dir,
            default_theme=settings.app["default_theme"],
        )
        words_data = _load_json(settings.data_dir / "words_en.json")
        quotes_data = _load_json(settings.data_dir / "quotes.json")
        blueprint_data = _load_json(settings.data_dir / "curriculum_blueprint.json")
        keyboard_layout = _load_json(settings.data_dir / "keyboard_layout.json")

        user_repo = UserRepository(db)
        session_repo = SessionRepository(db)
        telemetry_repo = TelemetryRepository(db)
        lesson_repo = LessonRepository(db)
        course_repo = CourseRepository(db)
        complexity_repo = ComplexityRepository(db)

        adaptive_engine = AdaptiveEngine(telemetry_repo, settings.adaptive)
        word_generator = WordPracticeGenerator(
            words_data=words_data,
            quotes_data=quotes_data,
            practice_cfg=settings.practice,
            adaptive_cfg=settings.adaptive,
        )
        lesson_generator = LessonGenerator(
            blueprint_data=blueprint_data,
            words_data=words_data,
            practice_cfg=settings.practice,
            word_generator=word_generator,
        )
        course_registry = CourseRegistry(
            courses_dir=settings.data_dir / "courses",
            words_data=words_data,
            practice_cfg=settings.practice,
        )
        complexity_registry = ComplexityRegistry(
            complexities_dir=settings.data_dir / "complexities",
            words_data=words_data,
            practice_cfg=settings.practice,
        )
        retention_manager = RetentionManager(
            db=db,
            user_repo=user_repo,
            session_repo=session_repo,
            telemetry_repo=telemetry_repo,
            retention_cfg=settings.retention,
        )

        # Ensure at least one default local user exists on startup
        user_repo.ensure_default_user(
            default_theme=settings.app["default_theme"],
            daily_goal=int(settings.app["default_daily_goal_minutes"]),
            weekly_goal=int(settings.app["default_weekly_goal_minutes"]),
            target_wpm=int(settings.app["default_target_wpm"]),
            target_acc=float(settings.app["default_target_accuracy"]),
        )

        return cls(
            settings=settings,
            db=db,
            themes=themes,
            keyboard_layout=keyboard_layout,
            user_repo=user_repo,
            session_repo=session_repo,
            telemetry_repo=telemetry_repo,
            lesson_repo=lesson_repo,
            course_repo=course_repo,
            complexity_repo=complexity_repo,
            adaptive_engine=adaptive_engine,
            word_generator=word_generator,
            lesson_generator=lesson_generator,
            course_registry=course_registry,
            complexity_registry=complexity_registry,
            retention_manager=retention_manager,
        )


def get_container(request: Request) -> AppContainer:
    return request.app.state.container
