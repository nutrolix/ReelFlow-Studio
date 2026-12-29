import 'dotenv/config';
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { GoogleGenAI } from '@google/genai';
import { DEFAULT_BRAND_ACCOUNTS } from '../src/lib/brands';
import { getBaseCardsForAccount } from '../src/lib/scriptGenerator';

const execFileAsync = promisify(execFile);

const VOICEOVER_DIR = path.resolve('public', 'voiceovers', 'taskbill');
const MANIFEST_FILE = path.resolve('src', 'lib', 'voiceoverApi.ts');
const MODEL = process.env.TTS_MODEL || 'gemini-3.8-flash-lite-tts';
const VOICE = 'Arlo';
const STYLE =
  'Viral Indian Instagram Reel creator voiceover. Confident and clear, deep pitch. Start with a punchy, scroll-stopping hook, then switch to an energetic, confident, natural conversational Hindi pace. Use realistic human pitch ups and downs, clear emphasis on key words, slight excitement on offers, and brief pauses before punchlines and the CTA. Sound authentic and engaging—never flat, robotic, or like a newsreader.';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function writeManifest(): number {
  const files = fs
    .readdirSync(VOICEOVER_DIR)
    .filter((f) => /^taskbill-(?:20[1-9]|2[1-9]\d|[3-7]\d\d|800)\.mp3$/.test(f))
    .sort();
  const entries: Record<string, { url: string; fileName: string; sizeBytes: number }> = {};
  for (const f of files) {
    const id = f.replace(/\.mp3$/, '');
    const sizeBytes = fs.statSync(path.join(VOICEOVER_DIR, f)).size;
    if (sizeBytes < 5000) continue;
    entries[id] = {
      url: `/voiceovers/taskbill/${f}`,
      fileName: `${id}-arlo-voiceover.mp3`,
      sizeBytes,
    };
  }
  const ts = `// Auto-generated static manifest of pre-rendered Arlo deep Hindi MP3 voiceovers for TaskBill (#201–#800).
// Works identically on static Vercel deployments, PWA offline cache, and Node servers with zero API calls.
export interface StaticVoiceoverEntry {
  url: string;
  fileName: string;
  sizeBytes: number;
}

export const TASKBILL_VOICEOVER_TOTAL_TARGET = 600;

export const STATIC_TASKBILL_VOICEOVERS: Record<string, StaticVoiceoverEntry> = ${JSON.stringify(entries, null, 2)};

export function isTaskBillVoiceoverEligible(accountId: string, cardIndex: number): boolean {
  return accountId === 'taskbill' && cardIndex >= 201 && cardIndex <= 800;
}

export function getTaskBillVoiceover(cardId: string): StaticVoiceoverEntry | undefined {
  return STATIC_TASKBILL_VOICEOVERS[cardId];
}

export function getReadyTaskBillVoiceoverCount(): number {
  return Object.keys(STATIC_TASKBILL_VOICEOVERS).length;
}
`;
  fs.writeFileSync(MANIFEST_FILE, ts, 'utf8');
  return Object.keys(entries).length;
}

async function generateCard(card: { id: string; vocalScript: string }): Promise<void> {
  const outMp3 = path.join(VOICEOVER_DIR, `${card.id}.mp3`);
  const tmpWav = path.join(VOICEOVER_DIR, `${card.id}.tmp.wav`);
  const tmpMp3 = path.join(VOICEOVER_DIR, `${card.id}.tmp.mp3`);

  const interaction = await ai.interactions.create({
    model: MODEL,
    input: [
      {
        type: 'text',
        text: card.vocalScript,
        annotations: [{ type: 'speech_metadata', style: STYLE }],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: { speech_config: [{ language: 'hi-IN', voice: VOICE }] },
    store: false,
  });

  const b64 = interaction.output_audio?.data;
  if (!b64) throw new Error(`No audio data returned for ${card.id}`);

  fs.writeFileSync(tmpWav, Buffer.from(b64, 'base64'));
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
  fs.renameSync(tmpMp3, outMp3);
  fs.unlinkSync(tmpWav);
}

async function run(): Promise<void> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('Set GEMINI_API_KEY in .env before running this script.');
  }
  fs.mkdirSync(VOICEOVER_DIR, { recursive: true });
  const taskbill = DEFAULT_BRAND_ACCOUNTS.find((a) => a.id === 'taskbill');
  if (!taskbill) throw new Error('TaskBill account not found.');

  const pending = getBaseCardsForAccount(taskbill).filter(
    (c) =>
      c.index >= 201 &&
      c.index <= 800 &&
      !fs.existsSync(path.join(VOICEOVER_DIR, `${c.id}.mp3`))
  );
  console.log(`Found ${pending.length} pending TaskBill cards (#201–#800) using ${MODEL}...`);

  let created = 0;
  for (const card of pending) {
    try {
      await generateCard(card);
      created++;
      console.log(`OK ${card.id} (${created}/${pending.length})`);
      if (created % 10 === 0) writeManifest();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`STOPPED at ${card.id}: ${msg}`);
      if (msg.includes('per day') || msg.includes('429')) break;
    }
  }

  const total = writeManifest();
  console.log(`Done. Created ${created} new MP3s. Total ready in manifest: ${total}/600`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
