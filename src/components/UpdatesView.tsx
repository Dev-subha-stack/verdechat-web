import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Eye,
  Image as ImageIcon,
  Lock,
  Music,
  Pause,
  Play,
  Plus,
  Radio,
  SendHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import { blobToDataUrl, compressImageToDataUrl, formatRelativeTime } from '../lib/media';
import type { AudienceMode, Channel, ChannelPost, StatusType, StatusUpdate, UserPublic } from '../types';
import { argbHexToCss, QUICK_REACTIONS, STATUS_COLORS } from '../types';
import { Avatar } from './Avatar';
import { ModalShell } from './Modals';

interface UpdatesViewProps {
  statuses: StatusUpdate[];
  channels: Channel[];
  publicUsers: UserPublic[];
  myUid: string;
  myName: string;
  myPhotoUrl?: string | null;
  onPostStatus: (params: {
    statusType: StatusType;
    text: string;
    backgroundColorHex: number;
    mediaData?: string | null;
    songData?: string | null;
    songTitle?: string | null;
    songArtist?: string | null;
    songDurationSec?: number | null;
    audienceMode?: AudienceMode;
    allowedUids?: string[];
  }) => Promise<void>;
  onMarkStatusViewed: (status: StatusUpdate) => void;
  onReactStatus: (status: StatusUpdate, emoji: string) => void;
  onDeleteStatus: (statusId: string) => void;
  onCreateChannel: (name: string, description: string) => Promise<string>;
  onToggleFollowChannel: (channel: Channel) => void;
  onPostToChannel: (channelId: string, text: string) => Promise<void>;
  onReactChannelPost: (
    channelId: string,
    postId: string,
    reactions: Record<string, string>,
    emoji: string,
  ) => void;
}

export function UpdatesView({
  statuses,
  channels,
  publicUsers,
  myUid,
  myName,
  myPhotoUrl,
  onPostStatus,
  onMarkStatusViewed,
  onReactStatus,
  onDeleteStatus,
  onCreateChannel,
  onToggleFollowChannel,
  onPostToChannel,
  onReactChannelPost,
}: UpdatesViewProps) {
  const [viewerStatus, setViewerStatus] = useState<StatusUpdate | null>(null);
  const [showViewersList, setShowViewersList] = useState(false);
  const [songPlaying, setSongPlaying] = useState(false);
  const songAudioRef = useRef<HTMLAudioElement | null>(null);

  const [showStatusComposer, setShowStatusComposer] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [statusColor, setStatusColor] = useState(STATUS_COLORS[0].hex);
  const [statusImage, setStatusImage] = useState<string | null>(null);
  const [statusIsGif, setStatusIsGif] = useState(false);
  const [statusSongData, setStatusSongData] = useState<string | null>(null);
  const [statusSongTitle, setStatusSongTitle] = useState('');
  const [statusSongArtist, setStatusSongArtist] = useState('');
  const [statusSongDuration, setStatusSongDuration] = useState<number | null>(null);
  const [audienceMode, setAudienceMode] = useState<AudienceMode>('ALL');
  const [selectedAudienceUids, setSelectedAudienceUids] = useState<string[]>([]);
  const [statusError, setStatusError] = useState('');
  const [postingStatus, setPostingStatus] = useState(false);
  const statusFileRef = useRef<HTMLInputElement | null>(null);
  const statusSongRef = useRef<HTMLInputElement | null>(null);

  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [channelPosts, setChannelPosts] = useState<ChannelPost[]>([]);
  const [channelDraft, setChannelDraft] = useState('');
  const [showNewChannel, setShowNewChannel] = useState(false);
  const [chName, setChName] = useState('');
  const [chDesc, setChDesc] = useState('');

  const activeChannel = channels.find((c) => c.id === activeChannelId) || null;
  const liveViewerStatus = viewerStatus
    ? statuses.find((s) => s.id === viewerStatus.id) || viewerStatus
    : null;
  const otherContacts = publicUsers.filter((u) => u.userId !== myUid);

  useEffect(() => {
    if (!activeChannelId) {
      setChannelPosts([]);
      return;
    }
    const q = query(
      collection(db, 'channels', activeChannelId, 'posts'),
      where('visibility', '==', 'PUBLIC'),
      limit(50),
    );
    const unsub = onSnapshot(q, (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data({ serverTimestamps: 'estimate' }) as Omit<ChannelPost, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      setChannelPosts(items);
    });
    return unsub;
  }, [activeChannelId]);

  useEffect(() => {
    const el = songAudioRef.current;
    if (!el) return;
    if (liveViewerStatus?.songData) {
      el.currentTime = 0;
      el.play()
        .then(() => setSongPlaying(true))
        .catch(() => setSongPlaying(false));
    } else {
      el.pause();
      setSongPlaying(false);
    }
    return () => {
      el.pause();
    };
  }, [liveViewerStatus?.id, liveViewerStatus?.songData]);

  const myStatuses = statuses.filter((s) => s.authorId === myUid);
  const otherStatuses = statuses.filter((s) => s.authorId !== myUid);

  const handleStatusImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusError('');
    try {
      if (file.type === 'image/gif') {
        const dataUrl = await blobToDataUrl(file);
        if (dataUrl.length > 895_000) {
          setStatusError('GIF is too large. Please pick a smaller GIF (under ~650 KB).');
          return;
        }
        setStatusImage(dataUrl);
        setStatusIsGif(true);
      } else {
        const dataUrl = await compressImageToDataUrl(file, 1080, 680_000);
        setStatusImage(dataUrl);
        setStatusIsGif(false);
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Could not load image.');
    }
  };

  const handleStatusSong = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusError('');
    try {
      const dataUrl = await blobToDataUrl(file);
      if (dataUrl.length > 690_000) {
        setStatusError('Audio clip is too large. Please choose a clip under ~500 KB.');
        return;
      }
      setStatusSongData(dataUrl);
      const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 100);
      setStatusSongTitle((prev) => prev || cleanName || 'Audio clip');
      setStatusSongDuration(null);
      const probe = new Audio(dataUrl);
      probe.onloadedmetadata = () => {
        if (Number.isFinite(probe.duration)) {
          setStatusSongDuration(Math.max(1, Math.min(600, Math.round(probe.duration))));
        }
      };
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Could not read audio file.');
    }
  };

  const resetComposer = () => {
    setStatusText('');
    setStatusImage(null);
    setStatusIsGif(false);
    setStatusSongData(null);
    setStatusSongTitle('');
    setStatusSongArtist('');
    setStatusSongDuration(null);
    setAudienceMode('ALL');
    setSelectedAudienceUids([]);
    setStatusError('');
    setShowStatusComposer(false);
  };

  const submitStatus = async () => {
    if (!statusText.trim() && !statusImage) return;
    setPostingStatus(true);
    setStatusError('');
    try {
      const allowedUids =
        audienceMode === 'ONLY'
          ? selectedAudienceUids
          : audienceMode === 'EXCEPT'
            ? otherContacts
                .map((u) => u.userId)
                .filter((id) => !selectedAudienceUids.includes(id))
            : [];
      await onPostStatus({
        statusType: statusImage ? (statusIsGif ? 'GIF' : 'IMAGE') : 'TEXT',
        text: statusText.trim(),
        backgroundColorHex: statusColor,
        mediaData: statusImage,
        songData: statusSongData,
        songTitle: statusSongTitle.trim() || undefined,
        songArtist: statusSongArtist.trim() || undefined,
        songDurationSec: statusSongDuration,
        audienceMode,
        allowedUids,
      });
      resetComposer();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Could not post status.');
    } finally {
      setPostingStatus(false);
    }
  };

  const openViewer = (status: StatusUpdate) => {
    setShowViewersList(false);
    setViewerStatus(status);
    onMarkStatusViewed(status);
  };

  const toggleAudienceUid = (targetUid: string) => {
    setSelectedAudienceUids((prev) =>
      prev.includes(targetUid) ? prev.filter((id) => id !== targetUid) : [...prev, targetUid],
    );
  };

  const toggleSongPlayback = () => {
    const el = songAudioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().then(() => setSongPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setSongPlaying(false);
    }
  };

  const formatViewTime = (tsMs?: number) => {
    if (!tsMs) return '';
    return new Date(tsMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="flex h-full w-full flex-col lg:flex-row bg-white dark:bg-[#111B21]">
      {/* Left list column */}
      <div className="flex h-full w-full lg:w-[360px] shrink-0 flex-col border-r border-[#E9EDEF] dark:border-[#222D34]">
        <div className="flex h-[60px] shrink-0 items-center justify-between border-b border-[#E9EDEF] dark:border-[#222D34] px-4">
          <h2 className="font-display text-xl font-bold tracking-tight">Updates</h2>
          <button
            type="button"
            onClick={() => setShowStatusComposer(true)}
            className="vc-press inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
            style={{ backgroundColor: 'var(--vc-accent)' }}
          >
            <Plus className="h-3.5 w-3.5" /> Status
          </button>
        </div>

        <div className="flex-1 overflow-y-auto vc-scroll">
          {/* Statuses */}
          <div className="border-b border-[#E9EDEF] dark:border-[#222D34] px-4 py-4">
            <h3 className="text-xs font-semibold text-[#667781] dark:text-[#8696A0] mb-3">
              Status updates
            </h3>
            <button
              type="button"
              onClick={() =>
                myStatuses.length > 0 ? openViewer(myStatuses[0]) : setShowStatusComposer(true)
              }
              className="vc-row-press flex w-full items-center gap-3 rounded-lg py-2 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60 px-1"
            >
              <Avatar
                name={myName}
                src={myPhotoUrl}
                size={46}
                ringColor={myStatuses.length > 0 ? 'var(--vc-accent)' : undefined}
              />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  <span>My status</span>
                  {myStatuses[0]?.visibility === 'PRIVATE' && (
                    <Lock className="h-3 w-3 text-[#667781]" />
                  )}
                  {myStatuses[0]?.songData && (
                    <Music className="h-3 w-3 text-[var(--vc-accent)]" />
                  )}
                </p>
                <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                  {myStatuses.length > 0
                    ? `${myStatuses.length} active · ${formatRelativeTime(myStatuses[0].createdAt)}`
                    : 'Tap to add a status update'}
                </p>
              </div>
            </button>

            {otherStatuses.length > 0 && (
              <div className="mt-2 space-y-1">
                {otherStatuses.map((st, idx) => {
                  const seen = (st.viewedBy || []).includes(myUid);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => openViewer(st)}
                      style={{ animationDelay: `${Math.min(idx, 8) * 40}ms` }}
                      className="vc-row-in vc-row-press flex w-full items-center gap-3 rounded-lg px-1 py-2 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60"
                    >
                      <Avatar
                        name={st.authorName}
                        src={st.authorPhotoUrl}
                        size={44}
                        ringColor={seen ? '#8696A0' : 'var(--vc-accent)'}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                          <span className="truncate">{st.authorName}</span>
                          {st.visibility === 'PRIVATE' && (
                            <Lock className="h-3 w-3 shrink-0 text-[#667781]" />
                          )}
                          {st.songData && (
                            <Music className="h-3 w-3 shrink-0 text-[var(--vc-accent)]" />
                          )}
                        </p>
                        <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                          {formatRelativeTime(st.createdAt)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Channels */}
          <div className="px-4 py-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#667781] dark:text-[#8696A0]">
                Channels
              </h3>
              <button
                type="button"
                onClick={() => setShowNewChannel(true)}
                className="text-xs font-medium hover:underline"
                style={{ color: 'var(--vc-accent)' }}
              >
                + Create
              </button>
            </div>
            {channels.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#667781] dark:text-[#8696A0]">
                No public channels yet. Create the first one to broadcast updates.
              </p>
            ) : (
              <div className="space-y-1">
                {channels.map((ch, idx) => {
                  const following = (ch.followerUids || []).includes(myUid);
                  const active = ch.id === activeChannelId;
                  return (
                    <div
                      key={ch.id}
                      onClick={() => setActiveChannelId(ch.id)}
                      style={{ animationDelay: `${Math.min(idx, 8) * 40}ms` }}
                      className={`vc-row-in vc-row-press flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 ${
                        active ? 'bg-[#F0F2F5] dark:bg-[#2A3942]' : 'hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60'
                      }`}
                    >
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
                        style={{ backgroundColor: 'var(--vc-accent)' }}
                      >
                        <Radio className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{ch.name}</p>
                        <p className="truncate text-xs text-[#667781] dark:text-[#8696A0]">
                          {ch.followerCount} followers · {ch.lastPostText}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFollowChannel(ch);
                        }}
                        className={`vc-press shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ${
                          following
                            ? 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#667781]'
                            : 'bg-[var(--vc-chip-bg)] text-[var(--vc-chip-text)]'
                        }`}
                      >
                        {following ? 'Following' : 'Follow'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right Detail Pane */}
      <div className="hidden lg:flex flex-1 flex-col bg-[#F7F8FA] dark:bg-[#0B141A]">
        {activeChannel ? (
          <>
            <header className="flex h-[60px] items-center justify-between border-b border-[#E9EDEF] dark:border-[#222D34] bg-white dark:bg-[#111B21] px-5">
              <div>
                <h3 className="font-display text-base font-semibold">{activeChannel.name}</h3>
                <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                  {activeChannel.followerCount} followers · {activeChannel.description || 'Public channel'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleFollowChannel(activeChannel)}
                className="rounded-lg px-4 py-1.5 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--vc-accent)' }}
              >
                {(activeChannel.followerUids || []).includes(myUid) ? 'Following' : 'Follow'}
              </button>
            </header>
            <div className="flex-1 overflow-y-auto vc-scroll p-6 space-y-3">
              {channelPosts.length === 0 ? (
                <p className="py-12 text-center text-sm text-[#667781] dark:text-[#8696A0]">
                  No broadcasts posted yet.
                </p>
              ) : (
                channelPosts.map((post, idx) => (
                  <div
                    key={post.id}
                    style={{ animationDelay: `${Math.min(idx, 8) * 45}ms` }}
                    className="vc-card-rise vc-card-hover max-w-xl rounded-xl border border-[#E9EDEF] dark:border-[#222D34] bg-white dark:bg-[#202C33] p-4 shadow-xs"
                  >
                    <p className="whitespace-pre-wrap text-sm">{post.text}</p>
                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        {QUICK_REACTIONS.slice(0, 4).map((em) => {
                          const count = Object.values(post.reactions || {}).filter((r) => r === em).length;
                          return (
                            <button
                              key={`${em}-${count}`}
                              type="button"
                              onClick={() =>
                                onReactChannelPost(activeChannel.id, post.id, post.reactions || {}, em)
                              }
                              className={`vc-press rounded-md bg-[#F0F2F5] dark:bg-[#182229] px-2 py-0.5 text-xs ${
                                count > 0 ? 'vc-reaction-pop' : ''
                              }`}
                            >
                              {em} {count > 0 ? count : ''}
                            </button>
                          );
                        })}
                      </div>
                      <span className="font-mono-tabular text-[11px] text-[#667781]">
                        {formatRelativeTime(post.createdAt)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
            {activeChannel.ownerId === myUid && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!channelDraft.trim()) return;
                  await onPostToChannel(activeChannel.id, channelDraft.trim());
                  setChannelDraft('');
                }}
                className="flex items-center gap-2 border-t border-[#E9EDEF] dark:border-[#222D34] bg-white dark:bg-[#111B21] p-3"
              >
                <input
                  value={channelDraft}
                  onChange={(e) => setChannelDraft(e.target.value)}
                  placeholder="Broadcast an update to followers…"
                  className="flex-1 rounded-lg bg-[#F0F2F5] dark:bg-[#202C33] px-4 py-2 text-sm outline-none"
                />
                <button
                  type="submit"
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: 'var(--vc-accent)' }}
                >
                  <SendHorizontal className="h-4 w-4" />
                </button>
              </form>
            )}
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
            <Radio className="vc-float-gentle h-10 w-10 text-[#8696A0]/60 mb-3" />
            <h3 className="font-display text-lg font-semibold">Status &amp; Channels</h3>
            <p className="mt-1 max-w-sm text-sm text-[#667781] dark:text-[#8696A0]">
              Share a 24-hour status story with music &amp; audience privacy, or select a public channel on the left.
            </p>
          </div>
        )}
      </div>

      {/* Status Composer Modal */}
      {showStatusComposer && (
        <ModalShell title="New status update" onClose={resetComposer}>
          <input
            ref={statusFileRef}
            type="file"
            accept="image/*,image/gif"
            className="hidden"
            onChange={(e) => void handleStatusImage(e)}
          />
          <input
            ref={statusSongRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => void handleStatusSong(e)}
          />
          <div
            className="relative flex min-h-[200px] flex-col items-center justify-center overflow-hidden rounded-xl p-6 text-center text-white"
            style={{ backgroundColor: argbHexToCss(statusColor) }}
          >
            {statusImage && (
              <img
                src={statusImage}
                alt="Status preview"
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
            <textarea
              rows={4}
              maxLength={500}
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder="Share what's on your mind…"
              className={`relative z-10 w-full resize-none bg-transparent text-center font-display text-xl font-semibold placeholder:text-white/70 outline-none ${
                statusImage ? 'rounded-lg bg-black/40 p-3' : ''
              }`}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {STATUS_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setStatusColor(c.hex)}
                  className={`h-6 w-6 rounded-full border-2 ${
                    statusColor === c.hex ? 'border-[#111B21] dark:border-white scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c.css }}
                  aria-label={c.label}
                />
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => statusFileRef.current?.click()}
                className="vc-press inline-flex items-center gap-1.5 rounded-lg bg-[#F0F2F5] dark:bg-[#202C33] px-2.5 py-1.5 text-xs font-medium"
              >
                <ImageIcon className="h-3.5 w-3.5" /> Photo / GIF
              </button>
              <button
                type="button"
                onClick={() => statusSongRef.current?.click()}
                className="vc-press inline-flex items-center gap-1.5 rounded-lg bg-[#F0F2F5] dark:bg-[#202C33] px-2.5 py-1.5 text-xs font-medium"
              >
                <Music className="h-3.5 w-3.5" /> Music
              </button>
            </div>
          </div>

          {statusSongData && (
            <div className="mt-3 space-y-2 rounded-xl border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] p-2.5">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="inline-flex items-center gap-1.5 text-[var(--vc-accent)]">
                  <Music className="h-3.5 w-3.5" /> Attached music clip
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStatusSongData(null);
                    setStatusSongTitle('');
                    setStatusSongArtist('');
                    setStatusSongDuration(null);
                  }}
                  className="text-[#667781] hover:text-red-500"
                >
                  Remove
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  maxLength={100}
                  value={statusSongTitle}
                  onChange={(e) => setStatusSongTitle(e.target.value)}
                  placeholder="Song title"
                  className="rounded-lg border border-[#E9EDEF] dark:border-[#374248] bg-white dark:bg-[#111B21] px-2.5 py-1.5 text-xs outline-none"
                />
                <input
                  maxLength={80}
                  value={statusSongArtist}
                  onChange={(e) => setStatusSongArtist(e.target.value)}
                  placeholder="Artist (optional)"
                  className="rounded-lg border border-[#E9EDEF] dark:border-[#374248] bg-white dark:bg-[#111B21] px-2.5 py-1.5 text-xs outline-none"
                />
              </div>
            </div>
          )}

          {/* Audience Privacy */}
          <div className="mt-3 space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-medium text-[#667781] dark:text-[#8696A0]">
              <Lock className="h-3 w-3" /> Who can see this status
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'Everyone' },
                  { id: 'ONLY', label: 'Only share with' },
                  { id: 'EXCEPT', label: 'Share except' },
                ] as { id: AudienceMode; label: string }[]
              ).map((opt) => {
                const active = audienceMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAudienceMode(opt.id);
                      setSelectedAudienceUids([]);
                    }}
                    className={`vc-press rounded-lg px-2 py-1.5 text-[11px] font-medium ${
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
            {audienceMode !== 'ALL' && (
              <div className="max-h-28 overflow-y-auto vc-scroll space-y-1 rounded-lg border border-[#E9EDEF] dark:border-[#222D34] p-2">
                {otherContacts.length === 0 ? (
                  <p className="py-1 text-center text-[11px] text-[#667781]">
                    No other contacts available yet.
                  </p>
                ) : (
                  otherContacts.map((u) => (
                    <label
                      key={u.userId}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1 text-xs hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Avatar name={u.displayName} src={u.photoUrl} size={22} />
                        <span className="truncate">{u.displayName}</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={selectedAudienceUids.includes(u.userId)}
                        onChange={() => toggleAudienceUid(u.userId)}
                        className="h-3.5 w-3.5 accent-[var(--vc-accent)]"
                      />
                    </label>
                  ))
                )}
              </div>
            )}
          </div>

          {statusError && <p className="mt-2 text-xs text-red-500">{statusError}</p>}

          <button
            type="button"
            disabled={postingStatus || (!statusText.trim() && !statusImage)}
            onClick={submitStatus}
            className="mt-4 w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            style={{ backgroundColor: 'var(--vc-accent)' }}
          >
            {postingStatus ? 'Posting…' : 'Post status'}
          </button>
        </ModalShell>
      )}

      {/* New Channel Modal */}
      {showNewChannel && (
        <ModalShell title="Create channel" onClose={() => setShowNewChannel(false)}>
          <div className="space-y-4">
            <input
              autoFocus
              maxLength={80}
              value={chName}
              onChange={(e) => setChName(e.target.value)}
              placeholder="Channel name"
              className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm outline-none"
            />
            <textarea
              rows={3}
              maxLength={300}
              value={chDesc}
              onChange={(e) => setChDesc(e.target.value)}
              placeholder="Channel description"
              className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm outline-none"
            />
            <button
              type="button"
              disabled={!chName.trim()}
              onClick={async () => {
                const id = await onCreateChannel(chName.trim(), chDesc.trim());
                setChName('');
                setChDesc('');
                setShowNewChannel(false);
                setActiveChannelId(id);
              }}
              className="w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--vc-accent)' }}
            >
              Create channel
            </button>
          </div>
        </ModalShell>
      )}

      {/* Status Viewer Overlay */}
      {liveViewerStatus && (
        <div className="vc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
          {liveViewerStatus.songData && (
            <audio
              ref={songAudioRef}
              src={liveViewerStatus.songData}
              loop
              onPlay={() => setSongPlaying(true)}
              onPause={() => setSongPlaying(false)}
            />
          )}
          <div
            className="vc-modal-pop relative flex h-[82vh] w-full max-w-md flex-col justify-between overflow-hidden rounded-2xl p-6 text-white"
            style={{ backgroundColor: argbHexToCss(liveViewerStatus.backgroundColorHex) }}
          >
            {liveViewerStatus.mediaData && (
              <img
                src={liveViewerStatus.mediaData}
                alt="Status media"
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/65" />

            <div className="relative z-10 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Avatar
                    name={liveViewerStatus.authorName}
                    src={liveViewerStatus.authorPhotoUrl}
                    size={36}
                  />
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      <span>{liveViewerStatus.authorName}</span>
                      {liveViewerStatus.statusType === 'GIF' && (
                        <span className="rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-bold">
                          GIF
                        </span>
                      )}
                      {liveViewerStatus.visibility === 'PRIVATE' && (
                        <Lock className="h-3 w-3 text-white/80" />
                      )}
                    </p>
                    <p className="text-xs text-white/80">
                      {formatRelativeTime(liveViewerStatus.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {liveViewerStatus.authorId === myUid && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteStatus(liveViewerStatus.id);
                        setViewerStatus(null);
                      }}
                      className="rounded-lg p-2 hover:bg-white/15"
                      aria-label="Delete status"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewerStatus(null)}
                    className="rounded-lg p-2 hover:bg-white/15"
                    aria-label="Close"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {liveViewerStatus.songData && (
                <button
                  type="button"
                  onClick={toggleSongPlayback}
                  className="inline-flex max-w-full items-center gap-2 rounded-full bg-black/45 px-3 py-1.5 text-xs backdrop-blur-md hover:bg-black/60"
                >
                  {songPlaying ? (
                    <Pause className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Play className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <Music className="h-3 w-3 shrink-0 text-emerald-300" />
                  <span className="truncate font-medium">
                    {liveViewerStatus.songTitle || 'Audio clip'}
                    {liveViewerStatus.songArtist ? ` · ${liveViewerStatus.songArtist}` : ''}
                  </span>
                </button>
              )}
            </div>

            {liveViewerStatus.text && (
              <p className="relative z-10 text-center font-display text-2xl font-bold drop-shadow-md">
                {liveViewerStatus.text}
              </p>
            )}

            <div className="relative z-10 space-y-2">
              {liveViewerStatus.authorId === myUid ? (
                <>
                  {showViewersList && (
                    <div className="vc-drawer-up max-h-48 overflow-y-auto vc-scroll rounded-xl bg-black/65 p-3 backdrop-blur-md space-y-2">
                      {(liveViewerStatus.viewedBy || []).length === 0 ? (
                        <p className="text-center text-xs text-white/75">No views yet</p>
                      ) : (
                        (liveViewerStatus.viewedBy || []).map((vUid) => {
                          const viewer = publicUsers.find((u) => u.userId === vUid);
                          const rx = liveViewerStatus.reactions?.[vUid];
                          const ts = liveViewerStatus.viewerTimestamps?.[vUid];
                          return (
                            <div
                              key={vUid}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <Avatar
                                  name={viewer?.displayName || vUid.slice(0, 8)}
                                  src={viewer?.photoUrl}
                                  size={26}
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-medium">
                                    {viewer?.displayName || 'VerdeChat User'}
                                  </p>
                                  {ts && (
                                    <p className="text-[10px] text-white/70">
                                      {formatViewTime(ts)}
                                    </p>
                                  )}
                                </div>
                              </div>
                              {rx && <span className="text-base">{rx}</span>}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowViewersList((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5 text-xs backdrop-blur-md hover:bg-black/60"
                  >
                    <Eye className="h-4 w-4" />
                    <span className="font-mono-tabular">
                      {(liveViewerStatus.viewedBy || []).length} views
                    </span>
                    {Object.keys(liveViewerStatus.reactions || {}).length > 0 && (
                      <span className="ml-1 text-white/80">
                        · {Object.keys(liveViewerStatus.reactions || {}).length} reactions
                      </span>
                    )}
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-1.5">
                  {QUICK_REACTIONS.slice(0, 5).map((em, idx) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => onReactStatus(liveViewerStatus, em)}
                      style={{ animationDelay: `${idx * 45}ms` }}
                      className={`vc-emoji-stagger vc-press rounded-full px-2.5 py-1 text-base backdrop-blur-sm ${
                        liveViewerStatus.reactions?.[myUid] === em
                          ? 'bg-white/40 ring-1 ring-white'
                          : 'bg-white/15 hover:bg-white/25'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
