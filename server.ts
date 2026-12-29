import 'dotenv/config';
import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import { promisify } from 'util';
import { GoogleGenAI } from '@google/genai';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Dedicated v1beta client for Gemini 3.8 TTS (module-scope singleton)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const VOICEOVER_ROOT_DIR = path.resolve(__dirname, 'public', 'voiceovers');
const VOICEOVER_DIR = path.join(VOICEOVER_ROOT_DIR, 'taskbill');
const VOICEOVER_GENERATED_DIR = path.join(VOICEOVER_ROOT_DIR, 'generated');
const CARD_ID_RE = /^[a-z0-9][a-z0-9_-]{1,80}$/i;
const ARLO_VOICE_NAME = 'Arlo';
const ARLO_TTS_MODEL = process.env.TTS_MODEL || 'gemini-3.8-flash-lite-tts';
const ARLO_STYLE_PROMPT =
  'Viral Indian Instagram Reel creator voiceover. Confident and clear, deep pitch. Start with a punchy, scroll-stopping hook, then switch to an energetic, confident, natural conversational Hindi pace. Use realistic human pitch ups and downs, clear emphasis on key words, slight excitement on offers, and brief pauses before punchlines and the CTA. Sound authentic and engaging—never flat, robotic, or like a newsreader.';

const inFlightVoiceovers = new Map<
  string,
  Promise<{ filePath: string; format: 'mp3' | 'wav'; sizeBytes: number; cached: boolean }>
>();

const PORT = Number(process.env.PORT) || 3000;
const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';
const NUMERIC_ID_RE = /^\d{5,30}$/;
const CLOUD_NAME_RE = /^[a-zA-Z0-9_-]{2,80}$/;

// Server-side multi-account auto-publish queue file (for local/Node hosting)
const DATA_DIR = path.resolve(__dirname, 'data');
const QUEUE_FILE = path.join(DATA_DIR, 'auto-publish-queue.json');

interface QueuedVideoItem {
  cardId: string;
  cardIndex: number;
  videoUrl: string;
  caption: string;
  cloudinaryPublicId?: string;
}

interface AccountQueueEntry {
  accountId: string;
  accountName: string;
  facebookPageId: string;
  instagramBusinessId: string;
  accessToken: string;
  platforms: 'both' | 'facebook' | 'instagram';
  dailyPostTimeIst: string;
  autoPublishEnabled: boolean;
  autoDeleteFromCloudinary: boolean;
  cloudinaryCloudName?: string;
  cloudinaryApiKey?: string;
  cloudinaryApiSecret?: string;
  items: QueuedVideoItem[];
  lastPublishedAt?: string;
  lastPublishedCardId?: string;
  updatedAt: string;
}

type QueueStore = Record<string, AccountQueueEntry>;

function readQueueStore(): QueueStore {
  try {
    if (process.env.AUTO_PUBLISH_QUEUE_JSON) {
      return JSON.parse(process.env.AUTO_PUBLISH_QUEUE_JSON) as QueueStore;
    }
    if (!fs.existsSync(QUEUE_FILE)) return {};
    const raw = fs.readFileSync(QUEUE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as QueueStore;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeQueueStore(store: QueueStore): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(QUEUE_FILE, JSON.stringify(store, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '[::1]' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function validatePublicVideoUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid video URL. Provide a full https:// public video URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Video URL must use http:// or https://.');
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error('Video URL must be publicly reachable on the internet for Meta Reels.');
  }
  return parsed;
}

async function destroyCloudinaryVideo(params: {
  cloudName?: string;
  apiKey?: string;
  apiSecret?: string;
  publicId: string;
}): Promise<{ success: boolean; result?: string; error?: string }> {
  const cloudName = (params.cloudName || process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = (params.apiKey || process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = (params.apiSecret || process.env.CLOUDINARY_API_SECRET || '').trim();
  const publicId = params.publicId.trim();

  if (!publicId || publicId.length > 240 || /[<>"'\s]/.test(publicId)) {
    return { success: false, error: 'Invalid Cloudinary public_id.' };
  }
  if (!cloudName || !CLOUD_NAME_RE.test(cloudName)) {
    return { success: false, error: 'Cloudinary Cloud Name is required to delete video.' };
  }
  if (!apiKey || !apiSecret) {
    return {
      success: false,
      error:
        'Cloudinary API Key and API Secret are required to auto-delete videos. Add them in Meta & Cloudinary settings.',
    };
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const toSign = `invalidate=true&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(toSign).digest('hex');

  const form = new URLSearchParams({
    public_id: publicId,
    invalidate: 'true',
    timestamp: String(timestamp),
    api_key: apiKey,
    signature,
    resource_type: 'video',
  });

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/video/destroy`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    }
  );
  const data = (await res.json()) as { result?: string; error?: { message?: string } };
  if (!res.ok || data.error?.message) {
    return {
      success: false,
      error: data.error?.message || 'Cloudinary destroy request failed.',
    };
  }

  return { success: true, result: data.result || 'ok' };
}

async function publishInstagramReel(params: {
  igBusinessId: string;
  accessToken: string;
  videoUrl: string;
  caption: string;
}): Promise<{ id: string; status: string }> {
  if (!NUMERIC_ID_RE.test(params.igBusinessId)) {
    throw new Error('Instagram Business Account ID must be a numeric ID.');
  }

  const createBody = new URLSearchParams({
    media_type: 'REELS',
    video_url: params.videoUrl,
    caption: params.caption,
    share_to_feed: 'true',
    access_token: params.accessToken,
  });

  const createRes = await fetch(`${GRAPH_API_BASE}/${params.igBusinessId}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: createBody.toString(),
  });
  const createData = (await createRes.json()) as { id?: string; error?: { message?: string } };
  if (!createRes.ok || !createData.id) {
    throw new Error(createData.error?.message || 'Instagram container creation failed.');
  }

  const containerId = createData.id;

  let statusCode = 'IN_PROGRESS';
  for (let attempt = 0; attempt < 10; attempt++) {
    await new Promise((r) => setTimeout(r, 2500));
    const statusUrl = new URL(`${GRAPH_API_BASE}/${containerId}`);
    statusUrl.searchParams.set('fields', 'status_code');
    statusUrl.searchParams.set('access_token', params.accessToken);
    const statusRes = await fetch(statusUrl.toString());
    const statusData = (await statusRes.json()) as {
      status_code?: string;
      error?: { message?: string };
    };
    if (statusData.error?.message) {
      throw new Error(statusData.error.message);
    }
    statusCode = statusData.status_code || 'IN_PROGRESS';
    if (statusCode === 'FINISHED') break;
    if (statusCode === 'ERROR' || statusCode === 'EXPIRED') {
      throw new Error(`Instagram video processing returned status: ${statusCode}`);
    }
  }

  if (statusCode !== 'FINISHED') {
    return { id: containerId, status: 'processing' };
  }

  const publishBody = new URLSearchParams({
    creation_id: containerId,
    access_token: params.accessToken,
  });
  const publishRes = await fetch(`${GRAPH_API_BASE}/${params.igBusinessId}/media_publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: publishBody.toString(),
  });
  const publishData = (await publishRes.json()) as { id?: string; error?: { message?: string } };
  if (!publishRes.ok || !publishData.id) {
    throw new Error(publishData.error?.message || 'Instagram Reels publish step failed.');
  }

  return { id: publishData.id, status: 'published' };
}

async function publishFacebookReel(params: {
  pageId: string;
  accessToken: string;
  videoUrl: string;
  caption: string;
}): Promise<{ id: string; status: string }> {
  if (!NUMERIC_ID_RE.test(params.pageId)) {
    throw new Error('Facebook Page ID must be a numeric ID.');
  }

  const startBody = new URLSearchParams({
    upload_phase: 'start',
    access_token: params.accessToken,
  });
  const startRes = await fetch(`${GRAPH_API_BASE}/${params.pageId}/video_reels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: startBody.toString(),
  });
  const startData = (await startRes.json()) as {
    video_id?: string;
    upload_url?: string;
    error?: { message?: string };
  };
  if (!startRes.ok || !startData.video_id || !startData.upload_url) {
    throw new Error(startData.error?.message || 'Facebook Reels start phase failed.');
  }

  const uploadUrl = new URL(startData.upload_url);
  if (!uploadUrl.hostname.endsWith('facebook.com')) {
    throw new Error('Unexpected upload host returned by Meta Graph API.');
  }
  const uploadRes = await fetch(uploadUrl.toString(), {
    method: 'POST',
    headers: {
      Authorization: `OAuth ${params.accessToken}`,
      file_url: params.videoUrl,
    },
  });
  const uploadData = (await uploadRes.json()) as {
    success?: boolean;
    error?: { message?: string };
  };
  if (!uploadRes.ok || uploadData.error) {
    throw new Error(uploadData.error?.message || 'Facebook Reels video URL transfer failed.');
  }

  const finishBody = new URLSearchParams({
    upload_phase: 'finish',
    video_id: startData.video_id,
    video_state: 'PUBLISHED',
    description: params.caption,
    access_token: params.accessToken,
  });
  const finishRes = await fetch(`${GRAPH_API_BASE}/${params.pageId}/video_reels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: finishBody.toString(),
  });
  const finishData = (await finishRes.json()) as {
    success?: boolean;
    post_id?: string;
    error?: { message?: string };
  };
  if (!finishRes.ok || finishData.error) {
    throw new Error(finishData.error?.message || 'Facebook Reels finish phase failed.');
  }

  return { id: finishData.post_id || startData.video_id, status: 'published' };
}

async function handleCloudinaryDelete(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body as {
      cloudName?: string;
      apiKey?: string;
      apiSecret?: string;
      publicId?: string;
    };

    const result = await destroyCloudinaryVideo({
      cloudName: typeof body.cloudName === 'string' ? body.cloudName : undefined,
      apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
      apiSecret: typeof body.apiSecret === 'string' ? body.apiSecret : undefined,
      publicId: typeof body.publicId === 'string' ? body.publicId : '',
    });

    if (!result.success) {
      res.status(400).json(result);
      return;
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Cloudinary deletion failed.',
    });
  }
}

async function handleMetaPublish(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body as {
      facebookPageId?: string;
      instagramBusinessId?: string;
      accessToken?: string;
      videoUrl?: string;
      caption?: string;
      platforms?: 'both' | 'facebook' | 'instagram';
      cloudinaryDelete?: {
        enabled?: boolean;
        cloudName?: string;
        apiKey?: string;
        apiSecret?: string;
        publicId?: string;
      };
    };

    const accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';
    const videoUrlRaw = typeof body.videoUrl === 'string' ? body.videoUrl.trim() : '';
    const caption = typeof body.caption === 'string' ? body.caption.trim().slice(0, 2200) : '';
    const platforms =
      body.platforms === 'facebook' || body.platforms === 'instagram' ? body.platforms : 'both';
    const facebookPageId =
      typeof body.facebookPageId === 'string' ? body.facebookPageId.trim() : '';
    const instagramBusinessId =
      typeof body.instagramBusinessId === 'string' ? body.instagramBusinessId.trim() : '';

    if (!accessToken) {
      res.status(400).json({ success: false, error: 'Meta Long-Lived Access Token is required.' });
      return;
    }

    if (!videoUrlRaw) {
      res.status(400).json({
        success: false,
        error:
          'A publicly accessible https:// video URL is required by Meta Graph API v21.0. Upload via Cloudinary or paste a public URL.',
      });
      return;
    }

    let validatedUrl: URL;
    try {
      validatedUrl = validatePublicVideoUrl(videoUrlRaw);
    } catch (urlErr) {
      res.status(400).json({
        success: false,
        error: urlErr instanceof Error ? urlErr.message : 'Invalid video URL.',
      });
      return;
    }

    const wantFb = platforms === 'both' || platforms === 'facebook';
    const wantIg = platforms === 'both' || platforms === 'instagram';

    if (wantFb && !facebookPageId && wantIg && !instagramBusinessId) {
      res.status(400).json({
        success: false,
        error: 'Provide at least a Facebook Page ID or an Instagram Business Account ID.',
      });
      return;
    }

    const results: {
      facebook?: { id: string; status: string };
      instagram?: { id: string; status: string };
    } = {};
    const errors: string[] = [];

    if (wantFb && facebookPageId) {
      try {
        results.facebook = await publishFacebookReel({
          pageId: facebookPageId,
          accessToken,
          videoUrl: validatedUrl.toString(),
          caption,
        });
      } catch (err) {
        errors.push(`Facebook: ${err instanceof Error ? err.message : 'Publish failed'}`);
      }
    }

    if (wantIg && instagramBusinessId) {
      try {
        results.instagram = await publishInstagramReel({
          igBusinessId: instagramBusinessId,
          accessToken,
          videoUrl: validatedUrl.toString(),
          caption,
        });
      } catch (err) {
        errors.push(`Instagram: ${err instanceof Error ? err.message : 'Publish failed'}`);
      }
    }

    const anyPublished = Boolean(results.facebook || results.instagram);
    if (!anyPublished) {
      res.status(502).json({
        success: false,
        error: errors.join(' | ') || 'Could not publish to any configured Meta platform.',
        errors,
      });
      return;
    }

    // Automatically delete video from Cloudinary once all requested platforms finish publishing
    let cloudinaryDeleted = false;
    let cloudinaryDeleteError: string | undefined;
    const stillProcessing = results.instagram?.status === 'processing';
    if (body.cloudinaryDelete?.enabled && body.cloudinaryDelete.publicId && !stillProcessing) {
      const del = await destroyCloudinaryVideo({
        cloudName: body.cloudinaryDelete.cloudName,
        apiKey: body.cloudinaryDelete.apiKey,
        apiSecret: body.cloudinaryDelete.apiSecret,
        publicId: body.cloudinaryDelete.publicId,
      });
      cloudinaryDeleted = del.success;
      if (!del.success) {
        cloudinaryDeleteError = del.error;
      }
    }

    res.json({
      success: true,
      results,
      cloudinaryDeleted,
      cloudinaryDeleteError,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Unexpected server error while publishing.',
    });
  }
}

async function handleInstagramFinish(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body as {
      instagramBusinessId?: string;
      accessToken?: string;
      containerId?: string;
      cloudinaryDelete?: {
        enabled?: boolean;
        cloudName?: string;
        apiKey?: string;
        apiSecret?: string;
        publicId?: string;
      };
    };

    const igBusinessId =
      typeof body.instagramBusinessId === 'string' ? body.instagramBusinessId.trim() : '';
    const accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';
    const containerId = typeof body.containerId === 'string' ? body.containerId.trim() : '';

    if (!NUMERIC_ID_RE.test(igBusinessId) || !NUMERIC_ID_RE.test(containerId) || !accessToken) {
      res.status(400).json({
        success: false,
        error: 'Valid Instagram Business ID, container ID, and access token are required.',
      });
      return;
    }

    const statusUrl = new URL(`${GRAPH_API_BASE}/${containerId}`);
    statusUrl.searchParams.set('fields', 'status_code');
    statusUrl.searchParams.set('access_token', accessToken);
    const statusRes = await fetch(statusUrl.toString());
    const statusData = (await statusRes.json()) as {
      status_code?: string;
      error?: { message?: string };
    };
    if (statusData.error?.message) {
      res.status(502).json({ success: false, error: statusData.error.message });
      return;
    }

    const statusCode = statusData.status_code || 'IN_PROGRESS';
    if (statusCode === 'ERROR' || statusCode === 'EXPIRED') {
      res.status(502).json({
        success: false,
        error: `Instagram video processing returned status: ${statusCode}`,
      });
      return;
    }
    if (statusCode !== 'FINISHED') {
      res.json({ success: true, status: 'processing', containerId });
      return;
    }

    const publishBody = new URLSearchParams({
      creation_id: containerId,
      access_token: accessToken,
    });
    const publishRes = await fetch(`${GRAPH_API_BASE}/${igBusinessId}/media_publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: publishBody.toString(),
    });
    const publishData = (await publishRes.json()) as { id?: string; error?: { message?: string } };
    if (!publishRes.ok || !publishData.id) {
      res.status(502).json({
        success: false,
        error: publishData.error?.message || 'Instagram Reels publish step failed.',
      });
      return;
    }

    let cloudinaryDeleted = false;
    let cloudinaryDeleteError: string | undefined;
    if (body.cloudinaryDelete?.enabled && body.cloudinaryDelete.publicId) {
      const del = await destroyCloudinaryVideo({
        cloudName: body.cloudinaryDelete.cloudName,
        apiKey: body.cloudinaryDelete.apiKey,
        apiSecret: body.cloudinaryDelete.apiSecret,
        publicId: body.cloudinaryDelete.publicId,
      });
      cloudinaryDeleted = del.success;
      if (!del.success) {
        cloudinaryDeleteError = del.error;
      }
    }

    res.json({
      success: true,
      status: 'published',
      id: publishData.id,
      cloudinaryDeleted,
      cloudinaryDeleteError,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Failed to finish Instagram publish.',
    });
  }
}

function handleQueueSync(req: Request, res: Response): void {
  try {
    const body = req.body as Partial<AccountQueueEntry>;
    const accountId = typeof body.accountId === 'string' ? body.accountId.trim().slice(0, 80) : '';
    if (!accountId) {
      res.status(400).json({ success: false, error: 'accountId is required.' });
      return;
    }

    const items = Array.isArray(body.items)
      ? body.items
          .filter(
            (item) =>
              item &&
              typeof item.cardId === 'string' &&
              typeof item.videoUrl === 'string' &&
              item.videoUrl.trim().startsWith('http')
          )
          .slice(0, 500)
          .map((item) => ({
            cardId: item.cardId.trim(),
            cardIndex: Number(item.cardIndex) || 0,
            videoUrl: item.videoUrl.trim(),
            caption: typeof item.caption === 'string' ? item.caption.trim().slice(0, 2200) : '',
            cloudinaryPublicId:
              typeof item.cloudinaryPublicId === 'string'
                ? item.cloudinaryPublicId.trim()
                : undefined,
          }))
      : [];

    const store = readQueueStore();
    const prev = store[accountId];
    store[accountId] = {
      accountId,
      accountName: typeof body.accountName === 'string' ? body.accountName.trim() : accountId,
      facebookPageId: typeof body.facebookPageId === 'string' ? body.facebookPageId.trim() : '',
      instagramBusinessId:
        typeof body.instagramBusinessId === 'string' ? body.instagramBusinessId.trim() : '',
      accessToken: typeof body.accessToken === 'string' ? body.accessToken.trim() : '',
      platforms:
        body.platforms === 'facebook' || body.platforms === 'instagram' ? body.platforms : 'both',
      dailyPostTimeIst:
        typeof body.dailyPostTimeIst === 'string' ? body.dailyPostTimeIst.trim() : '10:00',
      autoPublishEnabled: Boolean(body.autoPublishEnabled),
      autoDeleteFromCloudinary: body.autoDeleteFromCloudinary !== false,
      cloudinaryCloudName:
        typeof body.cloudinaryCloudName === 'string' ? body.cloudinaryCloudName.trim() : '',
      cloudinaryApiKey:
        typeof body.cloudinaryApiKey === 'string' ? body.cloudinaryApiKey.trim() : '',
      cloudinaryApiSecret:
        typeof body.cloudinaryApiSecret === 'string' ? body.cloudinaryApiSecret.trim() : '',
      items,
      lastPublishedAt: prev?.lastPublishedAt,
      lastPublishedCardId: prev?.lastPublishedCardId,
      updatedAt: new Date().toISOString(),
    };

    const saved = writeQueueStore(store);
    res.json({
      success: true,
      savedToDisk: saved,
      accountId,
      queuedCount: items.length,
      autoPublishEnabled: store[accountId].autoPublishEnabled,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Failed to sync account auto-publish queue.',
    });
  }
}

function handleQueueStatus(_req: Request, res: Response): void {
  const store = readQueueStore();
  // Never return secrets/tokens in status response
  const summary = Object.values(store).map((entry) => ({
    accountId: entry.accountId,
    accountName: entry.accountName,
    queuedCount: entry.items.length,
    autoPublishEnabled: entry.autoPublishEnabled,
    dailyPostTimeIst: entry.dailyPostTimeIst,
    platforms: entry.platforms,
    hasMetaToken: Boolean(entry.accessToken),
    hasPageId: Boolean(entry.facebookPageId),
    hasIgId: Boolean(entry.instagramBusinessId),
    lastPublishedAt: entry.lastPublishedAt,
    lastPublishedCardId: entry.lastPublishedCardId,
    updatedAt: entry.updatedAt,
  }));
  res.json({ ok: true, accounts: summary });
}

async function handleCronDailyPublish(req: Request, res: Response): Promise<void> {
  const expectedSecret = process.env.CRON_SECRET?.trim();
  if (expectedSecret) {
    const authHeader = req.headers.authorization || '';
    if (authHeader !== `Bearer ${expectedSecret}`) {
      res.status(401).json({ success: false, error: 'Unauthorized cron request.' });
      return;
    }
  }

  const store = readQueueStore();
  const entries = Object.values(store).filter(
    (e) =>
      e.autoPublishEnabled &&
      e.accessToken &&
      (e.facebookPageId || e.instagramBusinessId) &&
      e.items.length > 0
  );

  // Path 1: Multi-account queue (separate Meta & Cloudinary per brand!)
  if (entries.length > 0) {
    const report: Array<{
      accountId: string;
      accountName: string;
      cardId?: string;
      success: boolean;
      results?: { facebook?: { id: string; status: string }; instagram?: { id: string; status: string } };
      cloudinaryDeleted?: boolean;
      errors?: string[];
    }> = [];

    for (const entry of entries) {
      const nextItem = entry.items[0];
      if (!nextItem) continue;

      const wantFb = entry.platforms === 'both' || entry.platforms === 'facebook';
      const wantIg = entry.platforms === 'both' || entry.platforms === 'instagram';
      const results: {
        facebook?: { id: string; status: string };
        instagram?: { id: string; status: string };
      } = {};
      const errors: string[] = [];

      try {
        const validatedUrl = validatePublicVideoUrl(nextItem.videoUrl);

        if (wantFb && entry.facebookPageId) {
          try {
            results.facebook = await publishFacebookReel({
              pageId: entry.facebookPageId,
              accessToken: entry.accessToken,
              videoUrl: validatedUrl.toString(),
              caption: nextItem.caption,
            });
          } catch (err) {
            errors.push(`Facebook: ${err instanceof Error ? err.message : 'Failed'}`);
          }
        }

        if (wantIg && entry.instagramBusinessId) {
          try {
            results.instagram = await publishInstagramReel({
              igBusinessId: entry.instagramBusinessId,
              accessToken: entry.accessToken,
              videoUrl: validatedUrl.toString(),
              caption: nextItem.caption,
            });
          } catch (err) {
            errors.push(`Instagram: ${err instanceof Error ? err.message : 'Failed'}`);
          }
        }

        const anyOk = Boolean(results.facebook || results.instagram);
        let cloudinaryDeleted = false;

        if (anyOk) {
          // Shift published card out of queue
          entry.items.shift();
          entry.lastPublishedAt = new Date().toISOString();
          entry.lastPublishedCardId = nextItem.cardId;
          entry.updatedAt = new Date().toISOString();

          // Auto-delete from Cloudinary immediately after publish finishes
          const stillProcessing = results.instagram?.status === 'processing';
          if (entry.autoDeleteFromCloudinary && nextItem.cloudinaryPublicId && !stillProcessing) {
            const del = await destroyCloudinaryVideo({
              cloudName: entry.cloudinaryCloudName,
              apiKey: entry.cloudinaryApiKey,
              apiSecret: entry.cloudinaryApiSecret,
              publicId: nextItem.cloudinaryPublicId,
            });
            cloudinaryDeleted = del.success;
            if (!del.success && del.error) {
              errors.push(`Cloudinary cleanup: ${del.error}`);
            }
          }
        }

        report.push({
          accountId: entry.accountId,
          accountName: entry.accountName,
          cardId: nextItem.cardId,
          success: anyOk,
          results,
          cloudinaryDeleted,
          errors: errors.length > 0 ? errors : undefined,
        });
      } catch (err) {
        report.push({
          accountId: entry.accountId,
          accountName: entry.accountName,
          cardId: nextItem.cardId,
          success: false,
          errors: [err instanceof Error ? err.message : 'Failed'],
        });
      }
    }

    writeQueueStore(store);
    res.json({
      success: report.some((r) => r.success),
      mode: 'multi-account-queue',
      processedAccounts: report.length,
      report,
      executedAt: new Date().toISOString(),
    });
    return;
  }

  // Path 2: Single-account env-var fallback
  const accessToken = process.env.META_ACCESS_TOKEN?.trim() || '';
  const facebookPageId = process.env.META_PAGE_ID?.trim() || '';
  const instagramBusinessId = process.env.META_IG_BUSINESS_ID?.trim() || '';
  const videoUrl = process.env.META_DEFAULT_VIDEO_URL?.trim() || '';
  const caption = process.env.META_DEFAULT_CAPTION?.trim() || '';

  if (!accessToken || !videoUrl || (!facebookPageId && !instagramBusinessId)) {
    res.status(200).json({
      success: false,
      skipped: true,
      message:
        'No queued auto-publish accounts ready yet. Open Meta & Cloudinary settings on each brand tab, enable Daily Auto-Publish, upload videos (saved to Cloudinary), and click Sync Auto-Publish Queue.',
    });
    return;
  }

  try {
    const validatedUrl = validatePublicVideoUrl(videoUrl);
    const results: {
      facebook?: { id: string; status: string };
      instagram?: { id: string; status: string };
    } = {};
    const errors: string[] = [];

    if (facebookPageId) {
      try {
        results.facebook = await publishFacebookReel({
          pageId: facebookPageId,
          accessToken,
          videoUrl: validatedUrl.toString(),
          caption,
        });
      } catch (err) {
        errors.push(`Facebook: ${err instanceof Error ? err.message : 'Failed'}`);
      }
    }

    if (instagramBusinessId) {
      try {
        results.instagram = await publishInstagramReel({
          igBusinessId: instagramBusinessId,
          accessToken,
          videoUrl: validatedUrl.toString(),
          caption,
        });
      } catch (err) {
        errors.push(`Instagram: ${err instanceof Error ? err.message : 'Failed'}`);
      }
    }

    res.json({
      success: Boolean(results.facebook || results.instagram),
      mode: 'env-fallback',
      results,
      errors: errors.length > 0 ? errors : undefined,
      executedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Cron publish failed.',
    });
  }
}

function findCachedVoiceover(cardId: string): { filePath: string; format: 'mp3' | 'wav'; sizeBytes: number } | null {
  if (!CARD_ID_RE.test(cardId)) return null;
  const targetDir = cardId.startsWith('taskbill-') ? VOICEOVER_DIR : VOICEOVER_GENERATED_DIR;
  const mp3Path = path.join(targetDir, `${cardId}.mp3`);
  if (fs.existsSync(mp3Path)) {
    const stat = fs.statSync(mp3Path);
    if (stat.size > 1000) return { filePath: mp3Path, format: 'mp3', sizeBytes: stat.size };
  }
  const wavPath = path.join(targetDir, `${cardId}.wav`);
  if (fs.existsSync(wavPath)) {
    const stat = fs.statSync(wavPath);
    if (stat.size > 1000) return { filePath: wavPath, format: 'wav', sizeBytes: stat.size };
  }
  return null;
}

async function generateArloVoiceoverFile(
  cardId: string,
  vocalText: string,
  forceRegenerate: boolean
): Promise<{ filePath: string; format: 'mp3' | 'wav'; sizeBytes: number; cached: boolean }> {
  if (!forceRegenerate) {
    const existing = findCachedVoiceover(cardId);
    if (existing) return { ...existing, cached: true };
  }

  const existingPromise = inFlightVoiceovers.get(cardId);
  if (existingPromise && !forceRegenerate) {
    return existingPromise;
  }

  const task = (async () => {
    if (!process.env.GEMINI_API_KEY) {
      throw Object.assign(new Error('Gemini API key is not configured on the server.'), { status: 500 });
    }

    const targetDir = cardId.startsWith('taskbill-') ? VOICEOVER_DIR : VOICEOVER_GENERATED_DIR;
    fs.mkdirSync(targetDir, { recursive: true });

    const interaction = await audioAi.interactions.create({
      model: ARLO_TTS_MODEL,
      input: [
        {
          type: 'text',
          text: vocalText,
          annotations: [
            {
              type: 'speech_metadata',
              style: ARLO_STYLE_PROMPT,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'hi-IN',
            voice: ARLO_VOICE_NAME,
          },
        ],
      },
      store: false,
    });

    const base64Audio = interaction.output_audio?.data;
    if (!base64Audio) {
      throw new Error('TTS model returned no audio data.');
    }

    const wavBuffer = Buffer.from(base64Audio, 'base64');
    const tmpWav = path.join(targetDir, `${cardId}.tmp.${Date.now()}.wav`);
    const finalMp3 = path.join(targetDir, `${cardId}.mp3`);
    const tmpMp3 = path.join(targetDir, `${cardId}.tmp.${Date.now()}.mp3`);
    const finalWav = path.join(targetDir, `${cardId}.wav`);

    fs.writeFileSync(tmpWav, wavBuffer);

    try {
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        tmpWav,
        '-codec:a',
        'libmp3lame',
        '-b:a',
        '32k',
        '-ac',
        '1',
        '-ar',
        '24000',
        tmpMp3,
      ]);
      fs.renameSync(tmpMp3, finalMp3);
      if (fs.existsSync(tmpWav)) fs.unlinkSync(tmpWav);
      if (fs.existsSync(finalWav)) fs.unlinkSync(finalWav);
      const sizeBytes = fs.statSync(finalMp3).size;
      return { filePath: finalMp3, format: 'mp3' as const, sizeBytes, cached: false };
    } catch {
      // Fallback to raw WAV cleanly if ffmpeg is unavailable
      if (fs.existsSync(tmpMp3)) fs.unlinkSync(tmpMp3);
      fs.renameSync(tmpWav, finalWav);
      const sizeBytes = fs.statSync(finalWav).size;
      return { filePath: finalWav, format: 'wav' as const, sizeBytes, cached: false };
    }
  })();

  inFlightVoiceovers.set(cardId, task);
  try {
    return await task;
  } finally {
    inFlightVoiceovers.delete(cardId);
  }
}

function handleTtsStatus(_req: Request, res: Response): void {
  try {
    const items: Record<string, { format: 'mp3' | 'wav'; sizeBytes: number; url: string; downloadUrl: string }> = {};
    if (fs.existsSync(VOICEOVER_DIR)) {
      const files = fs.readdirSync(VOICEOVER_DIR);
      for (const file of files) {
        if (file.includes('.tmp.')) continue;
        const m = file.match(/^(taskbill-(?:20[1-9]|2[1-9]\d|[3-7]\d\d|800))\.(mp3|wav)$/);
        if (!m) continue;
        const cardId = m[1];
        const format = m[2] as 'mp3' | 'wav';
        const full = path.join(VOICEOVER_DIR, file);
        const stat = fs.statSync(full);
        if (stat.size <= 1000) continue;
        // Prefer mp3 if both ever existed
        if (items[cardId] && items[cardId].format === 'mp3' && format === 'wav') continue;
        items[cardId] = {
          format,
          sizeBytes: stat.size,
          url: `/api/tts/audio/${cardId}`,
          downloadUrl: `/api/tts/download/${cardId}`,
        };
      }
    }
    res.json({
      ok: true,
      voice: ARLO_VOICE_NAME,
      model: ARLO_TTS_MODEL,
      totalTarget: 600,
      readyCount: Object.keys(items).length,
      items,
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to read voiceover cache status.',
    });
  }
}

async function handleTtsGenerate(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body as {
      cardId?: string;
      text?: string;
      force?: boolean;
      returnAudio?: boolean;
    };
    const cardId = typeof body.cardId === 'string' ? body.cardId.trim() : '';
    const vocalText = typeof body.text === 'string' ? body.text.trim() : '';
    const force = Boolean(body.force);
    const returnAudio = Boolean(body.returnAudio);

    if (!CARD_ID_RE.test(cardId)) {
      res.status(400).json({
        success: false,
        error: 'Valid cardId is required.',
      });
      return;
    }

    if (!vocalText || vocalText.length > 2500) {
      res.status(400).json({
        success: false,
        error: 'Valid vocal script text (1–2500 chars) is required.',
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        success: false,
        error: 'Server GEMINI_API_KEY is not configured. Add it in Environment Variables / Secrets.',
      });
      return;
    }

    const result = await generateArloVoiceoverFile(cardId, vocalText, force);
    const mimeType = result.format === 'mp3' ? 'audio/mpeg' : 'audio/wav';
    const fileName = `${cardId}-arlo-voiceover.${result.format}`;
    const audioBase64 = returnAudio ? fs.readFileSync(result.filePath).toString('base64') : undefined;

    res.json({
      success: true,
      cardId,
      voice: ARLO_VOICE_NAME,
      model: ARLO_TTS_MODEL,
      format: result.format,
      mimeType,
      fileName,
      sizeBytes: result.sizeBytes,
      cached: result.cached,
      url: `/api/tts/audio/${cardId}`,
      downloadUrl: `/api/tts/download/${cardId}`,
      ...(audioBase64 ? { audioBase64 } : {}),
    });
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    const status = e?.status === 429 ? 429 : e?.status === 403 || e?.status === 400 ? e.status : 502;
    res.status(status).json({
      success: false,
      error: e?.message || 'Voiceover generation failed.',
    });
  }
}

function handleTtsServe(req: Request, res: Response, asDownload: boolean): void {
  const cardId = typeof req.params.cardId === 'string' ? req.params.cardId.trim() : '';
  if (!CARD_ID_RE.test(cardId)) {
    res.status(400).json({ error: 'Invalid card ID.' });
    return;
  }

  const cached = findCachedVoiceover(cardId);
  if (!cached) {
    res.status(404).json({ error: 'Voiceover not generated yet for this card.' });
    return;
  }

  const mime = cached.format === 'mp3' ? 'audio/mpeg' : 'audio/wav';
  const fileName = `${cardId}-arlo-voiceover.${cached.format}`;
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  if (asDownload) {
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  }
  res.sendFile(cached.filePath);
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/tts/status', (req, res) => {
    handleTtsStatus(req, res);
  });

  app.post('/api/tts/generate', (req, res) => {
    void handleTtsGenerate(req, res);
  });

  app.get('/api/tts/audio/:cardId', (req, res) => {
    handleTtsServe(req, res, false);
  });

  app.get('/api/tts/download/:cardId', (req, res) => {
    handleTtsServe(req, res, true);
  });

  app.post('/api/cloudinary/delete', (req, res) => {
    void handleCloudinaryDelete(req, res);
  });

  app.post('/api/meta/publish', (req, res) => {
    void handleMetaPublish(req, res);
  });

  app.post('/api/meta/instagram-finish', (req, res) => {
    void handleInstagramFinish(req, res);
  });

  app.post('/api/queue/sync', (req, res) => {
    handleQueueSync(req, res);
  });

  app.get('/api/queue/status', (req, res) => {
    handleQueueStatus(req, res);
  });

  app.all('/api/cron/daily-publish', (req, res) => {
    void handleCronDailyPublish(req, res);
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ReelFlow Studio listening on http://localhost:${PORT}`);
  });
}

void startServer();
