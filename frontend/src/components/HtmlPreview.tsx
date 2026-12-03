import React, { useEffect, useMemo, useState } from 'react';
import { Globe, Sun, Moon, ShieldCheck } from 'lucide-react';
import { getMessages, type Lang } from '../i18n';

interface HtmlPreviewProps {
  lang: Lang;
  content: string;
}

export const HtmlPreview: React.FC<HtmlPreviewProps> = ({ lang, content }) => {
  const t = getMessages(lang);
  const [lightCanvas, setLightCanvas] = useState(true);
  const [debouncedContent, setDebouncedContent] = useState(content);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedContent(content);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [content]);

  const srcDoc = useMemo(() => {
    const raw = debouncedContent || '';
    const bg = lightCanvas ? '#ffffff' : '#0f172a';
    const fg = lightCanvas ? '#0f172a' : '#f1f5f9';
    const baseCanvasStyle = `<style data-menote-canvas>html,body{background:${bg};color:${fg};}</style>`;

    const hasDocTag = /<!doctype|<html[\s>]/i.test(raw);
    if (hasDocTag) {
      if (/<head[\s>]/i.test(raw)) {
        return raw.replace(/<head(\s[^>]*)?>/i, (m) => `${m}\n${baseCanvasStyle}`);
      }
      if (/<html(\s[^>]*)?>/i.test(raw)) {
        return raw.replace(/<html(\s[^>]*)?>/i, (m) => `${m}\n<head>${baseCanvasStyle}</head>`);
      }
      return `${baseCanvasStyle}\n${raw}`;
    }

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<style>
  body {
    margin: 20px;
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    background: ${bg};
    color: ${fg};
    line-height: 1.6;
  }
</style>
</head>
<body>${raw}</body>
</html>`;
  }, [debouncedContent, lightCanvas]);

  return (
    <div className="w-full h-full flex flex-col" style={{ backgroundColor: 'var(--bg-surface)' }}>
      <div
        className="px-4 py-2 border-b flex items-center justify-between gap-2 shrink-0 text-xs"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Globe size={13} style={{ color: '#f97316' }} />
          <span className="font-medium truncate">{t.editor.htmlPreviewTitle}</span>
          <span
            className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            title={t.editor.htmlSandboxHint}
          >
            <ShieldCheck size={11} className="text-emerald-500" />
            <span>Sandbox</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setLightCanvas((v) => !v)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          title={t.editor.htmlToggleBgTitle}
        >
          {lightCanvas ? <Sun size={12} /> : <Moon size={12} />}
          <span>{lightCanvas ? t.editor.htmlBgLight : t.editor.htmlBgDark}</span>
        </button>
      </div>

      <div className="flex-1 min-h-0" style={{ backgroundColor: lightCanvas ? '#ffffff' : '#0f172a' }}>
        {debouncedContent.trim() ? (
          <iframe
            title="HTML Preview"
            sandbox=""
            srcDoc={srcDoc}
            className="w-full h-full border-0"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
            {t.editor.placeholderHtml}
          </div>
        )}
      </div>
    </div>
  );
};
