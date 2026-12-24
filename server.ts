import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';
const NUMERIC_ID_RE = /^\d{5,30}$/;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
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

function sanitizeVocalOutput(text: string): string {
  return text
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\([^)]*(?:visual|scene|camera|cut|zoom|music|b-roll)[^)]*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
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

  // Step 1: Create Reels media container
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

  // Step 2: Poll container status until FINISHED (up to 6 checks, brief backoff)
  let statusCode = 'IN_PROGRESS';
  for (let attempt = 0; attempt < 6; attempt++) {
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

  // Step 3: Publish the finished Reels container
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

  // Step 1: Initialize upload session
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

  // Step 2: Provide hosted video URL to Meta's upload endpoint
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

  // Step 3: Finish & publish Reel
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

async function handleMetaPublish(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body as {
      facebookPageId?: string;
      instagramBusinessId?: string;
      accessToken?: string;
      videoUrl?: string;
      caption?: string;
      platforms?: 'both' | 'facebook' | 'instagram';
    };

    const accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';
    const videoUrlRaw = typeof body.videoUrl === 'string' ? body.videoUrl.trim() : '';
    const caption = typeof body.caption === 'string' ? body.caption.trim().slice(0, 2200) : '';
    const platforms = body.platforms === 'facebook' || body.platforms === 'instagram' ? body.platforms : 'both';
    const facebookPageId = typeof body.facebookPageId === 'string' ? body.facebookPageId.trim() : '';
    const instagramBusinessId = typeof body.instagramBusinessId === 'string' ? body.instagramBusinessId.trim() : '';

    if (!accessToken) {
      res.status(400).json({ success: false, error: 'Meta Long-Lived Access Token is required.' });
      return;
    }

    if (!videoUrlRaw) {
      res.status(400).json({
        success: false,
        error:
          'A publicly accessible https:// video URL is required by Meta Graph API v21.0. Configure a Public Video URL or Cloudinary upload preset in Meta Settings.',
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

    res.json({
      success: true,
      results,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Unexpected server error while publishing.',
    });
  }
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
        'Cron endpoint is active. Configure META_ACCESS_TOKEN, META_DEFAULT_VIDEO_URL, and META_PAGE_ID or META_IG_BUSINESS_ID in server environment variables to run unattended daily publishes.',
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

async function handleGenerateVariation(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body as {
      brandName?: string;
      website?: string;
      description?: string;
      targetAudience?: string;
      currentAngle?: string;
      currentTopic?: string;
    };

    const brandName = typeof body.brandName === 'string' ? body.brandName.trim().slice(0, 80) : '';
    const website = typeof body.website === 'string' ? body.website.trim().slice(0, 120) : '';
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 1000) : '';
    const targetAudience = typeof body.targetAudience === 'string' ? body.targetAudience.trim().slice(0, 300) : '';
    const angle = typeof body.currentAngle === 'string' ? body.currentAngle.trim().slice(0, 100) : 'Viral Hook';
    const topic = typeof body.currentTopic === 'string' ? body.currentTopic.trim().slice(0, 120) : '';

    if (!brandName) {
      res.status(400).json({ error: 'brandName is required.' });
      return;
    }

    const ai = getGeminiClient();

    const prompt = [
      `Write ONE fresh, high-retention 30-second vertical Reel voice-over script in natural spoken conversational DEVANAGARI HINDI (देवनागरी हिंदी लिपि ONLY, NOT Roman Hinglish) for the brand below.`,
      `Brand: ${brandName}`,
      website ? `Website: ${website}` : '',
      description ? `Details: ${description}` : '',
      targetAudience ? `Audience: ${targetAudience}` : '',
      `Content Angle: ${angle}`,
      topic ? `Topic Focus: ${topic}` : '',
      '',
      'Strict rules:',
      '1. vocalScript: 65 to 80 words ONLY in pure DEVANAGARI HINDI (देवनागरी हिंदी). Keep only the brand name and website URL in English letters so it reads clearly. Direct final voice-over ready to speak. STRICTLY NO [Visual], [Scene], [Camera], [दृश्य], parentheses directions, bullet points, or emojis. Start with a sharp viral hook and end with a clear CTA mentioning the brand name and website.',
      '2. title: English-Hinglish mix SEO title with high-ranking keywords and the exact Brand Name. No hashtags inside title.',
      '3. hashtags: Array of EXACTLY 2 trending relevant hashtags starting with #.',
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are a top Indian short-form video scriptwriter specializing in viral 30-second Devanagari Hindi (देवनागरी हिंदी) voice-over reels that sound natural, emotional, and high-converting.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            vocalScript: { type: 'string' },
            title: { type: 'string' },
            hashtags: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['vocalScript', 'title', 'hashtags'],
        },
      },
    });

    const rawJson = interaction.output_text?.trim();
    if (!rawJson) {
      res.status(502).json({ error: 'Model returned an empty response.' });
      return;
    }

    const parsed = JSON.parse(rawJson) as {
      vocalScript?: string;
      title?: string;
      hashtags?: string[];
    };

    const vocalScript = sanitizeVocalOutput(parsed.vocalScript || '');
    const title = (parsed.title || '').replace(/#[\w-]+/g, '').trim();
    const tags = Array.isArray(parsed.hashtags)
      ? parsed.hashtags
          .map((t) => (t.startsWith('#') ? t.trim() : `#${t.trim()}`))
          .filter((t) => t.length > 1)
          .slice(0, 2)
      : [];

    while (tags.length < 2) {
      tags.push(tags.length === 0 ? `#${brandName.replace(/[^a-zA-Z0-9]/g, '') || 'Brand'}` : '#ReelsIndia');
    }

    if (!vocalScript || !title) {
      res.status(502).json({ error: 'Generated variation was incomplete. Please try again.' });
      return;
    }

    res.json({
      vocalScript,
      title,
      hashtags: [tags[0], tags[1]],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate script variation.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(status).json({ error: message });
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/meta/publish', (req, res) => {
    void handleMetaPublish(req, res);
  });

  app.all('/api/cron/daily-publish', (req, res) => {
    void handleCronDailyPublish(req, res);
  });

  app.post('/api/generate-variation', (req, res) => {
    void handleGenerateVariation(req, res);
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ReelFlow Studio listening on http://localhost:${PORT}`);
  });
}

void startServer();
