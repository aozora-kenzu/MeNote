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
		return nil, fmt.Errorf("gagal membuka database: %w", err)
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
			return nil, fmt.Errorf("gagal mengonfigurasi sqlite (%s): %w", pragma, err)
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
	color TEXT NOT NULL DEFAULT '#dc2626',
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
		{generalID, "Umum", "#dc2626", "bookmark", 1},
		{workID, "Kerjaan & Kode", "#2563eb", "code", 2},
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

	welcomeContent := `# Selamat Datang di MeNote

Aplikasi catatan **portable & offline** dengan semua file notepad tersimpan rapi dalam satu tempat tanpa harus mencari satu per satu di drive laptop.

## Fitur Utama yang Siap Dipakai
- [x] **Sidebar Kiri Bisa Dilipat** — tekan tombol lipat atau ` + "`Ctrl+B`" + ` agar area baca & tulis lebih lega
- [x] **Multi-Tab** — buka beberapa notepad sekaligus dan pindah cepat antar tab
- [x] **Import Massal & Drag-and-Drop** — tarik langsung file ` + "`.txt`" + `, ` + "`.md`" + `, atau seluruh folder ke jendela MeNote
- [x] **Folder Pantauan (Watch Folder)** — sinkronisasi otomatis file notepad dari folder pilihan di drive laptop
- [x] **Keamanan AES-256-GCM** — kunci catatan penting dengan kata sandi terenkripsi
- [ ] Coba klik checkbox ini langsung di mode Preview!

## Pintasan Keyboard Cepat
| Pintasan | Fungsi |
| :--- | :--- |
| ` + "`Ctrl + N`" + ` | Buat catatan baru |
| ` + "`Ctrl + K`" + ` | Pencarian cepat semua catatan |
| ` + "`Ctrl + B`" + ` | Lipat / tampilkan sidebar kiri |
| ` + "`Ctrl + F`" + ` | Cari teks di dalam catatan |
| ` + "`Ctrl + W`" + ` | Tutup tab aktif |
| ` + "`F11`" + ` | Mode Fokus / Zen |

` + "```powershell\n# Contoh blok kode dengan tombol salin 1-klik\nWrite-Host \"MeNote Portable Vault Ready!\" -ForegroundColor Red\n```"

	quickPlain := `Catatan Cepat (Mode Plain Text)
================================

Gunakan mode Plain Text untuk catatan ringan, daftar akun non-sensitif, konfigurasi, atau log harian tanpa format tambahan.

Tips:
1. Semua perubahan tersimpan otomatis (Auto-Save) ke folder MeNoteData di sebelah file MeNote.exe.
2. Aktifkan mode "Baca Saja" (ikon gembok pensil) saat hanya ingin membaca atau menyalin teks agar tidak sengaja terubah.
3. Gunakan "Kunci Catatan" untuk mengenkripsi catatan sensitif dengan kata sandi.`

	welcomeNoteID := uuid.NewString()
	plainNoteID := uuid.NewString()

	if err := s.insertSeedNote(welcomeNoteID, "Panduan Cepat MeNote", welcomeContent, generalID, []string{"panduan", "penting"}, "markdown", true, now); err != nil {
		return err
	}
	if err := s.insertSeedNote(plainNoteID, "Catatan Plain Text Contoh", quickPlain, workID, []string{"contoh"}, "plain", false, now); err != nil {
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
