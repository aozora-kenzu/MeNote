import React, { useEffect, useState } from 'react';
import {
  Database,
  FolderOpen,
  RotateCcw,
  X,
  CheckCircle2,
  ExternalLink,
  HardDrive,
  FileArchive,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import type { BackupInfo, BackupResult, RestoreResult, StorageInfo } from '../types';
import { formatBytes } from '../utils/format';
import { formatFullDateTimeLocalized, getMessages, type Lang } from '../i18n';

interface BackupRestoreModalProps {
  lang: Lang;
  open: boolean;
  initialTab: 'backup' | 'restore';
  onClose: () => void;
  lastBackupDir: string;
  savedBackupDirs: string[];
  storageInfo: StorageInfo | null;
  onPickFolder: () => Promise<string>;
  onBackupToDir: (dir: string, includeDB: boolean, includeZip: boolean) => Promise<BackupResult>;
  onRemoveSavedDir: (dir: string) => Promise<void>;
  onListBackupsInDir: (dir: string) => Promise<BackupInfo[]>;
  onPickRestoreFile: () => Promise<string>;
  onRestoreFromBackup: (path: string) => Promise<RestoreResult>;
  onOpenFolder: (dir: string) => void;
}

export const BackupRestoreModal: React.FC<BackupRestoreModalProps> = ({
  lang,
  open,
  initialTab,
  onClose,
  lastBackupDir,
  savedBackupDirs,
  storageInfo,
  onPickFolder,
  onBackupToDir,
  onRemoveSavedDir,
  onListBackupsInDir,
  onPickRestoreFile,
  onRestoreFromBackup,
  onOpenFolder,
}) => {
  const t = getMessages(lang);
  const [tab, setTab] = useState<'backup' | 'restore'>(initialTab);
  const [targetDir, setTargetDir] = useState('');
  const [includeDB, setIncludeDB] = useState(true);
  const [includeZip, setIncludeZip] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [lastResult, setLastResult] = useState<BackupResult | null>(null);

  const [dirBackups, setDirBackups] = useState<BackupInfo[]>([]);
  const [pendingRestorePath, setPendingRestorePath] = useState('');
  const [restoreResult, setRestoreResult] = useState<RestoreResult | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      const initialDir = lastBackupDir || storageInfo?.backupsDir || '';
      setTargetDir(initialDir);
      setErrMsg('');
      setLastResult(null);
      setPendingRestorePath('');
      setRestoreResult(null);
    }
  }, [open, initialTab, lastBackupDir, storageInfo?.backupsDir]);

  useEffect(() => {
    if (!open || !targetDir) return;
    let active = true;
    void onListBackupsInDir(targetDir).then((list) => {
      if (active) setDirBackups(list || []);
    });
    return () => {
      active = false;
    };
  }, [open, targetDir, onListBackupsInDir]);

  if (!open) return null;

  const defaultBackupsDir = storageInfo?.backupsDir || '';
  const allQuickDirs = Array.from(
    new Set([defaultBackupsDir, ...(savedBackupDirs || [])].filter(Boolean))
  );

  const handleChooseFolder = async () => {
    setErrMsg('');
    try {
      const picked = await onPickFolder();
      if (picked) {
        setTargetDir(picked);
        setLastResult(null);
      }
    } catch (err: any) {
      setErrMsg(String(err || 'Error'));
    }
  };

  const handleRunBackup = async () => {
    if (!includeDB && !includeZip) {
      setErrMsg(t.backup.needOneFormat);
      return;
    }
    setBusy(true);
    setErrMsg('');
    setLastResult(null);
    try {
      const res = await onBackupToDir(targetDir || defaultBackupsDir, includeDB, includeZip);
      setLastResult(res);
      setTargetDir(res.targetDir);
      const refreshed = await onListBackupsInDir(res.targetDir);
      setDirBackups(refreshed || []);
    } catch (err: any) {
      setErrMsg(String(err || 'Error'));
    } finally {
      setBusy(false);
    }
  };

  const handlePickRestoreFile = async () => {
    setErrMsg('');
    try {
      const path = await onPickRestoreFile();
      if (path) {
        setPendingRestorePath(path);
        setRestoreResult(null);
      }
    } catch (err: any) {
      setErrMsg(String(err || 'Error'));
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestorePath) return;
    setBusy(true);
    setErrMsg('');
    try {
      const res = await onRestoreFromBackup(pendingRestorePath);
      setRestoreResult(res);
      setPendingRestorePath('');
    } catch (err: any) {
      setErrMsg(String(err || 'Error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="w-full max-w-xl rounded-2xl border overflow-hidden flex flex-col max-h-[88vh]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Database size={16} style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold">{t.backup.title}</h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div
          className="px-5 pt-3 pb-2 border-b flex gap-2 shrink-0"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <button
            type="button"
            onClick={() => {
              setTab('backup');
              setErrMsg('');
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            style={{
              backgroundColor: tab === 'backup' ? 'var(--accent)' : 'transparent',
              color: tab === 'backup' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <HardDrive size={13} />
            <span>{t.backup.tabBackup}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('restore');
              setErrMsg('');
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            style={{
              backgroundColor: tab === 'restore' ? 'var(--accent)' : 'transparent',
              color: tab === 'restore' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <RotateCcw size={13} />
            <span>{t.backup.tabRestore}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {tab === 'backup' && (
            <>
              <div
                className="p-3 rounded-xl border leading-relaxed"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {t.backup.backupDesc}
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold block">{t.backup.targetFolderLabel}</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={targetDir}
                    onChange={(e) => setTargetDir(e.target.value)}
                    placeholder={t.backup.targetFolderPlaceholder}
                    className="flex-1 h-9 px-3 rounded-xl border font-mono text-[11px] outline-none"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleChooseFolder}
                    className="flex items-center gap-1.5 h-9 px-3 rounded-xl border font-semibold cursor-pointer shrink-0 hover:bg-black/5 dark:hover:bg-white/5"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <FolderOpen size={14} style={{ color: 'var(--accent)' }} />
                    <span>{t.backup.pickFolderBtn}</span>
                  </button>
                </div>
              </div>

              {allQuickDirs.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    {t.backup.quickDirsLabel}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {allQuickDirs.map((dir) => {
                      const active = dir.toLowerCase() === targetDir.toLowerCase();
                      const isDefault = dir.toLowerCase() === defaultBackupsDir.toLowerCase();
                      return (
                        <div
                          key={dir}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px]"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                            borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                            color: active ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => setTargetDir(dir)}
                            title={dir}
                            className="truncate max-w-[260px] cursor-pointer text-left"
                          >
                            {isDefault ? t.backup.defaultDirLabel : dir}
                          </button>
                          {!isDefault && (
                            <button
                              type="button"
                              onClick={() => void onRemoveSavedDir(dir)}
                              title={t.backup.removeQuickDir}
                              className="opacity-60 hover:opacity-100 cursor-pointer"
                            >
                              <X size={11} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div
                className="p-3.5 rounded-xl border space-y-2.5"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="font-semibold">{t.backup.formatLabel}</div>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeDB}
                    onChange={(e) => setIncludeDB(e.target.checked)}
                    className="mt-0.5 accent-[var(--accent)]"
                  />
                  <div>
                    <div className="font-medium">{t.backup.includeDbLabel}</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {t.backup.includeDbDesc}
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeZip}
                    onChange={(e) => setIncludeZip(e.target.checked)}
                    className="mt-0.5 accent-[var(--accent)]"
                  />
                  <div>
                    <div className="font-medium flex items-center gap-1.5">
                      <FileArchive size={13} />
                      <span>{t.backup.includeZipLabel}</span>
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {t.backup.includeZipDesc}
                    </div>
                  </div>
                </label>
              </div>

              {errMsg && <div className="text-red-500 font-medium">{errMsg}</div>}

              {lastResult && (
                <div
                  className="p-3.5 rounded-xl border space-y-2"
                  style={{
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    borderColor: '#10b981',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-500 flex items-center gap-1.5">
                      <CheckCircle2 size={15} />
                      <span>{t.backup.successTitle}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenFolder(lastResult.targetDir)}
                      className="flex items-center gap-1 text-[11px] font-semibold underline cursor-pointer text-emerald-500"
                    >
                      <ExternalLink size={12} />
                      <span>{t.backup.openFolderBtn}</span>
                    </button>
                  </div>
                  {lastResult.dbPath && (
                    <div className="text-[11px] font-mono break-all" style={{ color: 'var(--text-primary)' }}>
                      DB: {lastResult.dbPath} ({formatBytes(lastResult.dbBytes)})
                    </div>
                  )}
                  {lastResult.zipPath && (
                    <div className="text-[11px] font-mono break-all" style={{ color: 'var(--text-primary)' }}>
                      ZIP: {lastResult.zipPath} ({formatBytes(lastResult.zipBytes)})
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border font-medium cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {t.backup.closeBtn}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunBackup()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-white cursor-pointer hover:opacity-90 disabled:opacity-50"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <Database size={14} />
                  <span>{busy ? t.backup.savingBackupBtn : t.backup.saveBackupBtn}</span>
                </button>
              </div>
            </>
          )}

          {tab === 'restore' && (
            <>
              <div
                className="p-3 rounded-xl border flex items-start gap-2.5"
                style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.1)',
                  borderColor: 'rgba(245, 158, 11, 0.4)',
                }}
              >
                <AlertTriangle size={16} className="text-amber-500 shrink-0 mt-0.5" />
                <div style={{ color: 'var(--text-secondary)' }}>{t.backup.restoreWarn}</div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handlePickRestoreFile()}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-white cursor-pointer hover:opacity-90"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <FolderOpen size={15} />
                  <span>{t.backup.pickRestoreFileBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const list = await onListBackupsInDir(targetDir);
                    setDirBackups(list || []);
                  }}
                  title={t.backup.refreshListTitle}
                  className="p-2.5 rounded-xl border cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <RefreshCw size={14} />
                </button>
              </div>

              {pendingRestorePath && (
                <div
                  className="p-4 rounded-xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--accent)',
                  }}
                >
                  <div className="font-bold">{t.backup.confirmTitle}</div>
                  <div
                    className="text-[11px] font-mono break-all p-2 rounded-lg border"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    {pendingRestorePath}
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPendingRestorePath('')}
                      className="px-3 py-1.5 rounded-lg border cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {t.backup.cancelBtn}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleConfirmRestore()}
                      className="px-3.5 py-1.5 rounded-lg font-semibold text-white cursor-pointer hover:opacity-90"
                      style={{ backgroundColor: '#10b981' }}
                    >
                      {busy ? t.backup.restoringBtn : t.backup.confirmRestoreBtn}
                    </button>
                  </div>
                </div>
              )}

              {errMsg && <div className="text-red-500 font-medium">{errMsg}</div>}

              {restoreResult && (
                <div
                  className="p-3.5 rounded-xl border space-y-1.5"
                  style={{
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    borderColor: '#10b981',
                  }}
                >
                  <div className="font-bold text-emerald-500 flex items-center gap-1.5">
                    <CheckCircle2 size={15} />
                    <span>{t.backup.restoreSuccessTitle}</span>
                  </div>
                  <div style={{ color: 'var(--text-primary)' }}>
                    {t.backup.restoreSuccessStats(restoreResult.totalNotes, restoreResult.totalFolders)}
                  </div>
                  <div className="text-[11px] font-mono break-all" style={{ color: 'var(--text-muted)' }}>
                    {t.backup.safetyPathLabel(restoreResult.safetyBackupPath)}
                  </div>
                </div>
              )}

              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {t.backup.listInFolderTitle(targetDir || defaultBackupsDir)}
                  </span>
                </div>
                {dirBackups.length === 0 ? (
                  <div
                    className="p-5 text-center rounded-xl border border-dashed"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                  >
                    {t.backup.noBackupsInFolder}
                  </div>
                ) : (
                  <div className="max-h-48 overflow-y-auto space-y-1.5">
                    {dirBackups.map((bk) => (
                      <div
                        key={bk.path}
                        className="px-3 py-2 rounded-xl border flex items-center justify-between gap-3"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] font-semibold truncate">{bk.name}</div>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {formatBytes(bk.sizeBytes)} • {formatFullDateTimeLocalized(bk.createdAt, lang)}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setPendingRestorePath(bk.path);
                            setRestoreResult(null);
                            setErrMsg('');
                          }}
                          className="px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer shrink-0 hover:bg-black/5 dark:hover:bg-white/5"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--accent)' }}
                        >
                          {t.backup.restoreItemBtn}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
