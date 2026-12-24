import {
  Cloud,
  CloudOff,
  Download,
  FolderOpen,
  HardDrive,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  Settings2,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import { formatBytes, type StorageUsageInfo } from '../lib/videoDb';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: FirebaseUser | null;
  authReady: boolean;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  activeBrandName: string;
  accountCount: number;
  storageInfo: StorageUsageInfo;
  folderName: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onAddAccount: () => void;
  onOpenMetaSettings: () => void;
  onLinkFolder: () => void;
  onExportBackup: () => void;
  onImportBackupClick: () => void;
}

export function ProfileModal({
  open,
  onClose,
  user,
  authReady,
  syncStatus,
  activeBrandName,
  accountCount,
  storageInfo,
  folderName,
  onSignIn,
  onSignOut,
  onAddAccount,
  onOpenMetaSettings,
  onLinkFolder,
  onExportBackup,
  onImportBackupClick,
}: ProfileModalProps) {
  if (!open) return null;

  const syncLabel = !user
    ? 'Offline / Local Only'
    : syncStatus === 'syncing'
    ? 'Syncing across devices…'
    : syncStatus === 'error'
    ? 'Sync error — retry sign-in'
    : 'Synced across PWA & browsers';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-blue-600 via-violet-600 to-fuchsia-600" />
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white">
              <User className="w-4 h-4" />
            </span>
            <h2 id="profile-modal-title" className="text-base font-bold text-slate-900 font-display">
              My Profile
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile menu"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {/* Google Sync Profile Card */}
          <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-blue-50/40 p-4 space-y-3">
            <div className="flex items-center gap-3 min-w-0">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-sm shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-600 via-violet-600 to-fuchsia-600 text-white flex items-center justify-center font-bold text-lg shrink-0 shadow-sm">
                  {user?.email ? user.email.charAt(0).toUpperCase() : <User className="w-6 h-6" />}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {user?.displayName || (user ? 'Google User' : 'Guest Workspace')}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {user?.email || 'Sign in to keep PWA & browser synced'}
                </p>
                <p
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold mt-1 ${
                    !user
                      ? 'text-amber-700'
                      : syncStatus === 'error'
                      ? 'text-rose-600'
                      : 'text-emerald-700'
                  }`}
                >
                  {!authReady || syncStatus === 'syncing' ? (
                    <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                  ) : user ? (
                    <Cloud className="w-3 h-3 shrink-0" />
                  ) : (
                    <CloudOff className="w-3 h-3 shrink-0" />
                  )}
                  <span className="truncate">{syncLabel}</span>
                </p>
              </div>
            </div>

            {user ? (
              <button
                type="button"
                onClick={() => {
                  onSignOut();
                  onClose();
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl hover:from-blue-700 hover:to-indigo-700 shadow-sm cursor-pointer transition-all"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in with Google (Cloud Sync)
              </button>
            )}
          </div>

          {/* Install PWA CTA */}
          <div className="flex items-center justify-between gap-3 rounded-xl bg-indigo-50/70 border border-indigo-100 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-bold text-indigo-950">ReelFlow App</p>
              <p className="text-[11px] text-indigo-700/80">
                {accountCount} brand workspaces active
              </p>
            </div>
            <PWAInstallButton />
          </div>

          {/* Quick Actions Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onAddAccount();
              }}
              className="flex items-center gap-2 px-3.5 py-3 text-xs font-bold text-white bg-gradient-to-r from-slate-900 to-indigo-900 rounded-xl cursor-pointer active:scale-95 transition-transform"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="truncate">Add Brand</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMetaSettings();
              }}
              className="flex items-center gap-2 px-3.5 py-3 text-xs font-bold text-blue-800 bg-blue-50 border border-blue-200 rounded-xl cursor-pointer active:scale-95 transition-transform"
            >
              <Settings2 className="w-4 h-4 shrink-0" />
              <span className="truncate">{activeBrandName} Meta</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onExportBackup();
                onClose();
              }}
              className="flex items-center gap-2 px-3.5 py-3 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-200 rounded-xl cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0 text-emerald-600" />
              <span className="truncate">Export Backup</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onImportBackupClick();
              }}
              className="flex items-center gap-2 px-3.5 py-3 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-200 rounded-xl cursor-pointer"
            >
              <Upload className="w-4 h-4 shrink-0 text-violet-600" />
              <span className="truncate">Import Backup</span>
            </button>
          </div>

          {/* Local Folder & Storage Info */}
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                <HardDrive className="w-3.5 h-3.5 text-slate-500" />
                Local Video Storage
              </span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatBytes(storageInfo.videoBytes)} · {storageInfo.videoCount} vid
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onLinkFolder();
                onClose();
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 shrink-0" />
              {folderName ? `Unlink Folder (${folderName})` : 'Link Local Video Folder'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
