package store

type Folder struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Color     string `json:"color"`
	Icon      string `json:"icon"`
	SortOrder int    `json:"sortOrder"`
	NoteCount int    `json:"noteCount"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
}

type NoteSummary struct {
	ID                string   `json:"id"`
	Title             string   `json:"title"`
	Snippet           string   `json:"snippet"`
	FolderID          string   `json:"folderId"`
	Tags              []string `json:"tags"`
	Format            string   `json:"format"`
	IsPinned          bool     `json:"isPinned"`
	IsReadOnly        bool     `json:"isReadOnly"`
	IsLocked          bool     `json:"isLocked"`
	IsSessionUnlocked bool     `json:"isSessionUnlocked"`
	IsTrashed         bool     `json:"isTrashed"`
	TrashedAt         string   `json:"trashedAt"`
	SourcePath        string   `json:"sourcePath"`
	LinkedFolderID    string   `json:"linkedFolderId"`
	WordCount         int      `json:"wordCount"`
	CharCount         int      `json:"charCount"`
	CreatedAt         string   `json:"createdAt"`
	UpdatedAt         string   `json:"updatedAt"`
}

type Note struct {
	NoteSummary
	Content string `json:"content"`
}

type NoteVersion struct {
	ID        string `json:"id"`
	NoteID    string `json:"noteId"`
	Title     string `json:"title"`
	Content   string `json:"content"`
	Format    string `json:"format"`
	CreatedAt string `json:"createdAt"`
}

type WatchedFolder struct {
	ID            string   `json:"id"`
	Path          string   `json:"path"`
	FolderID      string   `json:"folderId"`
	FolderName    string   `json:"folderName"`
	Recursive     bool     `json:"recursive"`
	Extensions    []string `json:"extensions"`
	AutoWriteBack bool     `json:"autoWriteBack"`
	LastSyncedAt  string   `json:"lastSyncedAt"`
	CreatedAt     string   `json:"createdAt"`
}

type AppSettings struct {
	Theme            string   `json:"theme"`
	Accent           string   `json:"accent"`
	Language         string   `json:"language"`
	SidebarCollapsed bool     `json:"sidebarCollapsed"`
	SidebarWidth     int      `json:"sidebarWidth"`
	DefaultFormat    string   `json:"defaultFormat"`
	EditorFontFamily string   `json:"editorFontFamily"`
	EditorFontSize   int      `json:"editorFontSize"`
	FontLigatures    bool     `json:"fontLigatures"`
	LineNumbers      bool     `json:"lineNumbers"`
	WordWrap         bool     `json:"wordWrap"`
	OpenTabIDs       []string `json:"openTabIds"`
	ActiveTabID      string   `json:"activeTabId"`
	AlwaysOnTop      bool     `json:"alwaysOnTop"`
	WindowMaximized  bool     `json:"windowMaximized"`
	LastBackupDir    string   `json:"lastBackupDir"`
	BackupDirs       []string `json:"backupDirs"`
	AppLockEnabled   bool     `json:"appLockEnabled"`
	AutoCheckUpdates bool     `json:"autoCheckUpdates"`
	SortBy           string   `json:"sortBy"`
}

type SearchMatch struct {
	NoteSummary
	MatchField   string `json:"matchField"`
	MatchExcerpt string `json:"matchExcerpt"`
}

type ImportResult struct {
	ImportedCount int      `json:"importedCount"`
	UpdatedCount  int      `json:"updatedCount"`
	SkippedCount  int      `json:"skippedCount"`
	FolderID      string   `json:"folderId"`
	ImportedIDs   []string `json:"importedIds"`
	Errors        []string `json:"errors"`
}

type BackupInfo struct {
	Name      string `json:"name"`
	Path      string `json:"path"`
	SizeBytes int64  `json:"sizeBytes"`
	CreatedAt string `json:"createdAt"`
}

type BackupResult struct {
	TargetDir string `json:"targetDir"`
	DbPath    string `json:"dbPath"`
	ZipPath   string `json:"zipPath"`
	DbBytes   int64  `json:"dbBytes"`
	ZipBytes  int64  `json:"zipBytes"`
	CreatedAt string `json:"createdAt"`
}

type RestoreResult struct {
	RestoredFrom     string `json:"restoredFrom"`
	SafetyBackupPath string `json:"safetyBackupPath"`
	TotalNotes       int    `json:"totalNotes"`
	TotalFolders     int    `json:"totalFolders"`
}

type StorageInfo struct {
	DataDir       string       `json:"dataDir"`
	DatabasePath  string       `json:"databasePath"`
	DatabaseBytes int64        `json:"databaseBytes"`
	BackupsDir    string       `json:"backupsDir"`
	Backups       []BackupInfo `json:"backups"`
	TotalNotes    int          `json:"totalNotes"`
	TrashedNotes  int          `json:"trashedNotes"`
	LockedNotes   int          `json:"lockedNotes"`
}
