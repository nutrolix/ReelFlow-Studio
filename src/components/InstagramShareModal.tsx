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
  Link2,
} from 'lucide-react';
import type { ScriptCard } from '../types';

interface InstagramShareModalProps {
  card: ScriptCard | null;
  accountName: string;
  onClose: () => void;
  onCopyCaption: (card: ScriptCard) => Promise<void>;
  onCopyVideoLink: (url: string) => Promise<void>;
  onDownloadVideo: (card: ScriptCard) => Promise<void>;
  onConfirmShared: (card: ScriptCard) => Promise<void>;
  onOpenMetaSettings: () => void;
}

export function InstagramShareModal({
  card,
  accountName,
  onClose,
  onCopyCaption,
  onCopyVideoLink,
  onDownloadVideo,
  onConfirmShared,
  onOpenMetaSettings,
}: InstagramShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [confirming, setConfirming] = useState(false);

  if (!card) return null;

  const caption = `${card.title} ${card.hashtags[0]} ${card.hashtags[1]}`.trim();
  const hasCloudVideo = Boolean(
    card.cloudinaryPublicId || (card.videoPublicUrl && card.videoPublicUrl.startsWith('http'))
  );

  const handleCopy = async () => {
    await onCopyCaption(card);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyUrl = async () => {
    if (!card.videoPublicUrl) return;
    await onCopyVideoLink(card.videoPublicUrl);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2000);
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ig-share-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl w-full sm:max-w-md max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-pink-500 to-purple-600" />
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 via-pink-500 to-purple-600 text-white shadow-sm shrink-0">
              <Instagram className="w-4.5 h-4.5" />
            </span>
            <div className="min-w-0">
              <h2
                id="ig-share-modal-title"
                className="text-base font-bold text-slate-900 font-display truncate"
              >
                Post Reel #{String(card.index).padStart(3, '0')} — {accountName}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Caption auto-copied · Simple 2-step upload
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Instagram share modal"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {/* Direct Auto-Publish Setup Notice */}
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-2 text-xs text-amber-950 leading-relaxed">
            <p>
              <strong>Direct Auto-Publish abhi connect nahi hai.</strong> Bina Meta API ke Instagram
              kisi website se direct Reel upload screen auto-fill nahi karne deta.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMetaSettings();
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-amber-700 hover:bg-amber-800 rounded-lg cursor-pointer transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Connect Meta &amp; Cloudinary (1-Click Auto-Post)
            </button>
          </div>

          {/* Step 1: Caption */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                Step 1 · Caption (Auto-Copied)
              </span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied!' : 'Copy Again'}
              </button>
            </div>
            <p className="text-xs text-slate-800 font-medium leading-relaxed break-words">
              {caption}
            </p>
          </div>

          {/* Optional Cloud Video Link */}
          {card.videoPublicUrl && (
            <div className="rounded-xl bg-sky-50 border border-sky-200 p-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Link2 className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                <span className="text-[11px] font-medium text-sky-950 truncate">
                  {card.videoPublicUrl}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold bg-white border border-sky-200 rounded-lg text-sky-800 hover:bg-sky-100 cursor-pointer shrink-0"
              >
                {copiedUrl ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                {copiedUrl ? 'Copied' : 'Copy'}
              </button>
            </div>
          )}

          {/* Step 2: Single Download + Single Open Instagram button (NO duplicate IG buttons!) */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void onDownloadVideo(card)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold text-slate-900 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200/80 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              2. Download Video
            </button>

            <a
              href="https://www.instagram.com/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-amber-500 via-pink-500 to-purple-600 rounded-xl hover:opacity-95 shadow-sm"
            >
              <Instagram className="w-3.5 h-3.5 shrink-0" />
              Open Instagram
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>

          <p className="text-[11px] text-slate-600 text-center leading-relaxed">
            Video download karke Instagram me <strong>+ → Reel</strong> dabayein, video chuno aur
            copied caption paste kar do.
          </p>

          {/* Step 3: Confirm & Cleanup */}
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
              {card.cloudinaryPublicId
                ? 'Done Posting → Move to Deleted & Clean Cloud'
                : 'Done Posting → Move Card to Deleted Tab'}
            </button>
            {hasCloudVideo && (
              <p className="text-[11px] text-center text-slate-500">
                Card Deleted tab me shift hoga aur Cloudinary se video permanently delete ho jayega.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
