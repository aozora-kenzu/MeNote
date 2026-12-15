# Changelog

All notable changes to **MeNote** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.2.0] - 2026-12-15
GitHub Dark UI, backend App PIN lock, SHA-256 updater, and portable ./data/.

### Security
- Enforced backend App PIN lock state (`IsAppLocked`, `LockApp`, `requireUnlocked`) across all sensitive Wails data, mutation, search, backup, import, export, and update bindings, and deferred metadata/workspace rendering until PIN verification succeeds.
- Added SHA-256 digest verification (`DownloadAndStageUpdateWithChecksum`) to the portable self-updater when `.sha256` release assets are available.

### Added
- Persisted and restored portable window position, size, and `Maximized` state in `./data/window-state.json` with active monitor bounds validation.
- Added startup auto-check update toggle in **Settings → About**, separated Developer/Organization/Email metadata, and standardized `build.bat`, `scripts/publish.ps1`, `scripts/generate-icon.ps1`, and GitHub Actions CI/Release workflows.

### Fixed
- Registered recursive `fsnotify` watchers across existing and newly created subdirectories when recursive folder watching is enabled.
- Added verified staging-copy fallback and error propagation when migrating legacy `./MeNoteData/` into `./data/` so a locked folder rename never opens an empty vault.
- Kept the toolbar **Scroll Sync** button permanently visible and disabled it for modes or formats that do not support scroll synchronization.

### Changed
- Standardized portable storage directory to `./data/` beside `MeNote.exe` with automatic one-time migration from legacy `./MeNoteData/`.
- Applied strict GitHub Dark palette (`#0d1117` / `#161b22` / `#30363d`), embedded `IoskeleyMono` typography, updated application and brand icons from `img/windows_icon.png`, English default localization, updated screenshots, and Vite vendor chunk splitting.

### Removed
- Removed unused `@codemirror/theme-one-dark` dependency.

## [1.1.0] - 2026-12-15
Built-in GitHub Releases portable self-updater, About metadata card, and persisted window state.

### Added
- Built-in GitHub Releases update checker (background startup check + manual check in **Settings → About**) with 1-click **Update & Restart** binary replacement and rollback protection.
- Standardized **About** card with runtime `App Folder` and `Data Folder` quick-open actions and separated Developer, Organization, and Email metadata.
- Persistent `WindowMaximized` state across application restarts.

## [1.0.0] - 2026-12-01
Initial portable Windows release for offline multi-format note management.

### Added
- Portable single-file Windows desktop note vault built with Go, Wails v2, React 19, TypeScript, CodeMirror 6, and SQLite (`modernc.org/sqlite`).
- Multi-format editing and live previews for Markdown, Plain Text (`.txt`), Extensionless Raw Text, JSON (validator + Tree Viewer), HTML (sandboxed iframe preview), and Code / Script.
- Per-note AES-256-GCM encryption with PBKDF2-SHA256 key derivation (`120,000` iterations), temporary session unlock/relock, and App Lock PIN.
- Recursive folder import, drag-and-drop support, watched folders with optional two-way write-back, automatic/manual version snapshots, and `.db` / `.zip` backup & restore.
