import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Archive,
  ArrowLeft,
  BarChart3,
  Bell,
  BellOff,
  CalendarClock,
  Camera,
  FileAudio,
  FileText,
  Film,
  Flame,
  Image as ImageIcon,
  Info,
  Lock,
  MapPin,
  Mic,
  Palette,
  Paperclip,
  Phone,
  Pin,
  Receipt,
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
  compressImageToDataUrl,
  formatDateDivider,
  formatDuration,
  isSameDay,
} from '../lib/media';
import type { ChatMessage, ChatThread, ScheduledMessageItem, UserPublic } from '../types';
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
import { StickerDrawer } from './StickerDrawer';

interface ChatViewProps {
  chat: ChatThread;
  messages: ChatMessage[];
  scheduledMessages: ScheduledMessageItem[];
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
}

export function ChatView({
  chat,
  messages,
  scheduledMessages,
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
}: ChatViewProps) {
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [burnMode, setBurnMode] = useState(false);
  const [selectedEffect, setSelectedEffect] = useState<string | null>(null);
  const [showAttach, setShowAttach] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'stickers' | 'emoji' | 'gif'>('stickers');
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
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

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      if (stopTypingRef.current) {
        const stop = stopTypingRef.current;
        stopTypingRef.current = null;
        stop();
      }
    };
  }, [chat.id]);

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

  const handleImagePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setShowAttach(false);
    setErrorMsg(null);
    setSending(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 1024, 680_000);
      await onSendMessage({
        messageType: 'IMAGE',
        text: text.trim(),
        mediaData: dataUrl,
        replyTo,
        burnAfterRead: burnMode,
        effect: selectedEffect,
      });
      if (selectedEffect) triggerEffect(selectedEffect);
      setText('');
      setReplyTo(null);
      setBurnMode(false);
      setSelectedEffect(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not upload image.');
    } finally {
      setSending(false);
    }
  };

  const handleMediaFilePick = async (
    e: ChangeEvent<HTMLInputElement>,
    type: 'VIDEO' | 'AUDIO' | 'DOCUMENT',
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setShowAttach(false);
    setErrorMsg(null);
    if (file.size > 650_000) {
      setErrorMsg(`${type === 'DOCUMENT' ? 'Document' : 'Media'} exceeds 650 KB cloud limit. Pick a smaller clip.`);
      return;
    }
    setSending(true);
    try {
      const dataUrl = await blobToDataUrl(file);
      await onSendMessage({
        messageType: type,
        text: type === 'DOCUMENT' ? file.name : text.trim() || file.name,
        mediaData: dataUrl,
        mediaDurationSec: type === 'AUDIO' ? 12 : type === 'VIDEO' ? 10 : undefined,
        waveform:
          type === 'AUDIO'
            ? Array.from({ length: 24 }, () => Math.floor(6 + Math.random() * 18))
            : undefined,
        replyTo,
      });
      setText('');
      setReplyTo(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not upload file.');
    } finally {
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
        if (blob.size > 650_000) {
          setErrorMsg('Voice message too long. Please keep clips under ~30 seconds.');
          return;
        }
        try {
          const dataUrl = await blobToDataUrl(blob);
          const wave = Array.from({ length: 24 }, () => Math.floor(6 + Math.random() * 18));
          await onSendMessage({
            messageType: 'AUDIO',
            text: 'Voice message',
            mediaData: dataUrl,
            mediaDurationSec: Math.max(1, recordSeconds),
            waveform: wave,
            replyTo,
          });
          setReplyTo(null);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not send voice message.');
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
          className="relative z-10 h-full overflow-y-auto vc-scroll px-3 sm:px-6 lg:px-10 py-4"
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
                  />
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
          </div>
        </div>
      </div>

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
          className="hidden"
          onChange={handleImagePick}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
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
            onSendGif={async (dataUrl, label) => {
              setErrorMsg(null);
              setSending(true);
              try {
                await onSendMessage({
                  messageType: 'GIF',
                  text: label,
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
    </div>
  );
}
