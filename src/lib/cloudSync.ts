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

/**
 * Safely merges an incoming Firestore card snapshot with the local card override.
 * - While a local write is still in flight (`isPendingLocal`), keeps local fields so
 *   stale cloud snapshots NEVER undo copy/status/video actions.
 * - Once settled, accepts explicit cloud updates (including Undo/Restore from another device),
 *   while preserving local fields that are simply absent in the cloud doc.
 */
export function mergeCloudCardIntoLocal(
  localPatch: CardStatePatch | undefined,
  cloudPatch: CardStatePatch,
  isPendingLocal: boolean
): CardStatePatch {
  if (!localPatch) return cloudPatch;
  if (isPendingLocal) {
    // Keep local optimistic state intact, only fill in missing fields from cloud
    return { ...cloudPatch, ...localPatch };
  }

  const merged: CardStatePatch = { ...localPatch, ...cloudPatch };

  // Never silently wipe vocalCopied/titleCopied if cloud omitted the field
  if (cloudPatch.vocalCopied === undefined && localPatch.vocalCopied) {
    merged.vocalCopied = true;
    merged.vocalCopiedAt = localPatch.vocalCopiedAt;
  }
  if (cloudPatch.titleCopied === undefined && localPatch.titleCopied) {
    merged.titleCopied = true;
    merged.titleCopiedAt = localPatch.titleCopiedAt;
  }
  if (cloudPatch.vocalCopied === false) {
    merged.vocalCopiedAt = undefined;
  }
  if (cloudPatch.titleCopied === false) {
    merged.titleCopiedAt = undefined;
  }

  // When cloud explicitly resets status to 'active' (from Undo in Deleted tab), clear archived timestamps
  if (cloudPatch.status === 'active') {
    merged.completedAt = undefined;
    merged.deletedAt = undefined;
  }

  // If Cloudinary video was cleaned on another device, drop stale cloud URLs locally too
  if (
    cloudPatch.cloudinaryDeletedAt &&
    !cloudPatch.videoPublicUrl &&
    (!localPatch.videoUploadedAt || cloudPatch.cloudinaryDeletedAt >= localPatch.videoUploadedAt)
  ) {
    merged.videoPublicUrl = undefined;
    merged.cloudinaryPublicId = undefined;
    merged.cloudinaryCloudName = undefined;
  }

  return merged;
}

function hasAnyMetaField(ms: MetaSettings): boolean {
  return Boolean(
    ms.facebookPageId ||
      ms.instagramBusinessId ||
      ms.accessToken ||
      ms.cloudinaryCloudName ||
      ms.cloudinaryUploadPreset ||
      ms.cloudinaryApiKey ||
      ms.cloudinaryApiSecret
  );
}

function mergeMissingMetaFields(cloudMs: MetaSettings, localMs: MetaSettings): { merged: MetaSettings; changed: boolean } {
  let changed = false;
  const pick = (cloudVal: string, localVal: string) => {
    if (!cloudVal && localVal) {
      changed = true;
      return localVal;
    }
    return cloudVal || localVal || '';
  };

  const merged: MetaSettings = {
    ...cloudMs,
    facebookPageId: pick(cloudMs.facebookPageId, localMs.facebookPageId),
    instagramBusinessId: pick(cloudMs.instagramBusinessId, localMs.instagramBusinessId),
    accessToken: pick(cloudMs.accessToken, localMs.accessToken),
    publicVideoBaseUrl: pick(cloudMs.publicVideoBaseUrl, localMs.publicVideoBaseUrl),
    cloudinaryCloudName: pick(cloudMs.cloudinaryCloudName, localMs.cloudinaryCloudName),
    cloudinaryUploadPreset: pick(cloudMs.cloudinaryUploadPreset, localMs.cloudinaryUploadPreset),
    cloudinaryApiKey: pick(cloudMs.cloudinaryApiKey, localMs.cloudinaryApiKey),
    cloudinaryApiSecret: pick(cloudMs.cloudinaryApiSecret, localMs.cloudinaryApiSecret),
  };

  return { merged, changed };
}

export async function pushAccountToCloud(uid: string, account: BrandAccount): Promise<void> {
  if (!isSafeId(uid) || !isSafeId(account.id)) return;
  const path = `users/${uid}/accounts/${account.id}`;
  const ref = doc(db, 'users', uid, 'accounts', account.id);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const payload = buildAccountPayload(account, uid, false);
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
 * Smart non-destructive one-time merge on sign-in:
 * - Uploads missing brand accounts AND fills missing Meta/Cloudinary credentials up to Cloud.
 * - Uploads local card overrides missing in Cloud, or strictly merges copied/completed/video
 *   fields so signing in from a second device never accidentally undoes progress on either device.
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
  const existingCloudAccounts = new Map<string, BrandAccount>();
  try {
    const accSnap = await getDocs(query(accCol, where('ownerId', '==', uid), limit(50)));
    accSnap.forEach((d) => {
      const parsed = cloudDocToBrandAccount(d.data() as Record<string, unknown>);
      if (parsed.id) existingCloudAccounts.set(parsed.id, parsed);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/accounts`);
  }

  for (const acc of localAccounts) {
    if (!isSafeId(acc.id)) continue;
    const cloudAcc = existingCloudAccounts.get(acc.id);
    if (!cloudAcc) {
      await pushAccountToCloud(uid, acc);
      uploadedAccounts++;
    } else if (hasAnyMetaField(acc.metaSettings)) {
      const { merged, changed } = mergeMissingMetaFields(cloudAcc.metaSettings, acc.metaSettings);
      if (changed) {
        await pushAccountToCloud(uid, { ...cloudAcc, metaSettings: merged });
        uploadedAccounts++;
      }
    }
  }

  // 2. Check existing cloud card overrides
  const cardsCol = collection(db, 'users', uid, 'cardStates');
  const existingCloudCards = new Map<string, CardStatePatch>();
  try {
    const cardSnap = await getDocs(query(cardsCol, where('ownerId', '==', uid), limit(3000)));
    cardSnap.forEach((d) => {
      existingCloudCards.set(d.id, cloudDocToCardPatch(d.data() as Record<string, unknown>));
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/cardStates`);
  }

  let batch = writeBatch(db);
  let opsInBatch = 0;

  for (const [accountId, cardMap] of Object.entries(localOverrides)) {
    if (!isSafeId(accountId) || !cardMap) continue;
    for (const [cardId, localPatch] of Object.entries(cardMap)) {
      if (!isSafeId(cardId) || !localPatch || Object.keys(localPatch).length === 0) continue;

      const cloudPatch = existingCloudCards.get(cardId);
      const ref = doc(db, 'users', uid, 'cardStates', cardId);

      const localVocalDone = Boolean(localPatch.vocalCopied || localPatch.voiceDownloaded);
      const localVocalTs = localPatch.vocalCopiedAt || localPatch.voiceDownloadedAt;

      if (!cloudPatch) {
        const promoted: CardStatePatch = localVocalDone
          ? {
              ...localPatch,
              vocalCopied: true,
              ...(localVocalTs ? { vocalCopiedAt: localVocalTs } : {}),
            }
          : localPatch;
        const clean = sanitizeCardPatchForCloud(promoted, false);
        if (Object.keys(clean).length === 0) continue;
        batch.set(ref, {
          ...clean,
          cardId,
          accountId,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        uploadedCards++;
        opsInBatch++;
      } else {
        // Only push strictly additive / newer fields so we never undo cloud progress on sign-in
        const additive: CardStatePatch = {};
        const cloudExplicitlyResetVocal =
          cloudPatch.vocalCopied === false && cloudPatch.status === 'active';
        const cloudExplicitlyResetTitle =
          cloudPatch.titleCopied === false && cloudPatch.status === 'active';
        if (localVocalDone && !cloudPatch.vocalCopied && !cloudExplicitlyResetVocal) {
          additive.vocalCopied = true;
          if (localVocalTs) additive.vocalCopiedAt = localVocalTs;
        }
        if (localPatch.titleCopied && !cloudPatch.titleCopied && !cloudExplicitlyResetTitle) {
          additive.titleCopied = true;
          if (localPatch.titleCopiedAt) additive.titleCopiedAt = localPatch.titleCopiedAt;
        }
        if (
          (localPatch.status === 'completed' || localPatch.status === 'deleted') &&
          cloudPatch.status !== 'completed' &&
          cloudPatch.status !== 'deleted' &&
          (localPatch.completedAt || localPatch.deletedAt || 0) >
            Math.max(cloudPatch.vocalCopiedAt || 0, cloudPatch.titleCopiedAt || 0)
        ) {
          additive.status = localPatch.status;
          if (localPatch.completedAt) additive.completedAt = localPatch.completedAt;
          if (localPatch.deletedAt) additive.deletedAt = localPatch.deletedAt;
        }
        if (localPatch.videoPublicUrl && !cloudPatch.videoPublicUrl && !cloudPatch.cloudinaryDeletedAt) {
          additive.videoPublicUrl = localPatch.videoPublicUrl;
          additive.cloudinaryPublicId = localPatch.cloudinaryPublicId;
          additive.cloudinaryCloudName = localPatch.cloudinaryCloudName;
          additive.videoFileName = localPatch.videoFileName;
          additive.videoMimeType = localPatch.videoMimeType;
          additive.videoSizeBytes = localPatch.videoSizeBytes;
          additive.videoUploadedAt = localPatch.videoUploadedAt;
        }

        const clean = sanitizeCardPatchForCloud(additive, false);
        if (Object.keys(clean).length > 0) {
          batch.update(ref, { ...clean, updatedAt: serverTimestamp() });
          uploadedCards++;
          opsInBatch++;
        }
      }

      if (opsInBatch >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        opsInBatch = 0;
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
