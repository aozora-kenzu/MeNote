package store

import (
	"strings"
	"unicode/utf8"
)

// --- Global Full-Text Search ---

func (s *Store) SearchNotes(query string) ([]SearchMatch, error) {
	q := strings.TrimSpace(query)
	if q == "" {
		return []SearchMatch{}, nil
	}
	lowerQ := strings.ToLower(q)
	likePat := "%" + lowerQ + "%"

	s.mu.RLock()
	defer s.mu.RUnlock()

	rows, err := s.db.Query(`
		SELECT id, title, content, snippet, folder_id, tags_json, format,
		       is_pinned, is_read_only, is_locked, is_trashed, trashed_at,
		       source_path, linked_folder_id, word_count, char_count,
		       created_at, updated_at
		FROM notes
		WHERE is_trashed = 0 AND (
			LOWER(title) LIKE ? OR
			LOWER(tags_json) LIKE ? OR
			(is_locked = 0 AND LOWER(content) LIKE ?)
		)
		ORDER BY is_pinned DESC, updated_at DESC
		LIMIT 60
	`, likePat, likePat, likePat)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	matches := []SearchMatch{}
	for rows.Next() {
		var n NoteSummary
		var content, tagsRaw string
		var pinned, readOnly, locked, trashed int
		if err := rows.Scan(
			&n.ID, &n.Title, &content, &n.Snippet, &n.FolderID, &tagsRaw, &n.Format,
			&pinned, &readOnly, &locked, &trashed, &n.TrashedAt,
			&n.SourcePath, &n.LinkedFolderID, &n.WordCount, &n.CharCount,
			&n.CreatedAt, &n.UpdatedAt,
		); err != nil {
			return nil, err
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

		field := "title"
		excerpt := n.Snippet
		if strings.Contains(strings.ToLower(n.Title), lowerQ) {
			field = "title"
			excerpt = n.Title
		} else if strings.Contains(strings.ToLower(tagsRaw), lowerQ) {
			field = "tags"
			excerpt = "#" + strings.Join(n.Tags, " #")
		} else if !n.IsLocked {
			field = "content"
			excerpt = buildMatchExcerpt(content, q)
		}

		matches = append(matches, SearchMatch{
			NoteSummary:  n,
			MatchField:   field,
			MatchExcerpt: excerpt,
		})
	}
	return matches, rows.Err()
}

func buildMatchExcerpt(content, query string) string {
	lowerContent := strings.ToLower(content)
	lowerQ := strings.ToLower(query)
	idx := strings.Index(lowerContent, lowerQ)
	if idx < 0 {
		return makeSnippet(content, false)
	}
	// Convert byte index to rune offset
	prefixRunes := []rune(content[:idx])
	allRunes := []rune(content)
	start := len(prefixRunes) - 45
	if start < 0 {
		start = 0
	}
	end := len(prefixRunes) + utf8.RuneCountInString(query) + 75
	if end > len(allRunes) {
		end = len(allRunes)
	}
	segment := strings.Join(strings.Fields(string(allRunes[start:end])), " ")
	if start > 0 {
		segment = "..." + segment
	}
	if end < len(allRunes) {
		segment = segment + "..."
	}
	return segment
}
