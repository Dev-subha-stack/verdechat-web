import { useState } from 'react';
import { EyeOff, KeyRound, Lock, Trash2 } from 'lucide-react';
import { hashSecretCode } from '../lib/security';
import { ModalShell } from './Modals';

interface LockedChatsDialogProps {
  hasSecretCode: boolean;
  hideLockedChats: boolean;
  lockedCount: number;
  onSetSecretCode: (hash: string | null) => void;
  onToggleHideLocked: (hidden: boolean) => void;
  onClose: () => void;
}

export function LockedChatsDialog({
  hasSecretCode,
  hideLockedChats,
  lockedCount,
  onSetSecretCode,
  onToggleHideLocked,
  onClose,
}: LockedChatsDialogProps) {
  const [code, setCode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    const clean = code.trim();
    if (clean.length < 2) {
      setError('Enter at least 2 characters for your secret code.');
      return;
    }
    if (clean.toLowerCase() !== confirm.trim().toLowerCase()) {
      setError('Secret codes do not match.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const hash = await hashSecretCode(clean);
      onSetSecretCode(hash);
      setCode('');
      setConfirm('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title="Chat lock settings" onClose={onClose} maxWidth="max-w-md">
      <div className="space-y-5 text-sm">
        <div className="flex items-center gap-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] p-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
            style={{ backgroundColor: 'var(--vc-accent)' }}
          >
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <p className="font-semibold">
              {lockedCount} locked {lockedCount === 1 ? 'chat' : 'chats'}
            </p>
            <p className="text-xs text-[#667781] dark:text-[#8696A0]">
              Stored privately on this browser device.
            </p>
          </div>
        </div>

        {/* Hide locked chats toggle */}
        <label className="flex items-center justify-between gap-3 rounded-xl border border-[#E9EDEF] dark:border-[#222D34] p-3 cursor-pointer">
          <div className="flex items-start gap-2.5">
            <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#667781]" />
            <div>
              <p className="font-medium">Hide locked chats folder</p>
              <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                {hasSecretCode
                  ? 'Type your secret code in the Chats search bar to reveal them.'
                  : 'Set a secret code below before hiding the folder.'}
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            disabled={!hasSecretCode && !hideLockedChats}
            checked={hideLockedChats}
            onChange={(e) => onToggleHideLocked(e.target.checked)}
            className="h-4 w-4 accent-[var(--vc-accent)] disabled:opacity-40"
          />
        </label>

        {/* Secret code form */}
        <div className="space-y-2.5 border-t border-[#E9EDEF] dark:border-[#222D34] pt-4">
          <div className="flex items-center gap-2 font-semibold text-xs text-[#667781] dark:text-[#8696A0]">
            <KeyRound className="h-3.5 w-3.5" />
            {hasSecretCode ? 'Change secret code' : 'Create secret code'}
          </div>
          <input
            type="password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Secret code (e.g. a word or PIN)"
            className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3 py-2 text-xs outline-none focus:border-[var(--vc-accent)]"
          />
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Confirm secret code"
            className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3 py-2 text-xs outline-none focus:border-[var(--vc-accent)]"
          />
          {error && <p className="text-xs text-red-500">{error}</p>}
          <div className="flex items-center justify-between gap-2 pt-1">
            {hasSecretCode ? (
              <button
                type="button"
                onClick={() => {
                  onSetSecretCode(null);
                  onToggleHideLocked(false);
                }}
                className="vc-press inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove code
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              disabled={saving || !code.trim() || !confirm.trim()}
              onClick={() => void handleSave()}
              className="vc-press rounded-lg px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--vc-accent)' }}
            >
              {saving ? 'Saving…' : 'Save code'}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
