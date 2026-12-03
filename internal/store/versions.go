package store

import (
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
)

func (s *Store) maybeSnapshotLocked(noteID, title, content, format, now string) {
	if strings.TrimSpace(content) == "" {
		return
	}
	var lastContent, lastCreated string
	err := s.db.QueryRow(`
		SELECT content, created_at FROM note_versions
		WHERE note_id = ? ORDER BY created_at DESC LIMIT 1`, noteID,
	).Scan(&lastContent, &lastCreated)

	if err == nil {
		if lastContent == content {
			return
		}
		if t, parseErr := time.Parse("2006-01-02T15:04:05.000000Z", lastCreated); parseErr == nil {
			if time.Since(t) < 3*time.Minute {
				return
			}
		}
	}

	_, _ = s.db.Exec(`
		INSERT INTO note_versions(id, note_id, title, content, format, created_at)
		VALUES(?, ?, ?, ?, ?, ?)`,
		uuid.NewString(), noteID, title, content, format, now,
	)
	s.pruneSnapshotsLocked(noteID, 20)
}

func (s *Store) pruneSnapshotsLocked(noteID string, keep int) {
	_, _ = s.db.Exec(`
		DELETE FROM note_versions
		WHERE note_id = ? AND id NOT IN (
			SELECT id FROM note_versions WHERE note_id = ? ORDER BY created_at DESC LIMIT ?
		)`, noteID, noteID, keep,
	)
}

func (s *Store) CreateSnapshot(noteID string) (NoteVersion, error) {
	note, err := s.GetNote(noteID)
	if err != nil {
		return NoteVersion{}, err
	}
	if note.IsLocked {
		return NoteVersion{}, errors.New("snapshot manual dinonaktifkan untuk catatan terenkripsi demi keamanan")
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	now := nowISO()
	v := NoteVersion{
		ID:        uuid.NewString(),
		NoteID:    noteID,
		Title:     note.Title,
		Content:   note.Content,
		Format:    note.Format,
		CreatedAt: now,
	}
	if _, err := s.db.Exec(`
		INSERT INTO note_versions(id, note_id, title, content, format, created_at)
		VALUES(?, ?, ?, ?, ?, ?)`,
		v.ID, v.NoteID, v.Title, v.Content, v.Format, v.CreatedAt,
	); err != nil {
		return NoteVersion{}, err
	}
	s.pruneSnapshotsLocked(noteID, 20)
	return v, nil
}

func (s *Store) ListVersions(noteID string) ([]NoteVersion, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	rows, err := s.db.Query(`
		SELECT id, note_id, title, content, format, created_at
		FROM note_versions WHERE note_id = ? ORDER BY created_at DESC`, noteID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	versions := []NoteVersion{}
	for rows.Next() {
		var v NoteVersion
		if err := rows.Scan(&v.ID, &v.NoteID, &v.Title, &v.Content, &v.Format, &v.CreatedAt); err != nil {
			return nil, err
		}
		versions = append(versions, v)
	}
	return versions, rows.Err()
}

func (s *Store) RestoreVersion(noteID, versionID string) (Note, error) {
	s.mu.Lock()
	var title, content, format string
	err := s.db.QueryRow(`
		SELECT title, content, format FROM note_versions
		WHERE id = ? AND note_id = ?`, versionID, noteID,
	).Scan(&title, &content, &format)
	if err != nil {
		s.mu.Unlock()
		return Note{}, errors.New("riwayat versi tidak ditemukan")
	}

	var locked, readOnly int
	if err := s.db.QueryRow(`SELECT is_locked, is_read_only FROM notes WHERE id = ?`, noteID).Scan(&locked, &readOnly); err != nil {
		s.mu.Unlock()
		return Note{}, err
	}
	if locked == 1 {
		s.mu.Unlock()
		return Note{}, errors.New("buka kunci dan hapus kunci terlebih dahulu")
	}
	if readOnly == 1 {
		s.mu.Unlock()
		return Note{}, errors.New("nonaktifkan mode Baca Saja terlebih dahulu")
	}

	now := nowISO()
	wc, cc := countWordsAndChars(content)
	snippet := makeSnippet(content, false)
	_, err = s.db.Exec(`
		UPDATE notes SET title = ?, content = ?, snippet = ?, format = ?, word_count = ?, char_count = ?, updated_at = ?
		WHERE id = ?`,
		title, content, snippet, format, wc, cc, now, noteID,
	)
	s.mu.Unlock()
	if err != nil {
		return Note{}, err
	}
	return s.GetNote(noteID)
}
