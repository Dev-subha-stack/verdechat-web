import { useEffect, useState, type FormEvent } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  AlertCircle,
  Bug,
  CheckCircle2,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { db } from '../firebase';
import {
  deleteFeedbackReport,
  isCurrentUserAdmin,
  submitFeedbackReport,
  updateFeedbackReportStatus,
} from '../lib/firestore';
import { formatRelativeTime } from '../lib/media';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
  type FeedbackCategory,
  type FeedbackReport,
  type FeedbackStatus,
} from '../types';
import { ModalShell } from './Modals';

interface FeedbackModalProps {
  myUid: string;
  myName: string;
  initialTab?: 'submit' | 'mine' | 'admin';
  onClose: () => void;
}

const STATUS_BADGE_STYLES: Record<FeedbackStatus, string> = {
  OPEN: 'text-amber-700 dark:text-amber-300 bg-amber-500/12',
  IN_REVIEW: 'text-sky-700 dark:text-sky-300 bg-sky-500/12',
  RESOLVED: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/12',
};

const STATUS_LABELS: Record<FeedbackStatus, string> = {
  OPEN: 'Open',
  IN_REVIEW: 'In Review',
  RESOLVED: 'Resolved',
};

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  BUG: 'Bug Report',
  FEATURE: 'Feature Request',
  FEEDBACK: 'Feedback',
  OTHER: 'Other',
};

export function FeedbackModal({
  myUid,
  myName,
  initialTab = 'submit',
  onClose,
}: FeedbackModalProps) {
  const admin = isCurrentUserAdmin();
  const [tab, setTab] = useState<'submit' | 'mine' | 'admin'>(
    initialTab === 'admin' && !admin ? 'submit' : initialTab,
  );

  // Submit form state
  const [category, setCategory] = useState<FeedbackCategory>('BUG');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  // Lists
  const [myReports, setMyReports] = useState<FeedbackReport[]>([]);
  const [adminReports, setAdminReports] = useState<FeedbackReport[]>([]);
  const [adminFilter, setAdminFilter] = useState<'ALL' | FeedbackStatus>('ALL');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingReportId, setSavingReportId] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'feedback_reports'), where('userId', '==', myUid));
    return onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data({ serverTimestamps: 'estimate' }) as Omit<FeedbackReport, 'id'>),
          }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setMyReports(rows);
      },
      () => {},
    );
  }, [myUid]);

  useEffect(() => {
    if (!admin) return;
    return onSnapshot(
      collection(db, 'feedback_reports'),
      (snap) => {
        const rows = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data({ serverTimestamps: 'estimate' }) as Omit<FeedbackReport, 'id'>),
          }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setAdminReports(rows);
        setNoteDrafts((prev) => {
          const next = { ...prev };
          for (const r of rows) {
            if (next[r.id] === undefined) next[r.id] = r.adminNote || '';
          }
          return next;
        });
      },
      (err) => {
        setAdminError(err.message || 'Could not load feedback inbox.');
      },
    );
  }, [admin]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(false);
    if (!subject.trim() || !message.trim()) {
      setSubmitError('Please enter both a subject and a description.');
      return;
    }
    setSubmitting(true);
    try {
      await submitFeedbackReport({
        category,
        subject,
        message,
        userName: myName,
      });
      setSubject('');
      setMessage('');
      setSubmitSuccess(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminUpdate = async (reportId: string, status: FeedbackStatus) => {
    setSavingReportId(reportId);
    setAdminError(null);
    try {
      await updateFeedbackReportStatus(reportId, status, noteDrafts[reportId] ?? '');
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Failed to update report.');
    } finally {
      setSavingReportId(null);
    }
  };

  const handleAdminDelete = async (reportId: string) => {
    setSavingReportId(reportId);
    setAdminError(null);
    try {
      await deleteFeedbackReport(reportId);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Failed to delete report.');
    } finally {
      setSavingReportId(null);
    }
  };

  const filteredAdmin =
    adminFilter === 'ALL'
      ? adminReports
      : adminReports.filter((r) => r.status === adminFilter);

  const openCount = adminReports.filter((r) => r.status === 'OPEN').length;

  return (
    <ModalShell title="Feedback & bug reports" onClose={onClose} maxWidth="max-w-xl">
      {/* Tab switcher */}
      <div className="mb-4 flex items-center gap-1 rounded-lg bg-[#F0F2F5] dark:bg-[#0B141A] p-1">
        <button
          type="button"
          onClick={() => setTab('submit')}
          className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            tab === 'submit'
              ? 'bg-white dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] shadow-xs'
              : 'text-[#667781] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-[#E9EDEF]'
          }`}
        >
          Send report
        </button>
        <button
          type="button"
          onClick={() => setTab('mine')}
          className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            tab === 'mine'
              ? 'bg-white dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] shadow-xs'
              : 'text-[#667781] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-[#E9EDEF]'
          }`}
        >
          My reports ({myReports.length})
        </button>
        {admin && (
          <button
            type="button"
            onClick={() => setTab('admin')}
            className={`flex-1 inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'admin'
                ? 'bg-white dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] shadow-xs'
                : 'text-[#667781] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-[#E9EDEF]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Inbox ({openCount})
          </button>
        )}
      </div>

      {/* Submit Tab */}
      {tab === 'submit' && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-medium text-[#3B4A54] dark:text-[#AEBAC1]">
              Category
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {FEEDBACK_CATEGORIES.map((cat) => {
                const active = category === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setCategory(cat.value)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[var(--vc-accent)] bg-[var(--vc-chip-bg)]/50 text-[var(--vc-chip-text)]'
                        : 'border-[#E9EDEF] dark:border-[#222D34] text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F7F8FA] dark:hover:bg-[#202C33]'
                    }`}
                  >
                    {cat.value === 'BUG' && <Bug className="h-3.5 w-3.5 shrink-0" />}
                    {cat.value === 'FEATURE' && <Lightbulb className="h-3.5 w-3.5 shrink-0" />}
                    {cat.value === 'FEEDBACK' && <MessageSquareText className="h-3.5 w-3.5 shrink-0" />}
                    <span className="truncate">{cat.label.replace(' Report', '').replace(' Request', '')}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <label
                htmlFor="vc-fb-subject"
                className="font-medium text-[#3B4A54] dark:text-[#AEBAC1]"
              >
                Subject
              </label>
              <span className="text-[#8696A0] tabular-nums">{subject.length}/120</span>
            </div>
            <input
              id="vc-fb-subject"
              type="text"
              required
              maxLength={120}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Short summary of the bug or idea"
              className="w-full rounded-lg border border-[#D1D7DB] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#0B141A] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--vc-accent)]"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <label
                htmlFor="vc-fb-message"
                className="font-medium text-[#3B4A54] dark:text-[#AEBAC1]"
              >
                Details
              </label>
              <span className="text-[#8696A0] tabular-nums">{message.length}/2000</span>
            </div>
            <textarea
              id="vc-fb-message"
              required
              rows={4}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="What happened, or what feature would help?"
              className="w-full resize-none rounded-lg border border-[#D1D7DB] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#0B141A] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--vc-accent)]"
            />
          </div>

          {submitError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {submitSuccess && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Thanks! Your report was sent and saved in My reports.</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
            style={{ backgroundColor: 'var(--vc-accent)' }}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span>{submitting ? 'Sending…' : 'Submit report'}</span>
          </button>
        </form>
      )}

      {/* My Reports Tab */}
      {tab === 'mine' && (
        <div className="vc-scroll max-h-[55vh] space-y-3 overflow-y-auto pr-1">
          {myReports.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#667781] dark:text-[#8696A0]">
              You haven&apos;t submitted any feedback or bug reports yet.
            </p>
          ) : (
            myReports.map((r) => (
              <div
                key={r.id}
                className="space-y-2 rounded-xl border border-[#E9EDEF] dark:border-[#222D34] bg-[#F7F8FA]/60 dark:bg-[#0B141A]/50 p-3.5 text-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.subject}</p>
                    <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                      {CATEGORY_LABELS[r.category] || r.category} · {formatRelativeTime(r.createdAt)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${STATUS_BADGE_STYLES[r.status] || STATUS_BADGE_STYLES.OPEN}`}
                  >
                    {STATUS_LABELS[r.status] || r.status}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#3B4A54] dark:text-[#AEBAC1]">
                  {r.message}
                </p>
                {r.adminNote && (
                  <div className="rounded-lg bg-[var(--vc-chip-bg)]/45 px-3 py-2 text-xs text-[#111B21] dark:text-[#E9EDEF]">
                    <p className="font-semibold" style={{ color: 'var(--vc-accent)' }}>
                      Reply from VerdeChat team
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap">{r.adminNote}</p>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Admin Inbox Tab */}
      {tab === 'admin' && admin && (
        <div className="space-y-3">
          <div className="vc-no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
            {(['ALL', 'OPEN', 'IN_REVIEW', 'RESOLVED'] as const).map((st) => {
              const active = adminFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setAdminFilter(st)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[var(--vc-chip-bg)] text-[var(--vc-chip-text)]'
                      : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#667781] dark:text-[#8696A0]'
                  }`}
                >
                  {st === 'ALL' ? `All (${adminReports.length})` : STATUS_LABELS[st]}
                </button>
              );
            })}
          </div>

          {adminError && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {adminError}
            </p>
          )}

          <div className="vc-scroll max-h-[50vh] space-y-3 overflow-y-auto pr-1">
            {filteredAdmin.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#667781] dark:text-[#8696A0]">
                No reports match this filter.
              </p>
            ) : (
              filteredAdmin.map((r) => {
                const saving = savingReportId === r.id;
                return (
                  <div
                    key={r.id}
                    className="space-y-2.5 rounded-xl border border-[#E9EDEF] dark:border-[#222D34] p-3.5 text-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{r.subject}</p>
                        <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                          {r.userName}
                          {r.userEmail ? ` (${r.userEmail})` : ''} ·{' '}
                          {CATEGORY_LABELS[r.category] || r.category} ·{' '}
                          {formatRelativeTime(r.createdAt)}
                        </p>
                        {(r.appVersion || r.deviceInfo) && (
                          <p className="text-[11px] text-[#8696A0]">
                            {[r.appVersion, r.deviceInfo].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleAdminDelete(r.id)}
                        className="rounded-md p-1.5 text-red-500 hover:bg-red-500/10 disabled:opacity-40"
                        title="Delete report"
                        aria-label="Delete report"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#3B4A54] dark:text-[#AEBAC1]">
                      {r.message}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {FEEDBACK_STATUSES.map((st) => (
                        <button
                          key={st.value}
                          type="button"
                          disabled={saving}
                          onClick={() => void handleAdminUpdate(r.id, st.value)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            r.status === st.value
                              ? STATUS_BADGE_STYLES[st.value]
                              : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#667781] dark:text-[#8696A0] hover:opacity-80'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={1000}
                        value={noteDrafts[r.id] ?? ''}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        placeholder="Optional reply note for the user…"
                        className="flex-1 rounded-lg border border-[#E9EDEF] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#0B141A] px-3 py-1.5 text-xs outline-none focus:border-[var(--vc-accent)]"
                      />
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleAdminUpdate(r.id, r.status)}
                        className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                        style={{ backgroundColor: 'var(--vc-accent)' }}
                      >
                        {saving ? 'Saving…' : 'Save note'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </ModalShell>
  );
}
