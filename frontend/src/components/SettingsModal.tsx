import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  Palette,
  FolderSync,
  Shield,
  Database,
  Info,
  Sun,
  Moon,
  Monitor,
  Upload,
  FolderUp,
  RefreshCw,
  Trash2,
  ExternalLink,
  Archive,
  Lock,
  RotateCcw,
  Languages,
  Keyboard,
  Send,
  CheckCircle2,
  AlertCircle,
  Download,
  User,
} from "lucide-react";
import brandLogo from "../assets/brand.png";
import {
  ApplyUpdateAndRestart,
  CheckForUpdates,
  GetAppInfo,
  ListSystemFonts,
  OpenExternalURL,
  OpenFolder,
} from "../../wailsjs/go/main/App";
import { EventsOn } from "../../wailsjs/runtime/runtime";
import type {
  AppInfo,
  AppSettings,
  StorageInfo,
  SystemFont,
  UpdateCheckResult,
  UpdateProgress,
  WatchedFolder,
} from "../types";
import { formatBytes } from "../utils/format";
import {
  BUNDLED_DEV_FONTS,
  isBundledFontName,
  resolveEditorFontFamily,
  resolveLigatureStyle,
} from "../utils/fonts";
import { formatFullDateTimeLocalized, getMessages, type Lang } from "../i18n";

interface SettingsModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  watchedFolders: WatchedFolder[];
  onImportFiles: () => void;
  onImportFolder: () => void;
  onAddWatchedFolder: (recursive: boolean, autoWriteBack: boolean) => void;
  onSyncWatchedFolder: (id: string) => void;
  onToggleWriteBack: (id: string) => void;
  onRemoveWatchedFolder: (id: string) => void;
  storageInfo: StorageInfo | null;
  onRefreshStorage: () => void;
  onOpenBackupModal: (initialTab: "backup" | "restore") => void;
  onExportAllZip: () => void;
  onOpenDataFolder: () => void;
  onSetAppPIN: (currentPin: string, newPin: string) => Promise<void>;
  onDisableAppPIN: (currentPin: string) => Promise<void>;
  onLockAllNotes: () => void;
  initialUpdateResult?: UpdateCheckResult | null;
  onUpdateResult?: (res: UpdateCheckResult) => void;
}

type TabKey =
  | "appearance"
  | "drive"
  | "security"
  | "backup"
  | "shortcuts"
  | "about";

export const SettingsModal: React.FC<SettingsModalProps> = ({
  lang,
  open,
  onClose,
  settings,
  onUpdateSettings,
  watchedFolders,
  onImportFiles,
  onImportFolder,
  onAddWatchedFolder,
  onSyncWatchedFolder,
  onToggleWriteBack,
  onRemoveWatchedFolder,
  storageInfo,
  onRefreshStorage,
  onOpenBackupModal,
  onExportAllZip,
  onOpenDataFolder,
  onSetAppPIN,
  onDisableAppPIN,
  onLockAllNotes,
  initialUpdateResult,
  onUpdateResult,
}) => {
  const t = getMessages(lang);
  const [tab, setTab] = useState<TabKey>("appearance");
  const [watchRecursive, setWatchRecursive] = useState(true);
  const [watchWriteBack, setWatchWriteBack] = useState(false);

  const [curPin, setCurPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [pinMsg, setPinMsg] = useState("");
  const [pinErr, setPinErr] = useState("");
  const [systemFonts, setSystemFonts] = useState<SystemFont[]>([]);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgress | null>(
    null,
  );
  const [updateApplyErr, setUpdateApplyErr] = useState("");
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(
    initialUpdateResult || null,
  );

  useEffect(() => {
    if (initialUpdateResult) {
      setUpdateResult(initialUpdateResult);
    }
  }, [initialUpdateResult]);

  useEffect(() => {
    if (!open) return;
    const offProgress = EventsOn(
      "app:update-progress",
      (p: UpdateProgress) => {
        if (p) setUpdateProgress(p);
      },
    );
    return () => {
      offProgress();
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      onRefreshStorage();
      setCurPin("");
      setNewPin("");
      setPinMsg("");
      setPinErr("");
      setUpdateApplyErr("");
      ListSystemFonts()
        .then((fonts) => setSystemFonts(Array.isArray(fonts) ? fonts : []))
        .catch(() => {});
      GetAppInfo()
        .then((info) => setAppInfo(info as AppInfo))
        .catch(() => {});
    }
  }, [open]);

  const handleCheckUpdate = async () => {
    if (checkingUpdate || applyingUpdate) return;
    setCheckingUpdate(true);
    setUpdateApplyErr("");
    try {
      const res = (await CheckForUpdates()) as UpdateCheckResult;
      setUpdateResult(res);
      onUpdateResult?.(res);
    } catch (err: any) {
      const errRes: UpdateCheckResult = {
        currentVersion: appInfo?.version || "1.2.0",
        latestVersion: "",
        hasUpdate: false,
        releaseUrl: "https://github.com/aozora-kenzu/MeNote/releases",
        releaseName: "",
        releaseNotes: "",
        publishedAt: "",
        downloadUrl: "",
        assetName: "",
        checksumUrl: "",
        checksumAsset: "",
        canAutoUpdate: false,
        checkedAt: new Date().toISOString(),
        status: "error",
        error: String(err || "Error"),
      };
      setUpdateResult(errRes);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleApplyUpdate = async () => {
    if (applyingUpdate || !updateResult?.downloadUrl) return;
    setApplyingUpdate(true);
    setUpdateApplyErr("");
    setUpdateProgress({
      phase: "downloading",
      downloaded: 0,
      total: 0,
      percent: 0,
      message: "",
    });
    try {
      await ApplyUpdateAndRestart(
        updateResult.downloadUrl,
        updateResult.assetName || "",
        updateResult.checksumUrl || "",
      );
    } catch (err: any) {
      setUpdateApplyErr(String(err || "Error"));
      setApplyingUpdate(false);
    }
  };

  const systemMonoFonts = useMemo(
    () => systemFonts.filter((f) => f.monospace && !isBundledFontName(f.name)),
    [systemFonts],
  );

  const showCustomFontOption = useMemo(() => {
    const val = (settings.editorFontFamily || "").trim();
    if (!val || val === "mono" || val === "sans" || val === "serif")
      return false;
    if (isBundledFontName(val)) return false;
    return !systemMonoFonts.some(
      (f) => f.name.toLowerCase() === val.toLowerCase(),
    );
  }, [settings.editorFontFamily, systemMonoFonts]);

  if (!open) return null;

  const accents = [
    { id: "blue", label: "GitHub Blue", color: "#58a6ff" },
    { id: "green", label: "GitHub Green", color: "#3fb950" },
    { id: "red", label: "GitHub Red", color: "#f85149" },
    { id: "orange", label: "Amber Orange", color: "#d29922" },
    { id: "purple", label: "GitHub Purple", color: "#bc8cff" },
    { id: "yellow", label: "Gold Yellow", color: "#e3b341" },
  ];

  const navItems: { id: TabKey; label: string; icon: React.ReactNode }[] = [
    {
      id: "appearance",
      label: t.settings.tabs.appearance,
      icon: <Palette size={15} />,
    },
    {
      id: "drive",
      label: t.settings.tabs.drive,
      icon: <FolderSync size={15} />,
    },
    {
      id: "security",
      label: t.settings.tabs.security,
      icon: <Shield size={15} />,
    },
    {
      id: "backup",
      label: t.settings.tabs.backup,
      icon: <Database size={15} />,
    },
    {
      id: "shortcuts",
      label: t.settings.tabs.shortcuts,
      icon: <Keyboard size={15} />,
    },
    { id: "about", label: t.settings.tabs.about, icon: <Info size={15} /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-3xl h-[580px] rounded-2xl border flex overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-lg)",
        }}
      >
        {/* Left Settings Nav */}
        <div
          className="w-52 shrink-0 border-r p-3 flex flex-col justify-between"
          style={{
            backgroundColor: "var(--bg-app)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="space-y-1">
            <div
              className="px-2.5 py-2 text-xs font-bold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {t.settings.title}
            </div>
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {item.icon}
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.id === "about" && updateResult?.hasUpdate && (
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: "#3fb950" }}
                    />
                  )}
                </button>
              );
            })}
          </div>
          <div
            className="px-2.5 py-2 text-[11px]"
            style={{ color: "var(--text-muted)" }}
          >
            MeNote Portable v{appInfo?.version || "1.2.0"}
          </div>
        </div>

        {/* Right Content Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div
            className="px-5 py-3.5 border-b flex items-center justify-between shrink-0"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <h2 className="text-sm font-bold">
              {navItems.find((n) => n.id === tab)?.label}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
            {tab === "appearance" && (
              <>
                <section className="space-y-2">
                  <label className="font-semibold flex items-center gap-1.5">
                    <Languages size={14} style={{ color: "var(--accent)" }} />
                    <span>{t.settings.languageLabel}</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: "en", label: t.settings.langEn },
                      { id: "id", label: t.settings.langId },
                    ].map((opt) => {
                      const active = settings.language === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateSettings({ language: opt.id })}
                          className="h-9 rounded-xl border font-semibold cursor-pointer transition-colors"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-input)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="space-y-2">
                  <label className="font-semibold block">
                    {t.settings.themeLabel}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      {
                        id: "dark",
                        label: t.settings.themeDark,
                        icon: <Moon size={15} />,
                      },
                      {
                        id: "light",
                        label: t.settings.themeLight,
                        icon: <Sun size={15} />,
                      },
                      {
                        id: "system",
                        label: t.settings.themeSystem,
                        icon: <Monitor size={15} />,
                      },
                    ].map((opt) => {
                      const active = settings.theme === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateSettings({ theme: opt.id })}
                          className="flex items-center justify-center gap-2 h-10 rounded-xl border font-medium cursor-pointer transition-colors"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-input)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          {opt.icon}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="space-y-2">
                  <label className="font-semibold block">
                    {t.settings.accentLabel}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {accents.map((a) => {
                      const active = settings.accent === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => onUpdateSettings({ accent: a.id })}
                          className="flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? "var(--bg-hover)"
                              : "var(--bg-input)",
                            borderColor: active
                              ? a.color
                              : "var(--border-subtle)",
                          }}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full"
                            style={{ backgroundColor: a.color }}
                          />
                          <span className="font-medium">{a.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="font-semibold block">
                      {t.settings.defaultFormatLabel}
                    </label>
                    <select
                      value={settings.defaultFormat}
                      onChange={(e) =>
                        onUpdateSettings({ defaultFormat: e.target.value })
                      }
                      className="w-full h-9 px-3 rounded-xl border outline-none"
                      style={{
                        backgroundColor: "var(--bg-input)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <option value="markdown">{t.settings.fmtMdOption}</option>
                      <option value="plain">{t.settings.fmtPlainOption}</option>
                      <option value="raw">{t.settings.fmtRawOption}</option>
                      <option value="json">{t.settings.fmtJsonOption}</option>
                      <option value="html">{t.settings.fmtHtmlOption}</option>
                      <option value="code">{t.settings.fmtCodeOption}</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-semibold block">
                      {t.settings.fontFamilyLabel}
                    </label>
                    <select
                      value={settings.editorFontFamily}
                      onChange={(e) =>
                        onUpdateSettings({ editorFontFamily: e.target.value })
                      }
                      className="w-full h-9 px-3 rounded-xl border outline-none"
                      style={{
                        backgroundColor: "var(--bg-input)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <optgroup label={t.settings.fontGroupPresets}>
                        <option value="mono">
                          {t.settings.fontMonoOption}
                        </option>
                        <option value="sans">
                          {t.settings.fontSansOption}
                        </option>
                        <option value="serif">
                          {t.settings.fontSerifOption}
                        </option>
                      </optgroup>
                      <optgroup label={t.settings.fontGroupBundled}>
                        {BUNDLED_DEV_FONTS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </optgroup>
                      {systemMonoFonts.length > 0 && (
                        <optgroup label={t.settings.fontGroupSystemMono}>
                          {systemMonoFonts.map((f) => (
                            <option key={f.name} value={f.name}>
                              {f.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {showCustomFontOption && (
                        <optgroup label={t.settings.fontGroupCustom}>
                          <option value={settings.editorFontFamily}>
                            {settings.editorFontFamily}
                          </option>
                        </optgroup>
                      )}
                    </select>
                  </div>
                </section>

                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold">
                      {t.settings.fontSizeLabel}
                    </label>
                    <span
                      style={{ color: "var(--accent)" }}
                      className="font-bold"
                    >
                      {settings.editorFontSize} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={11}
                    max={24}
                    value={settings.editorFontSize}
                    onChange={(e) =>
                      onUpdateSettings({
                        editorFontSize: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[var(--accent)]"
                  />
                </section>

                <section
                  className="space-y-2.5 pt-2 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <ToggleRow
                    label={t.settings.fontLigaturesToggle}
                    checked={settings.fontLigatures !== false}
                    onChange={(v) => onUpdateSettings({ fontLigatures: v })}
                  />
                  <ToggleRow
                    label={t.settings.lineNumbersToggle}
                    checked={settings.lineNumbers}
                    onChange={(v) => onUpdateSettings({ lineNumbers: v })}
                  />
                  <ToggleRow
                    label={t.settings.wordWrapToggle}
                    checked={settings.wordWrap}
                    onChange={(v) => onUpdateSettings({ wordWrap: v })}
                  />
                </section>

                <section
                  className="rounded-xl border overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-input)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div
                    className="px-3 py-1.5 border-b flex items-center justify-between text-[11px]"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <span className="font-medium">
                      {t.settings.fontPreviewLabel}
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className="px-1.5 py-0.5 rounded border text-[10px]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {settings.editorFontFamily === "mono"
                          ? "IoskeleyMono"
                          : settings.editorFontFamily}
                      </span>
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                        style={{
                          backgroundColor:
                            settings.fontLigatures !== false
                              ? "var(--accent-soft)"
                              : "transparent",
                          color:
                            settings.fontLigatures !== false
                              ? "var(--accent)"
                              : "var(--text-muted)",
                        }}
                      >
                        {settings.fontLigatures !== false
                          ? t.settings.fontPreviewLigOn
                          : t.settings.fontPreviewLigOff}
                      </span>
                    </div>
                  </div>
                  <pre
                    className="px-3 py-2.5 overflow-x-auto leading-relaxed select-text"
                    style={{
                      fontFamily: resolveEditorFontFamily(
                        settings.editorFontFamily,
                      ),
                      ...resolveLigatureStyle(settings.fontLigatures !== false),
                      fontSize: `${Math.min(Math.max(settings.editorFontSize, 12), 18)}px`,
                      color: "var(--text-primary)",
                    }}
                  >{`const devFont = (x: number) => x !== 0 && x >= 10 || x <= -1;\n// Ligatures: -> => <-> !== === >= <= != :: /* 0Oo 1Il */`}</pre>
                </section>
              </>
            )}

            {tab === "drive" && (
              <>
                <section
                  className="p-3.5 rounded-xl border space-y-3"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="font-semibold">
                    {t.settings.quickImportTitle}
                  </div>
                  <p style={{ color: "var(--text-secondary)" }}>
                    {t.settings.quickImportDesc}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onImportFiles}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl border font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                      style={{ borderColor: "var(--border-strong)" }}
                    >
                      <Upload size={14} />
                      <span>{t.settings.importFilesBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onImportFolder}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl border font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                      style={{ borderColor: "var(--border-strong)" }}
                    >
                      <FolderUp size={14} />
                      <span>{t.settings.importFolderBtn}</span>
                    </button>
                  </div>
                </section>

                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold">
                        {t.settings.watchTitle}
                      </div>
                      <div style={{ color: "var(--text-secondary)" }}>
                        {t.settings.watchDesc}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onAddWatchedFolder(watchRecursive, watchWriteBack)
                      }
                      className="px-3 py-1.5 rounded-xl font-semibold text-white cursor-pointer shrink-0 hover:opacity-90"
                      style={{ backgroundColor: "var(--accent)" }}
                    >
                      {t.settings.pickWatchFolderBtn}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-4 px-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={watchRecursive}
                        onChange={(e) => setWatchRecursive(e.target.checked)}
                        className="accent-[var(--accent)]"
                      />
                      <span>{t.settings.watchRecursive}</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={watchWriteBack}
                        onChange={(e) => setWatchWriteBack(e.target.checked)}
                        className="accent-[var(--accent)]"
                      />
                      <span>{t.settings.watchWriteBack}</span>
                    </label>
                  </div>

                  {watchedFolders.length === 0 ? (
                    <div
                      className="p-6 text-center rounded-xl border border-dashed"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {t.settings.noWatched}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {watchedFolders.map((wf) => (
                        <div
                          key={wf.id}
                          className="p-3 rounded-xl border flex items-center justify-between gap-3"
                          style={{
                            backgroundColor: "var(--bg-input)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="font-semibold truncate">
                              {wf.path}
                            </div>
                            <div
                              className="text-[11px] flex flex-wrap items-center gap-2"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <span>
                                {t.settings.folderPrefix}:{" "}
                                {wf.folderName || "-"}
                              </span>
                              <span>
                                •{" "}
                                {wf.recursive
                                  ? t.settings.recursiveYes
                                  : t.settings.recursiveNo}
                              </span>
                              <span>
                                • {t.settings.lastSyncPrefix}:{" "}
                                {wf.lastSyncedAt
                                  ? formatFullDateTimeLocalized(
                                      wf.lastSyncedAt,
                                      lang,
                                    )
                                  : t.settings.never}
                              </span>
                            </div>
                            <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer pt-0.5">
                              <input
                                type="checkbox"
                                checked={wf.autoWriteBack}
                                onChange={() => onToggleWriteBack(wf.id)}
                                className="accent-[var(--accent)]"
                              />
                              <span>{t.settings.twoWaySync}</span>
                            </label>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onSyncWatchedFolder(wf.id)}
                              title={t.settings.syncNowTitle}
                              className="p-2 rounded-lg border cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                              style={{ borderColor: "var(--border-subtle)" }}
                            >
                              <RefreshCw size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveWatchedFolder(wf.id)}
                              title={t.settings.removeWatchTitle}
                              className="p-2 rounded-lg border text-[#f85149] cursor-pointer hover:bg-[#f85149]/10"
                              style={{ borderColor: "var(--border-subtle)" }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {tab === "security" && (
              <>
                <section
                  className="p-4 rounded-xl border space-y-3"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold flex items-center gap-2">
                        <Lock size={14} style={{ color: "var(--accent)" }} />
                        <span>{t.settings.appPinTitle}</span>
                      </div>
                      <div
                        className="mt-0.5"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {t.settings.statusLabel}{" "}
                        <strong
                          style={{
                            color: settings.appLockEnabled
                              ? "#3fb950"
                              : "var(--text-muted)",
                          }}
                        >
                          {settings.appLockEnabled
                            ? t.settings.statusActive
                            : t.settings.statusInactive}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {settings.appLockEnabled && (
                      <input
                        type="password"
                        value={curPin}
                        onChange={(e) => setCurPin(e.target.value)}
                        placeholder={t.settings.curPinPlaceholder}
                        className="h-9 px-3 rounded-xl border outline-none"
                        style={{
                          backgroundColor: "var(--bg-input)",
                          borderColor: "var(--border-strong)",
                        }}
                      />
                    )}
                    <input
                      type="password"
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value)}
                      placeholder={
                        settings.appLockEnabled
                          ? t.settings.newPinPlaceholder
                          : t.settings.createPinPlaceholder
                      }
                      className="h-9 px-3 rounded-xl border outline-none"
                      style={{
                        backgroundColor: "var(--bg-input)",
                        borderColor: "var(--border-strong)",
                      }}
                    />
                  </div>

                  {pinErr && <div className="text-[#f85149]">{pinErr}</div>}
                  {pinMsg && <div className="text-[#3fb950]">{pinMsg}</div>}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setPinErr("");
                        setPinMsg("");
                        if (!newPin.trim()) {
                          setPinErr(t.settings.pinEmptyErr);
                          return;
                        }
                        try {
                          await onSetAppPIN(curPin, newPin);
                          setCurPin("");
                          setNewPin("");
                          setPinMsg(t.settings.pinSavedMsg);
                        } catch (err: any) {
                          setPinErr(String(err || t.settings.pinSaveErr));
                        }
                      }}
                      className="px-3.5 py-2 rounded-xl font-semibold text-white cursor-pointer hover:opacity-90"
                      style={{ backgroundColor: "var(--accent)" }}
                    >
                      {settings.appLockEnabled
                        ? t.settings.changePinBtn
                        : t.settings.enablePinBtn}
                    </button>

                    {settings.appLockEnabled && (
                      <button
                        type="button"
                        onClick={async () => {
                          setPinErr("");
                          setPinMsg("");
                          try {
                            await onDisableAppPIN(curPin);
                            setCurPin("");
                            setNewPin("");
                            setPinMsg(t.settings.pinDisabledMsg);
                          } catch (err: any) {
                            setPinErr(String(err || t.settings.pinWrongErr));
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl border font-medium text-[#f85149] cursor-pointer hover:bg-[#f85149]/10"
                        style={{ borderColor: "var(--border-strong)" }}
                      >
                        {t.settings.disablePinBtn}
                      </button>
                    )}
                  </div>
                </section>

                <section
                  className="p-4 rounded-xl border flex items-center justify-between gap-4"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div>
                    <div className="font-semibold">
                      {t.settings.lockAllTitle}
                    </div>
                    <div style={{ color: "var(--text-secondary)" }}>
                      {t.settings.lockAllDesc}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onLockAllNotes}
                    className="px-3 py-2 rounded-xl border font-medium cursor-pointer shrink-0 hover:bg-black/5 dark:hover:bg-white/5"
                    style={{ borderColor: "var(--border-strong)" }}
                  >
                    {t.settings.lockAllBtn}
                  </button>
                </section>
              </>
            )}

            {tab === "backup" && (
              <>
                <section
                  className="p-4 rounded-xl border space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {t.settings.portableLocTitle}
                    </span>
                    <button
                      type="button"
                      onClick={onOpenDataFolder}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                      style={{ borderColor: "var(--border-strong)" }}
                    >
                      <ExternalLink size={12} />
                      <span>{t.settings.openExplorerBtn}</span>
                    </button>
                  </div>
                  <div
                    className="p-2.5 rounded-lg border font-mono text-[11px] break-all"
                    style={{
                      backgroundColor: "var(--bg-input)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {storageInfo?.dataDir || "-"}
                  </div>
                  {storageInfo && (
                    <div
                      className="flex flex-wrap gap-4 pt-1"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <span>
                        {t.settings.statDb}{" "}
                        <strong>
                          {formatBytes(storageInfo.databaseBytes)}
                        </strong>
                      </span>
                      <span>
                        {t.settings.statActiveNotes}{" "}
                        <strong>{storageInfo.totalNotes}</strong>
                      </span>
                      <span>
                        {t.settings.statLocked}{" "}
                        <strong>{storageInfo.lockedNotes}</strong>
                      </span>
                      <span>
                        {t.settings.statTrash}{" "}
                        <strong>{storageInfo.trashedNotes}</strong>
                      </span>
                    </div>
                  )}
                </section>

                <section className="space-y-3">
                  <p style={{ color: "var(--text-secondary)" }}>
                    {t.settings.manualBackupDesc}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBackupModal("backup");
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-semibold text-white cursor-pointer hover:opacity-90"
                      style={{ backgroundColor: "var(--accent)" }}
                    >
                      <Database size={14} />
                      <span>{t.settings.openBackupBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBackupModal("restore");
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border font-semibold cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                      style={{ borderColor: "var(--border-strong)" }}
                    >
                      <RotateCcw size={14} />
                      <span>{t.settings.openRestoreBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onExportAllZip}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border font-semibold cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                      style={{ borderColor: "var(--border-strong)" }}
                    >
                      <Archive size={14} />
                      <span>{t.settings.exportZipBtn}</span>
                    </button>
                  </div>

                  {storageInfo && storageInfo.backups.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-semibold">
                        {t.settings.defaultBackupsListTitle(
                          storageInfo.backups.length,
                        )}
                      </div>
                      <div className="max-h-40 overflow-y-auto space-y-1">
                        {storageInfo.backups.map((b) => (
                          <div
                            key={b.name}
                            className="px-3 py-2 rounded-lg border flex items-center justify-between"
                            style={{
                              backgroundColor: "var(--bg-input)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <span className="font-mono text-[11px]">
                              {b.name}
                            </span>
                            <span style={{ color: "var(--text-muted)" }}>
                              {formatBytes(b.sizeBytes)} •{" "}
                              {formatFullDateTimeLocalized(b.createdAt, lang)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              </>
            )}

            {tab === "shortcuts" && (
              <div className="space-y-4">
                <p style={{ color: "var(--text-secondary)" }}>
                  {t.settings.shortcutsDesc}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {t.settings.shortcuts.map(([k, desc]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border"
                      style={{
                        backgroundColor: "var(--bg-input)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <span style={{ color: "var(--text-secondary)" }}>
                        {desc}
                      </span>
                      <kbd
                        className="px-2 py-0.5 rounded-md border font-mono text-[10px] shrink-0"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-strong)",
                        }}
                      >
                        {k}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === "about" && (() => {
              const info: AppInfo = appInfo || {
                name: "MeNote",
                version: "1.2.0",
                developer: "Aozora Kenzu",
                organization: "AKZ Team",
                email: "aozora@botsec.dev",
                website: "https://botsec.dev",
                telegram: "https://t.me/AozoraKZ",
                githubRepo: "https://github.com/aozora-kenzu/MeNote",
                license: "MIT License (Copyright © 2026 Aozora Kenzu / AKZ Team)",
                builtWith: "Go 1.26 + Wails v2 + React 19 + TypeScript",
                appFolder: "",
                dataFolder: storageInfo?.dataDir || "",
              };
              const metaRows: {
                label: string;
                value: string;
                href?: string;
                folderPath?: string;
                monoAccent?: boolean;
              }[] = [
                {
                  label: t.settings.metaVersion,
                  value: `v${info.version}`,
                  monoAccent: true,
                },
                { label: t.settings.metaDeveloper, value: info.developer },
                {
                  label: t.settings.metaOrganization,
                  value: info.organization || "AKZ Team",
                },
                {
                  label: t.settings.metaEmail,
                  value: info.email,
                  href: `mailto:${info.email}`,
                },
                {
                  label: t.settings.metaWebsite,
                  value: info.website,
                  href: info.website,
                },
                {
                  label: t.settings.metaTelegram,
                  value: info.telegram,
                  href: info.telegram,
                },
                {
                  label: t.settings.metaGithub,
                  value: info.githubRepo,
                  href: info.githubRepo,
                },
                { label: t.settings.metaLicense, value: info.license },
                { label: t.settings.metaBuiltWith, value: info.builtWith },
                {
                  label: t.settings.metaAppFolder,
                  value: info.appFolder || "-",
                  folderPath: info.appFolder || undefined,
                },
                {
                  label: t.settings.metaDataFolder,
                  value: info.dataFolder || storageInfo?.dataDir || "-",
                  folderPath:
                    info.dataFolder || storageInfo?.dataDir || undefined,
                },
              ];

              return (
                <div className="space-y-3.5">
                  {/* App Header */}
                  <div className="flex items-center gap-3.5">
                    <img
                      src={brandLogo}
                      alt="MeNote"
                      className="w-12 h-12 object-contain shrink-0 rounded-xl"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold tracking-tight">
                          {info.name}
                        </h3>
                        <span
                          className="px-2 py-0.5 rounded-md border font-mono text-[11px] font-semibold"
                          style={{
                            color: "#3fb950",
                            backgroundColor: "rgba(63, 185, 80, 0.12)",
                            borderColor: "rgba(63, 185, 80, 0.35)",
                          }}
                        >
                          v{info.version}
                        </span>
                      </div>
                      <p
                        className="text-xs mt-0.5"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {t.settings.aboutSubtitle}
                      </p>
                    </div>
                  </div>

                  {/* Application Update Card */}
                  <div
                    className="p-3.5 rounded-xl border space-y-2.5"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: updateResult?.hasUpdate
                        ? "rgba(63, 185, 80, 0.45)"
                        : "var(--border-strong)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-xs">
                          {t.settings.updateCardTitle}
                        </div>
                        <div
                          className="text-[11px] mt-0.5 font-mono"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {t.settings.updateCardSubtitle(info.version)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCheckUpdate()}
                        disabled={checkingUpdate}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium shrink-0 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-60"
                        style={{
                          backgroundColor: "var(--bg-input)",
                          borderColor: "var(--border-strong)",
                        }}
                      >
                        <RefreshCw
                          size={13}
                          className={checkingUpdate ? "animate-spin" : ""}
                        />
                        <span>
                          {checkingUpdate
                            ? t.settings.updateCheckingBtn
                            : t.settings.updateCheckBtn}
                        </span>
                      </button>
                    </div>

                    <div
                      className="pt-2 border-t"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <ToggleRow
                        label={t.settings.autoCheckUpdatesLabel}
                        checked={settings.autoCheckUpdates !== false}
                        onChange={(v) =>
                          onUpdateSettings({ autoCheckUpdates: v })
                        }
                      />
                    </div>

                    {updateResult && (
                      <div
                        className="pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        {updateResult.status === "update_available" && (
                          <div className="w-full space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div
                                className="flex items-center gap-1.5 font-medium"
                                style={{ color: "#3fb950" }}
                              >
                                <CheckCircle2 size={14} />
                                <span>
                                  {t.settings.updateAvailableMsg(
                                    updateResult.latestVersion,
                                  )}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {updateResult.releaseUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void OpenExternalURL(
                                        updateResult.releaseUrl,
                                      )
                                    }
                                    disabled={applyingUpdate}
                                    className="px-2 py-1 rounded-lg border text-[11px] cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50"
                                    style={{
                                      borderColor: "var(--border-strong)",
                                      color: "var(--text-secondary)",
                                    }}
                                  >
                                    {t.settings.updateViewReleaseBtn}
                                  </button>
                                )}
                                {updateResult.canAutoUpdate ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleApplyUpdate()}
                                    disabled={applyingUpdate}
                                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-white font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60"
                                    style={{ backgroundColor: "#2ea043" }}
                                  >
                                    <Download
                                      size={12}
                                      className={
                                        applyingUpdate ? "animate-bounce" : ""
                                      }
                                    />
                                    <span>
                                      {t.settings.updateAndRestartBtn}
                                    </span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void OpenExternalURL(
                                        updateResult.downloadUrl ||
                                          updateResult.releaseUrl,
                                      )
                                    }
                                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-white font-semibold cursor-pointer hover:opacity-90"
                                    style={{ backgroundColor: "#2ea043" }}
                                  >
                                    <Download size={12} />
                                    <span>{t.settings.updateDownloadBtn}</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {applyingUpdate && updateProgress && (
                              <div className="space-y-1">
                                <div
                                  className="flex items-center justify-between text-[11px]"
                                  style={{ color: "var(--text-secondary)" }}
                                >
                                  <span>
                                    {updateProgress.phase === "verifying"
                                      ? t.settings.updateVerifying
                                      : updateProgress.phase === "extracting"
                                        ? t.settings.updateExtracting
                                        : updateProgress.phase === "restarting"
                                          ? t.settings.updateRestarting
                                          : t.settings.updateDownloading}
                                  </span>
                                  {updateProgress.total > 0 && (
                                    <span className="font-mono">
                                      {formatBytes(updateProgress.downloaded)} /{" "}
                                      {formatBytes(updateProgress.total)} (
                                      {updateProgress.percent}%)
                                    </span>
                                  )}
                                </div>
                                <div
                                  className="w-full h-1.5 rounded-full overflow-hidden"
                                  style={{
                                    backgroundColor: "var(--bg-input)",
                                  }}
                                >
                                  <div
                                    className="h-full transition-all duration-150"
                                    style={{
                                      width: `${
                                        updateProgress.total > 0 ||
                                        updateProgress.phase !== "downloading"
                                          ? updateProgress.percent
                                          : 35
                                      }%`,
                                      backgroundColor: "#3fb950",
                                    }}
                                  />
                                </div>
                              </div>
                            )}

                            {updateApplyErr && (
                              <div
                                className="flex items-center gap-1.5"
                                style={{ color: "#f85149" }}
                              >
                                <AlertCircle size={14} />
                                <span>
                                  {t.settings.updateApplyErr(updateApplyErr)}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                        {updateResult.status === "up_to_date" && (
                          <div
                            className="flex items-center gap-1.5"
                            style={{ color: "#3fb950" }}
                          >
                            <CheckCircle2 size={14} />
                            <span>
                              {t.settings.updateUpToDate(info.version)}
                            </span>
                          </div>
                        )}
                        {updateResult.status === "no_release" && (
                          <>
                            <span style={{ color: "var(--text-secondary)" }}>
                              {t.settings.updateNoRelease}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void OpenExternalURL(updateResult.releaseUrl)
                              }
                              className="no-underline cursor-pointer hover:opacity-80"
                              style={{ color: "var(--accent)" }}
                            >
                              {t.settings.updateViewReleaseBtn}
                            </button>
                          </>
                        )}
                        {updateResult.status === "error" && (
                          <div
                            className="flex items-center gap-1.5"
                            style={{ color: "#f85149" }}
                          >
                            <AlertCircle size={14} />
                            <span>
                              {t.settings.updateErrMsg(
                                updateResult.error || "Unknown error",
                              )}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Description Box */}
                  <div
                    className="p-3.5 rounded-xl border text-xs leading-relaxed"
                    style={{
                      backgroundColor: "var(--bg-input)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {t.settings.aboutDesc}
                  </div>

                  {/* Metadata Table (no underlines per AGENTS.md) */}
                  <div
                    className="p-3.5 rounded-xl border space-y-2"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-strong)",
                    }}
                  >
                    {metaRows.map((row) => (
                      <div
                        key={row.label}
                        className="grid grid-cols-[115px_1fr] gap-3 items-baseline text-xs"
                      >
                        <span style={{ color: "var(--text-muted)" }}>
                          {row.label}
                        </span>
                        {row.href ? (
                          <button
                            type="button"
                            onClick={() => void OpenExternalURL(row.href!)}
                            className="text-left font-mono text-[11px] no-underline truncate cursor-pointer hover:opacity-80"
                            style={{ color: "#58a6ff" }}
                            title={row.value}
                          >
                            {row.value}
                          </button>
                        ) : row.folderPath ? (
                          <button
                            type="button"
                            onClick={() => void OpenFolder(row.folderPath!)}
                            className="text-left font-mono text-[11px] no-underline truncate cursor-pointer hover:opacity-80"
                            style={{ color: "#58a6ff" }}
                            title={row.value}
                          >
                            {row.value}
                          </button>
                        ) : (
                          <span
                            className={
                              row.monoAccent
                                ? "font-mono text-[11px] font-semibold"
                                : "font-mono text-[11px]"
                            }
                            style={{
                              color: row.monoAccent
                                ? "#3fb950"
                                : "var(--text-primary)",
                            }}
                          >
                            {row.value}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Bottom Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        void OpenExternalURL("https://github.com/aozora-kenzu")
                      }
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                      style={{
                        backgroundColor: "var(--bg-input)",
                        borderColor: "var(--border-strong)",
                      }}
                    >
                      <User size={13} />
                      <span>{t.settings.githubProfileBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void OpenExternalURL(info.githubRepo)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                      style={{
                        backgroundColor: "var(--bg-input)",
                        borderColor: "var(--border-strong)",
                      }}
                    >
                      <ExternalLink size={13} />
                      <span>{t.settings.openGithubBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void OpenExternalURL(info.telegram)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                      style={{
                        backgroundColor: "var(--bg-input)",
                        borderColor: "var(--border-strong)",
                      }}
                    >
                      <Send size={13} />
                      <span>{t.settings.contactTelegramBtn}</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
};

const ToggleRow: React.FC<{
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <label className="flex items-center justify-between cursor-pointer py-1">
    <span>{label}</span>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
    />
  </label>
);
