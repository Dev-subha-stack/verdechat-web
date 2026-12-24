import { useRef, useState, type ChangeEvent } from 'react';
import {
  Ban,
  Bell,
  BellOff,
  Camera,
  Clock,
  FileText,
  Image as ImageIcon,
  Link2,
  Lock,
  LockOpen,
  LogOut,
  Pin,
  Play,
  Shield,
  Star,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { compressImageToDataUrl, formatDuration, formatTimeShort } from '../lib/media';
import { getCachedObjectUrl } from '../lib/mediaCache';
import type { ChatMessage, ChatThread, UserPublic } from '../types';
import { isSelfChat, isUserOnlineVisible, resolveChatAvatarUrl, resolveChatDisplayName } from '../types';
import { Avatar } from './Avatar';
import { extractAllUrls, extractDomain } from './LinkPreview';
import type { PhotoViewerItem } from './PhotoViewerModal';

interface ChatInfoDrawerProps {
  chat: ChatThread;
  messages: ChatMessage[];
  myUid: string;
  publicUsers: UserPublic[];
  selfPhotoUrl?: string | null;
  isLocked: boolean;
  isPeerBlocked: boolean;
  onClose: () => void;
  onToggleFlag: (field: 'pinnedBy' | 'archivedBy' | 'mutedBy' | 'favoritedBy') => void;
  onToggleLock: () => void;
  onToggleBlock: (peerUid: string, nextBlocked: boolean) => Promise<void>;
  onUpdateGroupInfo: (title: string, description: string, avatarUrl?: string | null) => Promise<void>;
  onUpdateGroupPermissions: (
    updates: Partial<
      Pick<
        ChatThread,
        | 'editSettingsAdminsOnly'
        | 'sendMessagesAdminsOnly'
        | 'addMembersAdminsOnly'
        | 'approveNewMembers'
      >
    >,
  ) => Promise<void>;
  onAddMembers: (members: UserPublic[]) => Promise<void>;
  onRemoveMember: (uid: string) => Promise<void>;
  onToggleAdmin: (uid: string) => Promise<void>;
  onSetDisappearing: (seconds: number) => Promise<void>;
  onExitGroup: () => Promise<void>;
  onDeleteGroup: () => Promise<void>;
  onOpenPhoto?: (item: PhotoViewerItem, gallery?: PhotoViewerItem[]) => void;
}

const DISAPPEARING_OPTIONS = [
  { label: 'Off', seconds: 0 },
  { label: '24 hours', seconds: 86400 },
  { label: '7 days', seconds: 604800 },
  { label: '90 days', seconds: 7776000 },
];

export function ChatInfoDrawer({
  chat,
  messages,
  myUid,
  publicUsers,
  selfPhotoUrl,
  isLocked,
  isPeerBlocked,
  onClose,
  onToggleFlag,
  onToggleLock,
  onToggleBlock,
  onUpdateGroupInfo,
  onUpdateGroupPermissions,
  onAddMembers,
  onRemoveMember,
  onToggleAdmin,
  onSetDisappearing,
  onExitGroup,
  onDeleteGroup,
  onOpenPhoto,
}: ChatInfoDrawerProps) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(chat.title);
  const [description, setDescription] = useState(chat.description || '');
  const [addingMembers, setAddingMembers] = useState(false);
  const [sharedTab, setSharedTab] = useState<'media' | 'links' | 'docs'>('media');
  const groupPhotoRef = useRef<HTMLInputElement | null>(null);

  const displayName = resolveChatDisplayName(chat, myUid);
  const avatarUrl = resolveChatAvatarUrl(chat, myUid, publicUsers, selfPhotoUrl);
  const isGroup = chat.chatType !== 'DIRECT';
  const isAdmin = chat.adminUids.includes(myUid);
  const isMuted = (chat.mutedBy || []).includes(myUid);
  const isPinned = (chat.pinnedBy || []).includes(myUid);
  const isFav = (chat.favoritedBy || []).includes(myUid);
  const starred = messages.filter((m) => (m.starredBy || []).includes(myUid));
  const peerUid = chat.chatType === 'DIRECT' ? chat.memberUids.find((u) => u !== myUid) : undefined;
  const peer = peerUid ? publicUsers.find((u) => u.userId === peerUid) : undefined;
  const nonMembers = publicUsers.filter((u) => !chat.memberUids.includes(u.userId));

  const visibleMsgs = messages.filter(
    (m) => !m.deletedForEveryone && !(m.deletedForUids || []).includes(myUid),
  );
  const mediaItems = visibleMsgs
    .filter(
      (m) => m.messageType === 'IMAGE' || m.messageType === 'GIF' || m.messageType === 'VIDEO',
    )
    .map((m) => ({ msg: m, url: m.mediaData || getCachedObjectUrl(m.id) }))
    .filter((entry): entry is { msg: ChatMessage; url: string } => Boolean(entry.url));
  const mediaGallery: PhotoViewerItem[] = mediaItems
    .slice()
    .reverse()
    .map(({ msg: m, url }) => ({
      id: m.id,
      url,
      kind: m.messageType as 'IMAGE' | 'GIF' | 'VIDEO',
      caption: m.messageType === 'GIF' ? undefined : m.text || undefined,
      senderName: m.senderId === myUid ? 'You' : m.senderName,
      timestamp: formatTimeShort(m.createdAt),
      fileName: m.mediaFileName || undefined,
      sizeBytes: m.mediaSizeBytes || undefined,
      isGif: m.messageType === 'GIF',
    }));
  const linkItems = visibleMsgs.flatMap((m) =>
    extractAllUrls(m.text || '').map((url) => ({ msg: m, url })),
  );
  const docItems = visibleMsgs.filter((m) => m.messageType === 'DOCUMENT');

  const saveEdit = async () => {
    if (!title.trim()) return;
    await onUpdateGroupInfo(title.trim(), description.trim());
    setEditing(false);
  };

  const canEditGroup = isGroup && (isAdmin || !chat.editSettingsAdminsOnly);

  const handleGroupPhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canEditGroup) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 360, 220_000);
      await onUpdateGroupInfo(chat.title, chat.description || '', dataUrl);
    } catch {
      // Ignore oversized or invalid photo
    }
  };

  return (
    <aside className="vc-slide-right flex h-full w-full sm:w-[320px] lg:w-[340px] shrink-0 flex-col border-l border-[#E9EDEF] dark:border-[#222D34] bg-white dark:bg-[#111B21]">
      <input
        ref={groupPhotoRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleGroupPhotoChange(e)}
      />
      <div className="flex h-[60px] shrink-0 items-center justify-between border-b border-[#E9EDEF] dark:border-[#222D34] px-4">
        <h3 className="font-display text-sm font-semibold">
          {isGroup ? 'Group info' : 'Contact info'}
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[#667781] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
          aria-label="Close info"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto vc-scroll">
        <div className="flex flex-col items-center border-b border-[#E9EDEF] dark:border-[#222D34] px-5 py-6 text-center">
          {canEditGroup ? (
            <button
              type="button"
              onClick={() => groupPhotoRef.current?.click()}
              className="group relative rounded-full"
              title="Change group photo"
            >
              <Avatar name={displayName} src={avatarUrl} size={84} />
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity text-white">
                <Camera className="h-5 w-5" />
              </span>
            </button>
          ) : (
            <Avatar
              name={displayName}
              src={avatarUrl}
              size={84}
              online={!isGroup && !isSelfChat(chat, myUid) && isUserOnlineVisible(peer)}
            />
          )}
          {editing ? (
            <div className="mt-4 w-full space-y-2">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3 py-1.5 text-sm outline-none"
              />
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description"
                className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3 py-1.5 text-xs outline-none"
              />
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-md px-3 py-1 text-xs text-[#667781] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveEdit}
                  className="rounded-md px-3 py-1 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--vc-accent)' }}
                >
                  Save
                </button>
              </div>
            </div>
          ) : (
            <>
              <h4 className="mt-3 font-display text-lg font-semibold">{displayName}</h4>
              <p className="mt-1 text-xs text-[#667781] dark:text-[#8696A0]">
                {isGroup
                  ? `${chat.memberUids.length} members`
                  : isSelfChat(chat, myUid)
                    ? 'Your personal space for notes'
                    : peer?.about || 'Hey there! I am using VerdeChat.'}
              </p>
              {isGroup && chat.description && (
                <p className="mt-2 text-xs text-[#667781] dark:text-[#8696A0]">{chat.description}</p>
              )}
              {isGroup && (isAdmin || !chat.editSettingsAdminsOnly) && (
                <button
                  type="button"
                  onClick={() => {
                    setTitle(chat.title);
                    setDescription(chat.description || '');
                    setEditing(true);
                  }}
                  className="mt-3 text-xs font-medium hover:underline"
                  style={{ color: 'var(--vc-accent)' }}
                >
                  Edit group info
                </button>
              )}
            </>
          )}
        </div>

        {/* Quick toggles */}
        <div className="grid grid-cols-3 border-b border-[#E9EDEF] dark:border-[#222D34] py-3 text-center text-xs">
          <button
            type="button"
            onClick={() => onToggleFlag('pinnedBy')}
            className="flex flex-col items-center gap-1 py-1 hover:opacity-80"
          >
            <Pin className={`h-4 w-4 ${isPinned ? 'text-[var(--vc-accent)]' : 'text-[#667781]'}`} />
            <span>{isPinned ? 'Pinned' : 'Pin'}</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleFlag('mutedBy')}
            className="flex flex-col items-center gap-1 py-1 hover:opacity-80"
          >
            {isMuted ? (
              <BellOff className="h-4 w-4 text-[var(--vc-accent)]" />
            ) : (
              <Bell className="h-4 w-4 text-[#667781]" />
            )}
            <span>{isMuted ? 'Muted' : 'Mute'}</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleFlag('favoritedBy')}
            className="flex flex-col items-center gap-1 py-1 hover:opacity-80"
          >
            <Star
              className={`h-4 w-4 ${isFav ? 'fill-amber-500 text-amber-500' : 'text-[#667781]'}`}
            />
            <span>{isFav ? 'Favorite' : 'Star chat'}</span>
          </button>
        </div>

        {/* Disappearing messages */}
        <div className="border-b border-[#E9EDEF] dark:border-[#222D34] px-5 py-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]">
            <Clock className="h-4 w-4 text-[#667781]" />
            Disappearing messages
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            {DISAPPEARING_OPTIONS.map((opt) => {
              const active = (chat.disappearingSeconds || 0) === opt.seconds;
              return (
                <button
                  key={opt.seconds}
                  type="button"
                  disabled={isGroup && !isAdmin}
                  onClick={() => onSetDisappearing(opt.seconds)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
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

        {/* Group permissions (admins only) */}
        {isGroup && isAdmin && (
          <div className="border-b border-[#E9EDEF] dark:border-[#222D34] px-5 py-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]">
              <Shield className="h-4 w-4 text-[var(--vc-accent)]" />
              Group permissions
            </div>
            {(
              [
                {
                  key: 'editSettingsAdminsOnly',
                  label: 'Edit group settings',
                  sub: 'Only admins can change name, icon & description',
                  checked: Boolean(chat.editSettingsAdminsOnly),
                },
                {
                  key: 'sendMessagesAdminsOnly',
                  label: 'Send messages',
                  sub: 'Only admins can send messages to this group',
                  checked: Boolean(chat.sendMessagesAdminsOnly),
                },
                {
                  key: 'addMembersAdminsOnly',
                  label: 'Add other members',
                  sub: 'Only admins can add new participants',
                  checked: Boolean(chat.addMembersAdminsOnly),
                },
                {
                  key: 'approveNewMembers',
                  label: 'Approve new members',
                  sub: 'Require admin approval before joining',
                  checked: Boolean(chat.approveNewMembers),
                },
              ] as const
            ).map((item) => (
              <label key={item.key} className="flex items-start justify-between gap-3 cursor-pointer">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#111B21] dark:text-[#E9EDEF]">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">{item.sub}</p>
                </div>
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) =>
                    void onUpdateGroupPermissions({ [item.key]: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--vc-accent)]"
                />
              </label>
            ))}
          </div>
        )}

        {/* Media, Links & Docs */}
        <div className="border-b border-[#E9EDEF] dark:border-[#222D34] px-5 py-4">
          <div className="mb-3 grid grid-cols-3 gap-1 rounded-lg bg-[#F0F2F5] dark:bg-[#202C33] p-1">
            {([
              { id: 'media', label: `Media (${mediaItems.length})`, icon: ImageIcon },
              { id: 'links', label: `Links (${linkItems.length})`, icon: Link2 },
              { id: 'docs', label: `Docs (${docItems.length})`, icon: FileText },
            ] as const).map((t) => {
              const Icon = t.icon;
              const active = sharedTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSharedTab(t.id)}
                  className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-white dark:bg-[#111B21] text-[#111B21] dark:text-[#E9EDEF] shadow-xs'
                      : 'text-[#667781] dark:text-[#8696A0]'
                  }`}
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          {sharedTab === 'media' && (
            mediaItems.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-[#667781] dark:text-[#8696A0]">
                No photos, GIFs, or videos shared yet.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {mediaItems.slice().reverse().slice(0, 18).map(({ msg: m, url }, idx) =>
                  m.messageType === 'VIDEO' ? (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onOpenPhoto?.(mediaGallery[idx], mediaGallery)}
                      className="relative flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-[#1F2C33] text-white hover:opacity-90 transition-opacity"
                    >
                      <Play className="h-5 w-5" />
                      <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 py-0.5 font-mono-tabular text-[9px]">
                        {formatDuration(m.mediaDurationSec || 0)}
                      </span>
                    </button>
                  ) : (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onOpenPhoto?.(mediaGallery[idx], mediaGallery)}
                      className="group relative aspect-square overflow-hidden rounded-lg bg-[#F0F2F5] dark:bg-[#202C33]"
                    >
                      <img
                        src={url}
                        alt={m.text || 'Shared media'}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      />
                      {m.messageType === 'GIF' && (
                        <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1 py-0.5 text-[8.5px] font-bold text-white">
                          GIF
                        </span>
                      )}
                    </button>
                  ),
                )}
              </div>
            )
          )}

          {sharedTab === 'links' && (
            linkItems.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-[#667781] dark:text-[#8696A0]">
                No links shared yet.
              </p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto vc-scroll">
                {linkItems.slice().reverse().map(({ msg, url }, i) => {
                  const domain = extractDomain(url);
                  return (
                    <a
                      key={`${msg.id}_${i}`}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 rounded-lg bg-[#F7F8FA] dark:bg-[#202C33] px-2.5 py-2 hover:bg-[#ECEFF1] dark:hover:bg-[#2A3942]"
                    >
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        style={{ backgroundColor: 'var(--vc-chip-bg)', color: 'var(--vc-chip-text)' }}
                      >
                        <Link2 className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold">{domain}</p>
                        <p
                          className="truncate text-[11px]"
                          style={{ color: 'var(--vc-link-blue, #34B7F1)' }}
                        >
                          {url}
                        </p>
                        <p className="text-[10px] text-[#667781] dark:text-[#8696A0]">
                          {msg.senderId === myUid ? 'You' : msg.senderName} · {formatTimeShort(msg.createdAt)}
                        </p>
                      </div>
                    </a>
                  );
                })}
              </div>
            )
          )}

          {sharedTab === 'docs' && (
            docItems.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-[#667781] dark:text-[#8696A0]">
                No documents shared yet.
              </p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto vc-scroll">
                {docItems.slice().reverse().map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center gap-2.5 rounded-lg bg-[#F7F8FA] dark:bg-[#202C33] px-2.5 py-2"
                  >
                    <FileText className="h-5 w-5 shrink-0 text-indigo-500" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{m.text || 'Document'}</p>
                      <p className="text-[10px] text-[#667781] dark:text-[#8696A0]">
                        {m.senderId === myUid ? 'You' : m.senderName} · {formatTimeShort(m.createdAt)}
                      </p>
                    </div>
                    {m.mediaData && (
                      <a
                        href={m.mediaData}
                        download={m.text || 'document'}
                        className="shrink-0 text-[11px] font-semibold hover:underline"
                        style={{ color: 'var(--vc-accent)' }}
                      >
                        Save
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )
          )}
        </div>

        {/* Starred messages */}
        <div className="border-b border-[#E9EDEF] dark:border-[#222D34] px-5 py-4">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-500" />
              Starred messages
            </span>
            <span className="font-mono-tabular text-[#667781]">{starred.length}</span>
          </div>
          {starred.length > 0 && (
            <div className="mt-2.5 space-y-2">
              {starred.slice(0, 5).map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg bg-[#F7F8FA] dark:bg-[#202C33] px-3 py-2 text-xs"
                >
                  <p className="font-medium" style={{ color: 'var(--vc-accent)' }}>
                    {m.senderName}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[#667781] dark:text-[#8696A0]">
                    {m.text || m.pollQuestion || m.messageType}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Chat Lock */}
        <div className="border-b border-[#E9EDEF] dark:border-[#222D34] px-5 py-3">
          <button
            type="button"
            onClick={onToggleLock}
            className="flex w-full items-center justify-between gap-3 rounded-lg py-1 text-left text-xs hover:opacity-85"
          >
            <div className="flex items-center gap-2.5">
              {isLocked ? (
                <LockOpen className="h-4 w-4 text-[var(--vc-accent)]" />
              ) : (
                <Lock className="h-4 w-4 text-[#667781]" />
              )}
              <div>
                <p className="font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                  {isLocked ? 'Unlock chat' : 'Lock chat'}
                </p>
                <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                  {isLocked
                    ? 'Move back to your main chat list'
                    : 'Keep this chat in your Locked chats folder'}
                </p>
              </div>
            </div>
            <span
              className="rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold"
              style={{
                backgroundColor: isLocked ? 'var(--vc-chip-bg)' : undefined,
                color: isLocked ? 'var(--vc-chip-text)' : '#667781',
              }}
            >
              {isLocked ? 'On' : 'Off'}
            </span>
          </button>
        </div>

        {/* Group members */}
        {isGroup && (
          <div className="border-b border-[#E9EDEF] dark:border-[#222D34] px-5 py-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-semibold">Members ({chat.memberUids.length})</p>
              {(isAdmin || !chat.addMembersAdminsOnly) && nonMembers.length > 0 && (
                <button
                  type="button"
                  onClick={() => setAddingMembers((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
                  style={{ color: 'var(--vc-accent)' }}
                >
                  <UserPlus className="h-3.5 w-3.5" /> Add
                </button>
              )}
            </div>

            {addingMembers && (
              <div className="mb-3 space-y-1 rounded-lg bg-[#F7F8FA] dark:bg-[#202C33] p-2">
                {nonMembers.map((u) => (
                  <button
                    key={u.userId}
                    type="button"
                    onClick={async () => {
                      await onAddMembers([u]);
                      setAddingMembers(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <Avatar name={u.displayName} src={u.photoUrl} size={26} />
                    <span className="truncate">{u.displayName}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-2">
              {chat.memberUids.map((uid) => {
                const info = publicUsers.find((u) => u.userId === uid);
                const mName = uid === myUid ? 'You' : info?.displayName || chat.memberNames?.[uid] || 'Member';
                const mAdmin = chat.adminUids.includes(uid);
                return (
                  <div key={uid} className="flex items-center gap-2.5">
                    <Avatar name={mName} src={info?.photoUrl} size={34} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{mName}</p>
                      <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                        {mAdmin ? 'Admin' : 'Member'}
                      </p>
                    </div>
                    {isAdmin && uid !== myUid && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleAdmin(uid)}
                          className="rounded p-1 text-[#667781] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
                          title={mAdmin ? 'Remove admin' : 'Make admin'}
                        >
                          <Shield className={`h-3.5 w-3.5 ${mAdmin ? 'text-[var(--vc-accent)]' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveMember(uid)}
                          className="rounded p-1 text-red-500 hover:bg-red-500/10"
                          title="Remove member"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Direct contact danger action: Block / Unblock */}
        {!isGroup && !isSelfChat(chat, myUid) && peerUid && (
          <div className="space-y-1 p-4">
            <button
              type="button"
              onClick={() => void onToggleBlock(peerUid, !isPeerBlocked)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                isPeerBlocked
                  ? 'text-[var(--vc-accent)] hover:bg-[var(--vc-accent)]/10'
                  : 'text-red-600 dark:text-red-400 hover:bg-red-500/10'
              }`}
            >
              <Ban className="h-4 w-4" />
              {isPeerBlocked ? `Unblock ${displayName}` : `Block ${displayName}`}
            </button>
          </div>
        )}

        {/* Group danger actions */}
        {isGroup && (
          <div className="space-y-1 p-4">
            <button
              type="button"
              onClick={onExitGroup}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10"
            >
              <LogOut className="h-4 w-4" /> Exit group
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={onDeleteGroup}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10"
              >
                <Trash2 className="h-4 w-4" /> Delete group
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
