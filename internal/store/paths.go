package store

import (
	"os"
	"path/filepath"
	"strings"
)

// ResolvePortableDataDir locates MeNoteData next to the running executable.
// During `go run` / `wails dev`, where the binary runs from a temp build directory,
// it falls back to the current working directory so development data stays inside the workspace.
func ResolvePortableDataDir() (string, error) {
	exePath, err := os.Executable()
	baseDir := ""
	if err == nil && exePath != "" {
		resolved, evalErr := filepath.EvalSymlinks(exePath)
		if evalErr == nil {
			exePath = resolved
		}
		exeDir := filepath.Dir(exePath)
		lowerDir := strings.ToLower(exeDir)
		tempDir := strings.ToLower(os.TempDir())
		if strings.Contains(lowerDir, "go-build") || (tempDir != "" && strings.HasPrefix(lowerDir, tempDir)) {
			cwd, cwdErr := os.Getwd()
			if cwdErr == nil {
				baseDir = cwd
			} else {
				baseDir = exeDir
			}
		} else {
			baseDir = exeDir
		}
	} else {
		cwd, cwdErr := os.Getwd()
		if cwdErr != nil {
			return "", cwdErr
		}
		baseDir = cwd
	}

	dataDir := filepath.Join(baseDir, "MeNoteData")
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		return "", err
	}
	if err := os.MkdirAll(filepath.Join(dataDir, "backups"), 0o755); err != nil {
		return "", err
	}
	return dataDir, nil
}
