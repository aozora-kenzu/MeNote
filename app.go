package main

import (
	"context"
	"errors"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"MeNote/internal/store"
	"MeNote/internal/updater"

	"github.com/fsnotify/fsnotify"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

var errAppLocked = errors.New("application is locked; enter PIN to unlock")

type App struct {
	ctx     context.Context
	store   *store.Store
	dataDir string

	authMu      sync.RWMutex
	appUnlocked bool

	watchMu        sync.Mutex
	watcher        *fsnotify.Watcher
	stopWatch      chan struct{}
	syncTimer      *time.Timer
	recursiveRoots []string
	isClosing      bool

	winMu       sync.Mutex
	windowState store.WindowState
}

func NewApp(st *store.Store, dataDir string) *App {
	unlocked := true
	if st != nil && st.HasAppPIN() {
		unlocked = false
	}
	return &App{
		store:       st,
		dataDir:     dataDir,
		appUnlocked: unlocked,
		windowState: store.LoadWindowState(dataDir),
	}
}

func (a *App) IsAppLocked() bool {
	if a.store == nil || !a.store.HasAppPIN() {
		return false
	}
	a.authMu.RLock()
	defer a.authMu.RUnlock()
	return !a.appUnlocked
}

func (a *App) requireUnlocked() error {
	if a.IsAppLocked() {
		return errAppLocked
	}
	return nil
}

func (a *App) LockApp() error {
	if a.store == nil || !a.store.HasAppPIN() {
		return nil
	}
	a.authMu.Lock()
	a.appUnlocked = false
	a.authMu.Unlock()
	a.store.LockAllNotesInSession()
	return nil
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx

	// Pulihkan posisi jendela dari data/window-state.json dengan validasi monitor aktif
	a.restoreWindowPosition(ctx)

	if cfg, err := a.store.GetSettings(); err == nil && cfg.AlwaysOnTop {
		runtime.WindowSetAlwaysOnTop(ctx, true)
	}

	// Native Drag & Drop files/folders from Windows Explorer
	runtime.OnFileDrop(ctx, func(x, y int, paths []string) {
		if len(paths) == 0 {
			return
		}
		if a.IsAppLocked() {
			runtime.EventsEmit(ctx, "app:toast", map[string]string{
				"type":    "error",
				"message": "Unlock MeNote with your PIN before importing files.",
			})
			return
		}
		res, err := a.store.ImportPaths(paths, "", true)
		if err != nil {
			runtime.EventsEmit(ctx, "app:toast", map[string]string{
				"type":    "error",
				"message": "Failed to import files: " + err.Error(),
			})
			return
		}
		runtime.EventsEmit(ctx, "notes:imported", res)
	})

	// Tugas latar belakang awal: CLI file args, sync folder pantauan, pembersihan update, cek update otomatis
	go func() {
		if len(os.Args) > 1 && !a.IsAppLocked() {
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
			if !a.IsAppLocked() {
				runtime.EventsEmit(ctx, "notes:synced", res)
			}
		}
		a.restartFolderWatcher()

		if exePath, exeErr := os.Executable(); exeErr == nil {
			updater.CleanupOldUpdateFiles(exePath)
		}

		// Cek pembaruan otomatis ke GitHub Releases sesuai konfigurasi di data/
		time.Sleep(3 * time.Second)
		if a.isClosing {
			return
		}
		if cfg, err := a.store.GetSettings(); err == nil && !cfg.AutoCheckUpdates {
			return
		}
		checkCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
		defer cancel()
		if res := updater.CheckLatestRelease(checkCtx, updater.AppVersion); res.HasUpdate && !a.isClosing {
			runtime.EventsEmit(ctx, "app:update-available", res)
		}
	}()
}

func (a *App) restoreWindowPosition(ctx context.Context) {
	if ctx == nil {
		return
	}
	a.winMu.Lock()
	ws := a.windowState
	a.winMu.Unlock()

	if ws.Maximized || !ws.HasPosition {
		return
	}

	screens, err := runtime.ScreenGetAll(ctx)
	if err != nil || len(screens) == 0 {
		return
	}

	// Pastikan jendela minimal terlihat pada salah satu monitor aktif
	visible := false
	for _, sc := range screens {
		if sc.Size.Width <= 0 || sc.Size.Height <= 0 {
			continue
		}
		// Wails Screen menyediakan ukuran monitor; validasi konservatif agar tidak terlempar ke koordinat ekstrem
		if ws.X >= -sc.Size.Width && ws.X < sc.Size.Width*4 &&
			ws.Y >= -sc.Size.Height && ws.Y < sc.Size.Height*4 {
			visible = true
			break
		}
	}
	if visible {
		runtime.WindowSetPosition(ctx, ws.X, ws.Y)
	}
}

func (a *App) onSecondInstanceLaunch(secondInstanceData options.SecondInstanceData) {
	if a.ctx == nil {
		return
	}
	runtime.WindowUnminimise(a.ctx)
	runtime.Show(a.ctx)
	if len(secondInstanceData.Args) > 0 {
		if a.IsAppLocked() {
			runtime.EventsEmit(a.ctx, "app:toast", map[string]string{
				"type":    "error",
				"message": "Unlock MeNote with your PIN before importing files.",
			})
			return
		}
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
	a.persistWindowState(ctx)
	return false
}

func (a *App) persistWindowState(ctx context.Context) {
	if ctx == nil || a.dataDir == "" {
		return
	}
	maximized := runtime.WindowIsMaximised(ctx)

	a.winMu.Lock()
	ws := a.windowState
	ws.Maximized = maximized
	if !maximized {
		w, h := runtime.WindowGetSize(ctx)
		x, y := runtime.WindowGetPosition(ctx)
		if w >= store.MinWindowWidth && h >= store.MinWindowHeight {
			ws.Width = w
			ws.Height = h
			ws.X = x
			ws.Y = y
			ws.HasPosition = true
		}
	}
	a.windowState = ws
	a.winMu.Unlock()

	_ = store.SaveWindowState(a.dataDir, ws)

	if a.store != nil {
		if cfg, err := a.store.GetSettings(); err == nil && cfg.WindowMaximized != maximized {
			cfg.WindowMaximized = maximized
			_, _ = a.store.SaveSettings(cfg)
		}
	}
}

func (a *App) shutdown(ctx context.Context) {
	a.watchMu.Lock()
	a.isClosing = true
	if a.syncTimer != nil {
		a.syncTimer.Stop()
		a.syncTimer = nil
	}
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

// addWatchDirectory mendaftarkan root folder dan seluruh subfolder bila recursive aktif.
func addWatchDirectory(w *fsnotify.Watcher, root string, recursive bool) {
	if w == nil || strings.TrimSpace(root) == "" {
		return
	}
	if !recursive {
		_ = w.Add(root)
		return
	}
	_ = filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if !d.IsDir() {
			return nil
		}
		if path != root && store.ShouldSkipWatchDir(d.Name()) {
			return filepath.SkipDir
		}
		_ = w.Add(path)
		return nil
	})
}

func (a *App) isUnderRecursiveRoot(dirPath string) bool {
	cleanTarget := strings.ToLower(filepath.Clean(dirPath))
	a.watchMu.Lock()
	roots := append([]string(nil), a.recursiveRoots...)
	a.watchMu.Unlock()

	sep := string(filepath.Separator)
	for _, root := range roots {
		if cleanTarget == root || strings.HasPrefix(cleanTarget, root+sep) {
			return true
		}
	}
	return false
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
	a.recursiveRoots = nil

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
		addWatchDirectory(w, wf.Path, wf.Recursive)
		if wf.Recursive {
			a.recursiveRoots = append(a.recursiveRoots, strings.ToLower(filepath.Clean(wf.Path)))
		}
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
				// Bila direktori baru dibuat di bawah folder recursive, langsung tambahkan watcher
				if ev.Has(fsnotify.Create) {
					if info, statErr := os.Stat(ev.Name); statErr == nil && info.IsDir() {
						if !store.ShouldSkipWatchDir(info.Name()) && a.isUnderRecursiveRoot(ev.Name) {
							addWatchDirectory(w, ev.Name, true)
						}
					}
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
		if err == nil && (res.ImportedCount > 0 || res.UpdatedCount > 0) && a.ctx != nil && !a.IsAppLocked() {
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
	a.persistWindowState(a.ctx)
}

func (a *App) WindowClose() {
	a.persistWindowState(a.ctx)
	runtime.Quit(a.ctx)
}

func (a *App) SetAlwaysOnTop(onTop bool) (store.AppSettings, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.AppSettings{}, err
	}
	if a.ctx != nil {
		runtime.WindowSetAlwaysOnTop(a.ctx, onTop)
	}
	cfg, err := a.store.GetSettings()
	if err != nil {
		return store.AppSettings{}, err
	}
	cfg.AlwaysOnTop = onTop
	return a.store.SaveSettings(cfg)
}

func (a *App) OpenDataFolder() error {
	if err := a.requireUnlocked(); err != nil {
		return err
	}
	cmd := exec.Command("explorer", a.dataDir)
	return cmd.Start()
}

func (a *App) OpenFolder(dirPath string) error {
	if err := a.requireUnlocked(); err != nil {
		return err
	}
	if dirPath == "" {
		dirPath = a.dataDir
	}
	cmd := exec.Command("explorer", dirPath)
	return cmd.Start()
}

// --- Settings, Storage, Backup & Restore ---

func (a *App) GetSettings() (store.AppSettings, error) {
	cfg, err := a.store.GetSettings()
	if err != nil {
		return store.AppSettings{}, err
	}
	// Saat terkunci PIN, kembalikan hanya preferensi tampilan yang aman tanpa path/tab sensitif
	if a.IsAppLocked() {
		return store.AppSettings{
			Theme:            cfg.Theme,
			Accent:           cfg.Accent,
			Language:         cfg.Language,
			AppLockEnabled:   true,
			AutoCheckUpdates: cfg.AutoCheckUpdates,
			OpenTabIDs:       []string{},
			BackupDirs:       []string{},
		}, nil
	}
	return cfg, nil
}

func (a *App) SaveSettings(cfg store.AppSettings) (store.AppSettings, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.AppSettings{}, err
	}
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

func (a *App) ApplyUpdateAndRestart(downloadURL, assetName, checksumURL string) error {
	if err := a.requireUnlocked(); err != nil {
		return err
	}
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

	stagedPath, err := updater.DownloadAndStageUpdateWithChecksum(
		ctx, downloadURL, assetName, checksumURL, exePath,
		func(p updater.UpdateProgress) {
			if a.ctx != nil && !a.isClosing {
				runtime.EventsEmit(a.ctx, "app:update-progress", p)
			}
		},
	)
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

	a.persistWindowState(a.ctx)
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
		return errors.New("invalid URL")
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
	if err := a.requireUnlocked(); err != nil {
		return store.StorageInfo{}, err
	}
	return a.store.GetStorageInfo()
}

func (a *App) BackupNow() (store.BackupInfo, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.BackupInfo{}, err
	}
	return a.store.BackupNow()
}

func (a *App) PickBackupFolderDialog() (string, error) {
	if err := a.requireUnlocked(); err != nil {
		return "", err
	}
	return runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Choose Backup Destination Folder (Local Drive or Cloud Folder)",
	})
}

func (a *App) BackupToDir(targetDir string, includeDB bool, includeZip bool) (store.BackupResult, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.BackupResult{}, err
	}
	return a.store.BackupToDir(targetDir, includeDB, includeZip)
}

func (a *App) ListBackupsInDir(dir string) ([]store.BackupInfo, error) {
	if err := a.requireUnlocked(); err != nil {
		return nil, err
	}
	return a.store.ListBackupsInDir(dir)
}

func (a *App) RemoveSavedBackupDir(dir string) (store.AppSettings, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.AppSettings{}, err
	}
	return a.store.RemoveSavedBackupDir(dir)
}

func (a *App) PickRestoreFileDialog() (string, error) {
	if err := a.requireUnlocked(); err != nil {
		return "", err
	}
	return runtime.OpenFileDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Select MeNote Backup Database (*.db) to Restore",
		Filters: []runtime.FileFilter{
			{DisplayName: "MeNote Backup Database (*.db)", Pattern: "*.db"},
		},
	})
}

func (a *App) RestoreFromBackup(backupPath string) (store.RestoreResult, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.RestoreResult{}, err
	}
	res, err := a.store.RestoreFromBackup(backupPath)
	if err == nil {
		a.restartFolderWatcher()
	}
	return res, err
}

// --- Folders ---

func (a *App) ListFolders() ([]store.Folder, error) {
	if err := a.requireUnlocked(); err != nil {
		return nil, err
	}
	return a.store.ListFolders()
}

func (a *App) CreateFolder(name, color, icon string) (store.Folder, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.Folder{}, err
	}
	return a.store.CreateFolder(name, color, icon)
}

func (a *App) UpdateFolder(id, name, color, icon string) (store.Folder, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.Folder{}, err
	}
	return a.store.UpdateFolder(id, name, color, icon)
}

func (a *App) DeleteFolder(id string) ([]string, error) {
	if err := a.requireUnlocked(); err != nil {
		return nil, err
	}
	return a.store.DeleteFolder(id)
}

// --- Notes ---

func (a *App) ListNoteSummaries(includeTrashed bool) ([]store.NoteSummary, error) {
	if err := a.requireUnlocked(); err != nil {
		return nil, err
	}
	return a.store.ListNoteSummaries(includeTrashed)
}

func (a *App) GetNote(id string) (store.Note, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.Note{}, err
	}
	return a.store.GetNote(id)
}

func (a *App) CreateNote(folderID, title, format, content string) (store.Note, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.Note{}, err
	}
	return a.store.CreateNote(folderID, title, format, content)
}

func (a *App) SaveNote(id, title, content, format string, tags []string, folderID string) (store.Note, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.Note{}, err
	}
	return a.store.SaveNote(id, title, content, format, tags, folderID)
}

func (a *App) RenameNote(id, newTitle string) (store.NoteSummary, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.NoteSummary{}, err
	}
	return a.store.RenameNote(id, newTitle)
}

func (a *App) TogglePin(id string) (store.NoteSummary, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.NoteSummary{}, err
	}
	return a.store.TogglePin(id)
}

func (a *App) ToggleReadOnly(id string) (store.NoteSummary, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.NoteSummary{}, err
	}
	return a.store.ToggleReadOnly(id)
}

func (a *App) MoveNoteToFolder(id, folderID string) (store.NoteSummary, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.NoteSummary{}, err
	}
	return a.store.MoveNoteToFolder(id, folderID)
}

func (a *App) DuplicateNote(id string) (store.Note, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.Note{}, err
	}
	return a.store.DuplicateNote(id)
}

func (a *App) TrashNote(id string) error {
	if err := a.requireUnlocked(); err != nil {
		return err
	}
	return a.store.TrashNote(id)
}

func (a *App) RestoreNote(id string) error {
	if err := a.requireUnlocked(); err != nil {
		return err
	}
	return a.store.RestoreNote(id)
}

func (a *App) DeleteNotePermanently(id string) error {
	if err := a.requireUnlocked(); err != nil {
		return err
	}
	return a.store.DeleteNotePermanently(id)
}

func (a *App) EmptyTrash() error {
	if err := a.requireUnlocked(); err != nil {
		return err
	}
	return a.store.EmptyTrash()
}

func (a *App) SearchNotes(query string) ([]store.SearchMatch, error) {
	if err := a.requireUnlocked(); err != nil {
		return nil, err
	}
	return a.store.SearchNotes(query)
}

// --- Versions ---

func (a *App) ListVersions(noteID string) ([]store.NoteVersion, error) {
	if err := a.requireUnlocked(); err != nil {
		return nil, err
	}
	return a.store.ListVersions(noteID)
}

func (a *App) CreateSnapshot(noteID string) (store.NoteVersion, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.NoteVersion{}, err
	}
	return a.store.CreateSnapshot(noteID)
}

func (a *App) RestoreVersion(noteID, versionID string) (store.Note, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.Note{}, err
	}
	return a.store.RestoreVersion(noteID, versionID)
}

// --- Security / Encryption ---

func (a *App) LockNoteWithPassword(id, password string) (store.Note, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.Note{}, err
	}
	return a.store.LockNoteWithPassword(id, password)
}

func (a *App) UnlockNoteInSession(id, password string) (store.Note, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.Note{}, err
	}
	return a.store.UnlockNoteInSession(id, password)
}

func (a *App) LockNoteSession(id string) (store.Note, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.Note{}, err
	}
	return a.store.LockNoteSession(id)
}

func (a *App) LockAllNotesInSession() {
	a.store.LockAllNotesInSession()
}

func (a *App) RemoveNoteLock(id, password string) (store.Note, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.Note{}, err
	}
	return a.store.RemoveNoteLock(id, password)
}

func (a *App) SetAppPIN(currentPIN, newPIN string) error {
	if err := a.requireUnlocked(); err != nil {
		return err
	}
	if err := a.store.SetAppPIN(currentPIN, newPIN); err != nil {
		return err
	}
	a.authMu.Lock()
	a.appUnlocked = true
	a.authMu.Unlock()
	return nil
}

func (a *App) DisableAppPIN(currentPIN string) error {
	if err := a.requireUnlocked(); err != nil {
		return err
	}
	if err := a.store.DisableAppPIN(currentPIN); err != nil {
		return err
	}
	a.authMu.Lock()
	a.appUnlocked = true
	a.authMu.Unlock()
	return nil
}

func (a *App) VerifyAppPIN(pin string) bool {
	if !a.store.VerifyAppPIN(pin) {
		return false
	}
	a.authMu.Lock()
	a.appUnlocked = true
	a.authMu.Unlock()
	return true
}

// --- Import, Watched Folders & Export ---

func (a *App) ImportFilesDialog(targetFolderID string) (store.ImportResult, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.ImportResult{}, err
	}
	paths, err := runtime.OpenMultipleFilesDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Select Text Files to Import into MeNote",
		Filters: []runtime.FileFilter{
			{DisplayName: "Text, Code & Web Files (*.txt, *.md, *.json, *.html, *.sql, ...)", Pattern: "*.txt;*.md;*.markdown;*.log;*.json;*.html;*.htm;*.css;*.csv;*.ini;*.cfg;*.conf;*.yaml;*.yml;*.xml;*.sql;*.ps1;*.bat;*.sh;*.py;*.js;*.ts;*.jsx;*.tsx;*.go"},
			{DisplayName: "All Files (*.*)", Pattern: "*.*"},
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
	if err := a.requireUnlocked(); err != nil {
		return store.ImportResult{}, err
	}
	dir, err := runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Select Folder to Import Text Files",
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
	if err := a.requireUnlocked(); err != nil {
		return nil, err
	}
	return a.store.ListWatchedFolders()
}

func (a *App) AddWatchedFolderDialog(recursive bool, autoWriteBack bool) (store.ImportResult, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.ImportResult{}, err
	}
	dir, err := runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Select Local Folder to Auto-Watch in MeNote",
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
	if err := a.requireUnlocked(); err != nil {
		return err
	}
	err := a.store.RemoveWatchedFolder(id)
	a.restartFolderWatcher()
	return err
}

func (a *App) ToggleWatchedWriteBack(id string) error {
	if err := a.requireUnlocked(); err != nil {
		return err
	}
	return a.store.ToggleWatchedWriteBack(id)
}

func (a *App) SyncWatchedFolder(id string) (store.ImportResult, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.ImportResult{}, err
	}
	return a.store.SyncWatchedFolder(id)
}

func (a *App) SyncAllWatchedFolders() (store.ImportResult, error) {
	if err := a.requireUnlocked(); err != nil {
		return store.ImportResult{}, err
	}
	return a.store.SyncAllWatchedFolders()
}

func (a *App) ExportNoteDialog(noteID, mode string) (string, error) {
	if err := a.requireUnlocked(); err != nil {
		return "", err
	}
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
		Title:           "Export Note",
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
	if err := a.requireUnlocked(); err != nil {
		return "", err
	}
	stamp := time.Now().Format("20060102-1504")
	target, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:           "Export All Notes to ZIP",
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
