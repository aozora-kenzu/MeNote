package store

import (
	"errors"
	"strings"

	"MeNote/internal/crypto"
)

// --- Encryption / Locking ---

func (s *Store) LockNoteWithPassword(id, password string) (Note, error) {
	if strings.TrimSpace(password) == "" {
		return Note{}, errors.New("password cannot be empty")
	}

	s.mu.Lock()
	var title, content, encContent, salt string
	var alreadyLocked int
	err := s.db.QueryRow(`
		SELECT title, content, encrypted_content, salt, is_locked
		FROM notes WHERE id = ?`, id,
	).Scan(&title, &content, &encContent, &salt, &alreadyLocked)
	if err != nil {
		s.mu.Unlock()
		return Note{}, errors.New("note not found")
	}

	if alreadyLocked == 1 {
		curPass, ok := s.sessionPasswords[id]
		if !ok {
			s.mu.Unlock()
			return Note{}, errors.New("note is already locked")
		}
		plain, decErr := crypto.DecryptText(encContent, salt, curPass)
		if decErr != nil {
			s.mu.Unlock()
			return Note{}, decErr
		}
		content = plain
	}

	newEnc, newSalt, encErr := crypto.EncryptText(content, password)
	if encErr != nil {
		s.mu.Unlock()
		return Note{}, encErr
	}

	now := nowISO()
	snippet := makeSnippet("", true)
	_, err = s.db.Exec(`
		UPDATE notes
		SET content = '', encrypted_content = ?, salt = ?, snippet = ?, is_locked = 1, updated_at = ?
		WHERE id = ?`,
		newEnc, newSalt, snippet, now, id,
	)
	if err == nil {
		_, _ = s.db.Exec(`DELETE FROM note_versions WHERE note_id = ?`, id)
		delete(s.sessionPasswords, id)
	}
	s.mu.Unlock()
	if err != nil {
		return Note{}, err
	}
	return s.GetNote(id)
}

func (s *Store) UnlockNoteInSession(id, password string) (Note, error) {
	s.mu.Lock()
	var encContent, salt string
	var locked int
	err := s.db.QueryRow(`SELECT encrypted_content, salt, is_locked FROM notes WHERE id = ?`, id).Scan(&encContent, &salt, &locked)
	if err != nil {
		s.mu.Unlock()
		return Note{}, errors.New("note not found")
	}
	if locked == 0 {
		s.mu.Unlock()
		return s.GetNote(id)
	}
	if _, decErr := crypto.DecryptText(encContent, salt, password); decErr != nil {
		s.mu.Unlock()
		return Note{}, decErr
	}
	s.sessionPasswords[id] = password
	s.mu.Unlock()
	return s.GetNote(id)
}

func (s *Store) LockNoteSession(id string) (Note, error) {
	s.mu.Lock()
	delete(s.sessionPasswords, id)
	s.mu.Unlock()
	return s.GetNote(id)
}

func (s *Store) LockAllNotesInSession() {
	s.mu.Lock()
	defer s.mu.Unlock()
	for k := range s.sessionPasswords {
		delete(s.sessionPasswords, k)
	}
}

func (s *Store) RemoveNoteLock(id, password string) (Note, error) {
	s.mu.Lock()
	var encContent, salt string
	var locked int
	err := s.db.QueryRow(`SELECT encrypted_content, salt, is_locked FROM notes WHERE id = ?`, id).Scan(&encContent, &salt, &locked)
	if err != nil {
		s.mu.Unlock()
		return Note{}, errors.New("note not found")
	}
	if locked == 0 {
		s.mu.Unlock()
		return s.GetNote(id)
	}

	plain, decErr := crypto.DecryptText(encContent, salt, password)
	if decErr != nil {
		s.mu.Unlock()
		return Note{}, decErr
	}
	wc, cc := countWordsAndChars(plain)
	snippet := makeSnippet(plain, false)
	_, err = s.db.Exec(`
		UPDATE notes
		SET content = ?, encrypted_content = '', salt = '', snippet = ?, is_locked = 0,
		    word_count = ?, char_count = ?, updated_at = ?
		WHERE id = ?`,
		plain, snippet, wc, cc, nowISO(), id,
	)
	delete(s.sessionPasswords, id)
	s.mu.Unlock()
	if err != nil {
		return Note{}, err
	}
	return s.GetNote(id)
}

// --- App PIN Lock ---

// HasAppPIN reports whether an application lock PIN hash is configured in settings.
func (s *Store) HasAppPIN() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	var existingHash string
	err := s.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, appPINHashKey).Scan(&existingHash)
	return err == nil && strings.TrimSpace(existingHash) != ""
}

func (s *Store) SetAppPIN(currentPIN, newPIN string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	var existingHash string
	err := s.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, appPINHashKey).Scan(&existingHash)
	if err == nil && strings.TrimSpace(existingHash) != "" {
		if !crypto.VerifyPIN(currentPIN, existingHash) {
			return errors.New("current PIN is incorrect")
		}
	}

	hashed, err := crypto.HashPIN(newPIN)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(`INSERT OR REPLACE INTO settings(key, value) VALUES(?, ?)`, appPINHashKey, hashed)
	return err
}

func (s *Store) DisableAppPIN(currentPIN string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	var existingHash string
	err := s.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, appPINHashKey).Scan(&existingHash)
	if err == nil && strings.TrimSpace(existingHash) != "" {
		if !crypto.VerifyPIN(currentPIN, existingHash) {
			return errors.New("current PIN is incorrect")
		}
	}
	_, err = s.db.Exec(`DELETE FROM settings WHERE key = ?`, appPINHashKey)
	return err
}

func (s *Store) VerifyAppPIN(pin string) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	var existingHash string
	err := s.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, appPINHashKey).Scan(&existingHash)
	if err != nil || strings.TrimSpace(existingHash) == "" {
		return true
	}
	return crypto.VerifyPIN(pin, existingHash)
}
