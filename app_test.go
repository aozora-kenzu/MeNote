package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"MeNote/internal/store"
)

func TestBackendAppPINEnforcement(t *testing.T) {
	dataDir := filepath.Join(t.TempDir(), "data")
	st, err := store.Open(dataDir)
	if err != nil {
		t.Fatalf("store.Open failed: %v", err)
	}
	defer st.Close()

	// Set PIN di database terlebih dahulu seperti saat aplikasi dibuka ulang
	if err := st.SetAppPIN("", "4321"); err != nil {
		t.Fatalf("SetAppPIN failed: %v", err)
	}

	app := NewApp(st, dataDir)
	if !app.IsAppLocked() {
		t.Fatalf("expected app to start locked when PIN is configured")
	}

	// Semua binding data sensitif wajib ditolak saat terkunci
	if _, err := app.ListNoteSummaries(true); err == nil {
		t.Fatal("expected ListNoteSummaries to fail while locked")
	}
	if _, err := app.ListFolders(); err == nil {
		t.Fatal("expected ListFolders to fail while locked")
	}
	if _, err := app.SearchNotes("Welcome"); err == nil {
		t.Fatal("expected SearchNotes to fail while locked")
	}
	if _, err := app.CreateNote("", "Blocked", "plain", "secret"); err == nil {
		t.Fatal("expected CreateNote to fail while locked")
	}
	if _, err := app.BackupNow(); err == nil {
		t.Fatal("expected BackupNow to fail while locked")
	}
	if _, err := app.GetStorageInfo(); err == nil {
		t.Fatal("expected GetStorageInfo to fail while locked")
	}

	// GetSettings tetap dapat dipanggil untuk tema/bahasa, tetapi tanpa path/tab sensitif
	lockedCfg, err := app.GetSettings()
	if err != nil {
		t.Fatalf("GetSettings while locked failed: %v", err)
	}
	if !lockedCfg.AppLockEnabled || lockedCfg.LastBackupDir != "" || len(lockedCfg.OpenTabIDs) != 0 {
		t.Fatalf("expected sanitized settings while locked, got %+v", lockedCfg)
	}

	// PIN salah tetap terkunci
	if app.VerifyAppPIN("0000") {
		t.Fatal("expected wrong PIN to fail verification")
	}
	if !app.IsAppLocked() {
		t.Fatal("expected app to remain locked after wrong PIN")
	}

	// PIN benar membuka akses backend
	if !app.VerifyAppPIN("4321") {
		t.Fatal("expected valid PIN to unlock app")
	}
	if app.IsAppLocked() {
		t.Fatal("expected app to be unlocked after VerifyAppPIN")
	}

	summaries, err := app.ListNoteSummaries(false)
	if err != nil || len(summaries) < 2 {
		t.Fatalf("expected ListNoteSummaries to succeed after unlock, got len=%d err=%v", len(summaries), err)
	}
	if _, err := app.GetNote(summaries[0].ID); err != nil {
		t.Fatalf("expected GetNote to succeed after unlock: %v", err)
	}

	// Kunci ulang via LockApp() harus langsung memblokir akses kembali
	if err := app.LockApp(); err != nil {
		t.Fatalf("LockApp failed: %v", err)
	}
	if !app.IsAppLocked() {
		t.Fatal("expected app to be locked after LockApp()")
	}
	if _, err := app.GetNote(summaries[0].ID); err == nil {
		t.Fatal("expected GetNote to fail after LockApp()")
	}
}

func TestRecursiveFolderWatcherDetectsSubfolderAndNewSubdir(t *testing.T) {
	tmp := t.TempDir()
	dataDir := filepath.Join(tmp, "data")
	st, err := store.Open(dataDir)
	if err != nil {
		t.Fatalf("store.Open failed: %v", err)
	}
	defer st.Close()

	watchRoot := filepath.Join(tmp, "watched")
	existingSub := filepath.Join(watchRoot, "subA")
	if err := os.MkdirAll(existingSub, 0o755); err != nil {
		t.Fatal(err)
	}
	existingFile := filepath.Join(existingSub, "alpha.txt")
	if err := os.WriteFile(existingFile, []byte("initial content"), 0o644); err != nil {
		t.Fatal(err)
	}

	if _, _, err := st.AddWatchedFolder(watchRoot, true, false, []string{".txt", ".md"}); err != nil {
		t.Fatalf("AddWatchedFolder failed: %v", err)
	}

	app := NewApp(st, dataDir)
	app.restartFolderWatcher()
	defer app.shutdown(nil)

	// 1) Ubah file di subfolder yang sudah ada
	time.Sleep(150 * time.Millisecond)
	if err := os.WriteFile(existingFile, []byte("updated in existing subfolder"), 0o644); err != nil {
		t.Fatal(err)
	}

	waitForContent := func(substr string) bool {
		deadline := time.Now().Add(4 * time.Second)
		for time.Now().Before(deadline) {
			matches, _ := st.SearchNotes(substr)
			if len(matches) > 0 {
				return true
			}
			time.Sleep(150 * time.Millisecond)
		}
		return false
	}

	if !waitForContent("updated in existing subfolder") {
		t.Fatal("watcher did not auto-sync edit inside existing subfolder")
	}

	// 2) Buat subfolder baru saat watcher berjalan, lalu tulis file di dalamnya
	newSub := filepath.Join(watchRoot, "subB")
	if err := os.MkdirAll(newSub, 0o755); err != nil {
		t.Fatal(err)
	}
	time.Sleep(200 * time.Millisecond)
	newFile := filepath.Join(newSub, "beta.md")
	if err := os.WriteFile(newFile, []byte("# Dynamic Subdir Sync Token9988"), 0o644); err != nil {
		t.Fatal(err)
	}

	if !waitForContent("Token9988") {
		t.Fatal("watcher did not auto-sync file inside newly created subfolder")
	}

	// Pastikan folder dot-prefix diabaikan
	if !store.ShouldSkipWatchDir(".git") || !store.ShouldSkipWatchDir("node_modules") || store.ShouldSkipWatchDir("subB") {
		t.Fatal("ShouldSkipWatchDir returned unexpected result")
	}
	if !strings.HasSuffix(dataDir, "data") {
		t.Fatal("unexpected dataDir")
	}
}
