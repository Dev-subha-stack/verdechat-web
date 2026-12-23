import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  ShieldCheck,
} from 'lucide-react';
import {
  auth,
  FIREBASE_CONFIGURED,
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  googleProvider,
  MISSING_FIREBASE_ENV_VARS,
} from '../firebase';
import logoUrl from '../assets/verdechat/ic_verdechat_fg.png';
import statusPreviewUrl from '../assets/verdechat/img_status_sunset.jpg';
import heroBackdropUrl from '../assets/images/auth_hero_backdrop_1798025639797.jpg';

interface AuthScreenProps {
  onSignedInName?: (name: string) => void;
}

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const message = err instanceof Error ? err.message : String(err);
  if (code === 'auth/popup-closed-by-user') return 'Sign-in window closed before completing.';
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${host}" is not authorized yet. Add it in Firebase Console → Authentication → Settings → Authorized domains for project ${FIREBASE_PROJECT_ID}.`;
  }
  if (code === 'auth/operation-not-allowed' || message.includes('OPERATION_NOT_ALLOWED')) {
    return 'Email/Password sign-in is disabled for this Firebase project. Use Continue with Google above.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
    return 'Incorrect email or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Switch to Sign in.';
  }
  if (code === 'auth/weak-password') return 'Password must be at least 6 characters.';
  if (code === 'auth/invalid-email') return 'Please enter a valid email address.';
  if (code === 'auth/user-not-found') return 'No account found with that email.';
  if (code === 'auth/network-request-failed') return 'Network error. Please check your connection.';
  return message;
}

function GoogleMark() {
  return (
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.11A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29a7.21 7.21 0 0 1 0-4.58V6.6H1.27a12 12 0 0 0 0 10.8l4.01-3.11z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4.01 3.11c.95-2.84 3.6-4.95 6.72-4.95z"
      />
    </svg>
  );
}

const WAVEFORM_BARS = [8, 14, 20, 12, 22, 16, 10, 18, 24, 15, 11, 17, 9, 13, 21, 14, 10, 7];

export function AuthScreen({ onSignedInName }: AuthScreenProps) {
  const [loadingMethod, setLoadingMethod] = useState<'google' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const isSignUp = mode === 'signup';
  const busy = loadingMethod !== null;

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setLoadingMethod('google');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoadingMethod(null);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoadingMethod('email');
    try {
      if (isSignUp) {
        const cleanName = displayName.trim().slice(0, 80);
        if (cleanName) onSignedInName?.(cleanName);
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
        }
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoadingMethod(null);
    }
  };

  const handleForgot = async () => {
    if (!email.trim()) {
      setError('Enter your email address first to receive a password reset link.');
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice('Password reset link sent. Check your inbox.');
    } catch (err) {
      setError(formatAuthError(err));
    }
  };

  const switchMode = (next: 'signin' | 'signup') => {
    if (next === mode) return;
    setMode(next);
    setError(null);
    setNotice(null);
  };

  return (
    <div className="grid min-h-screen w-full grid-cols-1 lg:grid-cols-12 items-stretch bg-white dark:bg-[#0B141A] text-[#111B21] dark:text-[#E9EDEF]">
      {/* Left Architectural Showcase Column */}
      <section className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between overflow-hidden bg-[#06241F] p-12 xl:p-16 text-white">
        <img
          src={heroBackdropUrl}
          alt="Diffused morning light through emerald fluted architectural glass"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-80"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#041B17]/95 via-[#052620]/68 to-[#041D18]/82"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#041B17]/70 via-transparent to-[#041B17]/35"
          aria-hidden="true"
        />

        {/* Brand Wordmark */}
        <div className="relative z-10 flex items-center gap-3">
          <img
            src={logoUrl}
            alt="VerdeChat"
            className="h-9 w-9 rounded-lg bg-white/12 object-contain p-1.5 backdrop-blur-sm"
          />
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            VerdeChat
          </span>
        </div>

        {/* Hero Statement + Tasteful Product Vignette */}
        <div className="relative z-10 my-10 max-w-xl">
          <h1 className="font-display text-[clamp(2.25rem,3.4vw,3.35rem)] font-bold leading-[1.08] tracking-tight text-balance text-white">
            Stay in every conversation, from phone to desktop.
          </h1>
          <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-emerald-50/85">
            Direct chats, 24-hour status stories, broadcast channels, communities, and calls — kept
            in sync with VerdeChat Android in real time.
          </p>

          {/* Compact Live Conversation & Story Vignette */}
          <div className="mt-10 max-w-[440px] rounded-2xl border border-white/15 bg-[#05211C]/72 p-4 backdrop-blur-md">
            {/* Segmented Status Row */}
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative h-11 w-11 shrink-0 rounded-full p-[2.5px]">
                  <svg
                    viewBox="0 0 44 44"
                    className="absolute inset-0 h-full w-full -rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx="22"
                      cy="22"
                      r="20"
                      fill="none"
                      stroke="#25D366"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeDasharray="58 6 58 6"
                    />
                  </svg>
                  <img
                    src={statusPreviewUrl}
                    alt="Recent status update preview"
                    referrerPolicy="no-referrer"
                    className="h-full w-full rounded-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">Status stories</p>
                  <p className="truncate text-xs text-emerald-100/70">
                    2 updates <span aria-hidden="true">·</span> 24-hour expiry
                  </p>
                </div>
              </div>
              <span className="shrink-0 text-xs font-medium text-emerald-100/65 tabular-nums">
                12m ago
              </span>
            </div>

            {/* Incoming Voice Note + Outgoing Reply */}
            <div className="mt-3.5 space-y-2.5">
              <div className="flex max-w-[85%] items-center gap-2.5 rounded-2xl rounded-tl-sm bg-white/10 px-3 py-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#25D366]/20 text-[#25D366]">
                  <Mic className="h-3.5 w-3.5" />
                </span>
                <div className="flex items-center gap-[3px]" aria-hidden="true">
                  {WAVEFORM_BARS.map((h, i) => (
                    <span
                      key={i}
                      className={`w-[2.5px] rounded-full ${
                        i < 10 ? 'bg-[#25D366]' : 'bg-white/30'
                      }`}
                      style={{ height: `${Math.round(h * 0.72)}px` }}
                    />
                  ))}
                </div>
                <span className="ml-1 shrink-0 text-[11px] font-medium text-emerald-50/75 tabular-nums">
                  0:18
                </span>
              </div>

              <div className="ml-auto flex max-w-[82%] flex-col rounded-2xl rounded-tr-sm bg-[#005C4B] px-3.5 py-2 text-white">
                <p className="text-[13px] leading-snug">
                  Heard it — hopping onto desktop now to send the photos.
                </p>
                <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-emerald-100/75 tabular-nums">
                  <span>4:56 PM</span>
                  <CheckCheck className="h-3.5 w-3.5 text-[#34B7F1]" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Quiet Trust Footer */}
        <div className="relative z-10 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-emerald-100/75">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#25D366]" />
          <span>Firebase Authentication</span>
          <span aria-hidden="true">·</span>
          <span>Cloud Firestore sync</span>
          <span aria-hidden="true">·</span>
          <span>Android &amp; web</span>
        </div>
      </section>

      {/* Right Sign-In Column */}
      <section className="relative flex lg:col-span-6 xl:col-span-5 flex-col justify-between bg-white dark:bg-[#0B141A]">
        {/* Mobile Header Band */}
        <header className="relative flex items-center justify-between overflow-hidden bg-[#06241F] px-6 py-5 text-white lg:hidden">
          <img
            src={heroBackdropUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-45"
          />
          <div className="relative z-10 flex items-center gap-2.5">
            <img
              src={logoUrl}
              alt="VerdeChat"
              className="h-8 w-8 rounded-lg bg-white/15 object-contain p-1"
            />
            <span className="font-display text-base font-bold tracking-tight whitespace-nowrap">
              VerdeChat
            </span>
          </div>
          <span className="relative z-10 text-xs text-emerald-100/80 whitespace-nowrap">
            Web &amp; Android sync
          </span>
        </header>

        {/* Centered Sign-In Form */}
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 sm:px-10">
          <div className="w-full max-w-[380px]">
            <h2 className="font-display text-[28px] font-bold tracking-tight text-[#111B21] dark:text-[#E9EDEF]">
              {isSignUp ? 'Create your account' : 'Sign in to VerdeChat'}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#667781] dark:text-[#8696A0]">
              {isSignUp
                ? 'Start chatting across desktop web and Android with one account.'
                : 'Continue with the same account you use on VerdeChat Android.'}
            </p>

            {!FIREBASE_CONFIGURED ? (
              <div className="mt-8 space-y-3 rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-950 dark:text-amber-100">
                <p className="text-sm font-semibold">Connect Firebase Web App Secrets</p>
                <p className="leading-relaxed opacity-90">
                  This app targets project{' '}
                  <code className="font-mono font-semibold">{FIREBASE_PROJECT_ID}</code> and
                  database <code className="font-mono break-all">{FIRESTORE_DATABASE_ID}</code>. Add
                  the Web app values from your Firebase Console in AI Studio Secrets:
                </p>
                <ul className="space-y-1 font-mono text-[11px]">
                  {MISSING_FIREBASE_ENV_VARS.map((key) => (
                    <li key={key} className="rounded bg-black/5 dark:bg-white/10 px-2 py-1">
                      {key}
                    </li>
                  ))}
                </ul>
                <p className="leading-relaxed opacity-85">
                  Also authorize this site&apos;s hostname in Firebase Console &rarr; Authentication
                  &rarr; Settings &rarr; Authorized domains.
                </p>
              </div>
            ) : (
              <div className="mt-8">
                {/* Primary Google Sign-In */}
                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={busy}
                  className="flex min-h-[44px] w-full items-center justify-center gap-3 rounded-lg border border-[#D1D7DB] dark:border-[#2A3942] bg-white dark:bg-[#111B21] px-4 py-2.5 text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF] transition-colors duration-150 hover:bg-[#F7F8FA] dark:hover:bg-[#182229] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00A884] disabled:opacity-60 whitespace-nowrap"
                >
                  {loadingMethod === 'google' ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#008069]" />
                  ) : (
                    <GoogleMark />
                  )}
                  <span>
                    {loadingMethod === 'google' ? 'Opening Google…' : 'Continue with Google'}
                  </span>
                </button>

                {/* Hairline Divider */}
                <div className="my-6 flex items-center gap-3 text-xs text-[#667781] dark:text-[#8696A0]">
                  <span className="h-px flex-1 bg-[#E9EDEF] dark:bg-[#222D34]" />
                  <span className="whitespace-nowrap">or continue with email</span>
                  <span className="h-px flex-1 bg-[#E9EDEF] dark:bg-[#222D34]" />
                </div>

                {/* Mode Switcher */}
                <div
                  role="tablist"
                  aria-label="Account mode"
                  className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-[#F0F2F5] dark:bg-[#182229] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!isSignUp}
                    onClick={() => switchMode('signin')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                      !isSignUp
                        ? 'bg-white dark:bg-[#222E35] text-[#111B21] dark:text-[#E9EDEF] shadow-sm'
                        : 'text-[#667781] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-[#E9EDEF]'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isSignUp}
                    onClick={() => switchMode('signup')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                      isSignUp
                        ? 'bg-white dark:bg-[#222E35] text-[#111B21] dark:text-[#E9EDEF] shadow-sm'
                        : 'text-[#667781] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-[#E9EDEF]'
                    }`}
                  >
                    Create account
                  </button>
                </div>

                {/* Email & Password Form */}
                <form onSubmit={handleEmailSubmit} className="space-y-4">
                  {isSignUp && (
                    <div>
                      <label
                        htmlFor="vc-auth-name"
                        className="mb-1.5 block text-xs font-medium text-[#3B4A54] dark:text-[#AEBAC1]"
                      >
                        Display name
                      </label>
                      <input
                        id="vc-auth-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your name"
                        className="w-full min-h-[42px] rounded-lg border border-[#D1D7DB] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#111B21] px-3.5 py-2.5 text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#8696A0] outline-none transition-colors duration-150 focus:border-[#00A884] focus:bg-white dark:focus:bg-[#182229]"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="vc-auth-email"
                      className="mb-1.5 block text-xs font-medium text-[#3B4A54] dark:text-[#AEBAC1]"
                    >
                      Email address
                    </label>
                    <input
                      id="vc-auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[42px] rounded-lg border border-[#D1D7DB] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#111B21] px-3.5 py-2.5 text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#8696A0] outline-none transition-colors duration-150 focus:border-[#00A884] focus:bg-white dark:focus:bg-[#182229]"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor="vc-auth-password"
                        className="text-xs font-medium text-[#3B4A54] dark:text-[#AEBAC1]"
                      >
                        Password
                      </label>
                      {!isSignUp && (
                        <button
                          type="button"
                          onClick={handleForgot}
                          className="text-xs font-medium text-[#008069] dark:text-[#25D366] hover:underline whitespace-nowrap"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="vc-auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete={isSignUp ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={isSignUp ? 'At least 6 characters' : 'Enter your password'}
                        className="w-full min-h-[42px] rounded-lg border border-[#D1D7DB] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#111B21] py-2.5 pl-3.5 pr-11 text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#8696A0] outline-none transition-colors duration-150 focus:border-[#00A884] focus:bg-white dark:focus:bg-[#182229]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[#667781] dark:text-[#8696A0] transition-colors hover:bg-black/5 dark:hover:bg-white/10 hover:text-[#111B21] dark:hover:text-[#E9EDEF]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#008069] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#006B58] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00A884] disabled:opacity-60 whitespace-nowrap"
                  >
                    {loadingMethod === 'email' && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {loadingMethod === 'email'
                        ? isSignUp
                          ? 'Creating account…'
                          : 'Signing in…'
                        : isSignUp
                          ? 'Create account'
                          : 'Sign in'}
                    </span>
                  </button>
                </form>

                {/* Inline Status Messages */}
                {error && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs leading-relaxed text-red-700 dark:text-red-300"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
                {notice && (
                  <div
                    role="status"
                    className="mt-4 flex items-start gap-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{notice}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Quiet Footer */}
        <footer className="px-6 py-5 text-center text-xs text-[#667781] dark:text-[#8696A0]">
          <span>Direct &amp; group chats</span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span>Status stories</span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span>Channels &amp; calls</span>
        </footer>
      </section>
    </div>
  );
}
