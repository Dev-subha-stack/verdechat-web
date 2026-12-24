import type { Timestamp } from 'firebase/firestore';

export function formatTimeShort(ts?: Timestamp | null): string {
  if (!ts) return '';
  const date = ts.toDate();
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatChatTimestamp(ts?: Timestamp | null): string {
  if (!ts) return '';
  const date = ts.toDate();
  const now = new Date();
  const diffDays = Math.floor(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) /
      86_400_000,
  );
  if (diffDays === 0) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return date.toLocaleDateString([], { weekday: 'short' });
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatDateDivider(ts?: Timestamp | null): string {
  if (!ts) return 'Today';
  const date = ts.toDate();
  const now = new Date();
  const diffDays = Math.floor(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) /
      86_400_000,
  );
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

export function formatRelativeTime(ts?: Timestamp | null): string {
  if (!ts) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts.toDate().getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return ts.toDate().toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function getInitials(name?: string | null): string {
  const clean = (name || '').trim();
  if (!clean) return 'V';
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AVATAR_BG_COLORS = [
  '#0F766E',
  '#0369A1',
  '#6D28D9',
  '#BE123C',
  '#B45309',
  '#1D4ED8',
  '#047857',
  '#4338CA',
  '#0E7490',
  '#9333EA',
];

export function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_BG_COLORS[Math.abs(hash) % AVATAR_BG_COLORS.length];
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension: number,
  maxCharLength: number,
): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Invalid image file'));
    image.src = dataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.84;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > maxCharLength && quality > 0.32) {
    quality -= 0.1;
    result = canvas.toDataURL('image/jpeg', quality);
  }
  if (result.length > maxCharLength) {
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(1, Math.round(width * 0.65));
    smallCanvas.height = Math.max(1, Math.round(height * 0.65));
    const sCtx = smallCanvas.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
      result = smallCanvas.toDataURL('image/jpeg', 0.65);
    }
  }
  if (result.length > maxCharLength) {
    throw new Error('Image is still too large after compression. Please choose a smaller image.');
  }
  return result;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not encode media'));
    reader.readAsDataURL(blob);
  });
}

export function formatStatusTime(ts?: Timestamp | null): string {
  if (!ts) return 'Just now';
  const date = ts.toDate();
  const diffMs = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(diffMs / 60_000);
  if (diffMs < 60_000) return 'Just now';
  if (minutes === 1) return '1 minute ago';
  if (minutes < 60) return `${minutes} minutes ago`;
  const now = new Date();
  const sameDay =
    now.getFullYear() === date.getFullYear() &&
    now.getMonth() === date.getMonth() &&
    now.getDate() === date.getDate();
  const formattedTime = date
    .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    .toLowerCase();
  return sameDay ? formattedTime : `Yesterday, ${formattedTime}`;
}

export async function compressImageBlobForUpload(
  file: Blob,
  isHd: boolean,
  fileName = 'photo.jpg',
): Promise<{ blob: Blob; mimeType: string; fileName: string; compressed: boolean }> {
  const mime = (file.type || 'image/jpeg').toLowerCase();
  if (mime === 'image/gif') {
    return { blob: file, mimeType: 'image/gif', fileName: fileName || 'image.gif', compressed: false };
  }
  const maxDim = isHd ? 3840 : 1600;
  const quality = isHd ? 0.92 : 0.78;
  const softByteCap = isHd ? 3_500_000 : 420_000;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not decode image file'));
      image.src = objectUrl;
    });
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (srcW <= 0 || srcH <= 0) {
      return { blob: file, mimeType: mime, fileName, compressed: false };
    }
    if (Math.max(srcW, srcH) <= maxDim && file.size <= softByteCap) {
      return { blob: file, mimeType: mime, fileName, compressed: false };
    }
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { blob: file, mimeType: mime, fileName, compressed: false };
    }
    ctx.drawImage(img, 0, 0, width, height);
    const outBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality),
    );
    if (outBlob && outBlob.size > 0 && outBlob.size < file.size) {
      const jpgName = fileName.replace(/\.[^.]+$/, '') + '.jpg';
      return { blob: outBlob, mimeType: 'image/jpeg', fileName: jpgName, compressed: true };
    }
    return { blob: file, mimeType: mime, fileName, compressed: false };
  } catch {
    return { blob: file, mimeType: mime, fileName, compressed: false };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function isSameDay(a?: Timestamp | null, b?: Timestamp | null): boolean {
  if (!a || !b) return false;
  const da = a.toDate();
  const db = b.toDate();
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}
