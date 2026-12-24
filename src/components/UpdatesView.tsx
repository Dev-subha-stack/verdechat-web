import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Check,
  ChevronLeft,
  ChevronRight,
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
  Type,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import {
  blobToDataUrl,
  compressImageToDataUrl,
  formatRelativeTime,
  formatStatusTime,
} from '../lib/media';
import type { AudienceMode, Channel, ChannelPost, StatusType, StatusUpdate, UserPublic } from '../types';
import {
  argbHexToCss,
  formatStatusTimeRemaining,
  getStatusCreatedAtMillis,
  getStatusExpiresAtMillis,
  isStatusExpiredAt,
  QUICK_REACTIONS,
  STATUS_COLORS,
} from '../types';
import { Avatar } from './Avatar';
import { ModalShell } from './Modals';

const STORY_DURATION_MS = 6000;

interface StatusGroup {
  authorId: string;
  authorName: string;
  authorPhotoUrl?: string | null;
  items: StatusUpdate[];
  latest: StatusUpdate;
  allSeen: boolean;
  unseenCount: number;
}

interface SegmentedRingAvatarProps {
  name: string;
  src?: string | null;
  size: number;
  segments: StatusUpdate[];
  myUid: string;
  isMine?: boolean;
}

function SegmentedRingAvatar({ name, src, size, segments, myUid, isMine }: SegmentedRingAvatarProps) {
  const count = Math.min(Math.max(segments.length, 0), 12);
  const strokeWidth = 2.6;
  const ringSize = size + 8;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const gap = count > 1 ? 5 : 0;
  const segLen = count > 0 ? Math.max(2, (circumference - gap * count) / count) : 0;

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: ringSize, height: ringSize }}>
      {count > 0 && (
        <svg
          width={ringSize}
          height={ringSize}
          viewBox={`0 0 ${ringSize} ${ringSize}`}
          className="absolute inset-0 -rotate-90"
          aria-hidden="true"
        >
          {Array.from({ length: count }).map((_, i) => {
            const st = segments[i];
            const seen = isMine ? false : (st?.viewedBy || []).includes(myUid);
            const dashOffset = -(i * (segLen + gap));
            return (
              <circle
                key={st?.id || i}
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke={seen ? '#8696A0' : '#25D366'}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={`${segLen} ${circumference}`}
                strokeDashoffset={dashOffset}
                className="transition-colors duration-300"
              />
            );
          })}
        </svg>
      )}
      <Avatar name={name} src={src} size={size} />
    </div>
  );
}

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
  onReplyStatus?: (status: StatusUpdate, replyText: string) => Promise<void>;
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
  onReplyStatus,
  onDeleteStatus,
  onCreateChannel,
  onToggleFollowChannel,
  onPostToChannel,
  onReactChannelPost,
}: UpdatesViewProps) {
  const [viewerAuthorId, setViewerAuthorId] = useState<string | null>(null);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [storyProgress, setStoryProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [showViewersList, setShowViewersList] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replySentToast, setReplySentToast] = useState(false);
  const [replyFocused, setReplyFocused] = useState(false);
  const [songPlaying, setSongPlaying] = useState(false);
  const songAudioRef = useRef<HTMLAudioElement | null>(null);

  const [showAddStatusSheet, setShowAddStatusSheet] = useState(false);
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

  const [nowMs, setNowMs] = useState(() => Date.now());
  const activeChannel = channels.find((c) => c.id === activeChannelId) || null;
  const otherContacts = useMemo(
    () => publicUsers.filter((u) => u.userId !== myUid),
    [publicUsers, myUid],
  );

  // Real-time 24-hour expiration ticker
  useEffect(() => {
    let timeoutId: number | null = null;
    const scheduleTick = () => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      const nextExpiry = statuses
        .map((s) => getStatusExpiresAtMillis(s))
        .filter((ms): ms is number => ms !== null && ms > currentNow)
        .sort((a, b) => a - b)[0];
      const waitMs = nextExpiry
        ? Math.max(1_000, Math.min(60_000, nextExpiry - currentNow + 250))
        : 60_000;
      timeoutId = window.setTimeout(scheduleTick, waitMs);
    };
    scheduleTick();
    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [statuses]);

  const liveStatuses = useMemo(
    () => statuses.filter((s) => !isStatusExpiredAt(s, nowMs)),
    [statuses, nowMs],
  );

  // Group live statuses by author (oldest -> newest inside each author's story sequence)
  const { myGroup, otherRecentGroups, otherViewedGroups, allGroups } = useMemo(() => {
    const map = new Map<string, StatusUpdate[]>();
    for (const st of liveStatuses) {
      const bucket = map.get(st.authorId) || [];
      bucket.push(st);
      map.set(st.authorId, bucket);
    }

    const toGroup = (authorId: string, list: StatusUpdate[]): StatusGroup => {
      const sorted = [...list].sort(
        (a, b) => (getStatusCreatedAtMillis(a) || 0) - (getStatusCreatedAtMillis(b) || 0),
      );
      const latest = sorted[sorted.length - 1];
      const unseenCount = sorted.filter((s) => !(s.viewedBy || []).includes(myUid)).length;
      return {
        authorId,
        authorName: latest.authorName,
        authorPhotoUrl: latest.authorPhotoUrl,
        items: sorted,
        latest,
        allSeen: authorId === myUid ? true : unseenCount === 0,
        unseenCount,
      };
    };

    const mine = map.has(myUid) ? toGroup(myUid, map.get(myUid)!) : null;
    const others: StatusGroup[] = [];
    for (const [authorId, list] of map.entries()) {
      if (authorId === myUid) continue;
      others.push(toGroup(authorId, list));
    }
    others.sort(
      (a, b) => (getStatusCreatedAtMillis(b.latest) || 0) - (getStatusCreatedAtMillis(a.latest) || 0),
    );

    const recent = others.filter((g) => !g.allSeen);
    const viewed = others.filter((g) => g.allSeen);
    const sequence = [...(mine ? [mine] : []), ...recent, ...viewed];
    return {
      myGroup: mine,
      otherRecentGroups: recent,
      otherViewedGroups: viewed,
      allGroups: sequence,
    };
  }, [liveStatuses, myUid]);

  const activeGroup = useMemo(
    () => (viewerAuthorId ? allGroups.find((g) => g.authorId === viewerAuthorId) || null : null),
    [allGroups, viewerAuthorId],
  );
  const activeGroupPos = activeGroup
    ? allGroups.findIndex((g) => g.authorId === activeGroup.authorId)
    : -1;
  const clampedIndex = activeGroup
    ? Math.min(Math.max(viewerIndex, 0), Math.max(0, activeGroup.items.length - 1))
    : 0;
  const liveViewerStatus = activeGroup ? activeGroup.items[clampedIndex] || null : null;

  const closeViewer = useCallback(() => {
    setViewerAuthorId(null);
    setViewerIndex(0);
    setStoryProgress(0);
    setIsPaused(false);
    setShowViewersList(false);
    setReplyDraft('');
    setReplyFocused(false);
    setReplySentToast(false);
  }, []);

  const openGroupViewer = useCallback(
    (group: StatusGroup) => {
      // Jump to the first unseen status for contacts, or first status for your own
      const startIdx =
        group.authorId === myUid
          ? 0
          : Math.max(
              0,
              group.items.findIndex((s) => !(s.viewedBy || []).includes(myUid)),
            );
      setViewerAuthorId(group.authorId);
      setViewerIndex(startIdx);
      setStoryProgress(0);
      setIsPaused(false);
      setShowViewersList(false);
      setReplyDraft('');
      setReplySentToast(false);
    },
    [myUid],
  );

  const goNextStory = useCallback(() => {
    if (!activeGroup) return;
    if (clampedIndex < activeGroup.items.length - 1) {
      setViewerIndex(clampedIndex + 1);
      setStoryProgress(0);
      setShowViewersList(false);
      return;
    }
    const nextGroup = allGroups[activeGroupPos + 1];
    if (nextGroup) {
      const startIdx =
        nextGroup.authorId === myUid
          ? 0
          : Math.max(
              0,
              nextGroup.items.findIndex((s) => !(s.viewedBy || []).includes(myUid)),
            );
      setViewerAuthorId(nextGroup.authorId);
      setViewerIndex(startIdx);
      setStoryProgress(0);
      setShowViewersList(false);
    } else {
      closeViewer();
    }
  }, [activeGroup, activeGroupPos, allGroups, clampedIndex, closeViewer, myUid]);

  const goPrevStory = useCallback(() => {
    if (!activeGroup) return;
    if (clampedIndex > 0) {
      setViewerIndex(clampedIndex - 1);
      setStoryProgress(0);
      setShowViewersList(false);
      return;
    }
    const prevGroup = allGroups[activeGroupPos - 1];
    if (prevGroup) {
      setViewerAuthorId(prevGroup.authorId);
      setViewerIndex(Math.max(0, prevGroup.items.length - 1));
      setStoryProgress(0);
      setShowViewersList(false);
    } else {
      setStoryProgress(0);
    }
  }, [activeGroup, activeGroupPos, allGroups, clampedIndex]);

  // Close viewer if the active status expired or was deleted
  useEffect(() => {
    if (viewerAuthorId && !activeGroup) {
      closeViewer();
    }
  }, [viewerAuthorId, activeGroup, closeViewer]);

  // Keep callback ref fresh so marking viewed doesn't re-fire on parent re-renders
  const onMarkStatusViewedRef = useRef(onMarkStatusViewed);
  useEffect(() => {
    onMarkStatusViewedRef.current = onMarkStatusViewed;
  }, [onMarkStatusViewed]);

  // Mark status as viewed whenever displayed
  useEffect(() => {
    if (liveViewerStatus && liveViewerStatus.authorId !== myUid) {
      onMarkStatusViewedRef.current(liveViewerStatus);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveViewerStatus?.id, liveViewerStatus?.authorId, myUid]);

  // Auto-advance segmented story progress bar
  const effectivelyPaused = isPaused || showViewersList || replyFocused || sendingReply;
  useEffect(() => {
    if (!liveViewerStatus || effectivelyPaused) return;
    const intervalMs = 50;
    const step = (intervalMs / STORY_DURATION_MS) * 100;
    const id = window.setInterval(() => {
      setStoryProgress((prev) => Math.min(100, prev + step));
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [liveViewerStatus?.id, effectivelyPaused]);

  useEffect(() => {
    if (!liveViewerStatus || effectivelyPaused) return;
    if (storyProgress >= 100) {
      goNextStory();
    }
  }, [storyProgress, liveViewerStatus?.id, effectivelyPaused, goNextStory]);

  // Keyboard navigation in story viewer
  useEffect(() => {
    if (!liveViewerStatus) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (replyFocused) {
        if (e.key === 'Escape') {
          setReplyFocused(false);
          (document.activeElement as HTMLElement | null)?.blur?.();
        }
        return;
      }
      if (e.key === 'Escape') closeViewer();
      else if (e.key === 'ArrowRight') goNextStory();
      else if (e.key === 'ArrowLeft') goPrevStory();
      else if (e.key === ' ') {
        e.preventDefault();
        setIsPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [liveViewerStatus, replyFocused, closeViewer, goNextStory, goPrevStory]);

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
    if (liveViewerStatus?.songData && !effectivelyPaused) {
      el.play()
        .then(() => setSongPlaying(true))
        .catch(() => setSongPlaying(false));
    } else if (el && effectivelyPaused) {
      el.pause();
      setSongPlaying(false);
    }
    return () => {
      el.pause();
    };
  }, [liveViewerStatus?.id, liveViewerStatus?.songData, effectivelyPaused]);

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

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    const clean = replyDraft.trim();
    if (!clean || !liveViewerStatus || !onReplyStatus || sendingReply) return;
    setSendingReply(true);
    try {
      await onReplyStatus(liveViewerStatus, clean);
      setReplyDraft('');
      setReplyFocused(false);
      setReplySentToast(true);
      window.setTimeout(() => setReplySentToast(false), 1800);
    } finally {
      setSendingReply(false);
    }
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

  const renderGroupRow = (group: StatusGroup, idx: number) => (
    <button
      key={group.authorId}
      type="button"
      onClick={() => openGroupViewer(group)}
      style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
      className="vc-row-in vc-row-press flex w-full items-center gap-3 rounded-lg px-1 py-2 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60"
    >
      <SegmentedRingAvatar
        name={group.authorName}
        src={group.authorPhotoUrl}
        size={42}
        segments={group.items}
        myUid={myUid}
      />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-medium text-[#111B21] dark:text-[#E9EDEF]">
          <span className="truncate">{group.authorName}</span>
          {group.latest.visibility === 'PRIVATE' && (
            <Lock className="h-3 w-3 shrink-0 text-[#667781]" />
          )}
          {group.latest.songData && (
            <Music className="h-3 w-3 shrink-0 text-[var(--vc-accent)]" />
          )}
        </p>
        <p className="text-xs text-[#667781] dark:text-[#8696A0]">
          {group.items.length > 1 ? `${group.items.length} updates · ` : ''}
          {formatStatusTime(group.latest.createdAt)}
          {formatStatusTimeRemaining(group.latest, nowMs)
            ? ` · ${formatStatusTimeRemaining(group.latest, nowMs)}`
            : ''}
        </p>
      </div>
      {group.unseenCount > 0 && (
        <span className="shrink-0 rounded-full bg-[#25D366] px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-[#0B141A]">
          {group.unseenCount}
        </span>
      )}
    </button>
  );

  return (
    <div className="flex h-full w-full flex-col lg:flex-row bg-white dark:bg-[#111B21]">
      {/* Left list column */}
      <div className="flex h-full w-full lg:w-[360px] shrink-0 flex-col border-r border-[#E9EDEF] dark:border-[#222D34]">
        <div className="flex h-[60px] shrink-0 items-center justify-between border-b border-[#E9EDEF] dark:border-[#222D34] px-4">
          <h2 className="font-display text-xl font-bold tracking-tight">Updates</h2>
          <button
            type="button"
            onClick={() => setShowAddStatusSheet(true)}
            className="vc-press inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
            style={{ backgroundColor: 'var(--vc-accent)' }}
          >
            <Plus className="h-3.5 w-3.5" /> Status
          </button>
        </div>

        <div className="flex-1 overflow-y-auto vc-scroll">
          {/* Statuses */}
          <div className="border-b border-[#E9EDEF] dark:border-[#222D34] px-4 py-4">
            <h3 className="mb-3 text-xs font-semibold text-[#667781] dark:text-[#8696A0]">
              Status
            </h3>

            {/* My Status Row */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  myGroup ? openGroupViewer(myGroup) : setShowAddStatusSheet(true)
                }
                className="vc-row-press flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-2 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60"
              >
                <div className="relative shrink-0">
                  <SegmentedRingAvatar
                    name={myName}
                    src={myPhotoUrl}
                    size={44}
                    segments={myGroup?.items || []}
                    myUid={myUid}
                    isMine
                  />
                  {!myGroup && (
                    <span className="absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white dark:border-[#111B21] bg-[#25D366] text-[#0B141A]">
                      <Plus className="h-3 w-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-sm font-semibold">
                    <span>My status</span>
                    {myGroup?.latest.visibility === 'PRIVATE' && (
                      <Lock className="h-3 w-3 text-[#667781]" />
                    )}
                    {myGroup?.latest.songData && (
                      <Music className="h-3 w-3 text-[var(--vc-accent)]" />
                    )}
                  </p>
                  <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                    {myGroup
                      ? `${formatStatusTime(myGroup.latest.createdAt)}${
                          myGroup.items.length > 1 ? ` · ${myGroup.items.length} updates` : ''
                        }`
                      : 'Tap to add status update'}
                  </p>
                </div>
              </button>
              {myGroup && (
                <button
                  type="button"
                  onClick={() => setShowAddStatusSheet(true)}
                  className="vc-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] hover:opacity-85"
                  title="Add another status"
                  aria-label="Add another status"
                >
                  <Plus className="h-4 w-4" />
                </button>
              )}
            </div>

            {otherRecentGroups.length > 0 && (
              <div className="mt-4">
                <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#667781] dark:text-[#8696A0]">
                  Recent updates
                </p>
                <div className="space-y-0.5">
                  {otherRecentGroups.map((g, i) => renderGroupRow(g, i))}
                </div>
              </div>
            )}

            {otherViewedGroups.length > 0 && (
              <div className="mt-4">
                <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#667781] dark:text-[#8696A0]">
                  Viewed updates
                </p>
                <div className="space-y-0.5 opacity-80">
                  {otherViewedGroups.map((g, i) => renderGroupRow(g, i))}
                </div>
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

      {/* Right Detail Pane: Channel OR Interactive Status Story Cards */}
      <div className="hidden lg:flex flex-1 flex-col bg-[#F7F8FA] dark:bg-[#0B141A] overflow-hidden">
        {activeChannel ? (
          <>
            <header className="flex h-[60px] items-center justify-between border-b border-[#E9EDEF] dark:border-[#222D34] bg-white dark:bg-[#111B21] px-5">
              <div>
                <h3 className="font-display text-base font-semibold">{activeChannel.name}</h3>
                <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                  {activeChannel.followerCount} followers · {activeChannel.description || 'Public channel'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveChannelId(null)}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#667781] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
                >
                  Back to Status
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFollowChannel(activeChannel)}
                  className="rounded-lg px-4 py-1.5 text-xs font-semibold text-white"
                  style={{ backgroundColor: 'var(--vc-accent)' }}
                >
                  {(activeChannel.followerUids || []).includes(myUid) ? 'Following' : 'Follow'}
                </button>
              </div>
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
          <div className="flex flex-1 flex-col overflow-y-auto vc-scroll p-6 xl:p-8">
            <div className="mb-6 flex items-end justify-between">
              <div>
                <h3 className="font-display text-2xl font-bold tracking-tight text-[#111B21] dark:text-[#E9EDEF]">
                  Status Stories
                </h3>
                <p className="mt-1 text-sm text-[#667781] dark:text-[#8696A0]">
                  Tap any card to watch 24-hour stories, react, or reply directly in chat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddStatusSheet(true)}
                className="vc-press inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-xs"
                style={{ backgroundColor: 'var(--vc-accent)' }}
              >
                <Plus className="h-4 w-4" /> Post status
              </button>
            </div>

            <div className="grid grid-cols-2 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
              {/* Create Status Card */}
              <button
                type="button"
                onClick={() => setShowAddStatusSheet(true)}
                className="vc-card-hover group relative flex h-56 flex-col items-center justify-center gap-3 overflow-hidden rounded-2xl border-2 border-dashed border-[#D1D7DB] dark:border-[#2A3942] bg-white dark:bg-[#111B21] p-4 text-center hover:border-[var(--vc-accent)]"
              >
                <div className="relative">
                  <Avatar name={myName} src={myPhotoUrl} size={60} />
                  <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white dark:border-[#111B21] bg-[#25D366] text-[#0B141A]">
                    <Plus className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                    Add status
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#667781] dark:text-[#8696A0]">
                    Text, photo, GIF or music
                  </p>
                </div>
              </button>

              {/* Story Cards for every active author */}
              {allGroups.map((group) => {
                const st = group.latest;
                const isMine = group.authorId === myUid;
                return (
                  <button
                    key={group.authorId}
                    type="button"
                    onClick={() => openGroupViewer(group)}
                    style={{ backgroundColor: argbHexToCss(st.backgroundColorHex) }}
                    className="vc-card-rise vc-card-hover group relative flex h-56 flex-col justify-between overflow-hidden rounded-2xl p-3.5 text-left text-white shadow-sm"
                  >
                    {st.mediaData && (
                      <img
                        src={st.mediaData}
                        alt={st.text || group.authorName}
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/15 to-black/75" />

                    <div className="relative z-10 flex items-start justify-between">
                      <SegmentedRingAvatar
                        name={group.authorName}
                        src={group.authorPhotoUrl}
                        size={36}
                        segments={group.items}
                        myUid={myUid}
                        isMine={isMine}
                      />
                      <div className="flex items-center gap-1">
                        {st.songData && (
                          <span className="rounded-full bg-black/50 p-1 backdrop-blur-xs">
                            <Music className="h-3 w-3 text-[#25D366]" />
                          </span>
                        )}
                        {group.items.length > 1 && (
                          <span className="rounded-full bg-black/55 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold backdrop-blur-xs">
                            {group.items.length}
                          </span>
                        )}
                      </div>
                    </div>

                    {!st.mediaData && st.text && (
                      <p className="relative z-10 line-clamp-3 font-display text-sm font-bold leading-snug drop-shadow-sm">
                        {st.text}
                      </p>
                    )}

                    <div className="relative z-10">
                      <p className="truncate text-xs font-semibold">
                        {isMine ? 'My status' : group.authorName}
                      </p>
                      <p className="text-[10.5px] text-white/80">
                        {formatStatusTime(st.createdAt)}
                        {formatStatusTimeRemaining(st, nowMs)
                          ? ` · ${formatStatusTimeRemaining(st, nowMs)}`
                          : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Add Status Quick Action Sheet */}
      {showAddStatusSheet && (
        <ModalShell title="Add status" onClose={() => setShowAddStatusSheet(false)} maxWidth="max-w-sm">
          <div className="grid grid-cols-3 gap-3 py-2">
            <button
              type="button"
              onClick={() => {
                setShowAddStatusSheet(false);
                setShowStatusComposer(true);
              }}
              className="vc-press flex flex-col items-center gap-2 rounded-2xl bg-[#F0F2F5] dark:bg-[#202C33] p-4 hover:opacity-90"
            >
              <span
                className="flex h-11 w-11 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: 'var(--vc-accent)' }}
              >
                <Type className="h-5 w-5" />
              </span>
              <span className="text-xs font-semibold">Text</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddStatusSheet(false);
                setShowStatusComposer(true);
                window.setTimeout(() => statusFileRef.current?.click(), 80);
              }}
              className="vc-press flex flex-col items-center gap-2 rounded-2xl bg-[#F0F2F5] dark:bg-[#202C33] p-4 hover:opacity-90"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-500 text-white">
                <ImageIcon className="h-5 w-5" />
              </span>
              <span className="text-xs font-semibold">Photo / GIF</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddStatusSheet(false);
                setShowStatusComposer(true);
                window.setTimeout(() => statusSongRef.current?.click(), 80);
              }}
              className="vc-press flex flex-col items-center gap-2 rounded-2xl bg-[#F0F2F5] dark:bg-[#202C33] p-4 hover:opacity-90"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-500 text-white">
                <Music className="h-5 w-5" />
              </span>
              <span className="text-xs font-semibold">Music</span>
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-[#667781] dark:text-[#8696A0]">
            Status updates disappear after 24 hours.
          </p>
        </ModalShell>
      )}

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

      {/* Full Story Sequence Viewer Overlay */}
      {liveViewerStatus && activeGroup && (
        <div
          className="vc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-2 sm:p-4"
          onClick={closeViewer}
        >
          {liveViewerStatus.songData && (
            <audio
              ref={songAudioRef}
              src={liveViewerStatus.songData}
              loop
              onPlay={() => setSongPlaying(true)}
              onPause={() => setSongPlaying(false)}
            />
          )}

          {/* Desktop Prev Arrow */}
          {(clampedIndex > 0 || activeGroupPos > 0) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrevStory();
              }}
              className="hidden sm:flex mr-3 h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md hover:bg-white/25"
              aria-label="Previous status"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}

          <div
            className="vc-modal-pop relative flex h-[86vh] w-full max-w-md flex-col justify-between overflow-hidden rounded-2xl p-4 sm:p-5 text-white shadow-2xl"
            style={{ backgroundColor: argbHexToCss(liveViewerStatus.backgroundColorHex) }}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => {
              const target = e.target as HTMLElement | null;
              if (target?.closest('button, input, form, a')) return;
              setIsPaused(true);
            }}
            onPointerUp={() => setIsPaused(false)}
            onPointerLeave={() => setIsPaused(false)}
          >
            {liveViewerStatus.mediaData && (
              <img
                src={liveViewerStatus.mediaData}
                alt="Status media"
                className="absolute inset-0 h-full w-full object-cover select-none"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/75 pointer-events-none" />

            {/* Left/Right tap zones for quick story stepping */}
            <button
              type="button"
              onClick={goPrevStory}
              className="absolute inset-y-20 left-0 z-10 w-1/3 cursor-pointer opacity-0"
              aria-label="Previous story"
            />
            <button
              type="button"
              onClick={goNextStory}
              className="absolute inset-y-20 right-0 z-10 w-1/3 cursor-pointer opacity-0"
              aria-label="Next story"
            />

            {/* Header: Segmented progress bars + Author info */}
            <div className="relative z-20 space-y-2.5">
              <div className="flex items-center gap-1">
                {activeGroup.items.map((seg, i) => {
                  const pct = i < clampedIndex ? 100 : i === clampedIndex ? storyProgress : 0;
                  return (
                    <div
                      key={seg.id}
                      className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30"
                    >
                      <div
                        className="h-full rounded-full bg-white transition-[width] duration-75 ease-linear"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar
                    name={liveViewerStatus.authorName}
                    src={liveViewerStatus.authorPhotoUrl}
                    size={36}
                  />
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                      <span className="truncate">
                        {liveViewerStatus.authorId === myUid ? 'My status' : liveViewerStatus.authorName}
                      </span>
                      {liveViewerStatus.statusType === 'GIF' && (
                        <span className="rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-bold">
                          GIF
                        </span>
                      )}
                      {liveViewerStatus.visibility === 'PRIVATE' && (
                        <Lock className="h-3 w-3 shrink-0 text-white/80" />
                      )}
                    </p>
                    <p className="text-xs text-white/80">
                      {formatStatusTime(liveViewerStatus.createdAt)}
                      {formatStatusTimeRemaining(liveViewerStatus, nowMs)
                        ? ` · ${formatStatusTimeRemaining(liveViewerStatus, nowMs)}`
                        : ''}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setIsPaused((p) => !p)}
                    className="rounded-lg p-2 hover:bg-white/15"
                    aria-label={isPaused ? 'Resume status' : 'Pause status'}
                  >
                    {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  </button>
                  {liveViewerStatus.authorId === myUid && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteStatus(liveViewerStatus.id);
                      }}
                      className="rounded-lg p-2 hover:bg-white/15"
                      aria-label="Delete status"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={closeViewer}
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
                  <Music className="h-3 w-3 shrink-0 text-[#25D366]" />
                  <span className="truncate font-medium">
                    {liveViewerStatus.songTitle || 'Audio clip'}
                    {liveViewerStatus.songArtist ? ` · ${liveViewerStatus.songArtist}` : ''}
                  </span>
                </button>
              )}
            </div>

            {/* Center Text Overlay */}
            {liveViewerStatus.text && (
              <p className="relative z-10 px-2 text-center font-display text-2xl font-bold drop-shadow-md pointer-events-none">
                {liveViewerStatus.text}
              </p>
            )}

            {/* Footer: Viewers (mine) OR Reactions + Direct Reply Bar (others) */}
            <div className="relative z-20 space-y-2.5">
              {replySentToast && (
                <div className="flex justify-center">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-3 py-1 text-xs font-semibold text-[#0B141A] shadow-md">
                    <Check className="h-3.5 w-3.5" /> Reply sent to chat
                  </span>
                </div>
              )}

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
                <>
                  <div className="flex items-center justify-center gap-1.5">
                    {QUICK_REACTIONS.slice(0, 5).map((em, idx) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => onReactStatus(liveViewerStatus, em)}
                        style={{ animationDelay: `${idx * 45}ms` }}
                        className={`vc-emoji-stagger vc-press rounded-full px-2.5 py-1 text-base backdrop-blur-sm ${
                          liveViewerStatus.reactions?.[myUid] === em
                            ? 'bg-white/40 ring-1 ring-white'
                            : 'bg-black/35 hover:bg-white/25'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  {onReplyStatus && (
                    <form onSubmit={handleSendReply} className="flex items-center gap-2">
                      <input
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        onFocus={() => setReplyFocused(true)}
                        onBlur={() => setReplyFocused(false)}
                        placeholder={`Reply to ${liveViewerStatus.authorName}…`}
                        className="flex-1 rounded-full bg-white/15 px-4 py-2 text-xs text-white placeholder:text-white/70 backdrop-blur-md outline-none ring-1 ring-white/25 focus:ring-white/60"
                      />
                      <button
                        type="submit"
                        disabled={!replyDraft.trim() || sendingReply}
                        className="vc-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-[#0B141A] disabled:opacity-45"
                        aria-label="Send reply"
                      >
                        <SendHorizontal className="h-4 w-4" />
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Desktop Next Arrow */}
          {(clampedIndex < activeGroup.items.length - 1 || activeGroupPos < allGroups.length - 1) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNextStory();
              }}
              className="hidden sm:flex ml-3 h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md hover:bg-white/25"
              aria-label="Next status"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
