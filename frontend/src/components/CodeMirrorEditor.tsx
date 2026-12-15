import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { EditorState, Compartment, type Extension } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  placeholder as cmPlaceholder,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  HighlightStyle,
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { linter, lintGutter, type Diagnostic } from '@codemirror/lint';
import { tags } from '@lezer/highlight';
import { javascript } from '@codemirror/lang-javascript';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { json, jsonParseLinter } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { python } from '@codemirror/lang-python';
import { sql } from '@codemirror/lang-sql';
import { xml } from '@codemirror/lang-xml';
import { yaml } from '@codemirror/lang-yaml';
import type { CodeLanguageId } from '../utils/format';

export interface CodeMirrorHandle {
  focus: () => void;
  selectRange: (from: number, to: number) => void;
  selectAll: () => void;
  getSelection: () => { from: number; to: number; text: string };
  replaceSelection: (text: string) => void;
  insertSnippet: (prefix: string, suffix?: string, fallback?: string) => void;
  setScrollRatio: (ratio: number) => void;
}

interface CodeMirrorEditorProps {
  value: string;
  readOnly: boolean;
  isDark: boolean;
  mode: 'json' | 'html' | 'code';
  codeLanguage: CodeLanguageId;
  fontFamily: string;
  fontSize: number;
  ligatures: boolean;
  showLineNumbers: boolean;
  wordWrap: boolean;
  placeholder?: string;
  onChange: (next: string) => void;
  onCursorChange: (line: number, col: number) => void;
  onContextMenu: (e: MouseEvent) => void;
  onScroll?: (ratio: number) => void;
}

// Strict GitHub Dark syntax highlighting (replaces One Dark per AGENTS.md)
const githubDarkHighlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: '#f85149', fontWeight: '600' },
  { tag: [tags.name, tags.deleted, tags.character, tags.propertyName, tags.macroName], color: '#e6edf3' },
  { tag: [tags.function(tags.variableName), tags.labelName], color: '#bc8cff' },
  { tag: [tags.color, tags.constant(tags.name), tags.standard(tags.name)], color: '#58a6ff' },
  { tag: [tags.definition(tags.name), tags.separator], color: '#e6edf3' },
  { tag: [tags.typeName, tags.className, tags.number, tags.changed, tags.annotation, tags.modifier, tags.self, tags.namespace], color: '#d29922' },
  { tag: [tags.operator, tags.operatorKeyword, tags.url, tags.escape, tags.regexp, tags.link, tags.special(tags.string)], color: '#58a6ff' },
  { tag: [tags.meta, tags.comment], color: '#8b949e', fontStyle: 'italic' },
  { tag: tags.strong, fontWeight: 'bold', color: '#e6edf3' },
  { tag: tags.emphasis, fontStyle: 'italic', color: '#e6edf3' },
  { tag: tags.link, textDecoration: 'underline', color: '#58a6ff' },
  { tag: tags.heading, fontWeight: 'bold', color: '#58a6ff' },
  { tag: [tags.atom, tags.bool, tags.special(tags.variableName)], color: '#58a6ff' },
  { tag: [tags.processingInstruction, tags.string, tags.inserted], color: '#3fb950' },
  { tag: tags.invalid, color: '#f85149' },
]);

const lightHighlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: '#cf222e', fontWeight: '600' },
  { tag: [tags.name, tags.deleted, tags.character, tags.propertyName, tags.macroName], color: '#1f2328' },
  { tag: [tags.function(tags.variableName), tags.labelName], color: '#8250df' },
  { tag: [tags.color, tags.constant(tags.name), tags.standard(tags.name)], color: '#0550ae' },
  { tag: [tags.definition(tags.name), tags.separator], color: '#24292f' },
  { tag: [tags.typeName, tags.className, tags.number, tags.changed, tags.annotation, tags.modifier, tags.self, tags.namespace], color: '#953800' },
  { tag: [tags.operator, tags.operatorKeyword, tags.url, tags.escape, tags.regexp, tags.link, tags.special(tags.string)], color: '#0550ae' },
  { tag: [tags.meta, tags.comment], color: '#59636e', fontStyle: 'italic' },
  { tag: tags.strong, fontWeight: 'bold' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.link, textDecoration: 'underline' },
  { tag: tags.heading, fontWeight: 'bold', color: '#0550ae' },
  { tag: [tags.atom, tags.bool, tags.special(tags.variableName)], color: '#0550ae' },
  { tag: [tags.processingInstruction, tags.string, tags.inserted], color: '#116329' },
  { tag: tags.invalid, color: '#cf222e' },
]);

function resolveLanguageExtension(mode: 'json' | 'html' | 'code', codeLang: CodeLanguageId): Extension {
  if (mode === 'json') return [json(), linter(jsonParseLinter()), lintGutter()];
  if (mode === 'html') return html({ matchClosingTags: true, autoCloseTags: true });

  switch (codeLang) {
    case 'javascript':
      return javascript({ jsx: true });
    case 'typescript':
      return javascript({ jsx: true, typescript: true });
    case 'python':
      return python();
    case 'sql':
      return sql();
    case 'css':
      return css();
    case 'xml':
      return xml();
    case 'yaml':
      return yaml();
    case 'json':
      return [json(), linter(jsonParseLinter() as unknown as () => Diagnostic[]), lintGutter()];
    case 'html':
      return html();
    case 'markdown':
      return markdown();
    default:
      return javascript({ jsx: true, typescript: true });
  }
}

export const CodeMirrorEditor = React.forwardRef<CodeMirrorHandle, CodeMirrorEditorProps>(
  (
    {
      value,
      readOnly,
      isDark,
      mode,
      codeLanguage,
      fontFamily,
      fontSize,
      ligatures,
      showLineNumbers,
      wordWrap,
      placeholder,
      onChange,
      onCursorChange,
      onContextMenu,
      onScroll,
    },
    ref
  ) => {
    const hostRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const isSyncingExternalRef = useRef(false);
    const suppressScrollRef = useRef(false);
    const onChangeRef = useRef(onChange);
    const onCursorRef = useRef(onCursorChange);
    const onCtxRef = useRef(onContextMenu);
    const onScrollRef = useRef(onScroll);
    onChangeRef.current = onChange;
    onCursorRef.current = onCursorChange;
    onCtxRef.current = onContextMenu;
    onScrollRef.current = onScroll;

    const langComp = useRef(new Compartment()).current;
    const themeComp = useRef(new Compartment()).current;
    const styleComp = useRef(new Compartment()).current;
    const gutterComp = useRef(new Compartment()).current;
    const wrapComp = useRef(new Compartment()).current;
    const readOnlyComp = useRef(new Compartment()).current;
    const placeholderComp = useRef(new Compartment()).current;

    const buildStyleTheme = (ff: string, fs: number, lig: boolean, dark: boolean) =>
      EditorView.theme(
        {
          '&': {
            height: '100%',
            width: '100%',
            fontSize: `${fs}px`,
            fontFamily: ff,
            backgroundColor: 'var(--bg-app)',
            color: 'var(--text-primary)',
          },
          '.cm-scroller': {
            overflow: 'auto',
            fontFamily: ff,
            fontVariantLigatures: lig ? 'normal' : 'none',
            fontFeatureSettings: lig ? '"liga" 1, "calt" 1' : '"liga" 0, "calt" 0',
            lineHeight: '1.65',
          },
          '.cm-content': {
            padding: '14px 8px',
            caretColor: 'var(--accent)',
          },
          '.cm-gutters': {
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-muted)',
            borderRight: '1px solid var(--border-subtle)',
            fontFamily: ff,
          },
          '.cm-activeLineGutter': {
            backgroundColor: 'var(--bg-hover)',
            color: 'var(--text-primary)',
          },
          '.cm-activeLine': {
            backgroundColor: dark ? 'rgba(48, 54, 61, 0.35)' : 'rgba(15, 23, 42, 0.03)',
          },
          '&.cm-focused': {
            outline: 'none',
          },
          '.cm-selectionBackground, ::selection': {
            backgroundColor: 'var(--accent-soft) !important',
          },
          '.cm-cursor': {
            borderLeftColor: 'var(--accent)',
          },
          '.cm-tooltip': {
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            color: 'var(--text-primary)',
          },
          '.cm-panels': {
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            borderColor: 'var(--border-strong)',
          },
        },
        { dark }
      );

    useEffect(() => {
      if (!hostRef.current) return;

      const state = EditorState.create({
        doc: value,
        extensions: [
          history(),
          drawSelection(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          foldGutter(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          keymap.of([
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            ...foldKeymap,
            indentWithTab,
          ]),
          langComp.of(resolveLanguageExtension(mode, codeLanguage)),
          themeComp.of(syntaxHighlighting(isDark ? githubDarkHighlightStyle : lightHighlightStyle)),
          styleComp.of(buildStyleTheme(fontFamily, fontSize, ligatures, isDark)),
          gutterComp.of(showLineNumbers ? lineNumbers() : []),
          wrapComp.of(wordWrap ? EditorView.lineWrapping : []),
          readOnlyComp.of([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]),
          placeholderComp.of(placeholder ? cmPlaceholder(placeholder) : []),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !isSyncingExternalRef.current) {
              onChangeRef.current(update.state.doc.toString());
            }
            if (update.selectionSet || update.docChanged) {
              const head = update.state.selection.main.head;
              const line = update.state.doc.lineAt(head);
              onCursorRef.current(line.number, head - line.from + 1);
            }
          }),
          EditorView.domEventHandlers({
            contextmenu: (event) => {
              event.preventDefault();
              onCtxRef.current(event);
              return true;
            },
          }),
        ],
      });

      const view = new EditorView({
        state,
        parent: hostRef.current,
      });
      viewRef.current = view;

      const handleScrollerScroll = () => {
        if (suppressScrollRef.current) return;
        const scroller = view.scrollDOM;
        const max = scroller.scrollHeight - scroller.clientHeight;
        onScrollRef.current?.(max > 0 ? scroller.scrollTop / max : 0);
      };
      view.scrollDOM.addEventListener('scroll', handleScrollerScroll, { passive: true });

      return () => {
        view.scrollDOM.removeEventListener('scroll', handleScrollerScroll);
        view.destroy();
        viewRef.current = null;
      };
      // Mount once; prop changes synchronize via compartments below
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const cur = view.state.doc.toString();
      if (cur !== value) {
        isSyncingExternalRef.current = true;
        try {
          view.dispatch({
            changes: { from: 0, to: cur.length, insert: value },
          });
        } finally {
          isSyncingExternalRef.current = false;
        }
      }
    }, [value]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: langComp.reconfigure(resolveLanguageExtension(mode, codeLanguage)),
      });
    }, [mode, codeLanguage, langComp]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: [
          themeComp.reconfigure(syntaxHighlighting(isDark ? githubDarkHighlightStyle : lightHighlightStyle)),
          styleComp.reconfigure(buildStyleTheme(fontFamily, fontSize, ligatures, isDark)),
        ],
      });
    }, [isDark, fontFamily, fontSize, ligatures, themeComp, styleComp]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: gutterComp.reconfigure(showLineNumbers ? lineNumbers() : []),
      });
    }, [showLineNumbers, gutterComp]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: wrapComp.reconfigure(wordWrap ? EditorView.lineWrapping : []),
      });
    }, [wordWrap, wrapComp]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: readOnlyComp.reconfigure([
          EditorState.readOnly.of(readOnly),
          EditorView.editable.of(!readOnly),
        ]),
      });
    }, [readOnly, readOnlyComp]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: placeholderComp.reconfigure(placeholder ? cmPlaceholder(placeholder) : []),
      });
    }, [placeholder, placeholderComp]);

    useImperativeHandle(ref, () => ({
      focus: () => viewRef.current?.focus(),
      selectRange: (from: number, to: number) => {
        const view = viewRef.current;
        if (!view) return;
        const max = view.state.doc.length;
        const safeFrom = Math.max(0, Math.min(from, max));
        const safeTo = Math.max(0, Math.min(to, max));
        view.focus();
        view.dispatch({
          selection: { anchor: safeFrom, head: safeTo },
          effects: EditorView.scrollIntoView(safeFrom, { y: 'center' }),
        });
      },
      selectAll: () => {
        const view = viewRef.current;
        if (!view) return;
        view.focus();
        view.dispatch({
          selection: { anchor: 0, head: view.state.doc.length },
        });
      },
      getSelection: () => {
        const view = viewRef.current;
        if (!view) return { from: 0, to: 0, text: '' };
        const sel = view.state.selection.main;
        return {
          from: sel.from,
          to: sel.to,
          text: view.state.sliceDoc(sel.from, sel.to),
        };
      },
      replaceSelection: (text: string) => {
        const view = viewRef.current;
        if (!view) return;
        const sel = view.state.selection.main;
        view.dispatch({
          changes: { from: sel.from, to: sel.to, insert: text },
          selection: { anchor: sel.from + text.length },
        });
        view.focus();
      },
      insertSnippet: (prefix: string, suffix = '', fallback = '') => {
        const view = viewRef.current;
        if (!view) return;
        const sel = view.state.selection.main;
        const selected = view.state.sliceDoc(sel.from, sel.to) || fallback;
        const insertText = prefix + selected + suffix;
        view.dispatch({
          changes: { from: sel.from, to: sel.to, insert: insertText },
          selection: {
            anchor: sel.from + prefix.length,
            head: sel.from + prefix.length + selected.length,
          },
        });
        view.focus();
      },
      setScrollRatio: (ratio: number) => {
        const view = viewRef.current;
        if (!view) return;
        const scroller = view.scrollDOM;
        const max = scroller.scrollHeight - scroller.clientHeight;
        if (max <= 0) return;
        const clamped = Math.max(0, Math.min(1, ratio));
        suppressScrollRef.current = true;
        scroller.scrollTop = Math.round(clamped * max);
        window.requestAnimationFrame(() => {
          suppressScrollRef.current = false;
        });
      },
    }));

    return <div ref={hostRef} className="w-full h-full overflow-hidden" />;
  }
);

CodeMirrorEditor.displayName = 'CodeMirrorEditor';
