import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Plus,
  Search,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react';
import { AddAccountModal } from './components/AddAccountModal';
import { EditCardModal } from './components/EditCardModal';
import { MetaSettingsModal } from './components/MetaSettingsModal';
import { PublishModal } from './components/PublishModal';
import { ScriptCardItem } from './components/ScriptCardItem';
import { ToastStack } from './components/ToastStack';
import { getBrandTheme } from './lib/brandTheme';
import {
  CARDS_PER_ACCOUNT,
  countWords,
  estimateSeconds,
  getBaseCardsForAccount,
  sanitizeVocalScript,
  slugifyFilename,
} from './lib/scriptGenerator';
import {
  createBackupJson,
  downloadTextFile,
  loadAccounts,
  loadActiveAccountId,
  loadOverrides,
  mergeCardPatch,
  parseBackupJson,
  saveAccounts,
  saveActiveAccountId,
  saveOverrides,
} from './lib/storage';
import {
  clearDirectoryHandle,
  deleteVideoBlob,
  formatBytes,
  getDirectoryHandle,
  getStorageUsageInfo,
  getVideoBlob,
  isFileSystemAccessSupported,
  readVideoFromLinkedFolder,
  saveDirectoryHandle,
  saveVideoBlob,
  writeVideoToLinkedFolder,
  type StorageUsageInfo,
} from './lib/videoDb';
import type {
  BrandAccount,
  CardStatePatch,
  MetaSettings,
  ScriptCard,
  StoredCardOverrides,
  ToastMessage,
} from './types';

const PAGE_SIZE = 20;

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

export default function App() {
  const [accounts, setAccounts] = useState<BrandAccount[]>(() => loadAccounts());
  const [overrides, setOverrides] = useState<StoredCardOverrides>(() => loadOverrides());
  const [activeAccountId, setActiveAccountId] = useState<string>(() => {
    const initialAccounts = loadAccounts();
    const saved = loadActiveAccountId(initialAccounts[0]?.id || 'taskbill');
    return initialAccounts.some((a) => a.id === saved) ? saved : initialAccounts[0]?.id || 'taskbill';
  });

  const [subTab, setSubTab] = useState<'active' | 'archive'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [filterMode, setFilterMode] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);

  const [showAddAccount, setShowAddAccount] = useState(false);
  const [metaModalAccount, setMetaModalAccount] = useState<BrandAccount | null>(null);
  const [editingCard, setEditingCard] = useState<ScriptCard | null>(null);
  const [publishingCard, setPublishingCard] = useState<ScriptCard | null>(null);

  const [storageInfo, setStorageInfo] = useState<StorageUsageInfo>({
    videoCount: 0,
    videoBytes: 0,
    quotaBytes: 0,
    usageBytes: 0,
  });
  const [folderHandle, setFolderHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const backupInputRef = useRef<HTMLInputElement>(null);

  const addToast = useCallback(
    (
      message: string,
      type: ToastMessage['type'] = 'success',
      undoAction?: () => void,
      undoLabel?: string
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type, undoAction, undoLabel }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, undoAction ? 6500 : 3500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshStorageStats = useCallback(async () => {
    const info = await getStorageUsageInfo();
    setStorageInfo(info);
  }, []);

  useEffect(() => {
    void refreshStorageStats();
    void getDirectoryHandle().then((handle) => {
      if (handle) setFolderHandle(handle);
    });
  }, [refreshStorageStats]);

  useEffect(() => {
    saveAccounts(accounts);
  }, [accounts]);

  useEffect(() => {
    saveActiveAccountId(activeAccountId);
  }, [activeAccountId]);

  useEffect(() => {
    saveOverrides(overrides);
  }, [overrides]);

  const activeAccount = useMemo(() => {
    return accounts.find((a) => a.id === activeAccountId) || accounts[0];
  }, [accounts, activeAccountId]);

  const theme = useMemo(() => getBrandTheme(activeAccount), [activeAccount]);

  const metaConfigured = useMemo(() => {
    if (!activeAccount) return false;
    const ms = activeAccount.metaSettings;
    return Boolean(ms.accessToken && (ms.facebookPageId || ms.instagramBusinessId));
  }, [activeAccount]);

  const mergedCards = useMemo(() => {
    if (!activeAccount) return [];
    const base = getBaseCardsForAccount(activeAccount);
    const accOverrides = overrides[activeAccount.id] || {};
    return base.map((card) => {
      const patch = accOverrides[card.id];
      if (!patch) return card;
      return { ...card, ...patch };
    });
  }, [activeAccount, overrides]);

  const counts = useMemo(() => {
    let activeCount = 0;
    let archiveCount = 0;
    let videoCount = 0;
    let publishedCount = 0;
    for (let i = 0; i < mergedCards.length; i++) {
      const c = mergedCards[i];
      if (c.status === 'active') activeCount++;
      else archiveCount++;
      if (c.videoFileName) videoCount++;
      if (c.publishedAt) publishedCount++;
    }
    const progressPct =
      mergedCards.length > 0 ? Math.round((archiveCount / mergedCards.length) * 100) : 0;
    return { activeCount, archiveCount, videoCount, publishedCount, progressPct };
  }, [mergedCards]);

  const availableAngles = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < mergedCards.length; i++) {
      set.add(mergedCards[i].angle);
    }
    return Array.from(set);
  }, [mergedCards]);

  const filteredCards = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return mergedCards.filter((card) => {
      if (subTab === 'active' && card.status !== 'active') return false;
      if (subTab === 'archive' && card.status === 'active') return false;

      if (filterMode === 'partial') {
        if (!(card.vocalCopied !== card.titleCopied)) return false;
      } else if (filterMode === 'has_video') {
        if (!card.videoFileName) return false;
      } else if (filterMode === 'published') {
        if (!card.publishedAt) return false;
      } else if (filterMode === 'completed_only') {
        if (card.status !== 'completed') return false;
      } else if (filterMode === 'deleted_only') {
        if (card.status !== 'deleted') return false;
      } else if (filterMode !== 'all') {
        if (card.angle !== filterMode) return false;
      }

      if (q) {
        const indexStr = String(card.index).padStart(3, '0');
        const haystack =
          `${indexStr} ${card.angle} ${card.topic} ${card.title} ${card.vocalScript} ${card.hashtags[0]} ${card.hashtags[1]}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [mergedCards, subTab, deferredSearch, filterMode]);

  const totalPages = Math.max(1, Math.ceil(filteredCards.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const visibleCards = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredCards.slice(start, start + PAGE_SIZE);
  }, [filteredCards, safePage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeAccountId, subTab, deferredSearch, filterMode]);

  const updateCard = useCallback(
    (accountId: string, cardId: string, patch: CardStatePatch) => {
      setOverrides((prev) => mergeCardPatch(prev, accountId, cardId, patch));
    },
    []
  );

  const handleCopyVocal = useCallback(
    (card: ScriptCard) => {
      void copyTextToClipboard(card.vocalScript);
      const now = Date.now();
      const willComplete = card.titleCopied && card.status === 'active';
      const patch: CardStatePatch = {
        vocalCopied: true,
        vocalCopiedAt: now,
        ...(willComplete ? { status: 'completed', completedAt: now } : {}),
      };
      updateCard(card.accountId, card.id, patch);

      if (willComplete) {
        addToast(
          `Card #${String(card.index).padStart(3, '0')} moved to Completed / Deleted folder.`,
          'success',
          () => {
            updateCard(card.accountId, card.id, { status: 'active', completedAt: undefined });
          },
          'Undo'
        );
      } else {
        addToast(`Vocal copied for Card #${String(card.index).padStart(3, '0')}.`, 'success');
      }
    },
    [updateCard, addToast]
  );

  const handleCopyTitle = useCallback(
    (card: ScriptCard) => {
      const fullTitle = `${card.title} ${card.hashtags[0]} ${card.hashtags[1]}`.trim();
      void copyTextToClipboard(fullTitle);
      const now = Date.now();
      const willComplete = card.vocalCopied && card.status === 'active';
      const patch: CardStatePatch = {
        titleCopied: true,
        titleCopiedAt: now,
        ...(willComplete ? { status: 'completed', completedAt: now } : {}),
      };
      updateCard(card.accountId, card.id, patch);

      if (willComplete) {
        addToast(
          `Card #${String(card.index).padStart(3, '0')} moved to Completed / Deleted folder.`,
          'success',
          () => {
            updateCard(card.accountId, card.id, { status: 'active', completedAt: undefined });
          },
          'Undo'
        );
      } else {
        addToast(`Title & 2 hashtags copied for Card #${String(card.index).padStart(3, '0')}.`, 'success');
      }
    },
    [updateCard, addToast]
  );

  const handleUploadVideo = useCallback(
    async (card: ScriptCard, file: File) => {
      const extMatch = file.name.match(/\.(mp4|mov|webm)$/i);
      const ext = extMatch ? extMatch[1].toLowerCase() : 'mp4';
      const seoFileName = `${slugifyFilename(card.title, card.index)}.${ext}`;
      try {
        await saveVideoBlob({
          cardId: card.id,
          blob: file,
          fileName: seoFileName,
          mimeType: file.type || 'video/mp4',
          sizeBytes: file.size,
          uploadedAt: Date.now(),
        });

        let syncedFolder = false;
        if (folderHandle) {
          try {
            await writeVideoToLinkedFolder(folderHandle, seoFileName, file);
            syncedFolder = true;
          } catch {
            // Keep IndexedDB copy even if folder permission expired
          }
        }

        updateCard(card.accountId, card.id, {
          videoFileName: seoFileName,
          videoMimeType: file.type || 'video/mp4',
          videoSizeBytes: file.size,
          videoUploadedAt: Date.now(),
        });
        await refreshStorageStats();
        addToast(
          syncedFolder
            ? `Saved video locally & synced to folder "${folderHandle?.name}".`
            : `Video saved locally (${formatBytes(file.size)}).`,
          'success'
        );
      } catch (err) {
        addToast(err instanceof Error ? err.message : 'Failed to store video locally.', 'error');
      }
    },
    [folderHandle, updateCard, refreshStorageStats, addToast]
  );

  const handleDownloadVideo = useCallback(
    async (card: ScriptCard) => {
      try {
        const record = await getVideoBlob(card.id);
        let blob: Blob | null = record?.blob || null;
        let fileName =
          record?.fileName || card.videoFileName || `${slugifyFilename(card.title, card.index)}.mp4`;

        if (!blob && folderHandle && card.videoFileName) {
          const fromFolder = await readVideoFromLinkedFolder(folderHandle, card.videoFileName);
          if (fromFolder) {
            blob = fromFolder;
            fileName = fromFolder.name;
          }
        }

        if (!blob) {
          addToast('Local video file not found. Please re-upload it.', 'error');
          return;
        }

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        addToast(`Downloading ${fileName}`, 'info');
      } catch {
        addToast('Unable to download video from local storage.', 'error');
      }
    },
    [folderHandle, addToast]
  );

  const handleRemoveVideo = useCallback(
    async (card: ScriptCard) => {
      try {
        await deleteVideoBlob(card.id);
        updateCard(card.accountId, card.id, {
          videoFileName: undefined,
          videoMimeType: undefined,
          videoSizeBytes: undefined,
          videoUploadedAt: undefined,
        });
        await refreshStorageStats();
        addToast(`Removed video from Card #${String(card.index).padStart(3, '0')}.`, 'info');
      } catch {
        addToast('Failed to remove video from local storage.', 'error');
      }
    },
    [updateCard, refreshStorageStats, addToast]
  );

  const handleGenerateAiVariation = useCallback(
    async (card: ScriptCard) => {
      if (!activeAccount) return;
      try {
        const res = await fetch('/api/generate-variation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            brandName: activeAccount.name,
            website: activeAccount.website,
            description: activeAccount.description,
            targetAudience: activeAccount.targetAudience,
            currentAngle: card.angle,
            currentTopic: card.topic,
          }),
        });
        const data = (await res.json()) as {
          vocalScript?: string;
          title?: string;
          hashtags?: [string, string];
          error?: string;
        };
        if (!res.ok || !data.vocalScript || !data.title) {
          throw new Error(data.error || 'AI generation failed.');
        }
        const cleaned = sanitizeVocalScript(data.vocalScript);
        const wc = countWords(cleaned);
        updateCard(card.accountId, card.id, {
          vocalScript: cleaned,
          title: data.title,
          hashtags: data.hashtags || card.hashtags,
          wordCount: wc,
          estimatedSeconds: estimateSeconds(wc),
          aiEnhanced: true,
        });
        addToast(`Fresh Devanagari script generated for Card #${String(card.index).padStart(3, '0')}.`, 'success');
      } catch (err) {
        addToast(err instanceof Error ? err.message : 'Could not generate AI variation.', 'error');
      }
    },
    [activeAccount, updateCard, addToast]
  );

  const handleDeleteOrArchive = useCallback(
    (card: ScriptCard) => {
      const prevStatus = card.status;
      updateCard(card.accountId, card.id, { status: 'deleted', deletedAt: Date.now() });
      addToast(
        `Card #${String(card.index).padStart(3, '0')} moved to Completed / Deleted folder.`,
        'info',
        () => {
          updateCard(card.accountId, card.id, { status: prevStatus, deletedAt: undefined });
        },
        'Undo'
      );
    },
    [updateCard, addToast]
  );

  const handleRestore = useCallback(
    (card: ScriptCard) => {
      updateCard(card.accountId, card.id, {
        status: 'active',
        completedAt: undefined,
        deletedAt: undefined,
      });
      addToast(`Card #${String(card.index).padStart(3, '0')} restored to Active Cards.`, 'success');
    },
    [updateCard, addToast]
  );

  const handlePermanentDelete = useCallback(
    (card: ScriptCard) => {
      void deleteVideoBlob(card.id).then(() => refreshStorageStats());
      setOverrides((prev) => {
        const accountMap = prev[card.accountId] ? { ...prev[card.accountId] } : {};
        delete accountMap[card.id];
        return { ...prev, [card.accountId]: accountMap };
      });
      addToast(`Cleared saved state & video for Card #${String(card.index).padStart(3, '0')}.`, 'info');
    },
    [refreshStorageStats, addToast]
  );

  const handleCreateAccount = (newAccount: BrandAccount) => {
    setAccounts((prev) => [...prev, newAccount]);
    setActiveAccountId(newAccount.id);
    setSubTab('active');
    setSearchQuery('');
    setFilterMode('all');
    addToast(`Created "${newAccount.name}" with ${CARDS_PER_ACCOUNT} Devanagari script cards.`, 'success');
  };

  const handleDeleteCustomAccount = (account: BrandAccount) => {
    if (account.isDefault) return;
    setAccounts((prev) => {
      const next = prev.filter((a) => a.id !== account.id);
      if (activeAccountId === account.id && next[0]) {
        setActiveAccountId(next[0].id);
      }
      return next;
    });
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[account.id];
      return next;
    });
    addToast(`Removed brand account "${account.name}".`, 'info');
  };

  const handleSaveMetaSettings = (accountId: string, settings: MetaSettings) => {
    setAccounts((prev) =>
      prev.map((acc) => (acc.id === accountId ? { ...acc, metaSettings: settings } : acc))
    );
    addToast('Meta Business Suite settings saved locally.', 'success');
  };

  const handleSaveEditedCard = (
    cardId: string,
    patch: {
      vocalScript: string;
      title: string;
      hashtags: [string, string];
      wordCount: number;
      estimatedSeconds: number;
      videoPublicUrl?: string;
    }
  ) => {
    if (!activeAccount) return;
    updateCard(activeAccount.id, cardId, patch);
    addToast('Card script & SEO metadata updated.', 'success');
  };

  const handlePublished = (
    cardId: string,
    payload: { publicUrl: string; platforms: string[]; postIds: Record<string, string> }
  ) => {
    if (!activeAccount) return;
    updateCard(activeAccount.id, cardId, {
      videoPublicUrl: payload.publicUrl,
      publishedAt: Date.now(),
      publishedPlatforms: payload.platforms,
      publishedPostIds: payload.postIds,
    });
    addToast(`Reel published to ${payload.platforms.join(' & ')}.`, 'success');
  };

  const handleLinkLocalFolder = async () => {
    if (folderHandle) {
      await clearDirectoryHandle();
      setFolderHandle(null);
      addToast('Unlinked local computer folder.', 'info');
      return;
    }
    if (!isFileSystemAccessSupported()) {
      addToast(
        'Folder linking requires Chrome or Edge desktop. Videos still save automatically in IndexedDB.',
        'info'
      );
      return;
    }
    try {
      const picker = (
        window as unknown as {
          showDirectoryPicker: (opts?: { mode?: string }) => Promise<FileSystemDirectoryHandle>;
        }
      ).showDirectoryPicker;
      const handle = await picker({ mode: 'readwrite' });
      await saveDirectoryHandle(handle);
      setFolderHandle(handle);
      addToast(`Linked local folder "${handle.name}" for direct video sync.`, 'success');
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        addToast('Could not link local folder.', 'error');
      }
    }
  };

  const handleExportBackup = () => {
    const json = createBackupJson(accounts, overrides);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(json, `reelflow-backup-${stamp}.json`, 'application/json');
    addToast('Exported JSON backup of all accounts, copy states, and Meta settings.', 'success');
  };

  const handleImportBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      setAccounts(parsed.accounts);
      setOverrides(parsed.overrides);
      if (!parsed.accounts.some((a) => a.id === activeAccountId)) {
        setActiveAccountId(parsed.accounts[0].id);
      }
      addToast(`Imported backup with ${parsed.accounts.length} brand accounts.`, 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Invalid JSON backup file.', 'error');
    }
  };

  const startItem = filteredCards.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(filteredCards.length, safePage * PAGE_SIZE);

  const pageNumbers = useMemo(() => {
    const maxButtons = 5;
    let start = Math.max(1, safePage - 2);
    const end = Math.min(totalPages, start + maxButtons - 1);
    start = Math.max(1, end - maxButtons + 1);
    const arr: number[] = [];
    for (let p = start; p <= end; p++) arr.push(p);
    return arr;
  }, [safePage, totalPages]);

  return (
    <div
      className={`min-h-screen bg-gradient-to-br ${theme.canvasTint} text-slate-900 flex flex-col transition-colors duration-300`}
    >
      {/* Colourful Frosted Sticky Top Bar — 3 crisp zones */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-xl border-b border-white/80 shadow-xs">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Vibrant Gradient Wordmark */}
          <span className="font-display font-extrabold text-lg tracking-tight bg-gradient-to-r from-blue-600 via-violet-600 to-fuchsia-600 bg-clip-text text-transparent whitespace-nowrap shrink-0">
            ReelFlow Studio
          </span>

          {/* Zone 2: Colourful Brand Account Tabs */}
          <nav
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 py-1"
            aria-label="Brand Accounts"
          >
            {accounts.map((acc) => {
              const isActive = acc.id === activeAccount?.id;
              const accTheme = getBrandTheme(acc);
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => {
                    setActiveAccountId(acc.id);
                    setFilterMode('all');
                  }}
                  className={`px-4 py-2 text-sm font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-all duration-150 ${
                    isActive
                      ? accTheme.tabActive
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/90'
                  }`}
                >
                  {acc.name}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Vibrant Primary Action */}
          <button
            type="button"
            onClick={() => setShowAddAccount(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-slate-900 via-indigo-900 to-slate-900 rounded-xl hover:from-indigo-700 hover:to-violet-700 shadow-sm cursor-pointer transition-all whitespace-nowrap shrink-0 active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Account
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Colourful Brand Hero Showcase Card */}
        {activeAccount && (
          <section
            className={`relative overflow-hidden rounded-3xl ${theme.heroGradient} ${theme.heroShadow} text-white p-6 sm:p-7`}
          >
            {/* Subtle decorative radial light orbs */}
            <div className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-white/15 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-12 w-64 h-64 rounded-full bg-white/10 blur-2xl" />

            <div className="relative flex flex-col gap-5">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center flex-wrap gap-x-3 gap-y-1">
                    <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                      {activeAccount.name}
                    </h1>
                    <a
                      href={
                        activeAccount.website.startsWith('http')
                          ? activeAccount.website
                          : `https://${activeAccount.website}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-white/90 hover:text-white underline underline-offset-4 whitespace-nowrap"
                    >
                      {activeAccount.website}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    {!activeAccount.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomAccount(activeAccount)}
                        className="inline-flex items-center gap-1 text-xs text-white/80 hover:text-white underline cursor-pointer ml-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-white/85 mt-1.5 font-hindi">
                    500 यूनिक देवनागरी हिंदी रील्स स्क्रिप्ट्स · SEO टाइटल &amp; 2 हैशटैग · लोकल वीडियो स्टोरेज
                  </p>
                </div>

                {/* Action Utility Cluster inside Hero */}
                <div className="flex items-center flex-wrap gap-2">
                  <div
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-white bg-white/15 backdrop-blur border border-white/25 rounded-xl font-mono tabular-nums whitespace-nowrap"
                    title={
                      storageInfo.quotaBytes > 0
                        ? `Local IndexedDB usage: ${formatBytes(storageInfo.videoBytes)} across ${storageInfo.videoCount} videos (browser quota: ${formatBytes(storageInfo.quotaBytes)})`
                        : `Local IndexedDB usage: ${formatBytes(storageInfo.videoBytes)} across ${storageInfo.videoCount} videos`
                    }
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>
                      {formatBytes(storageInfo.videoBytes)} · {storageInfo.videoCount} vid
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleLinkLocalFolder()}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border cursor-pointer transition-all whitespace-nowrap ${
                      folderHandle
                        ? 'bg-emerald-400/25 border-emerald-200/60 text-white hover:bg-emerald-400/35'
                        : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
                    }`}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    {folderHandle ? `Folder: ${folderHandle.name}` : 'Link Local Folder'}
                  </button>

                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-white/15 border border-white/25 rounded-xl hover:bg-white/25 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export
                  </button>

                  <input
                    ref={backupInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => void handleImportBackup(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-white/15 border border-white/25 rounded-xl hover:bg-white/25 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import
                  </button>

                  <button
                    type="button"
                    onClick={() => setMetaModalAccount(activeAccount)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl cursor-pointer transition-all whitespace-nowrap active:scale-95 ${theme.metaBtn}`}
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    Meta Auto-Post
                  </button>
                </div>
              </div>

              {/* Clean Metric Strip + Progress Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="rounded-2xl bg-white/12 backdrop-blur-sm px-4 py-3 border border-white/15">
                  <div className="text-[11px] font-medium text-white/80">Active Scripts</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-white mt-0.5">
                    {counts.activeCount}
                  </div>
                </div>
                <div className="rounded-2xl bg-white/12 backdrop-blur-sm px-4 py-3 border border-white/15">
                  <div className="text-[11px] font-medium text-white/80">Completed / Deleted</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-white mt-0.5">
                    {counts.archiveCount}
                  </div>
                </div>
                <div className="rounded-2xl bg-white/12 backdrop-blur-sm px-4 py-3 border border-white/15">
                  <div className="text-[11px] font-medium text-white/80">Videos Attached</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-white mt-0.5">
                    {counts.videoCount}
                  </div>
                </div>
                <div className="rounded-2xl bg-white/12 backdrop-blur-sm px-4 py-3 border border-white/15">
                  <div className="text-[11px] font-medium text-white/80">
                    {metaConfigured ? 'Meta Connected' : 'Meta Pending'}
                  </div>
                  <div className="text-xl font-bold font-mono tabular-nums text-white mt-0.5">
                    {counts.publishedCount} <span className="text-xs font-sans font-medium text-white/80">published</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex-1 h-2 rounded-full bg-white/20 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${theme.progressBar}`}
                    style={{ width: `${Math.max(counts.progressPct, counts.archiveCount > 0 ? 2 : 0)}%` }}
                  />
                </div>
                <span className="text-xs font-mono font-semibold text-white/95 tabular-nums whitespace-nowrap">
                  {counts.progressPct}% done ({counts.archiveCount}/{mergedCards.length})
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Sub-Tabs + Search + Filter Toolbar */}
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white/85 backdrop-blur-md p-3 rounded-2xl border border-white shadow-sm">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start">
            <button
              type="button"
              onClick={() => {
                setSubTab('active');
                setFilterMode('all');
              }}
              className={`px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-all whitespace-nowrap tabular-nums ${
                subTab === 'active'
                  ? theme.tabActive
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active Cards ({counts.activeCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('archive');
                setFilterMode('all');
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-all whitespace-nowrap tabular-nums ${
                subTab === 'archive'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              Completed / Deleted ({counts.archiveCount})
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 md:max-w-xl justify-end">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search हिंदी script, title, hashtag, or #042..."
                className="w-full pl-10 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 focus:bg-white transition-colors"
              />
            </div>

            <select
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value)}
              aria-label="Filter cards"
              className="px-3.5 py-2 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 focus:bg-white cursor-pointer shrink-0 font-hindi"
            >
              <option value="all">All Cards</option>
              {subTab === 'active' && <option value="partial">Half Copied (1 of 2)</option>}
              {subTab === 'archive' && <option value="completed_only">Completed Only</option>}
              {subTab === 'archive' && <option value="deleted_only">Deleted Only</option>}
              <option value="has_video">Has Video Attached</option>
              <option value="published">Published to Meta</option>
              <optgroup label="Filter by Angle">
                {availableAngles.map((angle) => (
                  <option key={angle} value={angle}>
                    {angle}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        </section>

        {/* Top Compact Range Summary & Page Switcher */}
        <div className="flex items-center justify-between text-xs text-slate-600 font-medium tabular-nums px-1">
          <span>
            Showing {startItem}–{endItem} of {filteredCards.length} cards
            {filteredCards.length > 0 && ` · Page ${safePage} of ${totalPages}`}
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Colourful Script Card Grid (20 cards max rendered in DOM for zero lag) */}
        {visibleCards.length === 0 ? (
          <div className="bg-white/90 border border-slate-200 rounded-3xl p-12 text-center shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 font-display">
              {subTab === 'archive'
                ? 'Your Completed / Deleted folder is empty'
                : 'No matching cards found'}
            </h2>
            <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
              {subTab === 'archive'
                ? 'When you copy both Vocal Script and SEO Title on a card, it shifts here automatically for clean tracking.'
                : 'Try clearing your search query or switching the angle filter.'}
            </p>
            {(searchQuery || filterMode !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setFilterMode('all');
                }}
                className={`mt-4 px-5 py-2.5 text-xs font-bold rounded-xl cursor-pointer transition-all ${theme.tabActive}`}
              >
                Reset Search &amp; Filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {visibleCards.map((card) => (
              <ScriptCardItem
                key={card.id}
                card={card}
                theme={theme}
                isArchiveView={subTab === 'archive'}
                metaConfigured={metaConfigured}
                onCopyVocal={handleCopyVocal}
                onCopyTitle={handleCopyTitle}
                onUploadVideo={handleUploadVideo}
                onDownloadVideo={handleDownloadVideo}
                onRemoveVideo={handleRemoveVideo}
                onOpenPublish={setPublishingCard}
                onOpenEdit={setEditingCard}
                onGenerateAiVariation={handleGenerateAiVariation}
                onDeleteOrArchive={handleDeleteOrArchive}
                onRestore={handleRestore}
                onPermanentDelete={handlePermanentDelete}
              />
            ))}
          </div>
        )}

        {/* Bottom Pagination Controls */}
        {totalPages > 1 && (
          <nav
            aria-label="Pagination"
            className="flex items-center justify-center gap-1.5 pt-4 pb-8"
          >
            <button
              type="button"
              onClick={() => {
                setCurrentPage((p) => Math.max(1, p - 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              disabled={safePage === 1}
              className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl text-slate-700 hover:bg-slate-50 shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Previous
            </button>

            {pageNumbers[0] > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPage(1);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-3.5 py-2 text-xs font-mono font-semibold tabular-nums bg-white border border-slate-200 rounded-xl text-slate-700 hover:bg-slate-50 shadow-xs cursor-pointer"
                >
                  1
                </button>
                {pageNumbers[0] > 2 && <span className="px-1 text-slate-400">…</span>}
              </>
            )}

            {pageNumbers.map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => {
                  setCurrentPage(page);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                aria-current={page === safePage ? 'page' : undefined}
                className={`px-3.5 py-2 text-xs font-mono tabular-nums rounded-xl border cursor-pointer transition-all font-bold ${
                  page === safePage
                    ? `${theme.tabActive} border-transparent`
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs'
                }`}
              >
                {page}
              </button>
            ))}

            {pageNumbers[pageNumbers.length - 1] < totalPages && (
              <>
                {pageNumbers[pageNumbers.length - 1] < totalPages - 1 && (
                  <span className="px-1 text-slate-400">…</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPage(totalPages);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-3.5 py-2 text-xs font-mono font-semibold tabular-nums bg-white border border-slate-200 rounded-xl text-slate-700 hover:bg-slate-50 shadow-xs cursor-pointer"
                >
                  {totalPages}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setCurrentPage((p) => Math.min(totalPages, p + 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              disabled={safePage === totalPages}
              className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl text-slate-700 hover:bg-slate-50 shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </nav>
        )}
      </main>

      {/* Modals */}
      <AddAccountModal
        open={showAddAccount}
        onClose={() => setShowAddAccount(false)}
        onCreate={handleCreateAccount}
      />

      <MetaSettingsModal
        account={metaModalAccount}
        onClose={() => setMetaModalAccount(null)}
        onSave={handleSaveMetaSettings}
      />

      <EditCardModal
        card={editingCard}
        onClose={() => setEditingCard(null)}
        onSave={handleSaveEditedCard}
      />

      <PublishModal
        card={publishingCard}
        account={activeAccount || null}
        onClose={() => setPublishingCard(null)}
        onOpenMetaSettings={() => {
          if (activeAccount) setMetaModalAccount(activeAccount);
        }}
        onPublished={handlePublished}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
