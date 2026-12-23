// Synthesized Web Audio API notification & message sounds for VerdeChat.
// Zero external asset dependencies, works offline, and respects mute/volume settings.

export type NotificationToneId = 'chime' | 'pop' | 'bamboo' | 'crystal' | 'note';

export interface NotificationToneOption {
  id: NotificationToneId;
  label: string;
}

export const NOTIFICATION_TONES: NotificationToneOption[] = [
  { id: 'chime', label: 'Verde Chime' },
  { id: 'pop', label: 'Bubble Pop' },
  { id: 'bamboo', label: 'Soft Bamboo' },
  { id: 'crystal', label: 'Crystal' },
  { id: 'note', label: 'Classic Note' },
];

export interface SoundPreferences {
  enabled: boolean;
  sendEnabled: boolean;
  tone: NotificationToneId;
  volume: number; // 0.1 to 1.0
}

const KEYS = {
  enabled: 'verdechat_sound_enabled',
  sendEnabled: 'verdechat_send_sound_enabled',
  tone: 'verdechat_sound_tone',
  volume: 'verdechat_sound_volume',
} as const;

const VALID_TONES = new Set<NotificationToneId>(NOTIFICATION_TONES.map((t) => t.id));

const DEFAULT_PREFS: SoundPreferences = {
  enabled: true,
  sendEnabled: true,
  tone: 'chime',
  volume: 0.75,
};

export function loadSoundPrefs(): SoundPreferences {
  try {
    const enabledRaw = localStorage.getItem(KEYS.enabled);
    const sendRaw = localStorage.getItem(KEYS.sendEnabled);
    const toneRaw = localStorage.getItem(KEYS.tone) as NotificationToneId | null;
    const volumeRaw = Number.parseFloat(localStorage.getItem(KEYS.volume) || '');

    return {
      enabled: enabledRaw === null ? DEFAULT_PREFS.enabled : enabledRaw === 'true',
      sendEnabled: sendRaw === null ? DEFAULT_PREFS.sendEnabled : sendRaw === 'true',
      tone: toneRaw && VALID_TONES.has(toneRaw) ? toneRaw : DEFAULT_PREFS.tone,
      volume: Number.isFinite(volumeRaw)
        ? Math.max(0.1, Math.min(1, volumeRaw))
        : DEFAULT_PREFS.volume,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveSoundPrefs(prefs: SoundPreferences): void {
  try {
    localStorage.setItem(KEYS.enabled, prefs.enabled ? 'true' : 'false');
    localStorage.setItem(KEYS.sendEnabled, prefs.sendEnabled ? 'true' : 'false');
    localStorage.setItem(KEYS.tone, prefs.tone);
    localStorage.setItem(KEYS.volume, String(Math.max(0.1, Math.min(1, prefs.volume))));
  } catch {
    // ignore storage errors
  }
}

let audioCtx: AudioContext | null = null;
let lastIncomingPlayedAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    type: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    startOffset: number;
    duration: number;
    gainPeak: number;
    attack?: number;
  },
): void {
  const now = ctx.currentTime + opts.startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.freqStart, now);
  if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
    osc.frequency.exponentialRampToValueAtTime(opts.freqEnd, now + opts.duration);
  }

  const attack = opts.attack ?? 0.012;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(Math.max(0.0001, opts.gainPeak), now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + opts.duration + 0.03);
}

export function playNotificationSound(
  tone: NotificationToneId = 'chime',
  volume = 0.75,
  options?: { force?: boolean; scale?: number },
): void {
  const nowMs = Date.now();
  if (!options?.force && nowMs - lastIncomingPlayedAt < 350) return;
  lastIncomingPlayedAt = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  if (ctx.state !== 'running') return;

  const v = Math.max(0.05, Math.min(1, volume)) * (options?.scale ?? 1);

  try {
    switch (tone) {
      case 'chime':
        // Warm ascending emerald two-note bell (F#5 -> B5) with subtle shimmer
        scheduleTone(ctx, { type: 'sine', freqStart: 739.99, startOffset: 0, duration: 0.24, gainPeak: 0.24 * v });
        scheduleTone(ctx, { type: 'triangle', freqStart: 1479.98, startOffset: 0, duration: 0.14, gainPeak: 0.05 * v });
        scheduleTone(ctx, { type: 'sine', freqStart: 987.77, startOffset: 0.095, duration: 0.36, gainPeak: 0.22 * v });
        scheduleTone(ctx, { type: 'triangle', freqStart: 1975.53, startOffset: 0.095, duration: 0.18, gainPeak: 0.04 * v });
        break;

      case 'pop':
        // Crisp playful double bubble pop
        scheduleTone(ctx, { type: 'sine', freqStart: 360, freqEnd: 820, startOffset: 0, duration: 0.09, gainPeak: 0.28 * v, attack: 0.008 });
        scheduleTone(ctx, { type: 'sine', freqStart: 540, freqEnd: 1080, startOffset: 0.085, duration: 0.11, gainPeak: 0.18 * v, attack: 0.008 });
        break;

      case 'bamboo':
        // Soft woody marimba tap (E5 -> A5)
        scheduleTone(ctx, { type: 'triangle', freqStart: 659.25, startOffset: 0, duration: 0.16, gainPeak: 0.26 * v, attack: 0.006 });
        scheduleTone(ctx, { type: 'sine', freqStart: 880, startOffset: 0.08, duration: 0.22, gainPeak: 0.2 * v, attack: 0.006 });
        break;

      case 'crystal':
        // Airy glassy three-note sparkle (C6 -> E6 -> G6)
        scheduleTone(ctx, { type: 'sine', freqStart: 1046.5, startOffset: 0, duration: 0.28, gainPeak: 0.15 * v });
        scheduleTone(ctx, { type: 'sine', freqStart: 1318.51, startOffset: 0.065, duration: 0.3, gainPeak: 0.14 * v });
        scheduleTone(ctx, { type: 'sine', freqStart: 1567.98, startOffset: 0.13, duration: 0.4, gainPeak: 0.16 * v });
        break;

      case 'note':
        // Classic soft single-drop messaging ping (A5 -> E5)
        scheduleTone(ctx, { type: 'sine', freqStart: 880, startOffset: 0, duration: 0.14, gainPeak: 0.2 * v, attack: 0.008 });
        scheduleTone(ctx, { type: 'sine', freqStart: 1174.66, startOffset: 0.07, duration: 0.3, gainPeak: 0.18 * v, attack: 0.01 });
        break;
    }
  } catch {
    // Never crash UI on Web Audio errors
  }
}

export function playSendSound(volume = 0.75): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  if (ctx.state !== 'running') return;

  const v = Math.max(0.05, Math.min(1, volume));
  try {
    scheduleTone(ctx, {
      type: 'sine',
      freqStart: 420,
      freqEnd: 740,
      startOffset: 0,
      duration: 0.085,
      gainPeak: 0.14 * v,
      attack: 0.006,
    });
  } catch {
    // Ignore audio errors
  }
}
