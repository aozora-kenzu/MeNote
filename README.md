<div align="center">

<img src="frontend/src/assets/brand.png" alt="MeNote Logo" width="84" />

# MeNote Portable

**Portable Offline Notepad Vault & Modern Note Manager**

[![GitHub Release](https://img.shields.io/github/v/release/aozora-kenzu/MeNote?style=for-the-badge&color=10b981&label=Release)](https://github.com/aozora-kenzu/MeNote/releases)
[![Version](https://img.shields.io/badge/Version-v1.1.0-dc2626?style=for-the-badge)](https://github.com/aozora-kenzu/MeNote/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-3b82f6?style=for-the-badge)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Windows%20x64-0ea5e9?style=for-the-badge&logo=windows)](https://github.com/aozora-kenzu/MeNote)

[![Go](https://img.shields.io/badge/Go-1.26-00ADD8?style=flat-square&logo=go&logoColor=white)](https://go.dev/)
[![Wails](https://img.shields.io/badge/Wails-v2.17-DF0000?style=flat-square)](https://wails.io/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![SQLite](https://img.shields.io/badge/SQLite-WAL%20Mode-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

</div>

---

## Overview

**MeNote Portable** is a fast, lightweight, offline-first desktop note vault and multi-format notepad built with **Go + Wails v2 + React + TypeScript + SQLite**. Designed to run as a single portable executable without installation, it keeps all your notes, folders, encrypted secrets, version snapshots, and WebView2 cache inside a self-contained `MeNoteData/` folder next to `MeNote.exe`.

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

## Key Features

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

## Project Structure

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

## Development & Build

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

## Author & Links

- **Developer**: AKZ Team
- **Email**: [aozora@botsec.dev](mailto:aozora@botsec.dev)
- **Website**: [https://botsec.dev](https://botsec.dev)
- **Telegram**: [https://t.me/AozoraKZ](https://t.me/AozoraKZ)
- **Repository**: [https://github.com/aozora-kenzu/MeNote](https://github.com/aozora-kenzu/MeNote)

---

## License

This project is licensed under the [MIT License](LICENSE) — Copyright © 2026 AKZ Team.
