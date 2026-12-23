import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { Check, ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react';
import {
  auth,
  FIREBASE_CONFIGURED,
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  googleProvider,
  MISSING_FIREBASE_ENV_VARS,
} from '../firebase';
import logoUrl from '../assets/verdechat/ic_verdechat_fg.png';
import heroUrl from '../assets/verdechat/img_welcome_hero.jpg';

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

export function AuthScreen({ onSignedInName }: AuthScreenProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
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
      setLoading(false);
    }
  };

  const handleForgot = async () => {
    if (!email.trim()) {
      setError('Enter your email address first to receive a reset link.');
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice('Password reset link sent to your email.');
    } catch (err) {
      setError(formatAuthError(err));
    }
  };

  return (
    <div className="flex min-h-screen w-full bg-white dark:bg-[#0B141A] text-[#111B21] dark:text-[#E9EDEF]">
      {/* Left Brand / Hero Panel */}
      <div className="relative hidden lg:flex lg:w-[54%] flex-col justify-between overflow-hidden bg-[#075E54] p-12 text-white">
        <img
          src={heroUrl}
          alt="VerdeChat messaging showcase"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#052E29]/95 via-[#075E54]/75 to-[#064E46]/80" />

        <div className="relative z-10 flex items-center gap-3">
          <img
            src={logoUrl}
            alt="VerdeChat"
            className="h-10 w-10 rounded-xl bg-white/15 object-contain p-1.5 backdrop-blur-sm"
          />
          <span className="font-display text-xl font-bold tracking-tight whitespace-nowrap">
            VerdeChat
          </span>
        </div>

        <div className="relative z-10 max-w-lg">
          <h1 className="font-display text-[clamp(2.25rem,3.5vw,3.25rem)] font-bold leading-[1.1] tracking-tight text-balance">
            Every chat, update, and call synced on the web.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-emerald-50/90">
            Sign in with the same account you use on VerdeChat Android to pick up every direct
            message, group chat, status story, channel, community, and voice note in real time.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-3 text-sm text-emerald-50/90">
            {[
              'Direct and group chats',
              '24-hour status stories',
              'Public broadcast channels',
              'Polls, media & voice notes',
              'Communities & linked groups',
              'Voice & video call signaling',
            ].map((item) => (
              <div key={item} className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-[#25D366]" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-emerald-100/75">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>Synced securely with Firebase Authentication &amp; Cloud Firestore</span>
        </div>
      </div>

      {/* Right Sign-In Column */}
      <div className="flex w-full lg:w-[46%] flex-col items-center justify-center px-6 py-12 sm:px-12">
        <div className="vc-modal-pop w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img
              src={logoUrl}
              alt="VerdeChat"
              className="h-10 w-10 rounded-xl bg-[#00A884]/10 object-contain p-1.5"
            />
            <span className="font-display text-xl font-bold tracking-tight">VerdeChat</span>
          </div>

          <h2 className="font-display text-2xl font-bold tracking-tight text-[#111B21] dark:text-[#E9EDEF]">
            Sign in to VerdeChat
          </h2>
          <p className="mt-2 text-sm text-[#667781] dark:text-[#8696A0]">
            Continue to access your live conversations across Android and desktop web.
          </p>

          {!FIREBASE_CONFIGURED ? (
            <div className="mt-6 space-y-3 rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-950 dark:text-amber-100">
              <p className="text-sm font-semibold">Connect Firebase Web App Secrets</p>
              <p className="leading-relaxed opacity-90">
                This app targets project <code className="font-mono font-semibold">{FIREBASE_PROJECT_ID}</code>{' '}
                and database <code className="font-mono break-all">{FIRESTORE_DATABASE_ID}</code>.
                Add the Web app values from your Firebase Console in AI Studio Secrets:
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
            <button
              type="button"
              onClick={handleGoogle}
              disabled={loading}
              className="vc-press mt-8 flex w-full items-center justify-center gap-3 rounded-lg bg-[#00A884] px-5 py-3 text-sm font-semibold text-white hover:bg-[#008069] disabled:opacity-60 whitespace-nowrap"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.4-1.5 4.1-5.51 4.1-3.32 0-6.03-2.75-6.03-6.13s2.71-6.13 6.03-6.13c1.89 0 3.16.81 3.88 1.5l2.65-2.55C17 3.04 14.81 2 12.17 2 6.72 2 2.3 6.41 2.3 11.8s4.42 9.8 9.87 9.8c5.7 0 9.48-4 9.48-9.64 0-.65-.07-1.15-.3-1.86z"
                />
              </svg>
              {loading ? 'Signing in…' : 'Continue with Google'}
            </button>
          )}

          {FIREBASE_CONFIGURED && (
            <>
              <div className="my-6 flex items-center gap-3 text-xs text-[#667781] dark:text-[#8696A0]">
                <span className="h-px flex-1 bg-[#E9EDEF] dark:bg-[#222D34]" />
                <span>or</span>
                <span className="h-px flex-1 bg-[#E9EDEF] dark:bg-[#222D34]" />
              </div>

              <button
                type="button"
                onClick={() => setShowEmailForm((v) => !v)}
                className="vc-press flex w-full items-center justify-between rounded-lg border border-[#E9EDEF] dark:border-[#222D34] px-4 py-2.5 text-sm font-medium text-[#111B21] dark:text-[#E9EDEF] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
              >
                <span>Use email and password</span>
                {showEmailForm ? (
                  <ChevronUp className="h-4 w-4 text-[#667781]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#667781]" />
                )}
              </button>
            </>
          )}

          {FIREBASE_CONFIGURED && showEmailForm && (
            <form onSubmit={handleEmailSubmit} className="mt-4 space-y-3">
              {isSignUp && (
                <div>
                  <label className="block text-xs font-medium text-[#667781] dark:text-[#8696A0] mb-1">
                    Display name
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2.5 text-sm outline-none focus:border-[#00A884]"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#667781] dark:text-[#8696A0] mb-1">
                  Email address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2.5 text-sm outline-none focus:border-[#00A884]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#667781] dark:text-[#8696A0] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-lg border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2.5 text-sm outline-none focus:border-[#00A884]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg border border-[#00A884] bg-transparent px-4 py-2.5 text-sm font-semibold text-[#00A884] hover:bg-[#00A884]/10 transition-colors disabled:opacity-60"
              >
                {loading ? 'Please wait…' : isSignUp ? 'Create account' : 'Sign in with email'}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs text-[#667781] dark:text-[#8696A0]">
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp((v) => !v);
                    setError(null);
                    setNotice(null);
                  }}
                  className="hover:text-[#00A884] font-medium"
                >
                  {isSignUp ? 'Already have an account? Sign in' : 'New to VerdeChat? Create account'}
                </button>
                {!isSignUp && (
                  <button
                    type="button"
                    onClick={handleForgot}
                    className="hover:text-[#00A884]"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
            </form>
          )}

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="mt-4 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {notice}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
