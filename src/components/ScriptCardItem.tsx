import { memo, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  Instagram,
  Loader2,
  Mic,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  Type,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type { BrandTheme } from '../lib/brandTheme';
import { formatBytes, getVideoBlob } from '../lib/videoDb';
import type { ScriptCard } from '../types';

interface ScriptCardItemProps {
  card: ScriptCard;
  theme: BrandTheme;
  isArchiveView: boolean;
  metaConfigured: boolean;
  instagramReady: boolean;
  onCopyVocal: (card: ScriptCard) => void;
  onCopyTitle: (card: ScriptCard) => void;
  onUploadVideo: (card: ScriptCard, file: File) => Promise<void>;
  onDownloadVideo: (card: ScriptCard) => Promise<void>;
  onRemoveVideo: (card: ScriptCard) => Promise<void>;
  onShareInstagram: (card: ScriptCard) => Promise<void>;
  onOpenPublish: (card: ScriptCard) => void;
  onOpenEdit: (card: ScriptCard) => void;
  onGenerateAiVariation: (card: ScriptCard) => Promise<void>;
  onDeleteOrArchive: (card: ScriptCard) => void;
  onRestore: (card: ScriptCard) => void;
  onPermanentDelete: (card: ScriptCard) => void;
}

export const ScriptCardItem = memo(function ScriptCardItem({
  card,
  theme,
  isArchiveView,
  metaConfigured,
  instagramReady,
  onCopyVocal,
  onCopyTitle,
  onUploadVideo,
  onDownloadVideo,
  onRemoveVideo,
  onShareInstagram,
  onOpenPublish,
  onOpenEdit,
  onGenerateAiVariation,
  onDeleteOrArchive,
  onRestore,
  onPermanentDelete,
}: ScriptCardItemProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sharingIg, setSharingIg] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);

  const hasVideo = Boolean(card.videoFileName);
  const canPublish = hasVideo && metaConfigured;
  const bothCopied = card.vocalCopied && card.titleCopied;

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleTogglePreview = async () => {
    if (showPlayer) {
      setShowPlayer(false);
      return;
    }
    if (!previewUrl) {
      setLoadingPreview(true);
      try {
        const record = await getVideoBlob(card.id);
        if (record?.blob) {
          setPreviewUrl(URL.createObjectURL(record.blob));
        }
      } finally {
        setLoadingPreview(false);
      }
    }
    setShowPlayer(true);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploading(true);
    try {
      await onUploadVideo(card, file);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      setPreviewUrl(URL.createObjectURL(file));
      setShowPlayer(true);
    } finally {
      setUploading(false);
    }
  };

  const handleAiClick = async () => {
    setGeneratingAi(true);
    try {
      await onGenerateAiVariation(card);
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleShareIgClick = async () => {
    setSharingIg(true);
    try {
      await onShareInstagram(card);
    } finally {
      setSharingIg(false);
    }
  };

  const statusText =
    card.status === 'completed'
      ? 'Completed'
      : card.status === 'deleted'
      ? 'Deleted'
      : card.publishedAt
      ? `Published (${(card.publishedPlatforms || []).join(' & ') || 'Meta'})`
      : null;

  return (
    <article
      className={`group relative w-full max-w-full min-w-0 overflow-hidden bg-white border rounded-2xl shadow-sm hover:shadow-xl transition-all duration-200 hover:-translate-y-0.5 flex flex-col ${
        bothCopied
          ? 'border-emerald-300 shadow-emerald-500/10'
          : `border-slate-200/90 ${theme.cardHoverBorder}`
      }`}
    >
      {/* Stylish top brand gradient accent ribbon */}
      <div
        className={`h-1.5 w-full ${
          bothCopied ? 'bg-gradient-to-r from-emerald-500 via-green-400 to-teal-500' : theme.cardTopBar
        }`}
      />

      <div className="p-3.5 sm:p-5 flex flex-col gap-3.5 sm:gap-4 flex-1 min-w-0">
        {/* Clean card metadata line + stylish utility icon controls */}
        <div className="flex items-start justify-between gap-2 min-w-0">
          <div className="flex items-center flex-wrap gap-x-1.5 sm:gap-x-2 gap-y-0.5 text-xs text-slate-500 min-w-0 flex-1">
            <span className={`font-mono font-bold tabular-nums text-[13px] ${bothCopied ? 'text-emerald-700' : theme.indexText}`}>
              #{String(card.index).padStart(3, '0')}
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-hindi font-semibold truncate ${bothCopied ? 'text-emerald-700' : theme.angleText}`}>
              {card.angle}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-medium">{card.wordCount} शब्द</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-medium">~{card.estimatedSeconds}s</span>
            {card.aiEnhanced && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-fuchsia-700 font-semibold">Fresh Mix</span>
              </>
            )}
            {card.cloudinaryPublicId && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-sky-700 font-semibold">Cloud Ready</span>
              </>
            )}
            {!card.cloudinaryPublicId && card.cloudinaryDeletedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-medium">Cloud Cleaned</span>
              </>
            )}
            {statusText && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-semibold ${
                    card.status === 'deleted' ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {statusText}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isArchiveView && (
              <>
                <button
                  type="button"
                  onClick={() => void handleAiClick()}
                  disabled={generatingAi}
                  title="Remix fresh Devanagari script (100% Free, No API)"
                  aria-label="Remix fresh Devanagari script"
                  className="p-1.5 rounded-lg text-violet-600 hover:text-white hover:bg-gradient-to-r hover:from-violet-600 hover:to-fuchsia-600 cursor-pointer transition-all disabled:opacity-50"
                >
                  {generatingAi ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenEdit(card)}
                  title="Edit card script and title"
                  aria-label="Edit card script and title"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 cursor-pointer transition-colors"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteOrArchive(card)}
                  title="Move to Completed / Deleted folder"
                  aria-label="Move to Completed / Deleted folder"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
            {isArchiveView && (
              <>
                <button
                  type="button"
                  onClick={() => onRestore(card)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore
                </button>
                <button
                  type="button"
                  onClick={() => onPermanentDelete(card)}
                  title="Permanently delete overrides and video"
                  aria-label="Permanent delete"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </>
            )}
          </div>
        </div>

        {/* Section 1: 30-Second Devanagari Hindi Vocal Script */}
        <div
          className={`rounded-xl border p-3.5 sm:p-4 transition-all duration-200 min-w-0 ${
            card.vocalCopied
              ? 'bg-gradient-to-br from-emerald-50 via-green-50/80 to-teal-50/70 border-emerald-300 shadow-inner'
              : theme.vocalTint
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2.5 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold tracking-wide min-w-0 ${
                card.vocalCopied ? 'text-emerald-800' : theme.vocalLabel
              }`}
            >
              <Mic className="w-3.5 h-3.5 shrink-0" />
              <span className="leading-snug truncate">
                <span className="sm:hidden">30s वॉयस-ओवर (हिंदी)</span>
                <span className="hidden sm:inline">30 सेकंड वॉयस-ओवर स्क्रिप्ट (देवनागरी हिंदी)</span>
              </span>
            </span>
            <button
              type="button"
              onClick={() => onCopyVocal(card)}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-all whitespace-nowrap shrink-0 active:scale-95 ${
                card.vocalCopied
                  ? 'bg-gradient-to-r from-emerald-600 to-green-600 text-white shadow-sm shadow-emerald-600/25 hover:from-emerald-700 hover:to-green-700'
                  : theme.vocalBtn
              }`}
            >
              {card.vocalCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  Vocal Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                  Copy Vocal
                </>
              )}
            </button>
          </div>
          <p
            className={`font-hindi text-[14.5px] sm:text-[15.5px] leading-[1.78] sm:leading-[1.82] font-medium break-words ${
              card.vocalCopied ? 'text-emerald-950' : 'text-slate-800'
            }`}
          >
            {card.vocalScript}
          </p>
        </div>

        {/* Section 2: SEO Title + Exactly 2 Trending Hashtags */}
        <div
          className={`rounded-xl border p-3.5 transition-all duration-200 min-w-0 ${
            card.titleCopied
              ? 'bg-gradient-to-br from-emerald-50 via-green-50/80 to-teal-50/70 border-emerald-300 shadow-inner'
              : theme.titleTint
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold tracking-wide min-w-0 ${
                card.titleCopied ? 'text-emerald-800' : theme.titleLabel
              }`}
            >
              <Type className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">SEO Title &amp; 2 Hashtags</span>
            </span>
            <button
              type="button"
              onClick={() => onCopyTitle(card)}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-all whitespace-nowrap shrink-0 active:scale-95 ${
                card.titleCopied
                  ? 'bg-gradient-to-r from-emerald-600 to-green-600 text-white shadow-sm shadow-emerald-600/25 hover:from-emerald-700 hover:to-green-700'
                  : theme.titleBtn
              }`}
            >
              {card.titleCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  Title Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                  Copy Title
                </>
              )}
            </button>
          </div>
          <p
            className={`text-[13.5px] sm:text-sm font-semibold leading-snug break-words ${
              card.titleCopied ? 'text-emerald-950' : 'text-slate-900'
            }`}
          >
            {card.title}{' '}
            <span
              className={`font-mono text-xs font-semibold break-all ${
                card.titleCopied ? 'text-emerald-800' : theme.hashtagText
              }`}
            >
              {card.hashtags[0]} {card.hashtags[1]}
            </span>
          </p>
        </div>

        {/* Lazy video preview drawer */}
        {hasVideo && showPlayer && previewUrl && (
          <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-950 shadow-inner">
            <video
              src={previewUrl}
              controls
              playsInline
              preload="metadata"
              className="w-full max-h-56 object-contain bg-slate-950"
            />
            <button
              type="button"
              onClick={() => setShowPlayer(false)}
              aria-label="Hide video preview"
              className="absolute top-2 right-2 p-1.5 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Section 3: Local Video & Meta Publishing Bar */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 pt-2 mt-auto border-t border-slate-100 min-w-0">
          <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 min-w-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200/80 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5 shrink-0 text-blue-600" />
              )}
              {hasVideo ? 'Replace Video' : 'Upload Video'}
            </button>

            {hasVideo && (
              <>
                <button
                  type="button"
                  onClick={() => void handleTogglePreview()}
                  disabled={loadingPreview}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs font-semibold text-violet-700 bg-violet-50 border border-violet-200 rounded-lg hover:bg-violet-100 cursor-pointer transition-colors whitespace-nowrap"
                >
                  {loadingPreview ? (
                    <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                  ) : (
                    <Video className="w-3.5 h-3.5 shrink-0" />
                  )}
                  {showPlayer ? 'Hide' : 'Preview'}
                </button>

                <button
                  type="button"
                  onClick={() => void onDownloadVideo(card)}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  Download
                </button>

                <button
                  type="button"
                  onClick={() => void onRemoveVideo(card)}
                  title="Remove attached video from IndexedDB"
                  aria-label="Remove attached video"
                  className="p-2 sm:p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>

                {card.videoSizeBytes ? (
                  <span className="text-[11px] font-mono font-medium text-slate-500 tabular-nums whitespace-nowrap">
                    {formatBytes(card.videoSizeBytes)}
                  </span>
                ) : null}
              </>
            )}
          </div>

          <div className="flex items-center flex-wrap gap-1.5 sm:shrink-0 w-full sm:w-auto">
            {hasVideo && (
              <button
                type="button"
                onClick={() => void handleShareIgClick()}
                disabled={sharingIg}
                title={
                  instagramReady
                    ? '1-Click Direct Instagram Reel Publish (auto caption + auto-delete from Cloudinary + move to Deleted tab)'
                    : 'Share video & auto-copied caption to Instagram (moves card to Deleted & cleans Cloudinary)'
                }
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-bold text-white bg-gradient-to-r from-amber-500 via-pink-500 to-purple-600 hover:from-amber-600 hover:via-pink-600 hover:to-purple-700 rounded-lg shadow-sm shadow-pink-500/25 transition-all whitespace-nowrap cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed active:scale-95"
              >
                {sharingIg ? (
                  <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                ) : (
                  <Instagram className="w-3.5 h-3.5 shrink-0" />
                )}
                {sharingIg ? 'Sharing...' : 'Share to IG'}
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenPublish(card)}
              disabled={!canPublish}
              title={
                !hasVideo
                  ? 'Attach a video first to publish'
                  : !metaConfigured
                  ? 'Configure Meta Business Suite credentials first'
                  : 'Publish Reel to Facebook & Instagram'
              }
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer active:scale-95 ${theme.publishBtn}`}
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Publish</span>
              <span className="hidden sm:inline">Publish to FB &amp; IG</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
});
