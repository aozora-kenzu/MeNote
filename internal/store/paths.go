package store

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// renameDirFn allows unit tests to simulate directory rename failures during migration.
var renameDirFn = os.Rename

// ResolvePortableDataDir locates the portable ./data directory beside the executable.
// If a legacy MeNoteData/ directory exists and ./data/ does not, it migrates it safely.
func ResolvePortableDataDir() (string, error) {
	baseDir, err := resolvePortableBaseDir()
	if err != nil {
		return "", err
	}
	return resolveDataDirInBase(baseDir)
}

func resolvePortableBaseDir() (string, error) {
	exePath, err := os.Executable()
	if err == nil && exePath != "" {
		if resolved, evalErr := filepath.EvalSymlinks(exePath); evalErr == nil {
			exePath = resolved
		}
		exeDir := filepath.Dir(exePath)
		lowerDir := strings.ToLower(exeDir)
		tempDir := strings.ToLower(os.TempDir())
		if strings.Contains(lowerDir, "go-build") || (tempDir != "" && strings.HasPrefix(lowerDir, tempDir)) {
			if cwd, cwdErr := os.Getwd(); cwdErr == nil {
				return cwd, nil
			}
		}
		return exeDir, nil
	}
	return os.Getwd()
}

func resolveDataDirInBase(baseDir string) (string, error) {
	dataDir := filepath.Join(baseDir, "data")
	legacyDir := filepath.Join(baseDir, "MeNoteData")

	// One-time migration from legacy MeNoteData/ -> data/ when data/ does not exist yet.
	_, dataStatErr := os.Stat(dataDir)
	if dataStatErr != nil && !os.IsNotExist(dataStatErr) {
		return "", fmt.Errorf("failed to inspect portable data directory: %w", dataStatErr)
	}
	if os.IsNotExist(dataStatErr) {
		info, legErr := os.Stat(legacyDir)
		if legErr != nil && !os.IsNotExist(legErr) {
			return "", fmt.Errorf("failed to inspect legacy MeNoteData directory: %w", legErr)
		}
		if legErr == nil && info.IsDir() {
			if err := migrateLegacyDataDir(baseDir, legacyDir, dataDir); err != nil {
				return "", err
			}
		}
	}

	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		return "", err
	}
	if err := os.MkdirAll(filepath.Join(dataDir, "backups"), 0o755); err != nil {
		return "", err
	}
	return dataDir, nil
}

func migrateLegacyDataDir(baseDir, legacyDir, dataDir string) error {
	// Fast path: atomic directory rename on the same filesystem.
	renameErr := renameDirFn(legacyDir, dataDir)
	if renameErr == nil {
		return nil
	}

	// Fallback path: copy into a temporary staging folder, verify integrity, then promote.
	stagingDir := filepath.Join(baseDir, "data.migrating")
	_ = os.RemoveAll(stagingDir)
	if err := os.MkdirAll(stagingDir, 0o755); err != nil {
		return fmt.Errorf("failed to migrate legacy MeNoteData (rename: %v; staging mkdir: %w)", renameErr, err)
	}

	cleanupStaging := true
	defer func() {
		if cleanupStaging {
			_ = os.RemoveAll(stagingDir)
		}
	}()

	if err := copyLegacyVaultTree(legacyDir, stagingDir); err != nil {
		return fmt.Errorf("failed to copy legacy MeNoteData during migration (rename: %v): %w", renameErr, err)
	}

	if err := verifyMigratedVaultTree(legacyDir, stagingDir); err != nil {
		return fmt.Errorf("legacy MeNoteData migration verification failed (rename: %v): %w", renameErr, err)
	}

	if err := os.Rename(stagingDir, dataDir); err != nil {
		return fmt.Errorf("failed to finalize migrated data directory (rename: %v): %w", renameErr, err)
	}

	cleanupStaging = false
	return nil
}

func copyLegacyVaultTree(srcRoot, dstRoot string) error {
	return filepath.WalkDir(srcRoot, func(path string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		rel, err := filepath.Rel(srcRoot, path)
		if err != nil {
			return err
		}
		if rel == "." {
			return nil
		}
		// Skip transient WebView2 cache directory; runtime recreates it cleanly under data/.webview2.
		if d.IsDir() && strings.EqualFold(d.Name(), ".webview2") {
			return filepath.SkipDir
		}

		target := filepath.Join(dstRoot, rel)
		if d.IsDir() {
			return os.MkdirAll(target, 0o755)
		}
		return copyFile(path, target)
	})
}

func verifyMigratedVaultTree(srcRoot, dstRoot string) error {
	err := filepath.WalkDir(srcRoot, func(path string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		rel, err := filepath.Rel(srcRoot, path)
		if err != nil {
			return err
		}
		if rel == "." {
			return nil
		}
		if d.IsDir() && strings.EqualFold(d.Name(), ".webview2") {
			return filepath.SkipDir
		}
		if d.IsDir() {
			return nil
		}

		srcInfo, err := d.Info()
		if err != nil {
			return err
		}
		dstPath := filepath.Join(dstRoot, rel)
		dstInfo, err := os.Stat(dstPath)
		if err != nil {
			return fmt.Errorf("missing migrated file %s: %w", rel, err)
		}
		if dstInfo.Size() != srcInfo.Size() {
			return fmt.Errorf("size mismatch for migrated file %s: got %d, want %d", rel, dstInfo.Size(), srcInfo.Size())
		}
		return nil
	})
	if err != nil {
		return err
	}

	migratedDB := filepath.Join(dstRoot, "menote.db")
	if _, statErr := os.Stat(migratedDB); statErr == nil {
		if err := validateBackupDatabase(migratedDB); err != nil {
			return fmt.Errorf("migrated menote.db failed integrity check: %w", err)
		}
	}
	return nil
}
