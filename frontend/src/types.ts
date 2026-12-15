export type NoteFormat =
  "plain" | "markdown" | "raw" | "json" | "html" | "code";

export interface Folder {
  id: string;
  name: string;
  color: string;
  icon: string;
  sortOrder: number;
  noteCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface NoteSummary {
  id: string;
  title: string;
  snippet: string;
  folderId: string;
  tags: string[];
  format: NoteFormat | string;
  isPinned: boolean;
  isReadOnly: boolean;
  isLocked: boolean;
  isSessionUnlocked: boolean;
  isTrashed: boolean;
  trashedAt: string;
  sourcePath: string;
  linkedFolderId: string;
  wordCount: number;
  charCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Note extends NoteSummary {
  content: string;
}

export interface NoteVersion {
  id: string;
  noteId: string;
  title: string;
  content: string;
  format: string;
  createdAt: string;
}

export interface WatchedFolder {
  id: string;
  path: string;
  folderId: string;
  folderName: string;
  recursive: boolean;
  extensions: string[];
  autoWriteBack: boolean;
  lastSyncedAt: string;
  createdAt: string;
}

export interface AppSettings {
  theme: "dark" | "light" | "system" | string;
  accent:
    | "blue"
    | "green"
    | "red"
    | "orange"
    | "purple"
    | "yellow"
    | "crimson"
    | "emerald"
    | "violet"
    | "amber"
    | string;
  language: "en" | "id" | string;
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  defaultFormat: NoteFormat | string;
  editorFontFamily: "IoskeleyMono" | "mono" | "sans" | "serif" | string;
  editorFontSize: number;
  fontLigatures: boolean;
  lineNumbers: boolean;
  wordWrap: boolean;
  openTabIds: string[];
  activeTabId: string;
  alwaysOnTop: boolean;
  windowMaximized?: boolean;
  lastBackupDir: string;
  backupDirs: string[];
  appLockEnabled: boolean;
  autoCheckUpdates: boolean;
  sortBy:
    "updated_desc" | "updated_asc" | "title_asc" | "created_desc" | string;
}

export interface SearchMatch extends NoteSummary {
  matchField: string;
  matchExcerpt: string;
}

export interface ImportResult {
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  folderId: string;
  importedIds: string[];
  errors: string[];
}

export interface BackupInfo {
  name: string;
  path: string;
  sizeBytes: number;
  createdAt: string;
}

export interface BackupResult {
  targetDir: string;
  dbPath: string;
  zipPath: string;
  dbBytes: number;
  zipBytes: number;
  createdAt: string;
}

export interface RestoreResult {
  restoredFrom: string;
  safetyBackupPath: string;
  totalNotes: number;
  totalFolders: number;
}

export interface StorageInfo {
  dataDir: string;
  databasePath: string;
  databaseBytes: number;
  backupsDir: string;
  backups: BackupInfo[];
  totalNotes: number;
  trashedNotes: number;
  lockedNotes: number;
}

export type ActivityView =
  "explorer" | "search" | "pinned" | "tags" | "locked" | "drive" | "trash";

export type EditorPaneMode = "edit" | "split" | "preview";

export interface ToastItem {
  id: string;
  type: "info" | "success" | "error";
  message: string;
}

export interface SystemFont {
  name: string;
  monospace: boolean;
}

export interface AppInfo {
  name: string;
  version: string;
  developer: string;
  organization: string;
  email: string;
  website: string;
  telegram: string;
  githubRepo: string;
  license: string;
  builtWith: string;
  appFolder: string;
  dataFolder: string;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string;
  downloadUrl: string;
  assetName: string;
  checksumUrl?: string;
  checksumAsset?: string;
  canAutoUpdate: boolean;
  checkedAt: string;
  status: "up_to_date" | "update_available" | "no_release" | "error" | string;
  error?: string;
}

export interface UpdateProgress {
  phase:
    | "downloading"
    | "verifying"
    | "extracting"
    | "restarting"
    | string;
  downloaded: number;
  total: number;
  percent: number;
  message: string;
}
