import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Clock, ImagePlus, Loader2, Search, Smile, Sparkles, Star, Sticker, X } from 'lucide-react';
import { compressImageToDataUrl } from '../lib/media';
import type { SavedSticker } from '../types';

const KLIPY_API_KEY = (import.meta.env.VITE_KLIPY_API_KEY || '').trim();

interface RemoteMediaItem {
  id: string;
  title: string;
  url: string;
}

function extractKlipyItems(payload: unknown): RemoteMediaItem[] {
  const root = payload as { data?: { data?: unknown[] } | unknown[]; results?: unknown[] };
  const rawList = Array.isArray(root?.data)
    ? root.data
    : Array.isArray((root?.data as { data?: unknown[] } | undefined)?.data)
      ? (root.data as { data: unknown[] }).data
      : Array.isArray(root?.results)
        ? root.results
        : [];
  const out: RemoteMediaItem[] = [];
  for (const item of rawList) {
    const rec = item as {
      id?: string | number;
      slug?: string;
      title?: string;
      url?: string;
      file?: {
        sm?: { webp?: { url?: string }; gif?: { url?: string } };
        md?: { webp?: { url?: string }; gif?: { url?: string } };
        hd?: { webp?: { url?: string }; gif?: { url?: string } };
      };
    };
    const url =
      rec.file?.sm?.webp?.url ||
      rec.file?.md?.webp?.url ||
      rec.file?.sm?.gif?.url ||
      rec.file?.md?.gif?.url ||
      rec.file?.hd?.webp?.url ||
      rec.file?.hd?.gif?.url ||
      rec.url;
    if (typeof url === 'string' && url.startsWith('https://')) {
      out.push({
        id: String(rec.id ?? rec.slug ?? url),
        title: (rec.title || rec.slug || 'Media').slice(0, 60),
        url,
      });
    }
  }
  return out.slice(0, 24);
}

type DrawerTab = 'stickers' | 'recent' | 'saved' | 'emoji' | 'gif';

const CATEGORIES = [
  'Trending',
  'Love',
  'Funny',
  'Hi',
  'Thanks',
  'Celebrate',
  'Sad',
  'Cute',
] as const;

type CategoryKey = (typeof CATEGORIES)[number];

interface StickerSpec {
  id: string;
  label: string;
  emoji: string;
  category: CategoryKey[];
  bg: string;
  accent: string;
  tag: string;
}

const STICKER_SPECS: StickerSpec[] = [
  { id: 'stk_hi_wave', label: 'Hey!', emoji: '👋', category: ['Trending', 'Hi'], bg: '#DCFCE7', accent: '#15803D', tag: 'HEY!' },
  { id: 'stk_love_heart', label: 'Love you', emoji: '❤️', category: ['Trending', 'Love'], bg: '#FFE4E6', accent: '#BE123C', tag: 'LOVE' },
  { id: 'stk_lol', label: 'Haha LOL', emoji: '😂', category: ['Trending', 'Funny'], bg: '#FEF9C3', accent: '#A16207', tag: 'LOL!' },
  { id: 'stk_thanks', label: 'Thank you', emoji: '🙏', category: ['Trending', 'Thanks'], bg: '#E0F2FE', accent: '#0369A1', tag: 'THANKS' },
  { id: 'stk_party', label: 'Celebrate', emoji: '🥳', category: ['Trending', 'Celebrate'], bg: '#F3E8FF', accent: '#7E22CE', tag: 'YAY!' },
  { id: 'stk_fire', label: 'Fire', emoji: '🔥', category: ['Trending', 'Funny'], bg: '#FFEDD5', accent: '#C2410C', tag: 'LIT!' },
  { id: 'stk_cute_cat', label: 'Cute cat', emoji: '🐱', category: ['Trending', 'Cute'], bg: '#FCE7F3', accent: '#BE185D', tag: 'MEOW' },
  { id: 'stk_ok', label: 'Got it', emoji: '👍', category: ['Trending', 'Thanks'], bg: '#CCFBF1', accent: '#0F766E', tag: 'NICE!' },
  { id: 'stk_hug', label: 'Big hug', emoji: '🤗', category: ['Love', 'Cute'], bg: '#FEE2E2', accent: '#B91C1C', tag: 'HUG!' },
  { id: 'stk_kiss', label: 'Kiss', emoji: '😘', category: ['Love'], bg: '#FCE7F3', accent: '#DB2777', tag: 'XOXO' },
  { id: 'stk_sparkle_heart', label: 'My heart', emoji: '💖', category: ['Love', 'Cute'], bg: '#FDF2F8', accent: '#9D174D', tag: 'AWHH' },
  { id: 'stk_rofl', label: 'Dead laughing', emoji: '🤣', category: ['Funny'], bg: '#FEF3C7', accent: '#B45309', tag: 'ROFL' },
  { id: 'stk_cool', label: 'So cool', emoji: '😎', category: ['Funny', 'Hi'], bg: '#E0E7FF', accent: '#4338CA', tag: 'COOL' },
  { id: 'stk_mindblown', label: 'Mind blown', emoji: '🤯', category: ['Funny'], bg: '#FFEDD5', accent: '#EA580C', tag: 'WHOA' },
  { id: 'stk_gm', label: 'Good morning', emoji: '☀️', category: ['Hi'], bg: '#FEF9C3', accent: '#CA8A04', tag: 'GM!' },
  { id: 'stk_gn', label: 'Good night', emoji: '🌙', category: ['Hi', 'Cute'], bg: '#E0E7FF', accent: '#3730A3', tag: 'GN!' },
  { id: 'stk_brb', label: 'Be right back', emoji: '🏃', category: ['Hi'], bg: '#DCFCE7', accent: '#166534', tag: 'BRB' },
  { id: 'stk_ty_flower', label: 'So grateful', emoji: '💐', category: ['Thanks'], bg: '#FCE7F3', accent: '#BE185D', tag: 'TYSM' },
  { id: 'stk_clap', label: 'Applause', emoji: '👏', category: ['Thanks', 'Celebrate'], bg: '#E0F2FE', accent: '#0284C7', tag: 'BRAVO' },
  { id: 'stk_confetti', label: 'Congrats', emoji: '🎉', category: ['Celebrate'], bg: '#F3E8FF', accent: '#9333EA', tag: 'CONGRATS' },
  { id: 'stk_champagne', label: 'Cheers', emoji: '🥂', category: ['Celebrate'], bg: '#FEF3C7', accent: '#92400E', tag: 'CHEERS' },
  { id: 'stk_cake', label: 'Happy Bday', emoji: '🎂', category: ['Celebrate'], bg: '#FFE4E6', accent: '#E11D48', tag: 'HBD!' },
  { id: 'stk_cry', label: 'So sad', emoji: '😢', category: ['Sad'], bg: '#DBEAFE', accent: '#1D4ED8', tag: 'SAD' },
  { id: 'stk_miss_u', label: 'Miss you', emoji: '🥺', category: ['Sad', 'Love'], bg: '#EDE9FE', accent: '#6D28D9', tag: 'MISS U' },
  { id: 'stk_sorry', label: 'Sorry', emoji: '😔', category: ['Sad', 'Thanks'], bg: '#F1F5F9', accent: '#475569', tag: 'SORRY' },
  { id: 'stk_bunny', label: 'Bunny', emoji: '🐰', category: ['Cute'], bg: '#FCE7F3', accent: '#DB2777', tag: 'HIYA' },
  { id: 'stk_panda', label: 'Panda', emoji: '🐼', category: ['Cute'], bg: '#ECFDF5', accent: '#047857', tag: 'CHILL' },
  { id: 'stk_coffee', label: 'Coffee time', emoji: '☕', category: ['Cute', 'Hi'], bg: '#FEF3C7', accent: '#78350F', tag: 'SIP' },
];

const GIF_CARDS: { id: string; title: string; subtitle: string; category: CategoryKey[]; from: string; to: string; emoji: string }[] = [
  { id: 'gif_hi', title: 'HELLO THERE', subtitle: 'Sending good vibes', category: ['Trending', 'Hi'], from: '#00A884', to: '#075E54', emoji: '👋' },
  { id: 'gif_love', title: 'SENDING LOVE', subtitle: 'Right to your chat', category: ['Trending', 'Love'], from: '#E11D48', to: '#9F1239', emoji: '💖' },
  { id: 'gif_laugh', title: 'CANNOT STOP', subtitle: 'Laughing out loud', category: ['Trending', 'Funny'], from: '#F59E0B', to: '#B45309', emoji: '😂' },
  { id: 'gif_party', title: 'PARTY TIME', subtitle: 'Time to celebrate!', category: ['Trending', 'Celebrate'], from: '#7C3AED', to: '#4C1D95', emoji: '🎉' },
  { id: 'gif_thanks', title: 'BIG THANKS', subtitle: 'You are the best', category: ['Thanks'], from: '#0284C7', to: '#0C4A6E', emoji: '🙏' },
  { id: 'gif_sad', title: 'MISSING YOU', subtitle: 'Come back soon', category: ['Sad'], from: '#475569', to: '#1E293B', emoji: '🥺' },
  { id: 'gif_cute', title: 'SO ADORABLE', subtitle: 'Made my day', category: ['Cute'], from: '#EC4899', to: '#9D174D', emoji: '✨' },
  { id: 'gif_gg', title: 'WELL PLAYED', subtitle: 'Absolute legend', category: ['Funny', 'Celebrate'], from: '#10B981', to: '#065F46', emoji: '🚀' },
];

const EMOJI_GROUPS: { label: string; emojis: string[] }[] = [
  {
    label: 'Smileys',
    emojis: ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😋', '😜', '🤪', '😎', '🥳', '🤔', '😮', '😢', '😭', '🥺', '😔', '🤯'],
  },
  {
    label: 'Gestures & Hearts',
    emojis: ['👍', '👎', '👏', '🙌', '🙏', '🤝', '💪', '✌️', '👋', '🤗', '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '💖', '💯', '🔥', '✨', '🎉', '🎊', '🚀'],
  },
  {
    label: 'Fun & Food',
    emojis: ['🌿', '🌸', '☀️', '🌙', '⭐', '☕', '🍵', '🍕', '🍔', '🍰', '🎂', '🎵', '🎮', '📸', '📌', '✅', '⚡', '💎', '🐱', '🐼', '🐰', '🦋', '💐', '🥂'],
  },
];

function buildStickerDataUrl(spec: StickerSpec): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
    <rect x="18" y="18" width="204" height="204" rx="52" fill="${spec.bg}" stroke="#FFFFFF" stroke-width="10"/>
    <text x="120" y="128" font-size="96" text-anchor="middle" dominant-baseline="middle" font-family="Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif">${spec.emoji}</text>
    <rect x="52" y="168" width="136" height="40" rx="20" fill="${spec.accent}"/>
    <text x="120" y="194" font-size="20" font-weight="800" letter-spacing="1.5" text-anchor="middle" fill="#FFFFFF" font-family="Inter, system-ui, -apple-system, sans-serif">${spec.tag}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildGifCardDataUrl(card: (typeof GIF_CARDS)[number]): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="240" viewBox="0 0 420 240">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${card.from}"/>
        <stop offset="100%" stop-color="${card.to}"/>
      </linearGradient>
    </defs>
    <rect width="420" height="240" rx="24" fill="url(#g)"/>
    <circle cx="360" cy="48" r="64" fill="rgba(255,255,255,0.12)"/>
    <circle cx="56" cy="204" r="52" fill="rgba(255,255,255,0.08)"/>
    <text x="44" y="102" font-size="56" font-family="Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif">${card.emoji}</text>
    <text x="44" y="156" font-size="30" font-weight="800" letter-spacing="1" fill="#FFFFFF" font-family="Inter, system-ui, sans-serif">${card.title}</text>
    <text x="44" y="186" font-size="16" font-weight="500" fill="rgba(255,255,255,0.86)" font-family="Inter, system-ui, sans-serif">${card.subtitle}</text>
    <rect x="348" y="184" width="48" height="26" rx="13" fill="rgba(0,0,0,0.28)"/>
    <text x="372" y="202" font-size="12" font-weight="700" text-anchor="middle" fill="#FFFFFF" font-family="Inter, system-ui, sans-serif">GIF</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

interface StickerDrawerProps {
  initialTab?: DrawerTab;
  savedStickers?: SavedSticker[];
  onToggleFavoriteSticker?: (url: string, title: string, makeFavorite: boolean) => void;
  onSelectEmoji: (emoji: string) => void;
  onSendSticker: (dataUrl: string, label: string) => Promise<void>;
  onSendGif: (dataUrl: string, label: string) => Promise<void>;
  onClose: () => void;
}

export function StickerDrawer({
  initialTab = 'stickers',
  savedStickers = [],
  onToggleFavoriteSticker,
  onSelectEmoji,
  onSendSticker,
  onSendGif,
  onClose,
}: StickerDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [category, setCategory] = useState<CategoryKey>('Trending');
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [klipyItems, setKlipyItems] = useState<RemoteMediaItem[]>([]);
  const [klipyLoading, setKlipyLoading] = useState(false);

  const favoriteUrls = useMemo(
    () => new Set(savedStickers.filter((s) => s.isFavorite).map((s) => s.url)),
    [savedStickers],
  );
  const favoriteStickers = useMemo(
    () => savedStickers.filter((s) => s.isFavorite),
    [savedStickers],
  );

  useEffect(() => {
    setTab(initialTab);
    setSearch('');
  }, [initialTab]);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const query = search.trim().toLowerCase();

  useEffect(() => {
    if (!KLIPY_API_KEY || (tab !== 'stickers' && tab !== 'gif')) {
      setKlipyItems([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setKlipyLoading(true);
      try {
        const endpoint = tab === 'stickers' ? 'stickers' : 'gifs';
        const term = query || (category === 'Trending' ? '' : category.toLowerCase());
        const url = term
          ? `https://api.klipy.com/api/v1/${encodeURIComponent(KLIPY_API_KEY)}/${endpoint}/search?q=${encodeURIComponent(term)}&per_page=24`
          : `https://api.klipy.com/api/v1/${encodeURIComponent(KLIPY_API_KEY)}/${endpoint}/trending?per_page=24`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error('KLIPY request failed');
        const json: unknown = await res.json();
        setKlipyItems(extractKlipyItems(json));
      } catch {
        if (!controller.signal.aborted) setKlipyItems([]);
      } finally {
        if (!controller.signal.aborted) setKlipyLoading(false);
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [tab, query, category]);

  const filteredStickers = useMemo(() => {
    return STICKER_SPECS.filter((s) => {
      if (query) {
        return (
          s.label.toLowerCase().includes(query) ||
          s.tag.toLowerCase().includes(query) ||
          s.category.some((c) => c.toLowerCase().includes(query))
        );
      }
      return s.category.includes(category);
    });
  }, [category, query]);

  const filteredGifs = useMemo(() => {
    return GIF_CARDS.filter((g) => {
      if (query) {
        return (
          g.title.toLowerCase().includes(query) ||
          g.subtitle.toLowerCase().includes(query) ||
          g.category.some((c) => c.toLowerCase().includes(query))
        );
      }
      return g.category.includes(category);
    });
  }, [category, query]);

  const handleUploadSticker = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 360, 260_000);
      await onSendSticker(dataUrl, 'Sticker');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sticker image.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="vc-drawer-up absolute bottom-full left-2 right-2 sm:right-auto sm:w-[360px] mb-2.5 z-30 flex h-[360px] flex-col overflow-hidden rounded-2xl border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#1F2C34] shadow-2xl">
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/webp,image/jpeg,image/gif"
        className="hidden"
        onChange={handleUploadSticker}
      />

      {/* Top Tabs */}
      <div className="flex shrink-0 items-center justify-between gap-1 border-b border-[#E9EDEF] dark:border-[#2A3942] px-2 py-2">
        <div className="vc-no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto">
          {([
            { key: 'stickers', label: 'Stickers', icon: Sticker },
            { key: 'recent', label: 'Recent', icon: Clock },
            {
              key: 'saved',
              label: favoriteStickers.length > 0 ? `Saved ${favoriteStickers.length}` : 'Saved',
              icon: Star,
            },
            { key: 'emoji', label: 'Emoji', icon: Smile },
            { key: 'gif', label: 'GIF', icon: Sparkles },
          ] as const).map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setTab(item.key);
                  setSearch('');
                }}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--vc-chip-bg)] text-[var(--vc-chip-text)]'
                    : 'text-[#667781] dark:text-[#8696A0] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-full p-1 text-[#667781] hover:bg-black/5 dark:hover:bg-white/5"
          aria-label="Close drawer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Search & Categories for Stickers/GIF */}
      {(tab === 'stickers' || tab === 'gif') && (
        <div className="shrink-0 space-y-2 border-b border-[#E9EDEF]/70 dark:border-[#2A3942]/70 px-3 py-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667781]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tab === 'stickers' ? 'Search stickers…' : 'Search GIFs…'}
                className="w-full rounded-full bg-[#F0F2F5] dark:bg-[#111B21] py-1.5 pl-8 pr-3 text-xs text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] outline-none"
              />
            </div>
            {tab === 'stickers' && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F0F2F5] dark:bg-[#111B21] px-2.5 py-1.5 text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF] hover:opacity-85 disabled:opacity-50"
                title="Upload sticker from device"
              >
                <ImagePlus className="h-3.5 w-3.5" style={{ color: 'var(--vc-accent)' }} />
                {uploading ? '…' : 'Upload'}
              </button>
            )}
          </div>
          {!query && (
            <div className="vc-no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5">
              {CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'text-white'
                        : 'bg-[#F0F2F5] dark:bg-[#111B21] text-[#667781] dark:text-[#8696A0]'
                    }`}
                    style={{ backgroundColor: active ? 'var(--vc-accent)' : undefined }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          )}
          {error && <p className="text-[11px] text-red-500">{error}</p>}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto vc-scroll p-3">
        {tab === 'stickers' && (
          klipyLoading ? (
            <div className="flex items-center justify-center py-12 text-[#667781]">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : klipyItems.length > 0 ? (
            <div className="grid grid-cols-4 gap-2">
              {klipyItems.map((item) => {
                const isFav = favoriteUrls.has(item.url);
                return (
                  <div
                    key={item.id}
                    className="group relative flex aspect-square items-center justify-center rounded-xl p-1 transition-transform hover:scale-105 hover:bg-[#F0F2F5] dark:hover:bg-[#111B21]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        void onSendSticker(item.url, item.title);
                        onClose();
                      }}
                      className="flex h-full w-full items-center justify-center active:scale-95"
                      title={item.title}
                    >
                      <img
                        src={item.url}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain"
                      />
                    </button>
                    {onToggleFavoriteSticker && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavoriteSticker(item.url, item.title, !isFav);
                        }}
                        className={`absolute right-0.5 top-0.5 rounded-full bg-black/55 p-1 text-white transition-opacity ${
                          isFav ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                        title={isFav ? 'Remove from saved' : 'Save sticker'}
                        aria-label={isFav ? 'Remove from saved' : 'Save sticker'}
                      >
                        <Star
                          className={`h-3 w-3 ${isFav ? 'fill-amber-400 text-amber-400' : 'text-white'}`}
                        />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : filteredStickers.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#667781]">No matching stickers.</p>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {filteredStickers.map((spec, idx) => {
                const dataUrl = buildStickerDataUrl(spec);
                const isFav = favoriteUrls.has(dataUrl);
                return (
                  <div
                    key={spec.id}
                    style={{ animationDelay: `${Math.min(idx, 12) * 22}ms` }}
                    className="vc-emoji-stagger group relative flex aspect-square items-center justify-center rounded-xl p-1 hover:bg-[#F0F2F5] dark:hover:bg-[#111B21]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        void onSendSticker(dataUrl, spec.label);
                        onClose();
                      }}
                      className="vc-press flex h-full w-full items-center justify-center"
                      title={spec.label}
                    >
                      <img src={dataUrl} alt={spec.label} className="h-full w-full object-contain" />
                    </button>
                    {onToggleFavoriteSticker && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavoriteSticker(dataUrl, spec.label, !isFav);
                        }}
                        className={`absolute right-0.5 top-0.5 rounded-full bg-black/55 p-1 text-white transition-opacity ${
                          isFav ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                        title={isFav ? 'Remove from saved' : 'Save sticker'}
                        aria-label={isFav ? 'Remove from saved' : 'Save sticker'}
                      >
                        <Star
                          className={`h-3 w-3 ${isFav ? 'fill-amber-400 text-amber-400' : 'text-white'}`}
                        />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )
        )}

        {(tab === 'recent' || tab === 'saved') && (() => {
          const items = tab === 'recent' ? savedStickers : favoriteStickers;
          if (items.length === 0) {
            return (
              <div className="flex flex-col items-center justify-center py-12 text-center px-4">
                {tab === 'recent' ? (
                  <Clock className="h-7 w-7 text-[#8696A0]/60 mb-2" />
                ) : (
                  <Star className="h-7 w-7 text-[#8696A0]/60 mb-2" />
                )}
                <p className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                  {tab === 'recent' ? 'No recent stickers yet' : 'No favorite stickers yet'}
                </p>
                <p className="mt-1 text-[11px] text-[#667781] dark:text-[#8696A0]">
                  {tab === 'recent'
                    ? 'Stickers you send on web or Android automatically sync here.'
                    : 'Click the star on any sticker to keep it synced across your devices.'}
                </p>
              </div>
            );
          }
          return (
            <div className="space-y-2.5">
              <div className="grid grid-cols-4 gap-2">
                {items.map((sticker) => {
                  const isFav = favoriteUrls.has(sticker.url) || sticker.isFavorite;
                  return (
                    <div
                      key={sticker.id}
                      className="group relative flex aspect-square items-center justify-center rounded-xl p-1 hover:bg-[#F0F2F5] dark:hover:bg-[#111B21]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          void onSendSticker(sticker.url, sticker.title || 'Sticker');
                          onClose();
                        }}
                        className="vc-press flex h-full w-full items-center justify-center"
                        title={sticker.title || 'Saved sticker'}
                      >
                        <img
                          src={sticker.url}
                          alt={sticker.title || 'Saved sticker'}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-contain"
                        />
                      </button>
                      {onToggleFavoriteSticker && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavoriteSticker(sticker.url, sticker.title || 'Sticker', !isFav);
                          }}
                          className={`absolute right-0.5 top-0.5 rounded-full bg-black/55 p-1 text-white transition-opacity ${
                            isFav ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                          title={isFav ? 'Remove from favorites' : 'Save to favorites'}
                          aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
                        >
                          <Star
                            className={`h-3 w-3 ${isFav ? 'fill-amber-400 text-amber-400' : 'text-white'}`}
                          />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="text-center text-[10.5px] text-[#667781] dark:text-[#8696A0]">
                Synced across Android &amp; web · Click star to favorite/unfavorite
              </p>
            </div>
          );
        })()}

        {tab === 'emoji' && (
          <div className="space-y-3">
            {EMOJI_GROUPS.map((group) => (
              <div key={group.label}>
                <p className="mb-1.5 text-[11px] font-semibold text-[#667781] dark:text-[#8696A0]">
                  {group.label}
                </p>
                <div className="grid grid-cols-8 gap-1">
                  {group.emojis.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => onSelectEmoji(em)}
                      className="vc-press flex h-8 w-8 items-center justify-center rounded-lg text-lg hover:bg-[#F0F2F5] dark:hover:bg-[#111B21]"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'gif' && (
          klipyLoading ? (
            <div className="flex items-center justify-center py-12 text-[#667781]">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : klipyItems.length > 0 ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                {klipyItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      void onSendGif(item.url, item.title);
                      onClose();
                    }}
                    className="relative overflow-hidden rounded-xl bg-[#F0F2F5] dark:bg-[#111B21] transition-transform hover:scale-[1.03] active:scale-[0.98]"
                    title="Send GIF"
                    aria-label="Send GIF"
                  >
                    <img
                      src={item.url}
                      alt="GIF"
                      referrerPolicy="no-referrer"
                      className="h-24 w-full object-cover"
                    />
                  </button>
                ))}
              </div>
              <p className="text-right text-[10px] text-[#667781]/75 dark:text-[#8696A0]/75">
                Powered by KLIPY
              </p>
            </div>
          ) : filteredGifs.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#667781]">No matching GIF cards.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {filteredGifs.map((card, idx) => {
                const dataUrl = buildGifCardDataUrl(card);
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      void onSendGif(dataUrl, card.title);
                      onClose();
                    }}
                    style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
                    className="vc-card-rise vc-press overflow-hidden rounded-xl"
                    title={card.title}
                  >
                    <img src={dataUrl} alt={card.title} className="w-full object-cover" />
                  </button>
                );
              })}
            </div>
          )
        )}
      </div>
    </div>
  );
}
