import { marked } from "marked";
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";

export function formatRelativeTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 45) return "Baru saja";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m lalu`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}j lalu`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}h lalu`;
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatFullDateTime(iso: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function renderMarkdownHTML(
  markdown: string,
  copyLabel = "Salin",
  plainLabel = "teks",
): string {
  const renderer = new marked.Renderer();

  renderer.code = ({ text, lang }) => {
    const language = (lang || "").trim().toLowerCase();
    let highlighted = "";
    if (language && hljs.getLanguage(language)) {
      highlighted = hljs.highlight(text, { language }).value;
    } else {
      highlighted = hljs.highlightAuto(text).value;
    }
    const label = language || plainLabel;
    const encodedRaw = encodeURIComponent(text);
    return `<div class="code-block-wrap">
      <div class="code-block-header">
        <span>${escapeHtml(label)}</span>
        <button type="button" class="code-copy-btn" data-copy-code="${encodedRaw}">${escapeHtml(copyLabel)}</button>
      </div>
      <pre><code class="hljs">${highlighted}</code></pre>
    </div>`;
  };

  let checkboxIndex = 0;
  renderer.checkbox = ({ checked }) => {
    const idx = checkboxIndex++;
    return `<input type="checkbox" data-checkbox-idx="${idx}" ${checked ? "checked" : ""} />`;
  };

  const rawHtml = marked.parse(markdown || "", {
    renderer,
    gfm: true,
    breaks: true,
  }) as string;

  return DOMPurify.sanitize(rawHtml, {
    ADD_ATTR: ["data-copy-code", "data-checkbox-idx", "checked", "type"],
  });
}

export function renderHighlightedCodeHTML(
  code: string,
  language = "",
  copyLabel = "Salin",
  plainLabel = "teks",
): string {
  const cleanLang = (language || "").trim().toLowerCase();
  let highlighted = "";
  if (cleanLang && cleanLang !== "auto" && hljs.getLanguage(cleanLang)) {
    highlighted = hljs.highlight(code || "", { language: cleanLang }).value;
  } else {
    highlighted = hljs.highlightAuto(code || "").value;
  }
  const label = cleanLang && cleanLang !== "auto" ? cleanLang : plainLabel;
  const encodedRaw = encodeURIComponent(code || "");
  return `<div class="code-block-wrap">
    <div class="code-block-header">
      <span>${escapeHtml(label)}</span>
      <button type="button" class="code-copy-btn" data-copy-code="${encodedRaw}">${escapeHtml(copyLabel)}</button>
    </div>
    <pre><code class="hljs">${highlighted}</code></pre>
  </div>`;
}

export type CodeLanguageId =
  | "auto"
  | "javascript"
  | "typescript"
  | "python"
  | "sql"
  | "css"
  | "xml"
  | "yaml"
  | "json"
  | "html"
  | "markdown";

export function detectCodeLanguageFromNote(
  title: string,
  sourcePath: string,
  content: string,
): CodeLanguageId {
  const target = (sourcePath || title || "").toLowerCase();
  const extMatch = target.match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : "";
  switch (ext) {
    case "js":
    case "jsx":
    case "mjs":
    case "cjs":
      return "javascript";
    case "ts":
    case "tsx":
      return "typescript";
    case "py":
      return "python";
    case "sql":
      return "sql";
    case "css":
    case "scss":
      return "css";
    case "xml":
    case "svg":
      return "xml";
    case "yaml":
    case "yml":
      return "yaml";
    case "json":
      return "json";
    case "html":
    case "htm":
      return "html";
    case "md":
    case "markdown":
      return "markdown";
  }
  const trimmed = (content || "").trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      JSON.parse(trimmed);
      return "json";
    } catch {
      // Abaikan jika bukan JSON valid
    }
  }
  if (/^<!doctype\s+html|^<html[\s>]/i.test(trimmed)) return "html";
  if (/^<\?xml[\s?]/i.test(trimmed)) return "xml";
  if (/^(select|insert|update|delete|create|alter|drop|with)\s+/i.test(trimmed))
    return "sql";
  if (/^(def |class |import |from .+ import )/m.test(trimmed)) return "python";
  return "javascript";
}

export function toggleMarkdownCheckboxAtIndex(
  markdown: string,
  targetIndex: number,
): string {
  const lines = markdown.split("\n");
  let currentIdx = 0;
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trimStart();
    if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const match = lines[i].match(/^(\s*(?:[-*+]|\d+\.)\s+)\[( |x|X)\](\s+.*)$/);
    if (match) {
      if (currentIdx === targetIndex) {
        const nextMark = match[2] === " " ? "x" : " ";
        lines[i] = `${match[1]}[${nextMark}]${match[3]}`;
        return lines.join("\n");
      }
      currentIdx++;
    }
  }
  return markdown;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
