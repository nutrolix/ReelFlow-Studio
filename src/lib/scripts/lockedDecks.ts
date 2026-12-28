import type { LockedScriptTuple } from './deckTypes';
import { NUTROLIX_DECK_A } from './decks/nutrolix_a';
import { NUTROLIX_DECK_B } from './decks/nutrolix_b';
import { NUTROLIX_DECK_C } from './decks/nutrolix_c';
import { NUTROLIX_DECK_D } from './decks/nutrolix_d';
import { NUTROLIX_DECK_E } from './decks/nutrolix_e';
import { FIXFLY_DECK_1 } from './decks/fixfly_1';
import { FIXFLY_DECK_2 } from './decks/fixfly_2';
import { FIXFLY_DECK_3 } from './decks/fixfly_3';
import { FIXFLY_DECK_4 } from './decks/fixfly_4';
import { FIXFLY_DECK_5 } from './decks/fixfly_5';
import { TASKBILL_DECK_1 } from './decks/taskbill_1';
import { TASKBILL_DECK_2 } from './decks/taskbill_2';
import { TASKBILL_DECK_3 } from './decks/taskbill_3';
import { TASKBILL_DECK_4 } from './decks/taskbill_4';
import { TASKBILL_DECK_5 } from './decks/taskbill_5';
import { MOTIONFLY_DECK_1 } from './decks/motionfly_1';
import { MOTIONFLY_DECK_2 } from './decks/motionfly_2';
import { MOTIONFLY_DECK_3 } from './decks/motionfly_3';
import { MOTIONFLY_DECK_4 } from './decks/motionfly_4';
import { MOTIONFLY_DECK_5 } from './decks/motionfly_5';
import { TB_EXT_1 } from './decks/tb_ext_1';
import { TB_EXT_2 } from './decks/tb_ext_2';
import { TB_EXT_3 } from './decks/tb_ext_3';
import { TB_EXT_4 } from './decks/tb_ext_4';
import { TB_EXT_5 } from './decks/tb_ext_5';
import { TB_EXT_6 } from './decks/tb_ext_6';
import { TB_EXT_7A } from './decks/tb_ext_7a';
import { TB_EXT_7B } from './decks/tb_ext_7b';
import { MF_EXT_1 } from './decks/mf_ext_1';
import { MF_EXT_2 } from './decks/mf_ext_2';
import { MF_EXT_3 } from './decks/mf_ext_3';
import { MF_EXT_4 } from './decks/mf_ext_4';

function countRawWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function dedupeTuples(items: readonly LockedScriptTuple[]): LockedScriptTuple[] {
  const seenTopic = new Set<string>();
  const seenHook = new Set<string>();
  const seenTitle = new Set<string>();
  const seenBody = new Set<string>();
  const out: LockedScriptTuple[] = [];

  for (const item of items) {
    const topicKey = item[1].trim().toLowerCase();
    const titleKey = item[3].trim().toLowerCase();
    const bodyKey = item[4].trim();
    const hookKey = bodyKey.split(/[।?!]/)[0].trim();

    if (
      seenTopic.has(topicKey) ||
      seenHook.has(hookKey) ||
      seenTitle.has(titleKey) ||
      seenBody.has(bodyKey)
    ) {
      continue;
    }

    seenTopic.add(topicKey);
    seenHook.add(hookKey);
    seenTitle.add(titleKey);
    seenBody.add(bodyKey);
    out.push(item);
  }
  return out;
}

/**
 * Interleave cards across angles/categories so consecutive reels in the UI
 * always rotate topics cleanly instead of bunching 50 similar items in a row.
 */
function interleaveByAngle(items: readonly LockedScriptTuple[]): LockedScriptTuple[] {
  const buckets = new Map<string, LockedScriptTuple[]>();
  for (const item of items) {
    const key = item[0];
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(item);
  }

  const queues = Array.from(buckets.values());
  const result: LockedScriptTuple[] = [];
  let added = true;
  let round = 0;

  while (added) {
    added = false;
    for (let q = 0; q < queues.length; q++) {
      const bucket = queues[q];
      if (round < bucket.length) {
        result.push(bucket[round]);
        added = true;
      }
    }
    round++;
  }
  return result;
}

function buildNutrolix500(): LockedScriptTuple[] {
  const raw = dedupeTuples([
    ...NUTROLIX_DECK_A,
    ...NUTROLIX_DECK_B,
    ...NUTROLIX_DECK_C,
    ...NUTROLIX_DECK_D,
    ...NUTROLIX_DECK_E,
  ]);

  // Prefer entries whose vocalBody lands squarely inside 56–70 words so
  // adding any of the 4 rotating 9–10 word Nutrolix CTAs stays strictly 65–80 words.
  const sortedByFit = [...raw].sort((a, b) => {
    const wa = countRawWords(a[4]);
    const wb = countRawWords(b[4]);
    const scoreA = wa >= 56 && wa <= 70 ? 0 : wa < 56 ? 56 - wa : wa - 70;
    const scoreB = wb >= 56 && wb <= 70 ? 0 : wb < 56 ? 56 - wb : wb - 70;
    return scoreA - scoreB;
  });

  const picked = sortedByFit.slice(0, 500);
  return interleaveByAngle(picked);
}

export const NUTROLIX_LOCKED_500: readonly LockedScriptTuple[] = buildNutrolix500();

export const FIXFLY_LOCKED_500: readonly LockedScriptTuple[] = interleaveByAngle(
  dedupeTuples([
    ...FIXFLY_DECK_1,
    ...FIXFLY_DECK_2,
    ...FIXFLY_DECK_3,
    ...FIXFLY_DECK_4,
    ...FIXFLY_DECK_5,
  ])
).slice(0, 500);

export const TASKBILL_LOCKED_460: readonly LockedScriptTuple[] = interleaveByAngle(
  dedupeTuples([
    ...TASKBILL_DECK_1,
    ...TASKBILL_DECK_2,
    ...TASKBILL_DECK_3,
    ...TASKBILL_DECK_4,
    ...TASKBILL_DECK_5,
  ])
).slice(0, 460);

export const MOTIONFLY_LOCKED_460: readonly LockedScriptTuple[] = interleaveByAngle(
  dedupeTuples([
    ...MOTIONFLY_DECK_1,
    ...MOTIONFLY_DECK_2,
    ...MOTIONFLY_DECK_3,
    ...MOTIONFLY_DECK_4,
    ...MOTIONFLY_DECK_5,
  ])
).slice(0, 460);

function buildTaskBillExt170To800(): LockedScriptTuple[] {
  const features = interleaveByAngle(
    dedupeTuples([
      ...TB_EXT_1,
      ...TB_EXT_2,
      ...TB_EXT_3,
      ...TB_EXT_4,
      ...TB_EXT_5,
      ...TB_EXT_6,
    ])
  ).slice(0, 505);

  const gyan = dedupeTuples([
    ...TB_EXT_7A,
    ...TB_EXT_7B,
  ]).slice(0, 126);

  const result: LockedScriptTuple[] = [];
  let fi = 0;
  let gi = 0;
  for (let pos = 0; pos < 631; pos++) {
    const isGyanSlot = (pos % 10 === 4 || pos % 10 === 9) && gi < gyan.length;
    if (isGyanSlot) {
      result.push(gyan[gi++]);
    } else if (fi < features.length) {
      result.push(features[fi++]);
    }
  }
  return result;
}

export const TASKBILL_EXT_170_800: readonly LockedScriptTuple[] = buildTaskBillExt170To800();

export const MOTIONFLY_EXT_126_500: readonly LockedScriptTuple[] = interleaveByAngle(
  dedupeTuples([
    ...MF_EXT_1,
    ...MF_EXT_2,
    ...MF_EXT_3,
    ...MF_EXT_4,
  ])
).slice(0, 375);
