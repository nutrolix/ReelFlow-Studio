import type { BrandAccount } from '../types';

export interface BrandTheme {
  heroGradient: string;
  heroShadow: string;
  tabActive: string;
  cardTopBar: string;
  cardHoverBorder: string;
  vocalTint: string;
  vocalLabel: string;
  vocalBtn: string;
  titleTint: string;
  titleLabel: string;
  titleBtn: string;
  hashtagText: string;
  indexText: string;
  angleText: string;
  publishBtn: string;
  progressBar: string;
  canvasTint: string;
  metaBtn: string;
}

const TASKBILL_THEME: BrandTheme = {
  heroGradient: 'bg-gradient-to-br from-blue-600 via-indigo-600 to-cyan-500',
  heroShadow: 'shadow-lg shadow-blue-600/20',
  tabActive: 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25',
  cardTopBar: 'bg-gradient-to-r from-blue-500 via-indigo-500 to-cyan-400',
  cardHoverBorder: 'hover:border-blue-300 hover:shadow-blue-500/10',
  vocalTint: 'bg-gradient-to-br from-blue-50/90 via-sky-50/60 to-indigo-50/60 border-blue-200/80',
  vocalLabel: 'text-blue-800',
  vocalBtn: 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-sm shadow-blue-600/20',
  titleTint: 'bg-gradient-to-br from-amber-50/80 via-orange-50/40 to-yellow-50/50 border-amber-200/80',
  titleLabel: 'text-amber-800',
  titleBtn: 'bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50 shadow-2xs',
  hashtagText: 'text-indigo-700',
  indexText: 'text-blue-700',
  angleText: 'text-indigo-700',
  publishBtn: 'bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white shadow-sm shadow-cyan-600/20',
  progressBar: 'bg-gradient-to-r from-cyan-300 via-emerald-300 to-lime-300',
  canvasTint: 'from-blue-100/70 via-slate-50 to-cyan-100/60',
  metaBtn: 'bg-white text-blue-700 hover:bg-blue-50 shadow-sm',
};

const MOTIONFLY_THEME: BrandTheme = {
  heroGradient: 'bg-gradient-to-br from-violet-600 via-fuchsia-600 to-pink-500',
  heroShadow: 'shadow-lg shadow-fuchsia-600/20',
  tabActive: 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm shadow-fuchsia-600/25',
  cardTopBar: 'bg-gradient-to-r from-violet-500 via-fuchsia-500 to-pink-500',
  cardHoverBorder: 'hover:border-fuchsia-300 hover:shadow-fuchsia-500/10',
  vocalTint: 'bg-gradient-to-br from-violet-50/90 via-purple-50/60 to-fuchsia-50/60 border-violet-200/80',
  vocalLabel: 'text-violet-800',
  vocalBtn: 'bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 text-white shadow-sm shadow-fuchsia-600/20',
  titleTint: 'bg-gradient-to-br from-rose-50/80 via-pink-50/50 to-orange-50/40 border-rose-200/80',
  titleLabel: 'text-rose-800',
  titleBtn: 'bg-white text-fuchsia-700 border border-fuchsia-200 hover:bg-fuchsia-50 shadow-2xs',
  hashtagText: 'text-fuchsia-700',
  indexText: 'text-violet-700',
  angleText: 'text-fuchsia-700',
  publishBtn: 'bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:from-fuchsia-700 hover:to-pink-700 text-white shadow-sm shadow-pink-600/20',
  progressBar: 'bg-gradient-to-r from-amber-300 via-yellow-200 to-emerald-300',
  canvasTint: 'from-violet-100/70 via-slate-50 to-pink-100/60',
  metaBtn: 'bg-white text-fuchsia-700 hover:bg-fuchsia-50 shadow-sm',
};

const FIXFLY_THEME: BrandTheme = {
  heroGradient: 'bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-600',
  heroShadow: 'shadow-lg shadow-teal-600/20',
  tabActive: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm shadow-teal-600/25',
  cardTopBar: 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500',
  cardHoverBorder: 'hover:border-teal-300 hover:shadow-teal-500/10',
  vocalTint: 'bg-gradient-to-br from-teal-50/90 via-cyan-50/60 to-emerald-50/50 border-teal-200/80',
  vocalLabel: 'text-teal-800',
  vocalBtn: 'bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white shadow-sm shadow-teal-600/20',
  titleTint: 'bg-gradient-to-br from-sky-50/80 via-indigo-50/40 to-cyan-50/50 border-sky-200/80',
  titleLabel: 'text-sky-800',
  titleBtn: 'bg-white text-teal-700 border border-teal-200 hover:bg-teal-50 shadow-2xs',
  hashtagText: 'text-teal-700',
  indexText: 'text-teal-700',
  angleText: 'text-cyan-700',
  publishBtn: 'bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white shadow-sm shadow-cyan-600/20',
  progressBar: 'bg-gradient-to-r from-lime-300 via-yellow-200 to-amber-300',
  canvasTint: 'from-emerald-100/70 via-slate-50 to-cyan-100/60',
  metaBtn: 'bg-white text-teal-700 hover:bg-teal-50 shadow-sm',
};

const SUNSET_THEME: BrandTheme = {
  heroGradient: 'bg-gradient-to-br from-orange-500 via-rose-500 to-pink-600',
  heroShadow: 'shadow-lg shadow-rose-500/20',
  tabActive: 'bg-gradient-to-r from-orange-500 to-rose-600 text-white shadow-sm shadow-rose-500/25',
  cardTopBar: 'bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500',
  cardHoverBorder: 'hover:border-orange-300 hover:shadow-orange-500/10',
  vocalTint: 'bg-gradient-to-br from-orange-50/90 via-amber-50/60 to-rose-50/50 border-orange-200/80',
  vocalLabel: 'text-orange-800',
  vocalBtn: 'bg-gradient-to-r from-orange-500 to-rose-600 hover:from-orange-600 hover:to-rose-700 text-white shadow-sm shadow-rose-500/20',
  titleTint: 'bg-gradient-to-br from-purple-50/70 via-fuchsia-50/40 to-pink-50/50 border-purple-200/80',
  titleLabel: 'text-purple-800',
  titleBtn: 'bg-white text-rose-700 border border-rose-200 hover:bg-rose-50 shadow-2xs',
  hashtagText: 'text-rose-700',
  indexText: 'text-orange-700',
  angleText: 'text-rose-700',
  publishBtn: 'bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-700 hover:to-pink-700 text-white shadow-sm shadow-pink-600/20',
  progressBar: 'bg-gradient-to-r from-yellow-200 via-lime-200 to-emerald-300',
  canvasTint: 'from-orange-100/70 via-slate-50 to-rose-100/60',
  metaBtn: 'bg-white text-rose-700 hover:bg-rose-50 shadow-sm',
};

const NUTROLIX_THEME: BrandTheme = {
  heroGradient: 'bg-gradient-to-br from-green-600 via-emerald-600 to-lime-600',
  heroShadow: 'shadow-lg shadow-green-600/20',
  tabActive: 'bg-gradient-to-r from-green-600 to-lime-600 text-white shadow-sm shadow-green-600/25',
  cardTopBar: 'bg-gradient-to-r from-green-600 via-emerald-500 to-lime-500',
  cardHoverBorder: 'hover:border-green-400 hover:shadow-green-500/10',
  vocalTint: 'bg-gradient-to-br from-lime-50/90 via-green-50/60 to-emerald-50/50 border-green-200/80',
  vocalLabel: 'text-green-800',
  vocalBtn: 'bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white shadow-sm shadow-green-600/20',
  titleTint: 'bg-gradient-to-br from-amber-50/80 via-lime-50/50 to-green-50/40 border-amber-200/80',
  titleLabel: 'text-amber-900',
  titleBtn: 'bg-white text-green-800 border border-green-200 hover:bg-green-50 shadow-2xs',
  hashtagText: 'text-green-700',
  indexText: 'text-green-700',
  angleText: 'text-emerald-700',
  publishBtn: 'bg-gradient-to-r from-green-600 to-lime-600 hover:from-green-700 hover:to-lime-700 text-white shadow-sm shadow-lime-600/20',
  progressBar: 'bg-gradient-to-r from-lime-200 via-yellow-200 to-white',
  canvasTint: 'from-lime-100/70 via-slate-50 to-green-100/60',
  metaBtn: 'bg-white text-green-800 hover:bg-green-50 shadow-sm',
};

export function getBrandTheme(account?: BrandAccount | null): BrandTheme {
  if (!account) return TASKBILL_THEME;
  if (account.id === 'taskbill') return TASKBILL_THEME;
  if (account.id === 'motionflyai') return MOTIONFLY_THEME;
  if (account.id === 'fixfly') return FIXFLY_THEME;
  if (account.id === 'nutrolix') return NUTROLIX_THEME;
  const color = (account.accentColor || '').toUpperCase();
  if (color === '#7C3AED' || color === '#4F46E5') return MOTIONFLY_THEME;
  if (color === '#0F766E') return FIXFLY_THEME;
  if (color === '#15803D') return NUTROLIX_THEME;
  if (color === '#B45309' || color === '#BE123C') return SUNSET_THEME;
  return TASKBILL_THEME;
}
