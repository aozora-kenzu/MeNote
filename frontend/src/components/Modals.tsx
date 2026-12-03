import React, { useEffect, useState } from 'react';
import { LockKeyhole, FolderPlus, X, Shield, Pencil, AlertTriangle } from 'lucide-react';
import brandLogo from '../assets/brand.png';
import type { Folder } from '../types';
import { getMessages, type Lang } from '../i18n';

export const FolderModal: React.FC<{
  lang: Lang;
  open: boolean;
  editingFolder: Folder | null;
  onClose: () => void;
  onSave: (name: string, color: string) => Promise<void>;
}> = ({ lang, open, editingFolder, onClose, onSave }) => {
  const t = getMessages(lang);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#dc2626');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (open) {
      setName(editingFolder ? editingFolder.name : '');
      setColor(editingFolder ? editingFolder.color : '#dc2626');
      setErr('');
    }
  }, [open, editingFolder]);

  if (!open) return null;

  const palette = ['#dc2626', '#2563eb', '#059669', '#7c3aed', '#d97706', '#0891b2', '#db2777', '#64748b'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) {
            setErr(t.modals.folderNameReq);
            return;
          }
          try {
            await onSave(name.trim(), color);
            onClose();
          } catch (error: any) {
            setErr(String(error || 'Error'));
          }
        }}
        className="w-full max-w-sm rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm">
            <FolderPlus size={16} style={{ color: 'var(--accent)' }} />
            <span>{editingFolder ? t.modals.folderEditTitle : t.modals.folderNewTitle}</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer">
            <X size={15} />
          </button>
        </div>

        <input
          type="text"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.modals.folderNamePlaceholder}
          className="w-full h-10 px-3 rounded-xl border text-sm outline-none"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)' }}
        />

        <div className="space-y-1.5">
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            {t.modals.folderColorLabel}
          </div>
          <div className="flex flex-wrap gap-2">
            {palette.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className="w-6 h-6 rounded-full cursor-pointer transition-transform"
                style={{
                  backgroundColor: c,
                  outline: color === c ? '2px solid var(--text-primary)' : 'none',
                  outlineOffset: '2px',
                }}
              />
            ))}
          </div>
        </div>

        {err && <p className="text-xs text-red-500">{err}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {t.modals.cancel}
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {t.modals.save}
          </button>
        </div>
      </form>
    </div>
  );
};

export const RenameNoteModal: React.FC<{
  lang: Lang;
  open: boolean;
  currentTitle: string;
  onClose: () => void;
  onSave: (newTitle: string) => Promise<void>;
}> = ({ lang, open, currentTitle, onClose, onSave }) => {
  const t = getMessages(lang);
  const [title, setTitle] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(currentTitle);
      setErr('');
    }
  }, [open, currentTitle]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim()) {
            setErr(t.modals.renameEmptyErr);
            return;
          }
          setBusy(true);
          try {
            await onSave(title.trim());
            onClose();
          } catch (error: any) {
            setErr(String(error || 'Error'));
          } finally {
            setBusy(false);
          }
        }}
        className="w-full max-w-sm rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm">
            <Pencil size={15} style={{ color: 'var(--accent)' }} />
            <span>{t.modals.renameNoteTitle}</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer">
            <X size={15} />
          </button>
        </div>

        <input
          type="text"
          autoFocus
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setErr('');
          }}
          onFocus={(e) => e.currentTarget.select()}
          placeholder={t.modals.renameTitlePlaceholder}
          className="w-full h-10 px-3 rounded-xl border text-sm outline-none"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)' }}
        />

        {err && <p className="text-xs text-red-500">{err}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {t.modals.cancel}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {t.modals.save}
          </button>
        </div>
      </form>
    </div>
  );
};

export const NoteLockModal: React.FC<{
  lang: Lang;
  open: boolean;
  mode: 'lock' | 'remove';
  noteTitle: string;
  onClose: () => void;
  onSubmit: (password: string) => Promise<void>;
}> = ({ lang, open, mode, noteTitle, onClose, onSubmit }) => {
  const t = getMessages(lang);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setPassword('');
      setConfirm('');
      setErr('');
    }
  }, [open, mode]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!password) {
            setErr(t.modals.passwordReq);
            return;
          }
          if (mode === 'lock' && password !== confirm) {
            setErr(t.modals.passwordMismatch);
            return;
          }
          setBusy(true);
          setErr('');
          try {
            await onSubmit(password);
            onClose();
          } catch (error: any) {
            setErr(String(error || 'Error'));
          } finally {
            setBusy(false);
          }
        }}
        className="w-full max-w-sm rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm">
            <LockKeyhole size={16} style={{ color: 'var(--accent)' }} />
            <span>{mode === 'lock' ? t.modals.noteLockTitle : t.modals.noteUnlockRemoveTitle}</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer">
            <X size={15} />
          </button>
        </div>

        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {mode === 'lock' ? t.modals.noteLockDesc(noteTitle) : t.modals.noteUnlockRemoveDesc(noteTitle)}
        </p>

        <input
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t.modals.passwordPlaceholder}
          className="w-full h-10 px-3 rounded-xl border text-sm outline-none"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)' }}
        />

        {mode === 'lock' && (
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder={t.modals.confirmPasswordPlaceholder}
            className="w-full h-10 px-3 rounded-xl border text-sm outline-none"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)' }}
          />
        )}

        {err && <p className="text-xs text-red-500">{err}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {t.modals.cancel}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {busy ? t.modals.processing : mode === 'lock' ? t.modals.encryptBtn : t.modals.removeLockBtn}
          </button>
        </div>
      </form>
    </div>
  );
};

export const AppLockScreen: React.FC<{
  lang: Lang;
  onUnlock: (pin: string) => Promise<boolean>;
}> = ({ lang, onUnlock }) => {
  const t = getMessages(lang);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6"
      style={{ backgroundColor: 'var(--bg-app)' }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await onUnlock(pin);
          if (!ok) {
            setErr(t.modals.appLockWrong);
            setPin('');
          }
        }}
        className="w-full max-w-xs rounded-2xl border p-6 text-center space-y-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <img src={brandLogo} alt="MeNote" className="w-16 h-16 mx-auto rounded-xl object-contain" />
        <div>
          <h2 className="text-base font-bold flex items-center justify-center gap-1.5">
            <Shield size={16} style={{ color: 'var(--accent)' }} />
            <span>{t.modals.appLockTitle}</span>
          </h2>
          <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            {t.modals.appLockDesc}
          </p>
        </div>
        <input
          type="password"
          autoFocus
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setErr('');
          }}
          placeholder={t.modals.appLockPlaceholder}
          className="w-full h-10 px-3 rounded-xl border text-center text-sm tracking-widest outline-none"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: err ? '#ef4444' : 'var(--border-strong)',
          }}
        />
        {err && <p className="text-xs text-red-500">{err}</p>}
        <button
          type="submit"
          className="w-full h-9 rounded-xl text-xs font-semibold text-white cursor-pointer hover:opacity-90"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          {t.modals.appLockBtn}
        </button>
      </form>
    </div>
  );
};

export const ConfirmDeleteFolderModal: React.FC<{
  lang: Lang;
  open: boolean;
  folderName: string;
  noteCount: number;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}> = ({ lang, open, folderName, noteCount, onClose, onConfirm }) => {
  const t = getMessages(lang);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="w-full max-w-sm rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm text-red-500">
            <AlertTriangle size={17} />
            <span>{t.modals.confirmDeleteFolderTitle}</span>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {t.modals.confirmDeleteFolderDesc(folderName, noteCount)}
        </p>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {t.modals.cancel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                onClose();
              } finally {
                setBusy(false);
              }
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-red-600 hover:bg-red-700 cursor-pointer disabled:opacity-50"
          >
            {busy ? t.modals.processing : t.modals.confirmDeleteFolderBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
