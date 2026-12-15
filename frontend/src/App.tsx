import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AddWatchedFolderDialog,
  BackupToDir,
  CreateFolder,
  CreateNote,
  CreateSnapshot,
  DeleteFolder,
  DeleteNotePermanently,
  DisableAppPIN,
  DuplicateNote,
  EmptyTrash,
  ExportAllZipDialog,
  ExportNoteDialog,
  GetNote,
  GetSettings,
  GetStorageInfo,
  ImportFilesDialog,
  ImportFolderDialog,
  IsAppLocked,
  ListBackupsInDir,
  ListFolders,
  ListNoteSummaries,
  ListVersions,
  ListWatchedFolders,
  LockAllNotesInSession,
  LockApp,
  LockNoteSession,
  LockNoteWithPassword,
  MoveNoteToFolder,
  OpenDataFolder,
  OpenFolder,
  PickBackupFolderDialog,
  PickRestoreFileDialog,
  RemoveNoteLock,
  RemoveSavedBackupDir,
  RemoveWatchedFolder,
  RenameNote,
  RestoreFromBackup,
  RestoreNote,
  RestoreVersion,
  SaveNote,
  SaveSettings,
  SearchNotes,
  SetAlwaysOnTop,
  SetAppPIN,
  SyncAllWatchedFolders,
  SyncWatchedFolder,
  TogglePin,
  ToggleReadOnly,
  ToggleWatchedWriteBack,
  TrashNote,
  UnlockNoteInSession,
  UpdateFolder,
  VerifyAppPIN,
  WindowClose,
  WindowMinimize,
  WindowToggleMaximize,
} from "../wailsjs/go/main/App";
import { EventsOn } from "../wailsjs/runtime/runtime";
import type {
  ActivityView,
  AppSettings,
  BackupInfo,
  BackupResult,
  Folder,
  ImportResult,
  Note,
  NoteSummary,
  NoteVersion,
  RestoreResult,
  StorageInfo,
  ToastItem,
  UpdateCheckResult,
  WatchedFolder,
} from "./types";
import { getMessages, type Lang } from "./i18n";
import { TitleBar } from "./components/TitleBar";
import { Sidebar } from "./components/Sidebar";
import { NoteEditor } from "./components/NoteEditor";
import { CommandPalette } from "./components/CommandPalette";
import { VersionDrawer } from "./components/VersionDrawer";
import { SettingsModal } from "./components/SettingsModal";
import { BackupRestoreModal } from "./components/BackupRestoreModal";
import {
  AppLockScreen,
  ConfirmDeleteFolderModal,
  FolderModal,
  NoteLockModal,
  RenameNoteModal,
} from "./components/Modals";

const DEFAULT_SETTINGS: AppSettings = {
  theme: "dark",
  accent: "blue",
  language: "en",
  sidebarCollapsed: false,
  sidebarWidth: 260,
  defaultFormat: "markdown",
  editorFontFamily: "IoskeleyMono",
  editorFontSize: 14,
  fontLigatures: true,
  lineNumbers: true,
  wordWrap: true,
  openTabIds: [],
  activeTabId: "",
  alwaysOnTop: false,
  windowMaximized: false,
  lastBackupDir: "",
  backupDirs: [],
  appLockEnabled: false,
  autoCheckUpdates: true,
  sortBy: "title_asc",
};

export function App() {
  const [ready, setReady] = useState(false);
  const [appLocked, setAppLocked] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [allNotes, setAllNotes] = useState<NoteSummary[]>([]);
  const [watchedFolders, setWatchedFolders] = useState<WatchedFolder[]>([]);
  const [activityView, setActivityView] = useState<ActivityView>("explorer");

  const [openTabIds, setOpenTabIds] = useState<string[]>([]);
  const [activeNoteId, setActiveNoteId] = useState<string>("");
  const [noteCache, setNoteCache] = useState<Record<string, Note>>({});
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "unsaved">(
    "saved",
  );

  const [zenMode, setZenMode] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(
    null,
  );

  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versions, setVersions] = useState<NoteVersion[]>([]);

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [deleteFolderTarget, setDeleteFolderTarget] = useState<{
    folder: Folder;
    count: number;
  } | null>(null);
  const [renameTarget, setRenameTarget] = useState<NoteSummary | null>(null);

  const [lockModalState, setLockModalState] = useState<{
    open: boolean;
    mode: "lock" | "remove";
  }>({
    open: false,
    mode: "lock",
  });
  const [backupModalState, setBackupModalState] = useState<{
    open: boolean;
    tab: "backup" | "restore";
  }>({
    open: false,
    tab: "backup",
  });

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const saveTimersRef = useRef<Record<string, number>>({});
  const noteCacheRef = useRef<Record<string, Note>>({});
  noteCacheRef.current = noteCache;
  const settingsRef = useRef<AppSettings>(settings);
  settingsRef.current = settings;
  const appLockedRef = useRef<boolean>(appLocked);
  appLockedRef.current = appLocked;

  const lang: Lang = settings.language === "id" ? "id" : "en";
  const t = useMemo(() => getMessages(lang), [lang]);
  const tRef = useRef(t);
  tRef.current = t;

  const showToast = useCallback((type: ToastItem["type"], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  // Apply Theme + Accent to <html>
  useEffect(() => {
    const apply = () => {
      const root = document.documentElement;
      const prefersDark = window.matchMedia(
        "(prefers-color-scheme: dark)",
      ).matches;
      const isDark =
        settings.theme === "dark" ||
        (settings.theme === "system" && prefersDark);
      root.classList.toggle("dark", isDark);
      root.setAttribute("data-accent", settings.accent || "blue");
    };
    apply();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [settings.theme, settings.accent]);

  const refreshMetadata = useCallback(async () => {
    const [fList, nList, wfList] = await Promise.all([
      ListFolders(),
      ListNoteSummaries(true),
      ListWatchedFolders(),
    ]);
    setFolders(fList || []);
    setAllNotes(nList || []);
    setWatchedFolders(wfList || []);
    return { fList: fList || [], nList: nList || [] };
  }, []);

  const loadNoteIntoCache = useCallback(async (id: string) => {
    const full = await GetNote(id);
    setNoteCache((prev) => ({ ...prev, [id]: full as Note }));
    return full as Note;
  }, []);

  const flushSaveNote = useCallback(
    async (noteId: string) => {
      if (saveTimersRef.current[noteId]) {
        window.clearTimeout(saveTimersRef.current[noteId]);
        delete saveTimersRef.current[noteId];
      }
      const draft = noteCacheRef.current[noteId];
      if (!draft || draft.isReadOnly || draft.isTrashed) return;
      if (draft.isLocked && !draft.isSessionUnlocked) return;

      setSaveStatus("saving");
      try {
        const saved = await SaveNote(
          draft.id,
          draft.title,
          draft.content,
          draft.format,
          draft.tags || [],
          draft.folderId || "",
        );
        setDirtyIds((prev) => {
          const next = new Set(prev);
          next.delete(noteId);
          return next;
        });
        setNoteCache((prev) => ({
          ...prev,
          [noteId]: { ...prev[noteId], ...(saved as Note) },
        }));
        setAllNotes((prev) =>
          prev.map((item) =>
            item.id === noteId
              ? {
                  ...item,
                  title: saved.title,
                  snippet: saved.snippet,
                  format: saved.format,
                  tags: saved.tags || [],
                  folderId: saved.folderId,
                  wordCount: saved.wordCount,
                  charCount: saved.charCount,
                  updatedAt: saved.updatedAt,
                }
              : item,
          ),
        );
        setSaveStatus("saved");
      } catch (err: any) {
        setSaveStatus("unsaved");
        showToast("error", String(err || "Error"));
      }
    },
    [showToast],
  );

  const persistTabSettings = useCallback(
    async (nextOpenIds: string[], nextActiveId: string) => {
      const nextCfg: AppSettings = {
        ...settingsRef.current,
        openTabIds: nextOpenIds,
        activeTabId: nextActiveId,
      };
      setSettings(nextCfg);
      try {
        await SaveSettings(nextCfg as any);
      } catch {
        // ignore background persist errors
      }
    },
    [],
  );

  const openNoteInTab = useCallback(
    async (id: string) => {
      if (!id || appLockedRef.current) return;
      if (activeNoteId && activeNoteId !== id && dirtyIds.has(activeNoteId)) {
        await flushSaveNote(activeNoteId);
      }
      if (!noteCacheRef.current[id]) {
        try {
          await loadNoteIntoCache(id);
        } catch (err: any) {
          showToast("error", String(err || "Error"));
          return;
        }
      }
      setActiveNoteId(id);
      setOpenTabIds((prev) => {
        const next = prev.includes(id) ? prev : [...prev, id];
        void persistTabSettings(next, id);
        return next;
      });
    },
    [
      activeNoteId,
      dirtyIds,
      flushSaveNote,
      loadNoteIntoCache,
      persistTabSettings,
      showToast,
    ],
  );

  const handleCloseTab = useCallback(
    async (id: string) => {
      if (dirtyIds.has(id)) {
        await flushSaveNote(id);
      }
      setOpenTabIds((prev) => {
        const idx = prev.indexOf(id);
        const next = prev.filter((item) => item !== id);
        let nextActive = activeNoteId;
        if (activeNoteId === id) {
          nextActive = next[idx] || next[idx - 1] || "";
          setActiveNoteId(nextActive);
          if (nextActive && !noteCacheRef.current[nextActive]) {
            void loadNoteIntoCache(nextActive);
          }
        }
        void persistTabSettings(next, nextActive);
        return next;
      });
    },
    [
      activeNoteId,
      dirtyIds,
      flushSaveNote,
      loadNoteIntoCache,
      persistTabSettings,
    ],
  );

  const handleCloseOtherTabs = useCallback(
    async (keepId: string) => {
      for (const id of openTabIds) {
        if (id !== keepId && dirtyIds.has(id)) {
          await flushSaveNote(id);
        }
      }
      const next = openTabIds.includes(keepId) ? [keepId] : [];
      setOpenTabIds(next);
      setActiveNoteId(keepId);
      if (!noteCacheRef.current[keepId]) {
        await loadNoteIntoCache(keepId);
      }
      await persistTabSettings(next, keepId);
    },
    [
      dirtyIds,
      flushSaveNote,
      loadNoteIntoCache,
      openTabIds,
      persistTabSettings,
    ],
  );

  const handleCloseAllTabs = useCallback(async () => {
    for (const id of openTabIds) {
      if (dirtyIds.has(id)) {
        await flushSaveNote(id);
      }
    }
    setOpenTabIds([]);
    setActiveNoteId("");
    await persistTabSettings([], "");
  }, [dirtyIds, flushSaveNote, openTabIds, persistTabSettings]);

  // Initial Load: check backend lock state BEFORE loading note metadata (P1 fix)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [cfg, backendLocked] = await Promise.all([
          GetSettings(),
          IsAppLocked(),
        ]);
        if (!mounted) return;
        const appCfg = cfg as AppSettings;
        setSettings(appCfg);
        setOpenTabIds([]);
        setActiveNoteId("");

        if (backendLocked || appCfg.appLockEnabled) {
          setAppLocked(true);
          setFolders([]);
          setAllNotes([]);
          setWatchedFolders([]);
        } else {
          setAppLocked(false);
          await refreshMetadata();
        }
      } finally {
        if (mounted) setReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshMetadata]);

  // Listen to Wails backend events
  useEffect(() => {
    const offImport = EventsOn("notes:imported", async (res: ImportResult) => {
      if (appLockedRef.current) return;
      await refreshMetadata();
      const total = (res?.importedCount || 0) + (res?.updatedCount || 0);
      if (total > 0) {
        showToast(
          "success",
          tRef.current.toasts.importResult(res.importedCount, res.updatedCount),
        );
        if (res.importedIds && res.importedIds.length > 0) {
          void openNoteInTab(res.importedIds[0]);
        }
      } else if (res?.errors && res.errors.length > 0) {
        showToast("error", res.errors[0]);
      } else {
        showToast("info", tRef.current.toasts.importNone);
      }
    });

    const offSync = EventsOn("notes:synced", async (res: ImportResult) => {
      if (appLockedRef.current) return;
      await refreshMetadata();
      if (activeNoteId && res?.importedIds?.includes(activeNoteId)) {
        await loadNoteIntoCache(activeNoteId);
      }
      const total = (res?.importedCount || 0) + (res?.updatedCount || 0);
      if (total > 0) {
        showToast(
          "info",
          tRef.current.toasts.syncResult(res.importedCount, res.updatedCount),
        );
      }
    });

    const offToast = EventsOn(
      "app:toast",
      (payload: { type?: ToastItem["type"]; message?: string }) => {
        if (payload?.message) {
          showToast(payload.type || "info", payload.message);
        }
      },
    );

    const offUpdate = EventsOn(
      "app:update-available",
      (res: UpdateCheckResult) => {
        if (res?.hasUpdate && res.latestVersion) {
          setUpdateResult(res);
          showToast(
            "info",
            tRef.current.toasts.updateAvailable(res.latestVersion),
          );
        }
      },
    );

    return () => {
      offImport();
      offSync();
      offToast();
      offUpdate();
    };
  }, [
    activeNoteId,
    loadNoteIntoCache,
    openNoteInTab,
    refreshMetadata,
    showToast,
  ]);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const next: AppSettings = { ...settingsRef.current, ...patch };
      setSettings(next);
      try {
        const saved = await SaveSettings(next as any);
        setSettings(saved as AppSettings);
      } catch (err: any) {
        showToast("error", String(err || "Error"));
      }
    },
    [showToast],
  );

  const handleCreateNote = useCallback(
    async (folderId?: string) => {
      const targetFolder = folderId !== undefined ? folderId : "";
      try {
        const created = (await CreateNote(
          targetFolder,
          tRef.current.app.defaultNoteTitle,
          settingsRef.current.defaultFormat || "markdown",
          "",
        )) as Note;
        setNoteCache((prev) => ({ ...prev, [created.id]: created }));
        await refreshMetadata();
        if (activityView === "trash") {
          setActivityView("explorer");
        }
        await openNoteInTab(created.id);
      } catch (err: any) {
        showToast("error", String(err || "Error"));
      }
    },
    [activityView, openNoteInTab, refreshMetadata, showToast],
  );

  const handleChangeDraft = useCallback(
    (
      noteId: string,
      patch: Partial<
        Pick<Note, "title" | "content" | "format" | "tags" | "folderId">
      >,
    ) => {
      setNoteCache((prev) => {
        const cur = prev[noteId];
        if (!cur) return prev;
        return { ...prev, [noteId]: { ...cur, ...patch } };
      });
      setDirtyIds((prev) => {
        const next = new Set(prev);
        next.add(noteId);
        return next;
      });
      setSaveStatus("unsaved");

      if (saveTimersRef.current[noteId]) {
        window.clearTimeout(saveTimersRef.current[noteId]);
      }
      saveTimersRef.current[noteId] = window.setTimeout(() => {
        void flushSaveNote(noteId);
      }, 420);
    },
    [flushSaveNote],
  );

  // Shared Note Actions
  const handleRenameNote = useCallback(
    async (id: string, newTitle: string) => {
      const trimmed = newTitle.trim();
      if (!trimmed) return;
      if (dirtyIds.has(id)) {
        await flushSaveNote(id);
      }
      const updated = await RenameNote(id, trimmed);
      setNoteCache((prev) =>
        prev[id]
          ? {
              ...prev,
              [id]: {
                ...prev[id],
                title: updated.title,
                updatedAt: updated.updatedAt,
              },
            }
          : prev,
      );
      await refreshMetadata();
      showToast("success", tRef.current.toasts.noteRenamed);
    },
    [dirtyIds, flushSaveNote, refreshMetadata, showToast],
  );

  const handleMoveNoteToFolder = useCallback(
    async (id: string, folderId: string) => {
      if (dirtyIds.has(id)) await flushSaveNote(id);
      const updated = await MoveNoteToFolder(id, folderId);
      setNoteCache((prev) =>
        prev[id]
          ? { ...prev, [id]: { ...prev[id], folderId: updated.folderId } }
          : prev,
      );
      await refreshMetadata();
      showToast("success", tRef.current.toasts.noteMoved);
    },
    [dirtyIds, flushSaveNote, refreshMetadata, showToast],
  );

  const handleCopyNoteContent = useCallback(
    async (id: string) => {
      try {
        const full = noteCacheRef.current[id] || ((await GetNote(id)) as Note);
        await navigator.clipboard.writeText(full.content || "");
        showToast("success", tRef.current.toasts.copiedAll);
      } catch {
        showToast("error", tRef.current.toasts.copyFailed);
      }
    },
    [showToast],
  );

  const handleTogglePin = useCallback(
    async (id: string) => {
      const updated = await TogglePin(id);
      await refreshMetadata();
      setNoteCache((prev) =>
        prev[id]
          ? { ...prev, [id]: { ...prev[id], isPinned: updated.isPinned } }
          : prev,
      );
    },
    [refreshMetadata],
  );

  const handleToggleReadOnly = useCallback(
    async (id: string) => {
      if (dirtyIds.has(id)) await flushSaveNote(id);
      const updated = await ToggleReadOnly(id);
      await refreshMetadata();
      setNoteCache((prev) =>
        prev[id]
          ? { ...prev, [id]: { ...prev[id], isReadOnly: updated.isReadOnly } }
          : prev,
      );
    },
    [dirtyIds, flushSaveNote, refreshMetadata],
  );

  const handleDuplicateNote = useCallback(
    async (id: string) => {
      try {
        if (dirtyIds.has(id)) await flushSaveNote(id);
        const dup = (await DuplicateNote(id)) as Note;
        setNoteCache((prev) => ({ ...prev, [dup.id]: dup }));
        await refreshMetadata();
        await openNoteInTab(dup.id);
        showToast("success", tRef.current.toasts.noteDuplicated);
      } catch (err: any) {
        showToast("error", String(err || "Error"));
      }
    },
    [dirtyIds, flushSaveNote, openNoteInTab, refreshMetadata, showToast],
  );

  const handleTrashNote = useCallback(
    async (id: string) => {
      await TrashNote(id);
      await refreshMetadata();
      await handleCloseTab(id);
      showToast("info", tRef.current.toasts.noteTrashed);
    },
    [handleCloseTab, refreshMetadata, showToast],
  );

  const handleRestoreNote = useCallback(
    async (id: string) => {
      await RestoreNote(id);
      await refreshMetadata();
      if (noteCacheRef.current[id]) {
        await loadNoteIntoCache(id);
      }
      showToast("success", tRef.current.toasts.noteRestored);
    },
    [loadNoteIntoCache, refreshMetadata, showToast],
  );

  const handleDeletePermanent = useCallback(
    async (id: string) => {
      await DeleteNotePermanently(id);
      await refreshMetadata();
      await handleCloseTab(id);
      showToast("info", tRef.current.toasts.noteDeletedPerm);
    },
    [handleCloseTab, refreshMetadata, showToast],
  );

  const handleExportNote = useCallback(
    async (
      id: string,
      mode: "txt" | "md" | "raw" | "html" | "json" | "code",
    ) => {
      try {
        if (dirtyIds.has(id)) await flushSaveNote(id);
        const savedPath = await ExportNoteDialog(id, mode);
        if (savedPath)
          showToast("success", tRef.current.toasts.exportedTo(savedPath));
      } catch (err: any) {
        showToast("error", String(err || "Error"));
      }
    },
    [dirtyIds, flushSaveNote, showToast],
  );

  const handleImportFiles = useCallback(async () => {
    try {
      const res = await ImportFilesDialog("");
      if ((res?.importedCount || 0) + (res?.updatedCount || 0) > 0) {
        await refreshMetadata();
        showToast(
          "success",
          tRef.current.toasts.importResult(res.importedCount, res.updatedCount),
        );
        if (res.importedIds?.length) {
          await openNoteInTab(res.importedIds[0]);
        }
      } else if (res?.errors?.length) {
        showToast("error", res.errors[0]);
      }
    } catch (err: any) {
      showToast("error", String(err || "Error"));
    }
  }, [openNoteInTab, refreshMetadata, showToast]);

  const handleImportFolder = useCallback(async () => {
    try {
      const res = await ImportFolderDialog("", true);
      if ((res?.importedCount || 0) + (res?.updatedCount || 0) > 0) {
        await refreshMetadata();
        showToast(
          "success",
          tRef.current.toasts.importResult(res.importedCount, res.updatedCount),
        );
        if (res.importedIds?.length) {
          await openNoteInTab(res.importedIds[0]);
        }
      } else if (res?.errors?.length) {
        showToast("error", res.errors[0]);
      }
    } catch (err: any) {
      showToast("error", String(err || "Error"));
    }
  }, [openNoteInTab, refreshMetadata, showToast]);

  const handleAddWatchedFolder = useCallback(
    async (recursive = true, autoWriteBack = false) => {
      try {
        const res = await AddWatchedFolderDialog(recursive, autoWriteBack);
        await refreshMetadata();
        if ((res?.importedCount || 0) > 0 || (res?.updatedCount || 0) > 0) {
          showToast(
            "success",
            tRef.current.toasts.watchAdded(res.importedCount),
          );
          if (res.importedIds?.length) {
            await openNoteInTab(res.importedIds[0]);
          }
        } else if (res?.folderId) {
          showToast("success", tRef.current.toasts.watchAddedSimple);
        }
      } catch (err: any) {
        showToast("error", String(err || "Error"));
      }
    },
    [openNoteInTab, refreshMetadata, showToast],
  );

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (appLocked) return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (ctrl && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setZenMode(false);
        setActivityView("search");
        if (settingsRef.current.sidebarCollapsed) {
          void updateSettings({ sidebarCollapsed: false });
        }
      } else if (ctrl && e.key.toLowerCase() === "b") {
        e.preventDefault();
        if (zenMode) {
          setZenMode(false);
        } else {
          void updateSettings({
            sidebarCollapsed: !settingsRef.current.sidebarCollapsed,
          });
        }
      } else if (ctrl && e.key.toLowerCase() === "n") {
        e.preventDefault();
        void handleCreateNote();
      } else if (ctrl && e.key.toLowerCase() === "w") {
        if (activeNoteId) {
          e.preventDefault();
          void handleCloseTab(activeNoteId);
        }
      } else if (e.key === "F11") {
        e.preventDefault();
        setZenMode((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeNoteId,
    appLocked,
    handleCloseTab,
    handleCreateNote,
    updateSettings,
    zenMode,
  ]);

  useEffect(() => {
    const onBlur = () => {
      if (appLockedRef.current) return;
      for (const id of Object.keys(saveTimersRef.current)) {
        void flushSaveNote(id);
      }
    };
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [flushSaveNote]);

  const startSidebarResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = settingsRef.current.sidebarWidth || 260;
    let latestWidth = startWidth;

    const onMove = (ev: MouseEvent) => {
      latestWidth = Math.min(
        480,
        Math.max(220, startWidth + (ev.clientX - startX)),
      );
      setSettings((prev) => ({ ...prev, sidebarWidth: latestWidth }));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      void updateSettings({ sidebarWidth: latestWidth });
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const activeNotesList = useMemo(
    () => allNotes.filter((n) => !n.isTrashed),
    [allNotes],
  );
  const trashedNotesList = useMemo(
    () => allNotes.filter((n) => n.isTrashed),
    [allNotes],
  );

  const openTabs = useMemo(() => {
    const map = new Map<string, NoteSummary>();
    allNotes.forEach((n) => map.set(n.id, n));
    return openTabIds
      .map((id) => map.get(id))
      .filter((n): n is NoteSummary => Boolean(n));
  }, [allNotes, openTabIds]);

  const activeNote: Note | null = activeNoteId
    ? noteCache[activeNoteId] || null
    : null;

  const cycleTheme = () => {
    const order = ["dark", "light", "system"];
    const next = order[(order.indexOf(settings.theme) + 1) % order.length];
    void updateSettings({ theme: next });
  };

  const toggleLanguage = () => {
    const next = lang === "id" ? "en" : "id";
    void updateSettings({ language: next });
  };

  const refreshStorage = async () => {
    try {
      const info = await GetStorageInfo();
      setStorageInfo(info as StorageInfo);
    } catch {
      // ignore
    }
  };

  const openBackupModal = useCallback((tab: "backup" | "restore") => {
    void refreshStorage();
    setBackupModalState({ open: true, tab });
  }, []);

  const reloadAfterRestore = async () => {
    for (const id of Object.keys(saveTimersRef.current)) {
      window.clearTimeout(saveTimersRef.current[id]);
      delete saveTimersRef.current[id];
    }
    setDirtyIds(new Set());
    setNoteCache({});
    setSaveStatus("saved");

    const [cfg, meta, info] = await Promise.all([
      GetSettings(),
      refreshMetadata(),
      GetStorageInfo(),
    ]);
    const appCfg = cfg as AppSettings;
    setSettings(appCfg);
    setStorageInfo(info as StorageInfo);

    const existingActiveSet = new Set(
      meta.nList.filter((n) => !n.isTrashed).map((n) => n.id),
    );
    const restoredTabs = (appCfg.openTabIds || []).filter((id) =>
      existingActiveSet.has(id),
    );
    let targetActive = appCfg.activeTabId;
    if (!existingActiveSet.has(targetActive)) {
      targetActive =
        restoredTabs[0] || meta.nList.find((n) => !n.isTrashed)?.id || "";
    }
    const finalTabs =
      targetActive && !restoredTabs.includes(targetActive)
        ? [...restoredTabs, targetActive]
        : restoredTabs;

    setOpenTabIds(finalTabs);
    setActiveNoteId(targetActive);
    if (targetActive) {
      await loadNoteIntoCache(targetActive);
    }
  };

  const handleLockAllNotes = useCallback(async () => {
    for (const id of dirtyIds) await flushSaveNote(id);
    await LockAllNotesInSession();
    setNoteCache((prev) => {
      const next: Record<string, Note> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!v.isLocked) next[k] = v;
      }
      return next;
    });
    if (activeNoteId && noteCacheRef.current[activeNoteId]?.isLocked) {
      await loadNoteIntoCache(activeNoteId);
    }
    await refreshMetadata();
    showToast("info", tRef.current.toasts.allLocked);
  }, [
    activeNoteId,
    dirtyIds,
    flushSaveNote,
    loadNoteIntoCache,
    refreshMetadata,
    showToast,
  ]);

  const handleLockAppNow = useCallback(async () => {
    for (const id of dirtyIds) {
      await flushSaveNote(id);
    }
    await LockApp();
    setAppLocked(true);
    setCmdOpen(false);
    setSettingsOpen(false);
    setVersionsOpen(false);
    setFolderModalOpen(false);
    setFolders([]);
    setAllNotes([]);
    setWatchedFolders([]);
    setNoteCache({});
    setOpenTabIds([]);
    setActiveNoteId("");
  }, [dirtyIds, flushSaveNote]);

  const handleExportAllZip = async () => {
    try {
      const path = await ExportAllZipDialog();
      if (path) {
        showToast("success", t.toasts.zipExported(path));
      }
    } catch (err: any) {
      showToast("error", String(err || "Error"));
    }
  };

  const performDeleteFolder = useCallback(
    async (folder: Folder) => {
      const deletedIds = (await DeleteFolder(folder.id)) || [];
      const deletedSet = new Set(deletedIds);

      deletedIds.forEach((id) => {
        if (saveTimersRef.current[id]) {
          window.clearTimeout(saveTimersRef.current[id]);
          delete saveTimersRef.current[id];
        }
      });

      if (deletedSet.size > 0) {
        setDirtyIds((prev) => {
          const next = new Set(prev);
          deletedSet.forEach((id) => next.delete(id));
          return next;
        });
        setNoteCache((prev) => {
          const next = { ...prev };
          deletedSet.forEach((id) => delete next[id]);
          return next;
        });

        setOpenTabIds((prev) => {
          const next = prev.filter((id) => !deletedSet.has(id));
          let nextActive = activeNoteId;
          if (deletedSet.has(activeNoteId)) {
            nextActive = next[0] || "";
            setActiveNoteId(nextActive);
            if (nextActive && !noteCacheRef.current[nextActive]) {
              void loadNoteIntoCache(nextActive);
            }
          }
          void persistTabSettings(next, nextActive);
          return next;
        });
      }

      await refreshMetadata();
      if (deletedIds.length > 0) {
        showToast(
          "info",
          tRef.current.toasts.folderDeletedWithNotes(
            folder.name,
            deletedIds.length,
          ),
        );
      } else {
        showToast("info", tRef.current.toasts.folderDeletedEmpty(folder.name));
      }
    },
    [
      activeNoteId,
      loadNoteIntoCache,
      persistTabSettings,
      refreshMetadata,
      showToast,
    ],
  );

  const handleDeleteFolderRequest = useCallback(
    (folder: Folder) => {
      const count = allNotes.filter(
        (n) => !n.isTrashed && n.folderId === folder.id,
      ).length;
      if (count === 0) {
        void performDeleteFolder(folder);
      } else {
        setDeleteFolderTarget({ folder, count });
      }
    },
    [allNotes, performDeleteFolder],
  );

  if (!ready) {
    return (
      <div
        className="h-full w-full flex items-center justify-center text-xs"
        style={{ backgroundColor: "var(--bg-app)", color: "var(--text-muted)" }}
      >
        {t.app.loading}
      </div>
    );
  }

  // While locked by App PIN, do not mount workspace UI or hold decrypted/note metadata in DOM
  if (appLocked) {
    return (
      <div
        className="h-screen w-screen flex flex-col overflow-hidden"
        style={{ backgroundColor: "var(--bg-app)", color: "var(--text-primary)" }}
      >
        <AppLockScreen
          lang={lang}
          onUnlock={async (pin) => {
            const ok = await VerifyAppPIN(pin);
            if (ok) {
              setAppLocked(false);
              const [fullCfg] = await Promise.all([
                GetSettings(),
                refreshMetadata(),
              ]);
              setSettings(fullCfg as AppSettings);
            }
            return ok;
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg-app)", color: "var(--text-primary)" }}
    >
      {!zenMode && (
        <TitleBar
          lang={lang}
          onToggleLanguage={toggleLanguage}
          sidebarCollapsed={settings.sidebarCollapsed}
          zenMode={zenMode}
          onToggleSidebar={() =>
            updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed })
          }
          onToggleZen={() => setZenMode((v) => !v)}
          tabs={openTabs}
          activeTabId={activeNoteId}
          dirtyNoteIds={dirtyIds}
          onSelectTab={(id) => void openNoteInTab(id)}
          onCloseTab={(id) => void handleCloseTab(id)}
          onCloseOtherTabs={(keepId) => void handleCloseOtherTabs(keepId)}
          onCloseAllTabs={() => void handleCloseAllTabs()}
          onRenameNoteRequest={(note) => setRenameTarget(note)}
          onDuplicateNote={(id) => void handleDuplicateNote(id)}
          onCreateNote={() => void handleCreateNote()}
          onOpenCommandPalette={() => setCmdOpen(true)}
          onImportFiles={() => void handleImportFiles()}
          onImportFolder={() => void handleImportFolder()}
          onAddWatchedFolder={() => void handleAddWatchedFolder(true, false)}
          onOpenBackupModal={() => openBackupModal("backup")}
          alwaysOnTop={settings.alwaysOnTop}
          onToggleAlwaysOnTop={async () => {
            const updated = await SetAlwaysOnTop(!settings.alwaysOnTop);
            setSettings(updated as AppSettings);
          }}
          theme={settings.theme}
          onCycleTheme={cycleTheme}
          appLockEnabled={settings.appLockEnabled}
          onLockApp={() => void handleLockAppNow()}
          onOpenSettings={() => setSettingsOpen(true)}
          onMinimize={() => void WindowMinimize()}
          onToggleMaximize={() => void WindowToggleMaximize()}
          onCloseWindow={async () => {
            for (const id of dirtyIds) {
              await flushSaveNote(id);
            }
            await WindowClose();
          }}
        />
      )}

      {zenMode && (
        <button
          type="button"
          onClick={() => setZenMode(false)}
          className="fixed top-3 right-4 z-40 px-3 py-1 rounded-full text-[11px] font-medium border opacity-50 hover:opacity-100 transition-opacity cursor-pointer"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
          }}
        >
          {t.app.exitZen}
        </button>
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <Sidebar
          lang={lang}
          zenMode={zenMode}
          collapsed={settings.sidebarCollapsed}
          width={settings.sidebarWidth || 260}
          activeView={activityView}
          onChangeView={setActivityView}
          onToggleCollapse={() =>
            void updateSettings({
              sidebarCollapsed: !settings.sidebarCollapsed,
            })
          }
          onResizeStart={startSidebarResize}
          notes={activeNotesList}
          trashedNotes={trashedNotesList}
          folders={folders}
          watchedFolders={watchedFolders}
          activeNoteId={activeNoteId}
          onSelectNote={(id) => void openNoteInTab(id)}
          onCreateNote={(fId) => void handleCreateNote(fId)}
          onRenameNoteInline={handleRenameNote}
          onMoveNoteToFolder={(id, fId) => void handleMoveNoteToFolder(id, fId)}
          onCopyNoteContent={(id) => void handleCopyNoteContent(id)}
          onToggleReadOnly={(id) => void handleToggleReadOnly(id)}
          onExportNote={(id, mode) => void handleExportNote(id, mode)}
          onOpenFolderModal={(f) => {
            setEditingFolder(f || null);
            setFolderModalOpen(true);
          }}
          onDeleteFolder={(f) => handleDeleteFolderRequest(f)}
          onTogglePin={(id) => void handleTogglePin(id)}
          onDuplicateNote={(id) => void handleDuplicateNote(id)}
          onTrashNote={(id) => void handleTrashNote(id)}
          onRestoreNote={(id) => void handleRestoreNote(id)}
          onDeletePermanent={(id) => void handleDeletePermanent(id)}
          onEmptyTrash={async () => {
            await EmptyTrash();
            await refreshMetadata();
            showToast("info", t.toasts.trashEmptied);
          }}
          onSyncAllWatched={async () => {
            const res = await SyncAllWatchedFolders();
            await refreshMetadata();
            if (activeNoteId && res.importedIds?.includes(activeNoteId)) {
              await loadNoteIntoCache(activeNoteId);
            }
            showToast(
              "success",
              t.toasts.syncResult(res.importedCount, res.updatedCount),
            );
          }}
          onSyncWatchedFolder={async (id) => {
            const res = await SyncWatchedFolder(id);
            await refreshMetadata();
            if (activeNoteId && res.importedIds?.includes(activeNoteId)) {
              await loadNoteIntoCache(activeNoteId);
            }
            showToast(
              "success",
              t.toasts.syncResult(res.importedCount, res.updatedCount),
            );
          }}
          onAddWatchedFolder={() => void handleAddWatchedFolder(true, false)}
          onImportFiles={() => void handleImportFiles()}
          onImportFolder={() => void handleImportFolder()}
          onLockAllNotes={() => void handleLockAllNotes()}
          searchFn={(q) => SearchNotes(q) as any}
          onSortAZ={() => {
            void updateSettings({ sortBy: "title_asc" });
            void refreshMetadata();
            showToast("info", t.toasts.sortedAZ);
          }}
          onOpenBackupModal={() => openBackupModal("backup")}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <NoteEditor
          lang={lang}
          note={activeNote}
          folders={folders}
          settings={settings}
          saveStatus={saveStatus}
          onChangeDraft={handleChangeDraft}
          onCreateNote={() => void handleCreateNote()}
          onImportFiles={() => void handleImportFiles()}
          onImportFolder={() => void handleImportFolder()}
          onTogglePin={(id) => void handleTogglePin(id)}
          onToggleReadOnly={(id) => void handleToggleReadOnly(id)}
          onDuplicateNote={(id) => void handleDuplicateNote(id)}
          onTrashNote={(id) => void handleTrashNote(id)}
          onRestoreNote={(id) => void handleRestoreNote(id)}
          onDeletePermanent={(id) => void handleDeletePermanent(id)}
          onExportNote={(id, mode) => void handleExportNote(id, mode)}
          onOpenLockModal={(mode) => setLockModalState({ open: true, mode })}
          onUnlockSession={async (id, password) => {
            const unlocked = (await UnlockNoteInSession(id, password)) as Note;
            setNoteCache((prev) => ({ ...prev, [id]: unlocked }));
            await refreshMetadata();
            showToast("success", t.toasts.noteUnlocked);
          }}
          onLockSession={async (id) => {
            if (dirtyIds.has(id)) await flushSaveNote(id);
            const locked = (await LockNoteSession(id)) as Note;
            setNoteCache((prev) => ({ ...prev, [id]: locked }));
            await refreshMetadata();
            showToast("info", t.toasts.noteLocked);
          }}
          onOpenVersions={async () => {
            if (!activeNoteId) return;
            const list = await ListVersions(activeNoteId);
            setVersions((list || []) as NoteVersion[]);
            setVersionsOpen(true);
          }}
          onUpdateSettings={updateSettings}
          onShowToast={showToast}
        />
      </div>

      {/* Modals & Drawers */}
      <CommandPalette
        lang={lang}
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        searchFn={(q) => SearchNotes(q) as any}
        onSelectNote={(id) => void openNoteInTab(id)}
        onCreateNote={() => void handleCreateNote()}
        onToggleSidebar={() =>
          void updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed })
        }
        onCycleTheme={cycleTheme}
        onImportFiles={() => void handleImportFiles()}
        onExportAllZip={() => void handleExportAllZip()}
        onBackupNow={() => openBackupModal("backup")}
      />

      <VersionDrawer
        lang={lang}
        open={versionsOpen}
        versions={versions}
        onClose={() => setVersionsOpen(false)}
        onCreateSnapshot={async () => {
          if (!activeNoteId) return;
          if (dirtyIds.has(activeNoteId)) await flushSaveNote(activeNoteId);
          await CreateSnapshot(activeNoteId);
          const list = await ListVersions(activeNoteId);
          setVersions((list || []) as NoteVersion[]);
          showToast("success", t.toasts.snapshotSaved);
        }}
        onRestoreVersion={async (versionId) => {
          if (!activeNoteId) return;
          try {
            const restored = (await RestoreVersion(
              activeNoteId,
              versionId,
            )) as Note;
            setNoteCache((prev) => ({ ...prev, [activeNoteId]: restored }));
            await refreshMetadata();
            setVersionsOpen(false);
            showToast("success", t.toasts.versionRestored);
          } catch (err: any) {
            showToast("error", String(err || "Error"));
          }
        }}
      />

      <SettingsModal
        lang={lang}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={updateSettings}
        watchedFolders={watchedFolders}
        onImportFiles={() => void handleImportFiles()}
        onImportFolder={() => void handleImportFolder()}
        onAddWatchedFolder={(rec, wb) => void handleAddWatchedFolder(rec, wb)}
        onSyncWatchedFolder={async (id) => {
          const res = await SyncWatchedFolder(id);
          await refreshMetadata();
          showToast(
            "success",
            t.toasts.syncResult(res.importedCount, res.updatedCount),
          );
        }}
        onToggleWriteBack={async (id) => {
          await ToggleWatchedWriteBack(id);
          await refreshMetadata();
        }}
        onRemoveWatchedFolder={async (id) => {
          await RemoveWatchedFolder(id);
          await refreshMetadata();
          showToast("info", t.toasts.watchRemoved);
        }}
        storageInfo={storageInfo}
        onRefreshStorage={() => void refreshStorage()}
        onOpenBackupModal={(tab) => openBackupModal(tab)}
        onExportAllZip={() => void handleExportAllZip()}
        onOpenDataFolder={() => void OpenDataFolder()}
        onSetAppPIN={async (cur, next) => {
          await SetAppPIN(cur, next);
          const updated = await GetSettings();
          setSettings(updated as AppSettings);
        }}
        onDisableAppPIN={async (cur) => {
          await DisableAppPIN(cur);
          const updated = await GetSettings();
          setSettings(updated as AppSettings);
        }}
        onLockAllNotes={() => void handleLockAllNotes()}
        initialUpdateResult={updateResult}
        onUpdateResult={setUpdateResult}
      />

      <FolderModal
        lang={lang}
        open={folderModalOpen}
        editingFolder={editingFolder}
        onClose={() => setFolderModalOpen(false)}
        onSave={async (name, color) => {
          if (editingFolder) {
            await UpdateFolder(
              editingFolder.id,
              name,
              color,
              editingFolder.icon || "folder",
            );
            showToast("success", t.toasts.folderUpdated);
          } else {
            await CreateFolder(name, color, "folder");
            showToast("success", t.toasts.folderCreated);
          }
          await refreshMetadata();
        }}
      />

      <ConfirmDeleteFolderModal
        lang={lang}
        open={Boolean(deleteFolderTarget)}
        folderName={deleteFolderTarget?.folder.name || ""}
        noteCount={deleteFolderTarget?.count || 0}
        onClose={() => setDeleteFolderTarget(null)}
        onConfirm={async () => {
          if (!deleteFolderTarget) return;
          await performDeleteFolder(deleteFolderTarget.folder);
        }}
      />

      <RenameNoteModal
        lang={lang}
        open={Boolean(renameTarget)}
        currentTitle={renameTarget?.title || ""}
        onClose={() => setRenameTarget(null)}
        onSave={async (newTitle) => {
          if (!renameTarget) return;
          await handleRenameNote(renameTarget.id, newTitle);
        }}
      />

      <NoteLockModal
        lang={lang}
        open={lockModalState.open}
        mode={lockModalState.mode}
        noteTitle={activeNote?.title || ""}
        onClose={() => setLockModalState((s) => ({ ...s, open: false }))}
        onSubmit={async (password) => {
          if (!activeNoteId) return;
          if (lockModalState.mode === "lock") {
            if (dirtyIds.has(activeNoteId)) await flushSaveNote(activeNoteId);
            const locked = (await LockNoteWithPassword(
              activeNoteId,
              password,
            )) as Note;
            setNoteCache((prev) => ({ ...prev, [activeNoteId]: locked }));
            await refreshMetadata();
            showToast("success", t.toasts.noteEncrypted);
          } else {
            const decrypted = (await RemoveNoteLock(
              activeNoteId,
              password,
            )) as Note;
            setNoteCache((prev) => ({ ...prev, [activeNoteId]: decrypted }));
            await refreshMetadata();
            showToast("success", t.toasts.noteLockRemoved);
          }
        }}
      />

      <BackupRestoreModal
        lang={lang}
        open={backupModalState.open}
        initialTab={backupModalState.tab}
        onClose={() => setBackupModalState((s) => ({ ...s, open: false }))}
        lastBackupDir={settings.lastBackupDir || ""}
        savedBackupDirs={settings.backupDirs || []}
        storageInfo={storageInfo}
        onPickFolder={() => PickBackupFolderDialog()}
        onBackupToDir={async (dir, includeDB, includeZip) => {
          for (const id of Object.keys(saveTimersRef.current)) {
            await flushSaveNote(id);
          }
          const res = (await BackupToDir(
            dir,
            includeDB,
            includeZip,
          )) as BackupResult;
          const updatedCfg = await GetSettings();
          setSettings(updatedCfg as AppSettings);
          await refreshStorage();
          showToast("success", t.toasts.backupSavedTo(res.targetDir));
          return res;
        }}
        onRemoveSavedDir={async (dir) => {
          const updated = await RemoveSavedBackupDir(dir);
          setSettings(updated as AppSettings);
        }}
        onListBackupsInDir={async (dir) => {
          const list = await ListBackupsInDir(dir);
          return (list || []) as BackupInfo[];
        }}
        onPickRestoreFile={() => PickRestoreFileDialog()}
        onRestoreFromBackup={async (path) => {
          const res = (await RestoreFromBackup(path)) as RestoreResult;
          await reloadAfterRestore();
          showToast("success", t.toasts.dbRestored(res.totalNotes));
          return res;
        }}
        onOpenFolder={(dir) => void OpenFolder(dir)}
      />

      {/* Toast Stack */}
      <div className="fixed bottom-9 right-4 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 max-w-sm"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor:
                toast.type === "error"
                  ? "#f85149"
                  : toast.type === "success"
                    ? "#3fb950"
                    : "var(--border-strong)",
              boxShadow: "var(--shadow-lg)",
            }}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                backgroundColor:
                  toast.type === "error"
                    ? "#f85149"
                    : toast.type === "success"
                      ? "#3fb950"
                      : "var(--accent)",
              }}
            />
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
