import { useState } from 'react';
import { Delete, Lock, ShieldCheck, X } from 'lucide-react';
import { hashPin, verifyPin } from '../lib/security';

interface AppLockOverlayProps {
  mode: 'unlock' | 'setup' | 'verify';
  storedPinHash: string | null;
  title?: string;
  subtitle?: string;
  onSuccess: (newHash?: string) => void;
  onCancel?: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

export function AppLockOverlay({
  mode,
  storedPinHash,
  title,
  subtitle,
  onSuccess,
  onCancel,
}: AppLockOverlayProps) {
  const [digits, setDigits] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const heading =
    title ||
    (mode === 'setup'
      ? confirmStep
        ? 'Confirm your PIN'
        : 'Create a 4-digit PIN'
      : mode === 'verify'
        ? 'Enter your PIN'
        : 'VerdeChat is locked');

  const desc =
    subtitle ||
    (mode === 'setup'
      ? confirmStep
        ? 'Re-enter the same 4-digit PIN to confirm.'
        : 'Require a PIN whenever you open VerdeChat on this device.'
      : 'Enter your 4-digit PIN to continue.');

  const submitPin = async (pin: string) => {
    setBusy(true);
    setError('');
    try {
      if (mode === 'setup') {
        if (!confirmStep) {
          setFirstPin(pin);
          setDigits('');
          setConfirmStep(true);
          return;
        }
        if (pin !== firstPin) {
          setError('PINs do not match. Try again.');
          setDigits('');
          setFirstPin('');
          setConfirmStep(false);
          return;
        }
        const hashed = await hashPin(pin);
        onSuccess(hashed);
        return;
      }

      const ok = await verifyPin(pin, storedPinHash);
      if (!ok) {
        setError('Incorrect PIN. Please try again.');
        setDigits('');
        return;
      }
      onSuccess();
    } finally {
      setBusy(false);
    }
  };

  const handleDigit = (key: string) => {
    if (busy) return;
    setError('');
    if (key === 'del') {
      setDigits((prev) => prev.slice(0, -1));
      return;
    }
    if (!key || digits.length >= 4) return;
    const next = digits + key;
    setDigits(next);
    if (next.length === 4) {
      window.setTimeout(() => void submitPin(next), 90);
    }
  };

  return (
    <div className="vc-modal-backdrop fixed inset-0 z-[120] flex flex-col items-center justify-center bg-white dark:bg-[#0B141A] px-6 text-[#111B21] dark:text-[#E9EDEF]">
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="vc-press absolute right-5 top-5 rounded-full p-2 text-[#667781] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
          aria-label="Cancel"
        >
          <X className="h-5 w-5" />
        </button>
      )}

      <div
        className="vc-modal-pop flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-md"
        style={{ backgroundColor: 'var(--vc-accent)' }}
      >
        {mode === 'setup' ? <ShieldCheck className="h-7 w-7" /> : <Lock className="h-7 w-7" />}
      </div>

      <h2 className="mt-5 font-display text-xl font-bold">{heading}</h2>
      <p className="mt-1.5 max-w-xs text-center text-xs text-[#667781] dark:text-[#8696A0]">
        {desc}
      </p>

      {/* PIN dots */}
      <div
        key={error ? `err-${error}` : 'ok'}
        className={`mt-7 flex items-center gap-4 ${error ? 'vc-shake' : ''}`}
      >
        {[0, 1, 2, 3].map((i) => {
          const filled = i < digits.length;
          return (
            <span
              key={`${i}-${filled ? 'on' : 'off'}`}
              className={`h-3.5 w-3.5 rounded-full border-2 transition-colors ${
                filled ? 'vc-badge-pop border-transparent' : 'border-[#8696A0]/60'
              }`}
              style={{ backgroundColor: filled ? 'var(--vc-accent)' : undefined }}
            />
          );
        })}
      </div>

      <div className="mt-3 h-5 text-xs font-medium text-red-500">{error}</div>

      {/* Keypad */}
      <div className="mt-4 grid grid-cols-3 gap-3.5">
        {KEYS.map((key, idx) => {
          if (key === '') return <div key={`empty-${idx}`} className="h-14 w-14" />;
          if (key === 'del') {
            return (
              <button
                key="del"
                type="button"
                onClick={() => handleDigit('del')}
                className="vc-press flex h-14 w-14 items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
                aria-label="Delete digit"
              >
                <Delete className="h-5 w-5" />
              </button>
            );
          }
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleDigit(key)}
              className="vc-press flex h-14 w-14 items-center justify-center rounded-full bg-[#F0F2F5] dark:bg-[#202C33] font-mono-tabular text-xl font-semibold hover:bg-[#E4E7EB] dark:hover:bg-[#2A3942]"
            >
              {key}
            </button>
          );
        })}
      </div>
    </div>
  );
}
