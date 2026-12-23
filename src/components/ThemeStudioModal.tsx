import { useRef, useState, type ChangeEvent } from 'react';
import { Check, ImagePlus, RotateCcw, SunMedium, X } from 'lucide-react';
import wallpaperLight from '../assets/verdechat/img_chat_wallpaper.jpg';
import wallpaperDark from '../assets/verdechat/img_chat_wallpaper_dark.jpg';
import { compressImageToDataUrl } from '../lib/media';
import type { ThemeMode } from '../types';
import {
  ACCENT_PALETTES,
  getAccentPalette,
  getWallpaperBackgroundStyle,
  GRADIENT_WALLPAPERS,
  PATTERN_WALLPAPERS,
  SOLID_WALLPAPERS,
} from '../types';

type WallpaperCategory = 'patterns' | 'gradients' | 'solid' | 'photo';

interface ThemeStudioModalProps {
  currentTheme: ThemeMode;
  currentAccent: string;
  currentWallpaper: string;
  currentWallpaperDim: number;
  activeChatTitle?: string;
  hasChatOverride?: boolean;
  customPhotoUrl?: string | null;
  systemDark: boolean;
  onApply: (params: {
    themeMode: ThemeMode;
    accentColorId: string;
    wallpaperId: string;
    wallpaperDim: number;
    applyToChatOnly: boolean;
    customPhotoUrl?: string | null;
  }) => Promise<void>;
  onResetChatOverride?: () => void;
  onClose: () => void;
}

export function ThemeStudioModal({
  currentTheme,
  currentAccent,
  currentWallpaper,
  currentWallpaperDim,
  activeChatTitle,
  hasChatOverride,
  customPhotoUrl,
  systemDark,
  onApply,
  onResetChatOverride,
  onClose,
}: ThemeStudioModalProps) {
  const [selectedTheme, setSelectedTheme] = useState<ThemeMode>(currentTheme);
  const [selectedAccent, setSelectedAccent] = useState(currentAccent || 'emerald');
  const [selectedWallpaper, setSelectedWallpaper] = useState(currentWallpaper || 'doodle');
  const [dim, setDim] = useState(currentWallpaperDim);
  const [scope, setScope] = useState<'global' | 'chat'>(activeChatTitle && hasChatOverride ? 'chat' : 'global');
  const [category, setCategory] = useState<WallpaperCategory>(() => {
    if (currentWallpaper === 'custom_photo') return 'photo';
    if (currentWallpaper.startsWith('solid:') || currentWallpaper.startsWith('color:')) return 'solid';
    if (GRADIENT_WALLPAPERS.some((g) => g.id === currentWallpaper)) return 'gradients';
    return 'patterns';
  });
  const [localPhoto, setLocalPhoto] = useState<string | null>(customPhotoUrl || null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const previewPalette = getAccentPalette(selectedAccent);
  const previewIsDark =
    selectedTheme === 'DARK' ? true : selectedTheme === 'LIGHT' ? false : systemDark;

  const previewBgStyle = getWallpaperBackgroundStyle(
    selectedWallpaper,
    previewIsDark,
    wallpaperLight,
    wallpaperDark,
    localPhoto,
  );

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 1280, 750_000);
      setLocalPhoto(dataUrl);
      setSelectedWallpaper('custom_photo');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load image.');
    }
  };

  const handleApply = async () => {
    setSaving(true);
    try {
      await onApply({
        themeMode: selectedTheme,
        accentColorId: selectedAccent,
        wallpaperId: selectedWallpaper,
        wallpaperDim: dim,
        applyToChatOnly: Boolean(activeChatTitle) && scope === 'chat',
        customPhotoUrl: localPhoto,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="vc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="vc-modal-pop flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E9EDEF] dark:border-[#222D34] bg-white dark:bg-[#111B21] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handlePhotoUpload}
        />

        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#E9EDEF] dark:border-[#222D34] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#667781] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
            <div>
              <h3 className="font-display text-base font-semibold">Theme &amp; Chat Wallpaper</h3>
              <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                {activeChatTitle ? `Customizing ${activeChatTitle}` : 'Synced live with your VerdeChat account'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedTheme('SYSTEM');
              setSelectedAccent('emerald');
              setSelectedWallpaper('doodle');
              setDim(0);
              setCategory('patterns');
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-[#667781] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
            title="Reset defaults"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto vc-scroll p-5 space-y-5">
          {/* Live Preview */}
          <div
            className="relative overflow-hidden rounded-xl border border-[#E9EDEF] dark:border-[#222D34] p-4 shadow-inner"
            style={previewBgStyle}
          >
            {dim > 0 && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{ backgroundColor: `rgba(0,0,0,${dim})` }}
              />
            )}
            <div className="relative space-y-2.5">
              <div className="flex justify-start">
                <div
                  className={`max-w-[78%] rounded-xl rounded-tl-xs px-3.5 py-2 text-xs shadow-sm ${
                    previewIsDark ? 'bg-[#202C33] text-[#E9EDEF]' : 'bg-white text-[#111B21]'
                  }`}
                >
                  <p>Loving the new custom chat background!</p>
                  <span className="mt-1 block text-right font-mono-tabular text-[10px] opacity-60">
                    10:24 AM
                  </span>
                </div>
              </div>
              <div className="flex justify-end">
                <div
                  className="max-w-[78%] rounded-xl rounded-tr-xs px-3.5 py-2 text-xs shadow-sm"
                  style={{
                    backgroundColor: previewIsDark
                      ? previewPalette.darkOutgoingBubble
                      : previewPalette.lightOutgoingBubble,
                    color: previewIsDark ? '#E9EDEF' : '#111B21',
                  }}
                >
                  <p>Looks super crisp with {previewPalette.label}.</p>
                  <span className="mt-1 block text-right font-mono-tabular text-[10px] opacity-60">
                    10:25 AM
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Scope Toggle (when opened inside a chat) */}
          {activeChatTitle && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] p-1">
              <button
                type="button"
                onClick={() => setScope('chat')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  scope === 'chat' ? 'bg-white dark:bg-[#111B21] shadow-xs' : 'text-[#667781]'
                }`}
              >
                This chat only
              </button>
              <button
                type="button"
                onClick={() => setScope('global')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  scope === 'global' ? 'bg-white dark:bg-[#111B21] shadow-xs' : 'text-[#667781]'
                }`}
              >
                All chats (default)
              </button>
            </div>
          )}

          {hasChatOverride && onResetChatOverride && (
            <button
              type="button"
              onClick={() => {
                onResetChatOverride();
                onClose();
              }}
              className="text-xs font-medium text-red-500 hover:underline"
            >
              Remove custom wallpaper for this chat
            </button>
          )}

          {/* Dimming slider */}
          <div className="rounded-xl border border-[#E9EDEF] dark:border-[#222D34] p-3">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#667781] dark:text-[#8696A0]">
                <SunMedium className="h-3.5 w-3.5" /> Wallpaper dimming
              </span>
              <span className="font-mono-tabular font-semibold">{Math.round(dim * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={70}
              value={Math.round(dim * 100)}
              onChange={(e) => setDim(Number(e.target.value) / 100)}
              className="w-full accent-[var(--vc-accent)]"
            />
          </div>

          {/* Appearance Mode */}
          <div>
            <p className="mb-2 text-xs font-semibold text-[#667781] dark:text-[#8696A0]">
              Appearance Mode
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['SYSTEM', 'LIGHT', 'DARK'] as ThemeMode[]).map((mode) => {
                const active = selectedTheme === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSelectedTheme(mode)}
                    className={`rounded-lg py-2 text-xs font-semibold capitalize transition-colors ${
                      active
                        ? 'text-white'
                        : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF]'
                    }`}
                    style={{ backgroundColor: active ? previewPalette.primary : undefined }}
                  >
                    {mode.toLowerCase()}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent & Bubble Theme */}
          <div>
            <p className="mb-2 text-xs font-semibold text-[#667781] dark:text-[#8696A0]">
              Accent &amp; Bubble Theme
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ACCENT_PALETTES.map((palette) => {
                const active = selectedAccent === palette.id;
                return (
                  <button
                    key={palette.id}
                    type="button"
                    onClick={() => setSelectedAccent(palette.id)}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium transition-all ${
                      active
                        ? 'border-2 shadow-xs'
                        : 'border-[#E9EDEF] dark:border-[#222D34] hover:bg-[#F7F8FA] dark:hover:bg-[#202C33]'
                    }`}
                    style={{ borderColor: active ? palette.primary : undefined }}
                  >
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white"
                      style={{ backgroundColor: palette.primary }}
                    >
                      {active && <Check className="h-3 w-3" />}
                    </span>
                    <span className="truncate">{palette.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Tabs */}
          <div>
            <div className="vc-no-scrollbar mb-3 flex items-center gap-1.5 overflow-x-auto">
              {([
                { id: 'patterns', label: 'Patterns' },
                { id: 'gradients', label: 'Gradients' },
                { id: 'solid', label: 'Solid Colors' },
                { id: 'photo', label: 'Photo' },
              ] as const).map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategory(tab.id)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'text-white'
                        : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#54656F] dark:text-[#AEBAC1]'
                    }`}
                    style={{ backgroundColor: active ? previewPalette.primary : undefined }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {category === 'patterns' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {PATTERN_WALLPAPERS.map((pat) => {
                  const active = selectedWallpaper === pat.id;
                  const style = getWallpaperBackgroundStyle(
                    pat.id,
                    previewIsDark,
                    wallpaperLight,
                    wallpaperDark,
                  );
                  return (
                    <button
                      key={pat.id}
                      type="button"
                      onClick={() => setSelectedWallpaper(pat.id)}
                      className={`group overflow-hidden rounded-xl border text-left transition-all ${
                        active ? 'border-2' : 'border-[#E9EDEF] dark:border-[#222D34]'
                      }`}
                      style={{ borderColor: active ? previewPalette.primary : undefined }}
                    >
                      <div className="relative h-14 w-full" style={style}>
                        {active && (
                          <span
                            className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-white shadow"
                            style={{ backgroundColor: previewPalette.primary }}
                          >
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <p className="truncate px-2 py-1.5 text-[11px] font-medium">{pat.label}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {category === 'gradients' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {GRADIENT_WALLPAPERS.map((preset) => {
                  const active = selectedWallpaper === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSelectedWallpaper(preset.id)}
                      className={`group overflow-hidden rounded-xl border text-left transition-all ${
                        active ? 'border-2' : 'border-[#E9EDEF] dark:border-[#222D34]'
                      }`}
                      style={{ borderColor: active ? previewPalette.primary : undefined }}
                    >
                      <div
                        className="relative h-14 w-full"
                        style={{ backgroundImage: preset.css, backgroundSize: 'cover' }}
                      >
                        {active && (
                          <span
                            className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-white shadow"
                            style={{ backgroundColor: previewPalette.primary }}
                          >
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <p className="truncate px-2 py-1.5 text-[11px] font-medium">{preset.label}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {category === 'solid' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {SOLID_WALLPAPERS.map((sw) => {
                  const active = selectedWallpaper === sw.id;
                  return (
                    <button
                      key={sw.id}
                      type="button"
                      onClick={() => setSelectedWallpaper(sw.id)}
                      className={`flex items-center gap-2 rounded-xl border p-2 text-left text-[11px] font-medium transition-all ${
                        active ? 'border-2' : 'border-[#E9EDEF] dark:border-[#222D34]'
                      }`}
                      style={{ borderColor: active ? previewPalette.primary : undefined }}
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-black/10"
                        style={{ backgroundColor: sw.hex }}
                      >
                        {active && (
                          <Check className={`h-3.5 w-3.5 ${sw.isLight ? 'text-[#111B21]' : 'text-white'}`} />
                        )}
                      </span>
                      <span className="truncate">{sw.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {category === 'photo' && (
              <div>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#8696A0]/50 py-5 text-xs font-medium hover:bg-[#F7F8FA] dark:hover:bg-[#202C33]"
                >
                  <ImagePlus className="h-4 w-4" style={{ color: previewPalette.primary }} />
                  {localPhoto ? 'Change custom wallpaper photo' : 'Upload a wallpaper photo'}
                </button>
                {error && <p className="mt-1.5 text-xs text-red-500">{error}</p>}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#E9EDEF] dark:border-[#222D34] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-xs font-medium text-[#667781] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleApply()}
            className="rounded-lg px-5 py-2 text-xs font-semibold text-white transition-opacity disabled:opacity-60"
            style={{ backgroundColor: previewPalette.primary }}
          >
            {saving ? 'Applying…' : activeChatTitle && scope === 'chat' ? 'Apply to chat' : 'Apply Theme'}
          </button>
        </div>
      </div>
    </div>
  );
}
