import { useState } from 'react';
import { ChevronDown, ChevronUp, Download, Volume2 } from 'lucide-react';

interface VoiceSample {
  id: string;
  label: string;
  tag: string;
  url: string;
  fileName: string;
  description: string;
  isPaid?: boolean;
}

const VOICE_SAMPLES: VoiceSample[] = [
  {
    id: 'madhur',
    label: 'Madhur (Male · Hindi)',
    tag: '₹0 Unlimited · Best Male',
    url: '/voice-samples/madhur.mp3',
    fileName: 'sample-madhur-hindi.mp3',
    description: 'Deep natural Indian Hindi male voice — ideal for business & tech reels',
  },
  {
    id: 'swara',
    label: 'Swara (Female · Hindi)',
    tag: '₹0 Unlimited · Best Female',
    url: '/voice-samples/swara.mp3',
    fileName: 'sample-swara-hindi.mp3',
    description: 'Clear, energetic natural Indian Hindi female voice',
  },
  {
    id: 'andrew',
    label: 'Andrew (Male · Multilingual)',
    tag: '₹0 Unlimited · Deep Creator',
    url: '/voice-samples/andrew.mp3',
    fileName: 'sample-andrew-multilingual.mp3',
    description: 'Warm, deep creator-style voice (reads Hindi & English naturally)',
  },
  {
    id: 'brian',
    label: 'Brian (Male · Multilingual)',
    tag: '₹0 Unlimited · Clear Crisp',
    url: '/voice-samples/brian.mp3',
    fileName: 'sample-brian-multilingual.mp3',
    description: 'Confident, smooth voice for informative & promo reels',
  },
  {
    id: 'ava',
    label: 'Ava (Female · Multilingual)',
    tag: '₹0 Unlimited · Expressive',
    url: '/voice-samples/ava.mp3',
    fileName: 'sample-ava-multilingual.mp3',
    description: 'Natural expressive female voice for lifestyle & wellness reels',
  },
  {
    id: 'arlo',
    label: 'Arlo (Current Paid Reference)',
    tag: 'Compare · Gemini Paid',
    url: '/voiceovers/taskbill/taskbill-201.mp3',
    fileName: 'sample-arlo-gemini.mp3',
    description: 'Same #201 script in Gemini Arlo voice for direct comparison',
    isPaid: true,
  },
];

interface FreeVoiceSamplesPanelProps {
  readyCount?: number;
  totalTarget?: number;
  showTaskBillStats?: boolean;
}

export function FreeVoiceSamplesPanel({
  readyCount,
  totalTarget,
  showTaskBillStats,
}: FreeVoiceSamplesPanelProps) {
  const [open, setOpen] = useState(true);

  return (
    <section className="w-full max-w-full min-w-0 bg-blue-50/95 border border-blue-200 px-3.5 py-2.5 rounded-2xl shadow-2xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
            <Volume2 className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold text-blue-950 truncate">
              Free Hindi Voice Samples (₹0) · Sun Kar Choose Karein
              {showTaskBillStats && typeof readyCount === 'number' && typeof totalTarget === 'number' && (
                <span className="tabular-nums text-blue-700">
                  {' '}· {readyCount} / {totalTarget} Pre-Ready
                </span>
              )}
            </div>
            <p className="text-[11px] text-blue-800/80 truncate">
              5 unlimited free neural voices on exact #201 script + Arlo comparison — koi API key nahi lagti
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold text-blue-900 bg-white border border-blue-300 hover:bg-blue-100 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
        >
          {open ? (
            <>
              Hide Samples <ChevronUp className="w-3.5 h-3.5" />
            </>
          ) : (
            <>
              Listen Free Samples <ChevronDown className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      </div>

      {open && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-3 pt-3 border-t border-blue-200/80">
          {VOICE_SAMPLES.map((s) => (
            <div
              key={s.id}
              className={`rounded-xl border p-3 flex flex-col gap-2 min-w-0 ${
                s.isPaid
                  ? 'bg-slate-900 border-slate-700 text-white'
                  : 'bg-white border-blue-200/80 text-slate-900'
              }`}
            >
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold truncate">{s.label}</div>
                  <p
                    className={`text-[10.5px] leading-snug mt-0.5 ${
                      s.isPaid ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {s.description}
                  </p>
                </div>
                <span
                  className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 ${
                    s.isPaid
                      ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
                      : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  }`}
                >
                  {s.tag}
                </span>
              </div>

              <audio controls preload="none" src={s.url} className="w-full h-8 rounded-lg" />

              <a
                href={s.url}
                download={s.fileName}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-bold rounded-lg transition-colors whitespace-nowrap ${
                  s.isPaid
                    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                    : 'bg-blue-700 text-white hover:bg-blue-800'
                }`}
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                Download Sample MP3
              </a>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
