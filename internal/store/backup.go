package store

import (
	"database/sql"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// --- Backup, Restore & Storage Info ---

func (s *Store) vacuumSnapshotToFile(targetPath string) error {
	tmpFile, err := os.CreateTemp("", "menote-bk-*.db")
	if err != nil {
		return err
	}
	tmpPath := tmpFile.Name()
	_ = tmpFile.Close()
	_ = os.Remove(tmpPath)
	defer os.Remove(tmpPath)

	escaped := strings.ReplaceAll(tmpPath, "'", "''")
	if _, err := s.db.Exec(fmt.Sprintf("VACUUM INTO '%s'", escaped)); err != nil {
		return fmt.Errorf("gagal membuat snapshot database: %w", err)
	}

	return copyFile(tmpPath, targetPath)
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer func() {
		_ = out.Close()
	}()

	if _, err := io.Copy(out, in); err != nil {
		return err
	}
	return out.Sync()
}

func (s *Store) BackupNow() (BackupInfo, error) {
	res, err := s.BackupToDir(s.backupsDir, true, false)
	if err != nil {
		return BackupInfo{}, err
	}
	return BackupInfo{
		Name:      filepath.Base(res.DbPath),
		Path:      res.DbPath,
		SizeBytes: res.DbBytes,
		CreatedAt: res.CreatedAt,
	}, nil
}

func (s *Store) BackupToDir(targetDir string, includeDB bool, includeZip bool) (BackupResult, error) {
	if !includeDB && !includeZip {
		return BackupResult{}, errors.New("pilih minimal satu format backup (.db atau .zip)")
	}

	dir := strings.TrimSpace(targetDir)
	if dir == "" {
		dir = s.backupsDir
	}
	absDir, err := filepath.Abs(dir)
	if err == nil {
		dir = absDir
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return BackupResult{}, fmt.Errorf("folder backup tidak dapat diakses: %w", err)
	}

	stamp := time.Now().Format("20060102-150405")
	res := BackupResult{
		TargetDir: dir,
		CreatedAt: time.Now().UTC().Format(time.RFC3339),
	}

	if includeDB {
		name := fmt.Sprintf("MeNote-Backup-%s.db", stamp)
		dbTarget := filepath.Join(dir, name)
		if _, err := os.Stat(dbTarget); err == nil {
			name = fmt.Sprintf("MeNote-Backup-%s-%04d.db", stamp, time.Now().Nanosecond()/100000)
			dbTarget = filepath.Join(dir, name)
		}

		s.mu.Lock()
		vacErr := s.vacuumSnapshotToFile(dbTarget)
		s.mu.Unlock()
		if vacErr != nil {
			return BackupResult{}, vacErr
		}
		res.DbPath = dbTarget
		if fi, statErr := os.Stat(dbTarget); statErr == nil {
			res.DbBytes = fi.Size()
		}
	}

	if includeZip {
		zipName := fmt.Sprintf("MeNote-Notes-%s.zip", stamp)
		zipTarget := filepath.Join(dir, zipName)
		if _, err := os.Stat(zipTarget); err == nil {
			zipName = fmt.Sprintf("MeNote-Notes-%s-%04d.zip", stamp, time.Now().Nanosecond()/100000)
			zipTarget = filepath.Join(dir, zipName)
		}
		if _, err := s.ExportAllZip(zipTarget); err != nil {
			return BackupResult{}, fmt.Errorf("gagal membuat arsip ZIP: %w", err)
		}
		res.ZipPath = zipTarget
		if fi, statErr := os.Stat(zipTarget); statErr == nil {
			res.ZipBytes = fi.Size()
		}
	}

	// Remember target folder in settings for 1-click switching
	cfg, cfgErr := s.GetSettings()
	if cfgErr == nil {
		cfg.LastBackupDir = dir
		updatedDirs := []string{dir}
		for _, existing := range cfg.BackupDirs {
			if !strings.EqualFold(existing, dir) {
				updatedDirs = append(updatedDirs, existing)
			}
			if len(updatedDirs) >= 6 {
				break
			}
		}
		cfg.BackupDirs = updatedDirs
		_, _ = s.SaveSettings(cfg)
	}

	return res, nil
}

func (s *Store) RemoveSavedBackupDir(dir string) (AppSettings, error) {
	cfg, err := s.GetSettings()
	if err != nil {
		return AppSettings{}, err
	}
	filtered := make([]string, 0, len(cfg.BackupDirs))
	for _, d := range cfg.BackupDirs {
		if !strings.EqualFold(d, dir) {
			filtered = append(filtered, d)
		}
	}
	cfg.BackupDirs = filtered
	if strings.EqualFold(cfg.LastBackupDir, dir) {
		if len(filtered) > 0 {
			cfg.LastBackupDir = filtered[0]
		} else {
			cfg.LastBackupDir = s.backupsDir
		}
	}
	return s.SaveSettings(cfg)
}

func (s *Store) ListBackupsInDir(dir string) ([]BackupInfo, error) {
	target := strings.TrimSpace(dir)
	if target == "" {
		target = s.backupsDir
	}
	entries, err := os.ReadDir(target)
	if err != nil {
		return []BackupInfo{}, nil
	}
	list := make([]BackupInfo, 0)
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(strings.ToLower(e.Name()), ".db") {
			continue
		}
		fi, err := e.Info()
		if err != nil {
			continue
		}
		list = append(list, BackupInfo{
			Name:      e.Name(),
			Path:      filepath.Join(target, e.Name()),
			SizeBytes: fi.Size(),
			CreatedAt: fi.ModTime().UTC().Format(time.RFC3339),
		})
	}
	sort.Slice(list, func(i, j int) bool {
		return list[i].CreatedAt > list[j].CreatedAt
	})
	return list, nil
}

func validateBackupDatabase(path string) error {
	fi, err := os.Stat(path)
	if err != nil {
		return fmt.Errorf("file backup tidak ditemukan: %w", err)
	}
	if fi.IsDir() || fi.Size() == 0 {
		return errors.New("file backup tidak valid")
	}

	// Copy to local temp before opening with SQLite in case source is on DriveFS/cloud drive
	tmpFile, err := os.CreateTemp("", "menote-check-*.db")
	if err != nil {
		return err
	}
	tmpPath := tmpFile.Name()
	_ = tmpFile.Close()
	defer os.Remove(tmpPath)

	if err := copyFile(path, tmpPath); err != nil {
		return fmt.Errorf("gagal membaca file backup: %w", err)
	}

	probeDB, err := sql.Open("sqlite", tmpPath)
	if err != nil {
		return fmt.Errorf("file bukan database SQLite yang valid: %w", err)
	}
	defer probeDB.Close()

	var integrity string
	if err := probeDB.QueryRow(`PRAGMA integrity_check;`).Scan(&integrity); err != nil || strings.ToLower(integrity) != "ok" {
		return errors.New("integritas file backup rusak atau bukan database MeNote")
	}

	var tableCount int
	if err := probeDB.QueryRow(`
		SELECT COUNT(*) FROM sqlite_master
		WHERE type = 'table' AND name IN ('notes', 'folders', 'settings')`,
	).Scan(&tableCount); err != nil || tableCount < 3 {
		return errors.New("file ini bukan backup vault MeNote yang valid")
	}
	return nil
}

func (s *Store) RestoreFromBackup(backupFilePath string) (RestoreResult, error) {
	backupFilePath = strings.TrimSpace(backupFilePath)
	if backupFilePath == "" {
		return RestoreResult{}, errors.New("path file backup tidak boleh kosong")
	}
	if err := validateBackupDatabase(backupFilePath); err != nil {
		return RestoreResult{}, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	// Create safety snapshot before overwriting active DB
	safetyName := fmt.Sprintf("menote-pre-restore-%s.db", time.Now().Format("20060102-150405"))
	safetyPath := filepath.Join(s.backupsDir, safetyName)
	_ = s.vacuumSnapshotToFile(safetyPath)

	// Stage backup into local temp file next to dbPath first
	stagedPath := s.dbPath + ".restoring"
	if err := copyFile(backupFilePath, stagedPath); err != nil {
		_ = os.Remove(stagedPath)
		return RestoreResult{}, fmt.Errorf("gagal menyiapkan file restore: %w", err)
	}

	// Clear active session keys and close DB handle cleanly
	for k := range s.sessionPasswords {
		delete(s.sessionPasswords, k)
	}
	if s.db != nil {
		_ = s.db.Close()
		s.db = nil
	}
	_ = os.Remove(s.dbPath + "-wal")
	_ = os.Remove(s.dbPath + "-shm")

	if err := os.Rename(stagedPath, s.dbPath); err != nil {
		// Fallback copy if rename fails
		if copyErr := copyFile(stagedPath, s.dbPath); copyErr != nil {
			_ = os.Remove(stagedPath)
			return RestoreResult{}, fmt.Errorf("gagal mengganti database aktif: %w", copyErr)
		}
		_ = os.Remove(stagedPath)
	}

	newDB, err := sql.Open("sqlite", s.dbPath)
	if err != nil {
		return RestoreResult{}, fmt.Errorf("gagal membuka database hasil restore: %w", err)
	}
	newDB.SetMaxOpenConns(1)
	for _, pragma := range []string{
		"PRAGMA journal_mode=WAL;",
		"PRAGMA foreign_keys=ON;",
		"PRAGMA busy_timeout=5000;",
		"PRAGMA synchronous=NORMAL;",
	} {
		if _, pErr := newDB.Exec(pragma); pErr != nil {
			_ = newDB.Close()
			return RestoreResult{}, pErr
		}
	}
	s.db = newDB
	if err := s.migrate(); err != nil {
		return RestoreResult{}, err
	}

	var totalNotes, totalFolders int
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM notes WHERE is_trashed = 0`).Scan(&totalNotes)
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM folders`).Scan(&totalFolders)

	return RestoreResult{
		RestoredFrom:     backupFilePath,
		SafetyBackupPath: safetyPath,
		TotalNotes:       totalNotes,
		TotalFolders:     totalFolders,
	}, nil
}

func (s *Store) GetStorageInfo() (StorageInfo, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	info := StorageInfo{
		DataDir:      s.dataDir,
		DatabasePath: s.dbPath,
		BackupsDir:   s.backupsDir,
		Backups:      []BackupInfo{},
	}

	if fi, err := os.Stat(s.dbPath); err == nil {
		info.DatabaseBytes = fi.Size()
	}

	_ = s.db.QueryRow(`SELECT COUNT(*) FROM notes WHERE is_trashed = 0`).Scan(&info.TotalNotes)
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM notes WHERE is_trashed = 1`).Scan(&info.TrashedNotes)
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM notes WHERE is_locked = 1 AND is_trashed = 0`).Scan(&info.LockedNotes)

	info.Backups, _ = s.ListBackupsInDir(s.backupsDir)
	return info, nil
}
