import { useState, useEffect, type FormEvent } from 'react';
import { X, Eye, EyeOff, ChevronDown, ChevronUp, ExternalLink, Clock, CheckCircle2 } from 'lucide-react';
import type { BrandAccount, MetaSettings } from '../types';

interface MetaSettingsModalProps {
  account: BrandAccount | null;
  onClose: () => void;
  onSave: (accountId: string, settings: MetaSettings) => void;
}

export function MetaSettingsModal({ account, onClose, onSave }: MetaSettingsModalProps) {
  const [form, setForm] = useState<MetaSettings | null>(null);
  const [showToken, setShowToken] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [cronStatus, setCronStatus] = useState<string | null>(null);
  const [checkingCron, setCheckingCron] = useState(false);

  useEffect(() => {
    if (account) {
      setForm({ ...account.metaSettings });
      setShowToken(false);
      setCronStatus(null);
    }
  }, [account]);

  if (!account || !form) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave(account.id, {
      ...form,
      facebookPageId: form.facebookPageId.trim(),
      instagramBusinessId: form.instagramBusinessId.trim(),
      accessToken: form.accessToken.trim(),
      publicVideoBaseUrl: form.publicVideoBaseUrl.trim().replace(/\/+$/, ''),
      cloudinaryCloudName: form.cloudinaryCloudName.trim(),
      cloudinaryUploadPreset: form.cloudinaryUploadPreset.trim(),
    });
    onClose();
  };

  const handleCheckCron = async () => {
    setCheckingCron(true);
    setCronStatus(null);
    try {
      const res = await fetch('/api/cron/daily-publish');
      const data = (await res.json()) as { message?: string; error?: string; success?: boolean };
      if (data.success) {
        setCronStatus('Cron route succeeded and published the configured daily Reel.');
      } else {
        setCronStatus(data.message || data.error || 'Cron endpoint reachable.');
      }
    } catch {
      setCronStatus('Could not reach /api/cron/daily-publish.');
    } finally {
      setCheckingCron(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meta-settings-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="meta-settings-title" className="text-lg font-semibold text-slate-900 font-display">
              Meta Business Suite &amp; Auto-Post — {account.name}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Graph API v21.0 publishing for Facebook Reels &amp; Instagram Reels. Stored locally in your browser.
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
              Meta Long-Lived Access Token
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
            <p className="text-[11px] text-slate-500 mt-1">
              Kept in this browser&apos;s local storage and forwarded only when publishing via <code className="font-mono">/api/meta/publish</code>.
            </p>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Public Video Host (Required by Meta Graph API)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Meta pulls Reels from a public HTTPS URL. Configure a free unsigned Cloudinary upload preset to auto-upload local videos when publishing, or set a base URL.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Cloudinary Cloud Name (optional)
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
                  Unsigned Upload Preset (optional)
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

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Public Video Base URL (optional fallback)
              </label>
              <input
                type="url"
                value={form.publicVideoBaseUrl}
                onChange={(e) => setForm({ ...form, publicVideoBaseUrl: e.target.value })}
                placeholder="https://videos.yourbrand.com"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-slate-500" />
                  Daily Auto-Publish Schedule
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Paired with <code className="font-mono">vercel.json</code> cron (<code className="font-mono">0 4 * * *</code> = 9:30 AM IST daily).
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
                      className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer whitespace-nowrap transition-colors ${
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

            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => void handleCheckCron()}
                disabled={checkingCron}
                className="text-xs font-medium text-blue-700 hover:text-blue-800 underline underline-offset-2 cursor-pointer disabled:opacity-50"
              >
                {checkingCron ? 'Checking cron endpoint...' : 'Test daily cron endpoint'}
              </button>
              {cronStatus && (
                <span className="text-xs text-slate-600 text-right max-w-sm leading-snug">
                  {cronStatus}
                </span>
              )}
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-800 bg-slate-50 hover:bg-slate-100 cursor-pointer transition-colors"
            >
              <span>How to get free Meta Graph API v21.0 credentials</span>
              {showGuide ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
            </button>
            {showGuide && (
              <div className="px-4 py-3.5 text-xs text-slate-600 space-y-2 leading-relaxed bg-white border-t border-slate-200">
                <p>
                  1. Open <a href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer" className="text-blue-700 underline inline-flex items-center gap-0.5">developers.facebook.com/apps <ExternalLink className="w-3 h-3" /></a> and create a free <strong>Business</strong> app.
                </p>
                <p>
                  2. Add <strong>Instagram Graph API</strong> and <strong>Facebook Login</strong> products, then link your Facebook Page and Instagram Business account.
                </p>
                <p>
                  3. Open <strong>Graph API Explorer</strong>, request permissions: <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">pages_show_list</code>, <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">pages_read_engagement</code>, <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">pages_manage_posts</code>, <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">instagram_basic</code>, and <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">instagram_content_publish</code>.
                </p>
                <p>
                  4. Exchange the short-lived user token for a <strong>60-day Long-Lived Token</strong> using the Access Token Debugger, and copy your numeric Page ID (<code className="font-mono">/me/accounts</code>) and IG Business ID (<code className="font-mono">/{'{page-id}'}?fields=instagram_business_account</code>).
                </p>
                <p>
                  5. For unattended daily Vercel Cron runs, set <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">META_ACCESS_TOKEN</code>, <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">META_PAGE_ID</code>, <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">META_IG_BUSINESS_ID</code>, <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">META_DEFAULT_VIDEO_URL</code>, and <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">CRON_SECRET</code> in your project environment variables.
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
              Save Meta Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
