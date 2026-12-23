import { useState, type ReactNode } from 'react';
import { Check, MapPin, Plus, Search, Trash2, Users, X } from 'lucide-react';
import type { ChatThread, UserPublic } from '../types';
import { isSelfChat, resolveChatDisplayName } from '../types';
import { Avatar } from './Avatar';

interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
}

export function ModalShell({ title, onClose, children, maxWidth = 'max-w-md' }: ModalShellProps) {
  return (
    <div
      className="vc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className={`vc-modal-pop w-full ${maxWidth} overflow-hidden rounded-xl bg-white dark:bg-[#111B21] border border-[#E9EDEF] dark:border-[#222D34] shadow-xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E9EDEF] dark:border-[#222D34] px-5 py-3.5">
          <h3 className="font-display text-base font-semibold text-[#111B21] dark:text-[#E9EDEF]">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#667781] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[78vh] overflow-y-auto vc-scroll p-5">{children}</div>
      </div>
    </div>
  );
}

export function NewChatModal({
  users,
  myUid,
  onSelectPeer,
  onFindByUserId,
  onOpenGroup,
  onClose,
}: {
  users: UserPublic[];
  myUid: string;
  onSelectPeer: (peer: UserPublic) => Promise<void> | void;
  onFindByUserId?: (userId: string) => Promise<UserPublic | null>;
  onOpenGroup: () => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const [openingUid, setOpeningUid] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = search.replace(/\s+/g, ' ').trim();
  const tokens = trimmed.toLowerCase().split(' ').filter(Boolean);
  const filtered = users
    .filter((u) => {
      if (tokens.length === 0) return true;
      const haystack = `${u.displayName || ''} ${u.about || ''} ${u.userId || ''}`
        .replace(/\s+/g, ' ')
        .toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    })
    .sort((a, b) => {
      if (a.userId === myUid && b.userId !== myUid) return 1;
      if (b.userId === myUid && a.userId !== myUid) return -1;
      return a.displayName.localeCompare(b.displayName);
    });

  const otherUsersCount = users.filter((u) => u.userId !== myUid).length;
  const looksLikeUid =
    Boolean(onFindByUserId) && trimmed.length >= 6 && /^[a-zA-Z0-9_-]+$/.test(trimmed);

  const handleOpen = async (peer: UserPublic) => {
    setError(null);
    setOpeningUid(peer.userId);
    try {
      await onSelectPeer(peer);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open chat with this user.');
    } finally {
      setOpeningUid(null);
    }
  };

  const handleLookupUid = async () => {
    if (!onFindByUserId || !looksLikeUid) return;
    setError(null);
    setLookingUp(true);
    try {
      const found = await onFindByUserId(trimmed);
      if (!found) {
        setError('No discoverable VerdeChat user found with that User ID.');
        return;
      }
      await handleOpen(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not look up that User ID.');
    } finally {
      setLookingUp(false);
    }
  };

  return (
    <ModalShell title="New chat" onClose={onClose}>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667781]" />
        <input
          autoFocus
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Search name, about, or paste User ID…"
          className="w-full rounded-lg bg-[#F0F2F5] dark:bg-[#202C33] py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-[var(--vc-accent)]/40"
        />
      </div>

      {error && (
        <div className="mb-3 rounded-lg bg-red-500/10 border border-red-500/20 px-3 py-2 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {looksLikeUid && filtered.length === 0 && (
        <button
          type="button"
          disabled={lookingUp}
          onClick={handleLookupUid}
          className="mb-3 w-full rounded-lg py-2 text-xs font-semibold text-white disabled:opacity-60"
          style={{ backgroundColor: 'var(--vc-accent)' }}
        >
          {lookingUp ? 'Looking up user…' : `Message user ID "${trimmed}"`}
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          onClose();
          onOpenGroup();
        }}
        className="mb-3 flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] transition-colors"
      >
        <div
          className="flex h-10 w-10 items-center justify-center rounded-full text-white"
          style={{ backgroundColor: 'var(--vc-accent)' }}
        >
          <Users className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">New group</p>
          <p className="text-xs text-[#667781] dark:text-[#8696A0]">Create a group chat with contacts</p>
        </div>
      </button>

      <p className="mb-2 px-2 text-xs font-medium text-[#667781] dark:text-[#8696A0]">
        People on VerdeChat ({filtered.length})
      </p>
      <div className="space-y-0.5">
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#667781] dark:text-[#8696A0]">
            No matching app users found.
          </p>
        ) : (
          filtered.map((user) => {
            const isOpening = openingUid === user.userId;
            return (
              <button
                key={user.userId}
                type="button"
                disabled={openingUid !== null}
                onClick={() => void handleOpen(user)}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] transition-colors disabled:opacity-60"
              >
                <Avatar
                  name={user.displayName}
                  src={user.photoUrl}
                  size={40}
                  online={user.online && user.userId !== myUid}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[#111B21] dark:text-[#E9EDEF]">
                    {user.userId === myUid ? `${user.displayName} (You)` : user.displayName}
                  </p>
                  <p className="truncate text-xs text-[#667781] dark:text-[#8696A0]">
                    {user.userId === myUid
                      ? 'Message yourself'
                      : user.about || 'Hey there! I am using VerdeChat.'}
                  </p>
                </div>
                <span
                  className="shrink-0 text-xs font-semibold"
                  style={{ color: 'var(--vc-accent)' }}
                >
                  {isOpening ? 'Opening…' : 'Message'}
                </span>
              </button>
            );
          })
        )}
      </div>

      {otherUsersCount === 0 && (
        <p className="mt-4 rounded-lg bg-[#F0F2F5] dark:bg-[#202C33] px-3 py-2.5 text-xs text-[#667781] dark:text-[#8696A0]">
          No other VerdeChat accounts are in this database yet. If your Android app users are in a
          different Firebase project, share that project ID so both web and Android connect to the
          exact same database. Users must also have{' '}
          <span className="font-medium text-[#111B21] dark:text-[#E9EDEF]">Discoverable profile</span>{' '}
          enabled in Settings.
        </p>
      )}
    </ModalShell>
  );
}

export function NewGroupModal({
  users,
  myUid,
  onCreate,
  onClose,
}: {
  users: UserPublic[];
  myUid: string;
  onCreate: (title: string, description: string, members: UserPublic[]) => Promise<void>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const candidates = users.filter((u) => u.userId !== myUid);

  const toggle = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    );
  };

  const handleSubmit = async () => {
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      const members = candidates.filter((c) => selectedIds.includes(c.userId));
      await onCreate(title.trim(), description.trim(), members);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title="New group" onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-[#667781] dark:text-[#8696A0]">
            Group name
          </label>
          <input
            autoFocus
            maxLength={100}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Weekend Plans"
            className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm outline-none focus:border-[var(--vc-accent)]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-[#667781] dark:text-[#8696A0]">
            Description (optional)
          </label>
          <input
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this group about?"
            className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm outline-none focus:border-[var(--vc-accent)]"
          />
        </div>
        <div>
          <p className="mb-2 text-xs font-medium text-[#667781] dark:text-[#8696A0]">
            Add members ({selectedIds.length} selected)
          </p>
          <div className="max-h-52 overflow-y-auto vc-scroll space-y-1">
            {candidates.map((u) => {
              const selected = selectedIds.includes(u.userId);
              return (
                <button
                  key={u.userId}
                  type="button"
                  onClick={() => toggle(u.userId)}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
                >
                  <Avatar name={u.displayName} src={u.photoUrl} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{u.displayName}</p>
                  </div>
                  <div
                    className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                      selected
                        ? 'border-transparent text-white'
                        : 'border-[#8696A0]/50'
                    }`}
                    style={{ backgroundColor: selected ? 'var(--vc-accent)' : undefined }}
                  >
                    {selected && <Check className="h-3.5 w-3.5" />}
                  </div>
                </button>
              );
            })}
            {candidates.length === 0 && (
              <p className="py-4 text-center text-xs text-[#667781]">
                No other contacts yet. You can still create the group and add people later.
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          disabled={!title.trim() || submitting}
          onClick={handleSubmit}
          className="w-full rounded-lg py-2.5 text-sm font-semibold text-white transition-opacity disabled:opacity-50"
          style={{ backgroundColor: 'var(--vc-accent)' }}
        >
          {submitting ? 'Creating…' : 'Create group'}
        </button>
      </div>
    </ModalShell>
  );
}

export function PollModal({
  onSubmit,
  onClose,
}: {
  onSubmit: (question: string, options: string[], allowMultiple: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [allowMultiple, setAllowMultiple] = useState(false);

  const validOptions = options.map((o) => o.trim()).filter(Boolean);

  const handleSend = async () => {
    if (!question.trim() || validOptions.length < 2) return;
    await onSubmit(question.trim(), validOptions, allowMultiple);
    onClose();
  };

  return (
    <ModalShell title="Create poll" onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-[#667781]">Question</label>
          <input
            autoFocus
            maxLength={300}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question…"
            className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm outline-none focus:border-[var(--vc-accent)]"
          />
        </div>
        <div className="space-y-2">
          <label className="block text-xs font-medium text-[#667781]">Options</label>
          {options.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                maxLength={80}
                value={opt}
                onChange={(e) =>
                  setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                }
                placeholder={`Option ${idx + 1}`}
                className="flex-1 rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm outline-none focus:border-[var(--vc-accent)]"
              />
              {options.length > 2 && (
                <button
                  type="button"
                  onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-2 text-[#667781] hover:text-red-500"
                  aria-label="Remove option"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
          {options.length < 10 && (
            <button
              type="button"
              onClick={() => setOptions((prev) => [...prev, ''])}
              className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
              style={{ color: 'var(--vc-accent)' }}
            >
              <Plus className="h-3.5 w-3.5" /> Add option
            </button>
          )}
        </div>
        <label className="flex items-center justify-between text-sm">
          <span>Allow multiple answers</span>
          <input
            type="checkbox"
            checked={allowMultiple}
            onChange={(e) => setAllowMultiple(e.target.checked)}
            className="h-4 w-4 accent-[var(--vc-accent)]"
          />
        </label>
        <button
          type="button"
          disabled={!question.trim() || validOptions.length < 2}
          onClick={handleSend}
          className="w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          style={{ backgroundColor: 'var(--vc-accent)' }}
        >
          Send poll
        </button>
      </div>
    </ModalShell>
  );
}

export function LocationModal({
  onSubmit,
  onClose,
}: {
  onSubmit: (name: string, lat: number, lng: number) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  const handleUseCurrent = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        if (!name) setName('Current location');
        setLocating(false);
      },
      () => {
        setError('Could not access location. You can enter coordinates manually.');
        setLocating(false);
      },
    );
  };

  const handleSend = async () => {
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (!name.trim() || Number.isNaN(latNum) || Number.isNaN(lngNum)) return;
    await onSubmit(name.trim(), latNum, lngNum);
    onClose();
  };

  return (
    <ModalShell title="Share location" onClose={onClose}>
      <div className="space-y-4">
        <button
          type="button"
          onClick={handleUseCurrent}
          disabled={locating}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#E9EDEF] dark:border-[#222D34] py-2.5 text-sm font-medium hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
        >
          <MapPin className="h-4 w-4" style={{ color: 'var(--vc-accent)' }} />
          {locating ? 'Getting current location…' : 'Use my current location'}
        </button>
        {error && <p className="text-xs text-red-500">{error}</p>}
        <div>
          <label className="mb-1 block text-xs font-medium text-[#667781]">Place name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Coffee Shop, Downtown"
            className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm outline-none focus:border-[var(--vc-accent)]"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#667781]">Latitude</label>
            <input
              type="number"
              step="any"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="22.5726"
              className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3 py-2 text-sm font-mono-tabular outline-none focus:border-[var(--vc-accent)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#667781]">Longitude</label>
            <input
              type="number"
              step="any"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              placeholder="88.3639"
              className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3 py-2 text-sm font-mono-tabular outline-none focus:border-[var(--vc-accent)]"
            />
          </div>
        </div>
        <button
          type="button"
          disabled={!name.trim() || !lat || !lng}
          onClick={handleSend}
          className="w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          style={{ backgroundColor: 'var(--vc-accent)' }}
        >
          Send location
        </button>
      </div>
    </ModalShell>
  );
}

export function SplitBillModal({
  onSubmit,
  onClose,
}: {
  onSubmit: (label: string, total: number) => Promise<void>;
  onClose: () => void;
}) {
  const [label, setLabel] = useState('');
  const [total, setTotal] = useState('');

  const handleSend = async () => {
    const amount = Number(total);
    if (!label.trim() || Number.isNaN(amount) || amount <= 0) return;
    await onSubmit(label.trim(), amount);
    onClose();
  };

  return (
    <ModalShell title="Split a bill" onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-[#667781]">Description</label>
          <input
            autoFocus
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Dinner at Olive Bistro"
            className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm outline-none focus:border-[var(--vc-accent)]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-[#667781]">Total amount</label>
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={total}
            onChange={(e) => setTotal(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm font-mono-tabular outline-none focus:border-[var(--vc-accent)]"
          />
        </div>
        <button
          type="button"
          disabled={!label.trim() || !total || Number(total) <= 0}
          onClick={handleSend}
          className="w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          style={{ backgroundColor: 'var(--vc-accent)' }}
        >
          Send split bill
        </button>
      </div>
    </ModalShell>
  );
}

export function ForwardModal({
  chats,
  myUid,
  publicUsers,
  onForward,
  onClose,
}: {
  chats: ChatThread[];
  myUid: string;
  publicUsers: UserPublic[];
  onForward: (targetChat: ChatThread) => Promise<void>;
  onClose: () => void;
}) {
  return (
    <ModalShell title="Forward message to…" onClose={onClose}>
      <div className="space-y-1">
        {chats.map((chat) => {
          const name = resolveChatDisplayName(chat, myUid);
          const peerUid = chat.chatType === 'DIRECT' ? chat.memberUids.find((u) => u !== myUid) : undefined;
          const photo =
            chat.chatType !== 'DIRECT'
              ? chat.avatarUrl
              : isSelfChat(chat, myUid)
                ? publicUsers.find((u) => u.userId === myUid)?.photoUrl
                : publicUsers.find((u) => u.userId === peerUid)?.photoUrl;
          return (
            <button
              key={chat.id}
              type="button"
              onClick={async () => {
                await onForward(chat);
                onClose();
              }}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
            >
              <Avatar name={name} src={photo} size={38} />
              <span className="truncate text-sm font-medium">{name}</span>
            </button>
          );
        })}
      </div>
    </ModalShell>
  );
}

export function CustomListModal({
  chats,
  myUid,
  onSave,
  onClose,
}: {
  chats: ChatThread[];
  myUid: string;
  onSave: (name: string, chatIds: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <ModalShell title="New custom chat list" onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-[#667781]">List name</label>
          <input
            autoFocus
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Work, Family"
            className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm outline-none focus:border-[var(--vc-accent)]"
          />
        </div>
        <div className="max-h-56 overflow-y-auto vc-scroll space-y-1">
          {chats.map((chat) => {
            const title = resolveChatDisplayName(chat, myUid);
            const checked = selected.includes(chat.id);
            return (
              <button
                key={chat.id}
                type="button"
                onClick={() => toggle(chat.id)}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
              >
                <span className="truncate">{title}</span>
                <div
                  className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                    checked ? 'border-transparent text-white' : 'border-[#8696A0]/50'
                  }`}
                  style={{ backgroundColor: checked ? 'var(--vc-accent)' : undefined }}
                >
                  {checked && <Check className="h-3.5 w-3.5" />}
                </div>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          disabled={!name.trim()}
          onClick={async () => {
            await onSave(name.trim(), selected);
            onClose();
          }}
          className="w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          style={{ backgroundColor: 'var(--vc-accent)' }}
        >
          Save list
        </button>
      </div>
    </ModalShell>
  );
}

export function ScheduleMessageModal({
  initialText = '',
  onSchedule,
  onClose,
}: {
  initialText?: string;
  onSchedule: (
    text: string,
    sendAtMillis: number,
    burnAfterRead: boolean,
    effect?: string | null,
  ) => Promise<void>;
  onClose: () => void;
}) {
  const defaultDate = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const defaultLocal = `${defaultDate.getFullYear()}-${pad(defaultDate.getMonth() + 1)}-${pad(defaultDate.getDate())}T${pad(defaultDate.getHours())}:${pad(defaultDate.getMinutes())}`;

  const [text, setText] = useState(initialText);
  const [dateTime, setDateTime] = useState(defaultLocal);
  const [burnAfterRead, setBurnAfterRead] = useState(false);
  const [effect, setEffect] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    const ms = new Date(dateTime).getTime();
    if (!text.trim() || Number.isNaN(ms)) return;
    setSaving(true);
    try {
      await onSchedule(text.trim(), ms, burnAfterRead, effect);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title="Schedule message" onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-[#667781]">Message</label>
          <textarea
            autoFocus
            rows={3}
            maxLength={4000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write the message to send later…"
            className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm outline-none focus:border-[var(--vc-accent)]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-[#667781]">Send date &amp; time</label>
          <input
            type="datetime-local"
            value={dateTime}
            onChange={(e) => setDateTime(e.target.value)}
            className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm font-mono-tabular outline-none focus:border-[var(--vc-accent)]"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#667781]">Message effect</label>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { id: null, label: 'None' },
              { id: 'CONFETTI', label: 'Confetti' },
              { id: 'HEARTS', label: 'Hearts' },
              { id: 'SPARKLES', label: 'Sparkles' },
            ].map((opt) => {
              const active = effect === opt.id;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setEffect(opt.id)}
                  className={`vc-press rounded-lg py-1.5 text-xs font-medium ${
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
        <label className="flex items-center justify-between text-sm">
          <span>Secret / burn after read</span>
          <input
            type="checkbox"
            checked={burnAfterRead}
            onChange={(e) => setBurnAfterRead(e.target.checked)}
            className="h-4 w-4 accent-[var(--vc-accent)]"
          />
        </label>
        <button
          type="button"
          disabled={!text.trim() || !dateTime || saving}
          onClick={handleSubmit}
          className="w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          style={{ backgroundColor: 'var(--vc-accent)' }}
        >
          {saving ? 'Scheduling…' : 'Schedule message'}
        </button>
      </div>
    </ModalShell>
  );
}

