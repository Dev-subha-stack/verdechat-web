import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, Megaphone, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { compressImageToDataUrl } from '../lib/media';
import type { ChatThread, Community } from '../types';
import { ModalShell } from './Modals';

interface CommunitiesViewProps {
  communities: Community[];
  groups: ChatThread[];
  myUid: string;
  onCreateCommunity: (params: {
    name: string;
    description: string;
    announcementText: string;
    linkedGroupIds: string[];
    avatarUrl?: string | null;
  }) => Promise<void>;
  onUpdateCommunity: (
    community: Community,
    updates: Partial<
      Pick<Community, 'name' | 'description' | 'announcementText' | 'linkedGroupIds' | 'avatarUrl'>
    >,
  ) => Promise<void>;
  onDeleteCommunity: (communityId: string) => Promise<void>;
  onOpenChat: (chatId: string) => void;
}

export function CommunitiesView({
  communities,
  groups,
  myUid,
  onCreateCommunity,
  onUpdateCommunity,
  onDeleteCommunity,
  onOpenChat,
}: CommunitiesViewProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Community | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const toggleGroup = (id: string) =>
    setSelectedGroups((prev) => (prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]));

  const resetForm = () => {
    setName('');
    setDescription('');
    setAnnouncement('');
    setAvatarUrl(null);
    setSelectedGroups([]);
    setEditing(null);
    setShowCreate(false);
  };

  const openEdit = (com: Community) => {
    setEditing(com);
    setName(com.name);
    setDescription(com.description || '');
    setAnnouncement(com.announcementText || '');
    setAvatarUrl(com.avatarUrl || null);
    setSelectedGroups(com.linkedGroupIds || []);
    setShowCreate(true);
  };

  const handleAvatarPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 360, 220_000);
      setAvatarUrl(dataUrl);
    } catch {
      // Ignore oversized or invalid photo
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-white dark:bg-[#111B21]">
      <header className="flex h-[60px] shrink-0 items-center justify-between border-b border-[#E9EDEF] dark:border-[#222D34] px-5">
        <h2 className="font-display text-xl font-bold tracking-tight">Communities</h2>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setShowCreate(true);
          }}
          className="vc-press inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
          style={{ backgroundColor: 'var(--vc-accent)' }}
        >
          <Plus className="h-3.5 w-3.5" /> New community
        </button>
      </header>

      <div className="flex-1 overflow-y-auto vc-scroll p-5 lg:p-8">
        {communities.length === 0 ? (
          <div className="mx-auto max-w-md py-16 text-center">
            <div
              className="vc-float-gentle mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl text-white"
              style={{ backgroundColor: 'var(--vc-accent)' }}
            >
              <Users className="h-7 w-7" />
            </div>
            <h3 className="font-display text-lg font-semibold">Stay connected with a community</h3>
            <p className="mt-2 text-sm text-[#667781] dark:text-[#8696A0]">
              Organize related VerdeChat group chats under one hub and share announcements easily.
            </p>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowCreate(true);
              }}
              className="vc-press mt-5 rounded-lg px-5 py-2.5 text-sm font-semibold text-white"
              style={{ backgroundColor: 'var(--vc-accent)' }}
            >
              Create your first community
            </button>
          </div>
        ) : (
          <div className="mx-auto grid max-w-5xl gap-4 md:grid-cols-2">
            {communities.map((com, idx) => {
              const linked = groups.filter((g) => (com.linkedGroupIds || []).includes(g.id));
              const isOwner = com.ownerId === myUid;
              return (
                <div
                  key={com.id}
                  style={{ animationDelay: `${Math.min(idx, 8) * 50}ms` }}
                  className="vc-card-rise vc-card-hover rounded-xl border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#182229] p-5"
                >
                  <div className="flex items-start gap-3">
                    {com.avatarUrl ? (
                      <img
                        src={com.avatarUrl}
                        alt={com.name}
                        className="h-11 w-11 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: 'var(--vc-accent)' }}
                      >
                        <Users className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-base font-semibold truncate">{com.name}</h3>
                      <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                        {com.memberUids.length} members · {linked.length} linked groups
                      </p>
                    </div>
                    {isOwner && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(com)}
                          className="rounded-lg p-1.5 text-[#667781] hover:bg-black/5 dark:hover:bg-white/5"
                          title="Edit community"
                          aria-label="Edit community"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {confirmDeleteId === com.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              void onDeleteCommunity(com.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-md bg-red-500 px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(com.id)}
                            className="rounded-lg p-1.5 text-red-500 hover:bg-red-500/10"
                            title="Delete community"
                            aria-label="Delete community"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {com.description && (
                    <p className="mt-3 text-sm text-[#54656F] dark:text-[#AEBAC1]">{com.description}</p>
                  )}
                  <div className="mt-4 flex items-start gap-2 rounded-lg bg-white dark:bg-[#202C33] px-3 py-2.5 text-xs">
                    <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--vc-accent)' }} />
                    <span>{com.announcementText}</span>
                  </div>
                  {linked.length > 0 && (
                    <div className="mt-3 space-y-1">
                      {linked.map((grp) => (
                        <button
                          key={grp.id}
                          type="button"
                          onClick={() => onOpenChat(grp.id)}
                          className="vc-row-press flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-black/5 dark:hover:bg-white/5"
                        >
                          <span className="font-medium truncate">{grp.title}</span>
                          <span className="text-xs text-[#667781]">Open</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showCreate && (
        <ModalShell title={editing ? 'Edit community' : 'New community'} onClose={resetForm}>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handleAvatarPick(e)}
          />
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="group relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl text-white"
                style={{ backgroundColor: 'var(--vc-accent)' }}
                title="Upload community photo"
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Community icon" className="h-full w-full object-cover" />
                ) : (
                  <Users className="h-6 w-6" />
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Camera className="h-4 w-4" />
                </span>
              </button>
              <div className="text-xs text-[#667781] dark:text-[#8696A0]">
                <p className="font-medium text-[#111B21] dark:text-[#E9EDEF]">Community icon</p>
                <p>Tap to {avatarUrl ? 'change' : 'add'} photo</p>
              </div>
            </div>
            <input
              autoFocus
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Community name"
              className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm outline-none"
            />
            <textarea
              rows={2}
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description"
              className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm outline-none"
            />
            <input
              maxLength={500}
              value={announcement}
              onChange={(e) => setAnnouncement(e.target.value)}
              placeholder="Welcome announcement"
              className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2 text-sm outline-none"
            />
            {groups.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-[#667781]">Link existing groups</p>
                <div className="max-h-40 overflow-y-auto vc-scroll space-y-1">
                  {groups.map((grp) => (
                    <label
                      key={grp.id}
                      className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-sm hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
                    >
                      <span className="truncate">{grp.title}</span>
                      <input
                        type="checkbox"
                        checked={selectedGroups.includes(grp.id)}
                        onChange={() => toggleGroup(grp.id)}
                        className="h-4 w-4 accent-[var(--vc-accent)]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
            <button
              type="button"
              disabled={!name.trim()}
              onClick={async () => {
                if (editing) {
                  await onUpdateCommunity(editing, {
                    name: name.trim(),
                    description: description.trim(),
                    announcementText: announcement.trim() || 'Welcome to the community!',
                    linkedGroupIds: selectedGroups,
                    avatarUrl,
                  });
                } else {
                  await onCreateCommunity({
                    name: name.trim(),
                    description: description.trim(),
                    announcementText: announcement.trim() || 'Welcome to the community!',
                    linkedGroupIds: selectedGroups,
                    avatarUrl,
                  });
                }
                resetForm();
              }}
              className="w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--vc-accent)' }}
            >
              {editing ? 'Save changes' : 'Create community'}
            </button>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
