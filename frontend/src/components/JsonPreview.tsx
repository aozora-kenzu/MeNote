import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  ChevronDown,
  AlertCircle,
  CheckCircle2,
  Copy,
  Braces,
  Code2,
} from 'lucide-react';
import { renderHighlightedCodeHTML } from '../utils/format';
import { getMessages, type Lang } from '../i18n';

interface JsonPreviewProps {
  lang: Lang;
  content: string;
  codeFontFamily: string;
  onShowToast: (type: 'info' | 'success' | 'error', msg: string) => void;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  onScroll?: (e: React.UIEvent<HTMLDivElement>) => void;
}

export const JsonPreview: React.FC<JsonPreviewProps> = ({
  lang,
  content,
  codeFontFamily,
  onShowToast,
  scrollContainerRef,
  onScroll,
}) => {
  const t = getMessages(lang);
  const [viewMode, setViewMode] = useState<'tree' | 'formatted'>('tree');
  const [expandAllKey, setExpandAllKey] = useState(0);
  const [expandMode, setExpandMode] = useState<'auto' | 'all' | 'none'>('auto');

  const parsed = useMemo(() => {
    const trimmed = content.trim();
    if (!trimmed) {
      return { empty: true as const, valid: true as const, data: null as unknown, error: '' };
    }
    try {
      const data = JSON.parse(trimmed);
      return { empty: false as const, valid: true as const, data, error: '' };
    } catch (err: any) {
      return {
        empty: false as const,
        valid: false as const,
        data: null as unknown,
        error: String(err?.message || 'Invalid JSON'),
      };
    }
  }, [content]);

  const highlightedFormatted = useMemo(() => {
    if (!parsed.valid || parsed.empty) return '';
    const pretty = JSON.stringify(parsed.data, null, 2);
    return renderHighlightedCodeHTML(pretty, 'json', t.editor.codeCopy, 'json');
  }, [parsed, t.editor.codeCopy]);

  return (
    <div className="w-full h-full flex flex-col" style={{ backgroundColor: 'var(--bg-surface)' }}>
      {/* Header Preview JSON */}
      <div
        className="px-4 py-2 border-b flex items-center justify-between gap-2 shrink-0 text-xs"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {parsed.empty ? (
            <span style={{ color: 'var(--text-muted)' }}>{t.editor.jsonEmpty}</span>
          ) : parsed.valid ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-500">
              <CheckCircle2 size={13} />
              <span>{t.editor.jsonValid}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-medium text-red-500 truncate">
              <AlertCircle size={13} className="shrink-0" />
              <span className="truncate">{t.editor.jsonInvalid}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {parsed.valid && !parsed.empty && viewMode === 'tree' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setExpandMode('all');
                  setExpandAllKey((k) => k + 1);
                }}
                className="px-2 py-1 rounded border text-[11px] cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                {t.editor.jsonExpandAll}
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpandMode('none');
                  setExpandAllKey((k) => k + 1);
                }}
                className="px-2 py-1 rounded border text-[11px] cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                {t.editor.jsonCollapseAll}
              </button>
            </>
          )}
          <div
            className="flex items-center p-0.5 rounded-lg border text-[11px]"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className="flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer"
              style={{
                backgroundColor: viewMode === 'tree' ? 'var(--bg-elevated)' : 'transparent',
                color: viewMode === 'tree' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <Braces size={11} />
              <span>{t.editor.jsonTreeTab}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('formatted')}
              className="flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer"
              style={{
                backgroundColor: viewMode === 'formatted' ? 'var(--bg-elevated)' : 'transparent',
                color: viewMode === 'formatted' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <Code2 size={11} />
              <span>{t.editor.jsonRawTab}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Konten Preview JSON */}
      <div
        ref={scrollContainerRef}
        onScroll={onScroll}
        className="flex-1 overflow-auto p-4"
        style={{ fontFamily: codeFontFamily, fontSize: '13px' }}
      >
        {parsed.empty ? (
          <div className="h-full flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
            {t.editor.placeholderJson}
          </div>
        ) : !parsed.valid ? (
          <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 text-xs space-y-1.5">
            <div className="font-bold flex items-center gap-1.5">
              <AlertCircle size={14} />
              <span>{t.editor.jsonInvalid}</span>
            </div>
            <pre className="whitespace-pre-wrap font-mono text-[12px] opacity-90">{parsed.error}</pre>
          </div>
        ) : viewMode === 'formatted' ? (
          <div
            className="md-preview"
            onClick={async (e) => {
              const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.code-copy-btn');
              if (!btn) return;
              const raw = decodeURIComponent(btn.getAttribute('data-copy-code') || '');
              try {
                await navigator.clipboard.writeText(raw);
                btn.textContent = t.editor.codeCopied;
                setTimeout(() => {
                  btn.textContent = t.editor.codeCopy;
                }, 1400);
              } catch {
                onShowToast('error', t.toasts.copyFailed);
              }
            }}
            dangerouslySetInnerHTML={{ __html: highlightedFormatted }}
          />
        ) : (
          <JsonTreeNode
            key={expandAllKey}
            name={null}
            value={parsed.data}
            depth={0}
            expandMode={expandMode}
            onCopyValue={async (valStr) => {
              try {
                await navigator.clipboard.writeText(valStr);
                onShowToast('success', t.toasts.copiedAll);
              } catch {
                onShowToast('error', t.toasts.copyFailed);
              }
            }}
          />
        )}
      </div>
    </div>
  );
};

const JsonTreeNode: React.FC<{
  name: string | number | null;
  value: unknown;
  depth: number;
  expandMode: 'auto' | 'all' | 'none';
  onCopyValue: (val: string) => void;
}> = ({ name, value, depth, expandMode, onCopyValue }) => {
  const [expanded, setExpanded] = useState(
    expandMode === 'all' ? true : expandMode === 'none' ? false : depth < 2
  );
  const isArray = Array.isArray(value);
  const isObject = value !== null && typeof value === 'object';

  const copyRaw = () => {
    const str = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
    onCopyValue(str);
  };

  if (!isObject) {
    let valColor = 'var(--text-primary)';
    let rendered = String(value);
    if (typeof value === 'string') {
      valColor = '#10b981';
      rendered = `"${value}"`;
    } else if (typeof value === 'number') {
      valColor = '#f59e0b';
    } else if (typeof value === 'boolean') {
      valColor = '#3b82f6';
    } else if (value === null) {
      valColor = '#94a3b8';
      rendered = 'null';
    }

    return (
      <div className="group flex items-start gap-1.5 py-0.5 leading-relaxed hover:bg-black/5 dark:hover:bg-white/5 rounded px-1">
        <span className="w-3.5 shrink-0" />
        {name !== null && (
          <span className="font-semibold shrink-0" style={{ color: '#c084fc' }}>
            {typeof name === 'number' ? `[${name}]` : `"${name}"`}
            <span style={{ color: 'var(--text-muted)' }}>: </span>
          </span>
        )}
        <span className="break-all" style={{ color: valColor }}>
          {rendered}
        </span>
        <button
          type="button"
          onClick={copyRaw}
          className="ml-auto opacity-0 group-hover:opacity-70 hover:!opacity-100 p-0.5 rounded cursor-pointer shrink-0"
          title="Copy"
        >
          <Copy size={11} />
        </button>
      </div>
    );
  }

  const entries = isArray
    ? (value as unknown[]).map((v, idx) => [idx, v] as const)
    : Object.entries(value as Record<string, unknown>);
  const count = entries.length;
  const openBracket = isArray ? '[' : '{';
  const closeBracket = isArray ? ']' : '}';

  return (
    <div className="leading-relaxed">
      <div className="group flex items-center gap-1 py-0.5 hover:bg-black/5 dark:hover:bg-white/5 rounded px-1">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-3.5 h-4 flex items-center justify-center cursor-pointer shrink-0"
          style={{ color: 'var(--text-muted)' }}
        >
          {count > 0 ? (
            expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />
          ) : null}
        </button>
        {name !== null && (
          <span className="font-semibold" style={{ color: '#c084fc' }}>
            {typeof name === 'number' ? `[${name}]` : `"${name}"`}
            <span style={{ color: 'var(--text-muted)' }}>: </span>
          </span>
        )}
        <span style={{ color: 'var(--text-secondary)' }}>
          {openBracket}
          {!expanded && (
            <span className="mx-1 text-[11px] px-1.5 py-0.2 rounded" style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
              {count} {isArray ? 'items' : 'keys'}
            </span>
          )}
          {(!expanded || count === 0) && closeBracket}
        </span>
        <button
          type="button"
          onClick={copyRaw}
          className="ml-auto opacity-0 group-hover:opacity-70 hover:!opacity-100 p-0.5 rounded cursor-pointer shrink-0"
          title="Copy"
        >
          <Copy size={11} />
        </button>
      </div>

      {expanded && count > 0 && (
        <div className="pl-4 ml-1.5 border-l" style={{ borderColor: 'var(--border-subtle)' }}>
          {entries.map(([k, v]) => (
            <JsonTreeNode
              key={String(k)}
              name={k}
              value={v}
              depth={depth + 1}
              expandMode={expandMode}
              onCopyValue={onCopyValue}
            />
          ))}
          <div className="pl-1" style={{ color: 'var(--text-secondary)' }}>
            {closeBracket}
          </div>
        </div>
      )}
    </div>
  );
};
