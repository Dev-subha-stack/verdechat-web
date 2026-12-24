import type { Timestamp } from 'firebase/firestore';

export type ChatType = 'DIRECT' | 'GROUP' | 'COMMUNITY';

export type MessageType =
  | 'TEXT'
  | 'IMAGE'
  | 'VIDEO'
  | 'AUDIO'
  | 'GIF'
  | 'STICKER'
  | 'POLL'
  | 'LOCATION'
  | 'DOCUMENT'
  | 'SPLIT_BILL'
  | 'SYSTEM'
  | 'CALL';

export type LastSeenVisibility = 'EVERYONE' | 'CONTACTS' | 'NOBODY';
export type OnlineVisibility = 'EVERYONE' | 'SAME_AS_LAST_SEEN';

export type StatusType = 'TEXT' | 'IMAGE' | 'GIF';
export type CallType = 'VOICE' | 'VIDEO';
export type CallDirection = 'INCOMING' | 'OUTGOING' | 'MISSED';
export type CallStatus = 'RINGING' | 'CONNECTED' | 'ENDED' | 'DECLINED' | 'MISSED';
export type ThemeMode = 'SYSTEM' | 'LIGHT' | 'DARK';
export type AudienceMode = 'ALL' | 'ONLY' | 'EXCEPT';

export const VERDE_ADMIN_EMAIL = 'romendraroy4@gmail.com';
export type FeedbackCategory = 'BUG' | 'FEATURE' | 'FEEDBACK' | 'OTHER';
export type FeedbackStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED';

export const FEEDBACK_CATEGORIES: { value: FeedbackCategory; label: string }[] = [
  { value: 'BUG', label: 'Bug Report' },
  { value: 'FEATURE', label: 'Feature Request' },
  { value: 'FEEDBACK', label: 'Feedback' },
  { value: 'OTHER', label: 'Other' },
];

export const FEEDBACK_STATUSES: { value: FeedbackStatus; label: string }[] = [
  { value: 'OPEN', label: 'Open' },
  { value: 'IN_REVIEW', label: 'In Review' },
  { value: 'RESOLVED', label: 'Resolved' },
];

export interface FeedbackReport {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string | null;
  category: FeedbackCategory;
  subject: string;
  message: string;
  status: FeedbackStatus;
  adminNote?: string | null;
  appVersion?: string;
  deviceInfo?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserPrivate {
  id: string;
  userId: string;
  displayName: string;
  email?: string | null;
  about: string;
  photoUrl?: string | null;
  readReceipts: boolean;
  lastSeenVisibility?: LastSeenVisibility;
  onlineVisibility?: OnlineVisibility;
  blockedUids?: string[];
  themeMode: ThemeMode;
  wallpaperId: string;
  accentColorId?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserPublic {
  id: string;
  userId: string;
  displayName: string;
  about: string;
  photoUrl?: string | null;
  discoverable: boolean;
  online: boolean;
  showOnline?: boolean;
  showLastSeen?: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MessageSearchHit {
  chatId: string;
  chatTitle: string;
  messageId: string;
  senderName: string;
  snippet: string;
  createdAt?: Timestamp | null;
}

export interface CallLog {
  id: string;
  userId: string;
  peerUid: string;
  peerName: string;
  peerPhotoUrl?: string | null;
  callType: CallType;
  direction: CallDirection;
  durationSeconds: number;
  createdAt?: Timestamp | null;
}

export interface CallSession {
  id: string;
  callerUid: string;
  callerName: string;
  callerPhotoUrl?: string | null;
  calleeUid: string;
  calleeName: string;
  calleePhotoUrl?: string | null;
  memberUids: string[];
  callType: CallType;
  status: CallStatus;
  offerSdp?: string | null;
  answerSdp?: string | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface IceCandidateRecord {
  id: string;
  sessionId: string;
  senderId: string;
  memberUids: string[];
  sdpMid: string;
  sdpMLineIndex: number;
  candidate: string;
  createdAt?: Timestamp | null;
}

export interface ChatThread {
  id: string;
  chatType: ChatType;
  title: string;
  description?: string | null;
  avatarUrl?: string | null;
  createdBy: string;
  memberUids: string[];
  adminUids: string[];
  memberNames?: Record<string, string>;
  lastMessageText: string;
  lastMessageType: string;
  lastMessageSenderId: string;
  lastMessageSenderName: string;
  lastMessageReadBy?: string[];
  archivedBy: string[];
  pinnedBy: string[];
  mutedBy: string[];
  favoritedBy: string[];
  typingUids: string[];
  disappearingSeconds: number;
  pinnedMessageId?: string | null;
  pinnedMessagePreview?: string | null;
  editSettingsAdminsOnly?: boolean;
  sendMessagesAdminsOnly?: boolean;
  addMembersAdminsOnly?: boolean;
  approveNewMembers?: boolean;
  communityId?: string | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  memberUids: string[];
  messageType: MessageType;
  text: string;
  mediaData?: string | null;
  mediaChunkCount?: number;
  mediaSizeBytes?: number;
  mediaMimeType?: string | null;
  mediaFileName?: string | null;
  mediaDownloadedBy?: string[];
  mediaPurged?: boolean;
  mediaDurationSec?: number | null;
  waveform?: number[] | null;
  replyToMessageId?: string | null;
  replyToSenderName?: string | null;
  replyToPreview?: string | null;
  reactions: Record<string, string>;
  starredBy: string[];
  readBy: string[];
  pollQuestion?: string | null;
  pollOptions?: string[] | null;
  pollVotes?: Record<string, string> | null;
  pollAllowMultiple?: boolean;
  locationName?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  forwarded: boolean;
  edited: boolean;
  deletedForEveryone: boolean;
  burnAfterRead?: boolean;
  effect?: string | null;
  splitTotal?: number | null;
  splitPaidUids?: string[];
  deletedForUids: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StatusUpdate {
  id: string;
  authorId: string;
  authorName: string;
  authorPhotoUrl?: string | null;
  statusType: StatusType;
  text: string;
  backgroundColorHex: number;
  mediaData?: string | null;
  songData?: string | null;
  songTitle?: string | null;
  songArtist?: string | null;
  songDurationSec?: number | null;
  visibility: 'PUBLIC' | 'PRIVATE';
  audienceMode?: AudienceMode;
  allowedUids?: string[];
  viewedBy: string[];
  viewerTimestamps?: Record<string, number>;
  reactions?: Record<string, string>;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Channel {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  visibility: 'PUBLIC';
  followerUids: string[];
  followerCount: number;
  lastPostText: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ChannelPost {
  id: string;
  channelId: string;
  ownerId: string;
  text: string;
  visibility: 'PUBLIC';
  reactions: Record<string, string>;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Community {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  memberUids: string[];
  linkedGroupIds: string[];
  announcementText: string;
  avatarUrl?: string | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CustomChatList {
  id: string;
  name: string;
  chatIds: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ScheduledMessageItem {
  id: string;
  chatId: string;
  text: string;
  sendAtMillis: number;
  burnAfterRead: boolean;
  effect?: string | null;
  createdAt?: Timestamp | null;
}

export interface SavedSticker {
  id: string;
  url: string;
  title: string;
  isFavorite: boolean;
  lastUsedMillis: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const STATUS_LIFETIME_MS = 24 * 60 * 60 * 1000;

export function getStatusCreatedAtMillis(status: StatusUpdate): number | null {
  if (status.createdAt?.toMillis) return status.createdAt.toMillis();
  if (status.updatedAt?.toMillis) return status.updatedAt.toMillis();
  return null;
}

export function getStatusExpiresAtMillis(status: StatusUpdate): number | null {
  const createdMs = getStatusCreatedAtMillis(status);
  return createdMs === null ? null : createdMs + STATUS_LIFETIME_MS;
}

export function isStatusExpiredAt(status: StatusUpdate, nowMs: number = Date.now()): boolean {
  const createdMs = getStatusCreatedAtMillis(status);
  if (createdMs === null) return false;
  return nowMs - createdMs >= STATUS_LIFETIME_MS;
}

export function formatStatusTimeRemaining(status: StatusUpdate, nowMs: number = Date.now()): string | null {
  const expiresMs = getStatusExpiresAtMillis(status);
  if (expiresMs === null) return null;
  const remainingMs = expiresMs - nowMs;
  if (remainingMs <= 0) return 'Expired';
  const totalMinutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  if (totalMinutes < 60) return `${totalMinutes}m left`;
  const hours = Math.floor(totalMinutes / 60);
  return `${hours}h left`;
}

export interface AccentThemePalette {
  id: string;
  label: string;
  primary: string;
  darkPrimary: string;
  deepPrimary: string;
  lightOutgoingBubble: string;
  darkOutgoingBubble: string;
  chipBgLight: string;
  chipBgDark: string;
  chipTextLight: string;
  chipTextDark: string;
}

export const ACCENT_PALETTES: AccentThemePalette[] = [
  {
    id: 'emerald',
    label: 'Emerald',
    primary: '#00A884',
    darkPrimary: '#008069',
    deepPrimary: '#075E54',
    lightOutgoingBubble: '#DCF8C6',
    darkOutgoingBubble: '#005C4B',
    chipBgLight: '#DCF8C6',
    chipBgDark: '#0A332C',
    chipTextLight: '#008069',
    chipTextDark: '#25D366',
  },
  {
    id: 'ocean',
    label: 'Ocean Blue',
    primary: '#0284C7',
    darkPrimary: '#0369A1',
    deepPrimary: '#0C4A6E',
    lightOutgoingBubble: '#D6F0FF',
    darkOutgoingBubble: '#0D3B5E',
    chipBgLight: '#D6F0FF',
    chipBgDark: '#0D2D46',
    chipTextLight: '#0369A1',
    chipTextDark: '#38BDF8',
  },
  {
    id: 'violet',
    label: 'Violet Dusk',
    primary: '#7C3AED',
    darkPrimary: '#6D28D9',
    deepPrimary: '#4C1D95',
    lightOutgoingBubble: '#EDE5FF',
    darkOutgoingBubble: '#3B1E6D',
    chipBgLight: '#EDE5FF',
    chipBgDark: '#2B1650',
    chipTextLight: '#6D28D9',
    chipTextDark: '#A78BFA',
  },
  {
    id: 'rose',
    label: 'Rose Coral',
    primary: '#E11D48',
    darkPrimary: '#BE123C',
    deepPrimary: '#881337',
    lightOutgoingBubble: '#FFE1EA',
    darkOutgoingBubble: '#5C142B',
    chipBgLight: '#FFE1EA',
    chipBgDark: '#451020',
    chipTextLight: '#BE123C',
    chipTextDark: '#FB7185',
  },
  {
    id: 'amber',
    label: 'Amber Gold',
    primary: '#D97706',
    darkPrimary: '#B45309',
    deepPrimary: '#78350F',
    lightOutgoingBubble: '#FEF1D0',
    darkOutgoingBubble: '#57370A',
    chipBgLight: '#FEF1D0',
    chipBgDark: '#3E2708',
    chipTextLight: '#B45309',
    chipTextDark: '#FBBF24',
  },
  {
    id: 'slate',
    label: 'Nordic Slate',
    primary: '#475569',
    darkPrimary: '#334155',
    deepPrimary: '#1E293B',
    lightOutgoingBubble: '#E2E8F0',
    darkOutgoingBubble: '#273446',
    chipBgLight: '#E2E8F0',
    chipBgDark: '#1E293B',
    chipTextLight: '#334155',
    chipTextDark: '#94A3B8',
  },
];

export const getAccentPalette = (id?: string | null): AccentThemePalette =>
  ACCENT_PALETTES.find((p) => p.id === id) || ACCENT_PALETTES[0];

export interface WallpaperPreset {
  id: string;
  label: string;
  preview: [string, string];
  css: string;
}

export interface SolidWallpaperOption {
  id: string;
  hex: string;
  label: string;
  isLight: boolean;
}

export const PATTERN_WALLPAPERS: { id: string; label: string; description: string }[] = [
  { id: 'doodle', label: 'Classic Doodle', description: 'Original icons pattern' },
  { id: 'pattern:grid', label: 'Soft Grid', description: 'Architectural grid lines' },
  { id: 'pattern:dots', label: 'Polka Dots', description: 'Minimal dotted canvas' },
  { id: 'pattern:diamonds', label: 'Diamonds', description: 'Geometric diamond lattice' },
  { id: 'pattern:waves', label: 'Ocean Waves', description: 'Gentle curved waves' },
  { id: 'pattern:stripes', label: 'Diagonal', description: 'Subtle diagonal lines' },
  { id: 'pattern:hex', label: 'Honeycomb', description: 'Hexagonal tile texture' },
  { id: 'pattern:stars', label: 'Starry Rings', description: 'Celestial dots & rings' },
];

export const GRADIENT_WALLPAPERS: WallpaperPreset[] = [
  {
    id: 'mint',
    label: 'Emerald Mint',
    preview: ['#DFF6EB', '#81C7A8'],
    css: 'linear-gradient(155deg, #DFF6EB 0%, #B8E7D2 50%, #81C7A8 100%)',
  },
  {
    id: 'ocean',
    label: 'Ocean Slate',
    preview: ['#DEF0FA', '#5CA3CF'],
    css: 'linear-gradient(155deg, #DEF0FA 0%, #9BC9E5 50%, #5CA3CF 100%)',
  },
  {
    id: 'sunset',
    label: 'Warm Sunset',
    preview: ['#FFEDE4', '#E88D72'],
    css: 'linear-gradient(155deg, #FFEDE4 0%, #F7C2AF 55%, #E88D72 100%)',
  },
  {
    id: 'aurora',
    label: 'Aurora Teal',
    preview: ['#102A2E', '#285E6B'],
    css: 'linear-gradient(155deg, #0D2226 0%, #19424B 55%, #285E6B 100%)',
  },
  {
    id: 'lavender',
    label: 'Lavender Mist',
    preview: ['#F0E8FF', '#A78BFA'],
    css: 'linear-gradient(155deg, #F0E8FF 0%, #D3C1FF 55%, #A78BFA 100%)',
  },
  {
    id: 'sand',
    label: 'Desert Sand',
    preview: ['#F6EFE4', '#D2B48C'],
    css: 'linear-gradient(155deg, #F6EFE4 0%, #E6D3B8 55%, #D2B48C 100%)',
  },
  {
    id: 'midnight',
    label: 'Midnight OLED',
    preview: ['#060B10', '#1B2733'],
    css: 'linear-gradient(155deg, #060B10 0%, #0E1721 55%, #1B2733 100%)',
  },
];

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  { id: 'doodle', label: 'Classic Doodle', preview: ['#ECE5DD', '#DCD3C4'], css: '' },
  ...GRADIENT_WALLPAPERS,
];

export const SOLID_WALLPAPERS: SolidWallpaperOption[] = [
  { id: 'solid:11392D', hex: '#11392D', label: 'Deep Forest', isLight: false },
  { id: 'solid:0F2942', hex: '#0F2942', label: 'Deep Navy', isLight: false },
  { id: 'solid:2D1B46', hex: '#2D1B46', label: 'Royal Plum', isLight: false },
  { id: 'solid:421927', hex: '#421927', label: 'Burgundy', isLight: false },
  { id: 'solid:3A2A14', hex: '#3A2A14', label: 'Espresso', isLight: false },
  { id: 'solid:1B242B', hex: '#1B242B', label: 'Slate Charcoal', isLight: false },
  { id: 'solid:0D0F12', hex: '#0D0F12', label: 'OLED Black', isLight: false },
  { id: 'solid:E8F5E9', hex: '#E8F5E9', label: 'Soft Mint', isLight: true },
  { id: 'solid:E3F2FD', hex: '#E3F2FD', label: 'Sky Mist', isLight: true },
  { id: 'solid:F3E5F5', hex: '#F3E5F5', label: 'Blush Lilac', isLight: true },
  { id: 'solid:FFF3E0', hex: '#FFF3E0', label: 'Warm Peach', isLight: true },
  { id: 'solid:FFEBEE', hex: '#FFEBEE', label: 'Rose Cloud', isLight: true },
  { id: 'solid:ECEFF1', hex: '#ECEFF1', label: 'Cool Fog', isLight: true },
  { id: 'solid:F5F0E6', hex: '#F5F0E6', label: 'Parchment', isLight: true },
];

export const WALLPAPER_OPTIONS = [
  ...PATTERN_WALLPAPERS.map((p) => ({ id: p.id, label: p.label })),
  ...GRADIENT_WALLPAPERS.map((g) => ({ id: g.id, label: g.label })),
];

export function getWallpaperDisplayLabel(id?: string | null): string {
  if (!id || id === 'doodle') return 'Classic Doodle';
  if (id === 'custom_photo') return 'Custom photo';
  const pattern = PATTERN_WALLPAPERS.find((p) => p.id === id);
  if (pattern) return pattern.label;
  const grad = GRADIENT_WALLPAPERS.find((g) => g.id === id);
  if (grad) return grad.label;
  if (id.startsWith('solid:') || id.startsWith('color:')) {
    const raw = id.slice(6).replace(/^FF/i, '').toUpperCase();
    const solid = SOLID_WALLPAPERS.find((s) => s.hex.slice(1).toUpperCase() === raw);
    return solid ? solid.label : `Solid #${raw.slice(0, 6)}`;
  }
  return 'Classic Doodle';
}

export const EFFECT_OPTIONS = [
  { id: 'CONFETTI', label: 'Confetti' },
  { id: 'HEARTS', label: 'Hearts' },
  { id: 'SPARKLES', label: 'Sparkles' },
] as const;

function buildPatternDataUrl(patternId: string, isDark: boolean): string {
  const stroke = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(17,27,33,0.065)';
  const strokeAlt = isDark ? 'rgba(0,168,132,0.10)' : 'rgba(0,168,132,0.09)';
  let svg = '';
  switch (patternId) {
    case 'pattern:grid':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><path d="M32 0H0v32" fill="none" stroke="${stroke}" stroke-width="1"/></svg>`;
      break;
    case 'pattern:dots':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="6" cy="6" r="1.5" fill="${stroke}"/><circle cx="18" cy="18" r="1.5" fill="${strokeAlt}"/></svg>`;
      break;
    case 'pattern:diamonds':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><path d="M20 0L40 20L20 40L0 20Z" fill="none" stroke="${stroke}" stroke-width="1"/></svg>`;
      break;
    case 'pattern:waves':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="30"><path d="M0 15 Q15 0 30 15 T60 15" fill="none" stroke="${strokeAlt}" stroke-width="1.3"/><path d="M0 28 Q15 13 30 28 T60 28" fill="none" stroke="${stroke}" stroke-width="1"/></svg>`;
      break;
    case 'pattern:stripes':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><path d="M-5 5L5 -5M0 20L20 0M15 25L25 15" stroke="${stroke}" stroke-width="1.2"/></svg>`;
      break;
    case 'pattern:hex':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="48"><path d="M14 0H42L56 24L42 48H14L0 24Z" fill="none" stroke="${stroke}" stroke-width="1"/></svg>`;
      break;
    case 'pattern:stars':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56"><circle cx="14" cy="14" r="5" fill="none" stroke="${strokeAlt}" stroke-width="1"/><circle cx="42" cy="40" r="3" fill="none" stroke="${stroke}" stroke-width="1"/><circle cx="40" cy="12" r="1.4" fill="${stroke}"/><circle cx="12" cy="44" r="1.4" fill="${strokeAlt}"/><path d="M28 24v8M24 28h8" stroke="${stroke}" stroke-width="1.1"/></svg>`;
      break;
    default:
      return '';
  }
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function getWallpaperBackgroundStyle(
  wallpaperId: string,
  isDark: boolean,
  doodleLightUrl: string,
  doodleDarkUrl: string,
  customPhotoUrl?: string | null,
): Record<string, string> {
  if (wallpaperId === 'custom_photo' && customPhotoUrl) {
    return {
      backgroundImage: `url(${customPhotoUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
    };
  }
  if (wallpaperId.startsWith('solid:') || wallpaperId.startsWith('color:')) {
    const raw = wallpaperId.slice(6).replace(/^FF/i, '').slice(0, 6);
    const hex = `#${raw}`;
    if (wallpaperId.startsWith('color:')) {
      return {
        backgroundColor: hex,
        backgroundImage: buildPatternDataUrl('pattern:dots', !isLightHex(hex)),
        backgroundRepeat: 'repeat',
      };
    }
    return { backgroundColor: hex };
  }
  if (wallpaperId.startsWith('pattern:')) {
    return {
      backgroundColor: isDark ? '#0B141A' : '#ECE5DD',
      backgroundImage: buildPatternDataUrl(wallpaperId, isDark),
      backgroundRepeat: 'repeat',
    };
  }
  if (wallpaperId === 'doodle') {
    return {
      backgroundImage: `url(${isDark ? doodleDarkUrl : doodleLightUrl})`,
      backgroundSize: '420px',
      backgroundRepeat: 'repeat',
      backgroundColor: isDark ? '#0B141A' : '#ECE5DD',
    };
  }
  const preset = GRADIENT_WALLPAPERS.find((w) => w.id === wallpaperId);
  if (preset && preset.css) {
    return { backgroundImage: preset.css };
  }
  return {
    backgroundImage: `url(${isDark ? doodleDarkUrl : doodleLightUrl})`,
    backgroundSize: '420px',
    backgroundRepeat: 'repeat',
    backgroundColor: isDark ? '#0B141A' : '#ECE5DD',
  };
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
}

export function isUserOnlineVisible(user?: UserPublic | null): boolean {
  if (!user) return false;
  return Boolean(user.online) && user.showOnline !== false;
}

export const STATUS_COLORS = [
  { hex: 0xff00a884, css: '#00A884', label: 'Emerald' },
  { hex: 0xff075e54, css: '#075E54', label: 'Forest' },
  { hex: 0xff0284c7, css: '#0284C7', label: 'Ocean' },
  { hex: 0xff7c3aed, css: '#7C3AED', label: 'Violet' },
  { hex: 0xffe11d48, css: '#E11D48', label: 'Rose' },
  { hex: 0xffd97706, css: '#D97706', label: 'Amber' },
  { hex: 0xff1e293b, css: '#1E293B', label: 'Slate' },
];

export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

export function argbHexToCss(hex?: number | null): string {
  if (typeof hex !== 'number' || Number.isNaN(hex)) return '#00A884';
  const unsigned = hex >>> 0;
  const rgb = unsigned & 0x00ffffff;
  return `#${rgb.toString(16).padStart(6, '0')}`;
}

export function isSelfChat(chat: ChatThread, uid: string): boolean {
  return chat.chatType === 'DIRECT' && chat.memberUids.every((m) => m === uid);
}

export function resolveChatDisplayName(chat: ChatThread, uid: string): string {
  if (chat.chatType !== 'DIRECT') {
    return chat.title || 'Group Chat';
  }
  if (isSelfChat(chat, uid)) {
    const selfName = chat.memberNames?.[uid] || chat.title || 'You';
    return `${selfName} (You)`;
  }
  const peerUid = chat.memberUids.find((m) => m !== uid) || uid;
  return chat.memberNames?.[peerUid] || chat.title || 'Contact';
}

export function resolveChatAvatarUrl(
  chat: ChatThread,
  uid: string,
  publicUsers: UserPublic[],
  selfPhotoUrl?: string | null,
): string | null {
  if (chat.chatType !== 'DIRECT') {
    return chat.avatarUrl || null;
  }
  if (isSelfChat(chat, uid)) {
    return publicUsers.find((u) => u.userId === uid)?.photoUrl || selfPhotoUrl || chat.avatarUrl || null;
  }
  const peerUid = chat.memberUids.find((m) => m !== uid);
  if (!peerUid) return null;
  return publicUsers.find((u) => u.userId === peerUid)?.photoUrl || null;
}

export function isChatUnread(chat: ChatThread, uid: string): boolean {
  return (
    !isSelfChat(chat, uid) &&
    Boolean(chat.lastMessageSenderId) &&
    chat.lastMessageSenderId !== uid &&
    !(chat.lastMessageReadBy || []).includes(uid)
  );
}

export function parsePollVoteIndices(raw?: string | null): number[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => Number.parseInt(s.trim(), 10))
    .filter((n) => !Number.isNaN(n) && n >= 0);
}

export function togglePollVoteMap(
  currentVotes: Record<string, string> | null | undefined,
  uid: string,
  optionIndex: number,
  allowMultiple: boolean,
): Record<string, string> {
  const updated: Record<string, string> = { ...(currentVotes || {}) };
  const currentSet = new Set(parsePollVoteIndices(updated[uid]));
  if (allowMultiple) {
    if (currentSet.has(optionIndex)) currentSet.delete(optionIndex);
    else currentSet.add(optionIndex);
    if (currentSet.size === 0) delete updated[uid];
    else updated[uid] = Array.from(currentSet).sort((a, b) => a - b).join(',');
  } else {
    if (currentSet.has(optionIndex) && currentSet.size === 1) delete updated[uid];
    else updated[uid] = String(optionIndex);
  }
  return updated;
}
