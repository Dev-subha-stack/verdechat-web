import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Flame,
  Forward,
  Info,
  Loader2,
  MapPin,
  Maximize2,
  Pause,
  Pencil,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Pin,
  Play,
  Receipt,
  Reply,
  SmilePlus,
  Sparkles,
  Star,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { downloadChunkedMediaAndPurgeIfDelivered } from '../lib/firestore';
import { formatDuration, formatTimeShort } from '../lib/media';
import { formatByteSize, getCachedObjectUrl, getLocalMedia } from '../lib/mediaCache';
import type { ChatMessage, ChatThread } from '../types';
import { parsePollVoteIndices, QUICK_REACTIONS } from '../types';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';
import { extractFirstUrl, LinkifiedText, LinkPreviewCard } from './LinkPreview';
import type { PhotoViewerItem } from './PhotoViewerModal';

interface MessageBubbleProps {
  message: ChatMessage;
  chat: ChatThread;
  myUid: string;
  showSenderName: boolean;
  isPinned: boolean;
  readReceiptsEnabled: boolean;
  onReact: (msg: ChatMessage, emoji: string) => void;
  onReply: (msg: ChatMessage) => void;
  onStar: (msg: ChatMessage) => void;
  onVotePoll: (msg: ChatMessage, idx: number) => void;
  onToggleSplitPaid: (msg: ChatMessage) => void;
  onEdit: (msg: ChatMessage) => void;
  onForward: (msg: ChatMessage) => void;
  onPin: (msg: ChatMessage | null) => void;
  onDeleteForMe: (msg: ChatMessage) => void;
  onDeleteForEveryone: (msg: ChatMessage) => void;
  onPlayEffect?: (effect: string) => void;
  onOpenPhoto?: (item: PhotoViewerItem) => void;
  onCallBack?: (callType: 'VOICE' | 'VIDEO') => void;
  favoriteStickerUrls?: Set<string>;
  onToggleFavoriteSticker?: (url: string, title: string, makeFavorite: boolean) => void;
}

export function MessageBubble({
  message,
  chat,
  myUid,
  showSenderName,
  isPinned,
  readReceiptsEnabled,
  onReact,
  onReply,
  onStar,
  onVotePoll,
  onToggleSplitPaid,
  onEdit,
  onForward,
  onPin,
  onDeleteForMe,
  onDeleteForEveryone,
  onPlayEffect,
  onOpenPhoto,
  onCallBack,
  favoriteStickerUrls,
  onToggleFavoriteSticker,
}: MessageBubbleProps) {
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [reactOpen, setReactOpen] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [secretLeft, setSecretLeft] = useState(10);
  const [playing, setPlaying] = useState(false);
  const [audioSpeed, setAudioSpeed] = useState<1 | 1.5 | 2>(1);
  const [copied, setCopied] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isChunked = (message.mediaChunkCount || 0) > 0;
  const isMediaMsg =
    message.messageType === 'IMAGE' ||
    message.messageType === 'GIF' ||
    message.messageType === 'VIDEO' ||
    message.messageType === 'AUDIO' ||
    message.messageType === 'DOCUMENT';
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() => {
    if (message.mediaData) return message.mediaData;
    return getCachedObjectUrl(message.id);
  });
  const [downloadingMedia, setDownloadingMedia] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [mediaDownloadError, setMediaDownloadError] = useState<string | null>(null);

  useEffect(() => {
    if (message.mediaData) {
      setResolvedUrl(message.mediaData);
      return;
    }
    if (!isMediaMsg) return;
    let cancelled = false;
    void getLocalMedia(message.id).then((found) => {
      if (!cancelled && found) setResolvedUrl(found.url);
    });
    return () => {
      cancelled = true;
    };
  }, [message.id, message.mediaData, isMediaMsg]);

  const handleDownloadChunked = async () => {
    if (downloadingMedia) return;
    setDownloadingMedia(true);
    setDownloadProgress(0.06);
    setMediaDownloadError(null);
    try {
      const url = await downloadChunkedMediaAndPurgeIfDelivered(message, (frac) => {
        setDownloadProgress(frac);
      });
      if (url) setResolvedUrl(url);
      else setMediaDownloadError('Media unavailable or already removed from cloud.');
    } catch {
      setMediaDownloadError('Download failed.');
    } finally {
      setDownloadingMedia(false);
    }
  };

  const revealSecret = () => {
    setRevealed(true);
    setSecretLeft(10);
    const interval = window.setInterval(() => {
      setSecretLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setRevealed(false);
          return 10;
        }
        return prev - 1;
      });
    }, 1000);
  };

  if (message.messageType === 'SYSTEM') {
    return (
      <div className="my-2 flex justify-center">
        <span className="rounded-md bg-[#F7F8FA]/90 dark:bg-[#182229]/90 px-3 py-1 text-xs text-[#667781] dark:text-[#8696A0] shadow-xs">
          {message.text}
        </span>
      </div>
    );
  }

  const isMe = message.senderId === myUid;
  const isStarred = (message.starredBy || []).includes(myUid);
  const isFramelessSticker =
    message.messageType === 'STICKER' &&
    !message.deletedForEveryone &&
    Boolean(message.mediaData) &&
    !message.burnAfterRead;
  const reactionEntries = Object.entries(message.reactions || {});
  const groupedReactions = reactionEntries.reduce<Record<string, string[]>>((acc, [uid, emoji]) => {
    if (!acc[emoji]) acc[emoji] = [];
    acc[emoji].push(uid);
    return acc;
  }, {});

  const othersRead = (message.readBy || []).some((u) => u !== myUid);
  const allRead = chat.memberUids.filter((u) => u !== myUid).every((u) => (message.readBy || []).includes(u));
  const showBlueTicks = isMe && readReceiptsEnabled && (othersRead || allRead) && chat.memberUids.length > 1;
  const hasUrlInText = Boolean(
    message.text &&
      message.messageType !== 'CALL' &&
      message.messageType !== 'STICKER' &&
      message.messageType !== 'GIF' &&
      message.messageType !== 'DOCUMENT' &&
      message.messageType !== 'SPLIT_BILL' &&
      extractFirstUrl(message.text),
  );
  const showInlineForwardButton =
    !message.deletedForEveryone &&
    !message.burnAfterRead &&
    message.messageType !== 'CALL' &&
    (isMediaMsg ||
      message.messageType === 'STICKER' ||
      message.messageType === 'LOCATION' ||
      Boolean(message.forwarded) ||
      hasUrlInText);

  const toggleAudio = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      void el.play().then(() => setPlaying(true)).catch(() => {});
    }
  };

  const handleCopy = () => {
    if (message.text) {
      void navigator.clipboard.writeText(message.text).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    }
  };

  const openContextMenu = (x: number, y: number) => {
    setReactOpen(false);
    setContextMenuPos({ x, y });
  };

  const menuItems: ContextMenuItem[] = [
    {
      id: 'info',
      label: 'Message info',
      icon: <Info className="h-4 w-4" />,
      onClick: () => setShowInfo(true),
    },
    {
      id: 'reply',
      label: 'Reply',
      icon: <Reply className="h-4 w-4" />,
      onClick: () => onReply(message),
    },
    ...(message.text &&
    !message.deletedForEveryone &&
    !isFramelessSticker &&
    message.messageType !== 'GIF'
      ? [
          {
            id: 'copy',
            label: copied ? 'Copied' : 'Copy',
            icon: <Copy className="h-4 w-4" />,
            onClick: handleCopy,
          },
        ]
      : []),
    ...(!message.deletedForEveryone && message.messageType === 'STICKER' && message.mediaData && onToggleFavoriteSticker
      ? [
          {
            id: 'fav-sticker',
            label: favoriteStickerUrls?.has(message.mediaData)
              ? 'Remove from saved stickers'
              : 'Add to saved stickers',
            icon: (
              <Star
                className={`h-4 w-4 ${
                  favoriteStickerUrls?.has(message.mediaData) ? 'text-amber-500 fill-amber-500' : ''
                }`}
              />
            ),
            onClick: () =>
              onToggleFavoriteSticker(
                message.mediaData!,
                message.text || 'Sticker',
                !favoriteStickerUrls?.has(message.mediaData!),
              ),
          },
        ]
      : []),
    ...(!message.deletedForEveryone
      ? [
          {
            id: 'forward',
            label: 'Forward',
            icon: <Forward className="h-4 w-4" />,
            onClick: () => onForward(message),
          },
          {
            id: 'pin',
            label: isPinned ? 'Unpin' : 'Pin',
            icon: <Pin className="h-4 w-4" />,
            onClick: () => onPin(isPinned ? null : message),
          },
          {
            id: 'star',
            label: isStarred ? 'Unstar' : 'Star',
            icon: (
              <Star
                className={`h-4 w-4 ${isStarred ? 'text-amber-500 fill-amber-500' : ''}`}
              />
            ),
            onClick: () => onStar(message),
          },
        ]
      : []),
    ...(isMe && message.messageType === 'TEXT' && !message.deletedForEveryone
      ? [
          {
            id: 'edit',
            label: 'Edit',
            icon: <Pencil className="h-4 w-4" />,
            onClick: () => onEdit(message),
          },
        ]
      : []),
    {
      id: 'delete-me',
      label: 'Delete for me',
      icon: <Trash2 className="h-4 w-4" />,
      danger: true,
      dividerBefore: true,
      onClick: () => onDeleteForMe(message),
    },
    ...(isMe && !message.deletedForEveryone
      ? [
          {
            id: 'delete-all',
            label: 'Delete for everyone',
            icon: <Trash2 className="h-4 w-4" />,
            danger: true,
            onClick: () => onDeleteForEveryone(message),
          },
        ]
      : []),
  ];

  return (
    <div
      className={`group relative flex w-full items-center gap-1.5 ${isMe ? 'justify-end' : 'justify-start'} mb-1`}
      onMouseLeave={() => {
        setReactOpen(false);
      }}
    >
      {showInlineForwardButton && isMe && (
        <button
          type="button"
          onClick={() => onForward(message)}
          className="vc-press flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/10 dark:bg-white/10 text-[#54656F] dark:text-[#AEBAC1] opacity-70 transition-opacity hover:opacity-100 hover:bg-black/15 dark:hover:bg-white/20"
          title="Forward"
          aria-label="Forward message"
        >
          <Forward className="h-3.5 w-3.5" />
        </button>
      )}
      <div
        className={`relative max-w-[82%] sm:max-w-[68%] ${reactionEntries.length > 0 ? 'mb-3' : ''} ${
          isFramelessSticker ? '' : isMe ? 'vc-bubble-in-me' : 'vc-bubble-in-other'
        }`}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          openContextMenu(e.clientX, e.clientY);
        }}
      >
        {/* Floating action bar on hover */}
        {!message.deletedForEveryone && (
          <div
            className={`absolute top-1 z-20 hidden group-hover:flex items-center gap-0.5 rounded-full bg-white dark:bg-[#233138] border border-[#E9EDEF] dark:border-[#2A3942] px-1 py-0.5 shadow-sm ${
              isMe ? 'right-full mr-1.5' : 'left-full ml-1.5'
            }`}
          >
            <button
              type="button"
              onClick={() => setReactOpen((v) => !v)}
              className="rounded-full p-1 text-[#667781] hover:bg-[#F0F2F5] dark:hover:bg-[#111B21]"
              title="React"
            >
              <SmilePlus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onReply(message)}
              className="rounded-full p-1 text-[#667781] hover:bg-[#F0F2F5] dark:hover:bg-[#111B21]"
              title="Reply"
            >
              <Reply className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                openContextMenu(rect.left, rect.bottom + 4);
              }}
              className="rounded-full p-1 text-[#667781] hover:bg-[#F0F2F5] dark:hover:bg-[#111B21]"
              title="Message options"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Quick reaction picker */}
        {reactOpen && (
          <div
            className={`vc-reaction-bar-in absolute -top-11 z-30 flex items-center gap-1 rounded-full bg-white dark:bg-[#233138] border border-[#E9EDEF] dark:border-[#2A3942] px-2 py-1 shadow-lg ${
              isMe ? 'right-0' : 'left-0'
            }`}
          >
            {QUICK_REACTIONS.map((emoji, idx) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onReact(message, emoji);
                  setReactOpen(false);
                }}
                style={{ animationDelay: `${idx * 30}ms` }}
                className="vc-emoji-stagger vc-press text-base hover:scale-125 px-0.5"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        {/* Old inline menu replaced by viewport-aware WhatsApp Web ContextMenu */}

        {/* Bubble surface (frameless for stickers) */}
        <div
          className={
            isFramelessSticker
              ? 'bg-transparent p-0 shadow-none'
              : `rounded-lg px-3 py-2 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${
                  isMe
                    ? 'bg-[var(--vc-outgoing-bg)] text-[var(--vc-outgoing-text)] rounded-tr-xs'
                    : 'bg-white dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] rounded-tl-xs'
                }`
          }
        >
          {showSenderName && !isMe && !isFramelessSticker && (
            <p
              className="mb-0.5 text-xs font-semibold"
              style={{ color: 'var(--vc-accent)' }}
            >
              {message.senderName}
            </p>
          )}
          {showSenderName && !isMe && isFramelessSticker && (
            <span
              className="mb-1 inline-block rounded-full bg-white/85 dark:bg-black/55 px-2 py-0.5 text-[10.5px] font-semibold backdrop-blur-xs"
              style={{ color: 'var(--vc-accent)' }}
            >
              {message.senderName}
            </span>
          )}

          {message.forwarded && !message.deletedForEveryone && (
            <p className="mb-1 flex items-center gap-1 text-[11px] italic text-[#667781] dark:text-[#8696A0]">
              <Forward className="h-3 w-3" /> Forwarded
            </p>
          )}

          {message.replyToPreview && !message.deletedForEveryone && (
            <div className="mb-1.5 rounded-md bg-black/5 dark:bg-black/25 px-2.5 py-1.5 text-xs">
              <p className="font-semibold" style={{ color: 'var(--vc-accent)' }}>
                {message.replyToSenderName || 'Message'}
              </p>
              <p className="line-clamp-2 text-[#667781] dark:text-[#8696A0]">
                {message.replyToPreview}
              </p>
            </div>
          )}

          {/* Message Body */}
          {message.deletedForEveryone ? (
            <p className="text-sm italic text-[#667781] dark:text-[#8696A0]">
              This message was deleted
            </p>
          ) : message.burnAfterRead && !revealed && !isMe ? (
            <button
              type="button"
              onClick={revealSecret}
              className="flex items-center gap-2 rounded-md bg-amber-500/15 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-200 hover:bg-amber-500/25"
            >
              <Flame className="h-4 w-4 text-amber-500" />
              Tap to view secret message (10s)
            </button>
          ) : (
            <>
              {message.burnAfterRead && revealed && !isMe && (
                <div className="mb-1 flex items-center gap-1 font-mono-tabular text-[10.5px] font-medium text-amber-600 dark:text-amber-400">
                  <Flame className="h-3 w-3" />
                  <span>Hiding in {secretLeft}s</span>
                </div>
              )}
              {message.effect && onPlayEffect && (
                <button
                  type="button"
                  onClick={() => onPlayEffect(message.effect!)}
                  className="mb-1 inline-flex items-center gap-1 text-[10.5px] font-medium opacity-80 hover:opacity-100"
                  style={{ color: 'var(--vc-accent)' }}
                  title="Replay effect"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{message.effect.charAt(0) + message.effect.slice(1).toLowerCase()}</span>
                </button>
              )}
              {isFramelessSticker && message.mediaData && (
                <div className="vc-sticker-pop relative py-0.5">
                  <img
                    src={message.mediaData}
                    alt={message.text || 'Sticker'}
                    referrerPolicy="no-referrer"
                    className="h-[168px] w-[168px] object-contain select-none drop-shadow-sm"
                  />
                  {onToggleFavoriteSticker && (
                    <button
                      type="button"
                      onClick={() =>
                        onToggleFavoriteSticker(
                          message.mediaData!,
                          message.text || 'Sticker',
                          !favoriteStickerUrls?.has(message.mediaData!),
                        )
                      }
                      className={`absolute right-1 top-1 rounded-full bg-black/55 p-1.5 text-white shadow-sm backdrop-blur-xs transition-opacity ${
                        favoriteStickerUrls?.has(message.mediaData)
                          ? 'opacity-90'
                          : 'opacity-0 group-hover:opacity-100'
                      }`}
                      title={
                        favoriteStickerUrls?.has(message.mediaData)
                          ? 'Remove from saved stickers'
                          : 'Save sticker'
                      }
                      aria-label="Save sticker"
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          favoriteStickerUrls?.has(message.mediaData)
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-white'
                        }`}
                      />
                    </button>
                  )}
                </div>
              )}

              {(message.messageType === 'IMAGE' || message.messageType === 'GIF') &&
                (resolvedUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPhoto?.({
                        id: message.id,
                        url: resolvedUrl,
                        kind: message.messageType === 'GIF' ? 'GIF' : 'IMAGE',
                        caption: message.messageType === 'GIF' ? undefined : message.text || undefined,
                        senderName: isMe ? 'You' : message.senderName,
                        timestamp: formatTimeShort(message.createdAt),
                        fileName: message.mediaFileName || undefined,
                        sizeBytes: message.mediaSizeBytes || undefined,
                        isGif: message.messageType === 'GIF',
                      })
                    }
                    className="relative mb-1.5 block w-full overflow-hidden rounded-md cursor-zoom-in"
                  >
                    <img
                      src={resolvedUrl}
                      alt={message.text || (message.messageType === 'GIF' ? 'GIF' : 'Shared photo')}
                      referrerPolicy="no-referrer"
                      className="max-h-72 w-full object-cover"
                    />
                    {message.messageType === 'GIF' && (
                      <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white backdrop-blur-xs">
                        GIF
                      </span>
                    )}
                  </button>
                ) : (
                  <div className="mb-1.5 flex min-w-[220px] flex-col items-center justify-center gap-2 rounded-md bg-black/10 dark:bg-black/30 px-4 py-6 text-center">
                    {isChunked && !message.mediaPurged ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleDownloadChunked()}
                          disabled={downloadingMedia}
                          className="flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-70"
                          style={{ backgroundColor: 'var(--vc-accent)' }}
                        >
                          {downloadingMedia ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {downloadingMedia
                              ? `Downloading ${Math.round(downloadProgress * 100)}%`
                              : `Download photo${message.mediaSizeBytes ? ` · ${formatByteSize(message.mediaSizeBytes)}` : ''}`}
                          </span>
                        </button>
                        {downloadingMedia && (
                          <div className="h-1 w-36 overflow-hidden rounded-full bg-black/15 dark:bg-white/15">
                            <div
                              className="h-full transition-all duration-150"
                              style={{
                                width: `${Math.round(downloadProgress * 100)}%`,
                                backgroundColor: 'var(--vc-accent)',
                              }}
                            />
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                        {mediaDownloadError || 'Photo not saved on this browser'}
                      </p>
                    )}
                  </div>
                ))}

              {message.messageType === 'STICKER' && !isFramelessSticker && message.mediaData && (
                <div className="mb-1 flex justify-center">
                  <img
                    src={message.mediaData}
                    alt={message.text || 'Sticker'}
                    referrerPolicy="no-referrer"
                    className="h-[168px] w-[168px] object-contain select-none"
                  />
                </div>
              )}

              {message.messageType === 'VIDEO' &&
                (resolvedUrl ? (
                  <div className="group/vid relative mb-1.5 overflow-hidden rounded-md bg-black">
                    <video
                      controls
                      src={resolvedUrl}
                      className="max-h-72 w-full rounded-md bg-black"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPhoto?.({
                          id: message.id,
                          url: resolvedUrl,
                          kind: 'VIDEO',
                          caption: message.text || undefined,
                          senderName: isMe ? 'You' : message.senderName,
                          timestamp: formatTimeShort(message.createdAt),
                          fileName: message.mediaFileName || undefined,
                          sizeBytes: message.mediaSizeBytes || undefined,
                        })
                      }
                      className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white opacity-0 backdrop-blur-xs transition-opacity group-hover/vid:opacity-100 hover:bg-black/80"
                      title="Open in media viewer"
                      aria-label="Open video in media viewer"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="mb-1.5 flex min-w-[230px] flex-col items-center justify-center gap-2 rounded-md bg-black/10 dark:bg-black/30 px-4 py-6 text-center">
                    {isChunked && !message.mediaPurged ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleDownloadChunked()}
                          disabled={downloadingMedia}
                          className="flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-70"
                          style={{ backgroundColor: 'var(--vc-accent)' }}
                        >
                          {downloadingMedia ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {downloadingMedia
                              ? `Downloading ${Math.round(downloadProgress * 100)}%`
                              : `Download video${message.mediaSizeBytes ? ` · ${formatByteSize(message.mediaSizeBytes)}` : ''}`}
                          </span>
                        </button>
                        {downloadingMedia && (
                          <div className="h-1 w-36 overflow-hidden rounded-full bg-black/15 dark:bg-white/15">
                            <div
                              className="h-full transition-all duration-150"
                              style={{
                                width: `${Math.round(downloadProgress * 100)}%`,
                                backgroundColor: 'var(--vc-accent)',
                              }}
                            />
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                        {mediaDownloadError || 'Video not saved on this browser'}
                      </p>
                    )}
                  </div>
                ))}

              {message.messageType === 'AUDIO' && (() => {
                const isUploadedAudioFile =
                  Boolean(message.mediaFileName) &&
                  (message.text || '').toLowerCase() !== 'voice message';
                const cycleSpeed = () => {
                  const next: 1 | 1.5 | 2 = audioSpeed === 1 ? 1.5 : audioSpeed === 1.5 ? 2 : 1;
                  setAudioSpeed(next);
                  if (audioRef.current) audioRef.current.playbackRate = next;
                };
                return (
                  <div className="flex min-w-[235px] items-center gap-2.5 py-1">
                    {resolvedUrl && (
                      <audio
                        ref={audioRef}
                        src={resolvedUrl}
                        onLoadedMetadata={() => {
                          if (audioRef.current) audioRef.current.playbackRate = audioSpeed;
                        }}
                        onEnded={() => setPlaying(false)}
                        className="hidden"
                      />
                    )}
                    <div className="flex flex-col items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (!resolvedUrl && isChunked && !message.mediaPurged) {
                            void handleDownloadChunked();
                            return;
                          }
                          if (audioRef.current) audioRef.current.playbackRate = audioSpeed;
                          toggleAudio();
                        }}
                        disabled={!resolvedUrl && (!isChunked || Boolean(message.mediaPurged))}
                        className="flex h-10 w-10 items-center justify-center rounded-full text-white disabled:opacity-40"
                        style={{ backgroundColor: isUploadedAudioFile ? '#F97316' : 'var(--vc-accent)' }}
                        aria-label={
                          !resolvedUrl && isChunked && !message.mediaPurged
                            ? 'Download audio'
                            : playing
                              ? 'Pause audio'
                              : 'Play audio'
                        }
                      >
                        {downloadingMedia ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : !resolvedUrl && isChunked && !message.mediaPurged ? (
                          <Download className="h-4 w-4" />
                        ) : playing ? (
                          <Pause className="h-4 w-4" />
                        ) : (
                          <Play className="h-4 w-4 ml-0.5" />
                        )}
                      </button>
                      {isUploadedAudioFile && (
                        <span className="font-mono-tabular text-[9.5px] text-[#667781] dark:text-[#8696A0]">
                          {formatDuration(message.mediaDurationSec || 0)}
                        </span>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex h-6 items-center gap-[2px]">
                        {(message.waveform && message.waveform.length > 0
                          ? message.waveform
                          : [12, 24, 18, 30, 14, 22, 28, 16, 26, 20, 12, 24, 18, 22, 16, 14]
                        )
                          .slice(0, 28)
                          .map((amp, i) => (
                            <span
                              key={i}
                              className="w-[3px] rounded-full bg-[#667781]/50 dark:bg-[#8696A0]/60"
                              style={{ height: `${Math.max(4, Math.min(24, Number(amp)))}px` }}
                            />
                          ))}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono-tabular text-[11px] text-[#667781] dark:text-[#8696A0]">
                          {downloadingMedia
                            ? `${Math.round(downloadProgress * 100)}%`
                            : isUploadedAudioFile
                              ? message.mediaFileName
                              : formatDuration(message.mediaDurationSec || 0)}
                        </span>
                        <button
                          type="button"
                          onClick={cycleSpeed}
                          className="vc-press shrink-0 rounded-md px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold transition-colors"
                          style={{
                            backgroundColor: playing
                              ? isUploadedAudioFile
                                ? '#F97316'
                                : 'var(--vc-accent)'
                              : isUploadedAudioFile
                                ? 'rgba(249, 115, 22, 0.16)'
                                : 'rgba(0, 168, 132, 0.14)',
                            color: playing
                              ? '#FFFFFF'
                              : isUploadedAudioFile
                                ? '#F97316'
                                : 'var(--vc-accent)',
                          }}
                          title="Change playback speed"
                        >
                          {audioSpeed}x
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {message.messageType === 'POLL' && (
                <div className="min-w-[230px] space-y-2 py-0.5">
                  <p className="text-sm font-semibold">{message.pollQuestion}</p>
                  <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                    {message.pollAllowMultiple ? 'Select one or more' : 'Select one'}
                  </p>
                  {(() => {
                    const votes = message.pollVotes || {};
                    const counts = (message.pollOptions || []).map((_, idx) =>
                      Object.values(votes).filter((raw) => parsePollVoteIndices(raw).includes(idx)).length,
                    );
                    const totalVotes = counts.reduce((a, b) => a + b, 0);
                    const myVotes = new Set(parsePollVoteIndices(votes[myUid]));
                    return (message.pollOptions || []).map((opt, idx) => {
                      const pct = totalVotes > 0 ? Math.round((counts[idx] / totalVotes) * 100) : 0;
                      const picked = myVotes.has(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onVotePoll(message, idx)}
                          className="relative w-full overflow-hidden rounded-md border border-[#E9EDEF] dark:border-[#2A3942] bg-white/60 dark:bg-black/20 px-2.5 py-1.5 text-left text-xs transition-colors hover:border-[var(--vc-accent)]"
                        >
                          <div
                            className="absolute inset-y-0 left-0 opacity-20 transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
                            style={{ width: `${pct}%`, backgroundColor: 'var(--vc-accent)' }}
                          />
                          <div className="relative flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 font-medium">
                              <span
                                className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
                                  picked ? 'border-transparent text-white' : 'border-[#8696A0]'
                                }`}
                                style={{ backgroundColor: picked ? 'var(--vc-accent)' : undefined }}
                              >
                                {picked && <Check className="h-2.5 w-2.5" />}
                              </span>
                              {opt}
                            </span>
                            <span className="font-mono-tabular text-[11px] text-[#667781] dark:text-[#8696A0]">
                              {counts[idx]}
                            </span>
                          </div>
                        </button>
                      );
                    });
                  })()}
                </div>
              )}

              {message.messageType === 'LOCATION' && (
                <a
                  href={`https://www.google.com/maps?q=${message.latitude ?? 0},${message.longitude ?? 0}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-w-[200px] items-center gap-2.5 rounded-md bg-black/5 dark:bg-black/25 p-2.5 hover:bg-black/10 transition-colors"
                >
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
                    style={{ backgroundColor: 'var(--vc-accent)' }}
                  >
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{message.locationName || 'Shared location'}</p>
                    <p className="font-mono-tabular text-[11px] text-[#667781] dark:text-[#8696A0]">
                      {message.latitude?.toFixed(4)}, {message.longitude?.toFixed(4)}
                    </p>
                  </div>
                </a>
              )}

              {message.messageType === 'DOCUMENT' && (
                <div className="flex min-w-[220px] items-center gap-2.5 rounded-md bg-black/5 dark:bg-black/25 p-2.5">
                  <FileText className="h-5 w-5 shrink-0 text-indigo-500" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {message.mediaFileName || message.text || 'Document'}
                    </p>
                    <div className="mt-0.5 flex items-center gap-2 text-xs">
                      {message.mediaSizeBytes ? (
                        <span className="text-[#667781] dark:text-[#8696A0] tabular-nums">
                          {formatByteSize(message.mediaSizeBytes)}
                        </span>
                      ) : null}
                      {resolvedUrl ? (
                        <a
                          href={resolvedUrl}
                          download={message.mediaFileName || message.text || 'document'}
                          className="font-medium hover:underline"
                          style={{ color: 'var(--vc-accent)' }}
                        >
                          Download
                        </a>
                      ) : isChunked && !message.mediaPurged ? (
                        <button
                          type="button"
                          onClick={() => void handleDownloadChunked()}
                          disabled={downloadingMedia}
                          className="inline-flex items-center gap-1 font-medium hover:underline disabled:opacity-60"
                          style={{ color: 'var(--vc-accent)' }}
                        >
                          {downloadingMedia && <Loader2 className="h-3 w-3 animate-spin" />}
                          {downloadingMedia
                            ? `Fetching ${Math.round(downloadProgress * 100)}%`
                            : 'Fetch & save'}
                        </button>
                      ) : (
                        <span className="text-[#667781] dark:text-[#8696A0]">
                          {mediaDownloadError || 'Not saved on this browser'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {message.messageType === 'SPLIT_BILL' && (
                <div className="min-w-[220px] space-y-2 rounded-md bg-black/5 dark:bg-black/25 p-2.5">
                  <div className="flex items-center gap-2">
                    <Receipt className="h-4 w-4 shrink-0" style={{ color: 'var(--vc-accent)' }} />
                    <span className="text-sm font-semibold">{message.text || 'Split bill'}</span>
                  </div>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-[#667781] dark:text-[#8696A0]">Total</span>
                    <span className="font-mono-tabular text-sm font-semibold">
                      ${(message.splitTotal || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#667781] dark:text-[#8696A0]">
                    <span>
                      {(message.splitPaidUids || []).length}/{Math.max(1, chat.memberUids.length)} paid
                    </span>
                    <span>
                      ${((message.splitTotal || 0) / Math.max(1, chat.memberUids.length)).toFixed(2)} each
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleSplitPaid(message)}
                    className="w-full rounded-md py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: (message.splitPaidUids || []).includes(myUid)
                        ? '#64748B'
                        : 'var(--vc-accent)',
                    }}
                  >
                    {(message.splitPaidUids || []).includes(myUid) ? 'Paid · Tap to undo' : 'Mark as paid'}
                  </button>
                </div>
              )}

              {message.messageType === 'CALL' && (() => {
                const callType: 'VOICE' | 'VIDEO' =
                  message.mediaMimeType === 'VIDEO' ? 'VIDEO' : 'VOICE';
                const direction = message.mediaFileName || '';
                const isMissed =
                  direction === 'MISSED' ||
                  (message.text || '').toLowerCase().includes('missed');
                const durationSec = Math.max(0, Number(message.mediaDurationSec || 0));
                const mins = Math.floor(durationSec / 60);
                const secs = durationSec % 60;
                const durationLabel =
                  durationSec > 0
                    ? mins >= 2 && secs === 0
                      ? `${mins} mins`
                      : mins === 1 && secs === 0
                        ? '1 min'
                        : mins > 0
                          ? `${mins} min ${secs} sec`
                          : `${secs} sec`
                    : '';
                const title = isMissed
                  ? callType === 'VIDEO'
                    ? 'Missed video call'
                    : 'Missed voice call'
                  : callType === 'VIDEO'
                    ? 'Video call'
                    : 'Voice call';
                const subtitle = durationLabel
                  ? durationLabel
                  : isMissed
                    ? 'No answer'
                    : (message.text || '').toLowerCase().includes('no answer')
                      ? 'No answer'
                      : 'Tap to call back';
                const CallIcon = isMissed
                  ? PhoneMissed
                  : callType === 'VIDEO'
                    ? Video
                    : isMe
                      ? PhoneOutgoing
                      : PhoneIncoming;

                return (
                  <button
                    type="button"
                    onClick={() => onCallBack?.(callType)}
                    disabled={!onCallBack}
                    className="flex min-w-[215px] items-center gap-3 rounded-lg bg-black/5 dark:bg-black/25 px-3 py-2.5 text-left transition-colors hover:bg-black/10 dark:hover:bg-black/35 disabled:cursor-default"
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
                      style={{ backgroundColor: isMissed ? '#E53935' : 'var(--vc-accent)' }}
                    >
                      <CallIcon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block truncate text-[13.5px] font-semibold ${
                          isMissed ? 'text-[#E53935]' : ''
                        }`}
                      >
                        {title}
                      </span>
                      <span className="block truncate text-[11.5px] text-[#667781] dark:text-[#8696A0]">
                        {subtitle}
                      </span>
                    </span>
                  </button>
                );
              })()}

              {message.text &&
                !isFramelessSticker &&
                message.messageType !== 'STICKER' &&
                message.messageType !== 'GIF' &&
                message.messageType !== 'DOCUMENT' &&
                message.messageType !== 'SPLIT_BILL' &&
                message.messageType !== 'CALL' && (() => {
                  const firstUrl = extractFirstUrl(message.text);
                  return (
                    <>
                      <p className="whitespace-pre-wrap break-words text-[14.2px] leading-[1.42]">
                        <LinkifiedText text={message.text} />
                      </p>
                      {firstUrl && <LinkPreviewCard url={firstUrl} />}
                    </>
                  );
                })()}
            </>
          )}

          {/* Timestamp & status meta */}
          <div
            className={
              isFramelessSticker
                ? `mt-1 flex ${isMe ? 'justify-end' : 'justify-start'}`
                : 'mt-1 flex items-center justify-end gap-1 text-[10.5px] text-[#667781] dark:text-[#8696A0]'
            }
          >
            <div
              className={
                isFramelessSticker
                  ? 'inline-flex items-center gap-1 rounded-full bg-white/85 dark:bg-black/55 px-2 py-0.5 text-[10.5px] text-[#54656F] dark:text-[#E9EDEF] backdrop-blur-xs shadow-xs'
                  : 'inline-flex items-center gap-1'
              }
            >
              {message.burnAfterRead && !message.deletedForEveryone && (
                <Flame className="h-3 w-3 text-amber-500" />
              )}
              {isPinned && <Pin className="h-2.5 w-2.5" />}
              {isStarred && <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" />}
              {message.edited && !message.deletedForEveryone && <span>edited</span>}
              <span className="font-mono-tabular">{formatTimeShort(message.createdAt)}</span>
              {isMe && !message.deletedForEveryone && (
                showBlueTicks ? (
                  <CheckCheck className="h-3.5 w-3.5 text-[#34B7F1]" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )
              )}
            </div>
          </div>
        </div>

        {/* Reaction strip anchored under bubble */}
        {Object.keys(groupedReactions).length > 0 && (
          <div
            className={`absolute -bottom-3.5 flex items-center gap-1 ${isMe ? 'right-1' : 'left-1'}`}
          >
            {Object.entries(groupedReactions).map(([emoji, uids]) => (
              <button
                key={`${emoji}_${uids.length}`}
                type="button"
                onClick={() => onReact(message, emoji)}
                className="vc-reaction-pop vc-press flex items-center gap-0.5 rounded-full border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#233138] px-1.5 py-0.5 text-[11px] shadow-xs"
              >
                <span>{emoji}</span>
                {uids.length > 1 && <span className="font-mono-tabular text-[10px]">{uids.length}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {showInlineForwardButton && !isMe && (
        <button
          type="button"
          onClick={() => onForward(message)}
          className="vc-press flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/10 dark:bg-white/10 text-[#54656F] dark:text-[#AEBAC1] opacity-70 transition-opacity hover:opacity-100 hover:bg-black/15 dark:hover:bg-white/20"
          title="Forward"
          aria-label="Forward message"
        >
          <Forward className="h-3.5 w-3.5" />
        </button>
      )}

      {contextMenuPos && (
        <ContextMenu
          x={contextMenuPos.x}
          y={contextMenuPos.y}
          items={menuItems}
          showReactions={!message.deletedForEveryone}
          selectedReaction={message.reactions?.[myUid]}
          onSelectReaction={(emoji) => onReact(message, emoji)}
          onClose={() => setContextMenuPos(null)}
        />
      )}

      {showInfo && (
        <div
          className="vc-modal-backdrop fixed inset-0 z-[105] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setShowInfo(false)}
        >
          <div
            className="vc-modal-pop w-full max-w-xs rounded-xl bg-white dark:bg-[#111B21] border border-[#E9EDEF] dark:border-[#222D34] p-4 shadow-xl text-xs text-[#111B21] dark:text-[#E9EDEF]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h4 className="font-display text-sm font-semibold">Message info</h4>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                className="rounded p-1 text-[#667781] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-[#54656F] dark:text-[#AEBAC1]">
              <div className="flex justify-between">
                <span>Sender</span>
                <span className="font-medium text-[#111B21] dark:text-[#E9EDEF]">
                  {isMe ? 'You' : message.senderName}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Sent</span>
                <span className="font-mono-tabular">
                  {message.createdAt?.toDate
                    ? message.createdAt.toDate().toLocaleString()
                    : formatTimeShort(message.createdAt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Read by</span>
                <span className="font-mono-tabular">
                  {(message.readBy || []).length} / {Math.max(1, chat.memberUids.length)}
                </span>
              </div>
              {message.messageType === 'CALL' && (
                <div className="flex justify-between">
                  <span>Type</span>
                  <span className="font-medium text-[#111B21] dark:text-[#E9EDEF]">Call</span>
                </div>
              )}
              {message.edited && (
                <div className="flex justify-between">
                  <span>Status</span>
                  <span>Edited</span>
                </div>
              )}
              {isStarred && (
                <div className="flex justify-between">
                  <span>Starred</span>
                  <span className="text-amber-500">Yes</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
