<div align="center">

<img src="frontend/src/assets/brand.png" alt="MeNote Logo" width="96" height="96" />

<h1>MeNote (v1.1.0)</h1>

<p><strong>Portable Offline Notepad Vault &amp; Modern Note Manager</strong><br />
Built with <strong>Go 1.26</strong> + <strong>Wails v2.17</strong> + <strong>React 19</strong> &middot; TypeScript + SQLite &middot; Portable single-file .exe</p>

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

## Overview

**MeNote** is a fast, lightweight, offline-first desktop note vault and multi-format notepad built with **Go + Wails v2 + React + TypeScript + SQLite**. Designed to run as a single portable executable without installation, it keeps all your notes, folders, encrypted secrets, version snapshots, and WebView2 cache inside a self-contained `MeNoteData/` folder next to `MeNote.exe`.

---

## Screenshots

### Markdown Split Editor & Workspace
![MeNote Split Markdown Editor](docs/screenshots/editor-markdown.png)

### Startup View (Collapsed Tree Sidebar)
![MeNote Startup View](docs/screenshots/home.png)

### Settings & About
| Appearance & Font Ligatures | About & Auto-Updater |
| :---: | :---: |
| ![Appearance Settings](docs/screenshots/settings-appearance.png) | ![About & Update Check](docs/screenshots/settings-about.png) |

---

## Highlights

- **100% Portable & Offline-First**
  - Zero installer or registry footprint — copy the folder to a USB drive, local disk, or synced folder and run directly.
  - All data is stored in `MeNoteData/menote.db` (SQLite WAL mode) with automatic persistence of window state (including maximized state).
- **Multi-Format Editor (CodeMirror 6)**
  - Supports **Markdown** (interactive checklists, tables, syntax-highlighted code blocks), **Plain Text (`.txt`)**, **Extensionless Raw Text**, **JSON** (validator + interactive Tree Viewer), **HTML** (sandboxed live web preview), and **Code / Script**.
  - Bundled offline developer fonts (`JetBrains Mono`, `Fira Code`, `Iosevka`, `IBM Plex Mono`, `Source Code Pro`, `Inconsolata`) plus installed Windows monospace fonts with ligature support.
- **Zero-Trust Security & Encryption**
  - **Per-Note AES-256-GCM Encryption** with PBKDF2-SHA256 key derivation (`120,000` iterations) and temporary session unlock/relock controls.
  - **Application Lock PIN** to protect the entire vault on startup.
- **Organization, Search & Version History**
  - Collapsible tree sidebar, custom color folders, pinned notes, tags, read-only lock, trash bin, and instant full-text search (`Ctrl+K` / `Ctrl+Shift+F`).
  - Automatic & manual note version snapshots with 1-click restore.
- **Drive Sync, Import/Export & Backup**
  - Drag-and-drop files or entire folders straight into MeNote (including extensionless text files).
  - **Watched Folders** with optional two-way write-back to disk.
  - 1-click backup and restore via `.db` snapshots and `.zip` archives.
- **Built-In Portable Self-Updater**
  - Automatically checks [GitHub Releases](https://github.com/aozora-kenzu/MeNote/releases) in the background or manually from **Settings → About**.
  - Supports **1-click Update & Restart**: downloads the `.exe` or `.zip` release asset, validates the Windows executable, swaps the binary safely with rollback protection, and restarts MeNote without touching `MeNoteData/`.
- **Bilingual UI**
  - Instant switching between **Bahasa Indonesia** and **English**.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl + N` | Create new note |
| `Ctrl + K` | Quick search & command palette |
| `Ctrl + Shift + F` | Open global search in sidebar |
| `Ctrl + B` | Collapse / expand sidebar |
| `F2` | Rename selected note in explorer |
| `Ctrl + W` | Close active tab |
| `Ctrl + F` / `Ctrl + H` | Find & replace inside active note |
| `F11` | Toggle Focus Mode |

---

## Portable Setup & Directory Layout

Download the latest portable build from [GitHub Releases](https://github.com/aozora-kenzu/MeNote/releases/latest), place `MeNote.exe` in any folder (USB drive, local disk, or synced folder) and run it — no installation required.

```text
MeNote/
├── MeNote.exe
└── MeNoteData/
    └── menote.db    # SQLite database (WAL mode) — notes, folders, versions, settings
```

---

## Build, Test & Publish from Source

### Prerequisites

- **Go** `1.26+`
- **Node.js** `18+` & **npm**
- **Wails CLI** `v2` (`go install github.com/wailsapp/wails/v2/cmd/wails@latest`)

### Commands

```bash
# Run in live development mode (hot reload)
wails dev

# Run all Go unit tests
go test -v ./...

# Type-check and build frontend assets
cd frontend && npm run build

# Build production Windows portable executable (build/bin/MeNote.exe)
wails build
```

---

## Solution Architecture

```text
MeNote/
├── main.go                     # Wails app bootstrap & window configuration
├── app.go                      # Go <-> Frontend bindings, watcher & updater hooks
├── wails.json                  # Wails v2 build metadata
├── LICENSE                     # MIT License
├── internal/
│   ├── crypto/                 # AES-256-GCM encryption & PBKDF2 PIN hashing
│   ├── store/                  # Modular SQLite persistence (notes, folders, versions, backup)
│   └── updater/                # GitHub Releases update checker & portable self-updater
├── frontend/
│   └── src/
│       ├── components/         # React UI components (Editor, Sidebar, Modals, Settings)
│       ├── i18n/               # Modular localization dictionaries (id & en)
│       └── utils/              # Font resolution & formatting utilities
└── build/                      # Application icons & Windows packaging assets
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

This project is licensed under the [MIT License](LICENSE) — Copyright © 2026 AKZ Team.
