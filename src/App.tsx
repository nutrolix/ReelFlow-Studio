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
  Pause,
  Plus,
  Search,
  Settings2,
  Trash2,
  Upload,
  User as UserIcon,
  Volume2,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { AddAccountModal } from './components/AddAccountModal';
import { BrandSwipeTabs } from './components/BrandSwipeTabs';
import { CloudSyncButton } from './components/CloudSyncButton';
import { EditCardModal } from './components/EditCardModal';
import { InstagramShareModal } from './components/InstagramShareModal';
import { MetaSettingsModal } from './components/MetaSettingsModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileModal } from './components/ProfileModal';
import { PublishModal } from './components/PublishModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ScriptCardItem } from './components/ScriptCardItem';
import { ToastStack } from './components/ToastStack';
import { getBrandTheme } from './lib/brandTheme';
import {
  cloudDocToBrandAccount,
  cloudDocToCardPatch,
  deleteAccountFromCloud,
  deleteCardStateFromCloud,
  mergeCloudCardIntoLocal,
  mergeLocalDataIntoCloud,
  pushAccountToCloud,
  pushCardStateToCloud,
} from './lib/cloudSync';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutGoogle,
} from './lib/firebase';
import {
  canUploadToCloudinary,
  deleteVideoFromCloudinary,
  uploadVideoToCloudinary,
} from './lib/cloudinary';
import {
  CARDS_PER_ACCOUNT,
  generateFreshLocalVariation,
  getBaseCardsForAccount,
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
import {
  fetchVoiceoverStatus,
  generateCardVoiceover,
  isTaskBillVoiceoverEligible,
  type VoiceoverItemInfo,
} from './lib/voiceoverApi';
import type {
  BrandAccount,
  CardStatePatch,
  MetaPublishResponse,
  MetaSettings,
  ScriptCard,
  StoredCardOverrides,
  ToastMessage,
} from './types';

const PAGE_SIZE = 100;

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
  const [showProfile, setShowProfile] = useState(false);
  const [metaModalAccount, setMetaModalAccount] = useState<BrandAccount | null>(null);
  const [editingCard, setEditingCard] = useState<ScriptCard | null>(null);
  const [publishingCard, setPublishingCard] = useState<ScriptCard | null>(null);
  const [igShareCard, setIgShareCard] = useState<ScriptCard | null>(null);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const mergedForUidRef = useRef<string | null>(null);
  const pendingCardSyncRef = useRef<Map<string, number>>(new Map());
  const accountsRef = useRef<BrandAccount[]>(accounts);
  const overridesRef = useRef<StoredCardOverrides>(overrides);

  const [storageInfo, setStorageInfo] = useState<StorageUsageInfo>({
    videoCount: 0,
    videoBytes: 0,
    quotaBytes: 0,
    usageBytes: 0,
  });
  const [folderHandle, setFolderHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Arlo TTS voiceover cache state (strictly for TaskBill cards #201–#800)
  const [voiceoverMap, setVoiceoverMap] = useState<Record<string, VoiceoverItemInfo>>({});
  const [generatingVoIds, setGeneratingVoIds] = useState<Set<string>>(() => new Set());
  const [batchVoRunning, setBatchVoRunning] = useState(false);
  const [batchVoLabel, setBatchVoLabel] = useState('');
  const [batchVoDone, setBatchVoDone] = useState(0);
  const [batchVoTotal, setBatchVoTotal] = useState(0);
  const batchVoCancelRef = useRef(false);

  const backupInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    accountsRef.current = accounts;
  }, [accounts]);

  useEffect(() => {
    overridesRef.current = overrides;
  }, [overrides]);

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

  // Load cached Arlo voiceovers whenever user switches to TaskBill
  useEffect(() => {
    if (activeAccountId !== 'taskbill') return;
    let cancelled = false;
    void fetchVoiceoverStatus()
      .then((res) => {
        if (!cancelled) setVoiceoverMap(res.items || {});
      })
      .catch(() => {
        // Ignore silently on offline/static deployments
      });
    return () => {
      cancelled = true;
    };
  }, [activeAccountId]);

  const handleGenerateCardVoiceover = useCallback(
    async (card: ScriptCard, force = false) => {
      if (!isTaskBillVoiceoverEligible(card.accountId, card.index)) return;
      setGeneratingVoIds((prev) => {
        const next = new Set(prev);
        next.add(card.id);
        return next;
      });
      try {
        const info = await generateCardVoiceover(card.id, card.vocalScript, force);
        setVoiceoverMap((prev) => ({ ...prev, [card.id]: info }));
        addToast(
          `Arlo voiceover ready for #${String(card.index).padStart(3, '0')}.`,
          'success'
        );
      } catch (err) {
        addToast(
          err instanceof Error ? err.message : 'Failed to generate Arlo voiceover.',
          'error'
        );
      } finally {
        setGeneratingVoIds((prev) => {
          const next = new Set(prev);
          next.delete(card.id);
          return next;
        });
      }
    },
    [addToast]
  );

  const handleStopBatchVoiceover = useCallback(() => {
    batchVoCancelRef.current = true;
  }, []);

  const handleStartBatchVoiceover = useCallback(
    async (targets: ScriptCard[], label: string) => {
      const pending = targets.filter(
        (c) => isTaskBillVoiceoverEligible(c.accountId, c.index) && !voiceoverMap[c.id]
      );
      if (pending.length === 0) {
        addToast('All target TaskBill cards already have Arlo voiceovers ready.', 'info');
        return;
      }

      batchVoCancelRef.current = false;
      setBatchVoRunning(true);
      setBatchVoLabel(label);
      setBatchVoDone(0);
      setBatchVoTotal(pending.length);

      let cursor = 0;
      let completed = 0;
      let failed = 0;
      let rateLimited = false;

      const worker = async () => {
        while (!batchVoCancelRef.current && !rateLimited) {
          const idx = cursor++;
          if (idx >= pending.length) break;
          const card = pending[idx];

          setGeneratingVoIds((prev) => {
            const next = new Set(prev);
            next.add(card.id);
            return next;
          });

          try {
            let info: VoiceoverItemInfo;
            try {
              info = await generateCardVoiceover(card.id, card.vocalScript, false);
            } catch (firstErr) {
              const status = (firstErr as { status?: number })?.status;
              if (status === 429) {
                await new Promise((r) => setTimeout(r, 4000));
                info = await generateCardVoiceover(card.id, card.vocalScript, false);
              } else {
                throw firstErr;
              }
            }
            setVoiceoverMap((prev) => ({ ...prev, [card.id]: info }));
            completed++;
            setBatchVoDone(completed);
          } catch (err) {
            const status = (err as { status?: number })?.status;
            if (status === 429) {
              rateLimited = true;
              addToast('API rate limit reached. Paused safely—click again to resume.', 'error');
            } else {
              failed++;
            }
          } finally {
            setGeneratingVoIds((prev) => {
              const next = new Set(prev);
              next.delete(card.id);
              return next;
            });
          }
        }
      };

      // Gentle concurrency of 2 avoids overwhelming TTS quotas
      await Promise.all([worker(), worker()]);

      setBatchVoRunning(false);
      setBatchVoLabel('');
      if (batchVoCancelRef.current) {
        addToast(`Paused after generating ${completed} Arlo voiceovers.`, 'info');
      } else if (!rateLimited) {
        addToast(
          failed > 0
            ? `Generated ${completed} voiceovers (${failed} failed—retry remaining anytime).`
            : `Generated ${completed} Arlo voiceovers successfully!`,
          failed > 0 ? 'info' : 'success'
        );
      }
    },
    [voiceoverMap, addToast]
  );

  useEffect(() => {
    saveAccounts(accounts);
  }, [accounts]);

  useEffect(() => {
    saveActiveAccountId(activeAccountId);
  }, [activeAccountId]);

  useEffect(() => {
    saveOverrides(overrides);
  }, [overrides]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        mergedForUidRef.current = null;
        setSyncStatus('idle');
      }
    });
    return unsubscribe;
  }, []);

  // Smart one-time local->cloud merge & real-time Firestore listeners once signed in
  const authUid = authUser?.uid || null;
  useEffect(() => {
    if (!authReady || !authUid) return;

    let cancelled = false;
    setSyncStatus('syncing');

    const runMerge = async () => {
      if (mergedForUidRef.current === authUid) return;
      mergedForUidRef.current = authUid;
      try {
        const res = await mergeLocalDataIntoCloud(
          authUid,
          accountsRef.current,
          overridesRef.current
        );
        if (!cancelled && (res.uploadedAccounts > 0 || res.uploadedCards > 0)) {
          addToast(
            `Cloud sync complete: merged ${res.uploadedCards} card update(s) & ${res.uploadedAccounts} account(s).`,
            'success'
          );
        }
      } catch (err) {
        if (!cancelled) {
          setSyncStatus('error');
          const msg = err instanceof Error ? err.message : '';
          if (msg.includes('Quota exceeded')) {
            addToast('Firebase daily quota exceeded. Resets at midnight Pacific.', 'error');
          } else {
            addToast('Cloud merge failed. Check your connection or sign in again.', 'error');
          }
        }
      }
    };

    void runMerge();

    const accountsPath = `users/${authUid}/accounts`;
    const accountsQuery = query(
      collection(db, 'users', authUid, 'accounts'),
      where('ownerId', '==', authUid),
      limit(50)
    );
    const unsubAccounts = onSnapshot(
      accountsQuery,
      (snapshot) => {
        if (snapshot.empty) return;
        const cloudMap = new Map<string, BrandAccount>();
        snapshot.forEach((docSnap) => {
          const parsed = cloudDocToBrandAccount(docSnap.data() as Record<string, unknown>);
          if (parsed.id) cloudMap.set(parsed.id, parsed);
        });
        setAccounts((prev) => {
          const next: BrandAccount[] = [];
          const seen = new Set<string>();
          for (const localAcc of prev) {
            const cloudAcc = cloudMap.get(localAcc.id);
            next.push(cloudAcc || localAcc);
            seen.add(localAcc.id);
          }
          for (const [id, cloudAcc] of cloudMap.entries()) {
            if (!seen.has(id)) next.push(cloudAcc);
          }
          return next;
        });
        setSyncStatus('synced');
      },
      (error) => {
        setSyncStatus('error');
        try {
          handleFirestoreError(error, OperationType.LIST, accountsPath);
        } catch {
          // logged by handleFirestoreError
        }
      }
    );

    const cardsPath = `users/${authUid}/cardStates`;
    const cardsQuery = query(
      collection(db, 'users', authUid, 'cardStates'),
      where('ownerId', '==', authUid),
      limit(1500)
    );
    const unsubCards = onSnapshot(
      cardsQuery,
      (snapshot) => {
        const cloudOverrides: Array<{
          accId: string;
          cardId: string;
          patch: CardStatePatch;
          hasPendingWrites: boolean;
        }> = [];
        snapshot.forEach((docSnap) => {
          const raw = docSnap.data() as Record<string, unknown>;
          const accId = typeof raw.accountId === 'string' ? raw.accountId : '';
          const cardId = typeof raw.cardId === 'string' ? raw.cardId : docSnap.id;
          if (!accId || !cardId) return;
          cloudOverrides.push({
            accId,
            cardId,
            patch: cloudDocToCardPatch(raw),
            hasPendingWrites: docSnap.metadata.hasPendingWrites,
          });
        });
        setOverrides((prev) => {
          const merged: StoredCardOverrides = { ...prev };
          const now = Date.now();
          for (const entry of cloudOverrides) {
            const pendingTs = pendingCardSyncRef.current.get(entry.cardId);
            const isPendingLocal =
              entry.hasPendingWrites || (pendingTs !== undefined && now - pendingTs < 4000);
            const accMap = merged[entry.accId] ? { ...merged[entry.accId] } : {};
            accMap[entry.cardId] = mergeCloudCardIntoLocal(
              accMap[entry.cardId],
              entry.patch,
              isPendingLocal
            );
            merged[entry.accId] = accMap;
          }
          return merged;
        });
        setSyncStatus('synced');
      },
      (error) => {
        setSyncStatus('error');
        try {
          handleFirestoreError(error, OperationType.LIST, cardsPath);
        } catch {
          // logged by handleFirestoreError
        }
      }
    );

    return () => {
      cancelled = true;
      unsubAccounts();
      unsubCards();
    };
  }, [authReady, authUid, addToast]);

  const handleCloudSignIn = useCallback(async () => {
    try {
      setSyncStatus('syncing');
      const user = await signInWithGoogle();
      addToast(`Signed in as ${user.email || 'Google user'}. Syncing across devices…`, 'success');
    } catch (err) {
      setSyncStatus('idle');
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      addToast(
        err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.',
        'error'
      );
    }
  }, [addToast]);

  const handleCloudSignOut = useCallback(async () => {
    try {
      await signOutGoogle();
      addToast('Signed out of cloud sync. Local data stays safe on this device.', 'info');
    } catch {
      addToast('Could not sign out right now.', 'error');
    }
  }, [addToast]);

  const activeAccount = useMemo(() => {
    return accounts.find((a) => a.id === activeAccountId) || accounts[0];
  }, [accounts, activeAccountId]);

  const theme = useMemo(() => getBrandTheme(activeAccount), [activeAccount]);

  const metaConfigured = useMemo(() => {
    if (!activeAccount) return false;
    const ms = activeAccount.metaSettings;
    return Boolean(ms.accessToken && (ms.facebookPageId || ms.instagramBusinessId));
  }, [activeAccount]);

  const instagramReady = useMemo(() => {
    if (!activeAccount) return false;
    const ms = activeAccount.metaSettings;
    return Boolean(ms.accessToken && ms.instagramBusinessId);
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
      if (c.videoFileName || c.videoPublicUrl) videoCount++;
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
        if (!card.videoFileName && !card.videoPublicUrl) return false;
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
      const writeTs = Date.now();
      pendingCardSyncRef.current.set(cardId, writeTs);
      setOverrides((prev) => mergeCardPatch(prev, accountId, cardId, patch));
      if (authUid) {
        setSyncStatus('syncing');
        void pushCardStateToCloud(authUid, accountId, cardId, patch)
          .then(() => {
            setSyncStatus('synced');
          })
          .catch(() => {
            setSyncStatus('error');
          })
          .finally(() => {
            window.setTimeout(() => {
              if (pendingCardSyncRef.current.get(cardId) === writeTs) {
                pendingCardSyncRef.current.delete(cardId);
              }
            }, 2500);
          });
      }
    },
    [authUid]
  );

  // Auto-delete a card's video from Cloudinary if enabled (or forced) and present
  const cleanupCardCloudinary = useCallback(
    async (card: ScriptCard, reasonLabel: string, force = false): Promise<{ deleted: boolean; error?: string }> => {
      if (!activeAccount || !card.cloudinaryPublicId) return { deleted: false };
      if (!force && activeAccount.metaSettings.autoDeleteFromCloudinary === false) {
        return { deleted: false };
      }
      const res = await deleteVideoFromCloudinary({
        cloudName: card.cloudinaryCloudName || activeAccount.metaSettings.cloudinaryCloudName,
        apiKey: activeAccount.metaSettings.cloudinaryApiKey,
        apiSecret: activeAccount.metaSettings.cloudinaryApiSecret,
        publicId: card.cloudinaryPublicId,
      });
      if (res.success) {
        updateCard(card.accountId, card.id, {
          cloudinaryPublicId: undefined,
          cloudinaryCloudName: undefined,
          videoPublicUrl: undefined,
          cloudinaryDeletedAt: Date.now(),
        });
        addToast(`Video permanently deleted from Cloudinary (${reasonLabel}).`, 'info');
        return { deleted: true };
      }
      if (res.error) {
        addToast(`Cloudinary cleanup skipped: ${res.error}`, 'error');
      }
      return { deleted: false, error: res.error };
    },
    [activeAccount, updateCard, addToast]
  );

  const handleCopyVocal = useCallback(
    (card: ScriptCard) => {
      const now = Date.now();
      const willComplete = card.titleCopied && card.status === 'active';
      const patch: CardStatePatch = {
        vocalCopied: true,
        vocalCopiedAt: now,
        ...(willComplete ? { status: 'completed', completedAt: now } : {}),
      };
      // Lock state immediately BEFORE async clipboard call so UI always turns dark reliably
      updateCard(card.accountId, card.id, patch);
      void copyTextToClipboard(card.vocalScript);

      if (willComplete) {
        void cleanupCardCloudinary(card, 'card completed');
        addToast(
          `Card #${String(card.index).padStart(3, '0')} moved to Deleted tab. (Undo only from Deleted tab)`,
          'success'
        );
      } else {
        addToast(`Vocal copied & locked for Card #${String(card.index).padStart(3, '0')}.`, 'success');
      }
    },
    [updateCard, cleanupCardCloudinary, addToast]
  );

  const handleCopyTitle = useCallback(
    (card: ScriptCard) => {
      const fullTitle = `${card.title} ${card.hashtags[0]} ${card.hashtags[1]}`.trim();
      const now = Date.now();
      const willComplete = card.vocalCopied && card.status === 'active';
      const patch: CardStatePatch = {
        titleCopied: true,
        titleCopiedAt: now,
        ...(willComplete ? { status: 'completed', completedAt: now } : {}),
      };
      // Lock state immediately BEFORE async clipboard call so UI always turns dark reliably
      updateCard(card.accountId, card.id, patch);
      void copyTextToClipboard(fullTitle);

      if (willComplete) {
        void cleanupCardCloudinary(card, 'card completed');
        addToast(
          `Card #${String(card.index).padStart(3, '0')} moved to Deleted tab. (Undo only from Deleted tab)`,
          'success'
        );
      } else {
        addToast(`Title & hashtags copied & locked for Card #${String(card.index).padStart(3, '0')}.`, 'success');
      }
    },
    [updateCard, cleanupCardCloudinary, addToast]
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

        const basePatch: CardStatePatch = {
          videoFileName: seoFileName,
          videoMimeType: file.type || 'video/mp4',
          videoSizeBytes: file.size,
          videoUploadedAt: Date.now(),
        };

        // Auto-upload to this account's Cloudinary when configured so video shows on MOBILE & all devices
        if (activeAccount && canUploadToCloudinary(activeAccount.metaSettings)) {
          addToast('Uploading video to cloud so it syncs to mobile & all devices…', 'info');
          try {
            const uploaded = await uploadVideoToCloudinary({
              blob: file,
              fileName: seoFileName,
              cloudName: activeAccount.metaSettings.cloudinaryCloudName,
              uploadPreset: activeAccount.metaSettings.cloudinaryUploadPreset,
              folder: `reelflow/${activeAccount.id}`,
            });
            basePatch.videoPublicUrl = uploaded.secureUrl;
            basePatch.cloudinaryPublicId = uploaded.publicId;
            basePatch.cloudinaryCloudName = uploaded.cloudName;
            basePatch.cloudinaryDeletedAt = undefined;
          } catch (cloudErr) {
            addToast(
              `Saved locally only. Cloud upload failed: ${
                cloudErr instanceof Error ? cloudErr.message : 'Check Cloudinary preset'
              }`,
              'error'
            );
          }
        }

        updateCard(card.accountId, card.id, basePatch);
        await refreshStorageStats();
        addToast(
          basePatch.cloudinaryPublicId
            ? 'Video synced to Cloud! Now visible on mobile & all devices.'
            : syncedFolder
            ? `Saved locally & synced to folder "${folderHandle?.name}". Add Cloudinary in Meta Settings for mobile sync.`
            : `Saved on this device only (${formatBytes(file.size)}). Add Cloudinary in Meta Settings so it shows on mobile.`,
          basePatch.cloudinaryPublicId ? 'success' : 'info'
        );
      } catch (err) {
        addToast(err instanceof Error ? err.message : 'Failed to store video locally.', 'error');
      }
    },
    [activeAccount, folderHandle, updateCard, refreshStorageStats, addToast]
  );

  const handleSyncCardVideoToCloud = useCallback(
    async (card: ScriptCard) => {
      if (!activeAccount || !canUploadToCloudinary(activeAccount.metaSettings)) {
        addToast('Add Cloudinary Cloud Name & Upload Preset in Meta Settings first.', 'info');
        if (activeAccount) setMetaModalAccount(activeAccount);
        return;
      }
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
          addToast('Local video file is on the other device. Open that device and tap Sync Cloud.', 'error');
          return;
        }

        addToast(`Syncing Card #${String(card.index).padStart(3, '0')} video to cloud…`, 'info');
        const uploaded = await uploadVideoToCloudinary({
          blob,
          fileName,
          cloudName: activeAccount.metaSettings.cloudinaryCloudName,
          uploadPreset: activeAccount.metaSettings.cloudinaryUploadPreset,
          folder: `reelflow/${activeAccount.id}`,
        });

        updateCard(card.accountId, card.id, {
          videoFileName: fileName,
          videoMimeType: blob.type || 'video/mp4',
          videoSizeBytes: blob.size,
          videoUploadedAt: Date.now(),
          videoPublicUrl: uploaded.secureUrl,
          cloudinaryPublicId: uploaded.publicId,
          cloudinaryCloudName: uploaded.cloudName,
          cloudinaryDeletedAt: undefined,
        });
        addToast('Video synced to Cloud! Now visible & playable on mobile.', 'success');
      } catch (err) {
        addToast(err instanceof Error ? err.message : 'Cloud sync failed.', 'error');
      }
    },
    [activeAccount, folderHandle, updateCard, addToast]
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

        // Cross-device fallback: download synced Cloudinary video on mobile / other devices
        if (!blob && card.videoPublicUrl && card.videoPublicUrl.startsWith('http')) {
          try {
            const res = await fetch(card.videoPublicUrl);
            if (res.ok) {
              blob = await res.blob();
            }
          } catch {
            // fallback to direct Cloudinary attachment link below
          }
          if (!blob) {
            const attachUrl = card.videoPublicUrl.includes('/video/upload/')
              ? card.videoPublicUrl.replace('/video/upload/', '/video/upload/fl_attachment/')
              : card.videoPublicUrl;
            const a = document.createElement('a');
            a.href = attachUrl;
            a.download = fileName;
            a.rel = 'noreferrer';
            a.target = '_blank';
            document.body.appendChild(a);
            a.click();
            a.remove();
            addToast(`Opening download for ${fileName}`, 'info');
            return;
          }
        }

        if (!blob) {
          addToast(
            'Video is saved locally on another device. Configure Cloudinary & tap Sync Cloud to download on mobile.',
            'error'
          );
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
        addToast('Unable to download video.', 'error');
      }
    },
    [folderHandle, addToast]
  );

  const handleRemoveVideo = useCallback(
    async (card: ScriptCard) => {
      try {
        await cleanupCardCloudinary(card, 'video removed');
        await deleteVideoBlob(card.id);
        updateCard(card.accountId, card.id, {
          videoFileName: undefined,
          videoMimeType: undefined,
          videoSizeBytes: undefined,
          videoUploadedAt: undefined,
          videoPublicUrl: undefined,
          cloudinaryPublicId: undefined,
          cloudinaryCloudName: undefined,
        });
        await refreshStorageStats();
        addToast(`Removed video from Card #${String(card.index).padStart(3, '0')}.`, 'info');
      } catch {
        addToast('Failed to remove video from local storage.', 'error');
      }
    },
    [cleanupCardCloudinary, updateCard, refreshStorageStats, addToast]
  );

  const finalizeInstagramSharedCard = useCallback(
    async (
      card: ScriptCard,
      opts: {
        postId?: string;
        cloudinaryDeleted?: boolean;
        cloudinaryDeleteError?: string;
        shouldForceDeleteCloud?: boolean;
      }
    ) => {
      const now = Date.now();
      let cloudDeleted = Boolean(opts.cloudinaryDeleted);
      let cloudError = opts.cloudinaryDeleteError;

      if (opts.shouldForceDeleteCloud && card.cloudinaryPublicId && !cloudDeleted) {
        const del = await cleanupCardCloudinary(card, 'Instagram share', true);
        cloudDeleted = del.deleted;
        cloudError = del.error;
      }

      updateCard(card.accountId, card.id, {
        status: 'deleted',
        deletedAt: now,
        publishedAt: now,
        publishedPlatforms: ['Instagram'],
        ...(opts.postId ? { publishedPostIds: { instagram: opts.postId } } : {}),
        ...(cloudDeleted
          ? {
              videoPublicUrl: undefined,
              cloudinaryPublicId: undefined,
              cloudinaryCloudName: undefined,
              cloudinaryDeletedAt: now,
            }
          : {}),
      });

      if (cloudDeleted) {
        addToast(
          `Card #${String(card.index).padStart(3, '0')} shared to Instagram, moved to Deleted tab & video permanently deleted from Cloudinary.`,
          'success'
        );
      } else if (cloudError) {
        addToast(
          `Card #${String(card.index).padStart(3, '0')} shared & moved to Deleted tab. Cloudinary note: ${cloudError}`,
          'info'
        );
      } else {
        addToast(
          `Card #${String(card.index).padStart(3, '0')} shared to Instagram & moved to Deleted tab.`,
          'success'
        );
      }
    },
    [cleanupCardCloudinary, updateCard, addToast]
  );

  const tryNativeVideoShare = useCallback(
    async (card: ScriptCard, caption: string): Promise<boolean> => {
      if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
        return false;
      }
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

        // Cross-device mobile share: fetch the synced Cloudinary video so mobile can share Desktop's video directly!
        if (!blob && card.videoPublicUrl && card.videoPublicUrl.startsWith('http')) {
          try {
            const res = await fetch(card.videoPublicUrl);
            if (res.ok) {
              blob = await res.blob();
            }
          } catch {
            // fallback to sharing modal / caption + URL below
          }
        }

        if (blob) {
          const videoFile = new File([blob], fileName, {
            type: blob.type || card.videoMimeType || 'video/mp4',
          });
          const canShareFiles =
            typeof navigator.canShare === 'function' ? navigator.canShare({ files: [videoFile] }) : false;

          if (canShareFiles) {
            try {
              await navigator.share({
                files: [videoFile],
                title: card.title,
                text: caption,
              });
              await finalizeInstagramSharedCard(card, { shouldForceDeleteCloud: true });
              return true;
            } catch (shareErr) {
              if ((shareErr as { name?: string })?.name === 'AbortError') {
                addToast('Instagram share cancelled. Video & card kept safe.', 'info');
                return true;
              }
            }
          }
        }

        return false;
      } catch {
        return false;
      }
    },
    [folderHandle, finalizeInstagramSharedCard, addToast]
  );

  const handleShareToInstagram = useCallback(
    async (card: ScriptCard) => {
      if (!activeAccount) return;
      const caption = `${card.title} ${card.hashtags[0]} ${card.hashtags[1]}`.trim();
      const ms = activeAccount.metaSettings;

      // Path 1: Direct Instagram Reels publish via Meta Graph API (auto caption + zero manual paste)
      if (ms.accessToken && ms.instagramBusinessId) {
        let videoUrl = card.videoPublicUrl?.trim() || '';
        let publicId = card.cloudinaryPublicId?.trim() || '';
        let cloudName = card.cloudinaryCloudName?.trim() || ms.cloudinaryCloudName.trim();

        if (!videoUrl && canUploadToCloudinary(ms)) {
          try {
            const record = await getVideoBlob(card.id);
            if (!record?.blob) {
              addToast('Local video file not found. Please re-upload it first.', 'error');
              return;
            }
            addToast(`Uploading Card #${String(card.index).padStart(3, '0')} to Cloudinary for Instagram...`, 'info');
            const uploaded = await uploadVideoToCloudinary({
              blob: record.blob,
              fileName: record.fileName || card.videoFileName || `${card.id}.mp4`,
              cloudName: ms.cloudinaryCloudName,
              uploadPreset: ms.cloudinaryUploadPreset,
              folder: `reelflow/${activeAccount.id}`,
            });
            videoUrl = uploaded.secureUrl;
            publicId = uploaded.publicId;
            cloudName = uploaded.cloudName;
            updateCard(card.accountId, card.id, {
              videoPublicUrl: videoUrl,
              cloudinaryPublicId: publicId,
              cloudinaryCloudName: cloudName,
              cloudinaryDeletedAt: undefined,
            });
          } catch (err) {
            addToast(
              `Cloudinary upload failed: ${err instanceof Error ? err.message : 'Check preset settings.'}`,
              'error'
            );
            return;
          }
        }

        if (!videoUrl) {
          addToast(
            'Public HTTPS video URL needed for direct Instagram posting. Configure Cloudinary or paste a URL.',
            'info'
          );
          setPublishingCard(card);
          return;
        }

        const cloudDeletePayload = publicId
          ? {
              enabled: true,
              cloudName,
              apiKey: ms.cloudinaryApiKey,
              apiSecret: ms.cloudinaryApiSecret,
              publicId,
            }
          : undefined;

        try {
          const res = await fetch('/api/meta/publish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              instagramBusinessId: ms.instagramBusinessId,
              accessToken: ms.accessToken,
              videoUrl,
              caption,
              platforms: 'instagram',
              cloudinaryDelete: cloudDeletePayload,
            }),
          });
          const data = (await res.json()) as MetaPublishResponse;
          if (!res.ok || !data.success || !data.results?.instagram) {
            addToast(data.error || 'Instagram publish failed. Check Meta token & IG Business ID.', 'error');
            return;
          }

          if (data.results.instagram.status === 'published') {
            await finalizeInstagramSharedCard(
              { ...card, cloudinaryPublicId: publicId || card.cloudinaryPublicId, cloudinaryCloudName: cloudName },
              {
                postId: data.results.instagram.id,
                cloudinaryDeleted: data.cloudinaryDeleted,
                cloudinaryDeleteError: data.cloudinaryDeleteError,
              }
            );
            return;
          }

          // Still processing on Instagram — poll /api/meta/instagram-finish so Cloudinary deletes only AFTER IG finishes
          const containerId = data.results.instagram.id;
          addToast('Instagram video processing… auto-deleting from Cloudinary once live.', 'info');
          for (let attempt = 0; attempt < 8; attempt++) {
            await new Promise((r) => setTimeout(r, 4000));
            const finishRes = await fetch('/api/meta/instagram-finish', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                instagramBusinessId: ms.instagramBusinessId,
                accessToken: ms.accessToken,
                containerId,
                cloudinaryDelete: cloudDeletePayload,
              }),
            });
            const finishData = (await finishRes.json()) as {
              success?: boolean;
              status?: string;
              id?: string;
              cloudinaryDeleted?: boolean;
              cloudinaryDeleteError?: string;
              error?: string;
            };
            if (!finishRes.ok || !finishData.success) {
              addToast(finishData.error || 'Instagram processing check failed.', 'error');
              return;
            }
            if (finishData.status === 'published') {
              await finalizeInstagramSharedCard(
                { ...card, cloudinaryPublicId: publicId || card.cloudinaryPublicId, cloudinaryCloudName: cloudName },
                {
                  postId: finishData.id,
                  cloudinaryDeleted: finishData.cloudinaryDeleted,
                  cloudinaryDeleteError: finishData.cloudinaryDeleteError,
                }
              );
              return;
            }
          }

          addToast(
            'Instagram is still processing this video. Keeping Cloudinary copy safe for now — check your IG app shortly.',
            'info'
          );
          return;
        } catch (err) {
          addToast(err instanceof Error ? err.message : 'Network error publishing to Instagram.', 'error');
          return;
        }
      }

      // Path 2: Meta API not configured yet -> Copy caption + Native Web Share Sheet (works for local OR synced Cloud videos!)
      await copyTextToClipboard(caption);

      const sharedNatively = await tryNativeVideoShare(card, caption);
      if (sharedNatively) return;

      // Fallback modal (with IG App link, IG Web link, Download, Copy Video Link & Delete confirm)
      setIgShareCard(card);
      addToast('Title & 2 hashtags copied! Use Instagram link below to share.', 'info');
    },
    [activeAccount, updateCard, finalizeInstagramSharedCard, tryNativeVideoShare, addToast]
  );

  const handleConfirmInstagramShared = useCallback(
    async (card: ScriptCard) => {
      await finalizeInstagramSharedCard(card, { shouldForceDeleteCloud: true });
    },
    [finalizeInstagramSharedCard]
  );

  const handleGenerateAiVariation = useCallback(
    async (card: ScriptCard) => {
      if (!activeAccount) return;
      const fresh = generateFreshLocalVariation(activeAccount, card);
      updateCard(card.accountId, card.id, {
        ...fresh,
        aiEnhanced: true,
      });
      addToast(
        `Fresh Devanagari script ready for Card #${String(card.index).padStart(3, '0')} (free, offline).`,
        'success'
      );
    },
    [activeAccount, updateCard, addToast]
  );

  const handleDeleteOrArchive = useCallback(
    (card: ScriptCard) => {
      updateCard(card.accountId, card.id, { status: 'deleted', deletedAt: Date.now() });
      void cleanupCardCloudinary(card, 'card moved to deleted folder');
      addToast(
        `Card #${String(card.index).padStart(3, '0')} moved to Deleted tab. (Undo only from Deleted tab)`,
        'info'
      );
    },
    [updateCard, cleanupCardCloudinary, addToast]
  );

  const handleRestore = useCallback(
    (card: ScriptCard) => {
      updateCard(card.accountId, card.id, {
        status: 'active',
        vocalCopied: false,
        titleCopied: false,
        vocalCopiedAt: undefined,
        titleCopiedAt: undefined,
        completedAt: undefined,
        deletedAt: undefined,
      });
      addToast(`Card #${String(card.index).padStart(3, '0')} undone & restored to Active Cards.`, 'success');
    },
    [updateCard, addToast]
  );

  const handlePermanentDelete = useCallback(
    (card: ScriptCard) => {
      void cleanupCardCloudinary(card, 'card permanently deleted');
      void deleteVideoBlob(card.id).then(() => refreshStorageStats());
      setOverrides((prev) => {
        const accountMap = prev[card.accountId] ? { ...prev[card.accountId] } : {};
        delete accountMap[card.id];
        return { ...prev, [card.accountId]: accountMap };
      });
      if (authUid) {
        void deleteCardStateFromCloud(authUid, card.id).catch(() => setSyncStatus('error'));
      }
      addToast(`Cleared saved state & video for Card #${String(card.index).padStart(3, '0')}.`, 'info');
    },
    [authUid, cleanupCardCloudinary, refreshStorageStats, addToast]
  );

  const handleCreateAccount = (newAccount: BrandAccount) => {
    setAccounts((prev) => [...prev, newAccount]);
    if (authUid) {
      void pushAccountToCloud(authUid, newAccount).catch(() => setSyncStatus('error'));
    }
    setActiveAccountId(newAccount.id);
    setSubTab('active');
    setSearchQuery('');
    setFilterMode('all');
    addToast(`Created "${newAccount.name}" with ${CARDS_PER_ACCOUNT} Devanagari script cards.`, 'success');
  };

  const handleDeleteCustomAccount = (account: BrandAccount) => {
    if (account.isDefault) return;
    if (authUid) {
      void deleteAccountFromCloud(authUid, account.id).catch(() => setSyncStatus('error'));
    }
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
    const existingAccount = accountsRef.current.find((acc) => acc.id === accountId);
    const updatedAccount: BrandAccount | null = existingAccount
      ? { ...existingAccount, metaSettings: settings }
      : null;
    setAccounts((prev) =>
      prev.map((acc) => (acc.id === accountId ? { ...acc, metaSettings: settings } : acc))
    );
    if (authUid && updatedAccount) {
      setSyncStatus('syncing');
      void pushAccountToCloud(authUid, updatedAccount)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
    addToast('Meta & Cloudinary settings saved & synced to cloud.', 'success');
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

  const handleCloudinaryUploaded = (
    cardId: string,
    secureUrl: string,
    publicId: string,
    cloudName: string
  ) => {
    if (!activeAccount) return;
    updateCard(activeAccount.id, cardId, {
      videoPublicUrl: secureUrl,
      cloudinaryPublicId: publicId,
      cloudinaryCloudName: cloudName,
      cloudinaryDeletedAt: undefined,
    });
    addToast('Video uploaded to Cloudinary and ready for Meta Reels.', 'success');
  };

  const handlePublished = (
    cardId: string,
    payload: {
      publicUrl: string;
      platforms: string[];
      postIds: Record<string, string>;
      cloudinaryDeleted?: boolean;
      cloudinaryDeleteError?: string;
    }
  ) => {
    if (!activeAccount) return;
    updateCard(activeAccount.id, cardId, {
      videoPublicUrl: payload.cloudinaryDeleted ? undefined : payload.publicUrl,
      ...(payload.cloudinaryDeleted
        ? {
            cloudinaryPublicId: undefined,
            cloudinaryCloudName: undefined,
            cloudinaryDeletedAt: Date.now(),
          }
        : {}),
      publishedAt: Date.now(),
      publishedPlatforms: payload.platforms,
      publishedPostIds: payload.postIds,
    });
    addToast(
      payload.cloudinaryDeleted
        ? `Published to ${payload.platforms.join(' & ')} & deleted from Cloudinary.`
        : `Reel published to ${payload.platforms.join(' & ')}.`,
      'success'
    );
  };

  const handleSyncQueue = async (account: BrandAccount, settings: MetaSettings) => {
    const base = getBaseCardsForAccount(account);
    const accOverrides = overrides[account.id] || {};
    const readyItems = base
      .map((card) => ({ ...card, ...(accOverrides[card.id] || {}) }))
      .filter(
        (c) =>
          c.status === 'active' &&
          !c.publishedAt &&
          Boolean(c.videoPublicUrl && c.videoPublicUrl.startsWith('http'))
      )
      .map((c) => ({
        cardId: c.id,
        cardIndex: c.index,
        videoUrl: c.videoPublicUrl!,
        caption: `${c.title} ${c.hashtags[0]} ${c.hashtags[1]}`.trim(),
        cloudinaryPublicId: c.cloudinaryPublicId,
      }));

    const res = await fetch('/api/queue/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: account.id,
        accountName: account.name,
        facebookPageId: settings.facebookPageId,
        instagramBusinessId: settings.instagramBusinessId,
        accessToken: settings.accessToken,
        platforms: settings.targetPlatforms,
        dailyPostTimeIst: settings.dailyPostTimeIst,
        autoPublishEnabled: settings.autoPublishEnabled,
        autoDeleteFromCloudinary: settings.autoDeleteFromCloudinary,
        cloudinaryCloudName: settings.cloudinaryCloudName,
        cloudinaryApiKey: settings.cloudinaryApiKey,
        cloudinaryApiSecret: settings.cloudinaryApiSecret,
        items: readyItems,
      }),
    });
    const data = (await res.json()) as { success?: boolean; error?: string; queuedCount?: number };
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to sync auto-publish queue.');
    }
    addToast(`Synced ${data.queuedCount ?? readyItems.length} video(s) to ${account.name}'s auto-publish queue.`, 'success');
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
      if (authUid) {
        setSyncStatus('syncing');
        void mergeLocalDataIntoCloud(authUid, parsed.accounts, parsed.overrides)
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('error'));
      }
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

  const handleSwipeTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [role="tablist"], video')) return;
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleSwipeTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || accounts.length < 2) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 75 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
    const currentIdx = accounts.findIndex((a) => a.id === activeAccount?.id);
    if (currentIdx === -1) return;
    const nextIdx = dx < 0 ? currentIdx + 1 : currentIdx - 1;
    if (nextIdx >= 0 && nextIdx < accounts.length) {
      setActiveAccountId(accounts[nextIdx].id);
      setFilterMode('all');
    }
  };

  return (
    <div
      className={`min-h-screen w-full max-w-full overflow-x-clip bg-gradient-to-br ${theme.canvasTint} text-slate-900 flex flex-col transition-colors duration-300`}
    >
      {/* Clean Frosted Sticky Top Bar — Wordmark left, My Profile right (NO Add Account button in header) */}
      <header className="sticky top-0 z-30 w-full bg-white/90 backdrop-blur-xl border-b border-slate-200/70 shadow-xs">
        <div className="max-w-[1440px] w-full mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          {/* Left: Vibrant Gradient Wordmark */}
          <span className="font-display font-extrabold text-[17px] sm:text-lg tracking-tight bg-gradient-to-r from-blue-600 via-violet-600 to-fuchsia-600 bg-clip-text text-transparent truncate min-w-0">
            ReelFlow Studio
          </span>

          {/* Right: Desktop Cloud Sync + PWA Install + My Profile button (all screens) */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-2">
              <CloudSyncButton
                user={authUser}
                authReady={authReady}
                syncStatus={syncStatus}
                onSignIn={() => void handleCloudSignIn()}
                onSignOut={() => void handleCloudSignOut()}
              />
              <PWAInstallButton />
            </div>

            <button
              type="button"
              onClick={() => setShowProfile(true)}
              aria-label="Open My Profile"
              className="relative inline-flex items-center gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-bold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-full shadow-xs cursor-pointer transition-all whitespace-nowrap shrink-0 active:scale-95"
            >
              {authUser?.photoURL ? (
                <img
                  src={authUser.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded-full object-cover shrink-0"
                />
              ) : (
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-gradient-to-br from-blue-600 to-violet-600 text-white shrink-0">
                  <UserIcon className="w-3 h-3" />
                </span>
              )}
              <span>My Profile</span>
              {authUser && (
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    syncStatus === 'error' ? 'bg-rose-500' : 'bg-emerald-500'
                  }`}
                />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content — supports left/right screen swipe on mobile to switch brands */}
      <main
        onTouchStart={handleSwipeTouchStart}
        onTouchEnd={handleSwipeTouchEnd}
        className="flex-1 max-w-[1440px] w-full min-w-0 mx-auto px-3 sm:px-6 pt-3 sm:pt-4 pb-24 md:pb-8 space-y-3 sm:space-y-4"
      >
        {/* Colourful Swipeable Brand Tabs (TaskBill · MotionFly Ai · Fixfly) */}
        <BrandSwipeTabs
          accounts={accounts}
          activeAccountId={activeAccount?.id || ''}
          onSelect={(id) => {
            setActiveAccountId(id);
            setFilterMode('all');
          }}
        />
        {/* Slim Colourful Brand Strip */}
        {activeAccount && (
          <section
            className={`relative w-full max-w-full min-w-0 overflow-hidden rounded-2xl ${theme.heroGradient} ${theme.heroShadow} text-white px-3.5 sm:px-5 py-3`}
          >
            <div className="pointer-events-none absolute -top-14 -right-10 w-44 h-44 rounded-full bg-white/15 blur-2xl" />

            <div className="relative flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5 min-w-0">
              {/* Left: Brand name, website, compact inline counts & tiny progress bar */}
              <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1 min-w-0">
                <h1 className="font-display text-base sm:text-xl font-extrabold tracking-tight text-white truncate max-w-full">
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
                  className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-white/90 hover:text-white underline underline-offset-2 truncate max-w-full"
                >
                  <span className="truncate">{activeAccount.website}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
                {!activeAccount.isDefault && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomAccount(activeAccount)}
                    className="inline-flex items-center gap-1 text-xs text-white/80 hover:text-white underline cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3 h-3 shrink-0" />
                    Remove
                  </button>
                )}

                <span className="hidden sm:inline text-white/40" aria-hidden="true">|</span>

                <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-white/95 font-medium tabular-nums w-full sm:w-auto">
                  <span>{counts.activeCount} active</span>
                  <span aria-hidden="true">·</span>
                  <span>{counts.archiveCount} done</span>
                  <span aria-hidden="true">·</span>
                  <span>{counts.videoCount} videos</span>
                  <span aria-hidden="true">·</span>
                  <span>{counts.publishedCount} published</span>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-1">
                  <div className="flex-1 sm:flex-none sm:w-20 h-1.5 rounded-full bg-white/25 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${theme.progressBar}`}
                      style={{
                        width: `${Math.max(counts.progressPct, counts.archiveCount > 0 ? 4 : 0)}%`,
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-white/95 tabular-nums whitespace-nowrap">
                    {counts.progressPct}%
                  </span>
                </div>
              </div>

              {/* Right: Desktop utility controls (on mobile, tucked cleanly inside My Profile + Bottom Bar) */}
              <div className="hidden sm:flex items-center flex-wrap xl:flex-nowrap gap-1.5 shrink-0">
                <div
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] text-white bg-white/15 border border-white/25 rounded-lg font-mono tabular-nums whitespace-nowrap"
                  title={
                    storageInfo.quotaBytes > 0
                      ? `Local IndexedDB usage: ${formatBytes(storageInfo.videoBytes)} across ${storageInfo.videoCount} videos (quota: ${formatBytes(storageInfo.quotaBytes)})`
                      : `Local IndexedDB usage: ${formatBytes(storageInfo.videoBytes)} across ${storageInfo.videoCount} videos`
                  }
                >
                  <HardDrive className="w-3 h-3 shrink-0" />
                  <span>
                    {formatBytes(storageInfo.videoBytes)} · {storageInfo.videoCount} vid
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => void handleLinkLocalFolder()}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-all whitespace-nowrap ${
                    folderHandle
                      ? 'bg-emerald-400/25 border-emerald-200/60 text-white hover:bg-emerald-400/35'
                      : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                  {folderHandle ? `Folder: ${folderHandle.name}` : 'Link Folder'}
                </button>

                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-white/15 border border-white/25 rounded-lg hover:bg-white/25 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  Export
                </button>

                <button
                  type="button"
                  onClick={() => backupInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-white/15 border border-white/25 rounded-lg hover:bg-white/25 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  Import
                </button>

                <button
                  type="button"
                  onClick={() => setShowAddAccount(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-white/15 border border-white/25 rounded-lg hover:bg-white/25 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  Add Brand
                </button>

                <button
                  type="button"
                  onClick={() => setMetaModalAccount(activeAccount)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-all whitespace-nowrap active:scale-95 ${theme.metaBtn}`}
                >
                  <Settings2 className="w-3.5 h-3.5 shrink-0" />
                  {metaConfigured ? 'Meta Ready' : 'Meta Auto-Post'}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Hidden backup file input shared by banner and Profile modal */}
        <input
          ref={backupInputRef}
          type="file"
          accept="application/json,.json"
          onChange={(e) => void handleImportBackup(e)}
          className="hidden"
        />

        {/* Sub-Tabs + Search + Filter Toolbar */}
        <section className="w-full max-w-full min-w-0 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3 bg-white/90 backdrop-blur-md p-2.5 sm:p-3 rounded-2xl border border-white shadow-sm">
          <div className="grid grid-cols-2 md:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full md:w-auto">
            <button
              type="button"
              onClick={() => {
                setSubTab('active');
                setFilterMode('all');
              }}
              className={`px-2.5 sm:px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-all truncate tabular-nums ${
                subTab === 'active'
                  ? theme.tabActive
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active ({counts.activeCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('archive');
                setFilterMode('all');
              }}
              className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-all truncate tabular-nums ${
                subTab === 'archive'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Archive className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                <span className="sm:hidden">Deleted ({counts.archiveCount})</span>
                <span className="hidden sm:inline">Completed / Deleted ({counts.archiveCount})</span>
              </span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5 w-full md:flex-1 md:max-w-xl justify-end min-w-0">
            <div className="relative flex-1 min-w-0 w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search हिंदी script, #042..."
                className="w-full min-w-0 pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 focus:bg-white transition-colors"
              />
            </div>

            <select
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value)}
              aria-label="Filter cards"
              className="w-full sm:w-auto min-w-0 px-3 py-2 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 focus:bg-white cursor-pointer shrink-0 font-hindi"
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

        {/* TaskBill Arlo Voiceover Batch Bar — ONLY visible on TaskBill account */}
        {activeAccount?.id === 'taskbill' && (
          <section className="w-full max-w-full min-w-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-blue-50/95 border border-blue-200 px-3.5 py-2.5 rounded-2xl shadow-2xs">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
                <Volume2 className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold text-blue-950 truncate">
                  Arlo Deep Hindi Voiceovers (#201–#800) ·{' '}
                  <span className="tabular-nums text-blue-700">
                    {Object.keys(voiceoverMap).length} / 600 Ready
                  </span>
                </div>
                {batchVoRunning ? (
                  <div className="flex items-center gap-2 mt-1">
                    <div className="flex-1 max-w-xs h-1.5 rounded-full bg-blue-200 overflow-hidden">
                      <div
                        className="h-full bg-blue-700 rounded-full transition-all duration-300"
                        style={{
                          width: `${batchVoTotal > 0 ? Math.round((batchVoDone / batchVoTotal) * 100) : 0}%`,
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-blue-800 tabular-nums whitespace-nowrap">
                      {batchVoLabel}: {batchVoDone}/{batchVoTotal}
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-blue-800/80 truncate">
                    Cards #001–#200 untouched · Generate MP3 inline &amp; download directly per card
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-1.5 shrink-0">
              {batchVoRunning ? (
                <button
                  type="button"
                  onClick={handleStopBatchVoiceover}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Pause className="w-3.5 h-3.5 shrink-0" />
                  Stop Batch
                </button>
              ) : (
                <>
                  {(() => {
                    const pageMissing = visibleCards.filter(
                      (c) => isTaskBillVoiceoverEligible(c.accountId, c.index) && !voiceoverMap[c.id]
                    ).length;
                    const allEligible = mergedCards.filter(
                      (c) => isTaskBillVoiceoverEligible(c.accountId, c.index) && !voiceoverMap[c.id]
                    );
                    return (
                      <>
                        {pageMissing > 0 && (
                          <button
                            type="button"
                            onClick={() => void handleStartBatchVoiceover(visibleCards, 'Page')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-blue-900 bg-white border border-blue-300 hover:bg-blue-100 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
                          >
                            Generate Page ({pageMissing})
                          </button>
                        )}
                        {allEligible.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void handleStartBatchVoiceover(allEligible, 'All')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer transition-colors whitespace-nowrap shadow-xs"
                          >
                            <Volume2 className="w-3.5 h-3.5 shrink-0" />
                            Generate All Remaining ({allEligible.length})
                          </button>
                        )}
                      </>
                    );
                  })()}
                </>
              )}
            </div>
          </section>
        )}

        {/* Top Compact Range Summary & Page Switcher */}
        <div className="flex items-center justify-between gap-2 text-xs text-slate-600 font-medium tabular-nums px-0.5 min-w-0">
          <span className="truncate">
            <span className="sm:hidden">
              {startItem}–{endItem} / {filteredCards.length}
              {filteredCards.length > 0 && ` · P${safePage}/${totalPages}`}
            </span>
            <span className="hidden sm:inline">
              Showing {startItem}–{endItem} of {filteredCards.length} cards
              {filteredCards.length > 0 && ` · Page ${safePage} of ${totalPages}`}
            </span>
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="inline-flex items-center gap-0.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                Prev
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className="inline-flex items-center gap-0.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          )}
        </div>

        {/* Colourful Script Card Grid (100 cards max per page) */}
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 xl:gap-5">
            {visibleCards.map((card) => (
              <ScriptCardItem
                key={card.id}
                card={card}
                theme={theme}
                isArchiveView={subTab === 'archive'}
                metaConfigured={metaConfigured}
                instagramReady={instagramReady}
                cloudinaryConfigured={Boolean(
                  activeAccount && canUploadToCloudinary(activeAccount.metaSettings)
                )}
                onCopyVocal={handleCopyVocal}
                onCopyTitle={handleCopyTitle}
                onUploadVideo={handleUploadVideo}
                onSyncVideoToCloud={handleSyncCardVideoToCloud}
                onDownloadVideo={handleDownloadVideo}
                onRemoveVideo={handleRemoveVideo}
                onShareInstagram={handleShareToInstagram}
                onOpenPublish={setPublishingCard}
                onOpenEdit={setEditingCard}
                onGenerateAiVariation={handleGenerateAiVariation}
                onDeleteOrArchive={handleDeleteOrArchive}
                onRestore={handleRestore}
                onPermanentDelete={handlePermanentDelete}
                voiceoverInfo={voiceoverMap[card.id]}
                voiceoverGenerating={generatingVoIds.has(card.id)}
                onGenerateVoiceover={handleGenerateCardVoiceover}
              />
            ))}
          </div>
        )}

        {/* Bottom Pagination Controls */}
        {totalPages > 1 && (
          <nav
            aria-label="Pagination"
            className="flex flex-wrap items-center justify-center gap-1.5 pt-3 pb-4"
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
        readyCloudCards={mergedCards.filter(
          (c) =>
            c.status === 'active' &&
            !c.publishedAt &&
            Boolean(c.videoPublicUrl && c.videoPublicUrl.startsWith('http'))
        )}
        onClose={() => setMetaModalAccount(null)}
        onSave={handleSaveMetaSettings}
        onSyncQueue={handleSyncQueue}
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
        onCloudinaryUploaded={handleCloudinaryUploaded}
        onPublished={handlePublished}
      />

      <InstagramShareModal
        card={igShareCard}
        accountName={activeAccount?.name || ''}
        onClose={() => setIgShareCard(null)}
        onCopyCaption={async (card) => {
          const text = `${card.title} ${card.hashtags[0]} ${card.hashtags[1]}`.trim();
          await copyTextToClipboard(text);
          addToast('Title & 2 hashtags copied to clipboard.', 'success');
        }}
        onCopyVideoLink={async (url) => {
          await copyTextToClipboard(url);
          addToast('Cloud video link copied to clipboard.', 'success');
        }}
        onDownloadVideo={handleDownloadVideo}
        onConfirmShared={handleConfirmInstagramShared}
        onOpenMetaSettings={() => {
          if (activeAccount) setMetaModalAccount(activeAccount);
        }}
      />

      <ProfileModal
        open={showProfile}
        onClose={() => setShowProfile(false)}
        user={authUser}
        authReady={authReady}
        syncStatus={syncStatus}
        activeBrandName={activeAccount?.name || 'Brand'}
        accountCount={accounts.length}
        storageInfo={storageInfo}
        folderName={folderHandle?.name || null}
        onSignIn={() => void handleCloudSignIn()}
        onSignOut={() => void handleCloudSignOut()}
        onAddAccount={() => setShowAddAccount(true)}
        onOpenMetaSettings={() => {
          if (activeAccount) setMetaModalAccount(activeAccount);
        }}
        onLinkFolder={() => void handleLinkLocalFolder()}
        onExportBackup={handleExportBackup}
        onImportBackupClick={() => backupInputRef.current?.click()}
      />

      <MobileBottomNav
        subTab={subTab}
        archiveCount={counts.archiveCount}
        metaConfigured={metaConfigured}
        authUser={authUser}
        activeTabGradient={theme.heroGradient}
        onSelectActive={() => {
          setSubTab('active');
          setFilterMode('all');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSelectArchive={() => {
          setSubTab('archive');
          setFilterMode('all');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onAddBrand={() => setShowAddAccount(true)}
        onOpenMeta={() => {
          if (activeAccount) setMetaModalAccount(activeAccount);
        }}
        onOpenProfile={() => setShowProfile(true)}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <OfflineIndicator />
    </div>
  );
}
