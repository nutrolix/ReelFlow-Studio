import { memo, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Check,
  Cloud,
  CloudUpload,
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
  Volume2,
  X,
} from 'lucide-react';
import type { BrandTheme } from '../lib/brandTheme';
import { formatBytes, getVideoBlob } from '../lib/videoDb';
import {
  generateAndDownloadTaskBillVoiceover,
  getTaskBillVoiceover,
  type GeneratedVoiceoverResult,
} from '../lib/voiceoverApi';
import type { ScriptCard } from '../types';

interface ScriptCardItemProps {
  card: ScriptCard;
  theme: BrandTheme;
  isArchiveView: boolean;
  metaConfigured: boolean;
  instagramReady: boolean;
  cloudinaryConfigured: boolean;
  onCopyVocal: (card: ScriptCard) => void;
  onCopyTitle: (card: ScriptCard) => void;
  onUploadVideo: (card: ScriptCard, file: File) => Promise<void>;
  onSyncVideoToCloud: (card: ScriptCard) => Promise<void>;
  onDownloadVideo: (card: ScriptCard) => Promise<void>;
  onRemoveVideo: (card: ScriptCard) => Promise<void>;
  onShareInstagram: (card: ScriptCard) => Promise<void>;
  onOpenPublish: (card: ScriptCard) => void;
  onOpenEdit: (card: ScriptCard) => void;
  onGenerateAiVariation: (card: ScriptCard) => Promise<void>;
  onDeleteOrArchive: (card: ScriptCard) => void;
  onRestore: (card: ScriptCard) => void;
  onPermanentDelete: (card: ScriptCard) => void;
  onVoiceDownloaded?: (card: ScriptCard) => void;
  onNotify?: (message: string, type: 'success' | 'error' | 'info') => void;
}

export const ScriptCardItem = memo(function ScriptCardItem({
  card,
  theme,
  isArchiveView,
  metaConfigured,
  instagramReady,
  cloudinaryConfigured,
  onCopyVocal,
  onCopyTitle,
  onUploadVideo,
  onSyncVideoToCloud,
  onDownloadVideo,
  onRemoveVideo,
  onShareInstagram,
  onOpenPublish,
  onOpenEdit,
  onGenerateAiVariation,
  onDeleteOrArchive,
  onRestore,
  onPermanentDelete,
  onVoiceDownloaded,
  onNotify,
}: ScriptCardItemProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [generatingVo, setGeneratingVo] = useState(false);
  const [generatedVo, setGeneratedVo] = useState<GeneratedVoiceoverResult | null>(null);

  useEffect(() => {
    return () => {
      if (generatedVo?.url) {
        URL.revokeObjectURL(generatedVo.url);
      }
    };
  }, [generatedVo]);

  const handleGenerateAndDownloadVo = async () => {
    if (generatingVo) return;
    setGeneratingVo(true);
    try {
      const result = await generateAndDownloadTaskBillVoiceover(card.id, card.vocalScript);
      setGeneratedVo((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return result;
      });
      onVoiceDownloaded?.(card);
      onNotify?.(
        `Arlo voiceover generated & downloaded for #${String(card.index).padStart(3, '0')}!`,
        'success'
      );
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Failed to generate Arlo voiceover.',
        'error'
      );
    } finally {
      setGeneratingVo(false);
    }
  };
  const [sharingIg, setSharingIg] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);
  const [previewMissing, setPreviewMissing] = useState(false);

  const hasCloudVideo = Boolean(card.videoPublicUrl && card.videoPublicUrl.startsWith('http'));
  const hasVideo = Boolean(card.videoFileName || hasCloudVideo);
  const canPublish = hasVideo && metaConfigured;
  const bothCopied = Boolean(card.vocalCopied && card.titleCopied);
  const anyCopied = Boolean(card.vocalCopied || card.titleCopied);
  const voiceDone = Boolean(card.voiceDownloaded);
  const anyActiveHighlight = Boolean(anyCopied || voiceDone);

  // Clean up only blob: URLs when previewUrl changes or unmounts
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Reset cached preview if the attached video changes or is removed from another device
  useEffect(() => {
    setPreviewMissing(false);
    if (!hasVideo) {
      setShowPlayer(false);
      setPreviewUrl(null);
      return;
    }
    if (previewUrl && !previewUrl.startsWith('blob:') && card.videoPublicUrl && previewUrl !== card.videoPublicUrl) {
      setPreviewUrl(card.videoPublicUrl);
    }
  }, [hasVideo, card.videoPublicUrl, card.videoUploadedAt, previewUrl]);

  const handleTogglePreview = async () => {
    if (showPlayer) {
      setShowPlayer(false);
      return;
    }
    setPreviewMissing(false);
    if (!previewUrl) {
      setLoadingPreview(true);
      try {
        const record = await getVideoBlob(card.id);
        if (record?.blob) {
          setPreviewUrl(URL.createObjectURL(record.blob));
        } else if (hasCloudVideo && card.videoPublicUrl) {
          setPreviewUrl(card.videoPublicUrl);
        } else {
          setPreviewMissing(true);
        }
      } catch {
        if (hasCloudVideo && card.videoPublicUrl) {
          setPreviewUrl(card.videoPublicUrl);
        } else {
          setPreviewMissing(true);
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
    setPreviewMissing(false);
    try {
      await onUploadVideo(card, file);
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
      setPreviewUrl(URL.createObjectURL(file));
      setShowPlayer(true);
    } finally {
      setUploading(false);
    }
  };

  const handleSyncCloudClick = async () => {
    setSyncingCloud(true);
    try {
      await onSyncVideoToCloud(card);
    } finally {
      setSyncingCloud(false);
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
      className={`group relative w-full max-w-full min-w-0 overflow-hidden bg-white rounded-2xl transition-all duration-200 hover:-translate-y-0.5 flex flex-col ${
        bothCopied
          ? 'border-2 border-emerald-900 shadow-lg shadow-emerald-900/20'
          : anyActiveHighlight
          ? 'border-2 border-emerald-700 shadow-md shadow-emerald-700/15'
          : `border border-slate-200/90 shadow-sm hover:shadow-xl ${theme.cardHoverBorder}`
      }`}
    >
      {/* Stylish top accent ribbon — turns deep dark emerald on copy or voice download */}
      <div
        className={`h-2 w-full ${
          bothCopied
            ? 'bg-gradient-to-r from-emerald-950 via-emerald-800 to-teal-900'
            : anyActiveHighlight
            ? 'bg-gradient-to-r from-emerald-800 via-teal-700 to-emerald-900'
            : theme.cardTopBar
        }`}
      />

      <div className="p-3.5 sm:p-5 flex flex-col gap-3.5 sm:gap-4 flex-1 min-w-0">
        {/* Clean card metadata line + stylish utility icon controls */}
        <div className="flex items-start justify-between gap-2 min-w-0">
          <div className="flex items-center flex-wrap gap-x-1.5 sm:gap-x-2 gap-y-1 text-xs text-slate-500 min-w-0 flex-1">
            <span
              className={`font-mono font-extrabold tabular-nums text-[13px] ${
                anyActiveHighlight ? 'text-emerald-900' : theme.indexText
              }`}
            >
              #{String(card.index).padStart(3, '0')}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={`font-hindi font-semibold truncate ${
                anyActiveHighlight ? 'text-emerald-900' : theme.angleText
              }`}
            >
              {card.angle}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-medium">{card.wordCount} शब्द</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-medium">~{card.estimatedSeconds}s</span>
            {bothCopied && card.status === 'active' && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-900 text-white text-[10px] font-bold">
                <Check className="w-2.5 h-2.5" />
                2/2 Copied
              </span>
            )}
            {anyCopied && !bothCopied && card.status === 'active' && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-800 text-white text-[10px] font-bold">
                <Check className="w-2.5 h-2.5" />
                1/2 Copied
              </span>
            )}
            {voiceDone && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-900 text-white text-[10px] font-bold">
                <Check className="w-2.5 h-2.5" />
                Voice Done
              </span>
            )}
            {card.aiEnhanced && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-fuchsia-700 font-semibold">Fresh Mix</span>
              </>
            )}
            {hasCloudVideo && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 text-[10px] font-bold border border-sky-200">
                <Cloud className="w-2.5 h-2.5 shrink-0" />
                Cloud Synced
              </span>
            )}
            {hasVideo && !hasCloudVideo && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold border border-amber-200">
                Device Only
              </span>
            )}
            {!card.cloudinaryPublicId && card.cloudinaryDeletedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-800 font-semibold">Cloud Cleaned</span>
              </>
            )}
            {statusText && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-bold ${
                    card.status === 'deleted' ? 'text-rose-700' : 'text-emerald-900'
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
                  title="Undo and move back to Active Cards (resets copy state)"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer transition-colors whitespace-nowrap shadow-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Undo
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

        {/* Section 1: 30-Second Devanagari Hindi Vocal Script — DARK EMERALD WHEN COPIED (all accounts) */}
        <div
          className={`rounded-xl border-2 p-3.5 sm:p-4 transition-all duration-200 min-w-0 ${
            card.vocalCopied
              ? 'bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-950 border-emerald-950 shadow-md shadow-emerald-950/20'
              : `${theme.vocalTint} border`
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2.5 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold tracking-wide min-w-0 ${
                card.vocalCopied ? 'text-emerald-200' : theme.vocalLabel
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
              className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-extrabold rounded-lg cursor-pointer transition-all whitespace-nowrap shrink-0 active:scale-95 ${
                card.vocalCopied
                  ? 'bg-white text-emerald-950 border border-emerald-200 shadow-sm hover:bg-emerald-50'
                  : theme.vocalBtn
              }`}
            >
              {card.vocalCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0 text-emerald-700 stroke-[3]" />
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
              card.vocalCopied ? 'text-white' : 'text-slate-800'
            }`}
          >
            {card.vocalScript}
          </p>
        </div>

        {/* Section 1B: Arlo Deep Hindi Voiceover — Available on ALL cards across ALL accounts */}
        {(() => {
          const staticVo = getTaskBillVoiceover(card.id);
          const readyVo = staticVo
            ? {
                url: staticVo.url,
                fileName: staticVo.fileName,
                sizeBytes: staticVo.sizeBytes,
                format: 'mp3' as const,
              }
            : generatedVo;

          return (
            <div
              className={`rounded-xl border-2 p-3.5 flex flex-col gap-2.5 transition-all duration-200 min-w-0 ${
                voiceDone
                  ? 'bg-gradient-to-br from-slate-950 via-emerald-950 to-teal-950 border-emerald-950 shadow-md shadow-emerald-950/20'
                  : 'bg-blue-50/75 border-blue-200/90'
              }`}
            >
              <div className="flex items-center justify-between gap-2 min-w-0">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold min-w-0 ${
                    voiceDone ? 'text-emerald-300' : 'text-blue-900'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    Arlo Voiceover
                    {readyVo
                      ? ` · ${readyVo.format.toUpperCase()} (${Math.max(1, Math.round(readyVo.sizeBytes / 1024))} KB)`
                      : ' · Deep Hindi'}
                  </span>
                </span>
                {voiceDone && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-400/20 text-emerald-200 text-[10px] font-bold shrink-0">
                    <Check className="w-3 h-3 shrink-0" />
                    Downloaded
                  </span>
                )}
              </div>

              {readyVo ? (
                <a
                  href={readyVo.url}
                  download={readyVo.fileName}
                  onClick={() => onVoiceDownloaded?.(card)}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-3 text-xs sm:text-[13px] font-extrabold rounded-xl transition-all whitespace-nowrap active:scale-[0.98] shadow-sm ${
                    voiceDone
                      ? 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300'
                      : 'bg-blue-700 text-white hover:bg-blue-800'
                  }`}
                >
                  <Download className="w-4 h-4 shrink-0" />
                  {voiceDone
                    ? `Download Again (${readyVo.format.toUpperCase()})`
                    : `Download Voiceover (${readyVo.format.toUpperCase()})`}
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleGenerateAndDownloadVo()}
                  disabled={generatingVo}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-3 text-xs sm:text-[13px] font-extrabold rounded-xl cursor-pointer transition-all whitespace-nowrap active:scale-[0.98] shadow-sm disabled:opacity-65 ${
                    voiceDone
                      ? 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300'
                      : 'bg-blue-700 text-white hover:bg-blue-800'
                  }`}
                >
                  {generatingVo ? (
                    <>
                      <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                      Generating Voiceover...
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 shrink-0" />
                      Generate &amp; Download Voiceover
                    </>
                  )}
                </button>
              )}

              {readyVo && (
                <audio
                  controls
                  preload="none"
                  src={readyVo.url}
                  className="w-full h-9 rounded-lg"
                />
              )}
            </div>
          );
        })()}

        {/* Section 2: SEO Title + Exactly 2 Trending Hashtags — DARK SLATE-EMERALD WHEN COPIED (all accounts) */}
        <div
          className={`rounded-xl border-2 p-3.5 transition-all duration-200 min-w-0 ${
            card.titleCopied
              ? 'bg-gradient-to-br from-slate-950 via-emerald-950 to-teal-950 border-emerald-950 shadow-md shadow-emerald-950/20'
              : `${theme.titleTint} border`
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold tracking-wide min-w-0 ${
                card.titleCopied ? 'text-emerald-200' : theme.titleLabel
              }`}
            >
              <Type className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">SEO Title &amp; 2 Hashtags</span>
            </span>
            <button
              type="button"
              onClick={() => onCopyTitle(card)}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-extrabold rounded-lg cursor-pointer transition-all whitespace-nowrap shrink-0 active:scale-95 ${
                card.titleCopied
                  ? 'bg-white text-emerald-950 border border-emerald-200 shadow-sm hover:bg-emerald-50'
                  : theme.titleBtn
              }`}
            >
              {card.titleCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0 text-emerald-700 stroke-[3]" />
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
              card.titleCopied ? 'text-white' : 'text-slate-900'
            }`}
          >
            {card.title}{' '}
            <span
              className={`font-mono text-xs font-semibold break-all ${
                card.titleCopied ? 'text-emerald-300' : theme.hashtagText
              }`}
            >
              {card.hashtags[0]} {card.hashtags[1]}
            </span>
          </p>
        </div>

        {/* Video preview drawer (works from local IndexedDB OR synced Cloudinary HTTPS URL on Mobile!) */}
        {hasVideo && showPlayer && previewUrl && (
          <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-950 shadow-inner">
            <video
              src={previewUrl}
              controls
              playsInline
              preload="metadata"
              className="w-full max-h-64 object-contain bg-slate-950"
            />
            <button
              type="button"
              onClick={() => setShowPlayer(false)}
              aria-label="Hide video preview"
              className="absolute top-2 right-2 p-1.5 rounded-full bg-slate-900/80 text-white hover:bg-slate-900 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {hasVideo && showPlayer && !previewUrl && previewMissing && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-start justify-between gap-2">
            <span className="leading-relaxed">
              This video was saved on another device&apos;s local storage only. Add{' '}
              <strong>Cloudinary Cloud Name &amp; Upload Preset</strong> in Meta Settings and click{' '}
              <strong>Sync to Cloud</strong> on that device so it plays on mobile too.
            </span>
            <button
              type="button"
              onClick={() => setShowPlayer(false)}
              className="p-1 text-amber-800 hover:bg-amber-100 rounded cursor-pointer shrink-0"
              aria-label="Close message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Section 3: Video (Local + Cloud Sync) & Meta / Instagram Publishing Bar */}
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
              {uploading ? 'Uploading...' : hasVideo ? 'Replace Video' : 'Upload Video'}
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

                {!hasCloudVideo && cloudinaryConfigured && (
                  <button
                    type="button"
                    onClick={() => void handleSyncCloudClick()}
                    disabled={syncingCloud}
                    title="Upload local video to Cloudinary so it shows on mobile & all devices"
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs font-bold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    {syncingCloud ? (
                      <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                    ) : (
                      <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                    )}
                    {syncingCloud ? 'Syncing...' : 'Sync Cloud'}
                  </button>
                )}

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
                  title="Remove attached video from this card & Cloudinary"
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
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-1.5 text-xs font-bold text-white bg-gradient-to-r from-amber-500 via-pink-500 to-purple-600 hover:from-amber-600 hover:via-pink-600 hover:to-purple-700 rounded-lg shadow-sm shadow-pink-500/25 transition-all whitespace-nowrap cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed active:scale-95"
              >
                {sharingIg ? (
                  <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                ) : (
                  <Instagram className="w-3.5 h-3.5 shrink-0" />
                )}
                {sharingIg ? 'Publishing...' : instagramReady ? 'Post IG Reel' : 'Share to IG'}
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
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer active:scale-95 ${theme.publishBtn}`}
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
