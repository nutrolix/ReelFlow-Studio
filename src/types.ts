export type BrandId = string;

export interface MetaSettings {
  facebookPageId: string;
  instagramBusinessId: string;
  accessToken: string;
  publicVideoBaseUrl: string;
  cloudinaryCloudName: string;
  cloudinaryUploadPreset: string;
  cloudinaryApiKey: string;
  cloudinaryApiSecret: string;
  autoDeleteFromCloudinary: boolean;
  autoPublishEnabled: boolean;
  dailyPostTimeIst: string; // e.g., "10:00"
  targetPlatforms: 'both' | 'facebook' | 'instagram';
}

export interface BrandAccount {
  id: BrandId;
  name: string;
  website: string;
  description: string;
  targetAudience: string;
  keyPoints: string[];
  defaultHashtags: string[];
  accentColor: string;
  isDefault?: boolean;
  createdAt: number;
  metaSettings: MetaSettings;
}

export interface ScriptCard {
  id: string;
  accountId: BrandId;
  index: number; // 1 to 500
  angle: string;
  topic: string;
  vocalScript: string;
  title: string;
  hashtags: [string, string];
  wordCount: number;
  estimatedSeconds: number;
  vocalCopied: boolean;
  vocalCopiedAt?: number;
  titleCopied: boolean;
  titleCopiedAt?: number;
  voiceDownloaded?: boolean;
  voiceDownloadedAt?: number;
  status: 'active' | 'completed' | 'deleted';
  completedAt?: number;
  deletedAt?: number;
  videoFileName?: string;
  videoMimeType?: string;
  videoSizeBytes?: number;
  videoUploadedAt?: number;
  videoPublicUrl?: string;
  cloudinaryPublicId?: string;
  cloudinaryCloudName?: string;
  cloudinaryDeletedAt?: number;
  scheduledDate?: string;
  publishedAt?: number;
  publishedPlatforms?: string[];
  publishedPostIds?: Record<string, string>;
  aiEnhanced?: boolean;
}

export interface CardStatePatch {
  vocalScript?: string;
  title?: string;
  hashtags?: [string, string];
  wordCount?: number;
  estimatedSeconds?: number;
  vocalCopied?: boolean;
  vocalCopiedAt?: number;
  titleCopied?: boolean;
  titleCopiedAt?: number;
  voiceDownloaded?: boolean;
  voiceDownloadedAt?: number;
  status?: 'active' | 'completed' | 'deleted';
  completedAt?: number;
  deletedAt?: number;
  videoFileName?: string;
  videoMimeType?: string;
  videoSizeBytes?: number;
  videoUploadedAt?: number;
  videoPublicUrl?: string;
  cloudinaryPublicId?: string;
  cloudinaryCloudName?: string;
  cloudinaryDeletedAt?: number;
  scheduledDate?: string;
  publishedAt?: number;
  publishedPlatforms?: string[];
  publishedPostIds?: Record<string, string>;
  aiEnhanced?: boolean;
}

export type StoredCardOverrides = Record<string, Record<string, CardStatePatch>>;

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  accounts: BrandAccount[];
  overrides: StoredCardOverrides;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'info' | 'error';
  undoAction?: () => void;
  undoLabel?: string;
}

export interface MetaPublishResponse {
  success: boolean;
  results?: {
    facebook?: { id: string; status: string };
    instagram?: { id: string; status: string };
  };
  cloudinaryDeleted?: boolean;
  cloudinaryDeleteError?: string;
  errors?: string[];
  error?: string;
  details?: string;
}
