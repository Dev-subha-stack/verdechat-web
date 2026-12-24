import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Ban,
  Bell,
  Camera,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  MessageSquareText,
  Palette,
  Smartphone,
  Star,
  Trash2,
  Volume2,
} from 'lucide-react';
import { ANDROID_APP_DOWNLOAD_URL } from '../lib/constants';
import { compressImageToDataUrl } from '../lib/media';
import {
  clearLocalMediaCache,
  formatByteSize,
  getLocalMediaStats,
  type LocalMediaCacheStats,
} from '../lib/mediaCache';
import {
  NOTIFICATION_TONES,
  playNotificationSound,
  type SoundPreferences,
} from '../lib/sounds';
import type {
  LastSeenVisibility,
  OnlineVisibility,
  ThemeMode,
  UserPrivate,
  UserPublic,
} from '../types';
import { ACCENT_PALETTES, getWallpaperDisplayLabel } from '../types';
import { Avatar } from './Avatar';
import { ModalShell } from './Modals';

interface SettingsModalProps {
  profile: UserPrivate | null;
  publicProfile: UserPublic | null;
  publicUsers: UserPublic[];
  lockedCount: number;
  hasSecretCode: boolean;
  hideLockedChats: boolean;
  hasAppLockPin: boolean;
  onSave: (params: {
    displayName?: string;
    about?: string;
    photoUrl?: string | null;
    readReceipts?: boolean;
    lastSeenVisibility?: LastSeenVisibility;
    onlineVisibility?: OnlineVisibility;
    currentLastSeenVisibility?: LastSeenVisibility;
    currentOnlineVisibility?: OnlineVisibility;
    themeMode?: ThemeMode;
    wallpaperId?: string;
    accentColorId?: string;
    discoverable?: boolean;
  }) => Promise<void>;
  onUnblockUser: (targetUid: string) => Promise<void>;
  onOpenThemeStudio: () => void;
  onOpenStarred: () => void;
  onOpenLockSettings: () => void;
  onOpenFeedback: () => void;
  isAdmin?: boolean;
  onSetupAppLockPin: () => void;
  onRemoveAppLockPin: () => void;
  soundPrefs: SoundPreferences;
  onUpdateSoundPrefs: (next: SoundPreferences) => void;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

const LAST_SEEN_OPTIONS: { value: LastSeenVisibility; label: string }[] = [
  { value: 'EVERYONE', label: 'Everyone' },
  { value: 'CONTACTS', label: 'My contacts' },
  { value: 'NOBODY', label: 'Nobody' },
];

const ONLINE_OPTIONS: { value: OnlineVisibility; label: string }[] = [
  { value: 'EVERYONE', label: 'Everyone' },
  { value: 'SAME_AS_LAST_SEEN', label: 'Same as last seen' },
];

export function SettingsModal({
  profile,
  publicProfile,
  publicUsers,
  lockedCount,
  hasSecretCode,
  hideLockedChats,
  hasAppLockPin,
  onSave,
  onUnblockUser,
  onOpenThemeStudio,
  onOpenStarred,
  onOpenLockSettings,
  onOpenFeedback,
  isAdmin = false,
  onSetupAppLockPin,
  onRemoveAppLockPin,
  soundPrefs,
  onUpdateSoundPrefs,
  onSignOut,
  onClose,
}: SettingsModalProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [about, setAbout] = useState(profile?.about || 'Hey there! I am using VerdeChat.');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [showBlockedList, setShowBlockedList] = useState(false);
  const [error, setError] = useState('');
  const [cacheStats, setCacheStats] = useState<LocalMediaCacheStats | null>(null);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getLocalMediaStats().then((stats) => {
      if (!cancelled) setCacheStats(stats);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleClearMediaCache = async () => {
    const freed = await clearLocalMediaCache();
    const updated = await getLocalMediaStats();
    setCacheStats(updated);
    setCacheNotice(`Cleared ${formatByteSize(freed)} of cached media.`);
    window.setTimeout(() => setCacheNotice(null), 2600);
  };

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 360, 220_000);
      await onSave({ photoUrl: dataUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update photo.');
    }
  };

  const handleSaveProfile = async () => {
    if (!displayName.trim()) return;
    setSaving(true);
    setError('');
    try {
      await onSave({ displayName: displayName.trim(), about: about.trim() });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const currentTheme: ThemeMode = profile?.themeMode || 'SYSTEM';
  const currentAccent = profile?.accentColorId || 'emerald';
  const currentWallpaper = profile?.wallpaperId || 'doodle';
  const lastSeenVis: LastSeenVisibility = profile?.lastSeenVisibility || 'EVERYONE';
  const onlineVis: OnlineVisibility = profile?.onlineVisibility || 'EVERYONE';
  const blockedUids = profile?.blockedUids || [];

  return (
    <ModalShell title="Settings" onClose={onClose} maxWidth="max-w-lg">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleAvatarChange}
      />

      <div className="space-y-6">
        {/* Profile section */}
        <section className="flex flex-col sm:flex-row items-center gap-4 pb-5 border-b border-[#E9EDEF] dark:border-[#222D34]">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="group relative rounded-full"
            title="Change profile photo"
          >
            <Avatar name={displayName || 'V'} src={profile?.photoUrl} size={76} />
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity text-white">
              <Camera className="h-5 w-5" />
            </span>
          </button>
          <div className="w-full flex-1 space-y-2.5">
            <input
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display name"
              className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3 py-2 text-sm font-medium outline-none focus:border-[var(--vc-accent)]"
            />
            <input
              maxLength={200}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              placeholder="About"
              className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3 py-2 text-xs outline-none focus:border-[var(--vc-accent)]"
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#667781] truncate">{profile?.email}</span>
              <button
                type="button"
                disabled={saving || !displayName.trim()}
                onClick={handleSaveProfile}
                className="vc-press inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: 'var(--vc-accent)' }}
              >
                {savedNotice && <Check className="vc-badge-pop h-3 w-3" />}
                {savedNotice ? 'Saved' : saving ? 'Saving…' : 'Save profile'}
              </button>
            </div>
          </div>
        </section>

        {profile?.userId && (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-[#F0F2F5] dark:bg-[#202C33] px-3 py-2 text-xs">
            <div className="min-w-0">
              <p className="font-medium text-[#667781] dark:text-[#8696A0]">Your VerdeChat User ID</p>
              <p className="truncate font-mono text-[11px] text-[#111B21] dark:text-[#E9EDEF]">
                {profile.userId}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(profile.userId).catch(() => {});
                setCopiedId(true);
                setTimeout(() => setCopiedId(false), 1800);
              }}
              className="vc-press shrink-0 inline-flex items-center gap-1 rounded-md border border-[#E9EDEF] dark:border-[#374248] bg-white dark:bg-[#111B21] px-2.5 py-1 text-[11px] font-medium hover:bg-[#F7F8FA] dark:hover:bg-[#182229]"
            >
              {copiedId ? <Check className="vc-badge-pop h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              {copiedId ? 'Copied' : 'Copy'}
            </button>
          </div>
        )}

        {error && <p className="text-xs text-red-500">{error}</p>}

        {/* Theme Mode */}
        <section>
          <h4 className="mb-2.5 text-xs font-semibold text-[#667781] dark:text-[#8696A0]">
            Appearance
          </h4>
          <div className="grid grid-cols-3 gap-2">
            {(['SYSTEM', 'LIGHT', 'DARK'] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onSave({ themeMode: mode })}
                className={`vc-press rounded-lg py-2 text-xs font-medium capitalize ${
                  currentTheme === mode
                    ? 'text-white'
                    : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF]'
                }`}
                style={{ backgroundColor: currentTheme === mode ? 'var(--vc-accent)' : undefined }}
              >
                {mode.toLowerCase()}
              </button>
            ))}
          </div>
        </section>

        {/* Accent Color */}
        <section>
          <h4 className="mb-2.5 text-xs font-semibold text-[#667781] dark:text-[#8696A0]">
            Accent theme
          </h4>
          <div className="grid grid-cols-3 gap-2">
            {ACCENT_PALETTES.map((palette) => {
              const active = currentAccent === palette.id;
              return (
                <button
                  key={palette.id}
                  type="button"
                  onClick={() => onSave({ accentColorId: palette.id })}
                  className={`vc-press flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium ${
                    active
                      ? 'border-[var(--vc-accent)] bg-[var(--vc-chip-bg)]/40'
                      : 'border-[#E9EDEF] dark:border-[#222D34] hover:bg-[#F7F8FA] dark:hover:bg-[#202C33]'
                  }`}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full"
                    style={{ backgroundColor: palette.primary }}
                  />
                  <span className="truncate">{palette.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Wallpaper Studio Launcher */}
        <section>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenThemeStudio();
            }}
            className="flex w-full items-center justify-between rounded-xl border border-[#E9EDEF] dark:border-[#222D34] p-3 text-left text-sm hover:bg-[#F7F8FA] dark:hover:bg-[#202C33]"
          >
            <div className="flex items-center gap-3">
              <Palette className="h-4 w-4 text-[var(--vc-accent)]" />
              <div>
                <p className="font-medium">Chat wallpaper &amp; dimming</p>
                <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                  Current: {getWallpaperDisplayLabel(currentWallpaper)}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[#667781]" />
          </button>
        </section>

        {/* Notifications & sounds */}
        <section className="space-y-3.5 border-t border-[#E9EDEF] dark:border-[#222D34] pt-4 text-sm">
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#667781] dark:text-[#8696A0]">
              <Bell className="h-3.5 w-3.5" /> Notifications &amp; sounds
            </h4>
            <button
              type="button"
              onClick={() =>
                playNotificationSound(soundPrefs.tone, soundPrefs.volume, { force: true })
              }
              className="vc-press inline-flex items-center gap-1 rounded-md border border-[#E9EDEF] dark:border-[#374248] bg-white dark:bg-[#111B21] px-2 py-1 text-[11px] font-medium hover:bg-[#F7F8FA] dark:hover:bg-[#182229]"
            >
              <Volume2 className="h-3 w-3 text-[var(--vc-accent)]" />
              Test sound
            </button>
          </div>

          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <p className="font-medium">Message notification sound</p>
              <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                Play a tone when new unmuted messages arrive
              </p>
            </div>
            <input
              type="checkbox"
              checked={soundPrefs.enabled}
              onChange={(e) => {
                const enabled = e.target.checked;
                onUpdateSoundPrefs({ ...soundPrefs, enabled });
                if (enabled) {
                  playNotificationSound(soundPrefs.tone, soundPrefs.volume, { force: true });
                }
              }}
              className="h-4 w-4 accent-[var(--vc-accent)]"
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <p className="font-medium">Outgoing send sound</p>
              <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                Play a subtle pop when you send a message
              </p>
            </div>
            <input
              type="checkbox"
              checked={soundPrefs.sendEnabled}
              onChange={(e) =>
                onUpdateSoundPrefs({ ...soundPrefs, sendEnabled: e.target.checked })
              }
              className="h-4 w-4 accent-[var(--vc-accent)]"
            />
          </label>

          <div className={soundPrefs.enabled ? 'space-y-3' : 'space-y-3 opacity-55'}>
            <div>
              <p className="mb-1.5 text-xs font-medium text-[#111B21] dark:text-[#E9EDEF]">
                Notification tone
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {NOTIFICATION_TONES.map((opt) => {
                  const active = soundPrefs.tone === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onUpdateSoundPrefs({ ...soundPrefs, tone: opt.id });
                        playNotificationSound(opt.id, soundPrefs.volume, { force: true });
                      }}
                      className={`vc-press rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'text-white'
                          : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF]'
                      }`}
                      style={{ backgroundColor: active ? 'var(--vc-accent)' : undefined }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-[#111B21] dark:text-[#E9EDEF]">Volume</span>
                <span className="font-mono-tabular text-[#667781] dark:text-[#8696A0]">
                  {Math.round(soundPrefs.volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={soundPrefs.volume}
                onChange={(e) =>
                  onUpdateSoundPrefs({
                    ...soundPrefs,
                    volume: Number.parseFloat(e.target.value),
                  })
                }
                className="w-full accent-[var(--vc-accent)]"
              />
            </div>
          </div>
        </section>

        {/* Privacy section */}
        <section className="space-y-4 border-t border-[#E9EDEF] dark:border-[#222D34] pt-4 text-sm">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#667781] dark:text-[#8696A0]">
            <Eye className="h-3.5 w-3.5" /> Privacy
          </h4>

          <div>
            <p className="mb-1.5 text-xs font-medium text-[#111B21] dark:text-[#E9EDEF]">
              Who can see my last seen
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {LAST_SEEN_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    void onSave({
                      lastSeenVisibility: opt.value,
                      currentOnlineVisibility: onlineVis,
                    })
                  }
                  className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                    lastSeenVis === opt.value
                      ? 'text-white'
                      : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF]'
                  }`}
                  style={{ backgroundColor: lastSeenVis === opt.value ? 'var(--vc-accent)' : undefined }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-[#111B21] dark:text-[#E9EDEF]">
              Who can see when I&apos;m online
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {ONLINE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    void onSave({
                      onlineVisibility: opt.value,
                      currentLastSeenVisibility: lastSeenVis,
                    })
                  }
                  className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                    onlineVis === opt.value
                      ? 'text-white'
                      : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF]'
                  }`}
                  style={{ backgroundColor: onlineVis === opt.value ? 'var(--vc-accent)' : undefined }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <p className="font-medium">Read receipts</p>
              <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                Show blue checkmarks when messages are read
              </p>
            </div>
            <input
              type="checkbox"
              checked={profile?.readReceipts ?? true}
              onChange={(e) => onSave({ readReceipts: e.target.checked })}
              className="h-4 w-4 accent-[var(--vc-accent)]"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <p className="font-medium">Discoverable profile</p>
              <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                Allow other VerdeChat users to find and message you
              </p>
            </div>
            <input
              type="checkbox"
              checked={publicProfile?.discoverable ?? true}
              onChange={(e) => onSave({ discoverable: e.target.checked })}
              className="h-4 w-4 accent-[var(--vc-accent)]"
            />
          </label>

          {/* Blocked contacts */}
          <div className="rounded-xl border border-[#E9EDEF] dark:border-[#222D34]">
            <button
              type="button"
              onClick={() => setShowBlockedList((v) => !v)}
              className="flex w-full items-center justify-between p-3 text-left text-sm hover:bg-[#F7F8FA] dark:hover:bg-[#202C33] rounded-xl"
            >
              <div className="flex items-center gap-2.5">
                <Ban className="h-4 w-4 text-[#667781]" />
                <div>
                  <p className="font-medium">Blocked contacts</p>
                  <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                    {blockedUids.length === 0 ? 'None blocked' : `${blockedUids.length} blocked`}
                  </p>
                </div>
              </div>
              <ChevronRight
                className={`h-4 w-4 text-[#667781] transition-transform ${showBlockedList ? 'rotate-90' : ''}`}
              />
            </button>
            {showBlockedList && (
              <div className="vc-slide-down border-t border-[#E9EDEF] dark:border-[#222D34] p-2.5 space-y-1.5">
                {blockedUids.length === 0 ? (
                  <p className="py-2 text-center text-xs text-[#667781]">
                    No blocked contacts.
                  </p>
                ) : (
                  blockedUids.map((bUid) => {
                    const user = publicUsers.find((u) => u.userId === bUid);
                    const name = user?.displayName || bUid.slice(0, 12);
                    return (
                      <div key={bUid} className="flex items-center justify-between gap-2 px-1.5 py-1">
                        <div className="flex min-w-0 items-center gap-2">
                          <Avatar name={name} src={user?.photoUrl} size={28} />
                          <span className="truncate text-xs font-medium">{name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onUnblockUser(bUid)}
                          className="shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold hover:underline"
                          style={{ color: 'var(--vc-accent)' }}
                        >
                          Unblock
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </section>

        {/* Security & Starred */}
        <section className="space-y-2 border-t border-[#E9EDEF] dark:border-[#222D34] pt-4 text-sm">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenStarred();
            }}
            className="flex w-full items-center justify-between rounded-xl border border-[#E9EDEF] dark:border-[#222D34] p-3 text-left hover:bg-[#F7F8FA] dark:hover:bg-[#202C33]"
          >
            <div className="flex items-center gap-2.5">
              <Star className="h-4 w-4 text-amber-500" />
              <div>
                <p className="font-medium">Starred messages</p>
                <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                  {lockedCount > 0
                    ? `Hides messages from ${lockedCount} locked chat${lockedCount === 1 ? '' : 's'}`
                    : 'View saved messages across your chats'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[#667781]" />
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenLockSettings();
            }}
            className="flex w-full items-center justify-between rounded-xl border border-[#E9EDEF] dark:border-[#222D34] p-3 text-left hover:bg-[#F7F8FA] dark:hover:bg-[#202C33]"
          >
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 text-[var(--vc-accent)]" />
              <div>
                <p className="font-medium">Chat lock &amp; secret code</p>
                <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                  {lockedCount} locked · {hasSecretCode ? (hideLockedChats ? 'Folder hidden' : 'Secret code set') : 'No secret code'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[#667781]" />
          </button>

          <div className="flex items-center justify-between rounded-xl border border-[#E9EDEF] dark:border-[#222D34] p-3">
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-4 w-4 text-[#667781]" />
              <div>
                <p className="font-medium">App lock PIN</p>
                <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                  {hasAppLockPin ? '4-digit PIN enabled on this device' : 'Require a PIN when opening VerdeChat'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {hasAppLockPin && (
                <button
                  type="button"
                  onClick={onRemoveAppLockPin}
                  className="text-xs font-medium text-red-500 hover:underline"
                >
                  Turn off
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSetupAppLockPin();
                }}
                className="rounded-md px-2.5 py-1 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--vc-accent)' }}
              >
                {hasAppLockPin ? 'Change' : 'Set PIN'}
              </button>
            </div>
          </div>
        </section>

        {/* Storage & data */}
        <section className="space-y-3 border-t border-[#E9EDEF] dark:border-[#222D34] pt-4 text-sm">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold text-[#667781] dark:text-[#8696A0]">
            <HardDrive className="h-3.5 w-3.5" /> Storage &amp; data
          </h4>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E9EDEF] dark:border-[#222D34] p-3">
            <div className="min-w-0">
              <p className="font-medium">Local media cache</p>
              <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                {cacheNotice
                  ? cacheNotice
                  : cacheStats === null
                    ? 'Calculating browser storage…'
                    : `${formatByteSize(cacheStats.totalBytes)} across ${cacheStats.fileCount} file(s) · cloud chunks auto-delete after delivery`}
              </p>
            </div>
            <button
              type="button"
              disabled={!cacheStats || cacheStats.fileCount === 0}
              onClick={() => void handleClearMediaCache()}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-md border border-[#E9EDEF] dark:border-[#374248] px-2.5 py-1.5 text-xs font-medium hover:bg-[#F7F8FA] dark:hover:bg-[#202C33] disabled:opacity-45 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear cache
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFeedback();
            }}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#E9EDEF] dark:border-[#222D34] p-3 text-left transition-colors hover:bg-[#F7F8FA] dark:hover:bg-[#202C33]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <MessageSquareText className="h-4 w-4 shrink-0 text-[var(--vc-accent)]" />
              <div className="min-w-0">
                <p className="font-medium">Feedback &amp; bug reports</p>
                <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                  {isAdmin
                    ? 'Report a bug, suggest a feature, or open admin inbox'
                    : 'Report a bug, suggest a feature, or track your reports'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#667781]" />
          </button>

          <a
            href={ANDROID_APP_DOWNLOAD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#E9EDEF] dark:border-[#222D34] p-3 text-left transition-colors hover:bg-[#F7F8FA] dark:hover:bg-[#202C33]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Smartphone className="h-4 w-4 shrink-0 text-[var(--vc-accent)]" />
              <div className="min-w-0">
                <p className="font-medium">Download VerdeChat for Android</p>
                <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                  Install the mobile app to sync chats, stories &amp; calls
                </p>
              </div>
            </div>
            <ExternalLink className="h-4 w-4 shrink-0 text-[#667781]" />
          </a>
        </section>

        <div className="border-t border-[#E9EDEF] dark:border-[#222D34] pt-4">
          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 dark:border-red-900/50 py-2.5 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
