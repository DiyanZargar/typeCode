# TypeCode

**TypeCode** is a minimal, ultra-lightweight, local-first adaptive touch-typing studio built with **Python**, **FastAPI**, **SQLite**, and a **modular vanilla ES6 frontend**.

It combines a distraction-free Monkeytype-style **Playground** (including untimed `code` snippet mode), a **600-lesson sequential 10-finger curriculum**, a **Learn Code** split-screen multi-language programming curriculum, **interactive Progress & Weakness Graphs**, and a deterministic (zero-AI) self-learning engine that detects recurring substitution patterns, key hesitations, and word-level pauses—automatically tailoring your next round.

---

## Key Features

- **Minimal, Sidebar-Free UI**
  - Lands on a clean **Home** dashboard with **Playground**, **Lessons** (`Start` / `Continue`), **Learn Code**, and **Complexities**, plus **Graphs**, Time Spent rings, Speed bar charts, and Accuracy/Coverage stats.
  - Contextual `← Back` navigation remembers where you came from (e.g., opening Settings from Playground returns to Playground; Back from a Lesson returns to Home) and preserves your route across reloads via URL hash routing (`#home`, `#playground`, `#lessons/lesson-001`, `#learn-code`, `#complexities`, `#graphs`, `#settings`).
- **Playground Code Mode (`time`, `words`, `quote`, `zen`, `code`, `custom`)**
  - Selecting `code` displays a language selector (`Python`, `JavaScript`, `TypeScript`, `React`, `Java`, `SQL`, `Bash Scripting`, `PostgreSQL`) and runs **untimed** code snippets while saving WPM, accuracy, and history records.
- **Learn Code Split-Screen Curriculum (`#learn-code`)**
  - Dedicated concept-first coding studio covering **Python**, **JavaScript**, **TypeScript**, **React**, **Java**, **SQL**, **Bash Scripting**, and **PostgreSQL** with modular per-language knowledge bases under `data/courses/<lang>/`.
  - Features sequentially locked topics (`Topics` list), untimed code typing on the left, and live **How this code works**, **Line-by-line walkthrough**, **AI-Forward Concept**, and **Expected output** panels on the right, progressing from primitives, bounded counters (`0–100`), data structures, file I/O, and OOP to **DSA** and mini-projects.
- **Complexities — Complete LeetCode DSA Pattern Studio (`#complexities`)**
  - Browse **130 core LeetCode DSA problems** across all **18 classic pattern categories** (`Arrays & Hashing`, `Two Pointers`, `Sliding Window`, `Stack & Monotonic Stack`, `Binary Search & Search on Answer`, `Linked Lists`, `Trees & BST`, `Tries`, `Heap & Priority Queue`, `Backtracking`, `Graphs (BFS, DFS & Union-Find)`, `Advanced Graphs (Dijkstra, MST & Bellman-Ford)`, `1D Dynamic Programming`, `2D Dynamic Programming`, `Greedy Algorithms`, `Intervals`, `Math & Geometry`, `Bit Manipulation`) with search, pattern dropdown, and difficulty filters.
  - Each problem provides the full **Problem Statement & Examples**, language-agnostic **Pseudocode**, **Complexity Intuition**, and optimal **Typed Solutions** switchable across **Python**, **JavaScript**, **TypeScript**, and **Java**.
- **Silent Self-Learning Engine (Zero AI)**
  - **Pattern Filtering:** Ignores isolated one-off typos (`1×`) so occasional slips never hijack your practice.
  - **Substitutions, Key Hesitations & Word Pauses:** Tracks recurring character substitutions (e.g., typing `v` instead of `c`, `w` instead of `e`), unusual key hesitation pauses (`> 2.1×` your personal median keystroke latency), and word-level pauses (`word_stats`).
  - **Automatic Next-Round Adaptation:** Playground (`words` & `time` modes) silently blends targeted real words and pronounceable phonotactic pseudo-words into your next round.
- **Sequential Locked 10-Finger Curriculum (600 Lessons)**
  - One unified sequential path (`Lesson 1` → `Lesson 600`) where each lesson is **locked** (`🔒`) until you pass the previous one.
  - Progresses systematically from **2 index fingers (`F` & `J`, `G`, `H`)** → **3, 4, 5, 6, 7, and all 10 fingers**, then `Shift` capitals, `Tab`/`Enter`/`Backspace`, numbers (`1–0`), prose punctuation, code pipelines (`|`) & brackets, and adaptive mastery.
- **Interactive Progress & Weakness Graphs (`#graphs`)**
  - Top **Weakness Focus Dropdown** (`All Weaknesses`, `Keys & Substitutions`, `Words with Pauses`) + timeframe filter (`All`, `7d`, `20d`, `30d`) dynamically updating every KPI card and chart on the page.
  - Includes **Speed & Accuracy Over Time** (with hover tooltips), **Mistakes Dropping Over Time**, **Before vs After Comparison**, and an **Interactive Keyboard Heatmap** paired with **Baseline → Current** improvement charts.
- **Transparent Virtual Keyboard & Animated Translucent Hands**
  - Toggleable minimal keyboard and anatomically contoured translucent SVG hands (`Both`, `Left`, `Right`, or `Off`) with live **finger reach and key-tap animations** in both **Playground** and **Lessons**.
- **Creamy Gasket-Mounted Keyboard Audio**
  - Zero-dependency Web Audio synthesizer modeled after linear PBT mechanical switches (e.g. Aula F75 Pro), with deeper stabilizer thock on `Space`, `Enter`, and `Backspace`.
- **Modular Themes (Separate Files)**
  - Defaults to **Vira Forest** (`themes/vira-forest.json`), with 11 additional themes (`vira-carbon`, `vira-ocean`, `bushido`, `serika-dark`, `botanical`, `nord`, `dracula`, `catppuccin-mocha`, `gruvbox-dark`, `tokyo-night`, `paper-light`) discovered dynamically from `themes/`.
- **Low-Resource Footprint**
  - Runs on a single Uvicorn `asyncio` worker (~`0.0%` idle CPU, ~`41–48 MB` RAM) backed by a compact SQLite database (`WAL` + `INCREMENTAL` auto-vacuum + automatic periodic pruning).

---

## Architecture

```text
typecode/
├── config/
│   ├── defaults.json              # App, retention, adaptive & practice config
│   └── settings.py                # Typed settings loader with env overrides
├── data/
│   ├── complexities/              # DSA pattern knowledge base (problems, pseudocode, Big-O, solutions)
│   ├── courses/                   # Modular per-language Learn Code KBs (python, javascript, typescript, react, java, sql, bash, postgres)
│   ├── curriculum_blueprint.json  # Sequential 600-lesson 2->10 finger progression
│   ├── keyboard_layout.json       # Full ANSI QWERTY geometry & finger assignments
│   ├── quotes.json                # Curated passages for Quote mode
│   └── words_en.json              # Vocabulary + phonotactic onset/nucleus/coda tables
├── themes/                        # Independent JSON theme files (Vira Forest default)
├── deploy/
│   └── typecode.service.template  # Linux systemd unit template
├── scripts/
│   ├── setup.sh                   # One-command dependency sync + startup registration
│   └── service.sh                 # Cross-platform service manager (systemd / launchd)
├── backend/
│   ├── core/                      # BaseRepository, BaseAnalyzer, BaseGenerator, DatabaseManager, ThemeRegistry
│   ├── models/                    # Pydantic request/response schemas
│   ├── repositories/              # User, Session, Telemetry (key/confusion/bigram/word), Lesson, Course, Complexity repos
│   ├── engines/                   # AdaptiveEngine, WordPracticeGenerator, LessonGenerator, CourseRegistry, ComplexityRegistry, RetentionManager
│   ├── api/                       # FastAPI routers (users, practice, sessions, lessons, courses, complexities, themes, maintenance)
│   └── main.py                    # FastAPI app factory + no-store static cache middleware
├── frontend/
│   ├── css/                       # Modular tokens, base layout, components, keyboard & view styles
│   └── js/                        # ES6 modules (app, api, themeManager, audioEngine, typingEngine, keyboardRenderer, views)
├── tests/                         # Pytest suite covering adaptive logic, generators, retention & API
├── run.py                         # Local Uvicorn entry point
└── pyproject.toml
```

---

## Sequential Curriculum Progression (600 Lessons)

| Phase | Progression | Lessons |
| :---: | :--- | :---: |
| **1** | **2 Fingers:** Index Anchors (`F`, `J`, `G`, `H`, `R`, `U`, `T`, `Y`, `V`, `B`, `N`, `M`) | 55 |
| **2** | **3 Fingers:** Add Left Middle (`D`, `E`, `C`) | 30 |
| **3** | **4 Fingers:** Add Right Middle (`K`, `I`, `,`) | 45 |
| **4** | **5 Fingers:** Add Left Ring (`S`, `W`, `X` & `E/W` control) | 40 |
| **5** | **6 Fingers:** Add Right Ring (`L`, `O`, `.`) | 45 |
| **6** | **7 Fingers:** Add Left Pinky (`A`, `Q`, `Z`) | 45 |
| **7** | **10 Fingers:** Add Right Pinky (`;`, `P`, `/`) & Full Alphabet | 50 |
| **8** | **Capitals & Control Keys:** Opposite-Hand `Shift`, `Tab`, `Enter`, `Backspace` | 80 |
| **9** | **Numbers, Punctuation & Symbols:** `1–0`, Prose Punctuation, Pipelines (`\|`), Brackets | 140 |
| **10** | **Fluency & Mastery:** Double Letters, Pseudo-Words & Adaptive Drills | 70 |

---

## Bash Scripts & Background Startup Service

TypeCode ships with bash automation so it starts automatically on boot/login and stays running quietly in the background without opening a terminal every time.

### First-Time Setup (`scripts/setup.sh`)

```bash
./scripts/setup.sh
```

What `scripts/setup.sh` does:
1. Checks for `uv` (and installs it if missing).
2. Runs `uv sync` to create `.venv` and install Python dependencies.
3. Checks `storage/.autostart_disabled`—if you have not explicitly disabled autostart, it runs `./scripts/service.sh enable`.

### Service Control (`scripts/service.sh`)

`scripts/service.sh` automatically detects your OS and manages the native service supervisor:

- **Linux (`systemd`):** Renders `deploy/typecode.service.template` to `/etc/systemd/system/typecode.service` and runs `systemctl` (`Restart=always`, `WantedBy=multi-user.target`).
- **macOS (`launchd`):** Writes `~/Library/LaunchAgents/com.typecode.server.plist` (`RunAtLoad=true`, `KeepAlive=true`) and manages it with `launchctl` (`storage/typecode-service.log`).

```bash
./scripts/service.sh enable    # Install, start now, and enable on boot/login
./scripts/service.sh disable   # Stop now and disable startup launch (creates storage/.autostart_disabled)
./scripts/service.sh start     # Start the background service
./scripts/service.sh stop      # Stop the background service
./scripts/service.sh restart   # Restart the background service
./scripts/service.sh status    # Print current service status
```

Direct `systemctl` equivalents on Linux (once enabled via `./scripts/service.sh enable`):

```bash
sudo systemctl status typecode
sudo systemctl disable --now typecode   # Stop & disable startup
sudo systemctl enable --now typecode    # Re-enable & start on boot
```

---

## Manual Run & Configuration

```bash
uv sync
uv run python run.py
```

Open **http://127.0.0.1:8080** in your browser.

### Environment Variables (Optional)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `TYPECODE_HOST` | `127.0.0.1` | Bind host address |
| `TYPECODE_PORT` | `8080` | Bind HTTP port |
| `TYPECODE_STORAGE_DIR` | `./storage` | Directory for SQLite DB & service logs |
| `TYPECODE_DB_PATH` | `./storage/typecode.db` | Explicit path to the SQLite database file |

---

## Running Tests

```bash
uv run pytest -v
```
