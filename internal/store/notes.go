package store

import (
	"database/sql"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"time"
	"unicode/utf8"

	"MeNote/internal/crypto"

	"github.com/google/uuid"
)

func makeSnippet(content string, isLocked bool) string {
	if isLocked {
		return "Catatan terkunci (terenkripsi AES-256)"
	}
	cleaned := strings.Join(strings.Fields(content), " ")
	if cleaned == "" {
		return "Catatan kosong..."
	}
	runes := []rune(cleaned)
	if len(runes) > 130 {
		return string(runes[:130]) + "..."
	}
	return string(runes)
}

func countWordsAndChars(content string) (int, int) {
	return len(strings.Fields(content)), utf8.RuneCountInString(content)
}

func parseTags(raw string) []string {
	var tags []string
	if err := json.Unmarshal([]byte(raw), &tags); err != nil || tags == nil {
		return []string{}
	}
	return tags
}

func normalizeTags(tags []string) []string {
	seen := make(map[string]struct{})
	out := make([]string, 0, len(tags))
	for _, t := range tags {
		cleaned := strings.TrimSpace(strings.TrimPrefix(t, "#"))
		if cleaned == "" {
			continue
		}
		lower := strings.ToLower(cleaned)
		if _, ok := seen[lower]; ok {
			continue
		}
		seen[lower] = struct{}{}
		out = append(out, cleaned)
	}
	return out
}

// --- Notes ---

func (s *Store) scanNoteSummary(scanner interface {
	Scan(dest ...any) error
}) (NoteSummary, error) {
	var n NoteSummary
	var tagsRaw string
	var pinned, readOnly, locked, trashed int
	err := scanner.Scan(
		&n.ID, &n.Title, &n.Snippet, &n.FolderID, &tagsRaw, &n.Format,
		&pinned, &readOnly, &locked, &trashed, &n.TrashedAt,
		&n.SourcePath, &n.LinkedFolderID, &n.WordCount, &n.CharCount,
		&n.CreatedAt, &n.UpdatedAt,
	)
	if err != nil {
		return n, err
	}
	n.Tags = parseTags(tagsRaw)
	n.IsPinned = pinned == 1
	n.IsReadOnly = readOnly == 1
	n.IsLocked = locked == 1
	n.IsTrashed = trashed == 1
	if n.IsLocked {
		_, ok := s.sessionPasswords[n.ID]
		n.IsSessionUnlocked = ok
	}
	return n, nil
}

func (s *Store) ListNoteSummaries(includeTrashed bool) ([]NoteSummary, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	query := `
		SELECT id, title, snippet, folder_id, tags_json, format,
		       is_pinned, is_read_only, is_locked, is_trashed, trashed_at,
		       source_path, linked_folder_id, word_count, char_count,
		       created_at, updated_at
		FROM notes`
	if !includeTrashed {
		query += ` WHERE is_trashed = 0`
	}
	query += ` ORDER BY is_pinned DESC, updated_at DESC`

	rows, err := s.db.Query(query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []NoteSummary{}
	for rows.Next() {
		item, err := s.scanNoteSummary(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (s *Store) GetNote(id string) (Note, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	var n Note
	var tagsRaw, encContent, salt string
	var pinned, readOnly, locked, trashed int

	err := s.db.QueryRow(`
		SELECT id, title, content, encrypted_content, salt, snippet, folder_id, tags_json, format,
		       is_pinned, is_read_only, is_locked, is_trashed, trashed_at,
		       source_path, linked_folder_id, word_count, char_count,
		       created_at, updated_at
		FROM notes WHERE id = ?`, id,
	).Scan(
		&n.ID, &n.Title, &n.Content, &encContent, &salt, &n.Snippet, &n.FolderID, &tagsRaw, &n.Format,
		&pinned, &readOnly, &locked, &trashed, &n.TrashedAt,
		&n.SourcePath, &n.LinkedFolderID, &n.WordCount, &n.CharCount,
		&n.CreatedAt, &n.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return Note{}, errors.New("catatan tidak ditemukan")
		}
		return Note{}, err
	}

	n.Tags = parseTags(tagsRaw)
	n.IsPinned = pinned == 1
	n.IsReadOnly = readOnly == 1
	n.IsLocked = locked == 1
	n.IsTrashed = trashed == 1

	if n.IsLocked {
		pass, ok := s.sessionPasswords[n.ID]
		if ok && encContent != "" {
			plain, decErr := crypto.DecryptText(encContent, salt, pass)
			if decErr == nil {
				n.Content = plain
				n.IsSessionUnlocked = true
				n.WordCount, n.CharCount = countWordsAndChars(plain)
			} else {
				n.Content = ""
				n.IsSessionUnlocked = false
			}
		} else {
			n.Content = ""
			n.IsSessionUnlocked = false
		}
	}
	return n, nil
}

func isValidNoteFormat(format string) bool {
	switch format {
	case "plain", "markdown", "raw", "json", "html", "code":
		return true
	default:
		return false
	}
}

func (s *Store) CreateNote(folderID, title, format, content string) (Note, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	title = strings.TrimSpace(title)
	if title == "" {
		title = "Catatan Tanpa Judul"
	}
	if !isValidNoteFormat(format) {
		format = "markdown"
	}
	now := nowISO()
	id := uuid.NewString()
	wc, cc := countWordsAndChars(content)
	snippet := makeSnippet(content, false)

	_, err := s.db.Exec(`
		INSERT INTO notes(
			id, title, content, snippet, folder_id, tags_json, format,
			word_count, char_count, created_at, updated_at
		) VALUES(?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?)`,
		id, title, content, snippet, folderID, format, wc, cc, now, now,
	)
	if err != nil {
		return Note{}, err
	}

	return Note{
		NoteSummary: NoteSummary{
			ID:        id,
			Title:     title,
			Snippet:   snippet,
			FolderID:  folderID,
			Tags:      []string{},
			Format:    format,
			WordCount: wc,
			CharCount: cc,
			CreatedAt: now,
			UpdatedAt: now,
		},
		Content: content,
	}, nil
}

func (s *Store) SaveNote(id, title, content, format string, tags []string, folderID string) (Note, error) {
	s.mu.Lock()
	var writeBackPath string
	var writeBackContent string

	var curReadOnly, curLocked, curTrashed int
	var curLinkedFolder, curSourcePath string
	err := s.db.QueryRow(`
		SELECT is_read_only, is_locked, is_trashed, linked_folder_id, source_path
		FROM notes WHERE id = ?`, id,
	).Scan(&curReadOnly, &curLocked, &curTrashed, &curLinkedFolder, &curSourcePath)
	if err != nil {
		s.mu.Unlock()
		return Note{}, errors.New("catatan tidak ditemukan")
	}
	if curReadOnly == 1 {
		s.mu.Unlock()
		return Note{}, errors.New("catatan berada dalam mode Baca Saja (Read-Only)")
	}

	title = strings.TrimSpace(title)
	if title == "" {
		title = "Catatan Tanpa Judul"
	}
	if !isValidNoteFormat(format) {
		format = "plain"
	}
	cleanTags := normalizeTags(tags)
	tagsRaw, _ := json.Marshal(cleanTags)
	now := nowISO()
	wc, cc := countWordsAndChars(content)

	if curLocked == 1 {
		pass, ok := s.sessionPasswords[id]
		if !ok {
			s.mu.Unlock()
			return Note{}, errors.New("catatan masih terkunci, buka kunci terlebih dahulu untuk menyimpan perubahan")
		}
		enc, salt, encErr := crypto.EncryptText(content, pass)
		if encErr != nil {
			s.mu.Unlock()
			return Note{}, encErr
		}
		snippet := makeSnippet("", true)
		_, err = s.db.Exec(`
			UPDATE notes
			SET title = ?, content = '', encrypted_content = ?, salt = ?, snippet = ?,
			    folder_id = ?, tags_json = ?, format = ?, word_count = ?, char_count = ?, updated_at = ?
			WHERE id = ?`,
			title, enc, salt, snippet, folderID, string(tagsRaw), format, wc, cc, now, id,
		)
	} else {
		snippet := makeSnippet(content, false)
		_, err = s.db.Exec(`
			UPDATE notes
			SET title = ?, content = ?, snippet = ?, folder_id = ?, tags_json = ?,
			    format = ?, word_count = ?, char_count = ?, updated_at = ?
			WHERE id = ?`,
			title, content, snippet, folderID, string(tagsRaw), format, wc, cc, now, id,
		)
		if err == nil {
			s.maybeSnapshotLocked(id, title, content, format, now)
			if curLinkedFolder != "" && curSourcePath != "" {
				var autoWriteBack int
				if qErr := s.db.QueryRow(`SELECT auto_write_back FROM watched_folders WHERE id = ?`, curLinkedFolder).Scan(&autoWriteBack); qErr == nil && autoWriteBack == 1 {
					writeBackPath = curSourcePath
					writeBackContent = content
				}
			}
		}
	}
	s.mu.Unlock()

	if err != nil {
		return Note{}, err
	}

	if writeBackPath != "" {
		if writeErr := os.WriteFile(writeBackPath, []byte(writeBackContent), 0o644); writeErr == nil {
			if info, statErr := os.Stat(writeBackPath); statErr == nil {
				s.mu.Lock()
				_, _ = s.db.Exec(`UPDATE notes SET source_mtime = ? WHERE id = ?`, info.ModTime().UTC().Format(time.RFC3339Nano), id)
				s.mu.Unlock()
			}
		}
	}

	return s.GetNote(id)
}

func (s *Store) RenameNote(id, newTitle string) (NoteSummary, error) {
	newTitle = strings.TrimSpace(newTitle)
	if newTitle == "" {
		return NoteSummary{}, errors.New("judul catatan tidak boleh kosong")
	}

	s.mu.Lock()
	var isTrashed int
	err := s.db.QueryRow(`SELECT is_trashed FROM notes WHERE id = ?`, id).Scan(&isTrashed)
	if err != nil {
		s.mu.Unlock()
		return NoteSummary{}, errors.New("catatan tidak ditemukan")
	}
	if isTrashed == 1 {
		s.mu.Unlock()
		return NoteSummary{}, errors.New("catatan di sampah tidak dapat diubah namanya")
	}
	_, err = s.db.Exec(`UPDATE notes SET title = ?, updated_at = ? WHERE id = ?`, newTitle, nowISO(), id)
	s.mu.Unlock()
	if err != nil {
		return NoteSummary{}, err
	}
	n, err := s.GetNote(id)
	return n.NoteSummary, err
}

func (s *Store) TogglePin(id string) (NoteSummary, error) {
	s.mu.Lock()
	_, err := s.db.Exec(`UPDATE notes SET is_pinned = CASE WHEN is_pinned = 1 THEN 0 ELSE 1 END WHERE id = ?`, id)
	s.mu.Unlock()
	if err != nil {
		return NoteSummary{}, err
	}
	n, err := s.GetNote(id)
	return n.NoteSummary, err
}

func (s *Store) ToggleReadOnly(id string) (NoteSummary, error) {
	s.mu.Lock()
	_, err := s.db.Exec(`UPDATE notes SET is_read_only = CASE WHEN is_read_only = 1 THEN 0 ELSE 1 END WHERE id = ?`, id)
	s.mu.Unlock()
	if err != nil {
		return NoteSummary{}, err
	}
	n, err := s.GetNote(id)
	return n.NoteSummary, err
}

func (s *Store) MoveNoteToFolder(id, folderID string) (NoteSummary, error) {
	s.mu.Lock()
	_, err := s.db.Exec(`UPDATE notes SET folder_id = ?, updated_at = ? WHERE id = ?`, folderID, nowISO(), id)
	s.mu.Unlock()
	if err != nil {
		return NoteSummary{}, err
	}
	n, err := s.GetNote(id)
	return n.NoteSummary, err
}

func (s *Store) DuplicateNote(id string) (Note, error) {
	orig, err := s.GetNote(id)
	if err != nil {
		return Note{}, err
	}
	if orig.IsLocked && !orig.IsSessionUnlocked {
		return Note{}, errors.New("buka kunci catatan terlebih dahulu sebelum menduplikasi")
	}
	newTitle := orig.Title + " (Salinan)"
	dup, err := s.CreateNote(orig.FolderID, newTitle, orig.Format, orig.Content)
	if err != nil {
		return Note{}, err
	}
	if len(orig.Tags) > 0 {
		return s.SaveNote(dup.ID, dup.Title, dup.Content, dup.Format, orig.Tags, dup.FolderID)
	}
	return dup, nil
}

func (s *Store) TrashNote(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.sessionPasswords, id)
	_, err := s.db.Exec(`UPDATE notes SET is_trashed = 1, is_pinned = 0, trashed_at = ? WHERE id = ?`, nowISO(), id)
	return err
}

func (s *Store) RestoreNote(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`UPDATE notes SET is_trashed = 0, trashed_at = '', updated_at = ? WHERE id = ?`, nowISO(), id)
	return err
}

func (s *Store) DeleteNotePermanently(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.sessionPasswords, id)
	_, err := s.db.Exec(`DELETE FROM notes WHERE id = ?`, id)
	return err
}

func (s *Store) EmptyTrash() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`DELETE FROM notes WHERE is_trashed = 1`)
	return err
}
