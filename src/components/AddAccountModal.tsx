import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { ACCOUNT_ACCENT_OPTIONS, DEFAULT_META_SETTINGS } from '../lib/brands';
import type { BrandAccount } from '../types';

interface AddAccountModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (account: BrandAccount) => void;
}

export function AddAccountModal({ open, onClose, onCreate }: AddAccountModalProps) {
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [description, setDescription] = useState('');
  const [targetAudience, setTargetAudience] = useState('');
  const [keyPointsText, setKeyPointsText] = useState('');
  const [accentColor, setAccentColor] = useState(ACCOUNT_ACCENT_OPTIONS[0]);
  const [facebookPageId, setFacebookPageId] = useState('');
  const [instagramBusinessId, setInstagramBusinessId] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Please enter a Brand Name.');
      return;
    }
    const cleanId =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') +
      '-' +
      Date.now().toString(36).slice(-4);

    const keyPoints = keyPointsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const safeTag = '#' + (cleanName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 22) || 'Brand');

    const newAccount: BrandAccount = {
      id: cleanId,
      name: cleanName,
      website: website.trim() || 'www.example.com',
      description: description.trim() || `${cleanName} provides high-value products and services.`,
      targetAudience: targetAudience.trim() || 'Indian consumers, creators, and business owners',
      keyPoints,
      defaultHashtags: [safeTag, '#ViralReelsIndia'],
      accentColor,
      createdAt: Date.now(),
      metaSettings: {
        ...DEFAULT_META_SETTINGS,
        facebookPageId: facebookPageId.trim(),
        instagramBusinessId: instagramBusinessId.trim(),
      },
    };

    onCreate(newAccount);
    setName('');
    setWebsite('');
    setDescription('');
    setTargetAudience('');
    setKeyPointsText('');
    setFacebookPageId('');
    setInstagramBusinessId('');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-account-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="add-account-title" className="text-lg font-semibold text-slate-900 font-display">
              Add New Brand Account
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically generates 500 unique Hindi reel script cards for this brand.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Brand Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError('');
                }}
                placeholder="e.g. ClinicFlow"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Website
              </label>
              <input
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="e.g. www.clinicflow.in"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Brand Description &amp; Core Offer
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Explain what the brand does, pricing, free trials, or guarantees..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Target Audience
            </label>
            <input
              type="text"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              placeholder="e.g. Dentists, clinic owners, patients in metro cities"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Key Features / USPs (one per line)
            </label>
            <textarea
              value={keyPointsText}
              onChange={(e) => setKeyPointsText(e.target.value)}
              rows={3}
              placeholder={'Free appointment reminders on WhatsApp\nInstant digital prescriptions\nZero setup fee for clinics'}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Facebook Page ID (optional)
              </label>
              <input
                type="text"
                value={facebookPageId}
                onChange={(e) => setFacebookPageId(e.target.value)}
                placeholder="Numeric Page ID"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Instagram Business ID (optional)
              </label>
              <input
                type="text"
                value={instagramBusinessId}
                onChange={(e) => setInstagramBusinessId(e.target.value)}
                placeholder="Numeric IG Account ID"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-2">Tab Accent Color</span>
            <div className="flex items-center gap-2.5 flex-wrap">
              {ACCOUNT_ACCENT_OPTIONS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAccentColor(hex)}
                  aria-label={`Select color ${hex}`}
                  className={`w-7 h-7 rounded-lg cursor-pointer transition-transform ${
                    accentColor === hex ? 'ring-2 ring-offset-2 ring-slate-900 scale-105' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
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
              Create Brand &amp; 500 Cards
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
