import { useState, useEffect, type FormEvent } from 'react';
import {
  X,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Clock,
  CheckCircle2,
  Cloud,
  RefreshCw,
} from 'lucide-react';
import type { BrandAccount, MetaSettings, ScriptCard } from '../types';

interface MetaSettingsModalProps {
  account: BrandAccount | null;
  readyCloudCards: ScriptCard[];
  onClose: () => void;
  onSave: (accountId: string, settings: MetaSettings) => void;
  onSyncQueue: (account: BrandAccount, settings: MetaSettings) => Promise<void>;
}

export function MetaSettingsModal({
  account,
  readyCloudCards,
  onClose,
  onSave,
  onSyncQueue,
}: MetaSettingsModalProps) {
  const [form, setForm] = useState<MetaSettings | null>(null);
  const [showToken, setShowToken] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [cronStatus, setCronStatus] = useState<string | null>(null);
  const [checkingCron, setCheckingCron] = useState(false);
  const [syncingQueue, setSyncingQueue] = useState(false);

  useEffect(() => {
    if (account) {
      setForm({
        ...account.metaSettings,
        autoDeleteFromCloudinary: account.metaSettings.autoDeleteFromCloudinary !== false,
      });
      setShowToken(false);
      setShowSecret(false);
      setCronStatus(null);
    }
  }, [account]);

  if (!account || !form) return null;

  const cleanSettings = (): MetaSettings => ({
    ...form,
    facebookPageId: form.facebookPageId.trim(),
    instagramBusinessId: form.instagramBusinessId.trim(),
    accessToken: form.accessToken.trim(),
    publicVideoBaseUrl: form.publicVideoBaseUrl.trim().replace(/\/+$/, ''),
    cloudinaryCloudName: form.cloudinaryCloudName.trim(),
    cloudinaryUploadPreset: form.cloudinaryUploadPreset.trim(),
    cloudinaryApiKey: form.cloudinaryApiKey.trim(),
    cloudinaryApiSecret: form.cloudinaryApiSecret.trim(),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave(account.id, cleanSettings());
    onClose();
  };

  const handleSyncClick = async () => {
    setSyncingQueue(true);
    setCronStatus(null);
    try {
      const cleaned = cleanSettings();
      onSave(account.id, cleaned);
      await onSyncQueue(account, cleaned);
      setCronStatus(`Synced ${readyCloudCards.length} ready video(s) for ${account.name}.`);
    } catch (err) {
      setCronStatus(err instanceof Error ? err.message : 'Queue sync failed.');
    } finally {
      setSyncingQueue(false);
    }
  };

  const handleCheckCron = async () => {
    setCheckingCron(true);
    setCronStatus(null);
    try {
      const res = await fetch('/api/queue/status');
      const data = (await res.json()) as {
        ok?: boolean;
        accounts?: Array<{ accountName: string; queuedCount: number; autoPublishEnabled: boolean }>;
      };
      if (data.ok && data.accounts && data.accounts.length > 0) {
        const summary = data.accounts
          .map(
            (a) =>
              `${a.accountName}: ${a.queuedCount} queued (${a.autoPublishEnabled ? 'ON' : 'OFF'})`
          )
          .join(' · ');
        setCronStatus(summary);
      } else {
        setCronStatus('Queue empty. Sync at least one brand account to enable daily auto-post.');
      }
    } catch {
      setCronStatus('Could not check /api/queue/status.');
    } finally {
      setCheckingCron(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meta-settings-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="meta-settings-title" className="text-lg font-semibold text-slate-900 font-display">
              Meta &amp; Cloudinary Auto-Post — {account.name}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Separate Meta Page, Instagram account &amp; Cloudinary auto-cleanup strictly for {account.name}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Meta settings"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
          {/* Brand's own Meta credentials */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              1. {account.name} Meta Credentials (Graph API v21.0)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Facebook Page ID
                </label>
                <input
                  type="text"
                  value={form.facebookPageId}
                  onChange={(e) => setForm({ ...form, facebookPageId: e.target.value })}
                  placeholder="e.g. 102938475612345"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Instagram Business Account ID
                </label>
                <input
                  type="text"
                  value={form.instagramBusinessId}
                  onChange={(e) => setForm({ ...form, instagramBusinessId: e.target.value })}
                  placeholder="e.g. 17841400123456789"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Meta Long-Lived Access Token (for {account.name})
              </label>
              <div className="relative">
                <input
                  type={showToken ? 'text' : 'password'}
                  value={form.accessToken}
                  onChange={(e) => setForm({ ...form, accessToken: e.target.value })}
                  placeholder="EAABsbCS1iHg..."
                  className="w-full pl-3 pr-10 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label={showToken ? 'Hide token' : 'Show token'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Per-account Cloudinary storage & auto-delete */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Cloud className="w-4 h-4 text-blue-600" />
                2. Cloudinary Video Storage &amp; Auto-Delete
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Videos auto-upload here when attached to a card. Add API Key &amp; Secret so videos auto-delete when published or moved to Completed / Deleted.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Cloudinary Cloud Name
                </label>
                <input
                  type="text"
                  value={form.cloudinaryCloudName}
                  onChange={(e) => setForm({ ...form, cloudinaryCloudName: e.target.value })}
                  placeholder="e.g. demo-cloud"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Unsigned Upload Preset
                </label>
                <input
                  type="text"
                  value={form.cloudinaryUploadPreset}
                  onChange={(e) => setForm({ ...form, cloudinaryUploadPreset: e.target.value })}
                  placeholder="e.g. reels_unsigned"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Cloudinary API Key (for auto-delete)
                </label>
                <input
                  type="text"
                  value={form.cloudinaryApiKey}
                  onChange={(e) => setForm({ ...form, cloudinaryApiKey: e.target.value })}
                  placeholder="e.g. 123456789012345"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Cloudinary API Secret (for auto-delete)
                </label>
                <div className="relative">
                  <input
                    type={showSecret ? 'text' : 'password'}
                    value={form.cloudinaryApiSecret}
                    onChange={(e) => setForm({ ...form, cloudinaryApiSecret: e.target.value })}
                    placeholder="API Secret"
                    className="w-full pl-3 pr-10 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((v) => !v)}
                    aria-label={showSecret ? 'Hide secret' : 'Show secret'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl bg-emerald-50/70 border border-emerald-200 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-emerald-900">
                  Auto-delete from Cloudinary after Publish or Completed / Deleted
                </div>
                <div className="text-[11px] text-emerald-800/80">
                  Frees your Cloudinary storage automatically right after posting or archiving a card.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form.autoDeleteFromCloudinary}
                onClick={() =>
                  setForm({ ...form, autoDeleteFromCloudinary: !form.autoDeleteFromCloudinary })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                  form.autoDeleteFromCloudinary ? 'bg-emerald-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                    form.autoDeleteFromCloudinary ? 'translate-x-5.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Daily Auto-Publish & Multi-Account Queue Sync */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-slate-500" />
                  3. Daily Auto-Publish Queue ({readyCloudCards.length} cloud videos ready)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Each brand posts its own next queued video daily via <code className="font-mono">/api/cron/daily-publish</code> and deletes it from Cloudinary after success.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form.autoPublishEnabled}
                onClick={() => setForm({ ...form, autoPublishEnabled: !form.autoPublishEnabled })}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                  form.autoPublishEnabled ? 'bg-blue-600' : 'bg-slate-200'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                    form.autoPublishEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Preferred Daily Time (IST)
                </label>
                <input
                  type="time"
                  value={form.dailyPostTimeIst}
                  onChange={(e) => setForm({ ...form, dailyPostTimeIst: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                />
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
                      onClick={() => setForm({ ...form, targetPlatforms: plat })}
                      className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap transition-colors ${
                        form.targetPlatforms === plat
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {plat === 'both' ? 'Both' : plat === 'facebook' ? 'FB' : 'IG'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleSyncClick()}
                  disabled={syncingQueue}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingQueue ? 'animate-spin' : ''}`} />
                  {syncingQueue ? 'Syncing...' : `Sync ${account.name} Queue`}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCheckCron()}
                  disabled={checkingCron}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 cursor-pointer disabled:opacity-50"
                >
                  {checkingCron ? 'Checking...' : 'View all brand queues'}
                </button>
              </div>
              {cronStatus && (
                <span className="text-xs text-slate-600 leading-snug max-w-full">{cronStatus}</span>
              )}
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-800 bg-slate-50 hover:bg-slate-100 cursor-pointer transition-colors"
            >
              <span>Setup guide: Free Meta &amp; Cloudinary credentials</span>
              {showGuide ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>
            {showGuide && (
              <div className="px-4 py-3.5 text-xs text-slate-600 space-y-2 leading-relaxed bg-white border-t border-slate-200">
                <p>
                  <strong>Cloudinary (free 25 GB):</strong> Go to{' '}
                  <a
                    href="https://cloudinary.com"
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-700 underline inline-flex items-center gap-0.5"
                  >
                    cloudinary.com <ExternalLink className="w-3 h-3" />
                  </a>
                  , copy your <strong>Cloud Name</strong>, <strong>API Key</strong>, and{' '}
                  <strong>API Secret</strong> from Dashboard. Create an{' '}
                  <strong>Unsigned Upload Preset</strong> under Settings → Upload → Upload presets.
                </p>
                <p>
                  <strong>Meta (per brand):</strong> Open{' '}
                  <a
                    href="https://developers.facebook.com/tools/explorer"
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-700 underline inline-flex items-center gap-0.5"
                  >
                    Graph API Explorer <ExternalLink className="w-3 h-3" />
                  </a>{' '}
                  with permissions <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">pages_manage_posts</code>,{' '}
                  <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">pages_read_engagement</code>,{' '}
                  <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">instagram_basic</code>, and{' '}
                  <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">instagram_content_publish</code>.
                </p>
                <p>
                  <strong>Auto-Delete:</strong> Keep <strong>Auto-delete from Cloudinary</strong> ON.
                  As soon as a video publishes successfully OR its card moves to Completed / Deleted,
                  the server calls Cloudinary&apos;s signed Destroy API to erase it permanently.
                </p>
              </div>
            )}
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
              className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
