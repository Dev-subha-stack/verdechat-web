import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Archive,
  ArrowLeft,
  BarChart3,
  Bell,
  BellOff,
  CalendarClock,
  Camera,
  ChevronDown,
  ChevronUp,
  FileAudio,
  FileText,
  Film,
  Flame,
  Image as ImageIcon,
  Info,
  Loader2,
  Lock,
  MapPin,
  Mic,
  Palette,
  Paperclip,
  Phone,
  Pin,
  Receipt,
  RotateCcw,
  Search,
  SendHorizontal,
  Sparkles,
  Square,
  Sticker,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import wallpaperLight from '../assets/verdechat/img_chat_wallpaper.jpg';
import wallpaperDark from '../assets/verdechat/img_chat_wallpaper_dark.jpg';
import {
  blobToDataUrl,
  compressImageBlobForUpload,
  compressImageToDataUrl,
  formatDateDivider,
  formatDuration,
  formatTimeShort,
  isSameDay,
} from '../lib/media';
import { getCachedObjectUrl } from '../lib/mediaCache';
import type { ChatMessage, ChatThread, SavedSticker, ScheduledMessageItem, UserPublic } from '../types';
import {
  EFFECT_OPTIONS,
  getWallpaperBackgroundStyle,
  isSelfChat,
  isUserOnlineVisible,
  resolveChatAvatarUrl,
  resolveChatDisplayName,
} from '../types';
import { Avatar } from './Avatar';
import { ContextMenu } from './ContextMenu';
import { EffectParticlesOverlay } from './EffectParticlesOverlay';
import { MessageBubble } from './MessageBubble';
import { MultiMediaPreviewModal, type MediaPreviewDraft } from './MultiMediaPreviewModal';
import type { PhotoViewerItem } from './PhotoViewerModal';
import { StickerDrawer } from './StickerDrawer';

interface PendingUploadItem {
  id: string;
  file: File;
  previewUrl: string;
  isVideo: boolean;
  isGif: boolean;
  isHd: boolean;
  caption: string;
  progress: number;
  status: 'UPLOADING' | 'FAILED';
  errorMessage?: string;
  replyTo?: ChatMessage | null;
  burnAfterRead?: boolean;
  effect?: string | null;
}

interface ChatViewProps {
  chat: ChatThread;
  messages: ChatMessage[];
  scheduledMessages: ScheduledMessageItem[];
  savedStickers?: SavedSticker[];
  myUid: string;
  myName: string;
  selfPhotoUrl?: string | null;
  publicUsers: UserPublic[];
  isDark: boolean;
  wallpaperId: string;
  wallpaperDim: number;
  customWallpaperUrl?: string | null;
  readReceiptsEnabled: boolean;
  isPeerBlocked: boolean;
  onUnblockPeer: () => Promise<void>;
  onBack: () => void;
  onOpenInfo: () => void;
  onOpenThemeStudio: () => void;
  onStartCall: (callType: 'VOICE' | 'VIDEO') => void;
  onToggleArchive: () => void;
  onToggleMute: () => void;
  onSendMessage: (payload: {
    messageType: ChatMessage['messageType'];
    text: string;
    mediaData?: string | null;
    mediaDurationSec?: number | null;
    waveform?: number[] | null;
    replyTo?: ChatMessage | null;
    burnAfterRead?: boolean;
    effect?: string | null;
  }) => Promise<void>;
  onSendChunkedMedia?: (payload: {
    messageType: ChatMessage['messageType'];
    file: Blob;
    fileName: string;
    mimeType: string;
    text?: string;
    mediaDurationSec?: number;
    waveform?: number[];
    replyTo?: ChatMessage | null;
    onProgress?: (fraction: number) => void;
  }) => Promise<void>;
  onSendScheduledNow: (item: ScheduledMessageItem) => Promise<void>;
  onDeleteScheduled: (id: string) => Promise<void>;
  onReact: (msg: ChatMessage, emoji: string) => void;
  onStar: (msg: ChatMessage) => void;
  onVotePoll: (msg: ChatMessage, idx: number) => void;
  onToggleSplitPaid: (msg: ChatMessage) => void;
  onEditMessage: (msgId: string, text: string) => Promise<void>;
  onForward: (msg: ChatMessage) => void;
  onPinMessage: (msg: ChatMessage | null) => void;
  onDeleteForMe: (msg: ChatMessage) => void;
  onDeleteForEveryone: (msg: ChatMessage) => void;
  onOpenPoll: () => void;
  onOpenLocation: () => void;
  onOpenSplitBill: () => void;
  onOpenSchedule: (draftText: string) => void;
  onTyping: (typing: boolean) => void;
  onOpenPhoto?: (item: PhotoViewerItem, gallery?: PhotoViewerItem[]) => void;
  onToggleFavoriteSticker?: (url: string, title: string, makeFavorite: boolean) => void;
  onRecordStickerUsed?: (url: string, title: string) => void;
}

export function ChatView({
  chat,
  messages,
  scheduledMessages,
  savedStickers = [],
  myUid,
  selfPhotoUrl,
  publicUsers,
  isDark,
  wallpaperId,
  wallpaperDim,
  customWallpaperUrl,
  readReceiptsEnabled,
  isPeerBlocked,
  onUnblockPeer,
  onBack,
  onOpenInfo,
  onOpenThemeStudio,
  onStartCall,
  onToggleArchive,
  onToggleMute,
  onSendMessage,
  onSendChunkedMedia,
  onSendScheduledNow,
  onDeleteScheduled,
  onReact,
  onStar,
  onVotePoll,
  onToggleSplitPaid,
  onEditMessage,
  onForward,
  onPinMessage,
  onDeleteForMe,
  onDeleteForEveryone,
  onOpenPoll,
  onOpenLocation,
  onOpenSplitBill,
  onOpenSchedule,
  onTyping,
  onOpenPhoto,
  onToggleFavoriteSticker,
  onRecordStickerUsed,
}: ChatViewProps) {
  const favoriteStickerUrls = useMemo(
    () => new Set(savedStickers.filter((s) => s.isFavorite).map((s) => s.url)),
    [savedStickers],
  );
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [burnMode, setBurnMode] = useState(false);
  const [selectedEffect, setSelectedEffect] = useState<string | null>(null);
  const [showAttach, setShowAttach] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'stickers' | 'recent' | 'saved' | 'emoji' | 'gif'>('stickers');
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewFiles, setPreviewFiles] = useState<File[] | null>(null);
  const [pendingUploads, setPendingUploads] = useState<PendingUploadItem[]>([]);
  const [canvasMenuPos, setCanvasMenuPos] = useState<{ x: number; y: number } | null>(null);

  // Full-chat particle effect state
  const [activeEffect, setActiveEffect] = useState<string | null>(null);
  const [effectTrigger, setEffectTrigger] = useState(0);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const stopTypingRef = useRef<(() => void) | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrubTrackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startY: number;
    startScrollTop: number;
    lastY: number;
    lastTime: number;
    velocity: number;
  }>({
    active: false,
    moved: false,
    startY: 0,
    startScrollTop: 0,
    lastY: 0,
    lastTime: 0,
    velocity: 0,
  });
  const suppressClickRef = useRef(false);
  const momentumRafRef = useRef<number | null>(null);
  const [isDraggingMessages, setIsDraggingMessages] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [canScroll, setCanScroll] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(1);
  const [scrubLabel, setScrubLabel] = useState<string>('');
  const [showScrollControls, setShowScrollControls] = useState(false);
  const hideControlsTimerRef = useRef<number | null>(null);

  const displayName = resolveChatDisplayName(chat, myUid);
  const avatarUrl = resolveChatAvatarUrl(chat, myUid, publicUsers, selfPhotoUrl);
  const isGroup = chat.chatType !== 'DIRECT';
  const self = isSelfChat(chat, myUid);
  const peerUid = chat.chatType === 'DIRECT' ? chat.memberUids.find((u) => u !== myUid) : undefined;
  const peer = peerUid ? publicUsers.find((u) => u.userId === peerUid) : undefined;
  const typingOthers = (chat.typingUids || []).filter((u) => u !== myUid);

  const triggerEffect = useCallback((effect: string) => {
    setActiveEffect(effect);
    setEffectTrigger((k) => k + 1);
  }, []);

  const cycleEffect = () => {
    const idx = EFFECT_OPTIONS.findIndex((e) => e.id === selectedEffect);
    if (idx === -1) setSelectedEffect(EFFECT_OPTIONS[0].id);
    else if (idx === EFFECT_OPTIONS.length - 1) setSelectedEffect(null);
    else setSelectedEffect(EFFECT_OPTIONS[idx + 1].id);
  };

  const visibleMessages = messages.filter((m) => {
    if ((m.deletedForUids || []).includes(myUid)) return false;
    if (!showSearch || !searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (m.text || '').toLowerCase().includes(q) ||
      (m.pollQuestion || '').toLowerCase().includes(q) ||
      (m.senderName || '').toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat.id, messages.length]);

  const stopMomentum = useCallback(() => {
    if (momentumRafRef.current !== null) {
      cancelAnimationFrame(momentumRafRef.current);
      momentumRafRef.current = null;
    }
  }, []);

  const updateScrollMetrics = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    const scrollable = maxScroll > 24;
    setCanScroll(scrollable);
    const progress = scrollable ? Math.max(0, Math.min(1, el.scrollTop / maxScroll)) : 1;
    setScrollProgress(progress);
    if (scrollable && visibleMessages.length > 0) {
      const idx = Math.min(
        visibleMessages.length - 1,
        Math.max(0, Math.round(progress * (visibleMessages.length - 1))),
      );
      setScrubLabel(formatDateDivider(visibleMessages[idx].createdAt));
    } else {
      setScrubLabel('');
    }
  }, [visibleMessages]);

  useEffect(() => {
    updateScrollMetrics();
  }, [chat.id, visibleMessages.length, updateScrollMetrics]);

  useEffect(() => {
    return () => {
      stopMomentum();
      if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      if (stopTypingRef.current) {
        const stop = stopTypingRef.current;
        stopTypingRef.current = null;
        stop();
      }
    };
  }, [chat.id, stopMomentum]);

  const bumpScrollControls = useCallback(() => {
    setShowScrollControls(true);
    if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
    hideControlsTimerRef.current = window.setTimeout(() => {
      setShowScrollControls(false);
    }, 1800);
  }, []);

  const scrollToEdge = useCallback(
    (edge: 'top' | 'bottom') => {
      const el = scrollContainerRef.current;
      if (!el) return;
      stopMomentum();
      el.scrollTo({
        top: edge === 'top' ? 0 : el.scrollHeight,
        behavior: 'smooth',
      });
      bumpScrollControls();
    },
    [bumpScrollControls, stopMomentum],
  );

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select, video, audio, label')) return;
    const el = scrollContainerRef.current;
    if (!el || el.scrollHeight <= el.clientHeight + 8) return;
    stopMomentum();
    dragStateRef.current = {
      active: true,
      moved: false,
      startY: e.clientY,
      startScrollTop: el.scrollTop,
      lastY: e.clientY,
      lastTime: performance.now(),
      velocity: 0,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.abs(dy) < 6) return;
    if (!st.moved) {
      st.moved = true;
      setIsDraggingMessages(true);
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture unsupported
      }
      window.getSelection()?.removeAllRanges();
    }
    const now = performance.now();
    const dt = Math.max(8, now - st.lastTime);
    const instantVel = (st.lastY - e.clientY) / dt;
    st.velocity = st.velocity * 0.4 + instantVel * 0.6;
    st.lastY = e.clientY;
    st.lastTime = now;
    el.scrollTop = st.startScrollTop - dy;
    bumpScrollControls();
    updateScrollMetrics();
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;
    const wasMoved = st.moved;
    const velocity = st.velocity;
    st.active = false;
    st.moved = false;
    setIsDraggingMessages(false);
    const el = scrollContainerRef.current;
    if (el) {
      try {
        if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
    if (wasMoved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 120);
      // Launch smooth inertial momentum so flicking sends you smoothly toward top/bottom
      if (el && Math.abs(velocity) > 0.08) {
        let v = velocity * 16; // px per frame
        const step = () => {
          const node = scrollContainerRef.current;
          if (!node || Math.abs(v) < 0.4) {
            momentumRafRef.current = null;
            return;
          }
          const prev = node.scrollTop;
          node.scrollTop = prev + v;
          updateScrollMetrics();
          if (Math.abs(node.scrollTop - prev) < 0.5) {
            momentumRafRef.current = null;
            return;
          }
          v *= 0.93;
          momentumRafRef.current = requestAnimationFrame(step);
        };
        momentumRafRef.current = requestAnimationFrame(step);
      }
    }
  };

  const applyScrubFromClientY = useCallback(
    (clientY: number) => {
      const track = scrubTrackRef.current;
      const el = scrollContainerRef.current;
      if (!track || !el) return;
      const rect = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      el.scrollTop = ratio * maxScroll;
      updateScrollMetrics();
      bumpScrollControls();
    },
    [bumpScrollControls, updateScrollMetrics],
  );

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    stopMomentum();
    setIsScrubbing(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    applyScrubFromClientY(e.clientY);
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    e.preventDefault();
    e.stopPropagation();
    applyScrubFromClientY(e.clientY);
  };

  const handleScrubPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    setIsScrubbing(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      mediaRecorderRef.current?.stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const handleTextChange = (val: string) => {
    setText(val);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    if (val.trim().length > 0) {
      if (!stopTypingRef.current) {
        stopTypingRef.current = () => onTyping(false);
        onTyping(true);
      }
      typingTimerRef.current = window.setTimeout(() => {
        if (stopTypingRef.current) {
          const stop = stopTypingRef.current;
          stopTypingRef.current = null;
          stop();
        }
      }, 1800);
    } else if (stopTypingRef.current) {
      const stop = stopTypingRef.current;
      stopTypingRef.current = null;
      stop();
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    const wasEditing = Boolean(editingMsg);
    const pendingStop = stopTypingRef.current;
    stopTypingRef.current = null;
    setSending(true);
    setErrorMsg(null);
    const chosenEffect = selectedEffect;
    try {
      if (editingMsg) {
        await onEditMessage(editingMsg.id, clean);
        setEditingMsg(null);
      } else {
        await onSendMessage({
          messageType: 'TEXT',
          text: clean,
          replyTo,
          burnAfterRead: burnMode,
          effect: chosenEffect,
        });
        if (chosenEffect) triggerEffect(chosenEffect);
        setReplyTo(null);
        setBurnMode(false);
        setSelectedEffect(null);
      }
      setText('');
      setShowEmoji(false);
      // sendMessage already removes the sender from typingUids; only clear explicitly after edits.
      if (wasEditing && pendingStop) pendingStop();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  const runPendingUpload = useCallback(
    async (item: PendingUploadItem) => {
      setPendingUploads((prev) =>
        prev.map((u) =>
          u.id === item.id ? { ...u, status: 'UPLOADING', progress: 0.05, errorMessage: undefined } : u,
        ),
      );
      try {
        if (item.isVideo) {
          const maxBytes = onSendChunkedMedia ? 25 * 1024 * 1024 : 650_000;
          if (item.file.size > maxBytes) {
            throw new Error(
              onSendChunkedMedia
                ? 'Video exceeds 25 MB upload limit.'
                : 'Video exceeds 650 KB cloud limit. Pick a smaller clip.',
            );
          }
          if (onSendChunkedMedia && item.file.size > 420_000) {
            await onSendChunkedMedia({
              messageType: 'VIDEO',
              file: item.file,
              fileName: item.file.name || 'video.mp4',
              mimeType: item.file.type || 'video/mp4',
              text: item.caption.trim(),
              mediaDurationSec: 10,
              replyTo: item.replyTo,
              onProgress: (frac) =>
                setPendingUploads((prev) =>
                  prev.map((u) => (u.id === item.id ? { ...u, progress: Math.max(0.05, frac) } : u)),
                ),
            });
          } else {
            const dataUrl = await blobToDataUrl(item.file);
            await onSendMessage({
              messageType: 'VIDEO',
              text: item.caption.trim(),
              mediaData: dataUrl,
              mediaDurationSec: 10,
              replyTo: item.replyTo,
              burnAfterRead: item.burnAfterRead,
              effect: item.effect,
            });
          }
        } else if (item.isGif) {
          if (onSendChunkedMedia && item.file.size > 480_000) {
            await onSendChunkedMedia({
              messageType: 'GIF',
              file: item.file,
              fileName: item.file.name || 'animation.gif',
              mimeType: 'image/gif',
              text: '',
              replyTo: item.replyTo,
              onProgress: (frac) =>
                setPendingUploads((prev) =>
                  prev.map((u) => (u.id === item.id ? { ...u, progress: Math.max(0.05, frac) } : u)),
                ),
            });
          } else {
            const dataUrl = await blobToDataUrl(item.file);
            await onSendMessage({
              messageType: 'GIF',
              text: '',
              mediaData: dataUrl,
              replyTo: item.replyTo,
              burnAfterRead: item.burnAfterRead,
              effect: item.effect,
            });
          }
        } else {
          // Standard (1600px, q=0.78) vs HD (3840px, q=0.92) WhatsApp-style image compression
          const processed = await compressImageBlobForUpload(
            item.file,
            item.isHd,
            item.file.name || 'photo.jpg',
          );
          setPendingUploads((prev) =>
            prev.map((u) => (u.id === item.id ? { ...u, progress: 0.16 } : u)),
          );
          if (onSendChunkedMedia && (processed.blob.size > 480_000 || item.isHd)) {
            await onSendChunkedMedia({
              messageType: 'IMAGE',
              file: processed.blob,
              fileName: processed.fileName,
              mimeType: processed.mimeType,
              text: item.caption.trim(),
              replyTo: item.replyTo,
              onProgress: (frac) =>
                setPendingUploads((prev) =>
                  prev.map((u) =>
                    u.id === item.id ? { ...u, progress: Math.max(0.16, frac) } : u,
                  ),
                ),
            });
          } else {
            const maxDim = item.isHd ? 1600 : 1024;
            const targetFile =
              processed.blob instanceof File
                ? processed.blob
                : new File([processed.blob], processed.fileName, { type: processed.mimeType });
            const dataUrl = await compressImageToDataUrl(targetFile, maxDim, 680_000);
            await onSendMessage({
              messageType: 'IMAGE',
              text: item.caption.trim(),
              mediaData: dataUrl,
              replyTo: item.replyTo,
              burnAfterRead: item.burnAfterRead,
              effect: item.effect,
            });
          }
        }
        if (item.effect) triggerEffect(item.effect);
        URL.revokeObjectURL(item.previewUrl);
        setPendingUploads((prev) => prev.filter((u) => u.id !== item.id));
      } catch (err) {
        setPendingUploads((prev) =>
          prev.map((u) =>
            u.id === item.id
              ? {
                  ...u,
                  status: 'FAILED',
                  errorMessage: err instanceof Error ? err.message : 'Upload failed.',
                }
              : u,
          ),
        );
      }
    },
    [onSendChunkedMedia, onSendMessage, triggerEffect],
  );

  const handleQueuePreviewSend = useCallback(
    (drafts: MediaPreviewDraft[], isHd: boolean) => {
      const capturedReply = replyTo;
      const capturedBurn = burnMode;
      const capturedEffect = selectedEffect;
      const items: PendingUploadItem[] = drafts.map((d) => ({
        id: d.id,
        file: d.file,
        previewUrl: d.previewUrl,
        isVideo: d.isVideo,
        isGif: d.isGif,
        isHd,
        caption: d.isGif ? '' : d.caption,
        progress: 0.04,
        status: 'UPLOADING',
        replyTo: capturedReply,
        burnAfterRead: capturedBurn,
        effect: capturedEffect,
      }));
      setPendingUploads((prev) => [...prev, ...items]);
      setText('');
      setReplyTo(null);
      setBurnMode(false);
      setSelectedEffect(null);
      items.forEach((item) => {
        void runPendingUpload(item);
      });
    },
    [replyTo, burnMode, selectedEffect, runPendingUpload],
  );

  const handleImagePick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setShowAttach(false);
    setErrorMsg(null);
    setPreviewFiles(files);
  };

  const handleMediaFilePick = async (
    e: ChangeEvent<HTMLInputElement>,
    type: 'VIDEO' | 'AUDIO' | 'DOCUMENT',
  ) => {
    if (type === 'VIDEO') {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length === 0) return;
      setShowAttach(false);
      setErrorMsg(null);
      setPreviewFiles(files);
      return;
    }
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setShowAttach(false);
    setErrorMsg(null);
    const maxBytes = onSendChunkedMedia ? 25 * 1024 * 1024 : 650_000;
    if (file.size > maxBytes) {
      setErrorMsg(
        onSendChunkedMedia
          ? `${type === 'DOCUMENT' ? 'Document' : 'Media'} exceeds 25 MB upload limit.`
          : `${type === 'DOCUMENT' ? 'Document' : 'Media'} exceeds 650 KB cloud limit. Pick a smaller clip.`,
      );
      return;
    }
    setSending(true);
    try {
      if (onSendChunkedMedia && file.size > 420_000) {
        setUploadProgress(0.05);
        await onSendChunkedMedia({
          messageType: type,
          file,
          fileName: file.name || `${type.toLowerCase()}.bin`,
          mimeType: file.type || 'application/octet-stream',
          text: type === 'DOCUMENT' ? file.name : text.trim() || file.name,
          mediaDurationSec: type === 'AUDIO' ? 12 : undefined,
          waveform:
            type === 'AUDIO'
              ? Array.from({ length: 24 }, () => Math.floor(6 + Math.random() * 18))
              : undefined,
          replyTo,
          onProgress: (f) => setUploadProgress(f),
        });
      } else {
        const dataUrl = await blobToDataUrl(file);
        await onSendMessage({
          messageType: type,
          text: type === 'DOCUMENT' ? file.name : text.trim() || file.name,
          mediaData: dataUrl,
          mediaDurationSec: type === 'AUDIO' ? 12 : undefined,
          waveform:
            type === 'AUDIO'
              ? Array.from({ length: 24 }, () => Math.floor(6 + Math.random() * 18))
              : undefined,
          replyTo,
        });
      }
      setText('');
      setReplyTo(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not upload file.');
    } finally {
      setUploadProgress(null);
      setSending(false);
    }
  };

  const startRecording = async () => {
    setShowAttach(false);
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size === 0) return;
        const maxBytes = onSendChunkedMedia ? 15 * 1024 * 1024 : 650_000;
        if (blob.size > maxBytes) {
          setErrorMsg('Voice message is too large to send.');
          return;
        }
        try {
          const wave = Array.from({ length: 24 }, () => Math.floor(6 + Math.random() * 18));
          if (onSendChunkedMedia && blob.size > 420_000) {
            setUploadProgress(0.05);
            await onSendChunkedMedia({
              messageType: 'AUDIO',
              file: blob,
              fileName: `voice_${Date.now()}.webm`,
              mimeType: blob.type || 'audio/webm',
              text: 'Voice message',
              mediaDurationSec: Math.max(1, recordSeconds),
              waveform: wave,
              replyTo,
              onProgress: (f) => setUploadProgress(f),
            });
          } else {
            const dataUrl = await blobToDataUrl(blob);
            await onSendMessage({
              messageType: 'AUDIO',
              text: 'Voice message',
              mediaData: dataUrl,
              mediaDurationSec: Math.max(1, recordSeconds),
              waveform: wave,
              replyTo,
            });
          }
          setReplyTo(null);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not send voice message.');
        } finally {
          setUploadProgress(null);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordSeconds(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg('Microphone permission denied.');
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  const peerOnline = isUserOnlineVisible(peer);
  const subtitle =
    typingOthers.length > 0
      ? 'typing…'
      : isGroup
        ? `${chat.memberUids.length} members`
        : self
          ? 'Message yourself'
          : isPeerBlocked
            ? 'Blocked'
            : peerOnline
              ? 'online'
              : 'Click here for contact info';

  const wallpaperStyle = getWallpaperBackgroundStyle(
    wallpaperId,
    isDark,
    wallpaperLight,
    wallpaperDark,
    customWallpaperUrl,
  );

  const attachItems = [
    {
      label: 'Document',
      bg: '#818CF8',
      icon: FileText,
      onClick: () => docInputRef.current?.click(),
    },
    {
      label: 'Photo',
      bg: '#C084FC',
      icon: ImageIcon,
      onClick: () => imageInputRef.current?.click(),
    },
    {
      label: 'Camera',
      bg: '#FB7185',
      icon: Camera,
      onClick: () => imageInputRef.current?.click(),
    },
    {
      label: 'Video Clip',
      bg: '#E11D48',
      icon: Film,
      onClick: () => videoInputRef.current?.click(),
    },
    {
      label: 'Audio File',
      bg: '#FB923C',
      icon: FileAudio,
      onClick: () => audioInputRef.current?.click(),
    },
    {
      label: 'Voice Note',
      bg: '#F97316',
      icon: Mic,
      onClick: () => void startRecording(),
    },
    {
      label: 'Location',
      bg: '#34D399',
      icon: MapPin,
      onClick: () => {
        setShowAttach(false);
        onOpenLocation();
      },
    },
    {
      label: 'Poll',
      bg: '#38BDF8',
      icon: BarChart3,
      onClick: () => {
        setShowAttach(false);
        onOpenPoll();
      },
    },
    {
      label: 'Split Bill',
      bg: '#00A884',
      icon: Receipt,
      onClick: () => {
        setShowAttach(false);
        onOpenSplitBill();
      },
    },
    {
      label: 'Schedule',
      bg: '#0D9488',
      icon: CalendarClock,
      onClick: () => {
        setShowAttach(false);
        onOpenSchedule(text.trim());
      },
    },
    {
      label: burnMode ? 'Secret ON' : 'Secret 10s',
      bg: burnMode ? '#EA580C' : '#C2410C',
      icon: Flame,
      onClick: () => {
        setBurnMode((v) => !v);
        setShowAttach(false);
      },
    },
    {
      label: selectedEffect ? `FX: ${selectedEffect[0]}${selectedEffect.slice(1).toLowerCase()}` : 'Effect OFF',
      bg: selectedEffect ? '#9333EA' : '#6D28D9',
      icon: Sparkles,
      onClick: () => {
        cycleEffect();
      },
    },
  ];

  return (
    <div className="relative flex h-full min-w-0 flex-1 flex-col">
      {/* Live Effect Particles Overlay */}
      <EffectParticlesOverlay
        effectType={activeEffect}
        triggerKey={effectTrigger}
        onFinished={() => setActiveEffect(null)}
      />

      {/* Header */}
      <header className="flex h-[60px] shrink-0 items-center justify-between border-b border-[#E9EDEF] dark:border-[#222D34] bg-[#F0F2F5] dark:bg-[#202C33] px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="flex md:hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5"
            aria-label="Back to chats"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onOpenInfo}
            className="flex min-w-0 items-center gap-3 text-left hover:opacity-90"
          >
            <Avatar
              name={displayName}
              src={avatarUrl}
              size={40}
              online={!isGroup && !self && !isPeerBlocked && peerOnline}
            />
            <div className="min-w-0">
              <p className="truncate font-display text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                {displayName}
              </p>
              <p
                className="flex items-center gap-1.5 truncate text-xs text-[#667781] dark:text-[#8696A0]"
                style={{ color: typingOthers.length > 0 ? 'var(--vc-accent)' : undefined }}
              >
                {typingOthers.length > 0 ? (
                  <>
                    <span className="font-medium">typing</span>
                    <span className="vc-typing-dots" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                  </>
                ) : (
                  subtitle
                )}
              </p>
            </div>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          {!isGroup && !self && (
            <>
              <button
                type="button"
                onClick={() => onStartCall('VIDEO')}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/5"
                title="Video call"
                aria-label="Video call"
              >
                <Video className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onStartCall('VOICE')}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/5"
                title="Voice call"
                aria-label="Voice call"
              >
                <Phone className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onOpenThemeStudio}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/5"
            title="Theme & Wallpaper"
            aria-label="Theme and wallpaper"
          >
            <Palette className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowSearch((v) => !v);
              setSearchQuery('');
            }}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/5"
            title="Search in chat"
            aria-label="Search in chat"
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleArchive}
            className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/5"
            title={(chat.archivedBy || []).includes(myUid) ? 'Unarchive chat' : 'Archive chat'}
            aria-label="Archive chat"
          >
            <Archive className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Search bar */}
      {showSearch && (
        <div className="vc-slide-down flex items-center gap-2 border-b border-[#E9EDEF] dark:border-[#222D34] bg-white dark:bg-[#111B21] px-4 py-2">
          <Search className="h-4 w-4 text-[#667781]" />
          <input
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search messages in this chat…"
            className="flex-1 bg-transparent text-sm outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setShowSearch(false);
              setSearchQuery('');
            }}
            className="p-1 text-[#667781] hover:text-[#111B21] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Pinned message banner */}
      {chat.pinnedMessageId && chat.pinnedMessagePreview && (
        <div className="vc-slide-down flex items-center justify-between border-b border-[#E9EDEF] dark:border-[#222D34] bg-white/95 dark:bg-[#182229] px-4 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <Pin className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--vc-accent)' }} />
            <span className="truncate font-medium">{chat.pinnedMessagePreview}</span>
          </div>
          <button
            type="button"
            onClick={() => onPinMessage(null)}
            className="ml-2 text-[#667781] hover:text-[#111B21] dark:hover:text-white"
            aria-label="Unpin message"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Scheduled messages banner */}
      {scheduledMessages.length > 0 && (
        <div className="border-b border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#162028] px-4 py-2 space-y-1.5">
          {scheduledMessages.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <CalendarClock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--vc-accent)' }} />
                <span className="truncate font-medium">{item.text}</span>
                <span className="shrink-0 font-mono-tabular text-[10.5px] text-[#667781]">
                  {new Date(item.sendAtMillis).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void onSendScheduledNow(item)}
                  className="font-semibold hover:underline"
                  style={{ color: 'var(--vc-accent)' }}
                >
                  Send now
                </button>
                <button
                  type="button"
                  onClick={() => void onDeleteScheduled(item.id)}
                  className="rounded p-1 text-[#667781] hover:text-red-500"
                  title="Cancel scheduled message"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Messages Canvas */}
      <div className="relative flex-1 min-h-0 overflow-hidden" style={wallpaperStyle}>
        {wallpaperDim > 0 && (
          <div
            className="pointer-events-none absolute inset-0 z-0"
            style={{ backgroundColor: `rgba(0,0,0,${wallpaperDim})` }}
          />
        )}
        <div
          ref={scrollContainerRef}
          onScroll={() => {
            updateScrollMetrics();
            bumpScrollControls();
          }}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          onClickCapture={(e) => {
            if (suppressClickRef.current) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
          className={`relative z-10 h-full overflow-y-auto vc-scroll px-3 sm:px-6 lg:px-10 py-4 ${
            isDraggingMessages ? 'cursor-grabbing select-none' : canScroll ? 'cursor-grab' : ''
          }`}
          onContextMenu={(e) => {
            e.preventDefault();
            setCanvasMenuPos({ x: e.clientX, y: e.clientY });
          }}
        >
          <div className="relative mx-auto max-w-4xl">
          {/* Authentic VerdeChat privacy banner */}
          {!searchQuery && (
            <div className="mb-4 flex justify-center">
              <div className="flex max-w-md items-start gap-2 rounded-xl bg-[#FDF4D7]/95 dark:bg-[#182229]/90 border border-black/5 dark:border-white/5 px-3.5 py-2 text-center text-[11px] leading-relaxed text-[#54656F] dark:text-[#8696A0] shadow-xs">
                <Lock className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                <span>
                  Messages and calls are end-to-end encrypted and synced live across your VerdeChat
                  Android and web sessions.
                </span>
              </div>
            </div>
          )}

          {visibleMessages.length === 0 ? (
            <div className="my-12 flex justify-center">
              <div className="rounded-lg bg-white/90 dark:bg-[#182229]/90 px-4 py-2 text-xs text-[#667781] dark:text-[#8696A0] shadow-xs">
                {searchQuery
                  ? 'No messages match your search.'
                  : 'Say hello to start this conversation.'}
              </div>
            </div>
          ) : (
            visibleMessages.map((msg, i) => {
              const prev = visibleMessages[i - 1];
              const showDate = !prev || !isSameDay(prev.createdAt, msg.createdAt);
              return (
                <div key={msg.id}>
                  {showDate && (
                    <div className="my-3 flex justify-center">
                      <span className="rounded-lg bg-[#F7F8FA]/95 dark:bg-[#182229]/95 px-3 py-1 text-[11px] font-medium text-[#54656F] dark:text-[#8696A0] shadow-xs">
                        {formatDateDivider(msg.createdAt)}
                      </span>
                    </div>
                  )}
                  <MessageBubble
                    message={msg}
                    chat={chat}
                    myUid={myUid}
                    showSenderName={isGroup}
                    isPinned={chat.pinnedMessageId === msg.id}
                    readReceiptsEnabled={readReceiptsEnabled}
                    onReact={onReact}
                    onReply={(m) => {
                      setReplyTo(m);
                      setEditingMsg(null);
                    }}
                    onStar={onStar}
                    onVotePoll={onVotePoll}
                    onToggleSplitPaid={onToggleSplitPaid}
                    onEdit={(m) => {
                      setEditingMsg(m);
                      setText(m.text);
                      setReplyTo(null);
                    }}
                    onForward={onForward}
                    onPin={onPinMessage}
                    onDeleteForMe={onDeleteForMe}
                    onDeleteForEveryone={onDeleteForEveryone}
                    onPlayEffect={triggerEffect}
                    onOpenPhoto={(clickedItem) => {
                      if (!onOpenPhoto) return;
                      const gallery: PhotoViewerItem[] = messages
                        .filter(
                          (m) =>
                            !m.deletedForEveryone &&
                            (m.messageType === 'IMAGE' ||
                              m.messageType === 'GIF' ||
                              m.messageType === 'VIDEO'),
                        )
                        .map((m) => {
                          const url =
                            m.id === clickedItem.id
                              ? clickedItem.url
                              : m.mediaData || getCachedObjectUrl(m.id);
                          if (!url) return null;
                          return {
                            id: m.id,
                            url,
                            kind: m.messageType as 'IMAGE' | 'GIF' | 'VIDEO',
                            caption: m.messageType === 'GIF' ? undefined : m.text || undefined,
                            senderName: m.senderId === myUid ? 'You' : m.senderName,
                            timestamp: formatTimeShort(m.createdAt),
                            fileName: m.mediaFileName || undefined,
                            sizeBytes: m.mediaSizeBytes || undefined,
                            isGif: m.messageType === 'GIF',
                          } as PhotoViewerItem;
                        })
                        .filter((entry): entry is PhotoViewerItem => entry !== null);
                      onOpenPhoto(clickedItem, gallery.length > 0 ? gallery : [clickedItem]);
                    }}
                    onCallBack={(callType) => onStartCall(callType)}
                    favoriteStickerUrls={favoriteStickerUrls}
                    onToggleFavoriteSticker={onToggleFavoriteSticker}
                  />
                </div>
              );
            })
          )}
          {pendingUploads.map((item) => (
            <div key={item.id} className="mb-1 flex w-full justify-end">
              <div className="vc-bubble-in-me relative max-w-[78%] sm:max-w-[320px] overflow-hidden rounded-lg rounded-tr-xs bg-[var(--vc-outgoing-bg)] p-1.5 text-[var(--vc-outgoing-text)] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
                <div className="relative overflow-hidden rounded-md bg-black/20">
                  {item.isVideo ? (
                    <video
                      src={item.previewUrl}
                      muted
                      className="max-h-56 w-full object-cover opacity-80"
                    />
                  ) : (
                    <img
                      src={item.previewUrl}
                      alt={item.caption || 'Uploading media'}
                      className="max-h-56 w-full object-cover opacity-80"
                    />
                  )}
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/35 backdrop-blur-[1px]">
                    {item.status === 'FAILED' ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void runPendingUpload(item)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-[#0B141A]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Retry
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            URL.revokeObjectURL(item.previewUrl);
                            setPendingUploads((prev) => prev.filter((u) => u.id !== item.id));
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                          aria-label="Remove failed upload"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white">
                          <Loader2 className="h-5 w-5 animate-spin" />
                        </div>
                        <span className="rounded-full bg-black/55 px-2.5 py-0.5 font-mono-tabular text-[10.5px] font-semibold text-white">
                          {Math.round(item.progress * 100)}%{item.isHd && !item.isVideo ? ' · HD' : ''}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                {item.caption && !item.isGif && (
                  <p className="px-1.5 pt-1.5 text-[13.5px] leading-snug">{item.caption}</p>
                )}
                {item.status === 'FAILED' && item.errorMessage && (
                  <p className="px-1.5 pt-1 text-[11px] text-red-600 dark:text-red-300">
                    {item.errorMessage}
                  </p>
                )}
                <div className="mt-1 flex items-center justify-end gap-1 px-1 text-[10px] opacity-70">
                  <span>{item.status === 'FAILED' ? 'Failed' : 'Sending…'}</span>
                </div>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
          </div>
        </div>

        {/* Draggable Top/Bottom Message Scrubber Rail */}
        {canScroll && (
          <div
            ref={scrubTrackRef}
            onPointerDown={handleScrubPointerDown}
            onPointerMove={handleScrubPointerMove}
            onPointerUp={handleScrubPointerUp}
            onPointerCancel={handleScrubPointerUp}
            onMouseEnter={() => setShowScrollControls(true)}
            className={`absolute right-1.5 top-14 bottom-14 z-20 flex w-6 touch-none flex-col items-center justify-center transition-opacity duration-200 ${
              isScrubbing || isDraggingMessages || showScrollControls
                ? 'opacity-100'
                : 'opacity-40 hover:opacity-100'
            }`}
            title="Drag to jump to top or bottom"
          >
            <div className="h-full w-[3px] rounded-full bg-[#667781]/25 dark:bg-[#8696A0]/30" />
            <div
              style={{
                top: `calc(${(scrollProgress * 100).toFixed(2)}% - 18px)`,
                backgroundColor: isScrubbing ? 'var(--vc-accent)' : undefined,
              }}
              className={`absolute flex h-9 w-5 cursor-grab items-center justify-center rounded-full border shadow-md transition-transform active:cursor-grabbing ${
                isScrubbing
                  ? 'scale-110 border-transparent text-white'
                  : 'border-[#E9EDEF] dark:border-[#374248] bg-white/95 dark:bg-[#202C33]/95 text-[#54656F] dark:text-[#AEBAC1]'
              }`}
            >
              <div className="flex flex-col gap-0.5">
                <span className="h-0.5 w-2 rounded-full bg-current opacity-80" />
                <span className="h-0.5 w-2 rounded-full bg-current opacity-80" />
                <span className="h-0.5 w-2 rounded-full bg-current opacity-80" />
              </div>
            </div>
            {(isScrubbing || isDraggingMessages) && scrubLabel && (
              <div
                style={{ top: `calc(${(scrollProgress * 100).toFixed(2)}% - 14px)` }}
                className="pointer-events-none absolute right-8 whitespace-nowrap rounded-full bg-[#111B21]/90 dark:bg-[#E9EDEF]/95 px-2.5 py-1 text-[11px] font-semibold text-white dark:text-[#111B21] shadow-lg backdrop-blur-xs"
              >
                {scrollProgress <= 0.02
                  ? `Top · ${scrubLabel}`
                  : scrollProgress >= 0.98
                    ? `Bottom · ${scrubLabel}`
                    : scrubLabel}
              </div>
            )}
          </div>
        )}

        {/* Quick Jump to Top button */}
        {canScroll && scrollProgress > 0.08 && (
          <button
            type="button"
            onClick={() => scrollToEdge('top')}
            className="vc-press absolute right-4 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-[#E9EDEF] dark:border-[#2A3942] bg-white/95 dark:bg-[#202C33]/95 text-[#54656F] dark:text-[#E9EDEF] shadow-md backdrop-blur-xs hover:bg-[#F0F2F5] dark:hover:bg-[#2A3942]"
            title="Jump to top"
            aria-label="Jump to top"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
        )}

        {/* Quick Jump to Bottom button */}
        {canScroll && scrollProgress < 0.94 && (
          <button
            type="button"
            onClick={() => scrollToEdge('bottom')}
            className="vc-press absolute bottom-3 right-4 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-[#E9EDEF] dark:border-[#2A3942] bg-white/95 dark:bg-[#202C33]/95 text-[#54656F] dark:text-[#E9EDEF] shadow-md backdrop-blur-xs hover:bg-[#F0F2F5] dark:hover:bg-[#2A3942]"
            title="Jump to bottom"
            aria-label="Jump to bottom"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Chunked media upload progress bar */}
      {uploadProgress !== null && (
        <div className="border-t border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#182229] px-4 py-2">
          <div className="flex items-center justify-between text-xs text-[#667781] dark:text-[#8696A0] mb-1">
            <span>Uploading media…</span>
            <span className="font-mono-tabular">{Math.round(uploadProgress * 100)}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${Math.round(uploadProgress * 100)}%`,
                backgroundColor: 'var(--vc-accent)',
              }}
            />
          </div>
        </div>
      )}

      {/* Feedback & Active modes bar */}
      {errorMsg && (
        <div className="flex items-center justify-between bg-red-500/10 px-4 py-1.5 text-xs text-red-600 dark:text-red-400">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {(burnMode || selectedEffect) && (
        <div className="flex items-center gap-3 border-t border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#182229] px-4 py-1.5 text-xs">
          {burnMode && (
            <button
              type="button"
              onClick={() => setBurnMode(false)}
              className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400"
            >
              <Flame className="h-3.5 w-3.5" /> Secret 10s ON ×
            </button>
          )}
          {selectedEffect && (
            <button
              type="button"
              onClick={() => setSelectedEffect(null)}
              className="inline-flex items-center gap-1 font-medium text-purple-600 dark:text-purple-400"
            >
              <Sparkles className="h-3.5 w-3.5" /> Effect: {selectedEffect} ×
            </button>
          )}
        </div>
      )}

      {isPeerBlocked && !isGroup && !self && (
        <div className="flex items-center justify-between border-t border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#182229] px-4 py-2 text-xs text-[#667781] dark:text-[#8696A0]">
          <span>You blocked this contact. Unblock to resume normal messaging.</span>
          <button
            type="button"
            onClick={() => void onUnblockPeer()}
            className="ml-3 shrink-0 font-semibold hover:underline"
            style={{ color: 'var(--vc-accent)' }}
          >
            Unblock
          </button>
        </div>
      )}

      {(replyTo || editingMsg) && (
        <div className="flex items-center justify-between border-t border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#182229] px-4 py-2 text-xs">
          <div className="min-w-0">
            <p className="font-semibold" style={{ color: 'var(--vc-accent)' }}>
              {editingMsg ? 'Editing message' : `Replying to ${replyTo?.senderName}`}
            </p>
            <p className="truncate text-[#667781] dark:text-[#8696A0]">
              {editingMsg
                ? editingMsg.text
                : replyTo?.messageType === 'STICKER'
                  ? 'Sticker'
                  : replyTo?.text || replyTo?.pollQuestion || replyTo?.messageType}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setReplyTo(null);
              setEditingMsg(null);
              if (editingMsg) setText('');
            }}
            className="ml-3 rounded p-1 text-[#667781] hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Pill-shaped Modern Composer matching original VerdeChat */}
      <footer className="relative border-t border-[#E9EDEF] dark:border-[#222D34] bg-[#F0F2F5] dark:bg-[#0B141A] px-2.5 sm:px-3.5 py-2">
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleImagePick}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          multiple
          className="hidden"
          onChange={(e) => void handleMediaFilePick(e, 'VIDEO')}
        />
        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => void handleMediaFilePick(e, 'AUDIO')}
        />
        <input
          ref={docInputRef}
          type="file"
          className="hidden"
          onChange={(e) => void handleMediaFilePick(e, 'DOCUMENT')}
        />

        {showEmoji && (
          <StickerDrawer
            initialTab={drawerTab}
            savedStickers={savedStickers}
            onToggleFavoriteSticker={onToggleFavoriteSticker}
            onSelectEmoji={(em) => setText((prev) => prev + em)}
            onSendSticker={async (dataUrl, label) => {
              setErrorMsg(null);
              setSending(true);
              try {
                await onSendMessage({
                  messageType: 'STICKER',
                  text: label,
                  mediaData: dataUrl,
                  replyTo,
                  burnAfterRead: burnMode,
                  effect: selectedEffect,
                });
                onRecordStickerUsed?.(dataUrl, label);
                if (selectedEffect) triggerEffect(selectedEffect);
                setReplyTo(null);
                setBurnMode(false);
                setSelectedEffect(null);
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Could not send sticker.');
              } finally {
                setSending(false);
              }
            }}
            onSendGif={async (dataUrl) => {
              setErrorMsg(null);
              setSending(true);
              try {
                await onSendMessage({
                  messageType: 'GIF',
                  text: '',
                  mediaData: dataUrl,
                  replyTo,
                  burnAfterRead: burnMode,
                  effect: selectedEffect,
                });
                if (selectedEffect) triggerEffect(selectedEffect);
                setReplyTo(null);
                setBurnMode(false);
                setSelectedEffect(null);
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Could not send GIF.');
              } finally {
                setSending(false);
              }
            }}
            onClose={() => setShowEmoji(false)}
          />
        )}

        {/* Vibrant 3-Column Circular Attachment Grid Drawer */}
        {showAttach && (
          <div className="vc-drawer-up absolute bottom-full left-1/2 -translate-x-1/2 sm:left-14 sm:translate-x-0 mb-2.5 z-20 w-[300px] sm:w-[320px] rounded-2xl border border-[#E9EDEF] dark:border-[#222D34] bg-white dark:bg-[#111B21] p-4 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#8696A0]/30" />
            <div className="grid grid-cols-3 gap-x-3 gap-y-4">
              {attachItems.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    style={{ animationDelay: `${idx * 24}ms` }}
                    className="vc-attach-tile vc-press group flex flex-col items-center gap-1.5 text-center"
                  >
                    <span
                      className="flex h-12 w-12 items-center justify-center rounded-full text-white shadow-sm"
                      style={{ backgroundColor: item.bg }}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-[11px] font-medium text-[#54656F] dark:text-[#AEBAC1] leading-tight">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isGroup && chat.sendMessagesAdminsOnly && !chat.adminUids.includes(myUid) ? (
          <div className="flex items-center justify-center rounded-xl bg-white dark:bg-[#202C33] px-4 py-3 text-center text-xs font-medium text-[#667781] dark:text-[#8696A0]">
            Only admins can send messages to this group
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="flex flex-1 items-center gap-1 rounded-full bg-white dark:bg-[#202C33] px-2 py-1 shadow-xs">
            <button
              type="button"
              onClick={() => {
                if (showEmoji && drawerTab === 'stickers') setShowEmoji(false);
                else {
                  setDrawerTab('stickers');
                  setShowEmoji(true);
                  setShowAttach(false);
                }
              }}
              className={`vc-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                showEmoji && drawerTab === 'stickers'
                  ? 'bg-[var(--vc-chip-bg)] text-[var(--vc-chip-text)]'
                  : 'text-[#54656F] dark:text-[#8696A0] hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              title="Stickers"
              aria-label="Stickers"
            >
              <Sticker className="h-[19px] w-[19px]" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (showEmoji && drawerTab === 'gif') setShowEmoji(false);
                else {
                  setDrawerTab('gif');
                  setShowEmoji(true);
                  setShowAttach(false);
                }
              }}
              className={`vc-press flex h-7 shrink-0 items-center justify-center rounded-md border px-1.5 text-[10px] font-bold tracking-wide ${
                showEmoji && drawerTab === 'gif'
                  ? 'border-transparent bg-[var(--vc-chip-bg)] text-[var(--vc-chip-text)]'
                  : 'border-[#54656F]/40 dark:border-[#8696A0]/40 text-[#54656F] dark:text-[#8696A0] hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              title="GIFs"
              aria-label="GIFs"
            >
              GIF
            </button>

            {recording ? (
              <div className="flex flex-1 items-center justify-between px-2 py-1 text-sm text-red-500">
                <span className="inline-flex items-center gap-2 font-mono-tabular font-medium">
                  <span className="vc-record-pulse h-2.5 w-2.5 rounded-full bg-red-500" />
                  Recording · {formatDuration(recordSeconds)}
                </span>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="vc-press flex items-center gap-1 rounded-full bg-red-500 px-3 py-1 text-xs font-semibold text-white"
                >
                  <Square className="h-3 w-3 fill-current" /> Send
                </button>
              </div>
            ) : (
              <input
                value={text}
                onChange={(e) => handleTextChange(e.target.value)}
                placeholder={burnMode ? 'Secret message…' : 'Message'}
                className="flex-1 bg-transparent px-1 py-2 text-[14.5px] text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] outline-none"
              />
            )}

            <button
              type="button"
              onClick={() => {
                setShowAttach((v) => !v);
                setShowEmoji(false);
              }}
              className={`vc-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                showAttach
                  ? 'bg-[var(--vc-chip-bg)] text-[var(--vc-chip-text)] rotate-45'
                  : 'text-[#54656F] dark:text-[#8696A0] hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              aria-label="Attach"
            >
              <Paperclip className="h-5 w-5" />
            </button>
          </div>

          {!recording &&
            (text.trim() ? (
              <button
                key="send-btn"
                type="submit"
                disabled={sending}
                className="vc-send-pop vc-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-sm disabled:opacity-50"
                style={{ backgroundColor: 'var(--vc-accent)' }}
                aria-label="Send message"
              >
                <SendHorizontal className="h-5 w-5" />
              </button>
            ) : (
              <button
                key="mic-btn"
                type="button"
                onClick={startRecording}
                className="vc-send-pop vc-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-sm"
                style={{ backgroundColor: 'var(--vc-accent)' }}
                title="Record voice note"
                aria-label="Record voice note"
              >
                <Mic className="h-5 w-5" />
              </button>
            ))}
        </form>
        )}
      </footer>

      {canvasMenuPos && (
        <ContextMenu
          x={canvasMenuPos.x}
          y={canvasMenuPos.y}
          items={[
            {
              id: 'info',
              label: isGroup ? 'Group info' : 'Contact info',
              icon: <Info className="h-4 w-4" />,
              onClick: onOpenInfo,
            },
            {
              id: 'search',
              label: 'Search messages',
              icon: <Search className="h-4 w-4" />,
              onClick: () => setShowSearch(true),
            },
            {
              id: 'mute',
              label: (chat.mutedBy || []).includes(myUid)
                ? 'Unmute notifications'
                : 'Mute notifications',
              icon: (chat.mutedBy || []).includes(myUid) ? (
                <Bell className="h-4 w-4" />
              ) : (
                <BellOff className="h-4 w-4" />
              ),
              onClick: onToggleMute,
            },
            {
              id: 'theme',
              label: 'Theme & wallpaper',
              icon: <Palette className="h-4 w-4" />,
              onClick: onOpenThemeStudio,
            },
            {
              id: 'archive',
              label: (chat.archivedBy || []).includes(myUid) ? 'Unarchive chat' : 'Archive chat',
              icon: <Archive className="h-4 w-4" />,
              onClick: onToggleArchive,
            },
            {
              id: 'close',
              label: 'Close chat',
              icon: <X className="h-4 w-4" />,
              dividerBefore: true,
              onClick: onBack,
            },
          ]}
          onClose={() => setCanvasMenuPos(null)}
        />
      )}
      {previewFiles && previewFiles.length > 0 && (
        <MultiMediaPreviewModal
          initialFiles={previewFiles}
          recipientName={displayName}
          initialCaption={text.trim()}
          onClose={() => setPreviewFiles(null)}
          onSend={handleQueuePreviewSend}
        />
      )}
    </div>
  );
}
