import { Cloud, CloudOff, Loader2, LogOut } from 'lucide-react';
import type { User } from 'firebase/auth';

interface CloudSyncButtonProps {
  user: User | null;
  authReady: boolean;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onSignIn: () => void;
  onSignOut: () => void;
}

export function CloudSyncButton({
  user,
  authReady,
  syncStatus,
  onSignIn,
  onSignOut,
}: CloudSyncButtonProps) {
  if (!authReady) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-500 bg-slate-100 rounded-xl whitespace-nowrap shrink-0">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        Sync…
      </span>
    );
  }

  if (!user) {
    return (
      <button
        type="button"
        onClick={onSignIn}
        title="Sign in with Google to sync all cards & progress across browser and PWA"
        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-xl cursor-pointer transition-all whitespace-nowrap shrink-0 active:scale-95"
      >
        <CloudOff className="w-3.5 h-3.5" />
        Sign in to Sync
      </button>
    );
  }

  const label =
    syncStatus === 'syncing'
      ? 'Syncing…'
      : syncStatus === 'error'
      ? 'Sync Error'
      : 'Synced';

  const statusTone =
    syncStatus === 'error'
      ? 'bg-rose-50 border-rose-200 text-rose-700'
      : syncStatus === 'syncing'
      ? 'bg-blue-50 border-blue-200 text-blue-700'
      : 'bg-emerald-50 border-emerald-200 text-emerald-800';

  return (
    <div className={`inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 border rounded-xl text-xs font-bold shrink-0 ${statusTone}`}>
      {syncStatus === 'syncing' ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <Cloud className="w-3.5 h-3.5" />
      )}
      <span className="hidden sm:inline max-w-[110px] truncate" title={user.email || undefined}>
        {label}
      </span>
      <button
        type="button"
        onClick={onSignOut}
        title={`Signed in as ${user.email || 'Google user'} — Click to sign out`}
        aria-label="Sign out of cloud sync"
        className="p-1 rounded-lg hover:bg-white/80 cursor-pointer transition-colors"
      >
        <LogOut className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
