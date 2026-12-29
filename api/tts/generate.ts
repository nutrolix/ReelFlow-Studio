import { GoogleGenAI } from '@google/genai';
import type { IncomingMessage, ServerResponse } from 'http';

const TASKBILL_VO_ID_RE = /^taskbill-(20[1-9]|2[1-9]\d|[3-7]\d\d|800)$/;
const ARLO_VOICE_NAME = 'Arlo';
const DEFAULT_TTS_MODEL = process.env.TTS_MODEL || 'gemini-3.8-flash-lite-tts';
const ARLO_STYLE_PROMPT =
  'Viral Indian Instagram Reel creator voiceover. Confident and clear, deep pitch. Start with a punchy, scroll-stopping hook, then switch to an energetic, confident, natural conversational Hindi pace. Use realistic human pitch ups and downs, clear emphasis on key words, slight excitement on offers, and brief pauses before punchlines and the CTA. Sound authentic and engaging—never flat, robotic, or like a newsreader.';

interface ServerlessRequest extends IncomingMessage {
  body?: unknown;
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: ServerlessRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

// Reuse a single client across warm Vercel serverless invocations
let cachedAi: GoogleGenAI | null = null;
let cachedKey = '';

function getAudioClient(apiKey: string): GoogleGenAI {
  if (!cachedAi || cachedKey !== apiKey) {
    cachedAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKey = apiKey;
  }
  return cachedAi;
}

export default async function handler(req: ServerlessRequest, res: ServerResponse): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { success: false, error: 'Method not allowed. Use POST.' });
    return;
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    sendJson(res, 503, {
      success: false,
      error:
        'Server GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in Vercel Environment Variables and redeploy.',
    });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const cardId = typeof body.cardId === 'string' ? body.cardId.trim() : '';
    const vocalText = typeof body.text === 'string' ? body.text.trim() : '';

    if (!TASKBILL_VO_ID_RE.test(cardId)) {
      sendJson(res, 400, {
        success: false,
        error: 'Voiceover generation is enabled only for TaskBill cards #201–#800.',
      });
      return;
    }

    if (!vocalText || vocalText.length > 2500) {
      sendJson(res, 400, {
        success: false,
        error: 'Valid vocal script text (1–2500 chars) is required.',
      });
      return;
    }

    const audioAi = getAudioClient(apiKey);
    const interaction = await audioAi.interactions.create({
      model: DEFAULT_TTS_MODEL,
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

    const audioBase64 = interaction.output_audio?.data;
    if (!audioBase64) {
      sendJson(res, 502, {
        success: false,
        error: 'TTS model returned no audio data. Please try again.',
      });
      return;
    }

    const sizeBytes = Buffer.from(audioBase64, 'base64').length;
    sendJson(res, 200, {
      success: true,
      cardId,
      voice: ARLO_VOICE_NAME,
      model: DEFAULT_TTS_MODEL,
      format: 'wav',
      mimeType: 'audio/wav',
      fileName: `${cardId}-arlo-voiceover.wav`,
      sizeBytes,
      audioBase64,
    });
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    const status = e?.status === 429 ? 429 : e?.status === 403 || e?.status === 400 ? e.status : 502;
    sendJson(res, status, {
      success: false,
      error: e?.message || 'Voiceover generation failed.',
    });
  }
}
