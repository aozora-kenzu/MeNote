package store

import (
	"archive/zip"
	"bytes"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
)

const maxImportFileBytes = 5 * 1024 * 1024 // 5 MB safety limit per text file

var supportedTextExtensions = map[string]bool{
	".txt": true, ".md": true, ".markdown": true, ".log": true,
	".json": true, ".csv": true, ".tsv": true,
	".ini": true, ".cfg": true, ".conf": true, ".env": true,
	".yaml": true, ".yml": true, ".toml": true, ".xml": true,
	".sql": true, ".html": true, ".htm": true, ".css": true,
	".js": true, ".ts": true, ".jsx": true, ".tsx": true,
	".py": true, ".go": true, ".rs": true, ".java": true,
	".c": true, ".cpp": true, ".h": true, ".cs": true,
	".php": true, ".rb": true, ".sh": true, ".bat": true, ".ps1": true,
}

var skippedDirNames = map[string]bool{
	".git": true, "node_modules": true, ".svn": true,
	".venv": true, "venv": true, "dist": true, "build": true,
	"menotedata": true, "$recycle.bin": true, "system volume information": true,
}

var skippedFileNames = map[string]bool{
	"thumbs.db": true, "desktop.ini": true, ".ds_store": true,
}

// ShouldSkipWatchDir returns true for hidden/system/build directories skipped by recursive import & watcher.
func ShouldSkipWatchDir(dirName string) bool {
	lower := strings.ToLower(strings.TrimSpace(dirName))
	if lower == "" {
		return false
	}
	return skippedDirNames[lower] || strings.HasPrefix(lower, ".")
}

func isTextExtension(path string, allowed []string) bool {
	base := strings.ToLower(filepath.Base(path))
	if skippedFileNames[base] {
		return false
	}
	ext := strings.ToLower(filepath.Ext(path))
	if len(allowed) > 0 {
		for _, a := range allowed {
			if strings.ToLower(strings.TrimSpace(a)) == ext {
				return true
			}
		}
		return false
	}
	if ext == "" {
		return !strings.HasPrefix(base, ".")
	}
	return supportedTextExtensions[ext]
}

func readCleanTextFile(path string) (string, error) {
	info, err := os.Stat(path)
	if err != nil {
		return "", err
	}
	if info.Size() > maxImportFileBytes {
		return "", fmt.Errorf("file size exceeds 5MB limit (%s)", filepath.Base(path))
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	raw = bytes.TrimPrefix(raw, []byte{0xEF, 0xBB, 0xBF})
	probeLen := len(raw)
	if probeLen > 4096 {
		probeLen = 4096
	}
	if bytes.IndexByte(raw[:probeLen], 0) >= 0 {
		return "", fmt.Errorf("binary file is not supported (%s)", filepath.Base(path))
	}
	if !utf8.Valid(raw) {
		return "", fmt.Errorf("file is not valid UTF-8 (%s)", filepath.Base(path))
	}
	content := strings.ReplaceAll(string(raw), "\r\n", "\n")
	return content, nil
}

func inferFormatFromPath(path string) string {
	ext := strings.ToLower(filepath.Ext(path))
	switch ext {
	case ".md", ".markdown":
		return "markdown"
	case ".json":
		return "json"
	case ".html", ".htm":
		return "html"
	case "":
		return "raw"
	case ".js", ".ts", ".jsx", ".tsx", ".py", ".go", ".rs", ".java",
		".c", ".cpp", ".h", ".cs", ".php", ".rb", ".sh", ".bat", ".ps1",
		".sql", ".css", ".xml", ".yaml", ".yml", ".toml", ".ini", ".cfg", ".conf", ".env":
		return "code"
	default:
		return "plain"
	}
}

func titleFromPath(path string) string {
	base := filepath.Base(path)
	ext := filepath.Ext(base)
	name := strings.TrimSuffix(base, ext)
	if strings.TrimSpace(name) == "" {
		return base
	}
	return name
}

func (s *Store) ensureFolderByName(name string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return "", nil
	}
	s.mu.RLock()
	var id string
	err := s.db.QueryRow(`SELECT id FROM folders WHERE LOWER(name) = LOWER(?) LIMIT 1`, name).Scan(&id)
	s.mu.RUnlock()
	if err == nil && id != "" {
		return id, nil
	}
	f, err := s.CreateFolder(name, "#58a6ff", "folder")
	if err != nil {
		return "", err
	}
	return f.ID, nil
}

// ImportPaths imports one or more files or directories into MeNote.
func (s *Store) ImportPaths(paths []string, targetFolderID string, recursive bool) (ImportResult, error) {
	result := ImportResult{
		FolderID:    targetFolderID,
		ImportedIDs: []string{},
		Errors:      []string{},
	}

	type candidate struct {
		filePath string
		folderID string
	}
	var candidates []candidate

	for _, p := range paths {
		p = strings.TrimSpace(p)
		if p == "" {
			continue
		}
		absPath, err := filepath.Abs(p)
		if err != nil {
			absPath = p
		}
		info, err := os.Stat(absPath)
		if err != nil {
			result.Errors = append(result.Errors, fmt.Sprintf("%s: %v", p, err))
			continue
		}

		if !info.IsDir() {
			candidates = append(candidates, candidate{filePath: absPath, folderID: targetFolderID})
			continue
		}

		dirFolderID := targetFolderID
		if dirFolderID == "" {
			if createdID, fErr := s.ensureFolderByName(filepath.Base(absPath)); fErr == nil {
				dirFolderID = createdID
				if result.FolderID == "" {
					result.FolderID = createdID
				}
			}
		}

		walkErr := filepath.WalkDir(absPath, func(path string, d fs.DirEntry, walkErr error) error {
			if walkErr != nil {
				return nil
			}
			if d.IsDir() {
				if path != absPath {
					if !recursive {
						return filepath.SkipDir
					}
					if ShouldSkipWatchDir(d.Name()) {
						return filepath.SkipDir
					}
				}
				return nil
			}
			if !isTextExtension(path, nil) {
				return nil
			}
			candidates = append(candidates, candidate{filePath: path, folderID: dirFolderID})
			return nil
		})
		if walkErr != nil {
			result.Errors = append(result.Errors, walkErr.Error())
		}
	}

	for _, c := range candidates {
		id, status, err := s.importSingleFile(c.filePath, c.folderID, "")
		if err != nil {
			result.SkippedCount++
			result.Errors = append(result.Errors, err.Error())
			continue
		}
		switch status {
		case "imported":
			result.ImportedCount++
			result.ImportedIDs = append(result.ImportedIDs, id)
		case "updated":
			result.UpdatedCount++
			result.ImportedIDs = append(result.ImportedIDs, id)
		default:
			result.SkippedCount++
		}
	}
	return result, nil
}

func (s *Store) importSingleFile(filePath, folderID, linkedFolderID string) (string, string, error) {
	content, err := readCleanTextFile(filePath)
	if err != nil {
		return "", "skipped", err
	}
	info, err := os.Stat(filePath)
	if err != nil {
		return "", "skipped", err
	}
	mtime := info.ModTime().UTC().Format(time.RFC3339Nano)
	title := titleFromPath(filePath)
	format := inferFormatFromPath(filePath)
	wc, cc := countWordsAndChars(content)
	snippet := makeSnippet(content, false)
	now := nowISO()

	s.mu.Lock()
	defer s.mu.Unlock()

	var existingID, existingMtime string
	var isLocked, isTrashed int
	err = s.db.QueryRow(`
		SELECT id, source_mtime, is_locked, is_trashed
		FROM notes WHERE LOWER(source_path) = LOWER(?) AND is_trashed = 0
		LIMIT 1`, filePath,
	).Scan(&existingID, &existingMtime, &isLocked, &isTrashed)

	if err == nil && existingID != "" {
		if isLocked == 1 {
			return existingID, "skipped", nil
		}
		if existingMtime == mtime {
			return existingID, "skipped", nil
		}
		_, updErr := s.db.Exec(`
			UPDATE notes
			SET title = ?, content = ?, snippet = ?, format = ?,
			    source_mtime = ?, word_count = ?, char_count = ?, updated_at = ?
			WHERE id = ?`,
			title, content, snippet, format, mtime, wc, cc, now, existingID,
		)
		if updErr != nil {
			return "", "skipped", updErr
		}
		return existingID, "updated", nil
	}

	id := uuid.NewString()
	_, insErr := s.db.Exec(`
		INSERT INTO notes(
			id, title, content, snippet, folder_id, tags_json, format,
			source_path, linked_folder_id, source_mtime, word_count, char_count, created_at, updated_at
		) VALUES(?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, title, content, snippet, folderID, format,
		filePath, linkedFolderID, mtime, wc, cc, now, now,
	)
	if insErr != nil {
		return "", "skipped", insErr
	}
	return id, "imported", nil
}

// --- Watched / Linked Folders ---

func (s *Store) ListWatchedFolders() ([]WatchedFolder, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	rows, err := s.db.Query(`
		SELECT w.id, w.path, w.folder_id, COALESCE(f.name, ''), w.recursive,
		       w.extensions_json, w.auto_write_back, w.last_synced_at, w.created_at
		FROM watched_folders w
		LEFT JOIN folders f ON f.id = w.folder_id
		ORDER BY w.created_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []WatchedFolder{}
	for rows.Next() {
		var w WatchedFolder
		var rec, wb int
		var extRaw string
		if err := rows.Scan(&w.ID, &w.Path, &w.FolderID, &w.FolderName, &rec, &extRaw, &wb, &w.LastSyncedAt, &w.CreatedAt); err != nil {
			return nil, err
		}
		w.Recursive = rec == 1
		w.AutoWriteBack = wb == 1
		_ = json.Unmarshal([]byte(extRaw), &w.Extensions)
		if len(w.Extensions) == 0 {
			w.Extensions = []string{".txt", ".md", ".log"}
		}
		out = append(out, w)
	}
	return out, rows.Err()
}

func (s *Store) AddWatchedFolder(dirPath string, recursive bool, autoWriteBack bool, extensions []string) (WatchedFolder, ImportResult, error) {
	absPath, err := filepath.Abs(strings.TrimSpace(dirPath))
	if err != nil {
		return WatchedFolder{}, ImportResult{}, err
	}
	info, err := os.Stat(absPath)
	if err != nil || !info.IsDir() {
		return WatchedFolder{}, ImportResult{}, errors.New("drive folder is invalid or not found")
	}

	if len(extensions) == 0 {
		extensions = []string{".txt", ".md", ".log"}
	}
	cleanExt := make([]string, 0, len(extensions))
	for _, e := range extensions {
		e = strings.ToLower(strings.TrimSpace(e))
		if e == "" {
			continue
		}
		if !strings.HasPrefix(e, ".") {
			e = "." + e
		}
		cleanExt = append(cleanExt, e)
	}
	if len(cleanExt) == 0 {
		cleanExt = []string{".txt", ".md", ".log"}
	}
	extRaw, _ := json.Marshal(cleanExt)

	folderID, err := s.ensureFolderByName(filepath.Base(absPath))
	if err != nil {
		return WatchedFolder{}, ImportResult{}, err
	}

	s.mu.Lock()
	var existingID string
	_ = s.db.QueryRow(`SELECT id FROM watched_folders WHERE LOWER(path) = LOWER(?)`, absPath).Scan(&existingID)
	if existingID != "" {
		s.mu.Unlock()
		return WatchedFolder{}, ImportResult{}, errors.New("folder is already registered as a Watched Folder")
	}

	id := uuid.NewString()
	now := nowISO()
	recInt := 0
	if recursive {
		recInt = 1
	}
	wbInt := 0
	if autoWriteBack {
		wbInt = 1
	}
	_, err = s.db.Exec(`
		INSERT INTO watched_folders(id, path, folder_id, recursive, extensions_json, auto_write_back, last_synced_at, created_at)
		VALUES(?, ?, ?, ?, ?, ?, '', ?)`,
		id, absPath, folderID, recInt, string(extRaw), wbInt, now,
	)
	s.mu.Unlock()
	if err != nil {
		return WatchedFolder{}, ImportResult{}, err
	}

	res, syncErr := s.SyncWatchedFolder(id)
	if syncErr != nil {
		res.Errors = append(res.Errors, syncErr.Error())
	}

	list, _ := s.ListWatchedFolders()
	for _, item := range list {
		if item.ID == id {
			return item, res, nil
		}
	}
	return WatchedFolder{ID: id, Path: absPath, FolderID: folderID, Recursive: recursive, Extensions: cleanExt, AutoWriteBack: autoWriteBack, CreatedAt: now}, res, nil
}

func (s *Store) ToggleWatchedWriteBack(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`UPDATE watched_folders SET auto_write_back = CASE WHEN auto_write_back = 1 THEN 0 ELSE 1 END WHERE id = ?`, id)
	return err
}

func (s *Store) RemoveWatchedFolder(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, err := s.db.Exec(`UPDATE notes SET linked_folder_id = '' WHERE linked_folder_id = ?`, id); err != nil {
		return err
	}
	_, err := s.db.Exec(`DELETE FROM watched_folders WHERE id = ?`, id)
	return err
}

func (s *Store) SyncWatchedFolder(id string) (ImportResult, error) {
	s.mu.RLock()
	var wf WatchedFolder
	var rec, wb int
	var extRaw string
	err := s.db.QueryRow(`
		SELECT id, path, folder_id, recursive, extensions_json, auto_write_back
		FROM watched_folders WHERE id = ?`, id,
	).Scan(&wf.ID, &wf.Path, &wf.FolderID, &rec, &extRaw, &wb)
	s.mu.RUnlock()
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return ImportResult{}, errors.New("watched folder not found")
		}
		return ImportResult{}, err
	}
	wf.Recursive = rec == 1
	_ = json.Unmarshal([]byte(extRaw), &wf.Extensions)

	res := ImportResult{
		FolderID:    wf.FolderID,
		ImportedIDs: []string{},
		Errors:      []string{},
	}
	if _, statErr := os.Stat(wf.Path); statErr != nil {
		return res, fmt.Errorf("folder is not accessible: %w", statErr)
	}

	if wf.FolderID != "" {
		s.mu.RLock()
		var exists int
		_ = s.db.QueryRow(`SELECT COUNT(*) FROM folders WHERE id = ?`, wf.FolderID).Scan(&exists)
		s.mu.RUnlock()
		if exists == 0 {
			if newFID, fErr := s.ensureFolderByName(filepath.Base(wf.Path)); fErr == nil {
				wf.FolderID = newFID
				s.mu.Lock()
				_, _ = s.db.Exec(`UPDATE watched_folders SET folder_id = ? WHERE id = ?`, newFID, wf.ID)
				s.mu.Unlock()
			}
		}
	}

	_ = filepath.WalkDir(wf.Path, func(path string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return nil
		}
		if d.IsDir() {
			if path != wf.Path {
				if !wf.Recursive {
					return filepath.SkipDir
				}
				if ShouldSkipWatchDir(d.Name()) {
					return filepath.SkipDir
				}
			}
			return nil
		}
		if !isTextExtension(path, wf.Extensions) {
			return nil
		}
		noteID, status, impErr := s.importSingleFile(path, wf.FolderID, wf.ID)
		if impErr != nil {
			res.SkippedCount++
			res.Errors = append(res.Errors, impErr.Error())
			return nil
		}
		switch status {
		case "imported":
			res.ImportedCount++
			res.ImportedIDs = append(res.ImportedIDs, noteID)
		case "updated":
			res.UpdatedCount++
			res.ImportedIDs = append(res.ImportedIDs, noteID)
		default:
			res.SkippedCount++
		}
		return nil
	})

	s.mu.Lock()
	_, _ = s.db.Exec(`UPDATE watched_folders SET last_synced_at = ? WHERE id = ?`, nowISO(), wf.ID)
	s.mu.Unlock()
	return res, nil
}

func (s *Store) SyncAllWatchedFolders() (ImportResult, error) {
	list, err := s.ListWatchedFolders()
	if err != nil {
		return ImportResult{}, err
	}
	total := ImportResult{
		ImportedIDs: []string{},
		Errors:      []string{},
	}
	for _, wf := range list {
		sub, sErr := s.SyncWatchedFolder(wf.ID)
		total.ImportedCount += sub.ImportedCount
		total.UpdatedCount += sub.UpdatedCount
		total.SkippedCount += sub.SkippedCount
		total.ImportedIDs = append(total.ImportedIDs, sub.ImportedIDs...)
		total.Errors = append(total.Errors, sub.Errors...)
		if sErr != nil {
			total.Errors = append(total.Errors, sErr.Error())
		}
	}
	return total, nil
}

// --- Export ---

func SanitizeFileName(name string) string {
	replacer := strings.NewReplacer(
		"<", "_", ">", "_", ":", "_", "\"", "_",
		"/", "_", "\\", "_", "|", "_", "?", "_", "*", "_",
	)
	cleaned := strings.TrimSpace(replacer.Replace(name))
	if cleaned == "" {
		return "note"
	}
	return cleaned
}

func (s *Store) ExportNoteToFile(noteID, targetPath, mode string) error {
	note, err := s.GetNote(noteID)
	if err != nil {
		return err
	}
	if note.IsLocked && !note.IsSessionUnlocked {
		return errors.New("unlock the note before exporting")
	}
	if mode == "html" {
		if note.Format == "html" {
			return os.WriteFile(targetPath, []byte(note.Content), 0o644)
		}
		doc := fmt.Sprintf(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>%s</title>
<style>
  body { font-family: "Ioskeley Mono", Consolas, monospace; max-width: 820px; margin: 40px auto; padding: 0 20px; line-height: 1.65; background: #0d1117; color: #e6edf3; }
  h1 { border-bottom: 1px solid #30363d; padding-bottom: 8px; }
  pre { background: #161b22; border: 1px solid #30363d; padding: 16px; border-radius: 8px; white-space: pre-wrap; font-family: "Ioskeley Mono", Consolas, monospace; font-size: 14px; }
  .meta { color: #8b949e; font-size: 12px; margin-bottom: 20px; }
</style>
</head>
<body>
  <h1>%s</h1>
  <div class="meta">Exported from MeNote &middot; Updated: %s</div>
  <pre>%s</pre>
</body>
</html>`, html.EscapeString(note.Title), html.EscapeString(note.Title), html.EscapeString(note.UpdatedAt), html.EscapeString(note.Content))
		return os.WriteFile(targetPath, []byte(doc), 0o644)
	}
	return os.WriteFile(targetPath, []byte(note.Content), 0o644)
}

func (s *Store) ExportAllZip(zipPath string) (int, error) {
	folders, err := s.ListFolders()
	if err != nil {
		return 0, err
	}
	folderMap := make(map[string]string)
	for _, f := range folders {
		folderMap[f.ID] = SanitizeFileName(f.Name)
	}

	summaries, err := s.ListNoteSummaries(false)
	if err != nil {
		return 0, err
	}

	fOut, err := os.Create(zipPath)
	if err != nil {
		return 0, err
	}
	defer fOut.Close()

	zw := zip.NewWriter(fOut)
	defer zw.Close()

	usedNames := make(map[string]int)
	exported := 0
	for _, sum := range summaries {
		note, nErr := s.GetNote(sum.ID)
		if nErr != nil {
			continue
		}
		dir := "Uncategorized"
		if name, ok := folderMap[note.FolderID]; ok && name != "" {
			dir = name
		}
		ext := ".txt"
		switch note.Format {
		case "markdown":
			ext = ".md"
		case "raw":
			ext = ""
		case "json":
			ext = ".json"
		case "html":
			ext = ".html"
		case "code":
			if srcExt := filepath.Ext(note.SourcePath); srcExt != "" {
				ext = srcExt
			} else {
				ext = ".txt"
			}
		}
		baseName := SanitizeFileName(note.Title)
		relKey := dir + "/" + baseName + ext
		if count, exists := usedNames[relKey]; exists {
			usedNames[relKey] = count + 1
			relKey = fmt.Sprintf("%s/%s_%d%s", dir, baseName, count+1, ext)
		} else {
			usedNames[relKey] = 1
		}

		body := note.Content
		if note.IsLocked && !note.IsSessionUnlocked {
			body = "[MeNote] This note is encrypted with AES-256-GCM and was locked during export."
			relKey = strings.TrimSuffix(relKey, ext) + ".locked.txt"
		}
		w, wErr := zw.Create(relKey)
		if wErr != nil {
			continue
		}
		if _, wErr := w.Write([]byte(body)); wErr == nil {
			exported++
		}
	}
	return exported, nil
}
