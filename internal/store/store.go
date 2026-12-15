package store

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/google/uuid"
	_ "modernc.org/sqlite"
)

const (
	appPINHashKey = "app_lock_pin_hash"
	seededKey     = "initial_seeded"
	settingsKey   = "app_settings"
	lastBackupKey = "last_auto_backup"
)

type Store struct {
	mu               sync.RWMutex
	db               *sql.DB
	dataDir          string
	dbPath           string
	backupsDir       string
	sessionPasswords map[string]string
}

func nowISO() string {
	return time.Now().UTC().Format("2006-01-02T15:04:05.000000Z")
}

func Open(dataDir string) (*Store, error) {
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		return nil, err
	}
	backupsDir := filepath.Join(dataDir, "backups")
	if err := os.MkdirAll(backupsDir, 0o755); err != nil {
		return nil, err
	}

	dbPath := filepath.Join(dataDir, "menote.db")
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, fmt.Errorf("failed to open database: %w", err)
	}
	db.SetMaxOpenConns(1)

	for _, pragma := range []string{
		"PRAGMA journal_mode=WAL;",
		"PRAGMA foreign_keys=ON;",
		"PRAGMA busy_timeout=5000;",
		"PRAGMA synchronous=NORMAL;",
	} {
		if _, err := db.Exec(pragma); err != nil {
			_ = db.Close()
			return nil, fmt.Errorf("failed to configure sqlite (%s): %w", pragma, err)
		}
	}

	s := &Store{
		db:               db,
		dataDir:          dataDir,
		dbPath:           dbPath,
		backupsDir:       backupsDir,
		sessionPasswords: make(map[string]string),
	}

	if err := s.migrate(); err != nil {
		_ = db.Close()
		return nil, err
	}
	if err := s.seedIfNeeded(); err != nil {
		_ = db.Close()
		return nil, err
	}
	return s, nil
}

func (s *Store) Close() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for k := range s.sessionPasswords {
		delete(s.sessionPasswords, k)
	}
	if s.db != nil {
		return s.db.Close()
	}
	return nil
}

func (s *Store) DataDir() string {
	return s.dataDir
}

func (s *Store) migrate() error {
	schema := `
CREATE TABLE IF NOT EXISTS folders (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	color TEXT NOT NULL DEFAULT '#58a6ff',
	icon TEXT NOT NULL DEFAULT 'folder',
	sort_order INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notes (
	id TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	content TEXT NOT NULL DEFAULT '',
	encrypted_content TEXT NOT NULL DEFAULT '',
	salt TEXT NOT NULL DEFAULT '',
	snippet TEXT NOT NULL DEFAULT '',
	folder_id TEXT NOT NULL DEFAULT '',
	tags_json TEXT NOT NULL DEFAULT '[]',
	format TEXT NOT NULL DEFAULT 'plain',
	is_pinned INTEGER NOT NULL DEFAULT 0,
	is_read_only INTEGER NOT NULL DEFAULT 0,
	is_locked INTEGER NOT NULL DEFAULT 0,
	is_trashed INTEGER NOT NULL DEFAULT 0,
	trashed_at TEXT NOT NULL DEFAULT '',
	source_path TEXT NOT NULL DEFAULT '',
	linked_folder_id TEXT NOT NULL DEFAULT '',
	source_mtime TEXT NOT NULL DEFAULT '',
	word_count INTEGER NOT NULL DEFAULT 0,
	char_count INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notes_folder ON notes(folder_id);
CREATE INDEX IF NOT EXISTS idx_notes_trashed ON notes(is_trashed);
CREATE INDEX IF NOT EXISTS idx_notes_updated ON notes(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_notes_source ON notes(source_path);

CREATE TABLE IF NOT EXISTS note_versions (
	id TEXT PRIMARY KEY,
	note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
	title TEXT NOT NULL,
	content TEXT NOT NULL,
	format TEXT NOT NULL,
	created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_versions_note ON note_versions(note_id, created_at DESC);

CREATE TABLE IF NOT EXISTS watched_folders (
	id TEXT PRIMARY KEY,
	path TEXT NOT NULL UNIQUE,
	folder_id TEXT NOT NULL DEFAULT '',
	recursive INTEGER NOT NULL DEFAULT 1,
	extensions_json TEXT NOT NULL DEFAULT '[".txt",".md",".log"]',
	auto_write_back INTEGER NOT NULL DEFAULT 0,
	last_synced_at TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
	key TEXT PRIMARY KEY,
	value TEXT NOT NULL
);
`
	_, err := s.db.Exec(schema)
	return err
}

func (s *Store) seedIfNeeded() error {
	var seeded string
	err := s.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, seededKey).Scan(&seeded)
	if err == nil && seeded == "1" {
		return nil
	}

	var noteCount int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM notes`).Scan(&noteCount); err != nil {
		return err
	}
	if noteCount > 0 {
		_, _ = s.db.Exec(`INSERT OR REPLACE INTO settings(key, value) VALUES(?, '1')`, seededKey)
		return nil
	}

	now := nowISO()
	generalID := uuid.NewString()
	workID := uuid.NewString()

	folders := []struct {
		id, name, color, icon string
		order                 int
	}{
		{generalID, "General", "#58a6ff", "bookmark", 1},
		{workID, "Work & Code", "#3fb950", "code", 2},
	}
	for _, f := range folders {
		if _, err := s.db.Exec(`
			INSERT INTO folders(id, name, color, icon, sort_order, created_at, updated_at)
			VALUES(?, ?, ?, ?, ?, ?, ?)`,
			f.id, f.name, f.color, f.icon, f.order, now, now,
		); err != nil {
			return err
		}
	}

	welcomeContent := `# Welcome to MeNote

A **portable & offline-first** note vault that keeps all your Markdown, JSON, HTML, code, and plain-text notes organized in one self-contained directory.

## Key Features
- [x] **Collapsible Sidebar** — press ` + "`Ctrl+B`" + ` for a distraction-free writing area
- [x] **Multi-Tab Workspace** — open multiple notes side by side and switch quickly
- [x] **Bulk Import & Drag-and-Drop** — drop ` + "`.txt`" + `, ` + "`.md`" + `, or entire folders straight into MeNote
- [x] **Recursive Watched Folders** — automatically sync text files from local folders and subfolders
- [x] **AES-256-GCM Security** — encrypt sensitive notes with a password and protect the vault with a backend-enforced App PIN
- [ ] Try clicking this checkbox directly in Preview mode!

## Keyboard Shortcuts
| Shortcut | Action |
| :--- | :--- |
| ` + "`Ctrl + N`" + ` | Create a new note |
| ` + "`Ctrl + K`" + ` | Quick search & command palette |
| ` + "`Ctrl + B`" + ` | Collapse / expand sidebar |
| ` + "`Ctrl + F`" + ` | Find & replace inside active note |
| ` + "`Ctrl + W`" + ` | Close active tab |
| ` + "`F11`" + ` | Toggle Focus / Zen Mode |

` + "```powershell\n# Sample code block with 1-click copy\nWrite-Host \"MeNote Portable Vault Ready!\" -ForegroundColor Cyan\n```"

	quickPlain := `Quick Note (Plain Text Mode)
============================

Use Plain Text mode for quick notes, scratchpads, config snippets, or daily logs without formatting overhead.

Tips:
1. All changes auto-save to the portable ./data/ folder next to MeNote.exe.
2. Enable "Read-Only" mode when reading or copying to avoid accidental edits.
3. Use "Lock Note" to encrypt sensitive notes with AES-256-GCM.`

	welcomeNoteID := uuid.NewString()
	plainNoteID := uuid.NewString()

	if err := s.insertSeedNote(welcomeNoteID, "MeNote Quick Guide", welcomeContent, generalID, []string{"guide", "welcome"}, "markdown", true, now); err != nil {
		return err
	}
	if err := s.insertSeedNote(plainNoteID, "Sample Plain Text Note", quickPlain, workID, []string{"sample"}, "plain", false, now); err != nil {
		return err
	}

	def := defaultSettings()
	rawSettings, _ := json.Marshal(def)
	_, _ = s.db.Exec(`INSERT OR REPLACE INTO settings(key, value) VALUES(?, ?)`, settingsKey, string(rawSettings))
	_, _ = s.db.Exec(`INSERT OR REPLACE INTO settings(key, value) VALUES(?, '1')`, seededKey)
	return nil
}

func (s *Store) insertSeedNote(id, title, content, folderID string, tags []string, format string, pinned bool, now string) error {
	tagsRaw, _ := json.Marshal(tags)
	wc, cc := countWordsAndChars(content)
	snippet := makeSnippet(content, false)
	pinVal := 0
	if pinned {
		pinVal = 1
	}
	_, err := s.db.Exec(`
		INSERT INTO notes(
			id, title, content, snippet, folder_id, tags_json, format,
			is_pinned, word_count, char_count, created_at, updated_at
		) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, title, content, snippet, folderID, string(tagsRaw), format,
		pinVal, wc, cc, now, now,
	)
	return err
}
