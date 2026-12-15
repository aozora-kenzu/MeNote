# Changelog — v1.2.0 (2026-12-15)

GitHub Dark UI, backend App PIN lock, SHA-256 updater, and portable ./data/.

## Security
- Enforced backend App PIN lock state (`IsAppLocked`, `LockApp`, `requireUnlocked`) across all sensitive Wails data, mutation, search, backup, import, export, and update bindings, and deferred metadata/workspace rendering until PIN verification succeeds.
- Added SHA-256 digest verification (`DownloadAndStageUpdateWithChecksum`) to the portable self-updater when `.sha256` release assets are available.

## Added
- Persisted and restored portable window position, size, and `Maximized` state in `./data/window-state.json` with active monitor bounds validation.
- Added startup auto-check update toggle in **Settings → About**, separated Developer/Organization/Email metadata, and standardized `build.bat`, `scripts/publish.ps1`, `scripts/generate-icon.ps1`, and GitHub Actions CI/Release workflows.

## Fixed
- Registered recursive `fsnotify` watchers across existing and newly created subdirectories when recursive folder watching is enabled.
- Added verified staging-copy fallback and error propagation when migrating legacy `./MeNoteData/` into `./data/` so a locked folder rename never opens an empty vault.
- Kept the toolbar **Scroll Sync** button permanently visible and disabled it for modes or formats that do not support scroll synchronization.

## Changed
- Standardized portable storage directory to `./data/` beside `MeNote.exe` with automatic one-time migration from legacy `./MeNoteData/`.
- Applied strict GitHub Dark palette (`#0d1117` / `#161b22` / `#30363d`), embedded `IoskeleyMono` typography, updated application and brand icons from `img/windows_icon.png`, English default localization, updated screenshots, and Vite vendor chunk splitting.

## Removed
- Removed unused `@codemirror/theme-one-dark` dependency.
