package store

import (
	"encoding/json"
	"strings"
)

func defaultSettings() AppSettings {
	return AppSettings{
		Theme:            "dark",
		Accent:           "blue",
		Language:         "en",
		SidebarCollapsed: false,
		SidebarWidth:     280,
		DefaultFormat:    "markdown",
		EditorFontFamily: "IoskeleyMono",
		EditorFontSize:   14,
		FontLigatures:    true,
		LineNumbers:      true,
		WordWrap:         true,
		OpenTabIDs:       []string{},
		ActiveTabID:      "",
		AlwaysOnTop:      false,
		WindowMaximized:  false,
		LastBackupDir:    "",
		BackupDirs:       []string{},
		AppLockEnabled:   false,
		AutoCheckUpdates: true,
		SortBy:           "title_asc",
	}
}

func (s *Store) GetSettings() (AppSettings, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	cfg := defaultSettings()
	var raw string
	err := s.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, settingsKey).Scan(&raw)
	if err == nil && raw != "" {
		_ = json.Unmarshal([]byte(raw), &cfg)
	}

	var pinHash string
	err = s.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, appPINHashKey).Scan(&pinHash)
	cfg.AppLockEnabled = err == nil && strings.TrimSpace(pinHash) != ""

	if cfg.SidebarWidth < 210 {
		cfg.SidebarWidth = 280
	}
	if cfg.EditorFontSize < 11 || cfg.EditorFontSize > 28 {
		cfg.EditorFontSize = 14
	}
	if cfg.OpenTabIDs == nil {
		cfg.OpenTabIDs = []string{}
	}
	if cfg.BackupDirs == nil {
		cfg.BackupDirs = []string{}
	}
	if cfg.LastBackupDir == "" {
		cfg.LastBackupDir = s.backupsDir
	}
	if cfg.Language != "en" && cfg.Language != "id" {
		cfg.Language = "en"
	}
	if cfg.SortBy == "" {
		cfg.SortBy = "title_asc"
	}
	return cfg, nil
}

func (s *Store) SaveSettings(cfg AppSettings) (AppSettings, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	var pinHash string
	err := s.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, appPINHashKey).Scan(&pinHash)
	cfg.AppLockEnabled = err == nil && strings.TrimSpace(pinHash) != ""

	if cfg.Language != "en" && cfg.Language != "id" {
		cfg.Language = "en"
	}
	if cfg.SidebarWidth < 210 {
		cfg.SidebarWidth = 210
	}
	if cfg.SidebarWidth > 520 {
		cfg.SidebarWidth = 520
	}
	if cfg.EditorFontSize < 11 {
		cfg.EditorFontSize = 11
	}
	if cfg.EditorFontSize > 28 {
		cfg.EditorFontSize = 28
	}
	if cfg.OpenTabIDs == nil {
		cfg.OpenTabIDs = []string{}
	}
	if cfg.BackupDirs == nil {
		cfg.BackupDirs = []string{}
	}

	raw, err := json.Marshal(cfg)
	if err != nil {
		return cfg, err
	}
	_, err = s.db.Exec(`INSERT OR REPLACE INTO settings(key, value) VALUES(?, ?)`, settingsKey, string(raw))
	return cfg, err
}
