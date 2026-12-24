import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type FieldValue,
} from 'firebase/firestore';
import type { BrandAccount, CardStatePatch, MetaSettings, StoredCardOverrides } from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function isSafeId(id: string): boolean {
  return VALID_ID_RE.test(id);
}

function clampStr(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.slice(0, maxLen) : '';
}

function sanitizeMetaSettings(ms: MetaSettings): MetaSettings {
  return {
    facebookPageId: clampStr(ms.facebookPageId, 80),
    instagramBusinessId: clampStr(ms.instagramBusinessId, 80),
    accessToken: clampStr(ms.accessToken, 2000),
    publicVideoBaseUrl: clampStr(ms.publicVideoBaseUrl, 500),
    cloudinaryCloudName: clampStr(ms.cloudinaryCloudName, 100),
    cloudinaryUploadPreset: clampStr(ms.cloudinaryUploadPreset, 120),
    cloudinaryApiKey: clampStr(ms.cloudinaryApiKey, 120),
    cloudinaryApiSecret: clampStr(ms.cloudinaryApiSecret, 200),
    autoDeleteFromCloudinary: ms.autoDeleteFromCloudinary !== false,
    autoPublishEnabled: Boolean(ms.autoPublishEnabled),
    dailyPostTimeIst: clampStr(ms.dailyPostTimeIst || '10:00', 20),
    targetPlatforms:
      ms.targetPlatforms === 'facebook' || ms.targetPlatforms === 'instagram'
        ? ms.targetPlatforms
        : 'both',
  };
}

function buildAccountPayload(account: BrandAccount, uid: string, isCreate: boolean) {
  const safePoints = Array.isArray(account.keyPoints)
    ? account.keyPoints.filter((p) => typeof p === 'string').slice(0, 30)
    : [];
  const safeTags = Array.isArray(account.defaultHashtags)
    ? account.defaultHashtags.filter((t) => typeof t === 'string').slice(0, 10)
    : [];

  return {
    id: account.id,
    ownerId: uid,
    name: clampStr(account.name || account.id, 120) || 'Brand',
    website: clampStr(account.website, 200),
    description: clampStr(account.description, 1200),
    targetAudience: clampStr(account.targetAudience, 500),
    keyPoints: safePoints,
    defaultHashtags: safeTags,
    accentColor: clampStr(account.accentColor || '#2563EB', 20),
    ...(account.isDefault !== undefined ? { isDefault: Boolean(account.isDefault) } : {}),
    clientCreatedAt: Number(account.createdAt) || Date.now(),
    metaSettings: sanitizeMetaSettings(account.metaSettings),
    ...(isCreate ? { createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeCardPatchForCloud(
  patch: CardStatePatch,
  forUpdate: boolean
): Record<string, unknown | FieldValue> {
  const out: Record<string, unknown | FieldValue> = {};

  const handleString = (key: keyof CardStatePatch, maxLen: number) => {
    if (!(key in patch)) return;
    const v = patch[key];
    if (typeof v === 'string') out[key] = v.slice(0, maxLen);
    else if (v === undefined && forUpdate) out[key] = deleteField();
  };
  const handleNumber = (key: keyof CardStatePatch) => {
    if (!(key in patch)) return;
    const v = patch[key];
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = v;
    else if (v === undefined && forUpdate) out[key] = deleteField();
  };
  const handleBool = (key: keyof CardStatePatch) => {
    if (!(key in patch)) return;
    const v = patch[key];
    if (typeof v === 'boolean') out[key] = v;
    else if (v === undefined && forUpdate) out[key] = deleteField();
  };

  if ('status' in patch) {
    if (patch.status === 'active' || patch.status === 'completed' || patch.status === 'deleted') {
      out.status = patch.status;
    }
  }
  handleBool('vocalCopied');
  handleBool('titleCopied');
  handleString('vocalScript', 4000);
  handleString('title', 300);
  if ('hashtags' in patch && Array.isArray(patch.hashtags) && patch.hashtags.length === 2) {
    out.hashtags = [String(patch.hashtags[0]).slice(0, 80), String(patch.hashtags[1]).slice(0, 80)];
  }
  handleNumber('wordCount');
  handleNumber('estimatedSeconds');
  handleNumber('vocalCopiedAt');
  handleNumber('titleCopiedAt');
  handleNumber('completedAt');
  handleNumber('deletedAt');
  handleString('videoFileName', 240);
  handleString('videoMimeType', 80);
  handleNumber('videoSizeBytes');
  handleNumber('videoUploadedAt');
  handleString('videoPublicUrl', 1000);
  handleString('cloudinaryPublicId', 240);
  handleString('cloudinaryCloudName', 80);
  handleNumber('cloudinaryDeletedAt');
  handleString('scheduledDate', 40);
  handleNumber('publishedAt');
  if ('publishedPlatforms' in patch && Array.isArray(patch.publishedPlatforms)) {
    out.publishedPlatforms = patch.publishedPlatforms
      .filter((p) => typeof p === 'string')
      .slice(0, 5);
  }
  if ('publishedPostIds' in patch && patch.publishedPostIds && typeof patch.publishedPostIds === 'object') {
    const entries = Object.entries(patch.publishedPostIds)
      .filter(([, val]) => typeof val === 'string')
      .slice(0, 5);
    out.publishedPostIds = Object.fromEntries(entries);
  }
  handleBool('aiEnhanced');

  return out;
}

export function cloudDocToBrandAccount(data: Record<string, unknown>): BrandAccount {
  const ms = (data.metaSettings && typeof data.metaSettings === 'object'
    ? data.metaSettings
    : {}) as Partial<MetaSettings>;

  return {
    id: String(data.id || ''),
    name: String(data.name || ''),
    website: String(data.website || ''),
    description: String(data.description || ''),
    targetAudience: String(data.targetAudience || ''),
    keyPoints: Array.isArray(data.keyPoints) ? data.keyPoints.map(String) : [],
    defaultHashtags: Array.isArray(data.defaultHashtags) ? data.defaultHashtags.map(String) : [],
    accentColor: String(data.accentColor || '#2563EB'),
    isDefault: Boolean(data.isDefault),
    createdAt: Number(data.clientCreatedAt) || Date.now(),
    metaSettings: {
      facebookPageId: String(ms.facebookPageId || ''),
      instagramBusinessId: String(ms.instagramBusinessId || ''),
      accessToken: String(ms.accessToken || ''),
      publicVideoBaseUrl: String(ms.publicVideoBaseUrl || ''),
      cloudinaryCloudName: String(ms.cloudinaryCloudName || ''),
      cloudinaryUploadPreset: String(ms.cloudinaryUploadPreset || ''),
      cloudinaryApiKey: String(ms.cloudinaryApiKey || ''),
      cloudinaryApiSecret: String(ms.cloudinaryApiSecret || ''),
      autoDeleteFromCloudinary: ms.autoDeleteFromCloudinary !== false,
      autoPublishEnabled: Boolean(ms.autoPublishEnabled),
      dailyPostTimeIst: String(ms.dailyPostTimeIst || '10:00'),
      targetPlatforms:
        ms.targetPlatforms === 'facebook' || ms.targetPlatforms === 'instagram'
          ? ms.targetPlatforms
          : 'both',
    },
  };
}

export function cloudDocToCardPatch(data: Record<string, unknown>): CardStatePatch {
  const patch: CardStatePatch = {};
  if (data.status === 'active' || data.status === 'completed' || data.status === 'deleted') {
    patch.status = data.status;
  }
  if (typeof data.vocalCopied === 'boolean') patch.vocalCopied = data.vocalCopied;
  if (typeof data.titleCopied === 'boolean') patch.titleCopied = data.titleCopied;
  if (typeof data.vocalScript === 'string') patch.vocalScript = data.vocalScript;
  if (typeof data.title === 'string') patch.title = data.title;
  if (Array.isArray(data.hashtags) && data.hashtags.length === 2) {
    patch.hashtags = [String(data.hashtags[0]), String(data.hashtags[1])];
  }
  if (typeof data.wordCount === 'number') patch.wordCount = data.wordCount;
  if (typeof data.estimatedSeconds === 'number') patch.estimatedSeconds = data.estimatedSeconds;
  if (typeof data.vocalCopiedAt === 'number') patch.vocalCopiedAt = data.vocalCopiedAt;
  if (typeof data.titleCopiedAt === 'number') patch.titleCopiedAt = data.titleCopiedAt;
  if (typeof data.completedAt === 'number') patch.completedAt = data.completedAt;
  if (typeof data.deletedAt === 'number') patch.deletedAt = data.deletedAt;
  if (typeof data.videoFileName === 'string') patch.videoFileName = data.videoFileName;
  if (typeof data.videoMimeType === 'string') patch.videoMimeType = data.videoMimeType;
  if (typeof data.videoSizeBytes === 'number') patch.videoSizeBytes = data.videoSizeBytes;
  if (typeof data.videoUploadedAt === 'number') patch.videoUploadedAt = data.videoUploadedAt;
  if (typeof data.videoPublicUrl === 'string') patch.videoPublicUrl = data.videoPublicUrl;
  if (typeof data.cloudinaryPublicId === 'string') patch.cloudinaryPublicId = data.cloudinaryPublicId;
  if (typeof data.cloudinaryCloudName === 'string') patch.cloudinaryCloudName = data.cloudinaryCloudName;
  if (typeof data.cloudinaryDeletedAt === 'number') patch.cloudinaryDeletedAt = data.cloudinaryDeletedAt;
  if (typeof data.scheduledDate === 'string') patch.scheduledDate = data.scheduledDate;
  if (typeof data.publishedAt === 'number') patch.publishedAt = data.publishedAt;
  if (Array.isArray(data.publishedPlatforms)) {
    patch.publishedPlatforms = data.publishedPlatforms.map(String);
  }
  if (data.publishedPostIds && typeof data.publishedPostIds === 'object') {
    patch.publishedPostIds = data.publishedPostIds as Record<string, string>;
  }
  if (typeof data.aiEnhanced === 'boolean') patch.aiEnhanced = data.aiEnhanced;
  return patch;
}

export async function pushAccountToCloud(uid: string, account: BrandAccount): Promise<void> {
  if (!isSafeId(uid) || !isSafeId(account.id)) return;
  const path = `users/${uid}/accounts/${account.id}`;
  const ref = doc(db, 'users', uid, 'accounts', account.id);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const payload = buildAccountPayload(account, uid, false);
      // Remove immutable keys for update
      const { id: _id, ownerId: _ownerId, ...updateFields } = payload;
      await updateDoc(ref, updateFields);
    } else {
      await setDoc(ref, buildAccountPayload(account, uid, true));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAccountFromCloud(uid: string, accountId: string): Promise<void> {
  if (!isSafeId(uid) || !isSafeId(accountId)) return;
  const path = `users/${uid}/accounts/${accountId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'accounts', accountId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function pushCardStateToCloud(
  uid: string,
  accountId: string,
  cardId: string,
  patch: CardStatePatch
): Promise<void> {
  if (!isSafeId(uid) || !isSafeId(accountId) || !isSafeId(cardId)) return;
  const path = `users/${uid}/cardStates/${cardId}`;
  const ref = doc(db, 'users', uid, 'cardStates', cardId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const fields = sanitizeCardPatchForCloud(patch, true);
      fields.updatedAt = serverTimestamp();
      await updateDoc(ref, fields);
    } else {
      const fields = sanitizeCardPatchForCloud(patch, false);
      await setDoc(ref, {
        ...fields,
        cardId,
        accountId,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCardStateFromCloud(uid: string, cardId: string): Promise<void> {
  if (!isSafeId(uid) || !isSafeId(cardId)) return;
  const path = `users/${uid}/cardStates/${cardId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'cardStates', cardId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Smart one-time merge on sign-in:
 * Pushes local brand accounts & card overrides that do NOT yet exist in Firestore,
 * so a user signing in from their PWA (e.g. with Fixfly #001 completed) preserves
 * all their progress and immediately syncs it to every browser and device.
 */
export async function mergeLocalDataIntoCloud(
  uid: string,
  localAccounts: BrandAccount[],
  localOverrides: StoredCardOverrides
): Promise<{ uploadedAccounts: number; uploadedCards: number }> {
  if (!isSafeId(uid)) return { uploadedAccounts: 0, uploadedCards: 0 };

  let uploadedAccounts = 0;
  let uploadedCards = 0;

  // 1. Check existing cloud accounts
  const accCol = collection(db, 'users', uid, 'accounts');
  const existingAccIds = new Set<string>();
  try {
    const accSnap = await getDocs(query(accCol, where('ownerId', '==', uid), limit(50)));
    accSnap.forEach((d) => existingAccIds.add(d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/accounts`);
  }

  for (const acc of localAccounts) {
    if (!isSafeId(acc.id)) continue;
    const hasMetaConfig = Boolean(
      acc.metaSettings.accessToken ||
        acc.metaSettings.cloudinaryCloudName ||
        acc.metaSettings.facebookPageId ||
        acc.metaSettings.instagramBusinessId
    );
    if (!existingAccIds.has(acc.id) || (hasMetaConfig && !existingAccIds.has(acc.id))) {
      await pushAccountToCloud(uid, acc);
      uploadedAccounts++;
    }
  }

  // 2. Check existing cloud card overrides
  const cardsCol = collection(db, 'users', uid, 'cardStates');
  const existingCardIds = new Map<string, number>();
  try {
    const cardSnap = await getDocs(query(cardsCol, where('ownerId', '==', uid), limit(1500)));
    cardSnap.forEach((d) => {
      const data = d.data();
      const ts = Math.max(
        Number(data.publishedAt) || 0,
        Number(data.completedAt) || 0,
        Number(data.deletedAt) || 0,
        Number(data.vocalCopiedAt) || 0,
        Number(data.titleCopiedAt) || 0,
        Number(data.videoUploadedAt) || 0
      );
      existingCardIds.set(d.id, ts);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/cardStates`);
  }

  // Batch up to 400 docs at a time for speed
  let batch = writeBatch(db);
  let opsInBatch = 0;

  for (const [accountId, cardMap] of Object.entries(localOverrides)) {
    if (!isSafeId(accountId) || !cardMap) continue;
    for (const [cardId, patch] of Object.entries(cardMap)) {
      if (!isSafeId(cardId) || !patch || Object.keys(patch).length === 0) continue;

      const localTs = Math.max(
        Number(patch.publishedAt) || 0,
        Number(patch.completedAt) || 0,
        Number(patch.deletedAt) || 0,
        Number(patch.vocalCopiedAt) || 0,
        Number(patch.titleCopiedAt) || 0,
        Number(patch.videoUploadedAt) || 0
      );

      const existsInCloud = existingCardIds.has(cardId);
      const cloudTs = existingCardIds.get(cardId) || 0;

      // Upload if missing in cloud, OR if local has a strictly newer action timestamp
      if (!existsInCloud || localTs > cloudTs) {
        const ref = doc(db, 'users', uid, 'cardStates', cardId);
        const clean = sanitizeCardPatchForCloud(patch, existsInCloud);
        if (existsInCloud) {
          batch.update(ref, { ...clean, updatedAt: serverTimestamp() });
        } else {
          batch.set(ref, {
            ...clean,
            cardId,
            accountId,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        uploadedCards++;
        opsInBatch++;
        if (opsInBatch >= 400) {
          await batch.commit();
          batch = writeBatch(db);
          opsInBatch = 0;
        }
      }
    }
  }

  if (opsInBatch > 0) {
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/cardStates`);
    }
  }

  return { uploadedAccounts, uploadedCards };
}
