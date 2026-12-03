import React, { useState } from 'react';
import { History, X, Plus, RotateCcw } from 'lucide-react';
import type { NoteVersion } from '../types';
import { formatFullDateTimeLocalized, getMessages, type Lang } from '../i18n';

interface VersionDrawerProps {
  lang: Lang;
  open: boolean;
  versions: NoteVersion[];
  onClose: () => void;
  onCreateSnapshot: () => void;
  onRestoreVersion: (versionId: string) => void;
}

export const VersionDrawer: React.FC<VersionDrawerProps> = ({
  lang,
  open,
  versions,
  onClose,
  onCreateSnapshot,
  onRestoreVersion,
}) => {
  const t = getMessages(lang);
  const [previewId, setPreviewId] = useState<string>('');

  if (!open) return null;

  const selected = versions.find((v) => v.id === previewId) || versions[0] || null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl h-full border-l flex flex-col"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-2">
            <History size={16} style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold">{t.versions.title}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCreateSnapshot}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-white cursor-pointer hover:opacity-90"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Plus size={13} />
              <span>{t.versions.saveSnapshotBtn}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex">
          <div className="w-56 border-r overflow-y-auto p-2 space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
            {versions.length === 0 ? (
              <div className="p-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                {t.versions.emptyList}
              </div>
            ) : (
              versions.map((v) => {
                const active = selected?.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setPreviewId(v.id)}
                    className="w-full text-left p-2.5 rounded-xl border cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      borderColor: active ? 'var(--accent)' : 'transparent',
                    }}
                  >
                    <div className="text-xs font-semibold truncate">{v.title}</div>
                    <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {formatFullDateTimeLocalized(v.createdAt, lang)}
                    </div>
                    <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      {v.content.length} {t.versions.chars}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex-1 min-w-0 flex flex-col p-4">
            {selected ? (
              <>
                <div className="flex items-center justify-between mb-3 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <div className="text-sm font-bold">{selected.title}</div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {t.versions.savedAt(formatFullDateTimeLocalized(selected.createdAt, lang))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRestoreVersion(selected.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer hover:opacity-90"
                    style={{ backgroundColor: '#10b981' }}
                  >
                    <RotateCcw size={13} />
                    <span>{t.versions.restoreBtn}</span>
                  </button>
                </div>
                <pre
                  className="flex-1 overflow-y-auto p-3 rounded-xl border text-xs whitespace-pre-wrap font-editor-mono"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {selected.content}
                </pre>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
                {t.versions.emptyPreview}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
