import React, { useEffect, useState, useRef } from 'react';
import {
  Search,
  Plus,
  PanelLeft,
  Sun,
  Upload,
  Archive,
  Database,
  X,
} from 'lucide-react';
import type { SearchMatch } from '../types';
import { formatRelativeTimeLocalized, getMessages, type Lang } from '../i18n';
import { NoteTypeIcon } from './NoteIcon';

interface CommandPaletteProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  searchFn: (q: string) => Promise<SearchMatch[]>;
  onSelectNote: (id: string) => void;
  onCreateNote: () => void;
  onToggleSidebar: () => void;
  onCycleTheme: () => void;
  onImportFiles: () => void;
  onExportAllZip: () => void;
  onBackupNow: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  lang,
  open,
  onClose,
  searchFn,
  onSelectNote,
  onCreateNote,
  onToggleSidebar,
  onCycleTheme,
  onImportFiles,
  onExportAllZip,
  onBackupNow,
}) => {
  const t = getMessages(lang);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchMatch[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setResults([]);
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (!q) {
      setResults([]);
      setSelectedIndex(0);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchFn(q);
        setResults(res || []);
        setSelectedIndex(0);
      } finally {
        setLoading(false);
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [query, open, searchFn]);

  if (!open) return null;

  const quickActions = [
    { id: 'new', label: t.cmdPalette.actions.newNote, shortcut: 'Ctrl+N', icon: <Plus size={14} />, run: onCreateNote },
    { id: 'sidebar', label: t.cmdPalette.actions.toggleSidebar, shortcut: 'Ctrl+B', icon: <PanelLeft size={14} />, run: onToggleSidebar },
    { id: 'theme', label: t.cmdPalette.actions.cycleTheme, shortcut: '', icon: <Sun size={14} />, run: onCycleTheme },
    { id: 'import', label: t.cmdPalette.actions.importFiles, shortcut: '', icon: <Upload size={14} />, run: onImportFiles },
    { id: 'backup', label: t.cmdPalette.actions.backupRestore, shortcut: '', icon: <Database size={14} />, run: onBackupNow },
    { id: 'zip', label: t.cmdPalette.actions.exportZip, shortcut: '', icon: <Archive size={14} />, run: onExportAllZip },
  ];

  const isSearching = query.trim().length > 0;
  const itemCount = isSearching ? results.length : quickActions.length;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (itemCount > 0) setSelectedIndex((i) => (i + 1) % itemCount);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (itemCount > 0) setSelectedIndex((i) => (i - 1 + itemCount) % itemCount);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isSearching && results[selectedIndex]) {
        onSelectNote(results[selectedIndex].id);
        onClose();
      } else if (!isSearching && quickActions[selectedIndex]) {
        quickActions[selectedIndex].run();
        onClose();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-xl rounded-2xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-lg)',
        }}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 px-4 h-12 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <Search size={16} style={{ color: 'var(--accent)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.cmdPalette.placeholder}
            className="flex-1 bg-transparent text-sm outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 space-y-1">
          {!isSearching ? (
            <>
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                {t.cmdPalette.quickActionsTitle}
              </div>
              {quickActions.map((act, idx) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => {
                    act.run();
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition-colors"
                  style={{
                    backgroundColor: selectedIndex === idx ? 'var(--accent-soft)' : 'transparent',
                    color: selectedIndex === idx ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  <span className="flex items-center gap-2.5 font-medium">
                    {act.icon}
                    <span>{act.label}</span>
                  </span>
                  {act.shortcut && (
                    <kbd
                      className="text-[10px] px-1.5 py-0.5 rounded border"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                    >
                      {act.shortcut}
                    </kbd>
                  )}
                </button>
              ))}
            </>
          ) : loading ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              {t.cmdPalette.searching}
            </div>
          ) : results.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              {t.cmdPalette.notFound(query)}
            </div>
          ) : (
            results.map((m, idx) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onSelectNote(m.id);
                  onClose();
                }}
                data-active={selectedIndex === idx ? 'true' : undefined}
                className="note-row-item w-full text-left px-3 py-2.5 rounded-xl cursor-pointer transition-colors space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <NoteTypeIcon format={m.format} isLocked={m.isLocked} isSessionUnlocked={m.isSessionUnlocked} size={13} />
                    <span className="note-row-title text-xs font-semibold truncate">
                      {m.title}
                    </span>
                  </div>
                  <span className="text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {m.matchField === 'content'
                      ? t.cmdPalette.matchContent
                      : m.matchField === 'tags'
                      ? t.cmdPalette.matchTag
                      : t.cmdPalette.matchTitle}{' '}
                    • {formatRelativeTimeLocalized(m.updatedAt, lang)}
                  </span>
                </div>
                <p className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                  {m.matchExcerpt}
                </p>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
