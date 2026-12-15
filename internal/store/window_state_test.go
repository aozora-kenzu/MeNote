package store

import (
	"os"
	"path/filepath"
	"testing"
)

func TestResolveDataDirMigratesLegacyMeNoteData(t *testing.T) {
	base := t.TempDir()
	legacy := filepath.Join(base, "MeNoteData")
	if err := os.MkdirAll(legacy, 0o755); err != nil {
		t.Fatal(err)
	}
	marker := filepath.Join(legacy, "legacy-marker.txt")
	if err := os.WriteFile(marker, []byte("ok"), 0o644); err != nil {
		t.Fatal(err)
	}

	resolved, err := resolveDataDirInBase(base)
	if err != nil {
		t.Fatalf("resolveDataDirInBase failed: %v", err)
	}
	if filepath.Base(resolved) != "data" {
		t.Fatalf("expected folder named data, got %s", resolved)
	}
	if _, err := os.Stat(filepath.Join(resolved, "legacy-marker.txt")); err != nil {
		t.Fatalf("expected legacy marker to be migrated to data/: %v", err)
	}
}

func TestResolveDataDirFallbackCopyWhenRenameFails(t *testing.T) {
	base := t.TempDir()
	legacy := filepath.Join(base, "MeNoteData")

	// Seed a real SQLite vault in legacy MeNoteData/
	legacyStore, err := Open(legacy)
	if err != nil {
		t.Fatalf("failed to seed legacy store: %v", err)
	}
	created, err := legacyStore.CreateNote("", "Legacy Vault Note", "markdown", "Important note content")
	if err != nil {
		t.Fatalf("CreateNote failed: %v", err)
	}
	if err := legacyStore.Close(); err != nil {
		t.Fatalf("legacyStore.Close failed: %v", err)
	}

	origRename := renameDirFn
	renameDirFn = func(oldpath, newpath string) error {
		return os.ErrPermission
	}
	defer func() {
		renameDirFn = origRename
	}()

	resolved, err := resolveDataDirInBase(base)
	if err != nil {
		t.Fatalf("expected fallback copy migration to succeed, got error: %v", err)
	}
	if _, err := os.Stat(filepath.Join(base, "data.migrating")); !os.IsNotExist(err) {
		t.Fatalf("expected staging directory data.migrating to be cleaned up")
	}

	migratedStore, err := Open(resolved)
	if err != nil {
		t.Fatalf("Open(resolved) failed: %v", err)
	}
	defer migratedStore.Close()

	gotNote, err := migratedStore.GetNote(created.ID)
	if err != nil {
		t.Fatalf("expected migrated note to exist in data/menote.db: %v", err)
	}
	if gotNote.Title != "Legacy Vault Note" || gotNote.Content != "Important note content" {
		t.Fatalf("unexpected migrated note: %+v", gotNote)
	}
}

func TestResolveDataDirPropagatesErrorWhenMigrationFails(t *testing.T) {
	base := t.TempDir()
	legacy := filepath.Join(base, "MeNoteData")
	if err := os.MkdirAll(legacy, 0o755); err != nil {
		t.Fatal(err)
	}
	// Write a corrupt menote.db so verification fails after rename fails.
	if err := os.WriteFile(filepath.Join(legacy, "menote.db"), []byte("corrupt-sqlite-bytes"), 0o644); err != nil {
		t.Fatal(err)
	}

	origRename := renameDirFn
	renameDirFn = func(oldpath, newpath string) error {
		return os.ErrPermission
	}
	defer func() {
		renameDirFn = origRename
	}()

	if _, err := resolveDataDirInBase(base); err == nil {
		t.Fatal("expected resolveDataDirInBase to fail when both rename and DB verification fail")
	}
	if _, err := os.Stat(filepath.Join(base, "data")); !os.IsNotExist(err) {
		t.Fatal("expected data/ NOT to be created when migration fails")
	}
	if _, err := os.Stat(filepath.Join(base, "data.migrating")); !os.IsNotExist(err) {
		t.Fatal("expected data.migrating to be removed when migration fails")
	}
}

func TestWindowStatePersistence(t *testing.T) {
	dataDir := filepath.Join(t.TempDir(), "data")
	want := WindowState{
		X:           120,
		Y:           80,
		Width:       1440,
		Height:      900,
		Maximized:   true,
		HasPosition: true,
	}
	if err := SaveWindowState(dataDir, want); err != nil {
		t.Fatalf("SaveWindowState failed: %v", err)
	}
	got := LoadWindowState(dataDir)
	if got != want {
		t.Fatalf("LoadWindowState = %+v, want %+v", got, want)
	}
}
