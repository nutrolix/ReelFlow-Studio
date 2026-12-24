import type { MetaSettings } from '../types';

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  cloudName: string;
  bytes: number;
}

export function canUploadToCloudinary(meta: MetaSettings): boolean {
  return Boolean(meta.cloudinaryCloudName?.trim() && meta.cloudinaryUploadPreset?.trim());
}

export function canDeleteFromCloudinary(meta: MetaSettings): boolean {
  return Boolean(
    meta.cloudinaryCloudName?.trim() &&
      meta.cloudinaryApiKey?.trim() &&
      meta.cloudinaryApiSecret?.trim()
  );
}

export async function uploadVideoToCloudinary(params: {
  blob: Blob;
  fileName: string;
  cloudName: string;
  uploadPreset: string;
  folder?: string;
}): Promise<CloudinaryUploadResult> {
  const cloudName = params.cloudName.trim();
  const uploadPreset = params.uploadPreset.trim();
  if (!cloudName || !uploadPreset) {
    throw new Error('Cloudinary Cloud Name and Unsigned Upload Preset are required.');
  }

  const formData = new FormData();
  formData.append('file', params.blob, params.fileName);
  formData.append('upload_preset', uploadPreset);
  if (params.folder) {
    const safeFolder = params.folder.replace(/[^a-zA-Z0-9/_-]/g, '-').slice(0, 60);
    formData.append('folder', safeFolder);
  }

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/video/upload`,
    {
      method: 'POST',
      body: formData,
    }
  );

  const data = (await res.json()) as {
    secure_url?: string;
    public_id?: string;
    bytes?: number;
    error?: { message?: string };
  };

  if (!res.ok || !data.secure_url || !data.public_id) {
    throw new Error(data.error?.message || 'Cloudinary video upload failed.');
  }

  return {
    secureUrl: data.secure_url,
    publicId: data.public_id,
    cloudName,
    bytes: data.bytes || params.blob.size,
  };
}

export async function deleteVideoFromCloudinary(params: {
  cloudName?: string;
  apiKey?: string;
  apiSecret?: string;
  publicId: string;
}): Promise<{ success: boolean; result?: string; error?: string }> {
  const res = await fetch('/api/cloudinary/delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cloudName: params.cloudName?.trim() || '',
      apiKey: params.apiKey?.trim() || '',
      apiSecret: params.apiSecret?.trim() || '',
      publicId: params.publicId.trim(),
    }),
  });
  const data = (await res.json()) as { success?: boolean; result?: string; error?: string };
  if (!res.ok || !data.success) {
    return {
      success: false,
      error: data.error || 'Failed to delete video from Cloudinary.',
    };
  }
  return { success: true, result: data.result };
}
