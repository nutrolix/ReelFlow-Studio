export interface VoiceoverItemInfo {
  format: 'mp3' | 'wav';
  sizeBytes: number;
  url: string;
  downloadUrl: string;
}

export interface VoiceoverStatusResponse {
  ok: boolean;
  voice: string;
  model: string;
  totalTarget: number;
  readyCount: number;
  items: Record<string, VoiceoverItemInfo>;
  error?: string;
}

export interface VoiceoverGenerateResponse {
  success: boolean;
  cardId?: string;
  voice?: string;
  format?: 'mp3' | 'wav';
  sizeBytes?: number;
  cached?: boolean;
  url?: string;
  downloadUrl?: string;
  error?: string;
}

export function isTaskBillVoiceoverEligible(accountId: string, cardIndex: number): boolean {
  return accountId === 'taskbill' && cardIndex >= 201 && cardIndex <= 800;
}

export async function fetchVoiceoverStatus(): Promise<VoiceoverStatusResponse> {
  const res = await fetch('/api/tts/status');
  const data = (await res.json()) as VoiceoverStatusResponse;
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Could not load voiceover status.');
  }
  return data;
}

export async function generateCardVoiceover(
  cardId: string,
  text: string,
  force = false
): Promise<VoiceoverItemInfo> {
  const res = await fetch('/api/tts/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cardId, text, force }),
  });
  const data = (await res.json()) as VoiceoverGenerateResponse;
  if (!res.ok || !data.success || !data.url || !data.downloadUrl) {
    const err = new Error(data.error || `Voiceover request failed (${res.status}).`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return {
    format: data.format || 'mp3',
    sizeBytes: data.sizeBytes || 0,
    url: data.url,
    downloadUrl: data.downloadUrl,
  };
}
