// Client-side salted SHA-256 helpers and local preference storage
// mirroring PreferencesManager.kt from VerdeChat Android.

const KEYS = {
  lockedChatIds: 'verdechat_locked_chat_ids',
  hideLockedChats: 'verdechat_hide_locked_chats',
  secretCodeHash: 'verdechat_locked_secret_code_hash',
  appLockPinHash: 'verdechat_app_lock_pin_hash',
  chatWallpapers: 'verdechat_chat_wallpapers',
  wallpaperDim: 'verdechat_wallpaper_dim',
  customWallpaper: 'verdechat_custom_wallpaper',
} as const;

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashSecretCode(code: string): Promise<string> {
  const normalized = code.trim().toLowerCase();
  if (!normalized) return '';
  return sha256Hex(`verdechat_secret_v1:${normalized}`);
}

export async function verifySecretCode(code: string, storedHash: string | null): Promise<boolean> {
  if (!storedHash) return false;
  const candidate = await hashSecretCode(code);
  return candidate.length > 0 && candidate === storedHash;
}

export async function hashPin(pin: string): Promise<string> {
  const normalized = pin.replace(/\D/g, '').slice(0, 8);
  if (normalized.length < 4) return '';
  return sha256Hex(`verdechat_pin_v1:${normalized}`);
}

export async function verifyPin(pin: string, storedHash: string | null): Promise<boolean> {
  if (!storedHash) return false;
  const candidate = await hashPin(pin);
  return candidate.length > 0 && candidate === storedHash;
}

export function loadLockedChatIds(): string[] {
  try {
    const raw = localStorage.getItem(KEYS.lockedChatIds);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function saveLockedChatIds(ids: string[]): void {
  try {
    localStorage.setItem(KEYS.lockedChatIds, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore storage errors
  }
}

export function loadHideLockedChats(): boolean {
  try {
    return localStorage.getItem(KEYS.hideLockedChats) === 'true';
  } catch {
    return false;
  }
}

export function saveHideLockedChats(hidden: boolean): void {
  try {
    localStorage.setItem(KEYS.hideLockedChats, hidden ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function loadSecretCodeHash(): string | null {
  try {
    return localStorage.getItem(KEYS.secretCodeHash) || null;
  } catch {
    return null;
  }
}

export function saveSecretCodeHash(hash: string | null): void {
  try {
    if (hash) localStorage.setItem(KEYS.secretCodeHash, hash);
    else localStorage.removeItem(KEYS.secretCodeHash);
  } catch {
    // ignore storage errors
  }
}

export function loadAppLockPinHash(): string | null {
  try {
    return localStorage.getItem(KEYS.appLockPinHash) || null;
  } catch {
    return null;
  }
}

export function saveAppLockPinHash(hash: string | null): void {
  try {
    if (hash) localStorage.setItem(KEYS.appLockPinHash, hash);
    else localStorage.removeItem(KEYS.appLockPinHash);
  } catch {
    // ignore storage errors
  }
}

export function loadChatWallpapers(): Record<string, string> {
  try {
    const raw = localStorage.getItem(KEYS.chatWallpapers);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function saveChatWallpapers(map: Record<string, string>): void {
  try {
    localStorage.setItem(KEYS.chatWallpapers, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function loadWallpaperDim(): number {
  try {
    const raw = Number.parseFloat(localStorage.getItem(KEYS.wallpaperDim) || '0');
    if (Number.isNaN(raw)) return 0;
    return Math.max(0, Math.min(0.7, raw));
  } catch {
    return 0;
  }
}

export function saveWallpaperDim(dim: number): void {
  try {
    localStorage.setItem(KEYS.wallpaperDim, String(Math.max(0, Math.min(0.7, dim))));
  } catch {
    // ignore storage errors
  }
}

export function loadCustomWallpaper(): string | null {
  try {
    return localStorage.getItem(KEYS.customWallpaper) || null;
  } catch {
    return null;
  }
}

export function saveCustomWallpaper(url: string | null): void {
  try {
    if (url) localStorage.setItem(KEYS.customWallpaper, url);
    else localStorage.removeItem(KEYS.customWallpaper);
  } catch {
    // ignore storage quota errors
  }
}

export function loadChatOrder(uid: string): string[] {
  if (!uid) return [];
  try {
    const raw = localStorage.getItem(`verdechat_chat_order_${uid}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function saveChatOrder(uid: string, orderedChatIds: string[]): void {
  if (!uid) return;
  try {
    const clean = Array.from(new Set(orderedChatIds.filter((id) => typeof id === 'string' && id)));
    if (clean.length === 0) localStorage.removeItem(`verdechat_chat_order_${uid}`);
    else localStorage.setItem(`verdechat_chat_order_${uid}`, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
}

