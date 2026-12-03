package store

import (
	"archive/zip"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestStoreLifecycleEncryptionImportExport(t *testing.T) {
	tmp := t.TempDir()
	dataDir := filepath.Join(tmp, "MeNoteData")
	s, err := Open(dataDir)
	if err != nil {
		t.Fatalf("Open failed: %v", err)
	}
	defer s.Close()

	// Seeded notes check
	notes, err := s.ListNoteSummaries(false)
	if err != nil {
		t.Fatalf("ListNoteSummaries failed: %v", err)
	}
	if len(notes) < 2 {
		t.Fatalf("expected seeded notes >= 2, got %d", len(notes))
	}

	// Create folder & note
	folder, err := s.CreateFolder("Catatan Uji", "#ef4444", "folder")
	if err != nil {
		t.Fatalf("CreateFolder failed: %v", err)
	}
	note, err := s.CreateNote(folder.ID, "Rahasia Uji", "markdown", "Baris rahasia 123")
	if err != nil {
		t.Fatalf("CreateNote failed: %v", err)
	}

	// Snapshot + save
	if _, err := s.CreateSnapshot(note.ID); err != nil {
		t.Fatalf("CreateSnapshot failed: %v", err)
	}
	note, err = s.SaveNote(note.ID, "Rahasia Uji", "Isi RahasiaUnikXYZ789 ABC", "markdown", []string{"penting", "rahasia"}, folder.ID)
	if err != nil {
		t.Fatalf("SaveNote failed: %v", err)
	}
	if len(note.Tags) != 2 {
		t.Fatalf("expected 2 tags, got %v", note.Tags)
	}

	// Search finds unlocked note
	matches, err := s.SearchNotes("RahasiaUnikXYZ789")
	if err != nil || len(matches) != 1 {
		t.Fatalf("expected 1 search match, got %d (err=%v)", len(matches), err)
	}

	// Lock with password (AES-256-GCM)
	locked, err := s.LockNoteWithPassword(note.ID, "kunci123")
	if err != nil {
		t.Fatalf("LockNoteWithPassword failed: %v", err)
	}
	if !locked.IsLocked || locked.IsSessionUnlocked || locked.Content != "" {
		t.Fatalf("expected locked note with empty content, got %+v", locked)
	}

	// Search should NOT leak encrypted note content
	matchesAfterLock, err := s.SearchNotes("RahasiaUnikXYZ789")
	if err != nil {
		t.Fatalf("SearchNotes failed: %v", err)
	}
	if len(matchesAfterLock) != 0 {
		t.Fatalf("expected 0 search matches for locked note content, got %d", len(matchesAfterLock))
	}

	// Wrong password fails
	if _, err := s.UnlockNoteInSession(note.ID, "salah"); err == nil {
		t.Fatalf("expected wrong password to fail")
	}

	// Correct password unlocks in session
	unlocked, err := s.UnlockNoteInSession(note.ID, "kunci123")
	if err != nil {
		t.Fatalf("UnlockNoteInSession failed: %v", err)
	}
	if !unlocked.IsSessionUnlocked || unlocked.Content != "Isi RahasiaUnikXYZ789 ABC" {
		t.Fatalf("unexpected unlocked note: %+v", unlocked)
	}

	// Editing while unlocked in session re-encrypts transparently
	editedLocked, err := s.SaveNote(note.ID, "Rahasia Uji", "Isi rahasia baru XYZ", "markdown", []string{"penting"}, folder.ID)
	if err != nil {
		t.Fatalf("SaveNote while unlocked in session failed: %v", err)
	}
	if editedLocked.Content != "Isi rahasia baru XYZ" {
		t.Fatalf("expected updated content, got %q", editedLocked.Content)
	}
	s.LockAllNotesInSession()
	reUnlocked, err := s.UnlockNoteInSession(note.ID, "kunci123")
	if err != nil || reUnlocked.Content != "Isi rahasia baru XYZ" {
		t.Fatalf("re-unlock after session clear failed: %v, content=%q", err, reUnlocked.Content)
	}

	// Import folder + watched folder
	importSrc := filepath.Join(tmp, "drive_notes")
	if err := os.MkdirAll(filepath.Join(importSrc, "sub"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(importSrc, "daftar_server.txt"), []byte("\xef\xbb\xbfserver1=10.0.0.1\r\nserver2=10.0.0.2"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(importSrc, "sub", "readme.md"), []byte("# Sub Note\nHalo dunia"), 0o644); err != nil {
		t.Fatal(err)
	}

	wf, syncRes, err := s.AddWatchedFolder(importSrc, true, true, []string{".txt", ".md"})
	if err != nil {
		t.Fatalf("AddWatchedFolder failed: %v", err)
	}
	if syncRes.ImportedCount != 2 {
		t.Fatalf("expected 2 imported notes from watched folder, got %+v", syncRes)
	}

	// Verify BOM stripped & CRLF normalized + auto write-back works
	importedNote, err := s.GetNote(syncRes.ImportedIDs[0])
	if err != nil {
		t.Fatalf("GetNote imported failed: %v", err)
	}
	if strings.Contains(importedNote.Content, "\r") || strings.HasPrefix(importedNote.Content, "\ufeff") {
		t.Fatalf("expected normalized LF and no BOM, got %q", importedNote.Content)
	}
	if wf.AutoWriteBack {
		if _, err := s.SaveNote(importedNote.ID, importedNote.Title, "updated from menote", importedNote.Format, importedNote.Tags, importedNote.FolderID); err != nil {
			t.Fatalf("SaveNote write-back failed: %v", err)
		}
		diskRaw, _ := os.ReadFile(importedNote.SourcePath)
		if string(diskRaw) != "updated from menote" {
			t.Fatalf("expected write-back to disk, got %q", string(diskRaw))
		}
	}

	// Backup & ZIP export
	bk, err := s.BackupNow()
	if err != nil || bk.SizeBytes == 0 {
		t.Fatalf("BackupNow failed: %+v, err=%v", bk, err)
	}

	zipPath := filepath.Join(tmp, "export.zip")
	s.LockAllNotesInSession()
	count, err := s.ExportAllZip(zipPath)
	if err != nil || count < 4 {
		t.Fatalf("ExportAllZip failed: count=%d, err=%v", count, err)
	}
	zr, err := zip.OpenReader(zipPath)
	if err != nil {
		t.Fatalf("zip open failed: %v", err)
	}
	_ = zr.Close()

	// Format baru: json, html, code + export ZIP
	jsonNote, err := s.CreateNote(folder.ID, "Config Uji", "json", `{"app":"MeNote","ok":true}`)
	if err != nil || jsonNote.Format != "json" {
		t.Fatalf("CreateNote json failed: %+v, err=%v", jsonNote, err)
	}
	htmlNote, err := s.CreateNote(folder.ID, "Halaman Uji", "html", `<h1>Halo</h1>`)
	if err != nil || htmlNote.Format != "html" {
		t.Fatalf("CreateNote html failed: %+v, err=%v", htmlNote, err)
	}
	codeNote, err := s.CreateNote(folder.ID, "Script Uji", "code", `console.log("hi");`)
	if err != nil || codeNote.Format != "code" {
		t.Fatalf("CreateNote code failed: %+v, err=%v", codeNote, err)
	}
	// Ekspor HTML dari catatan berformat html harus menulis HTML langsung tanpa bungkus <pre>
	htmlExportPath := filepath.Join(tmp, "raw-export.html")
	if err := s.ExportNoteToFile(htmlNote.ID, htmlExportPath, "html"); err != nil {
		t.Fatalf("ExportNoteToFile html failed: %v", err)
	}
	htmlExported, _ := os.ReadFile(htmlExportPath)
	if string(htmlExported) != "<h1>Halo</h1>" {
		t.Fatalf("expected raw html export, got %q", string(htmlExported))
	}

	// Custom BackupToDir (DB + ZIP) & RestoreFromBackup
	customBackupDir := filepath.Join(tmp, "drive_backup")
	bkRes, err := s.BackupToDir(customBackupDir, true, true)
	if err != nil || bkRes.DbPath == "" || bkRes.ZipPath == "" {
		t.Fatalf("BackupToDir failed: %+v, err=%v", bkRes, err)
	}

	listed, err := s.ListBackupsInDir(customBackupDir)
	if err != nil || len(listed) != 1 {
		t.Fatalf("ListBackupsInDir failed: %+v, err=%v", listed, err)
	}

	// Delete a note permanently, then restore from backup and verify it returns
	if err := s.DeleteNotePermanently(importedNote.ID); err != nil {
		t.Fatalf("DeleteNotePermanently failed: %v", err)
	}
	if _, err := s.GetNote(importedNote.ID); err == nil {
		t.Fatalf("expected deleted note to be gone before restore")
	}

	// Reject corrupt/invalid backup file safely
	badBackup := filepath.Join(tmp, "not_a_db.db")
	_ = os.WriteFile(badBackup, []byte("invalid content"), 0o644)
	if _, err := s.RestoreFromBackup(badBackup); err == nil {
		t.Fatalf("expected invalid backup file to be rejected")
	}

	restoredRes, err := s.RestoreFromBackup(bkRes.DbPath)
	if err != nil {
		t.Fatalf("RestoreFromBackup failed: %v", err)
	}
	if restoredRes.SafetyBackupPath == "" || restoredRes.TotalNotes < 4 {
		t.Fatalf("unexpected RestoreResult: %+v", restoredRes)
	}
	restoredNote, err := s.GetNote(importedNote.ID)
	if err != nil || restoredNote.Title != importedNote.Title {
		t.Fatalf("expected restored note to exist again, err=%v", err)
	}

	// RenameNote & Extensionless plain-text import test
	renamed, err := s.RenameNote(restoredNote.ID, "Judul Baru Catatan")
	if err != nil || renamed.Title != "Judul Baru Catatan" {
		t.Fatalf("RenameNote failed: %+v, err=%v", renamed, err)
	}

	extlessDir := filepath.Join(tmp, "extless_import")
	_ = os.MkdirAll(extlessDir, 0o755)
	_ = os.WriteFile(filepath.Join(extlessDir, "catatan_tanpa_ext"), []byte("Isi teks biasa tanpa ekstensi"), 0o644)
	_ = os.WriteFile(filepath.Join(extlessDir, "binary_blob"), []byte{0x00, 0x01, 0x02, 0x03}, 0o644)
	extRes, err := s.ImportPaths([]string{extlessDir}, "", true)
	if err != nil || extRes.ImportedCount != 1 {
		t.Fatalf("expected 1 extensionless text import and 1 binary skip, got %+v (err=%v)", extRes, err)
	}
	rawNote, err := s.GetNote(extRes.ImportedIDs[0])
	if err != nil || rawNote.Format != "raw" {
		t.Fatalf("expected format 'raw' for extensionless file, got %+v (err=%v)", rawNote, err)
	}

	// DeleteFolder deletes notes inside that folder and returns deleted IDs
	delFolder, err := s.CreateFolder("Folder Hapus", "#dc2626", "folder")
	if err != nil {
		t.Fatalf("CreateFolder failed: %v", err)
	}
	insideNote, err := s.CreateNote(delFolder.ID, "Catatan Dalam Folder", "plain", "akan ikut terhapus")
	if err != nil {
		t.Fatalf("CreateNote inside folder failed: %v", err)
	}
	deletedIDs, err := s.DeleteFolder(delFolder.ID)
	if err != nil || len(deletedIDs) != 1 || deletedIDs[0] != insideNote.ID {
		t.Fatalf("expected DeleteFolder to delete note %s, got %+v (err=%v)", insideNote.ID, deletedIDs, err)
	}
	if _, err := s.GetNote(insideNote.ID); err == nil {
		t.Fatalf("expected note inside deleted folder to be gone")
	}

	fonts := ListSystemFonts()
	if len(fonts) == 0 {
		t.Fatalf("expected system fonts list to be non-empty on Windows")
	}
	hasMono := false
	for _, f := range fonts {
		if f.Monospace {
			hasMono = true
			break
		}
	}
	if !hasMono {
		t.Fatalf("expected at least one monospace font, got %+v", fonts[:min(10, len(fonts))])
	}

	// FontLigatures should default to true and persist false when disabled
	cfg, err := s.GetSettings()
	if err != nil || !cfg.FontLigatures {
		t.Fatalf("expected FontLigatures default true, got %+v (err=%v)", cfg, err)
	}
	cfg.EditorFontFamily = "Ioskeley Mono"
	cfg.FontLigatures = false
	savedCfg, err := s.SaveSettings(cfg)
	if err != nil || savedCfg.EditorFontFamily != "Ioskeley Mono" || savedCfg.FontLigatures {
		t.Fatalf("unexpected saved settings: %+v (err=%v)", savedCfg, err)
	}
}
