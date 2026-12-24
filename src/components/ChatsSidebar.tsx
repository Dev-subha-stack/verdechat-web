import { useEffect, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowUpToLine,
  Ban,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ChevronDown,
  GripVertical,
  Heart,
  Info,
  KeyRound,
  Lock,
  LockOpen,
  LogOut,
  Mail,
  MailOpen,
  MessageSquareText,
  Phone,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  SquarePen,
  Star,
  Trash2,
} from 'lucide-react';
import { formatChatTimestamp, formatTimeShort } from '../lib/media';
import { loadChatOrder, saveChatOrder, verifySecretCode } from '../lib/security';
import type { ChatThread, CustomChatList, MessageSearchHit, UserPublic } from '../types';
import {
  isChatUnread,
  isSelfChat,
  isUserOnlineVisible,
  resolveChatAvatarUrl,
  resolveChatDisplayName,
} from '../types';
import { Avatar } from './Avatar';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';

interface ChatsSidebarProps {
  chats: ChatThread[];
  chatLists: CustomChatList[];
  publicUsers: UserPublic[];
  myUid: string;
  selfPhotoUrl?: string | null;
  activeChatId: string | null;
  manualUnreadIds: string[];
  lockedChatIds: string[];
  hideLockedChats: boolean;
  secretCodeHash: string | null;
  blockedUids: string[];
  messageSearchHits: MessageSearchHit[];
  messageSearching: boolean;
  onSearchQueryChange: (q: string) => void;
  onSelectChat: (chatId: string) => void;
  onStartDirectChat: (peer: UserPublic) => void;
  onNewChat: () => void;
  onNewList: () => void;
  onDeleteList: (listId: string) => void;
  onOpenStarred: () => void;
  onOpenLockSettings: () => void;
  onToggleLockChat: (chatId: string) => void;
  onToggleBlockUser: (peerUid: string, block: boolean) => void;
  onToggleFlag: (chat: ChatThread, field: 'pinnedBy' | 'archivedBy' | 'mutedBy' | 'favoritedBy') => void;
  onToggleUnread: (chat: ChatThread, currentlyUnread: boolean) => void;
  onOpenChatInfo: (chatId: string) => void;
  onExitOrDeleteGroup: (chat: ChatThread) => void;
  loading: boolean;
}

type FilterKey = 'all' | 'unread' | 'favorites' | 'groups' | 'archived' | 'locked' | `list:${string}`;

export function ChatsSidebar({
  chats,
  chatLists,
  publicUsers,
  myUid,
  selfPhotoUrl,
  activeChatId,
  manualUnreadIds,
  lockedChatIds,
  hideLockedChats,
  secretCodeHash,
  blockedUids,
  messageSearchHits,
  messageSearching,
  onSearchQueryChange,
  onSelectChat,
  onStartDirectChat,
  onNewChat,
  onNewList,
  onDeleteList,
  onOpenStarred,
  onOpenLockSettings,
  onToggleLockChat,
  onToggleBlockUser,
  onToggleFlag,
  onToggleUnread,
  onOpenChatInfo,
  onExitOrDeleteGroup,
  loading,
}: ChatsSidebarProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [secretUnlockedBySearch, setSecretUnlockedBySearch] = useState(false);
  const [menuState, setMenuState] = useState<{ x: number; y: number; chat: ChatThread } | null>(null);
  const [customOrder, setCustomOrder] = useState<string[]>(() => loadChatOrder(myUid));
  const [draggedChatId, setDraggedChatId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ chatId: string; position: 'before' | 'after' } | null>(null);

  useEffect(() => {
    setCustomOrder(loadChatOrder(myUid));
  }, [myUid]);

  const trimmedQuery = search.trim();
  const lowerQuery = trimmedQuery.toLowerCase();

  useEffect(() => {
    onSearchQueryChange(trimmedQuery);
  }, [trimmedQuery, onSearchQueryChange]);

  useEffect(() => {
    let active = true;
    if (!secretCodeHash || !trimmedQuery) {
      setSecretUnlockedBySearch(false);
      return;
    }
    void verifySecretCode(trimmedQuery, secretCodeHash).then((matched) => {
      if (active) setSecretUnlockedBySearch(matched);
    });
    return () => {
      active = false;
    };
  }, [trimmedQuery, secretCodeHash]);

  const isRowUnread = (chat: ChatThread) =>
    isChatUnread(chat, myUid) || manualUnreadIds.includes(chat.id);

  const isChatLocked = (chatId: string) => lockedChatIds.includes(chatId);

  const lockedCount = chats.filter((c) => isChatLocked(c.id)).length;
  const archivedCount = chats.filter(
    (c) => (c.archivedBy || []).includes(myUid) && !isChatLocked(c.id),
  ).length;
  const unreadCount = chats.filter(
    (c) => isRowUnread(c) && !(c.archivedBy || []).includes(myUid) && !isChatLocked(c.id),
  ).length;

  const existingDirectPeerUids = new Set<string>();
  for (const c of chats) {
    if (c.chatType === 'DIRECT' && c.memberUids.length === 2) {
      const peer = c.memberUids.find((u) => u !== myUid);
      if (peer) existingDirectPeerUids.add(peer);
    }
  }

  const directoryMatches =
    filter === 'locked' || filter === 'archived'
      ? []
      : publicUsers.filter((u) => {
          if (u.userId === myUid) return false;
          if (lowerQuery) {
            const tokens = lowerQuery.replace(/\s+/g, ' ').split(' ').filter(Boolean);
            const haystack = `${u.displayName || ''} ${u.about || ''} ${u.userId || ''}`
              .replace(/\s+/g, ' ')
              .toLowerCase();
            return tokens.every((tok) => haystack.includes(tok));
          }
          return filter === 'all' && !existingDirectPeerUids.has(u.userId);
        });

  const filtered = chats.filter((chat) => {
    const locked = isChatLocked(chat.id);
    const isArchived = (chat.archivedBy || []).includes(myUid);
    if (filter === 'locked') {
      if (!locked) return false;
    } else {
      if (locked) return false;
      if (filter === 'archived') {
        if (!isArchived) return false;
      } else if (filter === 'all') {
        if (isArchived) return false;
      } else if (filter === 'unread') {
        if (isArchived || !isRowUnread(chat)) return false;
      } else if (filter === 'favorites') {
        if (!(chat.favoritedBy || []).includes(myUid)) return false;
      } else if (filter === 'groups') {
        if (chat.chatType === 'DIRECT') return false;
      } else if (filter.startsWith('list:')) {
        const listId = filter.slice(5);
        const list = chatLists.find((l) => l.id === listId);
        if (!list || !list.chatIds.includes(chat.id)) return false;
      }
    }

    if (!lowerQuery) return true;
    const name = resolveChatDisplayName(chat, myUid).toLowerCase();
    return name.includes(lowerQuery) || (chat.lastMessageText || '').toLowerCase().includes(lowerQuery);
  });

  const orderRank = new Map(customOrder.map((id, idx) => [id, idx]));
  const orderedFiltered =
    customOrder.length === 0
      ? filtered
      : [...filtered].sort((a, b) => {
          const rankA = orderRank.has(a.id) ? orderRank.get(a.id)! : Number.MAX_SAFE_INTEGER;
          const rankB = orderRank.has(b.id) ? orderRank.get(b.id)! : Number.MAX_SAFE_INTEGER;
          if (rankA !== rankB) return rankA - rankB;
          return 0;
        });

  const canReorder = !trimmedQuery && orderedFiltered.length > 1;

  const commitReorder = (sourceId: string, targetId: string, position: 'before' | 'after') => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const baseIds = [
      ...orderedFiltered.map((c) => c.id),
      ...customOrder.filter((id) => !orderedFiltered.some((c) => c.id === id)),
    ];
    const withoutSource = baseIds.filter((id) => id !== sourceId);
    const targetIdx = withoutSource.indexOf(targetId);
    if (targetIdx === -1) return;
    const insertIdx = position === 'before' ? targetIdx : targetIdx + 1;
    withoutSource.splice(insertIdx, 0, sourceId);
    setCustomOrder(withoutSource);
    saveChatOrder(myUid, withoutSource);
  };

  const moveChatToTop = (chatId: string) => {
    const baseIds = [
      ...orderedFiltered.map((c) => c.id),
      ...customOrder.filter((id) => !orderedFiltered.some((c) => c.id === id)),
    ];
    const next = [chatId, ...baseIds.filter((id) => id !== chatId)];
    setCustomOrder(next);
    saveChatOrder(myUid, next);
  };

  const resetCustomOrder = () => {
    setCustomOrder([]);
    saveChatOrder(myUid, []);
  };

  const baseTabs: { key: FilterKey; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'unread', label: unreadCount > 0 ? `Unread (${unreadCount})` : 'Unread' },
    { key: 'favorites', label: 'Favorites' },
    { key: 'groups', label: 'Groups' },
  ];

  const isFolderView = filter === 'archived' || filter === 'locked';

  return (
    <div className="relative flex h-full w-full flex-col bg-white dark:bg-[#0B141A]">
      {/* Dedicated Folder Header for Archived / Locked */}
      {isFolderView ? (
        <div className="flex h-[60px] shrink-0 items-center justify-between border-b border-[#E9EDEF] dark:border-[#222D34] px-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="vc-press flex h-9 w-9 items-center justify-center rounded-lg text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
              aria-label="Back to chats"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h2 className="font-display text-base font-bold text-[#111B21] dark:text-[#E9EDEF]">
                {filter === 'locked' ? 'Locked chats' : 'Archived'}
              </h2>
              <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                {filter === 'locked'
                  ? `${lockedCount} protected on this device`
                  : `${archivedCount} archived conversations`}
              </p>
            </div>
          </div>
          {filter === 'locked' && (
            <button
              type="button"
              onClick={onOpenLockSettings}
              className="vc-press flex h-9 w-9 items-center justify-center rounded-lg text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
              title="Chat lock settings"
              aria-label="Chat lock settings"
            >
              <Settings2 className="h-4 w-4" />
            </button>
          )}
        </div>
      ) : (
        /* Normal Header */
        <div className="flex h-[60px] shrink-0 items-center justify-between px-4">
          <h2 className="font-display text-xl font-bold tracking-tight text-[#111B21] dark:text-[#E9EDEF]">
            <span className="md:hidden" style={{ color: 'var(--vc-accent)' }}>VerdeChat</span>
            <span className="hidden md:inline">Chats</span>
          </h2>
          <div className="flex items-center gap-0.5">
            {customOrder.length > 0 && (
              <button
                type="button"
                onClick={resetCustomOrder}
                className="vc-press flex h-9 w-9 items-center justify-center rounded-lg text-[var(--vc-accent)] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
                title="Reset custom chat order"
                aria-label="Reset custom chat order"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenStarred}
              className="vc-press flex h-9 w-9 items-center justify-center rounded-lg text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
              title="Starred messages"
              aria-label="Starred messages"
            >
              <Star className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNewList}
              className="vc-press flex h-9 w-9 items-center justify-center rounded-lg text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
              title="New custom list"
              aria-label="New custom list"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNewChat}
              className="vc-press flex h-9 w-9 items-center justify-center rounded-lg text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
              title="New chat"
              aria-label="New chat"
            >
              <SquarePen className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="px-3 pb-2.5 pt-1">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667781]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              filter === 'locked'
                ? 'Search locked chats'
                : filter === 'archived'
                  ? 'Search archived chats'
                  : 'Search chats, messages, or users'
            }
            className="w-full rounded-full bg-[#F0F2F5] dark:bg-[#202C33] py-2 pl-10 pr-4 text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] outline-none focus:ring-2 focus:ring-[var(--vc-accent)]/35"
          />
        </div>
      </div>

      {/* Filter Chips (normal view) */}
      {!isFolderView && (
        <div className="vc-no-scrollbar flex items-center gap-1.5 overflow-x-auto px-3 pb-2.5">
          {baseTabs.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`vc-press shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium ${
                  active
                    ? 'bg-[var(--vc-chip-bg)] text-[var(--vc-chip-text)]'
                    : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#E4E7EB] dark:hover:bg-[#2A3942]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
          {chatLists.map((list) => {
            const key: FilterKey = `list:${list.id}`;
            const active = filter === key;
            return (
              <div key={list.id} className="inline-flex shrink-0 items-center">
                <button
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`vc-press whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium ${
                    active
                      ? 'bg-[var(--vc-chip-bg)] text-[var(--vc-chip-text)]'
                      : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#E4E7EB] dark:hover:bg-[#2A3942]'
                  }`}
                >
                  {list.name}
                </button>
                {active && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteList(list.id);
                      setFilter('all');
                    }}
                    className="ml-0.5 rounded p-1 text-[#667781] hover:text-red-500"
                    title="Delete list"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Secret-code unlocked banner */}
      {secretUnlockedBySearch && filter !== 'locked' && (
        <button
          type="button"
          onClick={() => {
            setSearch('');
            setFilter('locked');
          }}
          className="vc-slide-down flex items-center justify-between border-y border-[#E9EDEF] dark:border-[#222D34] bg-[var(--vc-chip-bg)]/50 px-4 py-2.5 text-left text-sm hover:opacity-90"
        >
          <span className="flex items-center gap-2.5 font-semibold" style={{ color: 'var(--vc-chip-text)' }}>
            <KeyRound className="h-4 w-4" />
            Secret code matched · Open Locked chats
          </span>
          <span className="font-mono-tabular text-xs font-semibold" style={{ color: 'var(--vc-chip-text)' }}>
            {lockedCount}
          </span>
        </button>
      )}

      {/* Locked chats folder row (visible when locked chats exist & not hidden) */}
      {!isFolderView && lockedCount > 0 && !hideLockedChats && !trimmedQuery && (
        <button
          type="button"
          onClick={() => setFilter('locked')}
          className="flex items-center justify-between border-t border-[#E9EDEF] dark:border-[#222D34] px-4 py-2.5 text-left text-sm hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60"
        >
          <span className="flex items-center gap-3 font-medium text-[#111B21] dark:text-[#E9EDEF]">
            <Lock className="h-4 w-4 text-[var(--vc-accent)]" />
            Locked chats
          </span>
          <span className="font-mono-tabular text-xs font-medium" style={{ color: 'var(--vc-accent)' }}>
            {lockedCount}
          </span>
        </button>
      )}

      {/* Archived row */}
      {!isFolderView && archivedCount > 0 && !trimmedQuery && (
        <button
          type="button"
          onClick={() => setFilter('archived')}
          className="flex items-center justify-between border-y border-[#E9EDEF] dark:border-[#222D34] px-4 py-2.5 text-left text-sm hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60"
        >
          <span className="flex items-center gap-3 font-medium text-[#111B21] dark:text-[#E9EDEF]">
            <Archive className="h-4 w-4 text-[var(--vc-accent)]" />
            Archived
          </span>
          <span className="font-mono-tabular text-xs font-medium" style={{ color: 'var(--vc-accent)' }}>
            {archivedCount}
          </span>
        </button>
      )}

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto vc-scroll pb-20">
        {loading ? (
          <div className="space-y-2 p-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-3 px-1 py-2">
                <div className="vc-shimmer h-11 w-11 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="vc-shimmer h-3 w-32 rounded" />
                  <div className="vc-shimmer h-2.5 w-48 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 &&
          directoryMatches.length === 0 &&
          messageSearchHits.length === 0 &&
          !secretUnlockedBySearch ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <p className="text-sm font-medium text-[#111B21] dark:text-[#E9EDEF]">
              {filter === 'locked'
                ? 'No locked chats'
                : filter === 'archived'
                  ? 'No archived chats'
                  : search
                    ? 'No matching chats or users'
                    : 'No conversations here yet'}
            </p>
            <p className="mt-1 text-xs text-[#667781] dark:text-[#8696A0]">
              {filter === 'locked'
                ? 'Right-click any chat and choose Lock chat to keep it private here.'
                : filter === 'archived'
                  ? 'Archived conversations stay tucked away here.'
                  : search
                    ? 'Try a different name, keyword, or tap Find by User ID.'
                    : 'Start a direct chat or create a group with your contacts.'}
            </p>
            {!isFolderView && (
              <button
                type="button"
                onClick={onNewChat}
                className="vc-press mt-4 rounded-lg px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
                style={{ backgroundColor: 'var(--vc-accent)' }}
              >
                {search ? 'Find by User ID' : 'Start a chat'}
              </button>
            )}
          </div>
        ) : (
          <>
            {orderedFiltered.map((chat, idx) => {
              const active = chat.id === activeChatId;
              const title = resolveChatDisplayName(chat, myUid);
              const avatarUrl = resolveChatAvatarUrl(chat, myUid, publicUsers, selfPhotoUrl);
              const unread = isRowUnread(chat);
              const pinned = (chat.pinnedBy || []).includes(myUid);
              const muted = (chat.mutedBy || []).includes(myUid);
              const self = isSelfChat(chat, myUid);
              const peerUid = chat.chatType === 'DIRECT' ? chat.memberUids.find((u) => u !== myUid) : undefined;
              const peer = peerUid ? publicUsers.find((u) => u.userId === peerUid) : undefined;
              const peerOnline = peerUid && !blockedUids.includes(peerUid) && isUserOnlineVisible(peer);
              const typingOthers = (chat.typingUids || []).filter((u) => u !== myUid);
              const sentByMe = chat.lastMessageSenderId === myUid && !self;
              const readByOthers = (chat.lastMessageReadBy || []).some((u) => u !== myUid);
              const isDragging = draggedChatId === chat.id;
              const dropPos = dropTarget?.chatId === chat.id ? dropTarget.position : null;

              return (
                <div
                  key={chat.id}
                  draggable={canReorder}
                  onDragStart={(e) => {
                    if (!canReorder) return;
                    setDraggedChatId(chat.id);
                    e.dataTransfer.effectAllowed = 'move';
                    try {
                      e.dataTransfer.setData('text/plain', chat.id);
                    } catch {
                      // Ignore drag data restrictions
                    }
                  }}
                  onDragOver={(e) => {
                    if (!draggedChatId || draggedChatId === chat.id || !canReorder) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pos: 'before' | 'after' =
                      e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
                    setDropTarget((prev) =>
                      prev?.chatId === chat.id && prev.position === pos
                        ? prev
                        : { chatId: chat.id, position: pos },
                    );
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                      setDropTarget((prev) => (prev?.chatId === chat.id ? null : prev));
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const sourceId = draggedChatId || e.dataTransfer.getData('text/plain');
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pos: 'before' | 'after' =
                      e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
                    if (sourceId && sourceId !== chat.id) {
                      commitReorder(sourceId, chat.id, pos);
                    }
                    setDraggedChatId(null);
                    setDropTarget(null);
                  }}
                  onDragEnd={() => {
                    setDraggedChatId(null);
                    setDropTarget(null);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setMenuState({ x: e.clientX, y: e.clientY, chat });
                  }}
                  onClick={() => onSelectChat(chat.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectChat(chat.id);
                    }
                  }}
                  style={{ animationDelay: `${Math.min(idx, 10) * 32}ms` }}
                  className={`vc-row-in vc-row-press group relative flex w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left border-b border-[#E9EDEF]/60 dark:border-[#222D34]/60 transition-opacity ${
                    isDragging ? 'opacity-45 scale-[0.985]' : ''
                  } ${
                    active
                      ? 'bg-[#F0F2F5] dark:bg-[#2A3942]'
                      : 'hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/70'
                  }`}
                >
                  {dropPos === 'before' && (
                    <span
                      className="pointer-events-none absolute left-3 right-3 top-0 z-10 h-[3px] -translate-y-1/2 rounded-full"
                      style={{ backgroundColor: 'var(--vc-accent)' }}
                    />
                  )}
                  {dropPos === 'after' && (
                    <span
                      className="pointer-events-none absolute bottom-0 left-3 right-3 z-10 h-[3px] translate-y-1/2 rounded-full"
                      style={{ backgroundColor: 'var(--vc-accent)' }}
                    />
                  )}
                  {canReorder && (
                    <GripVertical
                      className="absolute left-0.5 h-4 w-4 text-[#8696A0] opacity-0 transition-opacity group-hover:opacity-65 cursor-grab active:cursor-grabbing"
                      aria-hidden="true"
                    />
                  )}
                  <Avatar name={title} src={avatarUrl} size={46} online={Boolean(peerOnline)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                        {title}
                      </span>
                      <span
                        className={`shrink-0 font-mono-tabular text-[11px] ${
                          unread ? 'font-semibold' : 'text-[#667781] dark:text-[#8696A0]'
                        }`}
                        style={{ color: unread ? 'var(--vc-accent)' : undefined }}
                      >
                        {formatChatTimestamp(chat.updatedAt || chat.createdAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p
                        className={`flex min-w-0 items-center gap-1 truncate text-[13px] ${
                          typingOthers.length > 0
                            ? 'font-medium'
                            : unread
                              ? 'font-medium text-[#111B21] dark:text-[#E9EDEF]'
                              : 'text-[#667781] dark:text-[#8696A0]'
                        }`}
                        style={{ color: typingOthers.length > 0 ? 'var(--vc-accent)' : undefined }}
                      >
                        {typingOthers.length > 0 ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span>typing</span>
                            <span className="vc-typing-dots" aria-hidden="true">
                              <span />
                              <span />
                              <span />
                            </span>
                          </span>
                        ) : (
                          <>
                            {chat.lastMessageType === 'CALL' ? (
                              <Phone
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  (chat.lastMessageText || '').toLowerCase().startsWith('missed')
                                    ? 'text-red-500'
                                    : ''
                                }`}
                              />
                            ) : (
                              sentByMe &&
                              (readByOthers ? (
                                <CheckCheck className="h-3.5 w-3.5 shrink-0 text-[#53BDEB]" />
                              ) : (
                                <Check className="h-3.5 w-3.5 shrink-0" />
                              ))
                            )}
                            <span
                              className={`truncate ${
                                chat.lastMessageType === 'CALL' &&
                                (chat.lastMessageText || '').toLowerCase().startsWith('missed')
                                  ? 'text-red-500'
                                  : ''
                              }`}
                            >
                              {chat.lastMessageType === 'GIF' ||
                              (chat.lastMessageText || '').startsWith('GIF: ')
                                ? 'GIF'
                                : chat.lastMessageText || 'Tap to start chatting'}
                            </span>
                          </>
                        )}
                      </p>
                      <div className="flex shrink-0 items-center gap-1.5 text-[#8696A0]">
                        {muted && <BellOff className="h-3.5 w-3.5" />}
                        {pinned && <Pin className="h-3.5 w-3.5" />}
                        {unread && (
                          <span
                            className="vc-unread-pulse h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: 'var(--vc-accent)' }}
                            aria-label="Unread messages"
                          />
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            setMenuState({ x: rect.left, y: rect.bottom + 4, chat });
                          }}
                          className="hidden group-hover:flex h-5 w-5 items-center justify-center rounded-full text-[#8696A0] hover:bg-black/10 dark:hover:bg-white/10"
                          title="Chat options"
                          aria-label="Chat options"
                        >
                          <ChevronDown className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Global message search hits */}
            {!isFolderView && trimmedQuery.length >= 2 && (messageSearching || messageSearchHits.length > 0) && (
              <div className="mt-1">
                <p className="flex items-center gap-1.5 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-[#667781] dark:text-[#8696A0]">
                  <MessageSquareText className="h-3.5 w-3.5" />
                  {messageSearching ? 'Searching messages…' : `Messages (${messageSearchHits.length})`}
                </p>
                {messageSearchHits.map((hit) => (
                  <button
                    key={`${hit.chatId}_${hit.messageId}`}
                    type="button"
                    onClick={() => onSelectChat(hit.chatId)}
                    className="flex w-full flex-col gap-0.5 border-b border-[#E9EDEF]/60 dark:border-[#222D34]/60 px-4 py-2.5 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/70"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                        {hit.chatTitle}
                      </span>
                      <span className="shrink-0 font-mono-tabular text-[10.5px] text-[#667781]">
                        {formatTimeShort(hit.createdAt)}
                      </span>
                    </div>
                    <p className="line-clamp-1 text-xs text-[#667781] dark:text-[#8696A0]">
                      <span className="font-medium text-[#111B21]/80 dark:text-[#E9EDEF]/80">
                        {hit.senderName}:{' '}
                      </span>
                      {hit.snippet}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {/* App users directory */}
            {directoryMatches.length > 0 && (
              <div className="mt-1">
                <p className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-[#667781] dark:text-[#8696A0]">
                  {lowerQuery ? 'People on VerdeChat' : 'App users you can message'}
                </p>
                {directoryMatches.map((peer) => {
                  const onlineVisible = isUserOnlineVisible(peer);
                  return (
                    <button
                      key={peer.userId}
                      type="button"
                      onClick={() => onStartDirectChat(peer)}
                      className="vc-row-press flex w-full items-center gap-3 px-3.5 py-2.5 text-left border-b border-[#E9EDEF]/60 dark:border-[#222D34]/60 hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/70"
                    >
                      <Avatar name={peer.displayName} src={peer.photoUrl} size={42} online={onlineVisible} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                          {peer.displayName}
                        </p>
                        <p className="truncate text-xs text-[#667781] dark:text-[#8696A0]">
                          {onlineVisible ? 'Online' : peer.about || 'Hey there! I am using VerdeChat.'}
                        </p>
                      </div>
                      <span
                        className="shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold text-white"
                        style={{ backgroundColor: 'var(--vc-accent)' }}
                      >
                        Message
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Floating New Chat button */}
      {!isFolderView && (
        <button
          type="button"
          onClick={onNewChat}
          className="vc-press absolute bottom-5 right-5 flex h-13 w-13 items-center justify-center rounded-2xl text-white shadow-lg"
          style={{ backgroundColor: 'var(--vc-accent)' }}
          title="Start new chat"
          aria-label="Start new chat"
        >
          <SquarePen className="h-5 w-5" />
        </button>
      )}

      {menuState && (() => {
        const c = menuState.chat;
        const isArchived = (c.archivedBy || []).includes(myUid);
        const isMuted = (c.mutedBy || []).includes(myUid);
        const isPinned = (c.pinnedBy || []).includes(myUid);
        const isFav = (c.favoritedBy || []).includes(myUid);
        const isLocked = isChatLocked(c.id);
        const isUnread = isRowUnread(c);
        const isGroup = c.chatType !== 'DIRECT';
        const isSelf = isSelfChat(c, myUid);
        const peerUid = !isGroup && !isSelf ? c.memberUids.find((u) => u !== myUid) : undefined;
        const isBlocked = peerUid ? blockedUids.includes(peerUid) : false;
        const isAdmin = (c.adminUids || []).includes(myUid);
        const items: ContextMenuItem[] = [
          {
            id: 'archive',
            label: isArchived ? 'Unarchive chat' : 'Archive chat',
            icon: isArchived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />,
            onClick: () => onToggleFlag(c, 'archivedBy'),
          },
          {
            id: 'mute',
            label: isMuted ? 'Unmute notifications' : 'Mute notifications',
            icon: isMuted ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />,
            onClick: () => onToggleFlag(c, 'mutedBy'),
          },
          {
            id: 'move-top',
            label: 'Move to top',
            icon: <ArrowUpToLine className="h-4 w-4" />,
            onClick: () => moveChatToTop(c.id),
          },
          ...(customOrder.length > 0
            ? [
                {
                  id: 'reset-order',
                  label: 'Reset chat order',
                  icon: <RotateCcw className="h-4 w-4" />,
                  onClick: resetCustomOrder,
                },
              ]
            : []),
          {
            id: 'pin',
            label: isPinned ? 'Unpin chat' : 'Pin chat',
            icon: isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />,
            onClick: () => onToggleFlag(c, 'pinnedBy'),
          },
          {
            id: 'unread',
            label: isUnread ? 'Mark as read' : 'Mark as unread',
            icon: isUnread ? <MailOpen className="h-4 w-4" /> : <Mail className="h-4 w-4" />,
            onClick: () => onToggleUnread(c, isUnread),
          },
          {
            id: 'fav',
            label: isFav ? 'Remove from favorites' : 'Add to favorites',
            icon: <Heart className={`h-4 w-4 ${isFav ? 'fill-current text-rose-500' : ''}`} />,
            onClick: () => onToggleFlag(c, 'favoritedBy'),
          },
          {
            id: 'lock',
            label: isLocked ? 'Unlock chat' : 'Lock chat',
            icon: isLocked ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />,
            onClick: () => onToggleLockChat(c.id),
          },
          {
            id: 'info',
            label: isGroup ? 'Group info' : 'Contact info',
            icon: <Info className="h-4 w-4" />,
            dividerBefore: true,
            onClick: () => onOpenChatInfo(c.id),
          },
        ];
        if (peerUid) {
          items.push({
            id: 'block',
            label: isBlocked ? 'Unblock contact' : 'Block contact',
            icon: <Ban className="h-4 w-4" />,
            danger: !isBlocked,
            dividerBefore: true,
            onClick: () => onToggleBlockUser(peerUid, !isBlocked),
          });
        }
        if (isGroup) {
          items.push({
            id: 'exit',
            label: isAdmin && c.memberUids.length <= 1 ? 'Delete group' : 'Exit group',
            icon: isAdmin && c.memberUids.length <= 1 ? <Trash2 className="h-4 w-4" /> : <LogOut className="h-4 w-4" />,
            danger: true,
            dividerBefore: true,
            onClick: () => onExitOrDeleteGroup(c),
          });
        }
        return (
          <ContextMenu
            x={menuState.x}
            y={menuState.y}
            items={items}
            onClose={() => setMenuState(null)}
          />
        );
      })()}
    </div>
  );
}
