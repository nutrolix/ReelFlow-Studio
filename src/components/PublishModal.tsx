import { useState, useEffect, type FormEvent } from 'react';
import { X, Send, UploadCloud, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { getVideoBlob } from '../lib/videoDb';
import type { BrandAccount, MetaPublishResponse, ScriptCard } from '../types';

interface PublishModalProps {
  card: ScriptCard | null;
  account: BrandAccount | null;
  onClose: () => void;
  onOpenMetaSettings: () => void;
  onPublished: (cardId: string, payload: { publicUrl: string; platforms: string[]; postIds: Record<string, string> }) => void;
}

export function PublishModal({
  card,
  account,
  onClose,
  onOpenMetaSettings,
  onPublished,
}: PublishModalProps) {
  const [videoUrl, setVideoUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [platforms, setPlatforms] = useState<'both' | 'facebook' | 'instagram'>('both');
  const [submitting, setSubmitting] = useState(false);
  const [uploadingCloud, setUploadingCloud] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<MetaPublishResponse | null>(null);

  useEffect(() => {
    if (card && account) {
      const baseSuggestion =
        card.videoPublicUrl ||
        (account.metaSettings.publicVideoBaseUrl && card.videoFileName
          ? `${account.metaSettings.publicVideoBaseUrl}/${encodeURIComponent(card.videoFileName)}`
          : '');
      setVideoUrl(baseSuggestion);
      setCaption(`${card.title} ${card.hashtags[0]} ${card.hashtags[1]}`.trim());
      setPlatforms(account.metaSettings.targetPlatforms || 'both');
      setError('');
      setResult(null);
    }
  }, [card, account]);

  if (!card || !account) return null;

  const { facebookPageId, instagramBusinessId, accessToken, cloudinaryCloudName, cloudinaryUploadPreset } =
    account.metaSettings;
  const hasCredentials = Boolean(accessToken && (facebookPageId || instagramBusinessId));
  const hasCloudinary = Boolean(cloudinaryCloudName && cloudinaryUploadPreset);

  const handleUploadToCloudinary = async () => {
    if (!hasCloudinary) return;
    setUploadingCloud(true);
    setError('');
    try {
      const record = await getVideoBlob(card.id);
      if (!record?.blob) {
        throw new Error('No local video blob found for this card in IndexedDB.');
      }
      const formData = new FormData();
      formData.append('file', record.blob, record.fileName || `${card.id}.mp4`);
      formData.append('upload_preset', cloudinaryUploadPreset);

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudinaryCloudName)}/video/upload`,
        { method: 'POST', body: formData }
      );
      const data = (await res.json()) as { secure_url?: string; error?: { message?: string } };
      if (!res.ok || !data.secure_url) {
        throw new Error(data.error?.message || 'Cloudinary upload failed.');
      }
      setVideoUrl(data.secure_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload video to Cloudinary.');
    } finally {
      setUploadingCloud(false);
    }
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (!hasCredentials) {
      setError('Save your Meta Page/IG ID and Long-Lived Access Token in Meta Settings first.');
      return;
    }
    if (!videoUrl.trim()) {
      setError('Enter a public HTTPS video URL or upload to Cloudinary first.');
      return;
    }

    setSubmitting(true);
    setError('');
    setResult(null);

    try {
      const res = await fetch('/api/meta/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facebookPageId,
          instagramBusinessId,
          accessToken,
          videoUrl: videoUrl.trim(),
          caption: caption.trim(),
          platforms,
        }),
      });
      const data = (await res.json()) as MetaPublishResponse;
      if (!res.ok || !data.success) {
        setError(data.error || 'Publishing failed. Verify your Meta token and video URL.');
        setResult(data);
        return;
      }

      setResult(data);
      const publishedPlatforms: string[] = [];
      const postIds: Record<string, string> = {};
      if (data.results?.facebook) {
        publishedPlatforms.push('Facebook');
        postIds.facebook = data.results.facebook.id;
      }
      if (data.results?.instagram) {
        publishedPlatforms.push('Instagram');
        postIds.instagram = data.results.instagram.id;
      }
      onPublished(card.id, {
        publicUrl: videoUrl.trim(),
        platforms: publishedPlatforms,
        postIds,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error calling Meta publish route.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="publish-modal-title" className="text-lg font-semibold text-slate-900 font-display">
              Publish Reel #{String(card.index).padStart(3, '0')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Official Meta Graph API v21.0 publishing for {account.name}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close publish modal"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handlePublish} className="overflow-y-auto px-6 py-5 space-y-4">
          {!hasCredentials && (
            <div className="flex items-start justify-between gap-3 px-3.5 py-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <span>Meta credentials are not configured yet for {account.name}.</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMetaSettings();
                }}
                className="font-semibold underline underline-offset-2 whitespace-nowrap cursor-pointer"
              >
                Open Settings
              </button>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-snug">{error}</span>
            </div>
          )}

          {result?.success && (
            <div className="px-3.5 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Reel submitted successfully via Meta Graph API v21.0
              </div>
              {result.results?.facebook && (
                <p className="font-mono text-[11px]">
                  Facebook Reel ({result.results.facebook.status}): {result.results.facebook.id}
                </p>
              )}
              {result.results?.instagram && (
                <p className="font-mono text-[11px]">
                  Instagram Reel ({result.results.instagram.status}): {result.results.instagram.id}
                </p>
              )}
              {result.errors && result.errors.length > 0 && (
                <p className="text-amber-800 mt-1">{result.errors.join(' | ')}</p>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-700">
                Public HTTPS Video URL
              </label>
              {hasCloudinary && card.videoFileName && (
                <button
                  type="button"
                  onClick={() => void handleUploadToCloudinary()}
                  disabled={uploadingCloud}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer disabled:opacity-50"
                >
                  {uploadingCloud ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UploadCloud className="w-3.5 h-3.5" />
                  )}
                  {uploadingCloud ? 'Uploading to Cloudinary...' : 'Upload local video to Cloudinary'}
                </button>
              )}
            </div>
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://res.cloudinary.com/.../video.mp4"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              required
            />
            {!hasCloudinary && (
              <p className="text-[11px] text-slate-500 mt-1">
                Tip: Add a free unsigned Cloudinary preset in Meta Settings to auto-upload local IndexedDB videos.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Target Platforms
            </label>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['both', 'facebook', 'instagram'] as const).map((plat) => (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setPlatforms(plat)}
                  className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                    platforms === plat
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {plat === 'both' ? 'FB & IG Reels' : plat === 'facebook' ? 'Facebook Only' : 'Instagram Only'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Reel Caption
            </label>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 resize-none"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting || !hasCredentials}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {submitting ? 'Publishing...' : 'Publish Now'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
