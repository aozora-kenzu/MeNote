import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Files,
  Search,
  Pin,
  Hash,
  Shield,
  FolderSync,
  Trash2,
  Database,
  Settings,
  Plus,
  FolderPlus,
  Folder as FolderIcon,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  ChevronsDownUp,
  ArrowDownAZ,
  Lock,
  Edit3,
  Copy,
  RotateCcw,
  RefreshCw,
  Upload,
  FolderUp,
  X,
  LockKeyhole,
  Pencil,
  FolderInput,
  Download,
  Unlock,
  FilePlus2,
  ExternalLink,
} from "lucide-react";
import type {
  ActivityView,
  Folder,
  NoteSummary,
  SearchMatch,
  WatchedFolder,
} from "../types";
import { formatRelativeTimeLocalized, getMessages, type Lang } from "../i18n";
import { NoteTypeIcon, formatBadgeLabel } from "./NoteIcon";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";

interface SidebarProps {
  lang: Lang;
  zenMode: boolean;
  collapsed: boolean;
  width: number;
  activeView: ActivityView;
  onChangeView: (view: ActivityView) => void;
  onToggleCollapse: () => void;
  onResizeStart: (e: React.MouseEvent) => void;
  notes: NoteSummary[];
  trashedNotes: NoteSummary[];
  folders: Folder[];
  watchedFolders: WatchedFolder[];
  activeNoteId: string;
  onSelectNote: (id: string) => void;
  onCreateNote: (folderId?: string) => void;
  onRenameNoteInline: (id: string, newTitle: string) => Promise<void>;
  onMoveNoteToFolder: (id: string, folderId: string) => void;
  onCopyNoteContent: (id: string) => void;
  onToggleReadOnly: (id: string) => void;
  onExportNote: (
    id: string,
    mode: "txt" | "md" | "raw" | "html" | "json" | "code",
  ) => void;
  onOpenFolderModal: (folder?: Folder) => void;
  onDeleteFolder: (folder: Folder) => void;
  onTogglePin: (id: string) => void;
  onDuplicateNote: (id: string) => void;
  onTrashNote: (id: string) => void;
  onRestoreNote: (id: string) => void;
  onDeletePermanent: (id: string) => void;
  onEmptyTrash: () => void;
  onSyncAllWatched: () => void;
  onSyncWatchedFolder: (id: string) => void;
  onAddWatchedFolder: () => void;
  onImportFiles: () => void;
  onImportFolder: () => void;
  onLockAllNotes: () => void;
  searchFn: (q: string) => Promise<SearchMatch[]>;
  onSortAZ: () => void;
  onOpenBackupModal: () => void;
  onOpenSettings: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  lang,
  zenMode,
  collapsed,
  width,
  activeView,
  onChangeView,
  onToggleCollapse,
  onResizeStart,
  notes,
  trashedNotes,
  folders,
  watchedFolders,
  activeNoteId,
  onSelectNote,
  onCreateNote,
  onRenameNoteInline,
  onMoveNoteToFolder,
  onCopyNoteContent,
  onToggleReadOnly,
  onExportNote,
  onOpenFolderModal,
  onDeleteFolder,
  onTogglePin,
  onDuplicateNote,
  onTrashNote,
  onRestoreNote,
  onDeletePermanent,
  onEmptyTrash,
  onSyncAllWatched,
  onSyncWatchedFolder,
  onAddWatchedFolder,
  onImportFiles,
  onImportFolder,
  onLockAllNotes,
  searchFn,
  onSortAZ,
  onOpenBackupModal,
  onOpenSettings,
}) => {
  const t = getMessages(lang);
  const [quickFilter, setQuickFilter] = useState("");
  const [expandedFolders, setExpandedFolders] = useState<
    Record<string, boolean>
  >({});
  const [pinnedSectionOpen, setPinnedSectionOpen] = useState(false);
  const [uncategorizedOpen, setUncategorizedOpen] = useState(false);

  // Scoped inline rename state (prevents duplicate autoFocus blur when a pinned note appears in both Pinned & Folder)
  const [renamingTarget, setRenamingTarget] = useState<{
    id: string;
    scope: "pinned" | "tree" | "list";
  } | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const renameInputRef = useRef<HTMLInputElement>(null);

  // Context menu state
  const [ctxMenu, setCtxMenu] = useState<
    | {
        kind: "note";
        scope: "pinned" | "tree" | "list";
        x: number;
        y: number;
        note: NoteSummary;
      }
    | { kind: "folder"; x: number; y: number; folder: Folder }
    | null
  >(null);

  // Search view state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchMatch[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Tags view state
  const [selectedTag, setSelectedTag] = useState("");

  useEffect(() => {
    setExpandedFolders((prev) => {
      let changed = false;
      const next = { ...prev };
      folders.forEach((f) => {
        if (next[f.id] === undefined) {
          next[f.id] = false;
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [folders]);

  useEffect(() => {
    if (!collapsed && activeView === "search") {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [collapsed, activeView]);

  // Focus & select inline rename input safely after context menu/render settles
  useEffect(() => {
    if (!renamingTarget) return;
    const timer = window.setTimeout(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }, 25);
    return () => window.clearTimeout(timer);
  }, [renamingTarget]);

  // F2 shortcut to trigger inline rename for active note when sidebar visible
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "F2" || zenMode || collapsed || !activeNoteId) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const target = notes.find((n) => n.id === activeNoteId);
      if (target) {
        e.preventDefault();
        const scope =
          activeView === "explorer"
            ? "tree"
            : activeView === "pinned"
              ? "pinned"
              : "list";
        if (activeView === "explorer" && target.folderId) {
          setExpandedFolders((prev) => ({ ...prev, [target.folderId]: true }));
        }
        setRenamingTarget({ id: target.id, scope });
        setRenameDraft(target.title);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeNoteId, activeView, collapsed, notes, zenMode]);

  useEffect(() => {
    if (activeView !== "search") return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await searchFn(q);
        setSearchResults(res || []);
      } finally {
        setSearchLoading(false);
      }
    }, 140);
    return () => window.clearTimeout(timer);
  }, [activeView, searchQuery, searchFn]);

  const sortNotes = useMemo(() => {
    return (list: NoteSummary[]) => {
      const copy = [...list];
      copy.sort((a, b) =>
        a.title.localeCompare(b.title, lang, {
          numeric: true,
          sensitivity: "base",
        }),
      );
      return copy;
    };
  }, [lang]);

  const sortedFolders = useMemo(() => {
    return [...folders].sort((a, b) =>
      a.name.localeCompare(b.name, lang, {
        numeric: true,
        sensitivity: "base",
      }),
    );
  }, [folders, lang]);

  const filteredNotes = useMemo(() => {
    const q = quickFilter.trim().toLowerCase();
    const base = q
      ? notes.filter(
          (n) =>
            n.title.toLowerCase().includes(q) ||
            n.snippet.toLowerCase().includes(q) ||
            (n.tags || []).some((t) => t.toLowerCase().includes(q)),
        )
      : notes;
    return sortNotes(base);
  }, [notes, quickFilter, sortNotes]);

  const pinnedNotes = useMemo(
    () => sortNotes(notes.filter((n) => n.isPinned)),
    [notes, sortNotes],
  );

  const lockedNotes = useMemo(
    () => sortNotes(notes.filter((n) => n.isLocked)),
    [notes, sortNotes],
  );

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    notes.forEach((n) => {
      (n.tags || []).forEach((t) => {
        counts.set(t, (counts.get(t) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag, count]) => ({ tag, count }));
  }, [notes]);

  const tagNotes = useMemo(() => {
    if (!selectedTag) return [];
    const target = selectedTag.toLowerCase();
    return sortNotes(
      notes.filter((n) =>
        (n.tags || []).some((t) => t.toLowerCase() === target),
      ),
    );
  }, [notes, selectedTag, sortNotes]);

  const folderIdSet = useMemo(
    () => new Set(folders.map((f) => f.id)),
    [folders],
  );

  const notesByFolder = useMemo(() => {
    const map = new Map<string, NoteSummary[]>();
    folders.forEach((f) => map.set(f.id, []));
    const uncategorized: NoteSummary[] = [];

    filteredNotes.forEach((n) => {
      if (n.folderId && folderIdSet.has(n.folderId)) {
        map.get(n.folderId)!.push(n);
      } else {
        uncategorized.push(n);
      }
    });
    return { map, uncategorized };
  }, [filteredNotes, folders, folderIdSet]);

  if (zenMode) return null;

  const handleActivityClick = (view: ActivityView) => {
    if (activeView === view) {
      onToggleCollapse();
    } else {
      onChangeView(view);
      if (collapsed) {
        onToggleCollapse();
      }
    }
  };

  const toggleFolder = (folderId: string) => {
    setExpandedFolders((prev) => ({
      ...prev,
      [folderId]: !(prev[folderId] ?? true),
    }));
  };

  const collapseAllFolders = () => {
    const next: Record<string, boolean> = {};
    folders.forEach((f) => {
      next[f.id] = false;
    });
    setExpandedFolders(next);
    setPinnedSectionOpen(false);
    setUncategorizedOpen(false);
  };

  const startInlineRename = (
    n: NoteSummary,
    scope: "pinned" | "tree" | "list",
  ) => {
    setRenamingTarget({ id: n.id, scope });
    setRenameDraft(n.title);
  };

  const commitInlineRename = async () => {
    const target = renamingTarget;
    const trimmed = renameDraft.trim();
    setRenamingTarget(null);
    if (!target || !trimmed) return;
    await onRenameNoteInline(target.id, trimmed);
  };

  const topActivityItems: {
    id: ActivityView;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: "explorer",
      label: t.sidebar.activityTooltips.explorer,
      icon: <Files size={19} />,
      badge: notes.length,
    },
    {
      id: "search",
      label: t.sidebar.activityTooltips.search,
      icon: <Search size={19} />,
    },
    {
      id: "pinned",
      label: t.sidebar.activityTooltips.pinned,
      icon: <Pin size={19} />,
      badge: pinnedNotes.length,
    },
    {
      id: "tags",
      label: t.sidebar.activityTooltips.tags,
      icon: <Hash size={19} />,
      badge: allTags.length,
    },
    {
      id: "locked",
      label: t.sidebar.activityTooltips.locked,
      icon: <Shield size={19} />,
      badge: lockedNotes.length,
    },
    {
      id: "drive",
      label: t.sidebar.activityTooltips.drive,
      icon: <FolderSync size={19} />,
      badge: watchedFolders.length,
    },
  ];

  const renderCompactNoteRow = (
    n: NoteSummary,
    indented = false,
    scope: "pinned" | "tree" | "list" = "tree",
  ) => {
    const active = n.id === activeNoteId;
    const isRenaming =
      renamingTarget?.id === n.id && renamingTarget?.scope === scope;

    if (isRenaming) {
      return (
        <div
          key={`${scope}-${n.id}`}
          className={`flex items-center gap-1.5 h-7 pr-1.5 rounded-md ${indented ? "pl-6" : "pl-2.5"}`}
          style={{ backgroundColor: "var(--bg-elevated)" }}
        >
          <NoteTypeIcon
            format={n.format}
            isLocked={n.isLocked}
            isSessionUnlocked={n.isSessionUnlocked}
            size={13}
          />
          <input
            ref={renameInputRef}
            type="text"
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void commitInlineRename();
              } else if (e.key === "Escape") {
                setRenamingTarget(null);
              }
            }}
            onBlur={() => void commitInlineRename()}
            className="flex-1 min-w-0 h-5 px-1.5 rounded border text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-input)",
              borderColor: "var(--accent)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      );
    }

    return (
      <div
        key={`${scope}-${n.id}`}
        onClick={() => onSelectNote(n.id)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setCtxMenu({
            kind: "note",
            scope,
            x: e.clientX,
            y: e.clientY,
            note: n,
          });
        }}
        title={`${n.title}\n${n.snippet}`}
        data-active={active ? "true" : undefined}
        className={`note-row-item group flex items-center justify-between h-7 pr-2 rounded-md cursor-pointer transition-colors text-xs ${
          indented ? "pl-6" : "pl-2.5"
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <NoteTypeIcon
            format={n.format}
            isLocked={n.isLocked}
            isSessionUnlocked={n.isSessionUnlocked}
            size={14}
          />
          <span className="note-row-title truncate font-medium">
            {n.title || t.app.untitled}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <span
            className="text-[9px] font-bold uppercase px-1 rounded group-hover:hidden opacity-60"
            style={{ color: "var(--text-muted)" }}
          >
            {formatBadgeLabel(n.format)}
          </span>
          <div
            className="hidden group-hover:flex items-center gap-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => startInlineRename(n, scope)}
              title={t.sidebar.rowActions.rename}
              className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <Pencil size={11} />
            </button>
            <button
              type="button"
              onClick={() => onTogglePin(n.id)}
              title={
                n.isPinned
                  ? t.sidebar.rowActions.unpin
                  : t.sidebar.rowActions.pin
              }
              className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <Pin size={11} className={n.isPinned ? "rotate-45" : ""} />
            </button>
            <button
              type="button"
              onClick={() => onDuplicateNote(n.id)}
              title={t.sidebar.rowActions.duplicate}
              className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <Copy size={11} />
            </button>
            <button
              type="button"
              onClick={() => onTrashNote(n.id)}
              title={t.sidebar.rowActions.trash}
              className="p-0.5 rounded hover:bg-red-500/20 hover:text-red-500 cursor-pointer"
            >
              <Trash2 size={11} />
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Build context menu items for right-clicked note or folder
  const contextMenuItems: ContextMenuItem[] = (() => {
    if (!ctxMenu) return [];
    if (ctxMenu.kind === "folder") {
      const f = ctxMenu.folder;
      return [
        {
          id: "new-in-folder",
          label: t.contextMenu.newNoteInFolder,
          icon: <FilePlus2 size={13} />,
          onClick: () => {
            setExpandedFolders((prev) => ({ ...prev, [f.id]: true }));
            onCreateNote(f.id);
          },
        },
        {
          id: "edit-folder",
          label: t.contextMenu.editFolder,
          icon: <Edit3 size={13} />,
          dividerAfter: true,
          onClick: () => onOpenFolderModal(f),
        },
        {
          id: "delete-folder",
          label: t.contextMenu.deleteFolder,
          icon: <Trash2 size={13} />,
          danger: true,
          onClick: () => onDeleteFolder(f),
        },
      ];
    }

    const n = ctxMenu.note;
    if (n.isTrashed) {
      return [
        {
          id: "restore",
          label: t.contextMenu.restore,
          icon: <RotateCcw size={13} />,
          onClick: () => onRestoreNote(n.id),
        },
        {
          id: "delete-perm",
          label: t.contextMenu.deletePerm,
          icon: <Trash2 size={13} />,
          danger: true,
          onClick: () => onDeletePermanent(n.id),
        },
      ];
    }

    return [
      {
        id: "open",
        label: t.contextMenu.openTab,
        icon: <ExternalLink size={13} />,
        onClick: () => onSelectNote(n.id),
      },
      {
        id: "rename",
        label: t.contextMenu.rename,
        icon: <Pencil size={13} />,
        shortcut: "F2",
        onClick: () =>
          startInlineRename(
            n,
            ctxMenu.kind === "note" ? ctxMenu.scope : "tree",
          ),
      },
      {
        id: "pin",
        label: n.isPinned ? t.contextMenu.unpin : t.contextMenu.pin,
        icon: <Pin size={13} className={n.isPinned ? "rotate-45" : ""} />,
        onClick: () => onTogglePin(n.id),
      },
      {
        id: "duplicate",
        label: t.contextMenu.duplicate,
        icon: <Copy size={13} />,
        onClick: () => onDuplicateNote(n.id),
      },
      {
        id: "copy-content",
        label: t.contextMenu.copyContent,
        icon: <Copy size={13} />,
        disabled: n.isLocked && !n.isSessionUnlocked,
        onClick: () => onCopyNoteContent(n.id),
      },
      {
        id: "readonly",
        label: n.isReadOnly
          ? t.contextMenu.setEditable
          : t.contextMenu.setReadOnly,
        icon: n.isReadOnly ? <Unlock size={13} /> : <Lock size={13} />,
        dividerAfter: true,
        onClick: () => onToggleReadOnly(n.id),
      },
      {
        id: "move",
        label: t.contextMenu.moveToFolder,
        icon: <FolderInput size={13} />,
        children: [
          {
            id: "move-none",
            label: t.app.noFolder,
            disabled: n.folderId === "",
            onClick: () => onMoveNoteToFolder(n.id, ""),
          },
          ...sortedFolders.map((f) => ({
            id: `move-${f.id}`,
            label: f.name,
            icon: (
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: f.color }}
              />
            ),
            disabled: n.folderId === f.id,
            onClick: () => onMoveNoteToFolder(n.id, f.id),
          })),
        ],
      },
      {
        id: "export",
        label:
          n.format === "markdown"
            ? t.contextMenu.exportMd
            : n.format === "raw"
              ? t.contextMenu.exportRaw
              : n.format === "html"
                ? t.contextMenu.exportHtml
                : n.format === "json"
                  ? t.contextMenu.exportJson
                  : t.contextMenu.exportTxt,
        icon: <Download size={13} />,
        dividerAfter: true,
        children: [
          {
            id: "exp-txt",
            label: t.contextMenu.exportTxt,
            onClick: () => onExportNote(n.id, "txt"),
          },
          {
            id: "exp-md",
            label: t.contextMenu.exportMd,
            onClick: () => onExportNote(n.id, "md"),
          },
          {
            id: "exp-raw",
            label: t.contextMenu.exportRaw,
            onClick: () => onExportNote(n.id, "raw"),
          },
          {
            id: "exp-json",
            label: t.contextMenu.exportJson,
            onClick: () => onExportNote(n.id, "json"),
          },
          {
            id: "exp-html",
            label: t.contextMenu.exportHtml,
            onClick: () => onExportNote(n.id, "html"),
          },
        ],
      },
      {
        id: "trash",
        label: t.contextMenu.moveToTrash,
        icon: <Trash2 size={13} />,
        danger: true,
        onClick: () => onTrashNote(n.id),
      },
    ];
  })();

  return (
    <div className="shrink-0 h-full flex select-none">
      {/* VS Code Activity Bar (~46px) */}
      <nav
        className="w-[46px] shrink-0 h-full border-r flex flex-col items-center justify-between py-1.5 z-10"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="w-full flex flex-col items-center gap-1">
          {topActivityItems.map((item) => {
            const isSelected = activeView === item.id;
            const showActive = isSelected && !collapsed;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleActivityClick(item.id)}
                title={item.label}
                className="relative w-full h-10 flex items-center justify-center cursor-pointer transition-colors hover:text-[var(--text-primary)]"
                style={{
                  color: showActive
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
                }}
              >
                {showActive && (
                  <span
                    className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                )}
                {item.icon}
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className="absolute bottom-1 right-1.5 min-w-[14px] h-[14px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center leading-none"
                    style={{
                      backgroundColor: showActive
                        ? "var(--accent)"
                        : "var(--bg-active)",
                      color: showActive ? "#ffffff" : "var(--text-secondary)",
                    }}
                  >
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div
          className="w-full flex flex-col items-center gap-1 pt-2 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={() => handleActivityClick("trash")}
            title={`${t.sidebar.activityTooltips.trash} (${trashedNotes.length})`}
            className="relative w-full h-10 flex items-center justify-center cursor-pointer transition-colors hover:text-[var(--text-primary)]"
            style={{
              color:
                activeView === "trash" && !collapsed
                  ? "var(--text-primary)"
                  : "var(--text-muted)",
            }}
          >
            {activeView === "trash" && !collapsed && (
              <span
                className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r"
                style={{ backgroundColor: "var(--accent)" }}
              />
            )}
            <Trash2 size={18} />
            {trashedNotes.length > 0 && (
              <span
                className="absolute bottom-1 right-1.5 min-w-[14px] h-[14px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center leading-none"
                style={{ backgroundColor: "#ef4444", color: "#ffffff" }}
              >
                {trashedNotes.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenBackupModal}
            title={t.sidebar.activityTooltips.backup}
            className="w-full h-10 flex items-center justify-center cursor-pointer transition-colors hover:text-[var(--text-primary)]"
            style={{ color: "var(--text-muted)" }}
          >
            <Database size={18} />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title={t.sidebar.activityTooltips.settings}
            className="w-full h-10 flex items-center justify-center cursor-pointer transition-colors hover:text-[var(--text-primary)]"
            style={{ color: "var(--text-muted)" }}
          >
            <Settings size={18} />
          </button>
        </div>
      </nav>

      {/* Collapsible Side Panel */}
      <aside
        className="relative shrink-0 h-full flex flex-col border-r transition-[width,opacity] duration-150 ease-out overflow-hidden"
        style={{
          width: collapsed ? 0 : width,
          opacity: collapsed ? 0 : 1,
          borderColor: collapsed ? "transparent" : "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        {/* Panel Header */}
        <div
          className="h-9 px-3 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span
            className="text-[11px] font-bold tracking-wider uppercase truncate"
            style={{ color: "var(--text-secondary)" }}
          >
            {t.sidebar.views[activeView]}
          </span>

          <div className="flex items-center gap-0.5">
            {activeView === "explorer" && (
              <>
                <button
                  type="button"
                  onClick={() => onCreateNote("")}
                  title={t.sidebar.actions.newNote}
                  className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <Plus size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFolderModal()}
                  title={t.sidebar.actions.newFolder}
                  className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <FolderPlus size={14} />
                </button>
                <button
                  type="button"
                  onClick={onSortAZ}
                  title={t.sidebar.actions.sortAZ}
                  className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <ArrowDownAZ size={14} />
                </button>
                <button
                  type="button"
                  onClick={collapseAllFolders}
                  title={t.sidebar.actions.collapseAllFolders}
                  className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <ChevronsDownUp size={13} />
                </button>
              </>
            )}

            {activeView === "locked" && lockedNotes.length > 0 && (
              <button
                type="button"
                onClick={onLockAllNotes}
                title={t.sidebar.actions.lockAllSessions}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                <LockKeyhole size={12} />
                <span>{t.sidebar.actions.lockAllSessions}</span>
              </button>
            )}

            {activeView === "drive" && (
              <>
                <button
                  type="button"
                  onClick={onSyncAllWatched}
                  title={t.sidebar.actions.syncAll}
                  className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <RefreshCw size={13} />
                </button>
                <button
                  type="button"
                  onClick={onAddWatchedFolder}
                  title={t.sidebar.actions.addWatch}
                  className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  <Plus size={14} />
                </button>
              </>
            )}

            {activeView === "trash" && trashedNotes.length > 0 && (
              <button
                type="button"
                onClick={onEmptyTrash}
                className="text-[11px] font-semibold text-red-500 hover:underline cursor-pointer"
              >
                {t.sidebar.actions.emptyTrash}
              </button>
            )}
          </div>
        </div>

        {/* Panel Body */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {/* EXPLORER TREE */}
          {activeView === "explorer" && (
            <div className="p-2 space-y-2">
              <div
                className="flex items-center gap-1.5 h-7 px-2 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-input)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Search size={12} style={{ color: "var(--text-muted)" }} />
                <input
                  type="text"
                  value={quickFilter}
                  onChange={(e) => setQuickFilter(e.target.value)}
                  placeholder={t.sidebar.filterPlaceholder}
                  className="w-full bg-transparent text-xs outline-none"
                  style={{ color: "var(--text-primary)" }}
                />
                {quickFilter && (
                  <button
                    type="button"
                    onClick={() => setQuickFilter("")}
                    className="cursor-pointer opacity-60 hover:opacity-100"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>

              {pinnedNotes.length > 0 && !quickFilter && (
                <div>
                  <button
                    type="button"
                    onClick={() => setPinnedSectionOpen((v) => !v)}
                    className="w-full flex items-center justify-between px-1 py-1 text-[10px] font-bold uppercase tracking-wider cursor-pointer hover:text-[var(--text-primary)]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span className="flex items-center gap-1">
                      {pinnedSectionOpen ? (
                        <ChevronDown size={12} />
                      ) : (
                        <ChevronRight size={12} />
                      )}
                      <span>{t.sidebar.pinnedSection}</span>
                    </span>
                    <span>{pinnedNotes.length}</span>
                  </button>
                  {pinnedSectionOpen && (
                    <div className="space-y-0.5 mt-0.5">
                      {pinnedNotes.map((n) =>
                        renderCompactNoteRow(n, false, "pinned"),
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-0.5">
                {sortedFolders.map((folder) => {
                  const isOpen = quickFilter
                    ? true
                    : (expandedFolders[folder.id] ?? false);
                  const fNotes = notesByFolder.map.get(folder.id) || [];
                  return (
                    <div key={folder.id}>
                      <div
                        onClick={() => toggleFolder(folder.id)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setCtxMenu({
                            kind: "folder",
                            x: e.clientX,
                            y: e.clientY,
                            folder,
                          });
                        }}
                        className="group flex items-center justify-between h-7 px-1.5 rounded-md text-xs cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isOpen ? (
                            <ChevronDown
                              size={13}
                              className="shrink-0 opacity-70"
                            />
                          ) : (
                            <ChevronRight
                              size={13}
                              className="shrink-0 opacity-70"
                            />
                          )}
                          {isOpen ? (
                            <FolderOpen
                              size={14}
                              className="shrink-0"
                              style={{ color: folder.color || "#dc2626" }}
                            />
                          ) : (
                            <FolderIcon
                              size={14}
                              className="shrink-0"
                              style={{ color: folder.color || "#dc2626" }}
                            />
                          )}
                          <span
                            className="truncate font-semibold"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {folder.name}
                          </span>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <span
                            className="text-[10px] group-hover:hidden pr-1"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {fNotes.length}
                          </span>
                          <div
                            className="hidden group-hover:flex items-center gap-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setExpandedFolders((prev) => ({
                                  ...prev,
                                  [folder.id]: true,
                                }));
                                onCreateNote(folder.id);
                              }}
                              title={t.sidebar.rowActions.newNoteInFolder}
                              className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <Plus size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenFolderModal(folder)}
                              title={t.sidebar.rowActions.editFolder}
                              className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <Edit3 size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteFolder(folder)}
                              title={t.sidebar.rowActions.deleteFolder}
                              className="p-0.5 rounded hover:bg-red-500/20 hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="space-y-0.5 mt-0.5">
                          {fNotes.length === 0 ? (
                            <div
                              className="pl-7 py-1 text-[11px] italic"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {t.sidebar.emptyFolder}
                            </div>
                          ) : (
                            fNotes.map((n) =>
                              renderCompactNoteRow(n, true, "tree"),
                            )
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {notesByFolder.uncategorized.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setUncategorizedOpen((v) => !v)}
                      className="w-full flex items-center justify-between h-7 px-1.5 rounded-md text-xs cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        {uncategorizedOpen ? (
                          <ChevronDown size={13} />
                        ) : (
                          <ChevronRight size={13} />
                        )}
                        <FolderIcon size={14} className="opacity-60" />
                        <span className="truncate font-semibold">
                          {t.sidebar.uncategorized}
                        </span>
                      </span>
                      <span
                        className="text-[10px] pr-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {notesByFolder.uncategorized.length}
                      </span>
                    </button>
                    {uncategorizedOpen && (
                      <div className="space-y-0.5 mt-0.5">
                        {notesByFolder.uncategorized.map((n) =>
                          renderCompactNoteRow(n, true, "tree"),
                        )}
                      </div>
                    )}
                  </div>
                )}

                {filteredNotes.length === 0 && (
                  <div
                    className="px-3 py-6 text-center text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {t.sidebar.emptyNotes}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SEARCH VIEW */}
          {activeView === "search" && (
            <div className="p-2.5 space-y-2.5">
              <div
                className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-input)",
                  borderColor: "var(--border-strong)",
                }}
              >
                <Search size={13} style={{ color: "var(--accent)" }} />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.sidebar.searchPlaceholder}
                  className="w-full bg-transparent text-xs outline-none"
                  style={{ color: "var(--text-primary)" }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="cursor-pointer opacity-60 hover:opacity-100"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {!searchQuery.trim() ? (
                <div
                  className="py-6 px-2 text-center text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t.sidebar.searchHint}
                </div>
              ) : searchLoading ? (
                <div
                  className="py-6 text-center text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t.sidebar.searching}
                </div>
              ) : searchResults.length === 0 ? (
                <div
                  className="py-6 text-center text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t.sidebar.searchEmpty}
                </div>
              ) : (
                <div className="space-y-1">
                  <div
                    className="px-1 text-[10px] font-semibold"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {t.sidebar.resultsFound(searchResults.length)}
                  </div>
                  {searchResults.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSelectNote(m.id)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setCtxMenu({
                          kind: "note",
                          scope: "list",
                          x: e.clientX,
                          y: e.clientY,
                          note: m,
                        });
                      }}
                      data-active={m.id === activeNoteId ? "true" : undefined}
                      data-elevated="true"
                      className="note-card-item w-full text-left p-2 rounded-lg border cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <NoteTypeIcon
                            format={m.format}
                            isLocked={m.isLocked}
                            isSessionUnlocked={m.isSessionUnlocked}
                            size={12}
                          />
                          <span className="note-row-title text-xs font-semibold truncate">
                            {m.title}
                          </span>
                        </span>
                        <span
                          className="text-[9px] uppercase px-1 rounded shrink-0"
                          style={{ color: "var(--accent)" }}
                        >
                          {m.matchField === "content"
                            ? t.sidebar.matchContent
                            : m.matchField === "tags"
                              ? t.sidebar.matchTag
                              : t.sidebar.matchTitle}
                        </span>
                      </div>
                      <p
                        className="text-[11px] line-clamp-2 mt-0.5"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {m.matchExcerpt}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PINNED VIEW */}
          {activeView === "pinned" && (
            <div className="p-2 space-y-0.5">
              {pinnedNotes.length === 0 ? (
                <div
                  className="py-8 px-3 text-center text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t.sidebar.noPinned}
                </div>
              ) : (
                pinnedNotes.map((n) => renderCompactNoteRow(n, false, "pinned"))
              )}
            </div>
          )}

          {/* TAGS VIEW */}
          {activeView === "tags" && (
            <div className="p-2.5 space-y-3">
              {allTags.length === 0 ? (
                <div
                  className="py-8 text-center text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t.sidebar.noTags}
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {allTags.map(({ tag, count }) => {
                      const active =
                        selectedTag.toLowerCase() === tag.toLowerCase();
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setSelectedTag(active ? "" : tag)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] border cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-elevated)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          <Hash size={10} />
                          <span>{tag}</span>
                          <span className="opacity-65">{count}</span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedTag && (
                    <div
                      className="pt-2 border-t space-y-0.5"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div
                        className="px-1 pb-1 text-[10px] font-bold uppercase"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {t.sidebar.tagNotesHeading(
                          selectedTag,
                          tagNotes.length,
                        )}
                      </div>
                      {tagNotes.map((n) =>
                        renderCompactNoteRow(n, false, "list"),
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* LOCKED VAULT VIEW */}
          {activeView === "locked" && (
            <div className="p-2 space-y-1">
              {lockedNotes.length === 0 ? (
                <div
                  className="py-8 px-3 text-center text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t.sidebar.noLocked}
                </div>
              ) : (
                lockedNotes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onSelectNote(n.id)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setCtxMenu({
                        kind: "note",
                        scope: "list",
                        x: e.clientX,
                        y: e.clientY,
                        note: n,
                      });
                    }}
                    data-active={n.id === activeNoteId ? "true" : undefined}
                    className="note-card-item w-full text-left px-2.5 py-2 rounded-lg border cursor-pointer transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Lock
                        size={13}
                        className="shrink-0"
                        style={{
                          color: n.isSessionUnlocked ? "#10b981" : "#f59e0b",
                        }}
                      />
                      <span className="note-row-title text-xs font-medium truncate">
                        {n.title}
                      </span>
                    </div>
                    <span
                      className="text-[10px] px-1.5 py-0.5 rounded shrink-0"
                      style={{
                        backgroundColor: n.isSessionUnlocked
                          ? "rgba(16,185,129,0.15)"
                          : "rgba(245,158,11,0.15)",
                        color: n.isSessionUnlocked ? "#10b981" : "#f59e0b",
                      }}
                    >
                      {n.isSessionUnlocked
                        ? t.sidebar.statusUnlocked
                        : t.sidebar.statusLocked}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          {/* WATCHED DRIVE FOLDERS VIEW */}
          {activeView === "drive" && (
            <div className="p-2.5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onImportFiles}
                  className="flex items-center justify-center gap-1.5 h-8 px-2 rounded-lg border font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Upload size={13} style={{ color: "var(--accent)" }} />
                  <span>{t.sidebar.actions.importFiles}</span>
                </button>
                <button
                  type="button"
                  onClick={onImportFolder}
                  className="flex items-center justify-center gap-1.5 h-8 px-2 rounded-lg border font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <FolderUp size={13} style={{ color: "var(--accent)" }} />
                  <span>{t.sidebar.actions.importFolder}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onAddWatchedFolder}
                className="w-full flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg font-semibold text-white cursor-pointer hover:opacity-90"
                style={{ backgroundColor: "var(--accent)" }}
              >
                <FolderSync size={14} />
                <span>{t.sidebar.actions.watchDriveBtn}</span>
              </button>

              {watchedFolders.length === 0 ? (
                <div
                  className="p-4 text-center rounded-xl border border-dashed text-[11px]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  {t.sidebar.noWatched}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {watchedFolders.map((wf) => (
                    <div
                      key={wf.id}
                      className="p-2.5 rounded-xl border space-y-1"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold truncate">
                          {wf.folderName || "Folder"}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSyncWatchedFolder(wf.id)}
                          title={t.sidebar.actions.syncNow}
                          className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
                        >
                          <RefreshCw size={12} />
                        </button>
                      </div>
                      <div
                        className="text-[10px] font-mono truncate"
                        title={wf.path}
                        style={{ color: "var(--text-muted)" }}
                      >
                        {wf.path}
                      </div>
                      <div
                        className="text-[10px]"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {t.sidebar.lastSync}:{" "}
                        {wf.lastSyncedAt
                          ? formatRelativeTimeLocalized(wf.lastSyncedAt, lang)
                          : t.sidebar.neverSynced}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TRASH VIEW */}
          {activeView === "trash" && (
            <div className="p-2 space-y-1">
              {trashedNotes.length === 0 ? (
                <div
                  className="py-8 px-3 text-center text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t.sidebar.emptyTrashState}
                </div>
              ) : (
                trashedNotes.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => onSelectNote(n.id)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setCtxMenu({
                        kind: "note",
                        scope: "list",
                        x: e.clientX,
                        y: e.clientY,
                        note: n,
                      });
                    }}
                    data-active={n.id === activeNoteId ? "true" : undefined}
                    className="note-card-item group p-2 rounded-lg border cursor-pointer transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="note-row-title text-xs font-medium truncate">
                        {n.title || t.app.untitled}
                      </div>
                      <div
                        className="text-[10px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {t.sidebar.deletedAgo(
                          formatRelativeTimeLocalized(
                            n.trashedAt || n.updatedAt,
                            lang,
                          ),
                        )}
                      </div>
                    </div>
                    <div
                      className="flex items-center gap-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onRestoreNote(n.id)}
                        title={t.sidebar.rowActions.restore}
                        className="p-1 rounded hover:bg-emerald-500/20 hover:text-emerald-500 cursor-pointer"
                      >
                        <RotateCcw size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePermanent(n.id)}
                        title={t.sidebar.rowActions.deletePerm}
                        className="p-1 rounded hover:bg-red-500/20 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Resize Handle */}
        {!collapsed && (
          <div
            onMouseDown={onResizeStart}
            title={t.sidebar.resizeTooltip}
            className="absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-[var(--accent)] transition-colors opacity-40 hover:opacity-100"
          />
        )}
      </aside>

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          items={contextMenuItems}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </div>
  );
};
