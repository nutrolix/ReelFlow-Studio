import { Archive, LayoutGrid, Plus, Settings2, User } from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';

interface MobileBottomNavProps {
  subTab: 'active' | 'archive';
  archiveCount: number;
  metaConfigured: boolean;
  authUser: FirebaseUser | null;
  activeTabGradient: string;
  onSelectActive: () => void;
  onSelectArchive: () => void;
  onAddBrand: () => void;
  onOpenMeta: () => void;
  onOpenProfile: () => void;
}

export function MobileBottomNav({
  subTab,
  archiveCount,
  metaConfigured,
  authUser,
  activeTabGradient,
  onSelectActive,
  onSelectArchive,
  onAddBrand,
  onOpenMeta,
  onOpenProfile,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] pb-[max(0.45rem,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-5 items-center max-w-full px-1.5 pt-1.5">
        {/* Active Cards */}
        <button
          type="button"
          onClick={onSelectActive}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-all cursor-pointer min-w-0 ${
            subTab === 'active' ? 'text-slate-900 font-bold' : 'text-slate-500 font-medium'
          }`}
        >
          <span
            className={`inline-flex items-center justify-center w-8 h-6 rounded-full transition-all ${
              subTab === 'active' ? `${activeTabGradient} text-white shadow-sm` : ''
            }`}
          >
            <LayoutGrid className="w-4 h-4 shrink-0" />
          </span>
          <span className="text-[10px] leading-none truncate max-w-full">Active</span>
        </button>

        {/* Completed / Deleted */}
        <button
          type="button"
          onClick={onSelectArchive}
          className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-all cursor-pointer min-w-0 ${
            subTab === 'archive' ? 'text-emerald-700 font-bold' : 'text-slate-500 font-medium'
          }`}
        >
          <span
            className={`relative inline-flex items-center justify-center w-8 h-6 rounded-full transition-all ${
              subTab === 'archive'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm'
                : ''
            }`}
          >
            <Archive className="w-4 h-4 shrink-0" />
            {archiveCount > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums shadow-xs">
                {archiveCount > 99 ? '99+' : archiveCount}
              </span>
            )}
          </span>
          <span className="text-[10px] leading-none truncate max-w-full">Deleted</span>
        </button>

        {/* Add New Brand */}
        <button
          type="button"
          onClick={onAddBrand}
          className="flex flex-col items-center justify-center gap-0.5 py-0.5 cursor-pointer min-w-0 active:scale-95 transition-transform"
          aria-label="Add new brand account"
        >
          <span className="inline-flex items-center justify-center w-10 h-10 -mt-3 rounded-2xl bg-gradient-to-br from-blue-600 via-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-600/30 border-2 border-white">
            <Plus className="w-5 h-5 shrink-0" />
          </span>
          <span className="text-[10px] leading-none font-semibold text-slate-700 truncate max-w-full">
            Add
          </span>
        </button>

        {/* Meta & Cloudinary Auto-Post */}
        <button
          type="button"
          onClick={onOpenMeta}
          className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-slate-600 font-medium cursor-pointer min-w-0 active:scale-95 transition-all"
        >
          <span className="relative inline-flex items-center justify-center w-8 h-6 rounded-full">
            <Settings2 className="w-4 h-4 shrink-0" />
            {metaConfigured && (
              <span className="absolute top-0 right-1 w-2 h-2 rounded-full bg-emerald-500 border border-white" />
            )}
          </span>
          <span className="text-[10px] leading-none truncate max-w-full">Meta</span>
        </button>

        {/* My Profile */}
        <button
          type="button"
          onClick={onOpenProfile}
          className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-slate-600 font-medium cursor-pointer min-w-0 active:scale-95 transition-all"
        >
          <span className="relative inline-flex items-center justify-center w-8 h-6 rounded-full">
            {authUser?.photoURL ? (
              <img
                src={authUser.photoURL}
                alt=""
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-full object-cover border border-slate-200"
              />
            ) : (
              <User className="w-4 h-4 shrink-0" />
            )}
            {authUser && (
              <span className="absolute -top-0.5 right-0.5 w-2 h-2 rounded-full bg-emerald-500 border border-white" />
            )}
          </span>
          <span className="text-[10px] leading-none truncate max-w-full">Profile</span>
        </button>
      </div>
    </nav>
  );
}
