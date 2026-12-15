<div align="center">

<img src="build/appicon.png" alt="MeNote Logo" width="96" height="96" />

<h1>MeNote v1 (v1.2.0)</h1>

<p><strong>Portable Offline Notepad Vault &amp; Modern Note Manager</strong><br />
Built with <strong>Go 1.26</strong> + <strong>Wails v2.17</strong> + <strong>React 19</strong> &middot; TypeScript + CodeMirror 6 + SQLite &middot; Portable single-file <code>.exe</code></p>

<p>
  <a href="https://github.com/aozora-kenzu/MeNote/releases"><img src="https://badges.botsec.dev/github/v/release/aozora-kenzu/MeNote?logo=github&amp;logoColor=white" alt="Release" /></a>
  <a href="https://github.com/aozora-kenzu/MeNote/commits/main"><img src="https://badges.botsec.dev/github/last-commit/aozora-kenzu/MeNote?logo=github&amp;logoColor=white" alt="Last commit" /></a>
</p>

<p>
  <a href="LICENSE"><img src="https://badges.botsec.dev/github/license/aozora-kenzu/MeNote?logo=github&amp;logoColor=white" alt="License" /></a>
  <a href="https://github.com/aozora-kenzu/MeNote/releases"><img src="https://badges.botsec.dev/github/downloads/aozora-kenzu/MeNote/total?logo=github&amp;logoColor=white" alt="Total downloads" /></a>
  <img src="https://badges.botsec.dev/badge/Windows-10%2F11-0078D4" alt="Windows 10/11" />
  <a href="https://go.dev/"><img src="https://badges.botsec.dev/badge/Go-1.26-00ADD8?logo=go&amp;logoColor=white" alt="Go 1.26" /></a>
  <a href="https://wails.io/"><img src="https://badges.botsec.dev/badge/Wails-v2.17-DF0000?logo=wails&amp;logoColor=white" alt="Wails v2.17" /></a>
  <a href="https://react.dev/"><img src="https://badges.botsec.dev/badge/React-19-61DAFB?logo=react&amp;logoColor=white" alt="React 19" /></a>
</p>

<p>
  <a href="https://t.me/AozoraKZ"><img src="https://badges.botsec.dev/badge/Telegram-2CA5E0?logo=telegram&amp;logoColor=white" alt="Telegram" /></a>
  <a href="mailto:aozora@botsec.dev"><img src="https://badges.botsec.dev/badge/Email-D14836?logo=gmail&amp;logoColor=white" alt="Email" /></a>
  <a href="https://botsec.dev"><img src="https://badges.botsec.dev/badge/Website-58a6ff?logo=googlechrome&amp;logoColor=white" alt="Website" /></a>
</p>

[**Download Portable `.exe` (Latest Release)**](https://github.com/aozora-kenzu/MeNote/releases/latest)

</div>

---

![MeNote Split Markdown Editor](docs/screenshots/editor-markdown.png)

---

## Overview

**MeNote** is a fast, lightweight, offline-first desktop note vault and multi-format notepad built with **Go 1.26 + Wails v2 + React 19 + TypeScript + CodeMirror 6 + SQLite**. Designed as a single portable executable with zero Windows Registry or `%AppData%` footprint, it keeps all notes, folders, encrypted secrets, version snapshots, window geometry, and runtime cache inside a self-contained `./data/` directory right next to `MeNote.exe`.

---

## Screenshots

| Markdown Split Editor & Workspace | Startup View (Collapsed Sidebar) |
| :---: | :---: |
| ![MeNote Split Markdown Editor](docs/screenshots/editor-markdown.png) | ![MeNote Startup View](docs/screenshots/home.png) |

| Appearance & Font Ligatures | About & SHA-256 Self-Updater |
| :---: | :---: |
| ![Appearance Settings](docs/screenshots/settings-appearance.png) | ![About & Update Check](docs/screenshots/settings-about.png) |

---

## Highlights

- **100% Portable & Self-Contained (`./data/`)**
  - Zero installer, zero Windows Registry entries, and zero `%AppData%` files — copy the folder to a USB drive, local disk, or synced cloud drive and run directly.
  - Persists notes in `./data/menote.db` (SQLite WAL mode) and restores window position, size, and `Maximized` state from `./data/window-state.json` (with automatic one-time migration from legacy `./MeNoteData/`).
- **Zed.dev-Inspired GitHub Dark Shell & `IoskeleyMono` Typography**
  - Frameless custom titlebar, multi-tab workspace, collapsible Explorer sidebar (`Ctrl+B`), Command Palette (`Ctrl+K`), Focus/Zen Mode (`F11`), and embedded `IoskeleyMono` typography with ligature controls.
- **Multi-Format Editor (CodeMirror 6)**
  - Supports **Markdown** (interactive checklists, tables, syntax-highlighted code blocks), **Plain Text (`.txt`)**, **Extensionless Raw Text**, **JSON** (validator + interactive Tree Viewer), **HTML** (sandboxed live web preview), and **Code / Script**.
- **Backend-Enforced App PIN & AES-256-GCM Vault Security**
  - **Per-Note AES-256-GCM Encryption** with PBKDF2-SHA256 key derivation (`120,000` iterations) and temporary session unlock/relock controls.
  - **Backend-Enforced Application Lock PIN** that blocks all note, folder, search, backup, and export bindings until unlocked.
- **Recursive Watched Folders, Version History & Backups**
  - Drag-and-drop files or entire folder trees straight into MeNote.
  - **Recursive Watched Folders** via `fsnotify` (automatically monitoring existing and newly created subdirectories) with optional two-way write-back to disk.
  - Automatic and manual note version snapshots with 1-click restore, plus `.db` and `.zip` backup/restore.
- **SHA-256 Verified Portable Self-Updater**
  - Checks [GitHub Releases](https://github.com/aozora-kenzu/MeNote/releases) automatically on startup (configurable) or manually from **Settings → About**, verifies `.sha256` checksums, and atomically replaces `MeNote.exe` with rollback protection without touching `./data/`.

---

## Supported Capabilities

| Capability | Details |
| :--- | :--- |
| **Note Formats** | Markdown (`.md`), Plain Text (`.txt`), Extensionless Raw, JSON (`.json`), HTML (`.html`), Code / Script |
| **Encryption & Auth** | Per-note AES-256-GCM (PBKDF2-SHA256, 120k iterations) + Backend-enforced App PIN lock |
| **Drive Integration** | Multi-file/folder import, drag-and-drop, recursive `fsnotify` watched folders, two-way write-back |
| **Backup & Export** | SQLite `VACUUM INTO` `.db` snapshots, `.zip` archive export, per-note `.txt`/`.md`/`.html`/`.json`/raw export |
| **Keyboard Shortcuts** | `Ctrl+N` (New), `Ctrl+K` (Palette), `Ctrl+Shift+F` (Search), `Ctrl+B` (Sidebar), `F2` (Rename), `Ctrl+W` (Close Tab), `Ctrl+F`/`H` (Find/Replace), `F11` (Focus Mode) |

---

## Portable Setup & Directory Layout

Download `MeNote.exe` (or `MeNote-vX.Y.Z-win-x64-portable.zip`) from [GitHub Releases](https://github.com/aozora-kenzu/MeNote/releases/latest), place `MeNote.exe` in any folder, and launch it:

```text
MeNote/
├── MeNote.exe
└── data/
    ├── menote.db          # SQLite database (WAL mode) — notes, folders, versions, settings
    ├── window-state.json  # Persisted window coordinates, size, and Maximized state
    ├── backups/           # Local database and ZIP backups
    └── .webview2/         # Portable WebView2 user data cache
```

---

## Build, Test & Publish from Source

### Prerequisites

- **Go** `1.26+`
- **Node.js** `20+` & **npm**
- **Wails CLI** `v2` (`go install github.com/wailsapp/wails/v2/cmd/wails@latest`)

### Commands

```bat
:: Regenerate application & brand icons from img\windows_icon.png (optional)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\generate-icon.ps1

:: Run all Go unit tests, build frontend, and publish portable win-x64 .exe + .sha256
build.bat --no-pause
```

Artifacts are written to `dist\win-x64\MeNote.exe` and `dist\win-x64\MeNote.exe.sha256`.

---

## Solution Architecture

```text
MeNote/
├── main.go                     # Wails bootstrap, window state restoration & SingleInstanceLock
├── app.go                      # Wails bindings, backend App PIN guard & recursive folder watcher
├── wails.json                  # Wails v2 build & version metadata
├── build.bat                   # Windows build entrypoint (supports --no-pause)
├── scripts/
│   ├── generate-icon.ps1       # Icon generator from img/windows_icon.png (.png & multi-size .ico)
│   └── publish.ps1             # Test, frontend build, Wails publish & SHA-256 generator
├── internal/
│   ├── crypto/                 # AES-256-GCM encryption & PBKDF2-SHA256 PIN hashing
│   ├── store/                  # SQLite persistence, portable ./data/ paths, window-state.json & sync
│   └── updater/                # GitHub Releases checker, SHA-256 verifier & self-replace script
├── frontend/
│   └── src/
│       ├── assets/fonts/       # Embedded IoskeleyMono font files
│       ├── components/         # React UI components (CodeMirror 6, Sidebar, Modals, Settings)
│       ├── i18n/               # Localization dictionaries (en & id)
│       └── utils/              # Font resolution & formatting utilities
└── .github/workflows/
    ├── ci.yml                  # Automated test & build verification on push/PR
    └── release.yml             # Tag-triggered portable release (4 artifacts)
```

---

## Support & Links

- **Developer:** Aozora Kenzu
- **Organization:** AKZ Team
- **Email:** [aozora@botsec.dev](mailto:aozora@botsec.dev)
- **Website:** [https://botsec.dev](https://botsec.dev)
- **Telegram:** [@AozoraKZ](https://t.me/AozoraKZ)
- **Repository:** [aozora-kenzu/MeNote](https://github.com/aozora-kenzu/MeNote)

---

## License

This project is licensed under the [MIT License](LICENSE) — Copyright © 2026 Aozora Kenzu / AKZ Team.
