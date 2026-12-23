import { Lock, Star } from 'lucide-react';
import { formatTimeShort } from '../lib/media';
import type { ChatMessage, ChatThread } from '../types';
import { resolveChatDisplayName } from '../types';
import { ModalShell } from './Modals';

export interface StarredEntry {
  chat: ChatThread;
  message: ChatMessage;
}

interface StarredMessagesModalProps {
  entries: StarredEntry[];
  hiddenLockedCount: number;
  myUid: string;
  onJumpToMessage: (chatId: string) => void;
  onUnstar: (chatId: string, msg: ChatMessage) => void;
  onClose: () => void;
}

export function StarredMessagesModal({
  entries,
  hiddenLockedCount,
  myUid,
  onJumpToMessage,
  onUnstar,
  onClose,
}: StarredMessagesModalProps) {
  return (
    <ModalShell title="Starred messages" onClose={onClose} maxWidth="max-w-lg">
      <div className="space-y-3">
        {hiddenLockedCount > 0 && (
          <div className="flex items-center gap-2 rounded-lg bg-[#F0F2F5] dark:bg-[#202C33] px-3 py-2 text-xs text-[#667781] dark:text-[#8696A0]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>
              Messages from {hiddenLockedCount} locked {hiddenLockedCount === 1 ? 'chat is' : 'chats are'} hidden here.
            </span>
          </div>
        )}

        {entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="vc-float-gentle flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
              <Star className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-semibold">No starred messages yet</p>
            <p className="mt-1 max-w-xs text-xs text-[#667781] dark:text-[#8696A0]">
              Right-click any message in an unlocked chat and choose Star to save it here.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {entries.map(({ chat, message }, idx) => {
              const preview =
                message.messageType === 'STICKER'
                  ? 'Sticker'
                  : message.messageType === 'IMAGE'
                    ? message.text || 'Photo'
                    : message.messageType === 'GIF'
                      ? message.text || 'GIF'
                      : message.text || message.pollQuestion || message.messageType;
              return (
                <div
                  key={`${chat.id}_${message.id}`}
                  style={{ animationDelay: `${Math.min(idx, 10) * 35}ms` }}
                  className="vc-card-rise vc-card-hover flex items-start justify-between gap-3 rounded-xl border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] p-3"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToMessage(chat.id);
                      onClose();
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold" style={{ color: 'var(--vc-accent)' }}>
                        {resolveChatDisplayName(chat, myUid)}
                      </span>
                      <span className="shrink-0 font-mono-tabular text-[10.5px] text-[#667781] dark:text-[#8696A0]">
                        {formatTimeShort(message.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-medium text-[#667781] dark:text-[#8696A0]">
                      {message.senderId === myUid ? 'You' : message.senderName}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-[#111B21] dark:text-[#E9EDEF]">
                      {preview}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUnstar(chat.id, message)}
                    className="vc-press shrink-0 rounded-full p-1.5 text-amber-500 hover:bg-amber-500/10"
                    title="Unstar message"
                    aria-label="Unstar message"
                  >
                    <Star className="h-4 w-4 fill-amber-500" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalShell>
  );
}
