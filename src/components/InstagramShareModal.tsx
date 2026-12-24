import { useState } from 'react';
import {
  X,
  Copy,
  Check,
  Download,
  ExternalLink,
  Instagram,
  Trash2,
  Settings2,
  Loader2,
} from 'lucide-react';
import type { ScriptCard } from '../types';

interface InstagramShareModalProps {
  card: ScriptCard | null;
  accountName: string;
  onClose: () => void;
  onCopyCaption: (card: ScriptCard) => Promise<void>;
  onDownloadVideo: (card: ScriptCard) => Promise<void>;
  onConfirmShared: (card: ScriptCard) => Promise<void>;
  onOpenMetaSettings: () => void;
}

export function InstagramShareModal({
  card,
  accountName,
  onClose,
  onCopyCaption,
  onDownloadVideo,
  onConfirmShared,
  onOpenMetaSettings,
}: InstagramShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);

  if (!card) return null;

  const caption = `${card.title} ${card.hashtags[0]} ${card.hashtags[1]}`.trim();
  const hasCloudVideo = Boolean(card.cloudinaryPublicId);

  const handleCopy = async () => {
    await onCopyCaption(card);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleConfirm = async () => {
    setConfirming(true);
    try {
      await onConfirmShared(card);
      onClose();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ig-share-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-pink-500 to-purple-600" />
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 via-pink-500 to-purple-600 text-white shadow-sm">
              <Instagram className="w-4 h-4" />
            </span>
            <div>
              <h2 id="ig-share-modal-title" className="text-base font-bold text-slate-900 font-display">
                Share Card #{String(card.index).padStart(3, '0')} to Instagram
              </h2>
              <p className="text-[11px] text-slate-500">
                {accountName} · Caption auto-copied
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Instagram share modal"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 leading-relaxed">
            <strong>Direct 1-Click Auto-Post:</strong> Bina manual paste ke seedha Instagram par video + caption post karne ke liye{' '}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMetaSettings();
              }}
              className="inline-flex items-center gap-0.5 font-bold underline cursor-pointer"
            >
              <Settings2 className="w-3 h-3" />
              Meta Settings
            </button>{' '}
            me Instagram Business ID &amp; Token save karein.
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                Title &amp; 2 Hashtags (Copied)
              </span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied!' : 'Copy Again'}
              </button>
            </div>
            <p className="text-xs text-slate-800 font-medium leading-relaxed break-words">
              {caption}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void onDownloadVideo(card)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200/80 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Video
            </button>
            <a
              href="https://www.instagram.com/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-amber-500 via-pink-500 to-purple-600 rounded-xl hover:opacity-95 shadow-sm"
            >
              Open Instagram
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={confirming}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer transition-colors disabled:opacity-50"
            >
              {confirming ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              {hasCloudVideo
                ? 'Share Done → Move to Deleted & Delete from Cloudinary'
                : 'Share Done → Move Card to Deleted Tab'}
            </button>
            <p className="text-[11px] text-center text-slate-500">
              {hasCloudVideo
                ? 'Click karne par card Deleted tab me chala jayega aur video Cloudinary se permanently delete ho jayega.'
                : 'Click karne par card Deleted tab me shift ho jayega.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
