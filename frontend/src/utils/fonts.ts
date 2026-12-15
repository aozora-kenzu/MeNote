import type React from 'react';

export interface BundledFontOption {
  id: string;
  label: string;
  cssFamily: string;
  supportsLigatures: boolean;
}

const DEFAULT_MONO_STACK = "'IoskeleyMono', 'Ioskeley Mono', 'JetBrains Mono', Consolas, monospace";
const SANS_STACK = "'Segoe UI', 'Inter', system-ui, sans-serif";
const SERIF_STACK = "Georgia, Cambria, 'Times New Roman', serif";

export const BUNDLED_DEV_FONTS: BundledFontOption[] = [
  {
    id: 'IoskeleyMono',
    label: 'IoskeleyMono (Default Ligatures)',
    cssFamily: DEFAULT_MONO_STACK,
    supportsLigatures: true,
  },
  {
    id: 'JetBrains Mono',
    label: 'JetBrains Mono (Ligatures)',
    cssFamily: "'JetBrains Mono', 'IoskeleyMono', Consolas, monospace",
    supportsLigatures: true,
  },
  {
    id: 'Fira Code',
    label: 'Fira Code (Ligatures)',
    cssFamily: "'Fira Code', 'IoskeleyMono', Consolas, monospace",
    supportsLigatures: true,
  },
  {
    id: 'Iosevka',
    label: 'Iosevka (Ligatures)',
    cssFamily: "'Iosevka', 'IoskeleyMono', Consolas, monospace",
    supportsLigatures: true,
  },
  {
    id: 'IBM Plex Mono',
    label: 'IBM Plex Mono',
    cssFamily: "'IBM Plex Mono', 'IoskeleyMono', Consolas, monospace",
    supportsLigatures: false,
  },
  {
    id: 'Source Code Pro',
    label: 'Source Code Pro',
    cssFamily: "'Source Code Pro', 'IoskeleyMono', Consolas, monospace",
    supportsLigatures: false,
  },
  {
    id: 'Inconsolata',
    label: 'Inconsolata',
    cssFamily: "'Inconsolata', 'IoskeleyMono', Consolas, monospace",
    supportsLigatures: false,
  },
];

const BUNDLED_MAP = new Map<string, BundledFontOption>(
  BUNDLED_DEV_FONTS.map((f) => [f.id.toLowerCase(), f])
);

function escapeCssFontName(name: string): string {
  return name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function buildCustomFontStack(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return DEFAULT_MONO_STACK;
  }
  const lower = trimmed.toLowerCase();
  if (lower === 'ioskeleymono' || lower === 'ioskeley mono') {
    return DEFAULT_MONO_STACK;
  }
  const safe = escapeCssFontName(trimmed);
  return `'${safe}', 'IoskeleyMono', Consolas, monospace`;
}

/**
 * Resolves the CSS font-family stack for the editor textarea & line-number gutter.
 */
export function resolveEditorFontFamily(editorFontFamily?: string): string {
  const key = (editorFontFamily || 'IoskeleyMono').trim();
  if (key === 'mono' || key.toLowerCase() === 'ioskeleymono' || key.toLowerCase() === 'ioskeley mono') {
    return DEFAULT_MONO_STACK;
  }
  if (key === 'sans') {
    return SANS_STACK;
  }
  if (key === 'serif') {
    return SERIF_STACK;
  }
  const bundled = BUNDLED_MAP.get(key.toLowerCase());
  if (bundled) {
    return bundled.cssFamily;
  }
  return buildCustomFontStack(key);
}

/**
 * Resolves the CSS font-family stack for Markdown code blocks & inline code.
 * Keeps code blocks monospace even when the user writes prose in Sans or Serif.
 */
export function resolveCodeFontFamily(editorFontFamily?: string): string {
  const key = (editorFontFamily || 'IoskeleyMono').trim();
  if (!key || key === 'mono' || key === 'sans' || key === 'serif') {
    return DEFAULT_MONO_STACK;
  }
  return resolveEditorFontFamily(key);
}

/**
 * Returns React inline CSS properties to enable or disable programming ligatures.
 */
export function resolveLigatureStyle(enabled?: boolean): React.CSSProperties {
  const on = enabled !== false;
  return {
    fontVariantLigatures: on ? 'normal' : 'none',
    fontFeatureSettings: on ? '"liga" 1, "calt" 1' : '"liga" 0, "calt" 0',
  };
}

export function isBundledFontName(name: string): boolean {
  const lower = name.trim().toLowerCase();
  if (lower === 'ioskeley mono') return true;
  return BUNDLED_MAP.has(lower);
}
