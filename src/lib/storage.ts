import { DEFAULT_BRAND_ACCOUNTS, DEFAULT_META_SETTINGS } from './brands';
import type { BackupPayload, BrandAccount, CardStatePatch, StoredCardOverrides } from '../types';

const ACCOUNTS_KEY = 'reelflow_accounts_v1';
const OVERRIDES_KEY = 'reelflow_overrides_v1';
const ACTIVE_ACCOUNT_KEY = 'reelflow_active_account_v1';

export function loadAccounts(): BrandAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return DEFAULT_BRAND_ACCOUNTS;
    const parsed = JSON.parse(raw) as BrandAccount[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_BRAND_ACCOUNTS;
    }
    // Ensure Meta settings fields are always normalized
    const normalized = parsed.map((acc) => ({
      ...acc,
      keyPoints: Array.isArray(acc.keyPoints) ? acc.keyPoints : [],
      defaultHashtags: Array.isArray(acc.defaultHashtags)
        ? acc.defaultHashtags
        : [`#${acc.name.replace(/[^a-zA-Z0-9]/g, '') || 'Brand'}`, '#ReelsIndia'],
      metaSettings: {
        ...DEFAULT_META_SETTINGS,
        ...(acc.metaSettings || {}),
      },
    }));

    // Auto-include any newly introduced built-in default accounts (e.g., Nutrolix)
    // while keeping all existing user edits, custom brands, and Meta/Cloudinary settings intact
    const existingIds = new Set(normalized.map((a) => a.id));
    for (const defAcc of DEFAULT_BRAND_ACCOUNTS) {
      if (!existingIds.has(defAcc.id)) {
        normalized.push(defAcc);
      }
    }
    return normalized;
  } catch {
    return DEFAULT_BRAND_ACCOUNTS;
  }
}

export function saveAccounts(accounts: BrandAccount[]): boolean {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    return true;
  } catch {
    return false;
  }
}

export function loadOverrides(): StoredCardOverrides {
  try {
    const raw = localStorage.getItem(OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoredCardOverrides;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

export function saveOverrides(overrides: StoredCardOverrides): boolean {
  try {
    localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides));
    return true;
  } catch {
    return false;
  }
}

export function loadActiveAccountId(fallbackId: string): string {
  try {
    return localStorage.getItem(ACTIVE_ACCOUNT_KEY) || fallbackId;
  } catch {
    return fallbackId;
  }
}

export function saveActiveAccountId(accountId: string): void {
  try {
    localStorage.setItem(ACTIVE_ACCOUNT_KEY, accountId);
  } catch {
    // ignore storage errors
  }
}

export function mergeCardPatch(
  prev: StoredCardOverrides,
  accountId: string,
  cardId: string,
  patch: CardStatePatch
): StoredCardOverrides {
  const accountMap = prev[accountId] ? { ...prev[accountId] } : {};
  const existing = accountMap[cardId] || {};
  accountMap[cardId] = { ...existing, ...patch };
  return {
    ...prev,
    [accountId]: accountMap,
  };
}

export function createBackupJson(
  accounts: BrandAccount[],
  overrides: StoredCardOverrides
): string {
  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    accounts,
    overrides,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(rawText: string): BackupPayload {
  const parsed = JSON.parse(rawText) as Partial<BackupPayload>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup file format.');
  }
  if (!Array.isArray(parsed.accounts) || parsed.accounts.length === 0) {
    throw new Error('Backup must contain at least one brand account.');
  }
  if (!parsed.overrides || typeof parsed.overrides !== 'object') {
    throw new Error('Backup is missing card state data.');
  }
  return {
    version: 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    accounts: parsed.accounts.map((acc) => ({
      ...acc,
      keyPoints: Array.isArray(acc.keyPoints) ? acc.keyPoints : [],
      defaultHashtags: Array.isArray(acc.defaultHashtags) ? acc.defaultHashtags : ['#Brand', '#Reels'],
      metaSettings: {
        ...DEFAULT_META_SETTINGS,
        ...(acc.metaSettings || {}),
      },
    })),
    overrides: parsed.overrides,
  };
}

export function downloadTextFile(content: string, filename: string, mimeType = 'application/json'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
