import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bold,
  Italic,
  Heading2,
  List,
  CheckSquare,
  Code2,
  Quote,
  Clock,
  Copy,
  Check,
  Search,
  Replace,
  Lock,
  Unlock,
  ShieldOff,
  Pin,
  History,
  MoreVertical,
  Download,
  Trash2,
  RotateCcw,
  Eye,
  Columns2,
  Edit3,
  FilePlus2,
  Upload,
  FolderUp,
  Plus,
  X,
  ChevronUp,
  ChevronDown,
  LockKeyhole,
  HardDrive,
  Minus,
  WrapText,
  ListOrdered,
  Pencil,
  Scissors,
  ClipboardPaste,
  CheckCheck,
  Link2,
  Link2Off,
} from "lucide-react";
import brandLogo from "../assets/brand.png";
import type { AppSettings, EditorPaneMode, Folder, Note } from "../types";
import {
  detectCodeLanguageFromNote,
  renderHighlightedCodeHTML,
  renderMarkdownHTML,
  toggleMarkdownCheckboxAtIndex,
  type CodeLanguageId,
} from "../utils/format";
import {
  resolveCodeFontFamily,
  resolveEditorFontFamily,
  resolveLigatureStyle,
} from "../utils/fonts";
import { formatFullDateTimeLocalized, getMessages, type Lang } from "../i18n";
import { NoteTypeIcon } from "./NoteIcon";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";
import { CodeMirrorEditor, type CodeMirrorHandle } from "./CodeMirrorEditor";
import { JsonPreview } from "./JsonPreview";
import { HtmlPreview } from "./HtmlPreview";

const CODE_LANG_STORAGE_KEY = "menote:codeLangByNote";

function loadSavedCodeLangMap(): Record<string, CodeLanguageId> {
  try {
    const raw = window.localStorage.getItem(CODE_LANG_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveCodeLangForNote(noteId: string, langId: CodeLanguageId): void {
  try {
    const map = loadSavedCodeLangMap();
    map[noteId] = langId;
    window.localStorage.setItem(CODE_LANG_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}

interface NoteEditorProps {
  lang: Lang;
  note: Note | null;
  folders: Folder[];
  settings: AppSettings;
  saveStatus: "saved" | "saving" | "unsaved";
  onChangeDraft: (
    noteId: string,
    patch: Partial<
      Pick<Note, "title" | "content" | "format" | "tags" | "folderId">
    >,
  ) => void;
  onCreateNote: () => void;
  onImportFiles: () => void;
  onImportFolder: () => void;
  onTogglePin: (id: string) => void;
  onToggleReadOnly: (id: string) => void;
  onDuplicateNote: (id: string) => void;
  onTrashNote: (id: string) => void;
  onRestoreNote: (id: string) => void;
  onDeletePermanent: (id: string) => void;
  onExportNote: (
    id: string,
    mode: "txt" | "md" | "raw" | "html" | "json" | "code",
  ) => void;
  onOpenLockModal: (mode: "lock" | "remove") => void;
  onUnlockSession: (id: string, password: string) => Promise<void>;
  onLockSession: (id: string) => void;
  onOpenVersions: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onShowToast: (type: "info" | "success" | "error", msg: string) => void;
}

export const NoteEditor: React.FC<NoteEditorProps> = ({
  lang,
  note,
  folders,
  settings,
  saveStatus,
  onChangeDraft,
  onCreateNote,
  onImportFiles,
  onImportFolder,
  onTogglePin,
  onToggleReadOnly,
  onDuplicateNote,
  onTrashNote,
  onRestoreNote,
  onDeletePermanent,
  onExportNote,
  onOpenLockModal,
  onUnlockSession,
  onLockSession,
  onOpenVersions,
  onUpdateSettings,
  onShowToast,
}) => {
  const t = getMessages(lang);
  const [paneMode, setPaneMode] = useState<EditorPaneMode>("split");
  const [copiedAll, setCopiedAll] = useState(false);
  const [tagInputOpen, setTagInputOpen] = useState(false);
  const [newTag, setNewTag] = useState("");
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  // Find & Replace
  const [findOpen, setFindOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [currentMatchIdx, setCurrentMatchIdx] = useState(0);

  // Locked note unlock form
  const [unlockPass, setUnlockPass] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [unlockBusy, setUnlockBusy] = useState(false);

  // Cursor line & col
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });

  // Editor textarea & CodeMirror context menu
  const [editorCtxMenu, setEditorCtxMenu] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [codeLanguage, setCodeLanguage] =
    useState<CodeLanguageId>("javascript");
  const [scrollSync, setScrollSync] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("menote:scrollSync") !== "false";
    } catch {
      return true;
    }
  });

  const titleInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cmRef = useRef<CodeMirrorHandle>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const jsonPreviewRef = useRef<HTMLDivElement>(null);
  const codePreviewRef = useRef<HTMLDivElement>(null);
  const scrollSyncLockRef = useRef<{
    source: "left" | "right" | null;
    until: number;
  }>({ source: null, until: 0 });
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setUnlockPass("");
    setUnlockError("");
    setTagInputOpen(false);
    setMoreMenuOpen(false);
  }, [note?.id]);

  useEffect(() => {
    if (!note) return;
    const saved = loadSavedCodeLangMap()[note.id];
    if (saved) {
      setCodeLanguage(saved);
      return;
    }
    setCodeLanguage(
      detectCodeLanguageFromNote(note.title, note.sourcePath, note.content),
    );
  }, [note?.id, note?.format]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onDocClick);
    return () => window.removeEventListener("mousedown", onDocClick);
  }, []);

  // Update code-block copy buttons when language changes
  useEffect(() => {
    const btns =
      previewRef.current?.querySelectorAll<HTMLButtonElement>(".code-copy-btn");
    btns?.forEach((b) => {
      b.textContent = t.editor.codeCopy;
    });
  }, [lang, t.editor.codeCopy]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!note || (note.isLocked && !note.isSessionUnlocked)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setFindOpen(true);
        setTimeout(() => findInputRef.current?.focus(), 30);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "h") {
        e.preventDefault();
        setFindOpen(true);
        setReplaceOpen(true);
        setTimeout(() => findInputRef.current?.focus(), 30);
      } else if (e.key === "Escape" && findOpen) {
        setFindOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [note, findOpen]);

  const matchOffsets = useMemo(() => {
    if (!note || !findQuery) return [];
    const hay = caseSensitive ? note.content : note.content.toLowerCase();
    const needle = caseSensitive ? findQuery : findQuery.toLowerCase();
    if (!needle) return [];
    const positions: number[] = [];
    let pos = 0;
    while (pos <= hay.length) {
      const idx = hay.indexOf(needle, pos);
      if (idx === -1) break;
      positions.push(idx);
      pos = idx + Math.max(1, needle.length);
    }
    return positions;
  }, [note?.content, findQuery, caseSensitive]);

  useEffect(() => {
    if (currentMatchIdx >= matchOffsets.length) {
      setCurrentMatchIdx(0);
    }
  }, [matchOffsets.length, currentMatchIdx]);

  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    setSystemPrefersDark(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const isDarkTheme = useMemo(() => {
    if (settings.theme === "dark") return true;
    if (settings.theme === "light") return false;
    return systemPrefersDark;
  }, [settings.theme, systemPrefersDark]);

  const usesCodeMirror = Boolean(
    note &&
    (note.format === "json" ||
      note.format === "html" ||
      note.format === "code"),
  );
  const supportsPreview = Boolean(
    note &&
    (note.format === "markdown" ||
      note.format === "json" ||
      note.format === "html" ||
      note.format === "code"),
  );

  const jumpToMatch = (idx: number) => {
    if (!matchOffsets.length) return;
    const safeIdx =
      ((idx % matchOffsets.length) + matchOffsets.length) % matchOffsets.length;
    setCurrentMatchIdx(safeIdx);
    const start = matchOffsets[safeIdx];
    const end = start + findQuery.length;
    if (usesCodeMirror && cmRef.current) {
      cmRef.current.selectRange(start, end);
      return;
    }
    if (!textareaRef.current) return;
    const ta = textareaRef.current;
    ta.focus();
    ta.setSelectionRange(start, end);
    const before = ta.value.slice(0, start);
    const lineNum = before.split("\n").length - 1;
    const lineHeight = settings.editorFontSize * 1.65;
    ta.scrollTop = Math.max(0, lineNum * lineHeight - ta.clientHeight / 3);
  };

  const handleReplaceCurrent = () => {
    if (!note || note.isReadOnly || note.isTrashed || !matchOffsets.length)
      return;
    const idx = matchOffsets[currentMatchIdx] ?? matchOffsets[0];
    const next =
      note.content.slice(0, idx) +
      replaceQuery +
      note.content.slice(idx + findQuery.length);
    onChangeDraft(note.id, { content: next });
    if (usesCodeMirror && cmRef.current) {
      setTimeout(() => {
        cmRef.current?.selectRange(idx, idx + replaceQuery.length);
      }, 20);
      return;
    }
    const ta = textareaRef.current;
    if (ta) {
      setTimeout(() => {
        ta.focus();
        ta.setSelectionRange(idx, idx + replaceQuery.length);
      }, 20);
    }
  };

  const handleReplaceAll = () => {
    if (
      !note ||
      note.isReadOnly ||
      note.isTrashed ||
      !findQuery ||
      !matchOffsets.length
    )
      return;
    const flags = caseSensitive ? "g" : "gi";
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const next = note.content.replace(new RegExp(escaped, flags), replaceQuery);
    onChangeDraft(note.id, { content: next });
    onShowToast("success", t.toasts.replacedCount(matchOffsets.length));
  };

  const renderedMarkdown = useMemo(() => {
    if (!note || note.format !== "markdown") return "";
    return renderMarkdownHTML(
      note.content,
      t.editor.codeCopy,
      lang === "en" ? "text" : "teks",
    );
  }, [note?.content, note?.format, t.editor.codeCopy, lang]);

  const renderedCodePreview = useMemo(() => {
    if (!note || note.format !== "code") return "";
    return renderHighlightedCodeHTML(
      note.content,
      codeLanguage,
      t.editor.codeCopy,
      lang === "en" ? "code" : "kode",
    );
  }, [note?.content, note?.format, codeLanguage, t.editor.codeCopy, lang]);

  const lineCount = useMemo(() => {
    if (!note) return 1;
    return Math.max(1, note.content.split("\n").length);
  }, [note?.content]);

  const wordAndChar = useMemo(() => {
    const text = note?.content || "";
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    return { words, chars: text.length };
  }, [note?.content]);

  const updateCursorStats = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const val = ta.value.slice(0, ta.selectionStart);
    const lines = val.split("\n");
    setCursorPos({
      line: lines.length,
      col: lines[lines.length - 1].length + 1,
    });
  };

  const insertSnippet = (prefix: string, suffix = "", placeholder = "") => {
    if (!note || note.isReadOnly || note.isTrashed) return;
    if (usesCodeMirror && cmRef.current) {
      cmRef.current.insertSnippet(prefix, suffix, placeholder);
      return;
    }
    if (!textareaRef.current) return;
    const ta = textareaRef.current;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = note.content.slice(start, end) || placeholder;
    const next =
      note.content.slice(0, start) +
      prefix +
      selected +
      suffix +
      note.content.slice(end);
    onChangeDraft(note.id, { content: next });
    setTimeout(() => {
      ta.focus();
      const cursorStart = start + prefix.length;
      const cursorEnd = cursorStart + selected.length;
      ta.setSelectionRange(cursorStart, cursorEnd);
      updateCursorStats();
    }, 10);
  };

  const handleTextareaKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (!note || note.isReadOnly || note.isTrashed) return;
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next =
        note.content.slice(0, start) + "  " + note.content.slice(end);
      onChangeDraft(note.id, { content: next });
      setTimeout(() => {
        ta.selectionStart = ta.selectionEnd = start + 2;
        updateCursorStats();
      }, 0);
    }
  };

  const handlePreviewClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;

    const copyBtn = target.closest<HTMLButtonElement>(".code-copy-btn");
    if (copyBtn) {
      const encoded = copyBtn.getAttribute("data-copy-code") || "";
      const raw = decodeURIComponent(encoded);
      try {
        await navigator.clipboard.writeText(raw);
        copyBtn.textContent = t.editor.codeCopied;
        setTimeout(() => {
          copyBtn.textContent = t.editor.codeCopy;
        }, 1500);
      } catch {
        onShowToast("error", t.toasts.copyFailed);
      }
      return;
    }

    if (
      target.tagName === "INPUT" &&
      (target as HTMLInputElement).type === "checkbox"
    ) {
      if (!note || note.isReadOnly || note.isTrashed) {
        e.preventDefault();
        return;
      }
      const idxStr = target.getAttribute("data-checkbox-idx");
      if (idxStr !== null) {
        const idx = Number.parseInt(idxStr, 10);
        if (!Number.isNaN(idx)) {
          const updated = toggleMarkdownCheckboxAtIndex(note.content, idx);
          onChangeDraft(note.id, { content: updated });
        }
      }
    }
  };

  const handleCopyAll = async () => {
    if (!note) return;
    try {
      await navigator.clipboard.writeText(note.content);
      setCopiedAll(true);
      onShowToast("success", t.toasts.copiedAll);
      setTimeout(() => setCopiedAll(false), 1600);
    } catch {
      onShowToast("error", t.toasts.copyFailed);
    }
  };

  const handleAddTag = () => {
    if (!note) return;
    const cleaned = newTag.trim().replace(/^#/, "");
    if (!cleaned) {
      setTagInputOpen(false);
      return;
    }
    const exists = (note.tags || []).some(
      (tItem) => tItem.toLowerCase() === cleaned.toLowerCase(),
    );
    if (!exists) {
      onChangeDraft(note.id, { tags: [...(note.tags || []), cleaned] });
    }
    setNewTag("");
    setTagInputOpen(false);
  };

  const handleRemoveTag = (tag: string) => {
    if (!note) return;
    onChangeDraft(note.id, {
      tags: (note.tags || []).filter((item) => item !== tag),
    });
  };

  if (!note) {
    return (
      <main
        className="flex-1 h-full flex flex-col items-center justify-center p-8 text-center select-none"
        style={{ backgroundColor: "var(--bg-app)" }}
      >
        <div className="max-w-md space-y-5">
          <img
            src={brandLogo}
            alt="MeNote"
            className="w-20 h-20 mx-auto rounded-2xl object-contain drop-shadow-lg"
          />
          <div>
            <h1
              className="text-2xl font-bold tracking-tight"
              style={{ color: "var(--text-primary)" }}
            >
              {t.editor.emptyTitle}
            </h1>
            <p
              className="text-sm mt-1.5 leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {t.editor.emptyDescPrefix}{" "}
              <code
                className="px-1.5 py-0.5 rounded text-xs border"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                .txt / .md
              </code>{" "}
              {t.editor.emptyDescSuffix}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onCreateNote}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer hover:opacity-90"
              style={{ backgroundColor: "var(--accent)" }}
            >
              <FilePlus2 size={15} />
              <span>{t.editor.createNoteBtn}</span>
            </button>
            <button
              type="button"
              onClick={onImportFiles}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              <Upload size={15} />
              <span>{t.editor.importFileBtn}</span>
            </button>
            <button
              type="button"
              onClick={onImportFolder}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              <FolderUp size={15} />
              <span>{t.editor.importFolderBtn}</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (note.isLocked && !note.isSessionUnlocked) {
    return (
      <main
        className="flex-1 h-full flex flex-col items-center justify-center p-8"
        style={{ backgroundColor: "var(--bg-app)" }}
      >
        <div
          className="w-full max-w-sm rounded-2xl border p-6 text-center space-y-4"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-lg)",
          }}
        >
          <div
            className="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <LockKeyhole size={24} />
          </div>
          <div>
            <h2
              className="text-base font-bold"
              style={{ color: "var(--text-primary)" }}
            >
              {note.title}
            </h2>
            <p
              className="text-xs mt-1"
              style={{ color: "var(--text-secondary)" }}
            >
              {t.editor.lockedDesc}
            </p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!unlockPass) return;
              setUnlockBusy(true);
              setUnlockError("");
              try {
                await onUnlockSession(note.id, unlockPass);
                setUnlockPass("");
              } catch (err: any) {
                setUnlockError(String(err || t.editor.wrongPassword));
              } finally {
                setUnlockBusy(false);
              }
            }}
            className="space-y-3"
          >
            <input
              type="password"
              autoFocus
              value={unlockPass}
              onChange={(e) => setUnlockPass(e.target.value)}
              placeholder={t.editor.lockedPlaceholder}
              className="w-full h-10 px-3 rounded-xl border text-sm outline-none"
              style={{
                backgroundColor: "var(--bg-input)",
                borderColor: unlockError ? "#ef4444" : "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            />
            {unlockError && (
              <p className="text-xs text-red-500">{unlockError}</p>
            )}
            <button
              type="submit"
              disabled={unlockBusy}
              className="w-full h-9 rounded-xl text-xs font-semibold text-white cursor-pointer hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: "var(--accent)" }}
            >
              {unlockBusy ? t.editor.unlockBusy : t.editor.unlockBtn}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const editorFontFamilyCSS = resolveEditorFontFamily(
    settings.editorFontFamily,
  );
  const codeFontFamilyCSS = resolveCodeFontFamily(settings.editorFontFamily);
  const ligaturesOn = settings.fontLigatures !== false;
  const ligatureStyle = resolveLigatureStyle(ligaturesOn);

  const effectivePane: EditorPaneMode = supportsPreview ? paneMode : "edit";
  const scrollSyncSupported = Boolean(note && note.format !== "html");
  const scrollSyncAvailable = effectivePane === "split" && scrollSyncSupported;

  const toggleScrollSync = () => {
    setScrollSync((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("menote:scrollSync", String(next));
      } catch {
        // Abaikan jika storage tidak tersedia
      }
      return next;
    });
  };

  const getRightScrollEl = (): HTMLDivElement | null => {
    if (!note) return null;
    if (note.format === "markdown") return previewRef.current;
    if (note.format === "json") return jsonPreviewRef.current;
    if (note.format === "code") return codePreviewRef.current;
    return null;
  };

  const syncRightFromRatio = (ratio: number) => {
    if (!scrollSync || effectivePane !== "split" || !scrollSyncSupported) return;
    const now = performance.now();
    if (
      scrollSyncLockRef.current.source === "right" &&
      now < scrollSyncLockRef.current.until
    ) {
      return;
    }
    const rightEl = getRightScrollEl();
    if (!rightEl) return;
    const max = rightEl.scrollHeight - rightEl.clientHeight;
    if (max <= 0) return;
    scrollSyncLockRef.current = { source: "left", until: now + 90 };
    rightEl.scrollTop = Math.round(Math.max(0, Math.min(1, ratio)) * max);
  };

  const handleRightPaneScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (!scrollSync || effectivePane !== "split" || !scrollSyncSupported) return;
    const now = performance.now();
    if (
      scrollSyncLockRef.current.source === "left" &&
      now < scrollSyncLockRef.current.until
    ) {
      return;
    }
    const el = e.currentTarget;
    const max = el.scrollHeight - el.clientHeight;
    const ratio = max > 0 ? el.scrollTop / max : 0;
    scrollSyncLockRef.current = { source: "right", until: now + 90 };
    if (usesCodeMirror) {
      cmRef.current?.setScrollRatio(ratio);
    } else if (textareaRef.current) {
      const ta = textareaRef.current;
      const taMax = ta.scrollHeight - ta.clientHeight;
      if (taMax > 0) {
        const nextTop = Math.round(ratio * taMax);
        ta.scrollTop = nextTop;
        if (gutterRef.current) {
          gutterRef.current.scrollTop = nextTop;
        }
      }
    }
  };
  const editable = !note.isReadOnly && !note.isTrashed;

  const editorCtxItems: ContextMenuItem[] = (() => {
    const cmSel =
      usesCodeMirror && cmRef.current ? cmRef.current.getSelection() : null;
    const ta = textareaRef.current;
    const hasSel = cmSel
      ? cmSel.to > cmSel.from
      : ta
        ? ta.selectionEnd > ta.selectionStart
        : false;
    return [
      {
        id: "cut",
        label: t.contextMenu.cut,
        icon: <Scissors size={13} />,
        shortcut: "Ctrl+X",
        disabled: !editable || !hasSel,
        onClick: async () => {
          if (!editable) return;
          if (usesCodeMirror && cmRef.current) {
            const sel = cmRef.current.getSelection();
            if (!sel.text) return;
            try {
              await navigator.clipboard.writeText(sel.text);
              cmRef.current.replaceSelection("");
            } catch {
              onShowToast("error", t.toasts.copyFailed);
            }
            return;
          }
          if (!ta) return;
          const start = ta.selectionStart;
          const end = ta.selectionEnd;
          const selected = note.content.slice(start, end);
          if (!selected) return;
          try {
            await navigator.clipboard.writeText(selected);
            const next = note.content.slice(0, start) + note.content.slice(end);
            onChangeDraft(note.id, { content: next });
            setTimeout(() => {
              ta.focus();
              ta.setSelectionRange(start, start);
            }, 10);
          } catch {
            onShowToast("error", t.toasts.copyFailed);
          }
        },
      },
      {
        id: "copy",
        label: t.contextMenu.copy,
        icon: <Copy size={13} />,
        shortcut: "Ctrl+C",
        disabled: !hasSel,
        onClick: async () => {
          const selected =
            usesCodeMirror && cmRef.current
              ? cmRef.current.getSelection().text
              : ta
                ? note.content.slice(ta.selectionStart, ta.selectionEnd)
                : "";
          if (!selected) return;
          try {
            await navigator.clipboard.writeText(selected);
          } catch {
            onShowToast("error", t.toasts.copyFailed);
          }
        },
      },
      {
        id: "paste",
        label: t.contextMenu.paste,
        icon: <ClipboardPaste size={13} />,
        shortcut: "Ctrl+V",
        disabled: !editable,
        onClick: async () => {
          if (!editable) return;
          try {
            const clip = await navigator.clipboard.readText();
            if (usesCodeMirror && cmRef.current) {
              cmRef.current.replaceSelection(clip);
              return;
            }
            if (!ta) return;
            const start = ta.selectionStart;
            const end = ta.selectionEnd;
            const next =
              note.content.slice(0, start) + clip + note.content.slice(end);
            onChangeDraft(note.id, { content: next });
            setTimeout(() => {
              ta.focus();
              ta.setSelectionRange(start + clip.length, start + clip.length);
            }, 10);
          } catch {
            onShowToast("error", t.toasts.copyFailed);
          }
        },
      },
      {
        id: "select-all",
        label: t.contextMenu.selectAll,
        icon: <CheckCheck size={13} />,
        shortcut: "Ctrl+A",
        dividerAfter: true,
        onClick: () => {
          if (usesCodeMirror && cmRef.current) {
            cmRef.current.selectAll();
            return;
          }
          ta?.focus();
          ta?.select();
        },
      },
      {
        id: "timestamp",
        label: t.contextMenu.insertTimestamp,
        icon: <Clock size={13} />,
        disabled: !editable,
        onClick: () =>
          insertSnippet(
            new Date().toLocaleString(lang === "en" ? "en-US" : "id-ID", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            }) + " — ",
            "",
            "",
          ),
      },
    ];
  })();

  return (
    <main
      className="flex-1 min-w-0 h-full flex flex-col"
      style={{ backgroundColor: "var(--bg-app)" }}
    >
      {/* Trash Banner */}
      {note.isTrashed && (
        <div className="px-4 py-2 bg-red-500/15 border-b border-red-500/30 flex items-center justify-between text-xs">
          <span className="font-medium text-red-400">
            {t.editor.trashBanner}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onRestoreNote(note.id)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-medium cursor-pointer hover:opacity-90"
            >
              <RotateCcw size={12} />
              <span>{t.editor.restoreBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => onDeletePermanent(note.id)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white font-medium cursor-pointer hover:opacity-90"
            >
              <Trash2 size={12} />
              <span>{t.editor.deletePermBtn}</span>
            </button>
          </div>
        </div>
      )}

      {/* Note Title & Metadata Header */}
      <div
        className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex-1 min-w-[220px] space-y-1.5">
          <div className="flex items-center gap-1.5">
            <NoteTypeIcon
              format={note.format}
              isLocked={note.isLocked}
              isSessionUnlocked={note.isSessionUnlocked}
              size={16}
            />
            <input
              ref={titleInputRef}
              type="text"
              value={note.title}
              disabled={!editable}
              onChange={(e) =>
                onChangeDraft(note.id, { title: e.target.value })
              }
              placeholder={t.editor.titlePlaceholder}
              className="note-editor-title-input flex-1 min-w-0 bg-transparent text-base font-bold outline-none disabled:opacity-80"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <select
              value={note.folderId}
              disabled={!editable}
              onChange={(e) =>
                onChangeDraft(note.id, { folderId: e.target.value })
              }
              className="h-6 px-2 rounded-md border text-[11px] outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-input)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <option value="">{t.app.noFolder}</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>

            {(note.tags || []).map((tagItem) => (
              <span
                key={tagItem}
                className="inline-flex items-center gap-1 h-6 px-2 rounded-full text-[11px] border"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <span>#{tagItem}</span>
                {editable && (
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tagItem)}
                    className="opacity-60 hover:opacity-100 cursor-pointer"
                  >
                    <X size={10} />
                  </button>
                )}
              </span>
            ))}

            {editable &&
              (tagInputOpen ? (
                <input
                  type="text"
                  autoFocus
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddTag();
                    } else if (e.key === "Escape") {
                      setTagInputOpen(false);
                      setNewTag("");
                    }
                  }}
                  onBlur={handleAddTag}
                  placeholder={t.editor.tagPlaceholder}
                  className="h-6 w-24 px-2 rounded-full border text-[11px] outline-none"
                  style={{
                    backgroundColor: "var(--bg-input)",
                    borderColor: "var(--accent)",
                    color: "var(--text-primary)",
                  }}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setTagInputOpen(true)}
                  className="inline-flex items-center gap-0.5 h-6 px-2 rounded-full text-[11px] border border-dashed cursor-pointer hover:opacity-100 opacity-75"
                  style={{
                    borderColor: "var(--border-strong)",
                    color: "var(--text-muted)",
                  }}
                >
                  <Plus size={10} />
                  <span>{t.editor.addTagBtn}</span>
                </button>
              ))}
          </div>
        </div>

        {/* Right Action Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {/* Format Toggle: TXT / RAW / MD / JSON / HTML / CODE */}
          <div
            className="flex items-center p-0.5 rounded-lg border text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--bg-input)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {(
              [
                {
                  id: "plain",
                  label: "TXT",
                  color: "#0ea5e9",
                  title: t.editor.formatTxtTitle,
                },
                {
                  id: "raw",
                  label: "RAW",
                  color: "#f59e0b",
                  title: t.editor.formatRawTitle,
                },
                {
                  id: "markdown",
                  label: "MD",
                  color: "#8b5cf6",
                  title: t.editor.formatMdTitle,
                },
                {
                  id: "json",
                  label: "JSON",
                  color: "#eab308",
                  title: t.editor.formatJsonTitle,
                },
                {
                  id: "html",
                  label: "HTML",
                  color: "#f97316",
                  title: t.editor.formatHtmlTitle,
                },
                {
                  id: "code",
                  label: "CODE",
                  color: "#10b981",
                  title: t.editor.formatCodeTitle,
                },
              ] as const
            ).map((fmt) => {
              const active = note.format === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  disabled={!editable}
                  onClick={() => onChangeDraft(note.id, { format: fmt.id })}
                  className="flex items-center gap-1 px-2 py-1 rounded-md cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? fmt.color : "transparent",
                    color: active ? "#ffffff" : "var(--text-secondary)",
                  }}
                  title={fmt.title}
                >
                  <span>{fmt.label}</span>
                </button>
              );
            })}
          </div>

          {(() => {
            const canPreview = supportsPreview;
            const paneButtons: {
              mode: EditorPaneMode;
              title: string;
              icon: React.ReactNode;
            }[] = [
              {
                mode: "edit",
                title: t.editor.paneEdit,
                icon: <Edit3 size={13} />,
              },
              {
                mode: "split",
                title: t.editor.paneSplit,
                icon: <Columns2 size={13} />,
              },
              {
                mode: "preview",
                title: t.editor.panePreview,
                icon: <Eye size={13} />,
              },
            ];
            return (
              <div
                className={`flex items-center p-0.5 rounded-lg border text-[11px] transition-opacity ${
                  canPreview ? "" : "opacity-40"
                }`}
                style={{
                  backgroundColor: "var(--bg-input)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {paneButtons.map((btn) => {
                  const active = canPreview && paneMode === btn.mode;
                  return (
                    <button
                      key={btn.mode}
                      type="button"
                      disabled={!canPreview}
                      aria-disabled={!canPreview}
                      onClick={() => {
                        if (canPreview) setPaneMode(btn.mode);
                      }}
                      title={
                        canPreview
                          ? btn.title
                          : `${btn.title} (${t.editor.panePreviewOnly})`
                      }
                      className={`p-1 rounded-md transition-colors ${
                        canPreview ? "cursor-pointer" : "cursor-not-allowed"
                      }`}
                      style={{
                        backgroundColor: active
                          ? "var(--bg-elevated)"
                          : "transparent",
                        color: !canPreview
                          ? "var(--text-muted)"
                          : active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                      }}
                    >
                      {btn.icon}
                    </button>
                  );
                })}
              </div>
            );
          })()}

          <button
            type="button"
            disabled={!scrollSyncAvailable}
            aria-disabled={!scrollSyncAvailable}
            onClick={() => {
              if (scrollSyncAvailable) toggleScrollSync();
            }}
            title={
              !scrollSyncSupported && effectivePane === "split"
                ? t.editor.scrollSyncHtmlUnsupported
                : !scrollSyncAvailable
                  ? t.editor.scrollSyncSplitOnly
                  : scrollSync
                    ? t.editor.scrollSyncOn
                    : t.editor.scrollSyncOff
            }
            className={`h-7 px-2 rounded-lg border flex items-center gap-1 text-[11px] transition-colors ${
              scrollSyncAvailable
                ? "cursor-pointer"
                : "opacity-40 cursor-not-allowed"
            }`}
            style={{
              backgroundColor:
                scrollSyncAvailable && scrollSync
                  ? "var(--accent-soft)"
                  : "var(--bg-input)",
              borderColor:
                scrollSyncAvailable && scrollSync
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              color: !scrollSyncAvailable
                ? "var(--text-muted)"
                : scrollSync
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            {scrollSyncAvailable && scrollSync ? (
              <Link2 size={13} />
            ) : (
              <Link2Off size={13} />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setFindOpen((v) => !v);
              setTimeout(() => findInputRef.current?.focus(), 30);
            }}
            title={t.editor.findReplaceTitle}
            className="p-1.5 rounded-lg border cursor-pointer transition-colors"
            style={{
              backgroundColor: findOpen ? "var(--accent-soft)" : "transparent",
              borderColor: findOpen ? "var(--accent)" : "var(--border-subtle)",
              color: findOpen ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <Search size={14} />
          </button>

          <button
            type="button"
            onClick={handleCopyAll}
            title={t.editor.copyAllTitle}
            className="flex items-center gap-1 h-7 px-2 rounded-lg border text-xs cursor-pointer transition-colors"
            style={{
              borderColor: "var(--border-subtle)",
              color: copiedAll ? "#10b981" : "var(--text-secondary)",
            }}
          >
            {copiedAll ? <Check size={13} /> : <Copy size={13} />}
            <span className="hidden lg:inline">
              {copiedAll ? t.editor.copiedLabel : t.editor.copyLabel}
            </span>
          </button>

          {editable && (
            <button
              type="button"
              onClick={() => {
                titleInputRef.current?.focus();
                titleInputRef.current?.select();
              }}
              title={t.editor.renameTitleBtn}
              className="p-1.5 rounded-lg border cursor-pointer transition-colors hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Pencil size={14} />
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleReadOnly(note.id)}
            title={note.isReadOnly ? t.editor.readOnlyOn : t.editor.readOnlyOff}
            className="p-1.5 rounded-lg border cursor-pointer transition-colors"
            style={{
              backgroundColor: note.isReadOnly
                ? "var(--accent-soft)"
                : "transparent",
              borderColor: note.isReadOnly
                ? "var(--accent)"
                : "var(--border-subtle)",
              color: note.isReadOnly
                ? "var(--accent)"
                : "var(--text-secondary)",
            }}
          >
            {note.isReadOnly ? <Lock size={14} /> : <Unlock size={14} />}
          </button>

          <button
            type="button"
            onClick={() => onTogglePin(note.id)}
            title={note.isPinned ? t.editor.unpinTitle : t.editor.pinTitle}
            className="p-1.5 rounded-lg border cursor-pointer transition-colors"
            style={{
              backgroundColor: note.isPinned
                ? "var(--accent-soft)"
                : "transparent",
              borderColor: note.isPinned
                ? "var(--accent)"
                : "var(--border-subtle)",
              color: note.isPinned ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <Pin size={14} className={note.isPinned ? "rotate-45" : ""} />
          </button>

          {!note.isLocked ? (
            <button
              type="button"
              onClick={() => onOpenLockModal("lock")}
              title={t.editor.encryptTitle}
              className="p-1.5 rounded-lg border cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <LockKeyhole size={14} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onLockSession(note.id)}
              title={t.editor.lockSessionTitle}
              className="flex items-center gap-1 h-7 px-2 rounded-lg border text-xs cursor-pointer"
              style={{
                backgroundColor: "rgba(16, 185, 129, 0.14)",
                borderColor: "#10b981",
                color: "#10b981",
              }}
            >
              <LockKeyhole size={13} />
              <span className="hidden xl:inline">
                {t.editor.lockSessionBtn}
              </span>
            </button>
          )}

          {!note.isLocked && (
            <button
              type="button"
              onClick={onOpenVersions}
              title={t.editor.historyTitle}
              className="p-1.5 rounded-lg border cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <History size={14} />
            </button>
          )}

          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              title={t.editor.moreActions}
              className="p-1.5 rounded-lg border cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <MoreVertical size={14} />
            </button>
            {moreMenuOpen && (
              <div
                className="absolute right-0 mt-1.5 w-52 rounded-xl border p-1.5 z-40 text-xs"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-lg)",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onDuplicateNote(note.id);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <Copy size={13} />
                  <span>{t.editor.duplicateNote}</span>
                </button>
                {note.isLocked && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenLockModal("remove");
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <ShieldOff size={13} />
                    <span>{t.editor.removeLock}</span>
                  </button>
                )}
                <div
                  className="my-1 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onExportNote(note.id, "txt");
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <Download size={13} />
                  <span>{t.editor.exportTxt}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onExportNote(note.id, "md");
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <Download size={13} />
                  <span>{t.editor.exportMd}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onExportNote(note.id, "raw");
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <Download size={13} />
                  <span>{t.editor.exportRaw}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onExportNote(note.id, "html");
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <Download size={13} />
                  <span>{t.editor.exportHtml}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onExportNote(note.id, "json");
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <Download size={13} />
                  <span>{t.editor.exportJson}</span>
                </button>
                {!note.isTrashed && (
                  <>
                    <div
                      className="my-1 border-t"
                      style={{ borderColor: "var(--border-subtle)" }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onTrashNote(note.id);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-red-500 cursor-pointer hover:bg-red-500/10"
                    >
                      <Trash2 size={13} />
                      <span>{t.editor.moveToTrash}</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Markdown Formatting Toolbar */}
      {note.format === "markdown" &&
        effectivePane !== "preview" &&
        editable && (
          <div
            className="px-4 py-1.5 border-b flex items-center gap-1 overflow-x-auto shrink-0"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <FmtBtn
              icon={<Bold size={13} />}
              title={t.editor.fmtBold}
              onClick={() => insertSnippet("**", "**", t.editor.fmtBoldSample)}
            />
            <FmtBtn
              icon={<Italic size={13} />}
              title={t.editor.fmtItalic}
              onClick={() => insertSnippet("*", "*", t.editor.fmtItalicSample)}
            />
            <FmtBtn
              icon={<Heading2 size={13} />}
              title={t.editor.fmtHeading}
              onClick={() =>
                insertSnippet("## ", "", t.editor.fmtHeadingSample)
              }
            />
            <FmtBtn
              icon={<List size={13} />}
              title={t.editor.fmtList}
              onClick={() => insertSnippet("- ", "", t.editor.fmtListSample)}
            />
            <FmtBtn
              icon={<CheckSquare size={13} />}
              title={t.editor.fmtCheck}
              onClick={() =>
                insertSnippet("- [ ] ", "", t.editor.fmtCheckSample)
              }
            />
            <FmtBtn
              icon={<Code2 size={13} />}
              title={t.editor.fmtCode}
              onClick={() =>
                insertSnippet("\n```\n", "\n```\n", t.editor.fmtCodeSample)
              }
            />
            <FmtBtn
              icon={<Quote size={13} />}
              title={t.editor.fmtQuote}
              onClick={() => insertSnippet("> ", "", t.editor.fmtQuoteSample)}
            />
            <div
              className="h-4 w-px mx-1"
              style={{ backgroundColor: "var(--border-subtle)" }}
            />
            <button
              type="button"
              onClick={() =>
                insertSnippet(
                  new Date().toLocaleString(lang === "en" ? "en-US" : "id-ID", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  }) + " — ",
                  "",
                  "",
                )
              }
              title={t.editor.fmtTimestamp}
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{ color: "var(--text-secondary)" }}
            >
              <Clock size={12} />
              <span>{t.editor.fmtTimestampLabel}</span>
            </button>
          </div>
        )}

      {/* JSON Toolbar */}
      {note.format === "json" && effectivePane !== "preview" && editable && (
        <div
          className="px-4 py-1.5 border-b flex items-center gap-2 overflow-x-auto shrink-0 text-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => {
              try {
                const parsed = JSON.parse(note.content || "{}");
                onChangeDraft(note.id, {
                  content: JSON.stringify(parsed, null, 2),
                });
              } catch {
                onShowToast("error", t.editor.jsonFormatError);
              }
            }}
            className="px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {t.editor.jsonFormatBtn}
          </button>
          <button
            type="button"
            onClick={() => {
              try {
                const parsed = JSON.parse(note.content || "{}");
                onChangeDraft(note.id, { content: JSON.stringify(parsed) });
              } catch {
                onShowToast("error", t.editor.jsonFormatError);
              }
            }}
            className="px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {t.editor.jsonMinifyBtn}
          </button>
        </div>
      )}

      {/* HTML Toolbar */}
      {note.format === "html" && effectivePane !== "preview" && editable && (
        <div
          className="px-4 py-1.5 border-b flex items-center gap-2 overflow-x-auto shrink-0 text-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => {
              const template = `<!DOCTYPE html>\n<html lang="${lang}">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>${note.title || "Document"}</title>\n  <style>\n    body { font-family: system-ui, sans-serif; padding: 24px; line-height: 1.6; }\n  </style>\n</head>\n<body>\n  <h1>Hello MeNote</h1>\n  <p>Edit this HTML to see a live preview.</p>\n</body>\n</html>`;
              onChangeDraft(note.id, { content: template });
            }}
            className="px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {t.editor.htmlTemplateBtn}
          </button>
        </div>
      )}

      {/* Code Language Toolbar */}
      {note.format === "code" && (
        <div
          className="px-4 py-1.5 border-b flex items-center gap-2 overflow-x-auto shrink-0 text-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <span
            className="text-[11px] font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            {t.editor.codeLangLabel}
          </span>
          <select
            value={codeLanguage}
            onChange={(e) => {
              const nextLang = e.target.value as CodeLanguageId;
              setCodeLanguage(nextLang);
              saveCodeLangForNote(note.id, nextLang);
            }}
            className="h-6 px-2 rounded-md border text-[11px] outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--bg-input)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value="javascript">JavaScript / JSX</option>
            <option value="typescript">TypeScript / TSX</option>
            <option value="python">Python</option>
            <option value="sql">SQL</option>
            <option value="html">HTML</option>
            <option value="css">CSS</option>
            <option value="json">JSON</option>
            <option value="yaml">YAML</option>
            <option value="xml">XML</option>
            <option value="markdown">Markdown</option>
          </select>
        </div>
      )}

      {/* Find & Replace Bar */}
      {findOpen && (
        <div
          className="px-4 py-2 border-b flex flex-wrap items-center gap-2 shrink-0 text-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div
            className="flex items-center gap-1.5 h-7 px-2 rounded-lg border"
            style={{
              backgroundColor: "var(--bg-input)",
              borderColor: "var(--border-strong)",
            }}
          >
            <Search size={12} style={{ color: "var(--text-muted)" }} />
            <input
              ref={findInputRef}
              type="text"
              value={findQuery}
              onChange={(e) => {
                setFindQuery(e.target.value);
                setCurrentMatchIdx(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  jumpToMatch(
                    e.shiftKey ? currentMatchIdx - 1 : currentMatchIdx + 1,
                  );
                }
              }}
              placeholder={t.editor.findPlaceholder}
              className="w-44 bg-transparent outline-none"
            />
            <span
              className="text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              {findQuery
                ? `${matchOffsets.length ? currentMatchIdx + 1 : 0}/${matchOffsets.length}`
                : ""}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setCaseSensitive((v) => !v)}
            title={t.editor.caseSensitiveTitle}
            className="h-7 px-2 rounded-lg border font-mono text-[11px] cursor-pointer"
            style={{
              backgroundColor: caseSensitive
                ? "var(--accent-soft)"
                : "transparent",
              borderColor: caseSensitive
                ? "var(--accent)"
                : "var(--border-subtle)",
              color: caseSensitive ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            Aa
          </button>

          <button
            type="button"
            onClick={() => jumpToMatch(currentMatchIdx - 1)}
            disabled={!matchOffsets.length}
            className="p-1 rounded-lg border cursor-pointer disabled:opacity-40"
            style={{ borderColor: "var(--border-subtle)" }}
            title={t.editor.prevMatch}
          >
            <ChevronUp size={13} />
          </button>
          <button
            type="button"
            onClick={() => jumpToMatch(currentMatchIdx + 1)}
            disabled={!matchOffsets.length}
            className="p-1 rounded-lg border cursor-pointer disabled:opacity-40"
            style={{ borderColor: "var(--border-subtle)" }}
            title={t.editor.nextMatch}
          >
            <ChevronDown size={13} />
          </button>

          <button
            type="button"
            onClick={() => setReplaceOpen((v) => !v)}
            className="flex items-center gap-1 h-7 px-2 rounded-lg border cursor-pointer"
            style={{
              backgroundColor: replaceOpen
                ? "var(--accent-soft)"
                : "transparent",
              borderColor: replaceOpen
                ? "var(--accent)"
                : "var(--border-subtle)",
              color: replaceOpen ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <Replace size={12} />
            <span>{t.editor.replaceBtn}</span>
          </button>

          {replaceOpen && editable && (
            <>
              <input
                type="text"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                placeholder={t.editor.replacePlaceholder}
                className="h-7 w-40 px-2 rounded-lg border outline-none"
                style={{
                  backgroundColor: "var(--bg-input)",
                  borderColor: "var(--border-strong)",
                }}
              />
              <button
                type="button"
                onClick={handleReplaceCurrent}
                disabled={!matchOffsets.length}
                className="h-7 px-2.5 rounded-lg border cursor-pointer disabled:opacity-40 hover:bg-black/5 dark:hover:bg-white/5"
                style={{ borderColor: "var(--border-strong)" }}
              >
                {t.editor.replaceOne}
              </button>
              <button
                type="button"
                onClick={handleReplaceAll}
                disabled={!matchOffsets.length}
                className="h-7 px-2.5 rounded-lg text-white cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: "var(--accent)" }}
              >
                {t.editor.replaceAll}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setFindOpen(false)}
            className="ml-auto p-1 rounded cursor-pointer opacity-60 hover:opacity-100"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Editor & Preview Split Surface */}
      <div className="flex-1 min-h-0 flex">
        {effectivePane !== "preview" && (
          <div
            className={`relative flex-1 min-w-0 h-full flex overflow-hidden ${
              effectivePane === "split" ? "border-r" : ""
            }`}
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {usesCodeMirror ? (
              <CodeMirrorEditor
                key={note.id}
                ref={cmRef}
                value={note.content}
                readOnly={!editable}
                isDark={isDarkTheme}
                mode={note.format as "json" | "html" | "code"}
                codeLanguage={codeLanguage}
                fontFamily={editorFontFamilyCSS}
                fontSize={settings.editorFontSize}
                ligatures={ligaturesOn}
                showLineNumbers={settings.lineNumbers}
                wordWrap={settings.wordWrap}
                placeholder={
                  note.format === "json"
                    ? t.editor.placeholderJson
                    : note.format === "html"
                      ? t.editor.placeholderHtml
                      : t.editor.placeholderCode
                }
                onChange={(next) => onChangeDraft(note.id, { content: next })}
                onCursorChange={(line, col) => setCursorPos({ line, col })}
                onContextMenu={(ev) =>
                  setEditorCtxMenu({ x: ev.clientX, y: ev.clientY })
                }
                onScroll={syncRightFromRatio}
              />
            ) : (
              <>
                {settings.lineNumbers && (
                  <div
                    ref={gutterRef}
                    className="py-4 px-2.5 text-right select-none overflow-hidden shrink-0 border-r"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                      fontFamily: editorFontFamilyCSS,
                      ...ligatureStyle,
                      fontSize: `${settings.editorFontSize}px`,
                      lineHeight: 1.65,
                      minWidth: "44px",
                    }}
                  >
                    {Array.from({ length: lineCount }, (_, idx) => (
                      <div key={idx}>{idx + 1}</div>
                    ))}
                  </div>
                )}

                <textarea
                  ref={textareaRef}
                  value={note.content}
                  readOnly={!editable}
                  onChange={(e) => {
                    onChangeDraft(note.id, { content: e.target.value });
                    updateCursorStats();
                  }}
                  onKeyDown={handleTextareaKeyDown}
                  onClick={updateCursorStats}
                  onKeyUp={updateCursorStats}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setEditorCtxMenu({ x: e.clientX, y: e.clientY });
                  }}
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    if (gutterRef.current) {
                      gutterRef.current.scrollTop = el.scrollTop;
                    }
                    const max = el.scrollHeight - el.clientHeight;
                    syncRightFromRatio(max > 0 ? el.scrollTop / max : 0);
                  }}
                  spellCheck={false}
                  placeholder={
                    note.format === "markdown"
                      ? t.editor.placeholderMd
                      : note.format === "raw"
                        ? t.editor.placeholderRaw
                        : t.editor.placeholderPlain
                  }
                  className={`flex-1 h-full w-full p-4 bg-transparent outline-none resize-none ${
                    settings.wordWrap
                      ? "whitespace-pre-wrap"
                      : "whitespace-pre overflow-x-auto"
                  }`}
                  style={{
                    color: "var(--text-primary)",
                    fontFamily: editorFontFamilyCSS,
                    ...ligatureStyle,
                    fontSize: `${settings.editorFontSize}px`,
                    lineHeight: 1.65,
                  }}
                />
              </>
            )}
          </div>
        )}

        {note.format === "markdown" && effectivePane !== "edit" && (
          <div
            ref={previewRef}
            onClick={handlePreviewClick}
            onScroll={handleRightPaneScroll}
            className="flex-1 min-w-0 h-full overflow-y-auto p-6 md-preview"
            style={
              {
                backgroundColor: "var(--bg-surface)",
                fontSize: `${settings.editorFontSize}px`,
                fontFamily:
                  settings.editorFontFamily === "sans" ||
                  settings.editorFontFamily === "serif"
                    ? editorFontFamilyCSS
                    : undefined,
                "--editor-code-font": codeFontFamilyCSS,
                "--editor-font-ligatures": ligaturesOn ? "normal" : "none",
                "--editor-font-feature-settings": ligaturesOn
                  ? '"liga" 1, "calt" 1'
                  : '"liga" 0, "calt" 0',
              } as React.CSSProperties
            }
            dangerouslySetInnerHTML={{ __html: renderedMarkdown }}
          />
        )}

        {note.format === "json" && effectivePane !== "edit" && (
          <div className="flex-1 min-w-0 h-full overflow-hidden">
            <JsonPreview
              lang={lang}
              content={note.content}
              codeFontFamily={codeFontFamilyCSS}
              onShowToast={onShowToast}
              scrollContainerRef={jsonPreviewRef}
              onScroll={handleRightPaneScroll}
            />
          </div>
        )}

        {note.format === "html" && effectivePane !== "edit" && (
          <div className="flex-1 min-w-0 h-full overflow-hidden">
            <HtmlPreview lang={lang} content={note.content} />
          </div>
        )}

        {note.format === "code" && effectivePane !== "edit" && (
          <div
            ref={codePreviewRef}
            onClick={handlePreviewClick}
            onScroll={handleRightPaneScroll}
            className="flex-1 min-w-0 h-full overflow-y-auto p-6 md-preview"
            style={
              {
                backgroundColor: "var(--bg-surface)",
                fontSize: `${settings.editorFontSize}px`,
                "--editor-code-font": codeFontFamilyCSS,
                "--editor-font-ligatures": ligaturesOn ? "normal" : "none",
                "--editor-font-feature-settings": ligaturesOn
                  ? '"liga" 1, "calt" 1'
                  : '"liga" 0, "calt" 0',
              } as React.CSSProperties
            }
            dangerouslySetInnerHTML={{ __html: renderedCodePreview }}
          />
        )}
      </div>

      {/* Bottom Status Bar */}
      <footer
        className="h-7 px-3 border-t flex items-center justify-between text-[11px] shrink-0 select-none"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full"
              style={{
                backgroundColor: note.isReadOnly
                  ? "#f59e0b"
                  : saveStatus === "saving"
                    ? "#3b82f6"
                    : "#10b981",
              }}
            />
            <span>
              {note.isReadOnly
                ? t.editor.statusReadOnly
                : saveStatus === "saving"
                  ? t.editor.statusSaving
                  : t.editor.statusSaved}
            </span>
          </span>

          {note.sourcePath && (
            <span
              className="hidden md:inline-flex items-center gap-1 truncate max-w-[320px]"
              title={t.editor.sourceTooltip(note.sourcePath)}
            >
              <HardDrive size={11} className="shrink-0" />
              <span className="truncate">{note.sourcePath}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ lineNumbers: !settings.lineNumbers })
            }
            title={t.editor.lineNumTitle}
            className="hidden sm:inline-flex items-center gap-1 cursor-pointer hover:underline"
            style={{
              color: settings.lineNumbers
                ? "var(--accent)"
                : "var(--text-muted)",
            }}
          >
            <ListOrdered size={11} />
            <span>{t.editor.lineNumBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateSettings({ wordWrap: !settings.wordWrap })}
            title={t.editor.wrapTitle}
            className="hidden sm:inline-flex items-center gap-1 cursor-pointer hover:underline"
            style={{
              color: settings.wordWrap ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            <WrapText size={11} />
            <span>{t.editor.wrapBtn}</span>
          </button>

          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  editorFontSize: Math.max(11, settings.editorFontSize - 1),
                })
              }
              title={t.editor.fontDecrease}
              className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <Minus size={11} />
            </button>
            <span>{settings.editorFontSize}px</span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  editorFontSize: Math.min(26, settings.editorFontSize + 1),
                })
              }
              title={t.editor.fontIncrease}
              className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <Plus size={11} />
            </button>
          </div>

          <span>
            Ln {cursorPos.line}, Col {cursorPos.col}
          </span>
          <span>
            {wordAndChar.words} {t.editor.words}
          </span>
          <span>
            {wordAndChar.chars} {t.editor.chars}
          </span>
          <span className="hidden lg:inline">
            {t.editor.modified}:{" "}
            {formatFullDateTimeLocalized(note.updatedAt, lang)}
          </span>
        </div>
      </footer>

      {editorCtxMenu && (
        <ContextMenu
          x={editorCtxMenu.x}
          y={editorCtxMenu.y}
          items={editorCtxItems}
          onClose={() => setEditorCtxMenu(null)}
        />
      )}
    </main>
  );
};

const FmtBtn: React.FC<{
  icon: React.ReactNode;
  title: string;
  onClick: () => void;
}> = ({ icon, title, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    className="p-1.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer transition-colors"
    style={{ color: "var(--text-secondary)" }}
  >
    {icon}
  </button>
);
