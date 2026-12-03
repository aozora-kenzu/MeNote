package store

import (
	"database/sql"
	"errors"
	"strings"

	"github.com/google/uuid"
)

// --- Folders ---

func (s *Store) ListFolders() ([]Folder, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	rows, err := s.db.Query(`
		SELECT f.id, f.name, f.color, f.icon, f.sort_order,
		       (SELECT COUNT(*) FROM notes n WHERE n.folder_id = f.id AND n.is_trashed = 0) AS note_count,
		       f.created_at, f.updated_at
		FROM folders f
		ORDER BY LOWER(f.name) ASC, f.sort_order ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	folders := []Folder{}
	for rows.Next() {
		var f Folder
		if err := rows.Scan(&f.ID, &f.Name, &f.Color, &f.Icon, &f.SortOrder, &f.NoteCount, &f.CreatedAt, &f.UpdatedAt); err != nil {
			return nil, err
		}
		folders = append(folders, f)
	}
	return folders, rows.Err()
}

func (s *Store) CreateFolder(name, color, icon string) (Folder, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	name = strings.TrimSpace(name)
	if name == "" {
		return Folder{}, errors.New("nama folder tidak boleh kosong")
	}
	if color == "" {
		color = "#dc2626"
	}
	if icon == "" {
		icon = "folder"
	}
	var maxOrder sql.NullInt64
	_ = s.db.QueryRow(`SELECT MAX(sort_order) FROM folders`).Scan(&maxOrder)
	now := nowISO()
	f := Folder{
		ID:        uuid.NewString(),
		Name:      name,
		Color:     color,
		Icon:      icon,
		SortOrder: int(maxOrder.Int64) + 1,
		CreatedAt: now,
		UpdatedAt: now,
	}
	_, err := s.db.Exec(`
		INSERT INTO folders(id, name, color, icon, sort_order, created_at, updated_at)
		VALUES(?, ?, ?, ?, ?, ?, ?)`,
		f.ID, f.Name, f.Color, f.Icon, f.SortOrder, f.CreatedAt, f.UpdatedAt,
	)
	return f, err
}

func (s *Store) UpdateFolder(id, name, color, icon string) (Folder, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	name = strings.TrimSpace(name)
	if name == "" {
		return Folder{}, errors.New("nama folder tidak boleh kosong")
	}
	if color == "" {
		color = "#dc2626"
	}
	if icon == "" {
		icon = "folder"
	}
	now := nowISO()
	res, err := s.db.Exec(`
		UPDATE folders SET name = ?, color = ?, icon = ?, updated_at = ?
		WHERE id = ?`,
		name, color, icon, now, id,
	)
	if err != nil {
		return Folder{}, err
	}
	aff, _ := res.RowsAffected()
	if aff == 0 {
		return Folder{}, errors.New("folder tidak ditemukan")
	}
	var f Folder
	err = s.db.QueryRow(`
		SELECT f.id, f.name, f.color, f.icon, f.sort_order,
		       (SELECT COUNT(*) FROM notes n WHERE n.folder_id = f.id AND n.is_trashed = 0),
		       f.created_at, f.updated_at
		FROM folders f WHERE f.id = ?`, id,
	).Scan(&f.ID, &f.Name, &f.Color, &f.Icon, &f.SortOrder, &f.NoteCount, &f.CreatedAt, &f.UpdatedAt)
	return f, err
}

func (s *Store) DeleteFolder(id string) ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	rows, err := tx.Query(`SELECT id FROM notes WHERE folder_id = ? AND is_trashed = 0`, id)
	if err != nil {
		return nil, err
	}
	deletedIDs := []string{}
	for rows.Next() {
		var nid string
		if scanErr := rows.Scan(&nid); scanErr == nil {
			deletedIDs = append(deletedIDs, nid)
		}
	}
	_ = rows.Close()

	if _, err := tx.Exec(`DELETE FROM notes WHERE folder_id = ? AND is_trashed = 0`, id); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(`UPDATE notes SET folder_id = '' WHERE folder_id = ? AND is_trashed = 1`, id); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(`UPDATE watched_folders SET folder_id = '' WHERE folder_id = ?`, id); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(`DELETE FROM folders WHERE id = ?`, id); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}

	for _, nid := range deletedIDs {
		delete(s.sessionPasswords, nid)
	}
	return deletedIDs, nil
}
