import { useEffect, useRef } from 'react';
import { getBrandTheme } from '../lib/brandTheme';
import type { BrandAccount } from '../types';

interface BrandSwipeTabsProps {
  accounts: BrandAccount[];
  activeAccountId: string;
  onSelect: (accountId: string) => void;
}

export function BrandSwipeTabs({
  accounts,
  activeAccountId,
  onSelect,
}: BrandSwipeTabsProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [activeAccountId]);

  return (
    <div className="w-full max-w-full min-w-0">
      <div
        role="tablist"
        aria-label="Brand Accounts"
        className="flex items-stretch gap-2 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar pb-1 px-0.5"
      >
        {accounts.map((acc) => {
          const isActive = acc.id === activeAccountId;
          const accTheme = getBrandTheme(acc);
          const shortSite = acc.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

          return (
            <button
              key={acc.id}
              ref={isActive ? activeRef : null}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelect(acc.id)}
              className={`snap-center shrink-0 min-w-[132px] sm:min-w-[155px] flex-1 max-w-[240px] flex flex-col items-start justify-center px-3.5 py-2.5 rounded-2xl border cursor-pointer transition-all duration-200 active:scale-[0.98] ${
                isActive
                  ? `${accTheme.heroGradient} text-white border-transparent ${accTheme.heroShadow}`
                  : 'bg-white/90 text-slate-700 border-slate-200/90 hover:bg-white shadow-xs'
              }`}
            >
              <div className="flex items-center justify-between w-full gap-2 min-w-0">
                <span className="font-display font-extrabold text-sm leading-tight truncate">
                  {acc.name}
                </span>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isActive ? 'bg-white shadow-xs' : accTheme.heroGradient
                  }`}
                />
              </div>
              <span
                className={`text-[10.5px] font-medium truncate max-w-full mt-0.5 ${
                  isActive ? 'text-white/85' : 'text-slate-500'
                }`}
              >
                {shortSite}
              </span>
            </button>
          );
        })}
      </div>

      {/* Swipe pagination dots on mobile */}
      {accounts.length > 1 && (
        <div className="flex md:hidden items-center justify-center gap-1.5 pt-1.5" aria-hidden="true">
          {accounts.map((acc) => {
            const isActive = acc.id === activeAccountId;
            const accTheme = getBrandTheme(acc);
            return (
              <button
                key={acc.id}
                type="button"
                tabIndex={-1}
                onClick={() => onSelect(acc.id)}
                className={`h-1.5 rounded-full transition-all duration-200 cursor-pointer ${
                  isActive ? `w-5 ${accTheme.heroGradient}` : 'w-1.5 bg-slate-300'
                }`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
