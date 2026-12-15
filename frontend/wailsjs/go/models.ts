export namespace store {
	
	export class AppSettings {
	    theme: string;
	    accent: string;
	    language: string;
	    sidebarCollapsed: boolean;
	    sidebarWidth: number;
	    defaultFormat: string;
	    editorFontFamily: string;
	    editorFontSize: number;
	    fontLigatures: boolean;
	    lineNumbers: boolean;
	    wordWrap: boolean;
	    openTabIds: string[];
	    activeTabId: string;
	    alwaysOnTop: boolean;
	    windowMaximized: boolean;
	    lastBackupDir: string;
	    backupDirs: string[];
	    appLockEnabled: boolean;
	    autoCheckUpdates: boolean;
	    sortBy: string;
	
	    static createFrom(source: any = {}) {
	        return new AppSettings(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.theme = source["theme"];
	        this.accent = source["accent"];
	        this.language = source["language"];
	        this.sidebarCollapsed = source["sidebarCollapsed"];
	        this.sidebarWidth = source["sidebarWidth"];
	        this.defaultFormat = source["defaultFormat"];
	        this.editorFontFamily = source["editorFontFamily"];
	        this.editorFontSize = source["editorFontSize"];
	        this.fontLigatures = source["fontLigatures"];
	        this.lineNumbers = source["lineNumbers"];
	        this.wordWrap = source["wordWrap"];
	        this.openTabIds = source["openTabIds"];
	        this.activeTabId = source["activeTabId"];
	        this.alwaysOnTop = source["alwaysOnTop"];
	        this.windowMaximized = source["windowMaximized"];
	        this.lastBackupDir = source["lastBackupDir"];
	        this.backupDirs = source["backupDirs"];
	        this.appLockEnabled = source["appLockEnabled"];
	        this.autoCheckUpdates = source["autoCheckUpdates"];
	        this.sortBy = source["sortBy"];
	    }
	}
	export class BackupInfo {
	    name: string;
	    path: string;
	    sizeBytes: number;
	    createdAt: string;
	
	    static createFrom(source: any = {}) {
	        return new BackupInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.path = source["path"];
	        this.sizeBytes = source["sizeBytes"];
	        this.createdAt = source["createdAt"];
	    }
	}
	export class BackupResult {
	    targetDir: string;
	    dbPath: string;
	    zipPath: string;
	    dbBytes: number;
	    zipBytes: number;
	    createdAt: string;
	
	    static createFrom(source: any = {}) {
	        return new BackupResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.targetDir = source["targetDir"];
	        this.dbPath = source["dbPath"];
	        this.zipPath = source["zipPath"];
	        this.dbBytes = source["dbBytes"];
	        this.zipBytes = source["zipBytes"];
	        this.createdAt = source["createdAt"];
	    }
	}
	export class Folder {
	    id: string;
	    name: string;
	    color: string;
	    icon: string;
	    sortOrder: number;
	    noteCount: number;
	    createdAt: string;
	    updatedAt: string;
	
	    static createFrom(source: any = {}) {
	        return new Folder(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.color = source["color"];
	        this.icon = source["icon"];
	        this.sortOrder = source["sortOrder"];
	        this.noteCount = source["noteCount"];
	        this.createdAt = source["createdAt"];
	        this.updatedAt = source["updatedAt"];
	    }
	}
	export class ImportResult {
	    importedCount: number;
	    updatedCount: number;
	    skippedCount: number;
	    folderId: string;
	    importedIds: string[];
	    errors: string[];
	
	    static createFrom(source: any = {}) {
	        return new ImportResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.importedCount = source["importedCount"];
	        this.updatedCount = source["updatedCount"];
	        this.skippedCount = source["skippedCount"];
	        this.folderId = source["folderId"];
	        this.importedIds = source["importedIds"];
	        this.errors = source["errors"];
	    }
	}
	export class Note {
	    id: string;
	    title: string;
	    snippet: string;
	    folderId: string;
	    tags: string[];
	    format: string;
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
	    content: string;
	
	    static createFrom(source: any = {}) {
	        return new Note(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.title = source["title"];
	        this.snippet = source["snippet"];
	        this.folderId = source["folderId"];
	        this.tags = source["tags"];
	        this.format = source["format"];
	        this.isPinned = source["isPinned"];
	        this.isReadOnly = source["isReadOnly"];
	        this.isLocked = source["isLocked"];
	        this.isSessionUnlocked = source["isSessionUnlocked"];
	        this.isTrashed = source["isTrashed"];
	        this.trashedAt = source["trashedAt"];
	        this.sourcePath = source["sourcePath"];
	        this.linkedFolderId = source["linkedFolderId"];
	        this.wordCount = source["wordCount"];
	        this.charCount = source["charCount"];
	        this.createdAt = source["createdAt"];
	        this.updatedAt = source["updatedAt"];
	        this.content = source["content"];
	    }
	}
	export class NoteSummary {
	    id: string;
	    title: string;
	    snippet: string;
	    folderId: string;
	    tags: string[];
	    format: string;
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
	
	    static createFrom(source: any = {}) {
	        return new NoteSummary(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.title = source["title"];
	        this.snippet = source["snippet"];
	        this.folderId = source["folderId"];
	        this.tags = source["tags"];
	        this.format = source["format"];
	        this.isPinned = source["isPinned"];
	        this.isReadOnly = source["isReadOnly"];
	        this.isLocked = source["isLocked"];
	        this.isSessionUnlocked = source["isSessionUnlocked"];
	        this.isTrashed = source["isTrashed"];
	        this.trashedAt = source["trashedAt"];
	        this.sourcePath = source["sourcePath"];
	        this.linkedFolderId = source["linkedFolderId"];
	        this.wordCount = source["wordCount"];
	        this.charCount = source["charCount"];
	        this.createdAt = source["createdAt"];
	        this.updatedAt = source["updatedAt"];
	    }
	}
	export class NoteVersion {
	    id: string;
	    noteId: string;
	    title: string;
	    content: string;
	    format: string;
	    createdAt: string;
	
	    static createFrom(source: any = {}) {
	        return new NoteVersion(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.noteId = source["noteId"];
	        this.title = source["title"];
	        this.content = source["content"];
	        this.format = source["format"];
	        this.createdAt = source["createdAt"];
	    }
	}
	export class RestoreResult {
	    restoredFrom: string;
	    safetyBackupPath: string;
	    totalNotes: number;
	    totalFolders: number;
	
	    static createFrom(source: any = {}) {
	        return new RestoreResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.restoredFrom = source["restoredFrom"];
	        this.safetyBackupPath = source["safetyBackupPath"];
	        this.totalNotes = source["totalNotes"];
	        this.totalFolders = source["totalFolders"];
	    }
	}
	export class SearchMatch {
	    id: string;
	    title: string;
	    snippet: string;
	    folderId: string;
	    tags: string[];
	    format: string;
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
	    matchField: string;
	    matchExcerpt: string;
	
	    static createFrom(source: any = {}) {
	        return new SearchMatch(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.title = source["title"];
	        this.snippet = source["snippet"];
	        this.folderId = source["folderId"];
	        this.tags = source["tags"];
	        this.format = source["format"];
	        this.isPinned = source["isPinned"];
	        this.isReadOnly = source["isReadOnly"];
	        this.isLocked = source["isLocked"];
	        this.isSessionUnlocked = source["isSessionUnlocked"];
	        this.isTrashed = source["isTrashed"];
	        this.trashedAt = source["trashedAt"];
	        this.sourcePath = source["sourcePath"];
	        this.linkedFolderId = source["linkedFolderId"];
	        this.wordCount = source["wordCount"];
	        this.charCount = source["charCount"];
	        this.createdAt = source["createdAt"];
	        this.updatedAt = source["updatedAt"];
	        this.matchField = source["matchField"];
	        this.matchExcerpt = source["matchExcerpt"];
	    }
	}
	export class StorageInfo {
	    dataDir: string;
	    databasePath: string;
	    databaseBytes: number;
	    backupsDir: string;
	    backups: BackupInfo[];
	    totalNotes: number;
	    trashedNotes: number;
	    lockedNotes: number;
	
	    static createFrom(source: any = {}) {
	        return new StorageInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.dataDir = source["dataDir"];
	        this.databasePath = source["databasePath"];
	        this.databaseBytes = source["databaseBytes"];
	        this.backupsDir = source["backupsDir"];
	        this.backups = this.convertValues(source["backups"], BackupInfo);
	        this.totalNotes = source["totalNotes"];
	        this.trashedNotes = source["trashedNotes"];
	        this.lockedNotes = source["lockedNotes"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class SystemFont {
	    name: string;
	    monospace: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SystemFont(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.monospace = source["monospace"];
	    }
	}
	export class WatchedFolder {
	    id: string;
	    path: string;
	    folderId: string;
	    folderName: string;
	    recursive: boolean;
	    extensions: string[];
	    autoWriteBack: boolean;
	    lastSyncedAt: string;
	    createdAt: string;
	
	    static createFrom(source: any = {}) {
	        return new WatchedFolder(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.path = source["path"];
	        this.folderId = source["folderId"];
	        this.folderName = source["folderName"];
	        this.recursive = source["recursive"];
	        this.extensions = source["extensions"];
	        this.autoWriteBack = source["autoWriteBack"];
	        this.lastSyncedAt = source["lastSyncedAt"];
	        this.createdAt = source["createdAt"];
	    }
	}

}

export namespace updater {
	
	export class AppInfo {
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
	
	    static createFrom(source: any = {}) {
	        return new AppInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.version = source["version"];
	        this.developer = source["developer"];
	        this.organization = source["organization"];
	        this.email = source["email"];
	        this.website = source["website"];
	        this.telegram = source["telegram"];
	        this.githubRepo = source["githubRepo"];
	        this.license = source["license"];
	        this.builtWith = source["builtWith"];
	        this.appFolder = source["appFolder"];
	        this.dataFolder = source["dataFolder"];
	    }
	}
	export class UpdateCheckResult {
	    currentVersion: string;
	    latestVersion: string;
	    hasUpdate: boolean;
	    releaseUrl: string;
	    releaseName: string;
	    releaseNotes: string;
	    publishedAt: string;
	    downloadUrl: string;
	    assetName: string;
	    checksumUrl: string;
	    checksumAsset: string;
	    canAutoUpdate: boolean;
	    checkedAt: string;
	    status: string;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new UpdateCheckResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.currentVersion = source["currentVersion"];
	        this.latestVersion = source["latestVersion"];
	        this.hasUpdate = source["hasUpdate"];
	        this.releaseUrl = source["releaseUrl"];
	        this.releaseName = source["releaseName"];
	        this.releaseNotes = source["releaseNotes"];
	        this.publishedAt = source["publishedAt"];
	        this.downloadUrl = source["downloadUrl"];
	        this.assetName = source["assetName"];
	        this.checksumUrl = source["checksumUrl"];
	        this.checksumAsset = source["checksumAsset"];
	        this.canAutoUpdate = source["canAutoUpdate"];
	        this.checkedAt = source["checkedAt"];
	        this.status = source["status"];
	        this.error = source["error"];
	    }
	}

}

