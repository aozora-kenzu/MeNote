import React, { useState, useRef, useEffect } from 'react';
import {
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  X,
  Search,
  Upload,
  FolderUp,
  FolderSync,
  Pin,
  Sun,
  Moon,
  Monitor,
  Settings,
  Minus,
  Square,
  Maximize2,
  ChevronDown,
  ShieldAlert,
  Database,
  Pencil,
  Copy,
  XCircle,
  Languages,
} from 'lucide-react';
import brandLogo from '../assets/brand.png';
import type { NoteSummary } from '../types';
import { getMessages, type Lang } from '../i18n';
import { NoteTypeIcon } from './NoteIcon';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';

interface TitleBarProps {
  lang: Lang;
  onToggleLanguage: () => void;
  sidebarCollapsed: boolean;
  zenMode: boolean;
  onToggleSidebar: () => void;
  onToggleZen: () => void;
  tabs: NoteSummary[];
  activeTabId: string;
  dirtyNoteIds: Set<string>;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onCloseOtherTabs: (keepId: string) => void;
  onCloseAllTabs: () => void;
  onRenameNoteRequest: (note: NoteSummary) => void;
  onDuplicateNote: (id: string) => void;
  onCreateNote: () => void;
  onOpenCommandPalette: () => void;
  onImportFiles: () => void;
  onImportFolder: () => void;
  onAddWatchedFolder: () => void;
  onOpenBackupModal: () => void;
  alwaysOnTop: boolean;
  onToggleAlwaysOnTop: () => void;
  theme: string;
  onCycleTheme: () => void;
  appLockEnabled: boolean;
  onLockApp: () => void;
  onOpenSettings: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onCloseWindow: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  lang,
  onToggleLanguage,
  sidebarCollapsed,
  zenMode,
  onToggleSidebar,
  onToggleZen,
  tabs,
  activeTabId,
  dirtyNoteIds,
  onSelectTab,
  onCloseTab,
  onCloseOtherTabs,
  onCloseAllTabs,
  onRenameNoteRequest,
  onDuplicateNote,
  onCreateNote,
  onOpenCommandPalette,
  onImportFiles,
  onImportFolder,
  onAddWatchedFolder,
  onOpenBackupModal,
  alwaysOnTop,
  onToggleAlwaysOnTop,
  theme,
  onCycleTheme,
  appLockEnabled,
  onLockApp,
  onOpenSettings,
  onMinimize,
  onToggleMaximize,
  onCloseWindow,
}) => {
  const t = getMessages(lang);
  const [importMenuOpen, setImportMenuOpen] = useState(false);
  const [tabCtxMenu, setTabCtxMenu] = useState<{
    x: number;
    y: number;
    tab: NoteSummary;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setImportMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
  }, []);

  const themeIcon =
    theme === 'dark' ? <Moon size={15} /> : theme === 'light' ? <Sun size={15} /> : <Monitor size={15} />;
  const themeLabel =
    theme === 'dark'
      ? t.titleBar.themeDark
      : theme === 'light'
      ? t.titleBar.themeLight
      : t.titleBar.themeSystem;

  const tabMenuItems: ContextMenuItem[] = tabCtxMenu
    ? [
        {
          id: 'rename',
          label: t.contextMenu.rename,
          icon: <Pencil size={13} />,
          onClick: () => onRenameNoteRequest(tabCtxMenu.tab),
        },
        {
          id: 'duplicate',
          label: t.contextMenu.duplicate,
          icon: <Copy size={13} />,
          dividerAfter: true,
          onClick: () => onDuplicateNote(tabCtxMenu.tab.id),
        },
        {
          id: 'close',
          label: t.contextMenu.closeTab,
          icon: <X size={13} />,
          shortcut: 'Ctrl+W',
          onClick: () => onCloseTab(tabCtxMenu.tab.id),
        },
        {
          id: 'close-others',
          label: t.contextMenu.closeOtherTabs,
          disabled: tabs.length <= 1,
          onClick: () => onCloseOtherTabs(tabCtxMenu.tab.id),
        },
        {
          id: 'close-all',
          label: t.contextMenu.closeAllTabs,
          icon: <XCircle size={13} />,
          onClick: () => onCloseAllTabs(),
        },
      ]
    : [];

  return (
    <header
      className="h-11 shrink-0 flex items-center justify-between border-b select-none wails-drag px-2 gap-1.5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest('.wails-nodrag')) return;
        onToggleMaximize();
      }}
    >
      {/* Left: Sidebar Toggle + Draggable Brand */}
      <div className="flex items-center gap-1.5 shrink-0 wails-drag">
        <button
          type="button"
          onClick={onToggleSidebar}
          title={sidebarCollapsed ? t.titleBar.showSidebar : t.titleBar.collapseSidebar}
          className="p-1.5 rounded-lg transition-colors cursor-pointer wails-nodrag"
          style={{
            color: sidebarCollapsed ? 'var(--accent)' : 'var(--text-secondary)',
            backgroundColor: sidebarCollapsed ? 'var(--accent-soft)' : 'transparent',
          }}
        >
          {sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>

        <div
          className="flex items-center gap-2 pr-2 border-r wails-drag cursor-grab active:cursor-grabbing"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <img
            src={brandLogo}
            alt="MeNote Logo"
            className="w-6 h-6 rounded-md object-contain pointer-events-none"
            draggable={false}
          />
          <span
            className="font-bold text-sm tracking-tight pointer-events-none"
            style={{ color: 'var(--text-primary)' }}
          >
            MeNote
          </span>
        </div>
      </div>

      {/* Center: Multi-Tab Strip + Draggable Empty Space */}
      <div className="flex-1 min-w-0 h-full flex items-center gap-1 overflow-x-auto no-scrollbar wails-drag">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const isDirty = dirtyNoteIds.has(tab.id);
          return (
            <div
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                setTabCtxMenu({ x: e.clientX, y: e.clientY, tab });
              }}
              onMouseDown={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              title={tab.title}
              data-active={isActive ? 'true' : undefined}
              className="note-tab-item group flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium cursor-pointer transition-all shrink-0 max-w-[180px] border wails-nodrag"
            >
              <NoteTypeIcon
                format={tab.format}
                isLocked={tab.isLocked}
                isSessionUnlocked={tab.isSessionUnlocked}
                size={12}
              />
              <span className="note-row-title truncate">{tab.title || t.app.untitled}</span>
              {isDirty && (
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--accent)' }}
                  title={t.titleBar.unsaved}
                />
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.id);
                }}
                className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 opacity-60 group-hover:opacity-100 transition-opacity cursor-pointer"
                title={t.titleBar.closeTab}
              >
                <X size={12} />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={onCreateNote}
          title={t.titleBar.newNote}
          className="p-1.5 rounded-lg shrink-0 transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 wails-nodrag"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Plus size={15} />
        </button>

        {/* Explicit empty drag zone */}
        <div className="flex-1 h-full min-w-[28px] wails-drag" title={t.titleBar.dragHint} />
      </div>

      {/* Right: Quick Tools & Window Controls */}
      <div className="flex items-center gap-1 shrink-0 wails-nodrag">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          title={t.titleBar.searchTooltip}
          className="hidden sm:flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs border transition-colors cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <Search size={13} />
          <span>{t.titleBar.searchShort}</span>
          <kbd
            className="text-[10px] px-1 py-0.2 rounded border"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            Ctrl+K
          </kbd>
        </button>

        {/* Import Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setImportMenuOpen((v) => !v)}
            title={t.titleBar.importTooltip}
            className="flex items-center gap-1 h-7 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Upload size={14} />
            <span className="hidden md:inline">{t.titleBar.importLabel}</span>
            <ChevronDown size={12} />
          </button>

          {importMenuOpen && (
            <div
              className="absolute right-0 mt-1.5 w-64 rounded-xl border p-1.5 z-50"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                boxShadow: 'var(--shadow-lg)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setImportMenuOpen(false);
                  onImportFiles();
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Upload size={14} style={{ color: 'var(--accent)' }} />
                <div>
                  <div className="font-medium">{t.titleBar.importFiles}</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {t.titleBar.importFilesDesc}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportMenuOpen(false);
                  onImportFolder();
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              >
                <FolderUp size={14} style={{ color: 'var(--accent)' }} />
                <div>
                  <div className="font-medium">{t.titleBar.importFolder}</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {t.titleBar.importFolderDesc}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportMenuOpen(false);
                  onAddWatchedFolder();
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              >
                <FolderSync size={14} style={{ color: 'var(--accent)' }} />
                <div>
                  <div className="font-medium">{t.titleBar.watchFolder}</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {t.titleBar.watchFolderDesc}
                  </div>
                </div>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenBackupModal}
          title={t.titleBar.backupTooltip}
          className="flex items-center gap-1 h-7 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Database size={14} />
          <span className="hidden lg:inline">{t.titleBar.backupLabel}</span>
        </button>

        {/* Language Quick Switcher */}
        <button
          type="button"
          onClick={onToggleLanguage}
          title={t.titleBar.switchLangTooltip}
          className="flex items-center gap-1 h-7 px-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
          style={{
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <Languages size={12} />
          <span>{lang.toUpperCase()}</span>
        </button>

        <button
          type="button"
          onClick={onToggleZen}
          title={zenMode ? t.titleBar.zenExit : t.titleBar.zenEnter}
          className="p-1.5 rounded-lg transition-colors cursor-pointer"
          style={{
            color: zenMode ? 'var(--accent)' : 'var(--text-secondary)',
            backgroundColor: zenMode ? 'var(--accent-soft)' : 'transparent',
          }}
        >
          <Maximize2 size={14} />
        </button>

        <button
          type="button"
          onClick={onToggleAlwaysOnTop}
          title={alwaysOnTop ? t.titleBar.unpinTop : t.titleBar.pinTop}
          className="p-1.5 rounded-lg transition-colors cursor-pointer"
          style={{
            color: alwaysOnTop ? 'var(--accent)' : 'var(--text-secondary)',
            backgroundColor: alwaysOnTop ? 'var(--accent-soft)' : 'transparent',
          }}
        >
          <Pin size={14} className={alwaysOnTop ? 'rotate-45' : ''} />
        </button>

        <button
          type="button"
          onClick={onCycleTheme}
          title={themeLabel}
          className="p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
          style={{ color: 'var(--text-secondary)' }}
        >
          {themeIcon}
        </button>

        {appLockEnabled && (
          <button
            type="button"
            onClick={onLockApp}
            title={t.titleBar.lockApp}
            className="p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
            style={{ color: 'var(--accent)' }}
          >
            <ShieldAlert size={15} />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSettings}
          title={t.titleBar.settingsTooltip}
          className="p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Settings size={15} />
        </button>

        {/* Window Controls */}
        <div
          className="flex items-center pl-1 ml-1 border-l"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onMinimize}
            title={t.titleBar.minimize}
            className="p-1.5 rounded-md transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            onClick={onToggleMaximize}
            title={t.titleBar.maximize}
            className="p-1.5 rounded-md transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Square size={12} />
          </button>
          <button
            type="button"
            onClick={onCloseWindow}
            title={t.titleBar.close}
            className="p-1.5 rounded-md transition-colors cursor-pointer hover:bg-red-600 hover:text-white"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {tabCtxMenu && (
        <ContextMenu
          x={tabCtxMenu.x}
          y={tabCtxMenu.y}
          items={tabMenuItems}
          onClose={() => setTabCtxMenu(null)}
        />
      )}
    </header>
  );
};
