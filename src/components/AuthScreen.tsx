import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Smartphone } from 'lucide-react';
import {
  auth,
  FIREBASE_CONFIGURED,
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  googleProvider,
  MISSING_FIREBASE_ENV_VARS,
} from '../firebase';
import { ANDROID_APP_DOWNLOAD_URL } from '../lib/constants';
import logoUrl from '../assets/verdechat/ic_verdechat_fg.png';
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
    <div className="flex min-h-screen w-full items-center justify-center bg-[#F3F6F5] dark:bg-[#0B141A] p-4 sm:p-8 text-[#111B21] dark:text-[#E9EDEF]">
      {/* Unified Framed Sign-In Sheet */}
      <div className="grid w-full max-w-[980px] grid-cols-1 lg:grid-cols-12 items-stretch overflow-hidden rounded-2xl border border-[#E2E8E5] dark:border-[#1E2A30] bg-white dark:bg-[#111B21] shadow-[0_24px_60px_-24px_rgba(6,36,31,0.18)] dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.65)] lg:min-h-[610px]">
        {/* Left Visual Column — Clean, Uncluttered Photography */}
        <section className="relative hidden lg:flex lg:col-span-6 flex-col justify-between overflow-hidden bg-[#06241F] p-10 text-white">
          <img
            src={heroBackdropUrl}
            alt="Morning light through emerald fluted architectural glass"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#041A16]/90 via-[#05231D]/30 to-[#041A16]/45"
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center gap-2.5">
            <img
              src={logoUrl}
              alt="VerdeChat"
              className="h-8 w-8 rounded-lg bg-white/15 object-contain p-1 backdrop-blur-sm"
            />
            <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
              VerdeChat
            </span>
          </div>

          <div className="relative z-10 max-w-sm">
            <h1 className="font-display text-[32px] font-bold leading-[1.12] tracking-tight text-balance text-white">
              Messaging built for focus and speed.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-emerald-50/85">
              Direct chats, 24-hour status stories, large media sharing, channels, and calls —
              synced live with VerdeChat Android.
            </p>
            <p className="mt-5 text-xs font-medium text-emerald-100/70">
              Firebase Auth <span className="mx-1.5" aria-hidden="true">·</span> Cloud Firestore{' '}
              <span className="mx-1.5" aria-hidden="true">·</span> Android &amp; web
            </p>
          </div>
        </section>

        {/* Right Form Column */}
        <section className="flex lg:col-span-6 flex-col justify-center px-7 py-10 sm:px-12 sm:py-12">
          {/* Mobile Brand Lockup */}
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <img
              src={logoUrl}
              alt="VerdeChat"
              className="h-8 w-8 rounded-lg bg-[#06241F] object-contain p-1"
            />
            <span className="font-display text-lg font-bold tracking-tight">VerdeChat</span>
          </div>

          <div className="mx-auto w-full max-w-[340px]">
            <h2 className="font-display text-[26px] font-bold tracking-tight text-[#111B21] dark:text-[#E9EDEF]">
              {isSignUp ? 'Create account' : 'Welcome back'}
            </h2>
            <p className="mt-1.5 text-sm text-[#667781] dark:text-[#8696A0]">
              {isSignUp
                ? 'Use one account across web and Android.'
                : 'Sign in to continue to your conversations.'}
            </p>

            {!FIREBASE_CONFIGURED ? (
              <div className="mt-7 space-y-3 rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-950 dark:text-amber-100">
                <p className="text-sm font-semibold">Connect Firebase Web App Secrets</p>
                <p className="leading-relaxed opacity-90">
                  Target project:{' '}
                  <code className="font-mono font-semibold">{FIREBASE_PROJECT_ID}</code> · Database:{' '}
                  <code className="font-mono break-all">{FIRESTORE_DATABASE_ID}</code>
                </p>
                <ul className="space-y-1 font-mono text-[11px]">
                  {MISSING_FIREBASE_ENV_VARS.map((key) => (
                    <li key={key} className="rounded bg-black/5 dark:bg-white/10 px-2 py-1">
                      {key}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="mt-7">
                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={busy}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg border border-[#D1D7DB] dark:border-[#2A3942] bg-white dark:bg-[#182229] px-4 py-2.5 text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF] transition-colors duration-150 hover:bg-[#F7F8FA] dark:hover:bg-[#202C33] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00A884] disabled:opacity-60 whitespace-nowrap"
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

                <div className="my-5 flex items-center gap-3 text-xs text-[#8696A0]">
                  <span className="h-px flex-1 bg-[#E9EDEF] dark:bg-[#222D34]" />
                  <span>or</span>
                  <span className="h-px flex-1 bg-[#E9EDEF] dark:bg-[#222D34]" />
                </div>

                {/* Segmented Mode Switch */}
                <div
                  role="tablist"
                  aria-label="Account mode"
                  className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-[#F0F2F5] dark:bg-[#0B141A] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!isSignUp}
                    onClick={() => switchMode('signin')}
                    className={`rounded-md py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                      !isSignUp
                        ? 'bg-white dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] shadow-xs'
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
                    className={`rounded-md py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                      isSignUp
                        ? 'bg-white dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] shadow-xs'
                        : 'text-[#667781] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-[#E9EDEF]'
                    }`}
                  >
                    Create account
                  </button>
                </div>

                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  {isSignUp && (
                    <div>
                      <label
                        htmlFor="vc-auth-name"
                        className="mb-1 block text-xs font-medium text-[#3B4A54] dark:text-[#AEBAC1]"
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
                        className="w-full min-h-[42px] rounded-lg border border-[#D1D7DB] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#0B141A] px-3.5 py-2 text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#8696A0] outline-none transition-colors focus:border-[#008069] focus:bg-white dark:focus:bg-[#182229]"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="vc-auth-email"
                      className="mb-1 block text-xs font-medium text-[#3B4A54] dark:text-[#AEBAC1]"
                    >
                      Email
                    </label>
                    <input
                      id="vc-auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[42px] rounded-lg border border-[#D1D7DB] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#0B141A] px-3.5 py-2 text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#8696A0] outline-none transition-colors focus:border-[#008069] focus:bg-white dark:focus:bg-[#182229]"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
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
                          Forgot?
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
                        placeholder={isSignUp ? 'At least 6 characters' : 'Enter password'}
                        className="w-full min-h-[42px] rounded-lg border border-[#D1D7DB] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#0B141A] py-2 pl-3.5 pr-10 text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#8696A0] outline-none transition-colors focus:border-[#008069] focus:bg-white dark:focus:bg-[#182229]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[#667781] dark:text-[#8696A0] transition-colors hover:text-[#111B21] dark:hover:text-[#E9EDEF]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="mt-1 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#008069] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#006B58] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00A884] disabled:opacity-60 whitespace-nowrap"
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

                {error && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs leading-relaxed text-red-700 dark:text-red-300"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
                {notice && (
                  <div
                    role="status"
                    className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200"
                  >
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{notice}</span>
                  </div>
                )}
              </div>
            )}

            <div className="mt-7 border-t border-[#E9EDEF] dark:border-[#222D34] pt-5">
              <a
                href={ANDROID_APP_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium text-[#54656F] dark:text-[#AEBAC1] transition-colors hover:bg-[#F7F8FA] dark:hover:bg-[#182229] hover:text-[#008069] dark:hover:text-[#25D366]"
              >
                <Smartphone className="h-3.5 w-3.5 shrink-0" />
                <span>Get VerdeChat for Android</span>
              </a>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
