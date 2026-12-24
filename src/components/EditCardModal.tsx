import { useState, useEffect, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { countWords, estimateSeconds, sanitizeVocalScript } from '../lib/scriptGenerator';
import type { ScriptCard } from '../types';

interface EditCardModalProps {
  card: ScriptCard | null;
  onClose: () => void;
  onSave: (
    cardId: string,
    patch: {
      vocalScript: string;
      title: string;
      hashtags: [string, string];
      wordCount: number;
      estimatedSeconds: number;
      videoPublicUrl?: string;
    }
  ) => void;
}

export function EditCardModal({ card, onClose, onSave }: EditCardModalProps) {
  const [vocalScript, setVocalScript] = useState('');
  const [title, setTitle] = useState('');
  const [tag1, setTag1] = useState('');
  const [tag2, setTag2] = useState('');
  const [videoPublicUrl, setVideoPublicUrl] = useState('');

  useEffect(() => {
    if (card) {
      setVocalScript(card.vocalScript);
      setTitle(card.title);
      setTag1(card.hashtags[0] || '');
      setTag2(card.hashtags[1] || '');
      setVideoPublicUrl(card.videoPublicUrl || '');
    }
  }, [card]);

  if (!card) return null;

  const cleanedPreview = sanitizeVocalScript(vocalScript);
  const words = countWords(cleanedPreview);
  const seconds = estimateSeconds(words);

  const normalizeTag = (val: string, fallback: string) => {
    const clean = val.trim().replace(/\s+/g, '');
    if (!clean) return fallback;
    return clean.startsWith('#') ? clean : `#${clean}`;
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const finalScript = sanitizeVocalScript(vocalScript);
    const finalTitle = title.replace(/#[\w-]+/g, '').trim() || card.title;
    const wc = countWords(finalScript);
    onSave(card.id, {
      vocalScript: finalScript,
      title: finalTitle,
      hashtags: [
        normalizeTag(tag1, card.hashtags[0]),
        normalizeTag(tag2, card.hashtags[1]),
      ],
      wordCount: wc,
      estimatedSeconds: estimateSeconds(wc),
      videoPublicUrl: videoPublicUrl.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-card-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="edit-card-title" className="text-lg font-semibold text-slate-900 font-display">
              Edit Script Card #{String(card.index).padStart(3, '0')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {card.angle} · {words} words · ~{seconds}s voice-over
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit modal"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">
                30-Second Vocal Script (देवनागरी हिंदी — केवल बोलने वाला टेक्स्ट)
              </label>
              <span className="text-xs text-blue-700 font-mono font-semibold tabular-nums">
                {words} शब्द · ~{seconds}s
              </span>
            </div>
            <textarea
              value={vocalScript}
              onChange={(e) => setVocalScript(e.target.value)}
              rows={6}
              className="w-full px-3.5 py-2.5 font-hindi text-[15px] leading-[1.8] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              SEO Title (English-Hinglish mix with Brand Name)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Hashtag 1
              </label>
              <input
                type="text"
                value={tag1}
                onChange={(e) => setTag1(e.target.value)}
                placeholder="#Brand"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Hashtag 2
              </label>
              <input
                type="text"
                value={tag2}
                onChange={(e) => setTag2(e.target.value)}
                placeholder="#TrendingTag"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Public Video URL for Meta Reels (optional override)
            </label>
            <input
              type="url"
              value={videoPublicUrl}
              onChange={(e) => setVideoPublicUrl(e.target.value)}
              placeholder="https://res.cloudinary.com/.../reel.mp4"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer transition-colors"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
