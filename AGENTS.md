# AGENTS.md - MeNote Project Specification

Project-specific rules for **MeNote** (`C:\EnvStackUI\www\apps_build\MeNote`).
Inherits global desktop standards from `C:\EnvStackUI\www\apps_build\AGENTS.md`, with explicit stack overrides documented below.

## 1. Explicit Stack Override
- **Approved Stack:** **Go 1.26+** + **Wails v2.17** + **React 19** + **TypeScript** + **CodeMirror 6** + **SQLite (`modernc.org/sqlite`)**.
- **Rationale:** MeNote is a multi-format desktop note vault that relies on **CodeMirror 6**, interactive Markdown split preview, JSON Tree Viewer, and live sandboxed HTML preview (`<iframe sandbox="" srcDoc=...>`). Retaining Go + Wails preserves these editor and preview capabilities with a compact portable executable.
- **No Unnecessary Rewrites:** Keep backend logic modular in `internal/crypto`, `internal/store`, and `internal/updater`, and frontend components in `frontend/src/`.

## 2. Compliance with Global Standards
All non-stack standards from `C:\EnvStackUI\www\apps_build\AGENTS.md` remain mandatory:
- **100% Portable (`data/`):** Store all runtime state, SQLite database (`menote.db`), backups (`backups/`), `window-state.json`, and WebView2 user data inside `./data/` beside `MeNote.exe` (auto-migrate legacy `./MeNoteData/` if present). Zero Windows Registry and zero `%AppData%`.
- **Design & Typography:** Zed.dev frameless desktop shell with strict **GitHub Dark** palette (`#0d1117`, `#161b22`, `#010409`, `#30363d`, `#21262d`, `#e6edf3`, `#8b949e`, `#58a6ff`/`#2f81f7`, `#3fb950`, `#f85149`, `#d29922`, `#bc8cff`, `#e3b341` - no One Dark). Embedded **IoskeleyMono** font as default across UI and editor.
- **Security:** Backend-enforced App PIN lock (`App.requireUnlocked()`), per-note AES-256-GCM encryption (PBKDF2-SHA256, 120k iterations), and SHA-256 checksum verification for portable self-updates.
- **Language:** English default across UI, backend error messages, logs, `README.md`, and `CHANGELOG.md` (optional in-app Indonesian toggle supported).
- **Icons, Build & CI/Release:** Application icon (`build/appicon.png`, multi-size `build/windows/icon.ico`) and UI brand icon (`frontend/src/assets/brand.png`) are generated from `img/windows_icon.png` via `scripts/generate-icon.ps1` (explicit icon source override). ASCII+CRLF `build.bat` + `scripts/publish.ps1` target `dist\win-x64\MeNote.exe` + `.sha256`, and GitHub Actions `ci.yml` + `release.yml` publish exactly 4 release assets.
