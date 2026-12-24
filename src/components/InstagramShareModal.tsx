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
  Share2,
} from 'lucide-react';
import type { ScriptCard } from '../types';

interface InstagramShareModalProps {
  card: ScriptCard | null;
  accountName: string;
  onClose: () => void;
  onCopyCaption: (card: ScriptCard) => Promise<void>;
  onCopyVideoLink: (url: string) => Promise<void>;
  onDownloadVideo: (card: ScriptCard) => Promise<void>;
  onNativeShare: (card: ScriptCard) => Promise<void>;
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
  onNativeShare,
  onConfirmShared,
  onOpenMetaSettings,
}: InstagramShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [sharingSheet, setSharingSheet] = useState(false);

  if (!card) return null;

  const caption = `${card.title} ${card.hashtags[0]} ${card.hashtags[1]}`.trim();
  const hasCloudVideo = Boolean(card.cloudinaryPublicId || (card.videoPublicUrl && card.videoPublicUrl.startsWith('http')));
  const isMobile =
    typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const canUseNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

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

  const handleNativeSheet = async () => {
    setSharingSheet(true);
    try {
      await onNativeShare(card);
    } finally {
      setSharingSheet(false);
    }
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
                Share #{String(card.index).padStart(3, '0')} to Instagram
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                {accountName} · Caption auto-copied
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
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 leading-relaxed">
            <strong>1-Click Auto-Post:</strong> Seedha Instagram par video + caption auto-publish karne ke liye{' '}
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
            me IG Business ID &amp; Token save karein.
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                Title &amp; 2 Hashtags (Copied)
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

          {/* Direct Cloud Video Link (when synced from Desktop / Cloudinary) */}
          {card.videoPublicUrl && (
            <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="w-4 h-4 text-sky-700 shrink-0" />
                <span className="text-xs font-medium text-sky-950 truncate">
                  {card.videoPublicUrl}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-white border border-sky-200 rounded-lg text-sky-800 hover:bg-sky-100 cursor-pointer shrink-0"
              >
                {copiedUrl ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                {copiedUrl ? 'Copied' : 'Copy Link'}
              </button>
            </div>
          )}

          {/* Mobile Native Share Sheet button */}
          {canUseNativeShare && (
            <button
              type="button"
              onClick={() => void handleNativeSheet()}
              disabled={sharingSheet}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold text-white bg-gradient-to-r from-amber-500 via-pink-500 to-purple-600 rounded-xl shadow-md shadow-pink-500/20 hover:opacity-95 cursor-pointer disabled:opacity-55 active:scale-[0.99]"
            >
              {sharingSheet ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              {sharingSheet ? 'Preparing Video…' : 'Open Mobile Share Sheet (Video + Caption)'}
            </button>
          )}

          {/* Direct Instagram App + Web + Download buttons */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void onDownloadVideo(card)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200/80 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              Download Video
            </button>

            <a
              href={isMobile ? 'instagram://camera' : 'https://www.instagram.com/'}
              target={isMobile ? undefined : '_blank'}
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-pink-600 to-purple-600 rounded-xl hover:opacity-95 shadow-sm"
            >
              <Instagram className="w-3.5 h-3.5 shrink-0" />
              {isMobile ? 'Open IG App' : 'Open Instagram'}
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>

          {isMobile && (
            <a
              href="https://www.instagram.com/"
              target="_blank"
              rel="noreferrer"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-purple-800 bg-purple-50 border border-purple-200 rounded-xl hover:bg-purple-100"
            >
              Open Instagram Web Link (instagram.com)
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          )}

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
