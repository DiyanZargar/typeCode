# TypeCode

**TypeCode** is a minimal, local-first adaptive touch-typing studio built with **Python**, **FastAPI**, **SQLite**, and a **modular vanilla ES6 frontend**.

It combines a distraction-free Monkeytype-style Playground, a 600-lesson 10-finger curriculum, and a deterministic (zero-AI) self-learning engine that detects recurring substitution patterns and unusual key hesitation pauses—automatically tailoring your next round to strengthen weak keys.

---

## Highlights

- **Minimal, Sidebar-Free UI**
  - Lands on a clean **Home** dashboard with **Lessons** and **Playground** entry cards, Time Spent rings, Speed bar charts, and Accuracy/Coverage stats.
  - Contextual `← Back` navigation remembers where you came from (including opening Settings from Playground or inside a Lesson) and preserves your route across page reloads via URL hash routing.
- **Silent Self-Learning Engine (Zero AI)**
  - **Pattern Filtering:** Ignores isolated one-off typos (`1×`) so occasional slips never hijack your practice.
  - **Substitution & Hesitation Detection:** Tracks recurring character substitutions (e.g., typing `v` instead of `c`, or `w` instead of `e`) and flags **unusual key hesitation pauses** (`> 2.1×` your personal median keystroke latency).
  - **Automatic Next-Round Adaptation:** Playground (`words` & `time` modes) silently blends targeted real words and pronounceable phonotactic pseudo-words into your next round.
- **10-Stage, 600-Lesson Curriculum**
  - Progresses systematically from **2 index fingers (`F` & `J`)** to **4, 6, and all 10 fingers**, plus `Shift`, `Tab`, `Enter`, `Backspace`, numbers (`1–0`), punctuation, code pipelines (`|`) & brackets, and adaptive mastery.
- **Transparent Minimal Keyboard & Translucent Hands**
  - Toggleable virtual keyboard and anatomically contoured translucent SVG hands (`Both`, `Left`, `Right`, or `Off`) in both **Playground** and **Lessons**.
- **Creamy Gasket-Mounted Keyboard Audio**
  - Zero-dependency Web Audio synthesizer producing a deep, thocky PBT bottom-out sound with deeper stabilizer resonance on `Space`, `Enter`, and `Backspace`.
- **Modular Themes (Separate Files)**
  - Defaults to **Vira Forest** (`themes/vira-forest.json`), with 11 additional themes (`vira-carbon`, `vira-ocean`, `bushido`, `serika-dark`, `botanical`, `nord`, `dracula`, `catppuccin-mocha`, `gruvbox-dark`, `tokyo-night`, `paper-light`) discovered dynamically from `themes/`.
- **Lightweight SQLite Storage & Auto-Compaction**
  - Stores compact EMA aggregates instead of unbounded raw keystroke logs, with WAL mode, `INCREMENTAL` auto-vacuum, and automatic periodic pruning.

---

## Architecture

```text
typecode/
├── config/
│   ├── defaults.json              # Externalized app, retention, adaptive & practice config
│   └── settings.py                # Typed settings loader with env overrides
├── data/
│   ├── curriculum_blueprint.json  # 10-stage, 600-lesson progression definition
│   ├── keyboard_layout.json       # Full ANSI QWERTY geometry & finger assignments
│   ├── quotes.json                # Curated passages for Quote mode
│   └── words_en.json              # Vocabulary + phonotactic onset/nucleus/coda tables
├── themes/                        # Independent JSON theme files (Vira Forest default)
├── backend/
│   ├── core/                      # BaseRepository, BaseAnalyzer, BaseGenerator, DatabaseManager, ThemeRegistry
│   ├── models/                    # Pydantic request/response schemas
│   ├── repositories/              # User, Session, Telemetry, and Lesson SQLite repositories
│   ├── engines/                   # AdaptiveEngine, WordPracticeGenerator, LessonGenerator, RetentionManager
│   ├── api/                       # FastAPI routers (users, practice, sessions, lessons, themes, maintenance)
│   └── main.py                    # FastAPI application factory
├── frontend/
│   ├── css/                       # Modular tokens, base layout, components, keyboard & view styles
│   └── js/                        # ES6 modules (app, api, themeManager, audioEngine, typingEngine, keyboardRenderer, views)
├── tests/                         # Pytest suite covering adaptive logic, generators, retention & API
├── run.py                         # Local Uvicorn launcher
└── pyproject.toml
```

---

## 10-Finger Curriculum Overview

| Stage | Focus | Lessons |
| :---: | :--- | :---: |
| **1** | **2 Fingers:** Index Anchors (`F`, `J`, `G`, `H`, `R`, `U`, `T`, `Y`, `V`, `B`, `N`, `M`) | 50 |
| **2** | **4 Fingers:** Add Middle Fingers (`D`, `K`, `E`, `I`, `C`, `,`) | 60 |
| **3** | **6 Fingers:** Add Ring Fingers (`S`, `L`, `W`, `O`, `X`, `.`) | 70 |
| **4** | **8/10 Fingers:** Pinkies & Full Alphabet (`A`, `;`, `Q`, `P`, `Z`, `/`) | 70 |
| **5** | **Capitals:** Opposite-Hand `Shift` & CamelCase | 60 |
| **6** | **Control Keys:** `Tab`, `Enter`, & `Backspace` Recovery | 50 |
| **7** | **Number Row:** Left Digits (`1–5`), Right Digits (`6–0`), Mixed | 60 |
| **8** | **Punctuation:** Prose, Contractions, Colons, Quotes | 60 |
| **9** | **Code Symbols:** Pipelines (`\|`), Brackets (`() [] {}`), Operators | 70 |
| **10** | **Mastery:** Double Letters, Pseudo-Words & Adaptive Flow | 50 |

---

## Quick Start

### Option 1: Automatic Startup Service (Recommended)

Run once after cloning to install dependencies and enable **TypeCode** to start automatically on boot/login:

```bash
./scripts/setup.sh
```

Then open **http://127.0.0.1:8080** anytime—no manual terminal launch needed.

Manage the background service anytime:

```bash
# Linux (systemd) or macOS (launchd)
./scripts/service.sh status
./scripts/service.sh disable   # Stop and disable startup launch
./scripts/service.sh enable    # Re-enable and start on boot

# Or directly on Linux with systemd:
sudo systemctl enable --now typecode
sudo systemctl disable --now typecode
```

### Option 2: Manual Foreground Run

```bash
uv sync
uv run python run.py
```

Open **http://127.0.0.1:8080** in your browser.

### Environment Overrides (Optional)

- `TYPECODE_HOST` (default `127.0.0.1`)
- `TYPECODE_PORT` (default `8080`)
- `TYPECODE_STORAGE_DIR` (default `./storage`)
- `TYPECODE_DB_PATH` (default `./storage/typecode.db`)

---

## Running Tests

```bash
uv run pytest -v
```
