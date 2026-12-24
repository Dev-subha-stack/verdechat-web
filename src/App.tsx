import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CircleDot,
  MessageSquare,
  Phone,
  Settings,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { ANDROID_APP_DOWNLOAD_URL } from './lib/constants';
import logoUrl from './assets/verdechat/ic_verdechat_fg.png';
import heroUrl from './assets/verdechat/img_welcome_hero.jpg';
import { AppLockOverlay } from './components/AppLockOverlay';
import { Avatar } from './components/Avatar';
import { AuthScreen } from './components/AuthScreen';
import { ActiveCallOverlay, CallsView } from './components/CallsView';
import { ChatInfoDrawer } from './components/ChatInfoDrawer';
import { ChatsSidebar } from './components/ChatsSidebar';
import { ChatView } from './components/ChatView';
import { CommunitiesView } from './components/CommunitiesView';
import { FeedbackModal } from './components/FeedbackModal';
import { LockedChatsDialog } from './components/LockedChatsDialog';
import {
  CustomListModal,
  ForwardModal,
  LocationModal,
  NewChatModal,
  NewGroupModal,
  PollModal,
  ScheduleMessageModal,
  SplitBillModal,
} from './components/Modals';
import { PhotoViewerModal, type PhotoViewerItem } from './components/PhotoViewerModal';
import { SettingsModal } from './components/SettingsModal';
import { StarredMessagesModal, type StarredEntry } from './components/StarredMessagesModal';
import { ThemeStudioModal } from './components/ThemeStudioModal';
import { UpdatesView } from './components/UpdatesView';
import {
  auth,
  db,
  FIREBASE_CONFIGURED,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './firebase';
import {
  addGroupMembers,
  createCallSession,
  createChannel,
  createCommunity,
  createGroupChat,
  deleteChatList,
  deleteCommunity,
  deleteGroup,
  deleteMessageForEveryone,
  deleteMessageForMe,
  deleteScheduledMessage,
  deleteStatus,
  editMessage,
  ensureUserInitialized,
  exitGroup,
  isCurrentUserAdmin,
  logCall,
  lookupUserById,
  makeCallSessionId,
  markChatAsRead,
  markChatAsUnread,
  markMessageRead,
  markStatusViewed,
  openOrCreateDirectChat,
  pinMessageToChat,
  postStatus,
  postToChannel,
  purgeExpiredOwnStatuses,
  recordStickerUsed,
  removeGroupMember,
  saveChatList,
  saveScheduledMessage,
  sendChunkedMediaMessage,
  sendMessage,
  setDisappearingTimer,
  setOnlineStatus,
  toggleBlockedUser,
  toggleChannelPostReaction,
  toggleChatFlag,
  toggleFollowChannel,
  toggleGroupAdmin,
  toggleReaction,
  toggleSplitBillPaid,
  toggleStarMessage,
  toggleStatusReaction,
  toggleStickerFavorite,
  updateCallSessionStatus,
  updateCommunity,
  updateGroupInfo,
  updateGroupPermissions,
  updateProfileAndSettings,
  updateTypingStatus,
  votePoll,
} from './lib/firestore';
import {
  loadAppLockPinHash,
  loadChatWallpapers,
  loadCustomWallpaper,
  loadHideLockedChats,
  loadLockedChatIds,
  loadSecretCodeHash,
  loadWallpaperDim,
  saveAppLockPinHash,
  saveChatWallpapers,
  saveCustomWallpaper,
  saveHideLockedChats,
  saveLockedChatIds,
  saveSecretCodeHash,
  saveWallpaperDim,
} from './lib/security';
import {
  loadSoundPrefs,
  playNotificationSound,
  playSendSound,
  saveSoundPrefs,
  unlockAudio,
  type SoundPreferences,
} from './lib/sounds';
import { describeMediaError, WebRtcCallController } from './lib/webrtc';
import type {
  CallLog,
  CallSession,
  CallType,
  Channel,
  ChatMessage,
  ChatThread,
  Community,
  CustomChatList,
  MessageSearchHit,
  SavedSticker,
  ScheduledMessageItem,
  StatusUpdate,
  UserPrivate,
  UserPublic,
} from './types';
import { getAccentPalette, isChatUnread, isStatusExpiredAt, resolveChatDisplayName } from './types';

type TabKey = 'chats' | 'updates' | 'communities' | 'calls';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserPrivate | null>(null);
  const [publicUsers, setPublicUsers] = useState<UserPublic[]>([]);
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [chatsLoading, setChatsLoading] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [statuses, setStatuses] = useState<StatusUpdate[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [callLogs, setCallLogs] = useState<CallLog[]>([]);
  const [chatLists, setChatLists] = useState<CustomChatList[]>([]);
  const [scheduledMessages, setScheduledMessages] = useState<ScheduledMessageItem[]>([]);
  const [savedStickers, setSavedStickers] = useState<SavedSticker[]>([]);
  const [callSessions, setCallSessions] = useState<CallSession[]>([]);

  const [tab, setTab] = useState<TabKey>('chats');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [pendingChat, setPendingChat] = useState<ChatThread | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [showThemeStudio, setShowThemeStudio] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [showNewList, setShowNewList] = useState(false);
  const [showPoll, setShowPoll] = useState(false);
  const [showLocation, setShowLocation] = useState(false);
  const [showSplitBill, setShowSplitBill] = useState(false);
  const [showStarred, setShowStarred] = useState(false);
  const [showLockSettings, setShowLockSettings] = useState(false);
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [scheduleDraft, setScheduleDraft] = useState<string | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<ChatMessage | null>(null);
  const [photoViewerState, setPhotoViewerState] = useState<{
    items: PhotoViewerItem[];
    initialIndex: number;
  } | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [customWallpaperUrl, setCustomWallpaperUrl] = useState<string | null>(() => loadCustomWallpaper());
  const [chatWallpapers, setChatWallpapers] = useState<Record<string, string>>(() => loadChatWallpapers());
  const [wallpaperDim, setWallpaperDim] = useState<number>(() => loadWallpaperDim());
  const [lockedChatIds, setLockedChatIds] = useState<string[]>(() => loadLockedChatIds());
  const [hideLockedChats, setHideLockedChats] = useState<boolean>(() => loadHideLockedChats());
  const [secretCodeHash, setSecretCodeHash] = useState<string | null>(() => loadSecretCodeHash());
  const [appLockPinHash, setAppLockPinHash] = useState<string | null>(() => loadAppLockPinHash());
  const [isAppUnlocked, setIsAppUnlocked] = useState<boolean>(() => !loadAppLockPinHash());
  const [cachedMessagesByChat, setCachedMessagesByChat] = useState<Record<string, ChatMessage[]>>({});
  const [sidebarSearchQuery, setSidebarSearchQuery] = useState('');
  const [messageSearching, setMessageSearching] = useState(false);
  const fetchedChatsRef = useRef<Set<string>>(new Set());
  const [soundPrefs, setSoundPrefs] = useState<SoundPreferences>(() => loadSoundPrefs());
  const soundPrefsRef = useRef<SoundPreferences>(soundPrefs);
  soundPrefsRef.current = soundPrefs;
  const activeChatIdRef = useRef<string | null>(activeChatId);
  activeChatIdRef.current = activeChatId;
  const blockedUidsRef = useRef<string[]>([]);
  blockedUidsRef.current = profile?.blockedUids || [];
  const chatsInitializedRef = useRef(false);
  const lastChatMetaRef = useRef<
    Map<string, { updatedAtMs: number; lastMessageText: string; lastMessageSenderId: string }>
  >(new Map());
  const handleUpdateSoundPrefs = useCallback((next: SoundPreferences) => {
    setSoundPrefs(next);
    saveSoundPrefs(next);
  }, []);
  const [manualUnreadIds, setManualUnreadIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('verdechat_manual_unread');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const saveManualUnread = useCallback((next: string[]) => {
    setManualUnreadIds(next);
    try {
      localStorage.setItem('verdechat_manual_unread', JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleToggleLockChat = useCallback((chatId: string) => {
    setLockedChatIds((prev) => {
      const next = prev.includes(chatId) ? prev.filter((id) => id !== chatId) : [...prev, chatId];
      saveLockedChatIds(next);
      return next;
    });
  }, []);

  // WebRTC state
  const rtcRef = useRef<WebRtcCallController | null>(null);
  const [activeCallSessionId, setActiveCallSessionId] = useState<string | null>(null);
  const [activeCallSessionDoc, setActiveCallSessionDoc] = useState<CallSession | null>(null);
  const [callStatusNote, setCallStatusNote] = useState<string | null>(null);
  const [callError, setCallError] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [callMuted, setCallMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [callDurationSec, setCallDurationSec] = useState(0);
  const callTimerRef = useRef<number | null>(null);
  const callErrorTimerRef = useRef<number | null>(null);
  const callAttemptRef = useRef(0);
  const pendingSignUpNameRef = useRef<string | undefined>(undefined);
  const appliedAnswerRef = useRef<string | null>(null);

  const showCallError = useCallback((msg: string) => {
    setCallError(msg);
    if (callErrorTimerRef.current) window.clearTimeout(callErrorTimerRef.current);
    callErrorTimerRef.current = window.setTimeout(() => {
      setCallError(null);
      callErrorTimerRef.current = null;
    }, 7000);
  }, []);

  const uid = user?.uid || '';
  const myName = profile?.displayName || user?.displayName || 'VerdeChat User';
  const myPublicProfile = useMemo(
    () => publicUsers.find((u) => u.userId === uid) || null,
    [publicUsers, uid],
  );

  // Merge discoverable users_public profiles with any known chat participants
  const directoryUsers = useMemo(() => {
    const byId = new Map<string, UserPublic>();
    for (const u of publicUsers) {
      byId.set(u.userId, u);
    }
    for (const c of chats) {
      for (const memberUid of c.memberUids || []) {
        if (!memberUid || byId.has(memberUid)) continue;
        const name = c.memberNames?.[memberUid] || (c.chatType === 'DIRECT' ? c.title : '');
        byId.set(memberUid, {
          id: memberUid,
          userId: memberUid,
          displayName: name || 'VerdeChat User',
          about: 'From your chats',
          discoverable: true,
          online: false,
          createdAt: c.createdAt ?? null,
          updatedAt: c.updatedAt ?? null,
        });
      }
    }
    return Array.from(byId.values()).sort((a, b) =>
      (a.displayName || '').localeCompare(b.displayName || ''),
    );
  }, [publicUsers, chats]);

  // Theme & Accent synchronization
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : false,
  );
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (ev: MediaQueryListEvent) => setSystemDark(ev.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  const isDark =
    profile?.themeMode === 'DARK'
      ? true
      : profile?.themeMode === 'LIGHT'
        ? false
        : systemDark;

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');

    const palette = getAccentPalette(profile?.accentColorId || 'emerald');
    root.style.setProperty('--vc-accent', palette.primary);
    root.style.setProperty('--vc-accent-dark', palette.darkPrimary);
    root.style.setProperty('--vc-accent-deep', palette.deepPrimary);
    root.style.setProperty('--vc-outgoing-bg', isDark ? palette.darkOutgoingBubble : palette.lightOutgoingBubble);
    root.style.setProperty('--vc-outgoing-text', isDark ? '#E9EDEF' : '#111B21');
    root.style.setProperty('--vc-chip-bg', isDark ? palette.chipBgDark : palette.chipBgLight);
    root.style.setProperty('--vc-chip-text', isDark ? palette.chipTextDark : palette.chipTextLight);
  }, [isDark, profile?.accentColorId]);

  // Boot testConnection & auth subscription
  useEffect(() => {
    if (!FIREBASE_CONFIGURED || !auth) {
      setAuthReady(true);
      return;
    }
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setInitError(null);
        try {
          await ensureUserInitialized(nextUser, pendingSignUpNameRef.current);
          pendingSignUpNameRef.current = undefined;
        } catch (err) {
          setInitError(err instanceof Error ? err.message : 'Failed to initialize profile.');
        }
      } else {
        setProfile(null);
        setPublicUsers([]);
        setChats([]);
        setMessages([]);
        setStatuses([]);
        setChannels([]);
        setCommunities([]);
        setCallLogs([]);
        setChatLists([]);
        setCallSessions([]);
        setActiveChatId(null);
        setPendingChat(null);
        setChatsLoading(true);
      }
    });
    return unsub;
  }, []);

  // Online presence updates
  useEffect(() => {
    if (!authReady || !uid) return;
    const onVis = () => void setOnlineStatus(!document.hidden);
    const onUnload = () => void setOnlineStatus(false);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [authReady, uid]);

  // Unlock Web Audio on first user gesture so incoming message sounds can play immediately
  useEffect(() => {
    const onGesture = () => unlockAudio();
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture, { passive: true });
    window.addEventListener('touchstart', onGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
      window.removeEventListener('touchstart', onGesture);
    };
  }, []);

  // Primary Firestore subscriptions gated on authReady && uid
  useEffect(() => {
    if (!authReady || !uid) return;
    setChatsLoading(true);

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile({ id: snap.id, ...(snap.data() as Omit<UserPrivate, 'id'>) });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`),
    );

    const unsubUsers = onSnapshot(
      query(collection(db, 'users_public'), where('discoverable', '==', true), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const raw = d.data() as Partial<Omit<UserPublic, 'id'>>;
            return {
              id: d.id,
              userId: (typeof raw.userId === 'string' && raw.userId.trim()) ? raw.userId : d.id,
              displayName:
                typeof raw.displayName === 'string' && raw.displayName.trim()
                  ? raw.displayName
                  : 'VerdeChat User',
              about: typeof raw.about === 'string' ? raw.about : '',
              photoUrl: typeof raw.photoUrl === 'string' ? raw.photoUrl : undefined,
              discoverable: Boolean(raw.discoverable),
              online: Boolean(raw.online),
              showOnline: raw.showOnline !== false,
              showLastSeen: raw.showLastSeen !== false,
              createdAt: raw.createdAt ?? null,
              updatedAt: raw.updatedAt ?? null,
            } as UserPublic;
          })
          .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
        setPublicUsers(list);
      },
      (err) => {
        setInitError(
          `Could not load VerdeChat users: ${err instanceof Error ? err.message : String(err)}`,
        );
        handleFirestoreError(err, OperationType.LIST, 'users_public');
      },
    );

    const unsubChats = onSnapshot(
      query(collection(db, 'chats'), where('memberUids', 'array-contains', uid), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data({ serverTimestamps: 'estimate' }) as Omit<ChatThread, 'id'>),
          }))
          .sort((a, b) => {
            const aPin = (a.pinnedBy || []).includes(uid) ? 1 : 0;
            const bPin = (b.pinnedBy || []).includes(uid) ? 1 : 0;
            if (aPin !== bPin) return bPin - aPin;
            return (
              (b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0) -
              (a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0)
            );
          });
        const nextMeta = new Map<
          string,
          { updatedAtMs: number; lastMessageText: string; lastMessageSenderId: string }
        >();
        let shouldChime = false;
        let onlyInActiveVisibleChat = true;

        for (const c of list) {
          const updatedAtMs = c.updatedAt?.toMillis?.() || c.createdAt?.toMillis?.() || 0;
          const lastMessageText = c.lastMessageText || '';
          const lastMessageSenderId = c.lastMessageSenderId || '';
          nextMeta.set(c.id, { updatedAtMs, lastMessageText, lastMessageSenderId });

          if (!chatsInitializedRef.current) continue;
          const prev = lastChatMetaRef.current.get(c.id);
          const isNewMessage = prev
            ? updatedAtMs > prev.updatedAtMs &&
              (lastMessageText !== prev.lastMessageText ||
                lastMessageSenderId !== prev.lastMessageSenderId ||
                updatedAtMs - prev.updatedAtMs > 500)
            : Boolean(lastMessageSenderId);

          if (!isNewMessage) continue;
          if (!lastMessageSenderId || lastMessageSenderId === uid) continue;
          if (c.lastMessageType === 'SYSTEM') continue;
          if ((c.mutedBy || []).includes(uid)) continue;
          if (blockedUidsRef.current.includes(lastMessageSenderId)) continue;

          shouldChime = true;
          const viewingThisChat =
            activeChatIdRef.current === c.id && document.visibilityState === 'visible';
          if (!viewingThisChat) onlyInActiveVisibleChat = false;
        }

        lastChatMetaRef.current = nextMeta;
        chatsInitializedRef.current = true;

        if (shouldChime && soundPrefsRef.current.enabled) {
          playNotificationSound(soundPrefsRef.current.tone, soundPrefsRef.current.volume, {
            scale: onlyInActiveVisibleChat ? 0.65 : 1,
          });
        }

        setChats(list);
        setChatsLoading(false);
      },
      (err) => {
        setChatsLoading(false);
        setInitError(
          `Could not load chats: ${err instanceof Error ? err.message : String(err)}`,
        );
        handleFirestoreError(err, OperationType.LIST, 'chats');
      },
    );

    const statusBuckets: Record<'pub' | 'mine' | 'shared', StatusUpdate[]> = {
      pub: [],
      mine: [],
      shared: [],
    };
    const emitMergedStatuses = () => {
      const nowMs = Date.now();
      if (statusBuckets.mine.some((s) => isStatusExpiredAt(s, nowMs))) {
        void purgeExpiredOwnStatuses(statusBuckets.mine);
      }
      const byId = new Map<string, StatusUpdate>();
      for (const bucket of [statusBuckets.pub, statusBuckets.mine, statusBuckets.shared]) {
        for (const s of bucket) byId.set(s.id, s);
      }
      const merged = Array.from(byId.values())
        .filter((s) => !isStatusExpiredAt(s, nowMs))
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      setStatuses(merged);
    };
    const mapStatusSnap = (snap: { docs: Array<{ id: string; data: (opts?: { serverTimestamps?: 'estimate' }) => unknown }> }) =>
      snap.docs.map((d) => ({
        id: d.id,
        ...(d.data({ serverTimestamps: 'estimate' }) as Omit<StatusUpdate, 'id'>),
      }));

    const unsubStatusesPublic = onSnapshot(
      query(collection(db, 'statuses'), where('visibility', '==', 'PUBLIC'), limit(60)),
      (snap) => {
        statusBuckets.pub = mapStatusSnap(snap);
        emitMergedStatuses();
      },
      () => {},
    );
    const unsubStatusesMine = onSnapshot(
      query(collection(db, 'statuses'), where('authorId', '==', uid), limit(30)),
      (snap) => {
        statusBuckets.mine = mapStatusSnap(snap);
        emitMergedStatuses();
      },
      () => {},
    );
    const unsubStatusesShared = onSnapshot(
      query(collection(db, 'statuses'), where('allowedUids', 'array-contains', uid), limit(40)),
      (snap) => {
        statusBuckets.shared = mapStatusSnap(snap);
        emitMergedStatuses();
      },
      () => {},
    );
    const unsubStatuses = () => {
      unsubStatusesPublic();
      unsubStatusesMine();
      unsubStatusesShared();
    };

    const unsubChannels = onSnapshot(
      query(collection(db, 'channels'), where('visibility', '==', 'PUBLIC'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data({ serverTimestamps: 'estimate' }) as Omit<Channel, 'id'>),
          }))
          .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
        setChannels(list);
      },
      () => {},
    );

    const unsubCommunities = onSnapshot(
      query(collection(db, 'communities'), where('memberUids', 'array-contains', uid), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data({ serverTimestamps: 'estimate' }) as Omit<Community, 'id'>),
          }))
          .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
        setCommunities(list);
      },
      () => {},
    );

    const unsubCalls = onSnapshot(
      query(collection(db, 'users', uid, 'calls'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data({ serverTimestamps: 'estimate' }) as Omit<CallLog, 'id'>),
          }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setCallLogs(list);
      },
      () => {},
    );

    const unsubLists = onSnapshot(
      query(collection(db, 'users', uid, 'chat_lists'), limit(30)),
      (snap) => {
        setChatLists(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomChatList, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubScheduled = onSnapshot(
      query(collection(db, 'users', uid, 'scheduled_messages'), limit(30)),
      (snap) => {
        setScheduledMessages(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ScheduledMessageItem, 'id'>) }))
            .sort((a, b) => a.sendAtMillis - b.sendAtMillis),
        );
      },
      () => {},
    );

    const unsubSavedStickers = onSnapshot(
      query(collection(db, 'users', uid, 'saved_stickers'), limit(80)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data({ serverTimestamps: 'estimate' }) as Omit<SavedSticker, 'id'>),
          }))
          .sort((a, b) => (b.lastUsedMillis || 0) - (a.lastUsedMillis || 0))
          .slice(0, 80);
        setSavedStickers(list);
      },
      () => {},
    );

    const unsubCallSessions = onSnapshot(
      query(collection(db, 'call_sessions'), where('memberUids', 'array-contains', uid), limit(50)),
      (snap) => {
        setCallSessions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CallSession, 'id'>) })),
        );
      },
      () => {},
    );

    return () => {
      unsubProfile();
      unsubUsers();
      unsubChats();
      unsubStatuses();
      unsubChannels();
      unsubCommunities();
      unsubCalls();
      unsubLists();
      unsubScheduled();
      unsubSavedStickers();
      unsubCallSessions();
      chatsInitializedRef.current = false;
      lastChatMetaRef.current = new Map();
    };
  }, [authReady, uid]);

  // Active chat messages subscription
  useEffect(() => {
    if (!authReady || !uid || !activeChatId) {
      setMessages([]);
      return;
    }
    const q = query(
      collection(db, 'chats', activeChatId, 'messages'),
      where('memberUids', 'array-contains', uid),
      limit(150),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data({ serverTimestamps: 'estimate' }) as Omit<ChatMessage, 'id'>),
          }))
          .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
        setMessages(list);
        setCachedMessagesByChat((prev) => ({ ...prev, [activeChatId]: list }));
        fetchedChatsRef.current.add(activeChatId);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `chats/${activeChatId}/messages`),
    );
    return unsub;
  }, [authReady, uid, activeChatId]);

  // Lazily fetch & cache unlocked chat messages for global search and starred viewer
  const fetchMissingChatMessages = useCallback(async () => {
    if (!authReady || !uid) return;
    const toFetch = chats
      .filter((c) => !lockedChatIds.includes(c.id) && !fetchedChatsRef.current.has(c.id))
      .slice(0, 12);
    if (toFetch.length === 0) return;
    setMessageSearching(true);
    try {
      const results = await Promise.all(
        toFetch.map(async (c) => {
          fetchedChatsRef.current.add(c.id);
          try {
            const snap = await getDocs(
              query(
                collection(db, 'chats', c.id, 'messages'),
                where('memberUids', 'array-contains', uid),
                limit(50),
              ),
            );
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
              .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
            return { chatId: c.id, list };
          } catch {
            return { chatId: c.id, list: [] as ChatMessage[] };
          }
        }),
      );
      setCachedMessagesByChat((prev) => {
        const next = { ...prev };
        for (const r of results) next[r.chatId] = r.list;
        return next;
      });
    } finally {
      setMessageSearching(false);
    }
  }, [authReady, uid, chats, lockedChatIds]);

  useEffect(() => {
    if (sidebarSearchQuery.trim().length < 2) return;
    const timer = window.setTimeout(() => {
      void fetchMissingChatMessages();
    }, 400);
    return () => window.clearTimeout(timer);
  }, [sidebarSearchQuery, fetchMissingChatMessages]);

  useEffect(() => {
    if (showStarred) {
      void fetchMissingChatMessages();
    }
  }, [showStarred, fetchMissingChatMessages]);

  const messageSearchHits = useMemo<MessageSearchHit[]>(() => {
    const q = sidebarSearchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: MessageSearchHit[] = [];
    for (const chat of chats) {
      if (lockedChatIds.includes(chat.id)) continue;
      const list = cachedMessagesByChat[chat.id] || [];
      const chatTitle = resolveChatDisplayName(chat, uid);
      for (const m of list) {
        if (m.deletedForEveryone || (m.deletedForUids || []).includes(uid)) continue;
        const body = `${m.text || ''} ${m.pollQuestion || ''} ${m.locationName || ''}`.trim();
        if (body.toLowerCase().includes(q)) {
          hits.push({
            chatId: chat.id,
            chatTitle,
            messageId: m.id,
            senderName: m.senderId === uid ? 'You' : m.senderName,
            snippet: body,
            createdAt: m.createdAt ?? null,
          });
        }
      }
    }
    return hits
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
      .slice(0, 30);
  }, [sidebarSearchQuery, chats, lockedChatIds, cachedMessagesByChat, uid]);

  const starredEntries = useMemo<StarredEntry[]>(() => {
    const items: StarredEntry[] = [];
    for (const chat of chats) {
      if (lockedChatIds.includes(chat.id)) continue;
      const list = cachedMessagesByChat[chat.id] || [];
      for (const m of list) {
        if (
          !m.deletedForEveryone &&
          !(m.deletedForUids || []).includes(uid) &&
          (m.starredBy || []).includes(uid)
        ) {
          items.push({ chat, message: m });
        }
      }
    }
    return items.sort(
      (a, b) => (b.message.createdAt?.toMillis?.() || 0) - (a.message.createdAt?.toMillis?.() || 0),
    );
  }, [chats, lockedChatIds, cachedMessagesByChat, uid]);

  const existingLockedCount = useMemo(
    () => chats.filter((c) => lockedChatIds.includes(c.id)).length,
    [chats, lockedChatIds],
  );

  const blockedUids = profile?.blockedUids || [];

  const activeChat = useMemo(() => {
    const found = chats.find((c) => c.id === activeChatId);
    if (found) return found;
    if (pendingChat && pendingChat.id === activeChatId) return pendingChat;
    return null;
  }, [chats, activeChatId, pendingChat]);

  useEffect(() => {
    if (pendingChat && chats.some((c) => c.id === pendingChat.id)) {
      setPendingChat(null);
    }
  }, [chats, pendingChat]);

  // Mark active chat as read when opened or new unread messages arrive
  useEffect(() => {
    if (!activeChat || !uid) return;
    if (isChatUnread(activeChat, uid)) {
      void markChatAsRead(activeChat.id);
    }
    if (manualUnreadIds.includes(activeChat.id)) {
      saveManualUnread(manualUnreadIds.filter((id) => id !== activeChat.id));
    }
  }, [activeChat?.id, activeChat?.lastMessageSenderId, uid, activeChat?.lastMessageReadBy?.length]);

  useEffect(() => {
    if (!activeChat || !uid || profile?.readReceipts === false) return;
    const unreadMsgs = messages.filter(
      (m) => m.senderId !== uid && !(m.readBy || []).includes(uid),
    );
    unreadMsgs.slice(-5).forEach((m) => void markMessageRead(activeChat.id, m.id));
  }, [activeChat?.id, messages.length, uid, profile?.readReceipts]);

  // Keep a direct live listener on the active call session so it never gets dropped by query limits.
  useEffect(() => {
    if (!authReady || !uid || !activeCallSessionId) {
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'call_sessions', activeCallSessionId),
      (snap) => {
        if (!snap.exists()) return;
        setActiveCallSessionDoc({ id: snap.id, ...(snap.data() as Omit<CallSession, 'id'>) });
      },
      () => {},
    );
    return () => unsub();
  }, [authReady, uid, activeCallSessionId]);

  // Incoming/active WebRTC call session handling
  const activeCallSession = useMemo(() => {
    if (activeCallSessionId) {
      const fromList = callSessions.find((s) => s.id === activeCallSessionId);
      if (activeCallSessionDoc && activeCallSessionDoc.id === activeCallSessionId) {
        return activeCallSessionDoc;
      }
      return fromList || null;
    }
    if (activeCallSessionDoc) {
      return activeCallSessionDoc;
    }
    const incoming = callSessions
      .filter((s) => s.calleeUid === uid && s.status === 'RINGING')
      .sort((a, b) => {
        const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
    return incoming[0] || null;
  }, [callSessions, activeCallSessionId, activeCallSessionDoc, uid]);

  const resetCallState = useCallback(() => {
    callAttemptRef.current += 1;
    if (callTimerRef.current) {
      window.clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
    rtcRef.current?.cleanup();
    rtcRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setActiveCallSessionId(null);
    setActiveCallSessionDoc(null);
    setCallStatusNote(null);
    setCallDurationSec(0);
    appliedAnswerRef.current = null;
  }, []);

  useEffect(() => {
    if (!activeCallSession) {
      if (callTimerRef.current) {
        window.clearInterval(callTimerRef.current);
        callTimerRef.current = null;
      }
      setCallDurationSec(0);
      return;
    }
    if (
      activeCallSession.callerUid === uid &&
      activeCallSession.answerSdp &&
      appliedAnswerRef.current !== activeCallSession.answerSdp
    ) {
      appliedAnswerRef.current = activeCallSession.answerSdp;
      void rtcRef.current?.applyAnswer(activeCallSession.answerSdp);
    }
    if (activeCallSession.status === 'CONNECTED' && !callTimerRef.current) {
      setCallStatusNote(null);
      callTimerRef.current = window.setInterval(() => setCallDurationSec((s) => s + 1), 1000);
    }
    if (['ENDED', 'DECLINED', 'MISSED'].includes(activeCallSession.status)) {
      resetCallState();
    }
  }, [activeCallSession, uid, resetCallState]);

  const handleStartCall = useCallback(
    async (peer: UserPublic, callType: CallType) => {
      if (!uid) {
        showCallError('Sign in to place a call.');
        return;
      }
      if (!peer?.userId || peer.userId === uid) {
        showCallError('Select another user to call.');
        return;
      }
      setCallError(null);
      setCallStatusNote('Requesting microphone…');
      setCallMuted(false);
      setCameraOff(false);
      const pendingSessionId = makeCallSessionId();
      setActiveCallSessionDoc({
        id: pendingSessionId,
        callerUid: uid,
        callerName: myName,
        callerPhotoUrl: profile?.photoUrl || undefined,
        calleeUid: peer.userId,
        calleeName: peer.displayName || 'VerdeChat User',
        calleePhotoUrl: peer.photoUrl || undefined,
        memberUids: [uid, peer.userId],
        callType,
        status: 'RINGING',
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      const attemptId = ++callAttemptRef.current;
      let sessionCreated = false;
      const ctrl = new WebRtcCallController();
      rtcRef.current = ctrl;
      try {
        const { stream: local, effectiveCallType, fellBackToAudio } =
          await ctrl.initLocalMedia(callType);
        if (callAttemptRef.current !== attemptId) {
          ctrl.cleanup();
          return;
        }
        setLocalStream(local);
        setCallStatusNote(
          fellBackToAudio ? 'No camera found · switching to voice call…' : 'Connecting…',
        );
        const offerSdp = await ctrl.createOffer(
          pendingSessionId,
          [uid, peer.userId],
          uid,
          (remote) => {
            setRemoteStream(new MediaStream(remote.getTracks()));
          },
          true,
        );
        if (callAttemptRef.current !== attemptId) {
          ctrl.cleanup();
          return;
        }
        await createCallSession({
          sessionId: pendingSessionId,
          callerName: myName,
          callerPhotoUrl: profile?.photoUrl,
          callee: peer,
          callType: effectiveCallType,
          offerSdp,
        });
        sessionCreated = true;
        if (callAttemptRef.current !== attemptId) {
          await updateCallSessionStatus(pendingSessionId, 'ENDED');
          ctrl.cleanup();
          return;
        }
        setActiveCallSessionDoc((prev) =>
          prev && prev.id === pendingSessionId
            ? { ...prev, callType: effectiveCallType, offerSdp }
            : prev,
        );
        setActiveCallSessionId(pendingSessionId);
        ctrl.markSessionCreated(pendingSessionId, uid);
        setCallStatusNote(fellBackToAudio ? 'No camera found · voice call' : null);
      } catch (err) {
        if (sessionCreated) {
          await updateCallSessionStatus(pendingSessionId, 'ENDED');
        }
        if (callAttemptRef.current === attemptId) {
          resetCallState();
          showCallError(describeMediaError(err));
        } else {
          ctrl.cleanup();
        }
      }
    },
    [myName, profile?.photoUrl, uid, resetCallState, showCallError],
  );

  const handleAcceptCall = async () => {
    if (!activeCallSession) return;
    if (!activeCallSession.offerSdp) {
      showCallError('Call is still connecting. Please try again in a moment.');
      return;
    }
    setCallError(null);
    setCallStatusNote('Connecting…');
    try {
      const ctrl = new WebRtcCallController();
      rtcRef.current = ctrl;
      const { stream: local } = await ctrl.initLocalMedia(activeCallSession.callType);
      setLocalStream(local);
      setActiveCallSessionId(activeCallSession.id);
      setActiveCallSessionDoc(activeCallSession);
      await ctrl.answerOffer(
        activeCallSession.id,
        activeCallSession.memberUids,
        uid,
        activeCallSession.offerSdp,
        (remote) => setRemoteStream(new MediaStream(remote.getTracks())),
      );
      setCallStatusNote(null);
    } catch (err) {
      showCallError(describeMediaError(err));
      setCallStatusNote(null);
      if (activeCallSession.id) {
        await updateCallSessionStatus(activeCallSession.id, 'DECLINED');
      }
      resetCallState();
    }
  };

  const handleEndCall = async (status: 'ENDED' | 'DECLINED') => {
    const endingSession = activeCallSession;
    const endedDuration = callDurationSec;
    const shouldPersist = Boolean(endingSession && activeCallSessionId === endingSession.id) ||
      Boolean(endingSession && endingSession.calleeUid === uid && status === 'DECLINED');
    try {
      if (endingSession && shouldPersist) {
        await updateCallSessionStatus(endingSession.id, status);
        const isCaller = endingSession.callerUid === uid;
        await logCall({
          peerUid: isCaller ? endingSession.calleeUid : endingSession.callerUid,
          peerName: isCaller ? endingSession.calleeName : endingSession.callerName,
          peerPhotoUrl: isCaller ? endingSession.calleePhotoUrl : endingSession.callerPhotoUrl,
          callType: endingSession.callType,
          direction: status === 'DECLINED' ? 'MISSED' : isCaller ? 'OUTGOING' : 'INCOMING',
          durationSeconds: endedDuration,
        });
      }
    } catch {
      // Always finish closing the call overlay even if logging fails
    } finally {
      resetCallState();
    }
  };

  const unreadChatsCount = useMemo(
    () =>
      chats.filter(
        (c) =>
          (isChatUnread(c, uid) || manualUnreadIds.includes(c.id)) &&
          !(c.archivedBy || []).includes(uid) &&
          !lockedChatIds.includes(c.id),
      ).length,
    [chats, uid, manualUnreadIds, lockedChatIds],
  );

  const groupChats = useMemo(
    () => chats.filter((c) => c.chatType !== 'DIRECT'),
    [chats],
  );

  if (!authReady) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-white dark:bg-[#0B141A]">
        <div className="flex flex-col items-center gap-3">
          <img src={logoUrl} alt="VerdeChat" className="h-12 w-12 rounded-xl object-contain" />
          <p className="text-sm text-[#667781] dark:text-[#8696A0]">Loading VerdeChat…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onSignedInName={(name) => {
          pendingSignUpNameRef.current = name;
        }}
      />
    );
  }

  const hasUnseenStatuses = statuses.some(
    (s) =>
      s.authorId !== uid &&
      !isStatusExpiredAt(s) &&
      !(s.viewedBy || []).includes(uid),
  );

  const navItems: { key: TabKey; label: string; icon: typeof MessageSquare; badge?: number; dot?: boolean }[] = [
    { key: 'chats', label: 'Chats', icon: MessageSquare, badge: unreadChatsCount },
    { key: 'updates', label: 'Updates', icon: CircleDot, dot: hasUnseenStatuses },
    { key: 'communities', label: 'Communities', icon: Users },
    { key: 'calls', label: 'Calls', icon: Phone },
  ];

  const handleOpenPeerChat = async (peer: UserPublic) => {
    setInitError(null);
    try {
      const id = await openOrCreateDirectChat(peer, myName);
      const existing = chats.find((c) => c.id === id);
      if (!existing) {
        const now = Timestamp.now();
        const isSelf = id === `self_${uid}`;
        setPendingChat({
          id,
          chatType: 'DIRECT',
          title: peer.displayName || 'VerdeChat User',
          avatarUrl: peer.photoUrl,
          createdBy: uid,
          memberUids: isSelf ? [uid] : [uid, peer.userId],
          adminUids: isSelf ? [uid] : [uid, peer.userId],
          memberNames: isSelf
            ? { [uid]: myName }
            : { [uid]: myName, [peer.userId]: peer.displayName || 'VerdeChat User' },
          lastMessageText: isSelf ? 'Message yourself' : 'Tap to start chatting',
          lastMessageType: 'TEXT',
          lastMessageSenderId: uid,
          lastMessageSenderName: myName,
          lastMessageReadBy: [uid],
          archivedBy: [],
          pinnedBy: [],
          mutedBy: [],
          favoritedBy: [],
          typingUids: [],
          disappearingSeconds: 0,
          createdAt: now,
          updatedAt: now,
        });
      }
      setTab('chats');
      setActiveChatId(id);
      setShowInfo(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not open chat with this user.';
      setInitError(msg);
      throw err;
    }
  };

  const handleStartCallForActiveChat = (callType: CallType) => {
    if (!activeChat) return;
    const peerUid = activeChat.memberUids.find((u) => u !== uid);
    if (!peerUid) {
      showCallError('Cannot call this conversation.');
      return;
    }
    const peer: UserPublic = directoryUsers.find((u) => u.userId === peerUid) || {
      id: peerUid,
      userId: peerUid,
      displayName: activeChat.memberNames?.[peerUid] || resolveChatDisplayName(activeChat, uid) || 'VerdeChat User',
      about: '',
      photoUrl: activeChat.avatarUrl || undefined,
      discoverable: true,
      online: false,
      createdAt: activeChat.createdAt ?? null,
      updatedAt: activeChat.updatedAt ?? null,
    };
    void handleStartCall(peer, callType);
  };

  return (
    <div className="flex h-screen w-full flex-col md:flex-row overflow-hidden bg-white dark:bg-[#0B141A] text-[#111B21] dark:text-[#E9EDEF]">
      {/* Desktop Left Navigation Rail */}
      <nav className="hidden md:flex w-[64px] shrink-0 flex-col items-center justify-between border-r border-[#E9EDEF] dark:border-[#222D34] bg-[#F0F2F5] dark:bg-[#202C33] py-3">
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('chats')}
            className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl"
            title="VerdeChat"
          >
            <img src={logoUrl} alt="VerdeChat" className="h-8 w-8 object-contain" />
          </button>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`vc-press relative flex h-10 w-10 items-center justify-center rounded-xl ${
                  active
                    ? 'bg-[var(--vc-chip-bg)] text-[var(--vc-chip-text)]'
                    : 'text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title={item.label}
                aria-label={item.label}
              >
                <Icon className="h-5 w-5" />
                {item.badge && item.badge > 0 ? (
                  <span
                    key={item.badge}
                    className="vc-unread-pulse absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono-tabular text-[10px] font-bold text-white"
                    style={{ backgroundColor: 'var(--vc-accent)' }}
                  >
                    {item.badge}
                  </span>
                ) : item.dot ? (
                  <span
                    className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-[#F0F2F5] dark:border-[#202C33]"
                    style={{ backgroundColor: '#25D366' }}
                    aria-label="New status updates"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="vc-press flex h-10 w-10 items-center justify-center rounded-xl text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/5"
            title="Settings"
            aria-label="Settings"
          >
            <Settings className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="vc-press rounded-full"
            title="Profile & Settings"
          >
            <Avatar name={myName} src={profile?.photoUrl || user.photoURL} size={34} />
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
        {initError && (
          <div className="fixed left-1/2 top-3 z-50 flex max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white shadow-lg">
            <span className="truncate">{initError}</span>
            <button
              type="button"
              onClick={() => setInitError(null)}
              className="shrink-0 rounded px-1.5 py-0.5 text-white/90 hover:bg-white/20"
              aria-label="Dismiss error"
            >
              Dismiss
            </button>
          </div>
        )}

        {tab === 'chats' && (
          <div className="flex h-full w-full min-w-0">
            {/* Sidebar list */}
            <div
              className={`h-full w-full md:w-[340px] lg:w-[370px] shrink-0 border-r border-[#E9EDEF] dark:border-[#222D34] ${
                activeChat ? 'hidden md:flex' : 'flex'
              }`}
            >
              <ChatsSidebar
                chats={chats}
                chatLists={chatLists}
                publicUsers={directoryUsers}
                myUid={uid}
                selfPhotoUrl={profile?.photoUrl || user.photoURL}
                activeChatId={activeChatId}
                manualUnreadIds={manualUnreadIds}
                lockedChatIds={lockedChatIds}
                hideLockedChats={hideLockedChats}
                secretCodeHash={secretCodeHash}
                blockedUids={blockedUids}
                messageSearchHits={messageSearchHits}
                messageSearching={messageSearching}
                onSearchQueryChange={setSidebarSearchQuery}
                onSelectChat={(id) => {
                  setActiveChatId(id);
                  setShowInfo(false);
                }}
                onStartDirectChat={(peer) => {
                  void handleOpenPeerChat(peer).catch(() => {});
                }}
                onNewChat={() => setShowNewChat(true)}
                onNewList={() => setShowNewList(true)}
                onDeleteList={(id) => void deleteChatList(id)}
                onOpenStarred={() => setShowStarred(true)}
                onOpenLockSettings={() => setShowLockSettings(true)}
                onToggleLockChat={handleToggleLockChat}
                onToggleBlockUser={(peerUid, block) => void toggleBlockedUser(peerUid, block)}
                onToggleFlag={(chat, field) => void toggleChatFlag(chat, field)}
                onToggleUnread={(chat, currentlyUnread) => {
                  if (currentlyUnread) {
                    void markChatAsRead(chat.id);
                    saveManualUnread(manualUnreadIds.filter((id) => id !== chat.id));
                  } else if (chat.lastMessageSenderId !== uid) {
                    void markChatAsUnread(chat.id);
                  } else if (!manualUnreadIds.includes(chat.id)) {
                    saveManualUnread([...manualUnreadIds, chat.id]);
                  }
                }}
                onOpenChatInfo={(id) => {
                  setActiveChatId(id);
                  setShowInfo(true);
                }}
                onExitOrDeleteGroup={async (chat) => {
                  const isAdmin = (chat.adminUids || []).includes(uid);
                  if (isAdmin && chat.memberUids.length <= 1) {
                    await deleteGroup(chat.id);
                  } else {
                    await exitGroup(chat, myName);
                  }
                  if (activeChatId === chat.id) {
                    setActiveChatId(null);
                    setShowInfo(false);
                  }
                }}
                loading={chatsLoading}
              />
            </div>

            {/* Active chat or empty welcome */}
            <div
              className={`h-full min-w-0 flex-1 ${activeChat ? 'flex' : 'hidden md:flex'}`}
            >
              {activeChat ? (
                <>
                  <div key={activeChat.id} className="vc-tab-in flex h-full min-w-0 flex-1">
                  <ChatView
                    chat={activeChat}
                    messages={messages}
                    scheduledMessages={scheduledMessages.filter((s) => s.chatId === activeChat.id)}
                    savedStickers={savedStickers}
                    myUid={uid}
                    myName={myName}
                    selfPhotoUrl={profile?.photoUrl || user.photoURL}
                    publicUsers={publicUsers}
                    isDark={isDark}
                    wallpaperId={chatWallpapers[activeChat.id] || profile?.wallpaperId || 'doodle'}
                    wallpaperDim={wallpaperDim}
                    customWallpaperUrl={customWallpaperUrl}
                    readReceiptsEnabled={profile?.readReceipts ?? true}
                    isPeerBlocked={Boolean(
                      activeChat.chatType === 'DIRECT' &&
                        activeChat.memberUids.some((m) => m !== uid && blockedUids.includes(m)),
                    )}
                    onUnblockPeer={async () => {
                      const peerUid = activeChat.memberUids.find((m) => m !== uid);
                      if (peerUid) await toggleBlockedUser(peerUid, false);
                    }}
                    onBack={() => setActiveChatId(null)}
                    onOpenInfo={() => setShowInfo((v) => !v)}
                    onOpenThemeStudio={() => setShowThemeStudio(true)}
                    onStartCall={handleStartCallForActiveChat}
                    onToggleArchive={() => void toggleChatFlag(activeChat, 'archivedBy')}
                    onToggleMute={() => void toggleChatFlag(activeChat, 'mutedBy')}
                    onSendMessage={async (payload) => {
                      await sendMessage({
                        chat: activeChat,
                        senderName: myName,
                        ...payload,
                      });
                      if (soundPrefsRef.current.sendEnabled) {
                        playSendSound(soundPrefsRef.current.volume);
                      }
                    }}
                    onSendChunkedMedia={async (payload) => {
                      await sendChunkedMediaMessage({
                        chat: activeChat,
                        senderName: myName,
                        ...payload,
                      });
                      if (soundPrefsRef.current.sendEnabled) {
                        playSendSound(soundPrefsRef.current.volume);
                      }
                    }}
                    onSendScheduledNow={async (item) => {
                      await sendMessage({
                        chat: activeChat,
                        senderName: myName,
                        messageType: 'TEXT',
                        text: item.text,
                        burnAfterRead: item.burnAfterRead,
                        effect: item.effect,
                      });
                      if (soundPrefsRef.current.sendEnabled) {
                        playSendSound(soundPrefsRef.current.volume);
                      }
                      await deleteScheduledMessage(item.id);
                    }}
                    onDeleteScheduled={(id) => deleteScheduledMessage(id)}
                    onReact={(m, emoji) => void toggleReaction(activeChat.id, m, emoji)}
                    onStar={(m) => void toggleStarMessage(activeChat.id, m)}
                    onVotePoll={(m, idx) => void votePoll(activeChat.id, m, idx)}
                    onToggleSplitPaid={(m) => void toggleSplitBillPaid(activeChat.id, m)}
                    onEditMessage={(id, txt) => editMessage(activeChat.id, id, txt)}
                    onForward={(m) => setForwardingMsg(m)}
                    onPinMessage={(m) => void pinMessageToChat(activeChat.id, m)}
                    onDeleteForMe={(m) => void deleteMessageForMe(activeChat.id, m.id)}
                    onDeleteForEveryone={(m) => void deleteMessageForEveryone(activeChat.id, m.id)}
                    onOpenPoll={() => setShowPoll(true)}
                    onOpenLocation={() => setShowLocation(true)}
                    onOpenSplitBill={() => setShowSplitBill(true)}
                    onOpenSchedule={(draft) => setScheduleDraft(draft)}
                    onTyping={(typing) => void updateTypingStatus(activeChat.id, typing)}
                    onOpenPhoto={(item, gallery) => {
                      const list = gallery && gallery.length > 0 ? gallery : [item];
                      const foundIdx = list.findIndex((g) =>
                        item.id ? g.id === item.id : g.url === item.url,
                      );
                      setPhotoViewerState({
                        items: list,
                        initialIndex: foundIdx >= 0 ? foundIdx : 0,
                      });
                    }}
                    onToggleFavoriteSticker={(url, title, makeFav) =>
                      void toggleStickerFavorite(url, title, makeFav)
                    }
                    onRecordStickerUsed={(url, title) => void recordStickerUsed(url, title)}
                  />
                  </div>
                  {showInfo && (
                    <ChatInfoDrawer
                      chat={activeChat}
                      messages={messages}
                      myUid={uid}
                      publicUsers={publicUsers}
                      selfPhotoUrl={profile?.photoUrl || user.photoURL}
                      isLocked={lockedChatIds.includes(activeChat.id)}
                      isPeerBlocked={Boolean(
                        activeChat.chatType === 'DIRECT' &&
                          activeChat.memberUids.some((m) => m !== uid && blockedUids.includes(m)),
                      )}
                      onClose={() => setShowInfo(false)}
                      onToggleFlag={(field) => void toggleChatFlag(activeChat, field)}
                      onToggleLock={() => handleToggleLockChat(activeChat.id)}
                      onToggleBlock={(peerUid, block) => toggleBlockedUser(peerUid, block)}
                      onUpdateGroupInfo={(t, d, avatar) =>
                        updateGroupInfo(activeChat.id, t, d, avatar)
                      }
                      onUpdateGroupPermissions={(perms) =>
                        updateGroupPermissions(activeChat.id, perms)
                      }
                      onAddMembers={(members) => addGroupMembers(activeChat, members)}
                      onRemoveMember={(target) => removeGroupMember(activeChat, target)}
                      onToggleAdmin={(target) => toggleGroupAdmin(activeChat, target)}
                      onSetDisappearing={(sec) => setDisappearingTimer(activeChat.id, sec)}
                      onExitGroup={async () => {
                        await exitGroup(activeChat, myName);
                        setActiveChatId(null);
                        setShowInfo(false);
                      }}
                      onDeleteGroup={async () => {
                        await deleteGroup(activeChat.id);
                        setActiveChatId(null);
                        setShowInfo(false);
                      }}
                      onOpenPhoto={(item, gallery) => {
                        const list = gallery && gallery.length > 0 ? gallery : [item];
                        const foundIdx = list.findIndex((g) =>
                          item.id ? g.id === item.id : g.url === item.url,
                        );
                        setPhotoViewerState({
                          items: list,
                          initialIndex: foundIdx >= 0 ? foundIdx : 0,
                        });
                      }}
                    />
                  )}
                </>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-[#F7F8FA] dark:bg-[#222E35] px-8 text-center">
                  <div className="vc-float-gentle relative mb-6 w-64 overflow-hidden rounded-2xl border border-[#E9EDEF] dark:border-[#2A3942] shadow-sm">
                    <img
                      src={heroUrl}
                      alt="VerdeChat Web"
                      className="h-40 w-full object-cover"
                    />
                  </div>
                  <h2 className="font-display text-2xl font-bold tracking-tight">
                    VerdeChat Web
                  </h2>
                  <p className="mt-2 max-w-md text-sm text-[#667781] dark:text-[#8696A0]">
                    Connected live to your shared VerdeChat database. Select a conversation or start a
                    new chat to message across web and Android.
                  </p>
                  <div className="mt-6 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowNewChat(true)}
                      className="vc-press rounded-lg px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap"
                      style={{ backgroundColor: 'var(--vc-accent)' }}
                    >
                      New chat
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveChatId(`self_${uid}`)}
                      className="vc-press rounded-lg border border-[#E9EDEF] dark:border-[#374248] bg-white dark:bg-[#111B21] px-5 py-2.5 text-sm font-medium whitespace-nowrap hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
                    >
                      Message yourself
                    </button>
                  </div>
                  <a
                    href={ANDROID_APP_DOWNLOAD_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-[#667781] dark:text-[#8696A0] transition-colors hover:text-[#008069] dark:hover:text-[#25D366]"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>Download VerdeChat for Android</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'updates' && (
          <div key="updates" className="vc-tab-in flex h-full w-full min-w-0">
            <UpdatesView
              statuses={statuses}
              channels={channels}
              publicUsers={directoryUsers}
              myUid={uid}
              myName={myName}
              myPhotoUrl={profile?.photoUrl || user.photoURL}
              onPostStatus={(p) =>
                postStatus({
                  authorName: myName,
                  authorPhotoUrl: profile?.photoUrl || user.photoURL,
                  ...p,
                })
              }
              onMarkStatusViewed={(s) => void markStatusViewed(s)}
              onReactStatus={(s, em) => void toggleStatusReaction(s, em)}
              onReplyStatus={async (st, replyText) => {
                const author =
                  publicUsers.find((u) => u.userId === st.authorId) || {
                    id: st.authorId,
                    userId: st.authorId,
                    displayName: st.authorName || 'VerdeChat User',
                    about: '',
                    photoUrl: st.authorPhotoUrl || null,
                    discoverable: true,
                    online: false,
                  };
                const targetChatId = await openOrCreateDirectChat(author, myName);
                const existingChat = chats.find((c) => c.id === targetChatId);
                const targetChat: ChatThread = existingChat || {
                  id: targetChatId,
                  chatType: 'DIRECT',
                  title: author.displayName,
                  createdBy: uid,
                  memberUids: [uid, author.userId],
                  adminUids: [uid, author.userId],
                  memberNames: { [uid]: myName, [author.userId]: author.displayName },
                  lastMessageText: '',
                  lastMessageType: 'TEXT',
                  lastMessageSenderId: uid,
                  lastMessageSenderName: myName,
                  lastMessageReadBy: [uid],
                  archivedBy: [],
                  pinnedBy: [],
                  mutedBy: [],
                  favoritedBy: [],
                  typingUids: [],
                  disappearingSeconds: 0,
                };
                const preview = (st.text || (st.statusType === 'GIF' ? 'GIF status' : 'Photo status')).slice(0, 60);
                await sendMessage({
                  chat: targetChat,
                  senderName: myName,
                  messageType: 'TEXT',
                  text: `Replied to status ("${preview}"): ${replyText}`,
                });
                if (soundPrefsRef.current.sendEnabled) {
                  playSendSound(soundPrefsRef.current.volume);
                }
              }}
              onDeleteStatus={(id) => void deleteStatus(id)}
              onCreateChannel={(n, d) => createChannel(n, d)}
              onToggleFollowChannel={(ch) => void toggleFollowChannel(ch)}
              onPostToChannel={(chId, txt) => postToChannel(chId, txt)}
              onReactChannelPost={(chId, postId, rx, em) =>
                void toggleChannelPostReaction(chId, postId, rx, em)
              }
            />
          </div>
        )}

        {tab === 'communities' && (
          <div key="communities" className="vc-tab-in flex h-full w-full min-w-0">
            <CommunitiesView
              communities={communities}
              groups={groupChats}
              myUid={uid}
              onCreateCommunity={async (p) => {
                await createCommunity(p);
              }}
              onUpdateCommunity={(com, updates) => updateCommunity(com, updates)}
              onDeleteCommunity={(comId) => deleteCommunity(comId)}
              onOpenChat={(chatId) => {
                setTab('chats');
                setActiveChatId(chatId);
              }}
            />
          </div>
        )}

        {tab === 'calls' && (
          <div key="calls" className="vc-tab-in flex h-full w-full min-w-0">
            <CallsView
              callLogs={callLogs}
              publicUsers={directoryUsers}
              myUid={uid}
              onStartCall={(peer, callType) => void handleStartCall(peer, callType)}
            />
          </div>
        )}
      </main>

      {/* Mobile Bottom Nav (hidden when inside an active chat) */}
      {!(tab === 'chats' && activeChat) && (
        <nav className="flex md:hidden h-16 shrink-0 items-center justify-around border-t border-[#E9EDEF] dark:border-[#222D34] bg-[#F0F2F5] dark:bg-[#0B141A]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className="vc-press relative flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium"
              >
                <span
                  className={`relative flex h-7 w-14 items-center justify-center rounded-full transition-colors ${
                    active ? 'bg-[var(--vc-chip-bg)] text-[var(--vc-chip-text)]' : 'text-[#54656F] dark:text-[#AEBAC1]'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {item.dot && (
                    <span
                      className="absolute right-3.5 top-1 h-2 w-2 rounded-full border border-[#F0F2F5] dark:border-[#0B141A]"
                      style={{ backgroundColor: '#25D366' }}
                      aria-label="New status updates"
                    />
                  )}
                </span>
                <span className={active ? 'font-semibold text-[#111B21] dark:text-[#E9EDEF]' : 'text-[#54656F] dark:text-[#8696A0]'}>
                  {item.label}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="vc-press flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium text-[#54656F] dark:text-[#8696A0]"
          >
            <span className="flex h-7 w-10 items-center justify-center rounded-full">
              <Settings className="h-5 w-5" />
            </span>
            <span>Settings</span>
          </button>
        </nav>
      )}

      {/* Modals */}
      {showNewChat && (
        <NewChatModal
          users={directoryUsers}
          myUid={uid}
          onSelectPeer={handleOpenPeerChat}
          onFindByUserId={lookupUserById}
          onOpenGroup={() => setShowNewGroup(true)}
          onClose={() => setShowNewChat(false)}
        />
      )}
      {showNewGroup && (
        <NewGroupModal
          users={publicUsers}
          myUid={uid}
          onCreate={async (title, desc, members) => {
            const id = await createGroupChat({
              title,
              description: desc,
              members,
              currentUserName: myName,
            });
            setTab('chats');
            setActiveChatId(id);
          }}
          onClose={() => setShowNewGroup(false)}
        />
      )}
      {showNewList && (
        <CustomListModal
          chats={chats}
          myUid={uid}
          onSave={(name, chatIds) => saveChatList(name, chatIds)}
          onClose={() => setShowNewList(false)}
        />
      )}
      {showPoll && activeChat && (
        <PollModal
          onSubmit={(question, options, allowMultiple) =>
            sendMessage({
              chat: activeChat,
              senderName: myName,
              messageType: 'POLL',
              text: question,
              pollQuestion: question,
              pollOptions: options,
              pollAllowMultiple: allowMultiple,
            })
          }
          onClose={() => setShowPoll(false)}
        />
      )}
      {showLocation && activeChat && (
        <LocationModal
          onSubmit={(name, lat, lng) =>
            sendMessage({
              chat: activeChat,
              senderName: myName,
              messageType: 'LOCATION',
              text: name,
              locationName: name,
              latitude: lat,
              longitude: lng,
            })
          }
          onClose={() => setShowLocation(false)}
        />
      )}
      {showSplitBill && activeChat && (
        <SplitBillModal
          onSubmit={(label, total) =>
            sendMessage({
              chat: activeChat,
              senderName: myName,
              messageType: 'SPLIT_BILL',
              text: label,
              splitTotal: total,
            })
          }
          onClose={() => setShowSplitBill(false)}
        />
      )}
      {forwardingMsg && (
        <ForwardModal
          chats={chats}
          myUid={uid}
          publicUsers={publicUsers}
          onForward={(target) =>
            sendMessage({
              chat: target,
              senderName: myName,
              messageType: forwardingMsg.messageType,
              text: forwardingMsg.text,
              mediaData: forwardingMsg.mediaData,
              mediaDurationSec: forwardingMsg.mediaDurationSec,
              waveform: forwardingMsg.waveform,
              locationName: forwardingMsg.locationName,
              latitude: forwardingMsg.latitude,
              longitude: forwardingMsg.longitude,
              forwarded: true,
            })
          }
          onClose={() => setForwardingMsg(null)}
        />
      )}
      {scheduleDraft !== null && activeChat && (
        <ScheduleMessageModal
          initialText={scheduleDraft}
          onSchedule={(txt, ms, burn, effect) =>
            saveScheduledMessage({
              chatId: activeChat.id,
              text: txt,
              sendAtMillis: ms,
              burnAfterRead: burn,
              effect,
            })
          }
          onClose={() => setScheduleDraft(null)}
        />
      )}
      {showThemeStudio && (
        <ThemeStudioModal
          currentTheme={profile?.themeMode || 'SYSTEM'}
          currentAccent={profile?.accentColorId || 'emerald'}
          currentWallpaper={
            (activeChat && chatWallpapers[activeChat.id]) || profile?.wallpaperId || 'doodle'
          }
          currentWallpaperDim={wallpaperDim}
          activeChatTitle={activeChat ? resolveChatDisplayName(activeChat, uid) : undefined}
          hasChatOverride={Boolean(activeChat && chatWallpapers[activeChat.id])}
          customPhotoUrl={customWallpaperUrl}
          systemDark={systemDark}
          onApply={async ({
            themeMode,
            accentColorId,
            wallpaperId,
            wallpaperDim: nextDim,
            applyToChatOnly,
            customPhotoUrl: nextPhoto,
          }) => {
            if (nextPhoto) {
              saveCustomWallpaper(nextPhoto);
              setCustomWallpaperUrl(nextPhoto);
            }
            setWallpaperDim(nextDim);
            saveWallpaperDim(nextDim);
            if (applyToChatOnly && activeChat) {
              setChatWallpapers((prev) => {
                const next = { ...prev, [activeChat.id]: wallpaperId };
                saveChatWallpapers(next);
                return next;
              });
              await updateProfileAndSettings({ themeMode, accentColorId });
            } else {
              await updateProfileAndSettings({ themeMode, accentColorId, wallpaperId });
            }
          }}
          onResetChatOverride={
            activeChat
              ? () => {
                  setChatWallpapers((prev) => {
                    const next = { ...prev };
                    delete next[activeChat.id];
                    saveChatWallpapers(next);
                    return next;
                  });
                }
              : undefined
          }
          onClose={() => setShowThemeStudio(false)}
        />
      )}
      {showSettings && (
        <SettingsModal
          profile={profile}
          publicProfile={myPublicProfile}
          publicUsers={directoryUsers}
          lockedCount={existingLockedCount}
          hasSecretCode={Boolean(secretCodeHash)}
          hideLockedChats={hideLockedChats}
          hasAppLockPin={Boolean(appLockPinHash)}
          onSave={updateProfileAndSettings}
          onUnblockUser={(targetUid) => toggleBlockedUser(targetUid, false)}
          onOpenThemeStudio={() => setShowThemeStudio(true)}
          onOpenStarred={() => setShowStarred(true)}
          onOpenLockSettings={() => setShowLockSettings(true)}
          onOpenFeedback={() => setShowFeedback(true)}
          isAdmin={isCurrentUserAdmin()}
          onSetupAppLockPin={() => setShowPinSetup(true)}
          onRemoveAppLockPin={() => {
            setAppLockPinHash(null);
            saveAppLockPinHash(null);
            setIsAppUnlocked(true);
          }}
          soundPrefs={soundPrefs}
          onUpdateSoundPrefs={handleUpdateSoundPrefs}
          onSignOut={async () => {
            await setOnlineStatus(false);
            await signOut(auth);
            setShowSettings(false);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
      {showFeedback && (
        <FeedbackModal
          myUid={uid}
          myName={myName}
          onClose={() => setShowFeedback(false)}
        />
      )}
      {showStarred && (
        <StarredMessagesModal
          entries={starredEntries}
          hiddenLockedCount={existingLockedCount}
          myUid={uid}
          onJumpToMessage={(chatId) => {
            setTab('chats');
            setActiveChatId(chatId);
          }}
          onUnstar={(chatId, msg) => {
            void toggleStarMessage(chatId, msg);
            setCachedMessagesByChat((prev) => ({
              ...prev,
              [chatId]: (prev[chatId] || []).map((m) =>
                m.id === msg.id
                  ? { ...m, starredBy: (m.starredBy || []).filter((id) => id !== uid) }
                  : m,
              ),
            }));
          }}
          onClose={() => setShowStarred(false)}
        />
      )}
      {showLockSettings && (
        <LockedChatsDialog
          hasSecretCode={Boolean(secretCodeHash)}
          hideLockedChats={hideLockedChats}
          lockedCount={existingLockedCount}
          onSetSecretCode={(hash) => {
            setSecretCodeHash(hash);
            saveSecretCodeHash(hash);
          }}
          onToggleHideLocked={(hidden) => {
            setHideLockedChats(hidden);
            saveHideLockedChats(hidden);
          }}
          onClose={() => setShowLockSettings(false)}
        />
      )}
      {showPinSetup && (
        <AppLockOverlay
          mode="setup"
          storedPinHash={appLockPinHash}
          onSuccess={(newHash) => {
            if (newHash) {
              setAppLockPinHash(newHash);
              saveAppLockPinHash(newHash);
              setIsAppUnlocked(true);
            }
            setShowPinSetup(false);
          }}
          onCancel={() => setShowPinSetup(false)}
        />
      )}
      {appLockPinHash && !isAppUnlocked && !showPinSetup && (
        <AppLockOverlay
          mode="unlock"
          storedPinHash={appLockPinHash}
          onSuccess={() => setIsAppUnlocked(true)}
        />
      )}

      {activeCallSession && (
        <ActiveCallOverlay
          session={activeCallSession}
          myUid={uid}
          localStream={localStream}
          remoteStream={remoteStream}
          muted={callMuted}
          cameraOff={cameraOff}
          durationSec={callDurationSec}
          statusNote={callStatusNote}
          onAccept={() => void handleAcceptCall()}
          onDecline={() => void handleEndCall('DECLINED')}
          onHangup={() => void handleEndCall('ENDED')}
          onToggleMute={() => {
            const next = !callMuted;
            setCallMuted(next);
            rtcRef.current?.setMuted(next);
          }}
          onToggleCamera={() => {
            const next = !cameraOff;
            setCameraOff(next);
            rtcRef.current?.setCameraEnabled(!next);
          }}
        />
      )}
      {callError && (
        <div
          role="alert"
          className="vc-slide-down fixed left-1/2 top-4 z-[120] flex max-w-[92vw] sm:max-w-md -translate-x-1/2 items-center gap-2.5 rounded-xl border border-red-500/30 bg-[#111B21]/95 px-4 py-2.5 text-xs font-medium text-white shadow-xl backdrop-blur-xs"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" aria-hidden="true" />
          <span className="flex-1 leading-snug">{callError}</span>
          <button
            type="button"
            onClick={() => setCallError(null)}
            className="rounded-md p-1 text-white/70 hover:bg-white/10 hover:text-white"
            aria-label="Dismiss call error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {photoViewerState && photoViewerState.items.length > 0 && (
        <PhotoViewerModal
          item={photoViewerState.items[photoViewerState.initialIndex] || photoViewerState.items[0]}
          items={photoViewerState.items}
          initialIndex={photoViewerState.initialIndex}
          onClose={() => setPhotoViewerState(null)}
        />
      )}
    </div>
  );
}
