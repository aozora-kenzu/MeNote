package main

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"strings"
	"sync"
	"time"

	"MeNote/internal/store"
	"MeNote/internal/updater"

	"github.com/fsnotify/fsnotify"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

type App struct {
	ctx     context.Context
	store   *store.Store
	dataDir string

	watchMu   sync.Mutex
	watcher   *fsnotify.Watcher
	stopWatch chan struct{}
	syncTimer *time.Timer
	isClosing bool
}

func NewApp(st *store.Store, dataDir string) *App {
	return &App{
		store:   st,
		dataDir: dataDir,
	}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx

	if cfg, err := a.store.GetSettings(); err == nil && cfg.AlwaysOnTop {
		runtime.WindowSetAlwaysOnTop(ctx, true)
	}

	// Native Drag & Drop files/folders from Windows Explorer
	runtime.OnFileDrop(ctx, func(x, y int, paths []string) {
		if len(paths) == 0 {
			return
		}
		res, err := a.store.ImportPaths(paths, "", true)
		if err != nil {
			runtime.EventsEmit(ctx, "app:toast", map[string]string{
				"type":    "error",
				"message": "Gagal mengimpor file: " + err.Error(),
			})
			return
		}
		runtime.EventsEmit(ctx, "notes:imported", res)
	})

	// Background initial tasks: CLI file args, auto-backup, watched folder sync
	go func() {
		if len(os.Args) > 1 {
			var validPaths []string
			for _, arg := range os.Args[1:] {
				if _, err := os.Stat(arg); err == nil {
					validPaths = append(validPaths, arg)
				}
			}
			if len(validPaths) > 0 {
				if res, err := a.store.ImportPaths(validPaths, "", true); err == nil {
					time.Sleep(450 * time.Millisecond)
					runtime.EventsEmit(ctx, "notes:imported", res)
				}
			}
		}

		if res, err := a.store.SyncAllWatchedFolders(); err == nil && (res.ImportedCount > 0 || res.UpdatedCount > 0) {
			runtime.EventsEmit(ctx, "notes:synced", res)
		}
		a.restartFolderWatcher()

		// Remove leftover .old / .new files from any previous portable self-update
		if exePath, exeErr := os.Executable(); exeErr == nil {
			updater.CleanupOldUpdateFiles(exePath)
		}

		// Silent automatic update check against GitHub Releases
		time.Sleep(3 * time.Second)
		if a.isClosing {
			return
		}
		checkCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
		defer cancel()
		if res := updater.CheckLatestRelease(checkCtx, updater.AppVersion); res.HasUpdate && !a.isClosing {
			runtime.EventsEmit(ctx, "app:update-available", res)
		}
	}()
}

func (a *App) onSecondInstanceLaunch(secondInstanceData options.SecondInstanceData) {
	if a.ctx == nil {
		return
	}
	runtime.WindowUnminimise(a.ctx)
	runtime.Show(a.ctx)
	if len(secondInstanceData.Args) > 0 {
		var validPaths []string
		for _, arg := range secondInstanceData.Args {
			if _, err := os.Stat(arg); err == nil {
				validPaths = append(validPaths, arg)
			}
		}
		if len(validPaths) > 0 {
			if res, err := a.store.ImportPaths(validPaths, "", true); err == nil {
				runtime.EventsEmit(a.ctx, "notes:imported", res)
			}
		}
	}
}

func (a *App) beforeClose(ctx context.Context) bool {
	a.persistWindowMaximized(ctx)
	return false
}

func (a *App) persistWindowMaximized(ctx context.Context) {
	if ctx == nil || a.store == nil {
		return
	}
	maximized := runtime.WindowIsMaximised(ctx)
	if cfg, err := a.store.GetSettings(); err == nil && cfg.WindowMaximized != maximized {
		cfg.WindowMaximized = maximized
		_, _ = a.store.SaveSettings(cfg)
	}
}

func (a *App) shutdown(ctx context.Context) {
	a.watchMu.Lock()
	a.isClosing = true
	if a.stopWatch != nil {
		close(a.stopWatch)
		a.stopWatch = nil
	}
	if a.watcher != nil {
		_ = a.watcher.Close()
		a.watcher = nil
	}
	a.watchMu.Unlock()

	if a.store != nil {
		_ = a.store.Close()
	}
}

func (a *App) restartFolderWatcher() {
	a.watchMu.Lock()
	if a.isClosing {
		a.watchMu.Unlock()
		return
	}
	if a.stopWatch != nil {
		close(a.stopWatch)
		a.stopWatch = nil
	}
	if a.watcher != nil {
		_ = a.watcher.Close()
		a.watcher = nil
	}

	folders, err := a.store.ListWatchedFolders()
	if err != nil || len(folders) == 0 {
		a.watchMu.Unlock()
		return
	}

	w, err := fsnotify.NewWatcher()
	if err != nil {
		a.watchMu.Unlock()
		return
	}
	for _, wf := range folders {
		_ = w.Add(wf.Path)
	}

	stopCh := make(chan struct{})
	a.watcher = w
	a.stopWatch = stopCh
	a.watchMu.Unlock()

	go func() {
		for {
			select {
			case <-stopCh:
				return
			case ev, ok := <-w.Events:
				if !ok {
					return
				}
				if ev.Has(fsnotify.Write) || ev.Has(fsnotify.Create) || ev.Has(fsnotify.Rename) {
					a.scheduleWatchedSync()
				}
			case _, ok := <-w.Errors:
				if !ok {
					return
				}
			}
		}
	}()
}

func (a *App) scheduleWatchedSync() {
	a.watchMu.Lock()
	defer a.watchMu.Unlock()
	if a.isClosing {
		return
	}
	if a.syncTimer != nil {
		a.syncTimer.Stop()
	}
	a.syncTimer = time.AfterFunc(800*time.Millisecond, func() {
		res, err := a.store.SyncAllWatchedFolders()
		if err == nil && (res.ImportedCount > 0 || res.UpdatedCount > 0) && a.ctx != nil {
			runtime.EventsEmit(a.ctx, "notes:synced", res)
		}
	})
}

// --- Window Controls ---

func (a *App) WindowMinimize() {
	runtime.WindowMinimise(a.ctx)
}

func (a *App) WindowToggleMaximize() {
	runtime.WindowToggleMaximise(a.ctx)
	a.persistWindowMaximized(a.ctx)
}

func (a *App) WindowClose() {
	a.persistWindowMaximized(a.ctx)
	runtime.Quit(a.ctx)
}

func (a *App) SetAlwaysOnTop(onTop bool) (store.AppSettings, error) {
	runtime.WindowSetAlwaysOnTop(a.ctx, onTop)
	cfg, err := a.store.GetSettings()
	if err != nil {
		return store.AppSettings{}, err
	}
	cfg.AlwaysOnTop = onTop
	return a.store.SaveSettings(cfg)
}

func (a *App) OpenDataFolder() error {
	cmd := exec.Command("explorer", a.dataDir)
	return cmd.Start()
}

func (a *App) OpenFolder(dirPath string) error {
	if dirPath == "" {
		dirPath = a.dataDir
	}
	cmd := exec.Command("explorer", dirPath)
	return cmd.Start()
}

// --- Settings, Storage, Backup & Restore ---

func (a *App) GetSettings() (store.AppSettings, error) {
	return a.store.GetSettings()
}

func (a *App) SaveSettings(cfg store.AppSettings) (store.AppSettings, error) {
	if a.ctx != nil {
		runtime.WindowSetAlwaysOnTop(a.ctx, cfg.AlwaysOnTop)
		cfg.WindowMaximized = runtime.WindowIsMaximised(a.ctx)
	}
	return a.store.SaveSettings(cfg)
}

// --- App Info, External Links & Updates ---

func (a *App) GetAppInfo() updater.AppInfo {
	return updater.BuildAppInfo(a.dataDir)
}

func (a *App) CheckForUpdates() updater.UpdateCheckResult {
	baseCtx := a.ctx
	if baseCtx == nil {
		baseCtx = context.Background()
	}
	ctx, cancel := context.WithTimeout(baseCtx, 12*time.Second)
	defer cancel()
	return updater.CheckLatestRelease(ctx, updater.AppVersion)
}

func (a *App) ApplyUpdateAndRestart(downloadURL, assetName string) error {
	exePath, err := os.Executable()
	if err != nil {
		return err
	}
	baseCtx := a.ctx
	if baseCtx == nil {
		baseCtx = context.Background()
	}
	ctx, cancel := context.WithTimeout(baseCtx, 5*time.Minute)
	defer cancel()

	stagedPath, err := updater.DownloadAndStageUpdate(ctx, downloadURL, assetName, exePath, func(p updater.UpdateProgress) {
		if a.ctx != nil && !a.isClosing {
			runtime.EventsEmit(a.ctx, "app:update-progress", p)
		}
	})
	if err != nil {
		return err
	}

	if a.ctx != nil && !a.isClosing {
		runtime.EventsEmit(a.ctx, "app:update-progress", updater.UpdateProgress{
			Phase:   "restarting",
			Percent: 100,
		})
	}

	if err := updater.LaunchSelfReplaceScript(exePath, stagedPath, os.Getpid()); err != nil {
		_ = os.Remove(stagedPath)
		return err
	}

	a.persistWindowMaximized(a.ctx)
	go func() {
		time.Sleep(250 * time.Millisecond)
		if a.ctx != nil {
			runtime.Quit(a.ctx)
		}
	}()
	return nil
}

func (a *App) OpenExternalURL(targetURL string) error {
	cleaned := strings.TrimSpace(targetURL)
	if !strings.HasPrefix(cleaned, "https://") &&
		!strings.HasPrefix(cleaned, "http://") &&
		!strings.HasPrefix(cleaned, "mailto:") {
		return errors.New("URL tidak valid")
	}
	if a.ctx != nil {
		runtime.BrowserOpenURL(a.ctx, cleaned)
	}
	return nil
}

func (a *App) ListSystemFonts() []store.SystemFont {
	return store.ListSystemFonts()
}

func (a *App) GetStorageInfo() (store.StorageInfo, error) {
	return a.store.GetStorageInfo()
}

func (a *App) BackupNow() (store.BackupInfo, error) {
	return a.store.BackupNow()
}

func (a *App) PickBackupFolderDialog() (string, error) {
	return runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Pilih Folder Tujuan Backup (Drive Lokal atau Google Drive)",
	})
}

func (a *App) BackupToDir(targetDir string, includeDB bool, includeZip bool) (store.BackupResult, error) {
	return a.store.BackupToDir(targetDir, includeDB, includeZip)
}

func (a *App) ListBackupsInDir(dir string) ([]store.BackupInfo, error) {
	return a.store.ListBackupsInDir(dir)
}

func (a *App) RemoveSavedBackupDir(dir string) (store.AppSettings, error) {
	return a.store.RemoveSavedBackupDir(dir)
}

func (a *App) PickRestoreFileDialog() (string, error) {
	return runtime.OpenFileDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Pilih File Backup Database MeNote (*.db) untuk Restore",
		Filters: []runtime.FileFilter{
			{DisplayName: "MeNote Backup Database (*.db)", Pattern: "*.db"},
		},
	})
}

func (a *App) RestoreFromBackup(backupPath string) (store.RestoreResult, error) {
	return a.store.RestoreFromBackup(backupPath)
}

// --- Folders ---

func (a *App) ListFolders() ([]store.Folder, error) {
	return a.store.ListFolders()
}

func (a *App) CreateFolder(name, color, icon string) (store.Folder, error) {
	return a.store.CreateFolder(name, color, icon)
}

func (a *App) UpdateFolder(id, name, color, icon string) (store.Folder, error) {
	return a.store.UpdateFolder(id, name, color, icon)
}

func (a *App) DeleteFolder(id string) ([]string, error) {
	return a.store.DeleteFolder(id)
}

// --- Notes ---

func (a *App) ListNoteSummaries(includeTrashed bool) ([]store.NoteSummary, error) {
	return a.store.ListNoteSummaries(includeTrashed)
}

func (a *App) GetNote(id string) (store.Note, error) {
	return a.store.GetNote(id)
}

func (a *App) CreateNote(folderID, title, format, content string) (store.Note, error) {
	return a.store.CreateNote(folderID, title, format, content)
}

func (a *App) SaveNote(id, title, content, format string, tags []string, folderID string) (store.Note, error) {
	return a.store.SaveNote(id, title, content, format, tags, folderID)
}

func (a *App) RenameNote(id, newTitle string) (store.NoteSummary, error) {
	return a.store.RenameNote(id, newTitle)
}

func (a *App) TogglePin(id string) (store.NoteSummary, error) {
	return a.store.TogglePin(id)
}

func (a *App) ToggleReadOnly(id string) (store.NoteSummary, error) {
	return a.store.ToggleReadOnly(id)
}

func (a *App) MoveNoteToFolder(id, folderID string) (store.NoteSummary, error) {
	return a.store.MoveNoteToFolder(id, folderID)
}

func (a *App) DuplicateNote(id string) (store.Note, error) {
	return a.store.DuplicateNote(id)
}

func (a *App) TrashNote(id string) error {
	return a.store.TrashNote(id)
}

func (a *App) RestoreNote(id string) error {
	return a.store.RestoreNote(id)
}

func (a *App) DeleteNotePermanently(id string) error {
	return a.store.DeleteNotePermanently(id)
}

func (a *App) EmptyTrash() error {
	return a.store.EmptyTrash()
}

func (a *App) SearchNotes(query string) ([]store.SearchMatch, error) {
	return a.store.SearchNotes(query)
}

// --- Versions ---

func (a *App) ListVersions(noteID string) ([]store.NoteVersion, error) {
	return a.store.ListVersions(noteID)
}

func (a *App) CreateSnapshot(noteID string) (store.NoteVersion, error) {
	return a.store.CreateSnapshot(noteID)
}

func (a *App) RestoreVersion(noteID, versionID string) (store.Note, error) {
	return a.store.RestoreVersion(noteID, versionID)
}

// --- Security / Encryption ---

func (a *App) LockNoteWithPassword(id, password string) (store.Note, error) {
	return a.store.LockNoteWithPassword(id, password)
}

func (a *App) UnlockNoteInSession(id, password string) (store.Note, error) {
	return a.store.UnlockNoteInSession(id, password)
}

func (a *App) LockNoteSession(id string) (store.Note, error) {
	return a.store.LockNoteSession(id)
}

func (a *App) LockAllNotesInSession() {
	a.store.LockAllNotesInSession()
}

func (a *App) RemoveNoteLock(id, password string) (store.Note, error) {
	return a.store.RemoveNoteLock(id, password)
}

func (a *App) SetAppPIN(currentPIN, newPIN string) error {
	return a.store.SetAppPIN(currentPIN, newPIN)
}

func (a *App) DisableAppPIN(currentPIN string) error {
	return a.store.DisableAppPIN(currentPIN)
}

func (a *App) VerifyAppPIN(pin string) bool {
	return a.store.VerifyAppPIN(pin)
}

// --- Import, Watched Folders & Export ---

func (a *App) ImportFilesDialog(targetFolderID string) (store.ImportResult, error) {
	paths, err := runtime.OpenMultipleFilesDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Pilih File Notepad untuk Diimpor ke MeNote",
		Filters: []runtime.FileFilter{
			{DisplayName: "File Teks, Kode & Web (*.txt, *.md, *.json, *.html, *.sql, ...)", Pattern: "*.txt;*.md;*.markdown;*.log;*.json;*.html;*.htm;*.css;*.csv;*.ini;*.cfg;*.conf;*.yaml;*.yml;*.xml;*.sql;*.ps1;*.bat;*.sh;*.py;*.js;*.ts;*.jsx;*.tsx;*.go"},
			{DisplayName: "Semua File (*.*)", Pattern: "*.*"},
		},
	})
	if err != nil {
		return store.ImportResult{}, err
	}
	if len(paths) == 0 {
		return store.ImportResult{}, nil
	}
	return a.store.ImportPaths(paths, targetFolderID, false)
}

func (a *App) ImportFolderDialog(targetFolderID string, recursive bool) (store.ImportResult, error) {
	dir, err := runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Pilih Folder untuk Mengimpor Semua File Notepad",
	})
	if err != nil {
		return store.ImportResult{}, err
	}
	if dir == "" {
		return store.ImportResult{}, nil
	}
	return a.store.ImportPaths([]string{dir}, targetFolderID, recursive)
}

func (a *App) ListWatchedFolders() ([]store.WatchedFolder, error) {
	return a.store.ListWatchedFolders()
}

func (a *App) AddWatchedFolderDialog(recursive bool, autoWriteBack bool) (store.ImportResult, error) {
	dir, err := runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Pilih Folder di Drive untuk Dipantau Otomatis oleh MeNote",
	})
	if err != nil {
		return store.ImportResult{}, err
	}
	if dir == "" {
		return store.ImportResult{}, nil
	}
	_, res, err := a.store.AddWatchedFolder(dir, recursive, autoWriteBack, []string{".txt", ".md", ".log"})
	if err != nil {
		return store.ImportResult{}, err
	}
	a.restartFolderWatcher()
	return res, nil
}

func (a *App) RemoveWatchedFolder(id string) error {
	err := a.store.RemoveWatchedFolder(id)
	a.restartFolderWatcher()
	return err
}

func (a *App) ToggleWatchedWriteBack(id string) error {
	return a.store.ToggleWatchedWriteBack(id)
}

func (a *App) SyncWatchedFolder(id string) (store.ImportResult, error) {
	return a.store.SyncWatchedFolder(id)
}

func (a *App) SyncAllWatchedFolders() (store.ImportResult, error) {
	return a.store.SyncAllWatchedFolders()
}

func (a *App) ExportNoteDialog(noteID, mode string) (string, error) {
	note, err := a.store.GetNote(noteID)
	if err != nil {
		return "", err
	}
	ext := ".txt"
	filterLabel := "Text File (*.txt)"
	filterPattern := "*.txt"
	if mode == "md" {
		ext = ".md"
		filterLabel = "Markdown (*.md)"
		filterPattern = "*.md"
	} else if mode == "raw" {
		ext = ""
		filterLabel = "Plain Text (No Extension) (*.*)"
		filterPattern = "*.*"
	} else if mode == "html" {
		ext = ".html"
		filterLabel = "HTML Document (*.html)"
		filterPattern = "*.html"
	} else if mode == "json" {
		ext = ".json"
		filterLabel = "JSON (*.json)"
		filterPattern = "*.json"
	} else if mode == "code" {
		ext = ".txt"
		filterLabel = "Code / Script (*.*)"
		filterPattern = "*.*"
	}

	target, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:           "Ekspor Catatan",
		DefaultFilename: store.SanitizeFileName(note.Title) + ext,
		Filters: []runtime.FileFilter{
			{DisplayName: filterLabel, Pattern: filterPattern},
		},
	})
	if err != nil || target == "" {
		return "", err
	}
	if err := a.store.ExportNoteToFile(noteID, target, mode); err != nil {
		return "", err
	}
	return target, nil
}

func (a *App) ExportAllZipDialog() (string, error) {
	stamp := time.Now().Format("20060102-1504")
	target, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:           "Ekspor Semua Catatan ke ZIP",
		DefaultFilename: "MeNote-Export-" + stamp + ".zip",
		Filters: []runtime.FileFilter{
			{DisplayName: "ZIP Archive (*.zip)", Pattern: "*.zip"},
		},
	})
	if err != nil || target == "" {
		return "", err
	}
	if _, err := a.store.ExportAllZip(target); err != nil {
		return "", err
	}
	return target, nil
}
