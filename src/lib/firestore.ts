import type { User } from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  base64ToUint8,
  deleteLocalMedia,
  getLocalMedia,
  saveLocalMedia,
  uint8ToBase64,
} from './mediaCache';
import type {
  AudienceMode,
  CallDirection,
  CallStatus,
  CallType,
  Channel,
  ChatMessage,
  ChatThread,
  Community,
  FeedbackCategory,
  FeedbackStatus,
  LastSeenVisibility,
  MessageType,
  OnlineVisibility,
  StatusType,
  StatusUpdate,
  ThemeMode,
  UserPublic,
} from '../types';
import { isStatusExpiredAt, togglePollVoteMap, VERDE_ADMIN_EMAIL } from '../types';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in.');
  return uid;
}

function makeId(prefix: string, len = 18): string {
  if (typeof crypto.randomUUID === 'function') {
    const clean = crypto.randomUUID().replace(/-/g, '').slice(0, len);
    return `${prefix}_${clean}`;
  }
  const bytes = new Uint8Array(Math.ceil(len / 2));
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, len);
  return `${prefix}_${hex}`;
}

export function getDirectChatId(uidA: string, uidB: string): string {
  if (uidA === uidB) return `self_${uidA}`;
  const [a, b] = [uidA, uidB].sort();
  return `dm_${a.slice(0, 20)}_${b.slice(0, 20)}`;
}

export async function ensureUserInitialized(user: User, preferredName?: string): Promise<void> {
  const uid = user.uid;
  const displayName = (
    preferredName?.trim() ||
    user.displayName?.trim() ||
    user.email?.split('@')[0]?.trim() ||
    'VerdeChat User'
  ).slice(0, 80);
  const photoUrl = user.photoURL ? user.photoURL.slice(0, 240000) : undefined;

  let currentPath = `users/${uid}`;
  try {
    const privateRef = doc(db, 'users', uid);
    const privateSnap = await getDoc(privateRef);
    if (!privateSnap.exists()) {
      const payload: Record<string, unknown> = {
        userId: uid,
        displayName,
        about: 'Hey there! I am using VerdeChat.',
        readReceipts: true,
        lastSeenVisibility: 'EVERYONE',
        onlineVisibility: 'EVERYONE',
        blockedUids: [],
        themeMode: 'SYSTEM',
        wallpaperId: 'doodle',
        accentColorId: 'emerald',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (user.email) payload.email = user.email.slice(0, 200);
      if (photoUrl) payload.photoUrl = photoUrl;
      await setDoc(privateRef, payload);
    } else if (photoUrl && !privateSnap.data()?.photoUrl) {
      await updateDoc(privateRef, {
        photoUrl,
        updatedAt: serverTimestamp(),
      });
    }

    currentPath = `users_public/${uid}`;
    const publicRef = doc(db, 'users_public', uid);
    const publicSnap = await getDoc(publicRef);
    if (!publicSnap.exists()) {
      const publicPayload: Record<string, unknown> = {
        userId: uid,
        displayName,
        about: 'Hey there! I am using VerdeChat.',
        discoverable: true,
        online: true,
        showOnline: true,
        showLastSeen: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoUrl) publicPayload.photoUrl = photoUrl;
      await setDoc(publicRef, publicPayload);
    } else {
      const updates: Record<string, unknown> = {
        online: true,
        updatedAt: serverTimestamp(),
      };
      if (photoUrl && !publicSnap.data()?.photoUrl) updates.photoUrl = photoUrl;
      await updateDoc(publicRef, updates);
    }

    const selfChatId = getDirectChatId(uid, uid);
    currentPath = `chats/${selfChatId}`;
    const selfChatRef = doc(db, 'chats', selfChatId);
    const selfChatSnap = await getDoc(selfChatRef);
    if (!selfChatSnap.exists()) {
      const selfPayload: Record<string, unknown> = {
        chatType: 'DIRECT',
        title: displayName,
        createdBy: uid,
        memberUids: [uid],
        adminUids: [uid],
        memberNames: { [uid]: displayName },
        lastMessageText: 'Message yourself — notes, reminders, media',
        lastMessageType: 'TEXT',
        lastMessageSenderId: uid,
        lastMessageSenderName: displayName,
        lastMessageReadBy: [uid],
        archivedBy: [],
        pinnedBy: [uid],
        mutedBy: [],
        favoritedBy: [],
        typingUids: [],
        disappearingSeconds: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoUrl) selfPayload.avatarUrl = photoUrl;
      await setDoc(selfChatRef, selfPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, currentPath);
  }
}

export async function setOnlineStatus(online: boolean): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'users_public', uid), {
      online,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking presence update
  }
}

export async function updateProfileAndSettings(params: {
  displayName?: string;
  about?: string;
  photoUrl?: string | null;
  readReceipts?: boolean;
  lastSeenVisibility?: LastSeenVisibility;
  onlineVisibility?: OnlineVisibility;
  currentLastSeenVisibility?: LastSeenVisibility;
  currentOnlineVisibility?: OnlineVisibility;
  blockedUids?: string[];
  themeMode?: ThemeMode;
  wallpaperId?: string;
  accentColorId?: string;
  discoverable?: boolean;
}): Promise<void> {
  const uid = requireUid();
  const privateUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const publicUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (params.displayName !== undefined) {
    const clean = params.displayName.trim().slice(0, 80);
    if (clean) {
      privateUpdates.displayName = clean;
      publicUpdates.displayName = clean;
    }
  }
  if (params.about !== undefined) {
    const clean = params.about.trim().slice(0, 200);
    privateUpdates.about = clean;
    publicUpdates.about = clean;
  }
  if (params.photoUrl !== undefined) {
    if (params.photoUrl && params.photoUrl.length <= 245000) {
      privateUpdates.photoUrl = params.photoUrl;
      publicUpdates.photoUrl = params.photoUrl;
    }
  }
  if (params.readReceipts !== undefined) privateUpdates.readReceipts = params.readReceipts;
  if (params.lastSeenVisibility !== undefined) {
    privateUpdates.lastSeenVisibility = params.lastSeenVisibility;
    publicUpdates.showLastSeen = params.lastSeenVisibility !== 'NOBODY';
  }
  if (params.onlineVisibility !== undefined) {
    privateUpdates.onlineVisibility = params.onlineVisibility;
  }
  if (params.lastSeenVisibility !== undefined || params.onlineVisibility !== undefined) {
    const effLastSeen = params.lastSeenVisibility ?? params.currentLastSeenVisibility ?? 'EVERYONE';
    const effOnline = params.onlineVisibility ?? params.currentOnlineVisibility ?? 'EVERYONE';
    publicUpdates.showOnline = effOnline === 'EVERYONE' || effLastSeen !== 'NOBODY';
  }
  if (params.blockedUids !== undefined) {
    privateUpdates.blockedUids = params.blockedUids.slice(0, 200);
  }
  if (params.themeMode !== undefined) privateUpdates.themeMode = params.themeMode;
  if (params.wallpaperId !== undefined) privateUpdates.wallpaperId = params.wallpaperId.slice(0, 120);
  if (params.accentColorId !== undefined) privateUpdates.accentColorId = params.accentColorId.slice(0, 40);
  if (params.discoverable !== undefined) publicUpdates.discoverable = params.discoverable;

  try {
    await updateDoc(doc(db, 'users', uid), privateUpdates);
    if (Object.keys(publicUpdates).length > 1) {
      await updateDoc(doc(db, 'users_public', uid), publicUpdates);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function toggleBlockedUser(targetUid: string, block: boolean): Promise<void> {
  const uid = requireUid();
  const cleanTarget = targetUid.trim();
  if (!cleanTarget || cleanTarget === uid) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      blockedUids: block ? arrayUnion(cleanTarget) : arrayRemove(cleanTarget),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function lookupUserById(userId: string): Promise<UserPublic | null> {
  requireUid();
  const cleanId = userId.trim();
  if (!cleanId || cleanId.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(cleanId)) {
    throw new Error('Enter a valid VerdeChat User ID.');
  }
  try {
    const snap = await getDoc(doc(db, 'users_public', cleanId));
    if (!snap.exists()) return null;
    const data = snap.data() as Omit<UserPublic, 'id'>;
    return { id: snap.id, ...data };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission')) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, `users_public/${cleanId}`);
  }
}

export async function openOrCreateDirectChat(
  peer: UserPublic,
  currentUserName: string,
): Promise<string> {
  const myUid = requireUid();
  const peerUid = (peer.userId || '').trim();
  if (!peerUid || peerUid.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(peerUid)) {
    throw new Error('Invalid user profile ID.');
  }
  if (peerUid === myUid) return getDirectChatId(myUid, myUid);
  const cleanMyName = (currentUserName || '').trim().slice(0, 80) || 'VerdeChat User';
  const cleanPeerName = (peer.displayName || '').trim().slice(0, 80) || 'VerdeChat User';
  const chatId = getDirectChatId(myUid, peerUid);
  const path = `chats/${chatId}`;
  try {
    const q = query(collection(db, 'chats'), where('memberUids', 'array-contains', myUid), limit(250));
    const snap = await getDocs(q);
    const existing = snap.docs.find((d) => {
      if (d.id === chatId) return true;
      const data = d.data();
      const members = Array.isArray(data.memberUids) ? (data.memberUids as string[]) : [];
      return data.chatType === 'DIRECT' && members.length === 2 && members.includes(peerUid);
    });
    if (existing) {
      return existing.id;
    }
    await setDoc(doc(db, 'chats', chatId), {
      chatType: 'DIRECT',
      title: cleanPeerName.slice(0, 100),
      createdBy: myUid,
      memberUids: [myUid, peerUid],
      adminUids: [myUid, peerUid],
      memberNames: {
        [myUid]: cleanMyName,
        [peerUid]: cleanPeerName,
      },
      lastMessageText: 'Tap to start chatting',
      lastMessageType: 'TEXT',
      lastMessageSenderId: myUid,
      lastMessageSenderName: cleanMyName,
      lastMessageReadBy: [myUid],
      archivedBy: [],
      pinnedBy: [],
      mutedBy: [],
      favoritedBy: [],
      typingUids: [],
      disappearingSeconds: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return chatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createGroupChat(params: {
  title: string;
  description: string;
  members: UserPublic[];
  currentUserName: string;
}): Promise<string> {
  const myUid = requireUid();
  const chatId = makeId('grp', 16);
  const path = `chats/${chatId}`;
  const memberUids = Array.from(new Set([myUid, ...params.members.map((m) => m.userId)])).slice(0, 50);
  const memberNames: Record<string, string> = { [myUid]: params.currentUserName.slice(0, 80) };
  for (const m of params.members) {
    memberNames[m.userId] = m.displayName.slice(0, 80);
  }
  const cleanTitle = params.title.trim().slice(0, 100) || 'New Group';
  try {
    await setDoc(doc(db, 'chats', chatId), {
      chatType: 'GROUP',
      title: cleanTitle,
      description: params.description.trim().slice(0, 300),
      createdBy: myUid,
      memberUids,
      adminUids: [myUid],
      memberNames,
      lastMessageText: `${params.currentUserName} created "${cleanTitle}"`,
      lastMessageType: 'SYSTEM',
      lastMessageSenderId: myUid,
      lastMessageSenderName: params.currentUserName.slice(0, 80),
      lastMessageReadBy: [myUid],
      archivedBy: [],
      pinnedBy: [],
      mutedBy: [],
      favoritedBy: [],
      typingUids: [],
      disappearingSeconds: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return chatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface SendMessageInput {
  chat: ChatThread;
  senderName: string;
  messageType: MessageType;
  text: string;
  mediaData?: string | null;
  mediaDurationSec?: number | null;
  waveform?: number[] | null;
  replyTo?: ChatMessage | null;
  pollQuestion?: string | null;
  pollOptions?: string[] | null;
  pollAllowMultiple?: boolean;
  locationName?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  forwarded?: boolean;
  burnAfterRead?: boolean;
  effect?: string | null;
  splitTotal?: number | null;
}

export async function sendMessage(input: SendMessageInput): Promise<void> {
  const uid = requireUid();
  const msgId = makeId('m', 18);
  const path = `chats/${input.chat.id}/messages/${msgId}`;
  const cleanSender = (input.senderName.trim() || 'You').slice(0, 80);
  const cleanText = input.text.trim().slice(0, 4000);
  if (input.mediaData && input.mediaData.length > 895000) {
    throw new Error('Media exceeds the cloud size limit. Please pick a smaller file.');
  }

  let replyPreview: string | undefined;
  if (input.replyTo) {
    const rt = input.replyTo;
    const raw =
      rt.messageType === 'IMAGE'
        ? 'Photo'
        : rt.messageType === 'STICKER'
          ? 'Sticker'
          : rt.messageType === 'GIF'
            ? 'GIF'
            : rt.messageType === 'VIDEO'
              ? `Video (${rt.mediaDurationSec ?? 0}s)`
              : rt.messageType === 'AUDIO'
                ? `Voice message (${rt.mediaDurationSec ?? 0}s)`
                : rt.messageType === 'POLL'
                  ? `Poll: ${rt.pollQuestion ?? ''}`
                  : rt.messageType === 'LOCATION'
                    ? `Location: ${rt.locationName ?? ''}`
                    : rt.messageType === 'DOCUMENT'
                      ? `Document: ${rt.text}`
                      : rt.messageType === 'SPLIT_BILL'
                        ? `Split bill: ${rt.text}`
                        : rt.text;
    replyPreview = raw.slice(0, 180);
  }

  const payload: Record<string, unknown> = {
    chatId: input.chat.id,
    senderId: uid,
    senderName: cleanSender,
    memberUids: input.chat.memberUids.slice(0, 50),
    messageType: input.messageType,
    text: cleanText,
    reactions: {},
    starredBy: [],
    readBy: [uid],
    forwarded: Boolean(input.forwarded),
    edited: false,
    deletedForEveryone: false,
    burnAfterRead: Boolean(input.burnAfterRead),
    deletedForUids: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.mediaData) payload.mediaData = input.mediaData;
  if (typeof input.mediaDurationSec === 'number') {
    payload.mediaDurationSec = Math.max(0, Math.min(3600, Math.round(input.mediaDurationSec)));
  }
  if (input.waveform && input.waveform.length > 0) payload.waveform = input.waveform.slice(0, 40);
  if (input.replyTo?.id) {
    payload.replyToMessageId = input.replyTo.id.slice(0, 128);
    payload.replyToSenderName = input.replyTo.senderName.slice(0, 80);
    if (replyPreview) payload.replyToPreview = replyPreview;
  }
  if (input.messageType === 'POLL') {
    payload.pollQuestion = (input.pollQuestion || '').trim().slice(0, 300);
    payload.pollOptions = (input.pollOptions || [])
      .map((o) => o.trim().slice(0, 80))
      .filter(Boolean)
      .slice(0, 10);
    payload.pollVotes = {};
    payload.pollAllowMultiple = Boolean(input.pollAllowMultiple);
  }
  if (input.locationName) payload.locationName = input.locationName.trim().slice(0, 200);
  if (typeof input.latitude === 'number') payload.latitude = input.latitude;
  if (typeof input.longitude === 'number') payload.longitude = input.longitude;
  if (input.effect) payload.effect = input.effect.slice(0, 30);
  if (input.messageType === 'SPLIT_BILL') {
    payload.splitTotal = Math.max(0, Math.min(1_000_000, Number(input.splitTotal || 0)));
    payload.splitPaidUids = [uid];
  }

  const previewSummary = (
    input.burnAfterRead
      ? 'Secret message'
      : input.messageType === 'IMAGE'
        ? cleanText
          ? `Photo: ${cleanText}`
          : 'Photo'
        : input.messageType === 'STICKER'
          ? 'Sticker'
          : input.messageType === 'GIF'
            ? 'GIF'
            : input.messageType === 'VIDEO'
              ? cleanText
                ? `Video: ${cleanText}`
                : `Video (${input.mediaDurationSec ?? 0}s)`
              : input.messageType === 'AUDIO'
                ? `Voice message (${input.mediaDurationSec ?? 0}s)`
                : input.messageType === 'POLL'
                  ? `Poll: ${input.pollQuestion ?? ''}`
                  : input.messageType === 'LOCATION'
                    ? `Location: ${input.locationName ?? ''}`
                    : input.messageType === 'DOCUMENT'
                      ? `Document: ${cleanText}`
                      : input.messageType === 'SPLIT_BILL'
                        ? `Split bill: ${cleanText}`
                        : cleanText
  ).slice(0, 500);

  try {
    await setDoc(doc(db, 'chats', input.chat.id, 'messages', msgId), payload);
    await updateDoc(doc(db, 'chats', input.chat.id), {
      lastMessageText: previewSummary,
      lastMessageType: input.messageType,
      lastMessageSenderId: uid,
      lastMessageSenderName: cleanSender,
      lastMessageReadBy: [uid],
      typingUids: arrayRemove(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export const CHUNK_RAW_BYTES = 400 * 1024; // ~400 KB raw -> ~534 KB base64 (< 700 KB rule cap)
export const MAX_WEB_CHUNKED_MEDIA_BYTES = 25 * 1024 * 1024; // 25 MB web safety limit

export interface SendChunkedMediaInput {
  chat: ChatThread;
  senderName: string;
  messageType: MessageType;
  file: Blob;
  fileName: string;
  mimeType: string;
  text?: string;
  mediaDurationSec?: number;
  waveform?: number[];
  replyTo?: ChatMessage | null;
  onProgress?: (fraction: number) => void;
}

export async function sendChunkedMediaMessage(input: SendChunkedMediaInput): Promise<string> {
  const uid = requireUid();
  if (input.file.size <= 0) {
    throw new Error('Selected file is empty.');
  }
  if (input.file.size > MAX_WEB_CHUNKED_MEDIA_BYTES) {
    throw new Error('File exceeds the 25 MB web upload limit.');
  }

  const msgId = makeId('m', 18);
  const path = `chats/${input.chat.id}/messages/${msgId}`;
  const cleanSender = (input.senderName.trim() || 'You').slice(0, 80);
  const effectiveFileName = (input.fileName.trim() || `media_${Date.now()}`).slice(0, 180);
  const effectiveMime = (input.mimeType.trim() || 'application/octet-stream').slice(0, 100);
  const cleanText = (
    (input.text || '').trim() ||
    (input.messageType === 'DOCUMENT' ? effectiveFileName : '')
  ).slice(0, 4000);

  input.onProgress?.(0.04);

  // Immediately cache locally in IndexedDB so the sender can view it right away
  await saveLocalMedia({
    messageId: msgId,
    blob: input.file,
    mimeType: effectiveMime,
    fileName: effectiveFileName,
    sizeBytes: input.file.size,
    savedAt: Date.now(),
  });

  const members = input.chat.memberUids.slice(0, 50);
  const hasRemoteRecipients = members.some((m) => m !== uid);
  const uploadedChunkRefs: ReturnType<typeof doc>[] = [];
  let chunkCount = 0;

  try {
    if (!hasRemoteRecipients) {
      // Self-chat: already cached locally, zero cloud relay storage used
      chunkCount = 0;
      input.onProgress?.(0.9);
    } else {
      const buffer = new Uint8Array(await input.file.arrayBuffer());
      const totalChunks = Math.max(1, Math.ceil(buffer.byteLength / CHUNK_RAW_BYTES));
      if (totalChunks > 500) {
        throw new Error('File exceeds maximum supported chunk limit.');
      }
      for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_RAW_BYTES;
        const end = Math.min(buffer.byteLength, start + CHUNK_RAW_BYTES);
        const b64 = uint8ToBase64(buffer.subarray(start, end));
        const chunkId = `c_${String(i).padStart(4, '0')}`;
        const chunkRef = doc(db, 'chats', input.chat.id, 'messages', msgId, 'media_chunks', chunkId);
        await setDoc(chunkRef, {
          chatId: input.chat.id,
          messageId: msgId,
          senderId: uid,
          memberUids: members,
          chunkIndex: i,
          totalChunks,
          data: b64,
          createdAt: serverTimestamp(),
        });
        uploadedChunkRefs.push(chunkRef);
        input.onProgress?.(0.08 + ((i + 1) / totalChunks) * 0.82);
      }
      chunkCount = totalChunks;
    }

    let replyPreview: string | undefined;
    if (input.replyTo) {
      const rt = input.replyTo;
      replyPreview = (
        rt.messageType === 'IMAGE'
          ? 'Photo'
          : rt.messageType === 'GIF'
            ? 'GIF'
            : rt.messageType === 'STICKER'
              ? 'Sticker'
              : rt.messageType === 'VIDEO'
                ? `Video (${rt.mediaDurationSec ?? 0}s)`
                : rt.messageType === 'AUDIO'
                  ? `Voice message (${rt.mediaDurationSec ?? 0}s)`
                  : rt.messageType === 'DOCUMENT'
                    ? `Document: ${rt.mediaFileName || rt.text}`
                    : rt.text
      ).slice(0, 180);
    }

    const payload: Record<string, unknown> = {
      chatId: input.chat.id,
      senderId: uid,
      senderName: cleanSender,
      memberUids: members,
      messageType: input.messageType,
      text: cleanText,
      mediaChunkCount: chunkCount,
      mediaSizeBytes: input.file.size,
      mediaMimeType: effectiveMime,
      mediaFileName: effectiveFileName,
      mediaDownloadedBy: [uid],
      mediaPurged: !hasRemoteRecipients,
      reactions: {},
      starredBy: [],
      readBy: [uid],
      forwarded: false,
      edited: false,
      deletedForEveryone: false,
      burnAfterRead: false,
      deletedForUids: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (typeof input.mediaDurationSec === 'number') {
      payload.mediaDurationSec = Math.max(0, Math.min(3600, Math.round(input.mediaDurationSec)));
    }
    if (input.waveform && input.waveform.length > 0) {
      payload.waveform = input.waveform.slice(0, 40);
    }
    if (input.replyTo?.id) {
      payload.replyToMessageId = input.replyTo.id.slice(0, 128);
      payload.replyToSenderName = input.replyTo.senderName.slice(0, 80);
      if (replyPreview) payload.replyToPreview = replyPreview;
    }

    await setDoc(doc(db, 'chats', input.chat.id, 'messages', msgId), payload);

    const previewSummary = (
      input.messageType === 'IMAGE'
        ? cleanText
          ? `Photo: ${cleanText}`
          : 'Photo'
        : input.messageType === 'VIDEO'
          ? cleanText
            ? `Video: ${cleanText}`
            : `Video (${input.mediaDurationSec ?? 0}s)`
          : input.messageType === 'AUDIO'
            ? `Voice message (${input.mediaDurationSec ?? 0}s)`
            : input.messageType === 'DOCUMENT'
              ? `Document: ${effectiveFileName}`
              : cleanText
    ).slice(0, 500);

    await updateDoc(doc(db, 'chats', input.chat.id), {
      lastMessageText: previewSummary,
      lastMessageType: input.messageType,
      lastMessageSenderId: uid,
      lastMessageSenderName: cleanSender,
      lastMessageReadBy: [uid],
      typingUids: arrayRemove(uid),
      updatedAt: serverTimestamp(),
    });

    input.onProgress?.(1);
    return msgId;
  } catch (error) {
    // Clean up partially uploaded chunks on failure
    for (const ref of uploadedChunkRefs) {
      await deleteDoc(ref).catch(() => {});
    }
    await deleteLocalMedia(msgId).catch(() => {});
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function purgeMediaChunks(
  chatId: string,
  messageId: string,
  uid: string,
): Promise<void> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'chats', chatId, 'messages', messageId, 'media_chunks'),
        where('memberUids', 'array-contains', uid),
      ),
    );
    if (snap.empty) return;
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db);
      docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch {
    // Best-effort cleanup
  }
}

async function markMediaDownloadedAndMaybePurge(
  message: ChatMessage,
  uid: string,
): Promise<void> {
  if (!message.chatId || !message.id) return;
  try {
    const msgRef = doc(db, 'chats', message.chatId, 'messages', message.id);
    const prev = message.mediaDownloadedBy || [];
    const updated = Array.from(new Set([...prev, uid])).slice(0, 50);
    const requiredRecipients = (message.memberUids || []).filter((m) => m !== message.senderId);
    const allDelivered = requiredRecipients.every((m) => updated.includes(m));

    if (allDelivered && !message.mediaPurged) {
      await purgeMediaChunks(message.chatId, message.id, uid);
      const updates: Record<string, unknown> = {
        mediaDownloadedBy: arrayUnion(uid),
        mediaPurged: true,
        updatedAt: serverTimestamp(),
      };
      if (message.mediaData) updates.mediaData = deleteField();
      await updateDoc(msgRef, updates);
    } else if (!prev.includes(uid)) {
      await updateDoc(msgRef, {
        mediaDownloadedBy: arrayUnion(uid),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking delivery receipt
  }
}

export async function downloadChunkedMediaAndPurgeIfDelivered(
  message: ChatMessage,
  onProgress?: (fraction: number) => void,
): Promise<string | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;

  // Serve immediately from IndexedDB if already cached locally
  const cached = await getLocalMedia(message.id);
  if (cached) {
    onProgress?.(1);
    void markMediaDownloadedAndMaybePurge(message, uid);
    return cached.url;
  }

  if ((message.mediaChunkCount || 0) > 0 && !message.mediaPurged) {
    try {
      onProgress?.(0.08);
      const snap = await getDocs(
        query(
          collection(db, 'chats', message.chatId, 'messages', message.id, 'media_chunks'),
          where('memberUids', 'array-contains', uid),
        ),
      );
      const chunks = snap.docs
        .map((d) => d.data() as { chunkIndex?: number; data?: string })
        .sort((a, b) => (a.chunkIndex ?? 0) - (b.chunkIndex ?? 0));

      if (chunks.length === 0 || (message.mediaChunkCount && chunks.length < message.mediaChunkCount)) {
        return null;
      }

      const byteParts: Uint8Array[] = [];
      let totalLen = 0;
      for (let i = 0; i < chunks.length; i++) {
        const bytes = base64ToUint8(chunks[i].data || '');
        byteParts.push(bytes);
        totalLen += bytes.byteLength;
        onProgress?.(0.12 + ((i + 1) / chunks.length) * 0.82);
      }

      const merged = new Uint8Array(totalLen);
      let offset = 0;
      for (const part of byteParts) {
        merged.set(part, offset);
        offset += part.byteLength;
      }

      const mimeType = message.mediaMimeType || 'application/octet-stream';
      const fileName = message.mediaFileName || message.text || `verdechat_${message.id}`;
      const blob = new Blob([merged], { type: mimeType });
      const url = await saveLocalMedia({
        messageId: message.id,
        blob,
        mimeType,
        fileName,
        sizeBytes: blob.size,
        savedAt: Date.now(),
      });
      onProgress?.(1);
      void markMediaDownloadedAndMaybePurge(message, uid);
      return url;
    } catch {
      return null;
    }
  }

  return message.mediaData || null;
}

export async function toggleReaction(
  chatId: string,
  message: ChatMessage,
  emoji: string,
): Promise<void> {
  const uid = requireUid();
  const path = `chats/${chatId}/messages/${message.id}`;
  const reactions = { ...(message.reactions || {}) };
  if (reactions[uid] === emoji) delete reactions[uid];
  else reactions[uid] = emoji;
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', message.id), {
      reactions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleStarMessage(chatId: string, message: ChatMessage): Promise<void> {
  const uid = requireUid();
  const path = `chats/${chatId}/messages/${message.id}`;
  const isStarred = (message.starredBy || []).includes(uid);
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', message.id), {
      starredBy: isStarred ? arrayRemove(uid) : arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function votePoll(
  chatId: string,
  message: ChatMessage,
  optionIndex: number,
): Promise<void> {
  const uid = requireUid();
  const path = `chats/${chatId}/messages/${message.id}`;
  const updatedVotes = togglePollVoteMap(
    message.pollVotes,
    uid,
    optionIndex,
    Boolean(message.pollAllowMultiple),
  );
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', message.id), {
      pollVotes: updatedVotes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleSplitBillPaid(chatId: string, message: ChatMessage): Promise<void> {
  const uid = requireUid();
  const path = `chats/${chatId}/messages/${message.id}`;
  const paid = (message.splitPaidUids || []).includes(uid);
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', message.id), {
      splitPaidUids: paid ? arrayRemove(uid) : arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function editMessage(
  chatId: string,
  messageId: string,
  newText: string,
): Promise<void> {
  const clean = newText.trim().slice(0, 4000);
  if (!clean) return;
  const path = `chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      text: clean,
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMessageForEveryone(chatId: string, messageId: string): Promise<void> {
  const path = `chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      text: 'This message was deleted',
      messageType: 'TEXT',
      edited: false,
      deletedForEveryone: true,
      mediaData: deleteField(),
      mediaChunkCount: deleteField(),
      mediaSizeBytes: deleteField(),
      mediaMimeType: deleteField(),
      mediaFileName: deleteField(),
      mediaDownloadedBy: deleteField(),
      mediaPurged: deleteField(),
      mediaDurationSec: deleteField(),
      waveform: deleteField(),
      replyToMessageId: deleteField(),
      replyToSenderName: deleteField(),
      replyToPreview: deleteField(),
      reactions: {},
      starredBy: [],
      pollQuestion: deleteField(),
      pollOptions: deleteField(),
      pollVotes: deleteField(),
      pollAllowMultiple: deleteField(),
      locationName: deleteField(),
      latitude: deleteField(),
      longitude: deleteField(),
      burnAfterRead: false,
      effect: deleteField(),
      splitTotal: deleteField(),
      splitPaidUids: deleteField(),
      updatedAt: serverTimestamp(),
    });
    const uid = auth.currentUser?.uid;
    if (uid) {
      void purgeMediaChunks(chatId, messageId, uid);
    }
    void deleteLocalMedia(messageId);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMessageForMe(chatId: string, messageId: string): Promise<void> {
  const uid = requireUid();
  const path = `chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      deletedForUids: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markChatAsRead(chatId: string): Promise<void> {
  const uid = requireUid();
  try {
    await updateDoc(doc(db, 'chats', chatId), {
      lastMessageReadBy: arrayUnion(uid),
    });
  } catch {
    // Soft fail if chat already updated or deleted
  }
}

export async function markChatAsUnread(chatId: string): Promise<void> {
  const uid = requireUid();
  try {
    await updateDoc(doc(db, 'chats', chatId), {
      lastMessageReadBy: arrayRemove(uid),
    });
  } catch {
    // Soft fail if chat already updated or deleted
  }
}

export async function markMessageRead(chatId: string, messageId: string): Promise<void> {
  const uid = requireUid();
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      readBy: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient read receipt errors
  }
}

export async function toggleChatFlag(
  chat: ChatThread,
  field: 'pinnedBy' | 'archivedBy' | 'mutedBy' | 'favoritedBy',
): Promise<void> {
  const uid = requireUid();
  const list = chat[field] || [];
  const has = list.includes(uid);
  try {
    await updateDoc(doc(db, 'chats', chat.id), {
      [field]: has ? arrayRemove(uid) : arrayUnion(uid),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chat.id}`);
  }
}

export async function pinMessageToChat(chatId: string, message: ChatMessage | null): Promise<void> {
  try {
    if (!message) {
      await updateDoc(doc(db, 'chats', chatId), {
        pinnedMessageId: deleteField(),
        pinnedMessagePreview: deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const preview = (
        message.text ||
        (message.messageType === 'IMAGE'
          ? 'Photo'
          : message.messageType === 'STICKER'
            ? 'Sticker'
            : message.messageType === 'POLL'
              ? message.pollQuestion || 'Poll'
              : message.messageType)
      ).slice(0, 180);
      await updateDoc(doc(db, 'chats', chatId), {
        pinnedMessageId: message.id,
        pinnedMessagePreview: preview,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}`);
  }
}

export async function updateTypingStatus(chatId: string, isTyping: boolean): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'chats', chatId), {
      typingUids: isTyping ? arrayUnion(uid) : arrayRemove(uid),
    });
  } catch {
    // Non-blocking typing update
  }
}

export async function setDisappearingTimer(chatId: string, seconds: number): Promise<void> {
  try {
    await updateDoc(doc(db, 'chats', chatId), {
      disappearingSeconds: Math.max(0, Math.min(7776000, Math.round(seconds))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}`);
  }
}

export async function updateGroupInfo(
  chatId: string,
  title: string,
  description: string,
  avatarUrl?: string | null,
): Promise<void> {
  const payload: Record<string, unknown> = {
    title: title.trim().slice(0, 100),
    description: description.trim().slice(0, 300),
    updatedAt: serverTimestamp(),
  };
  if (avatarUrl && avatarUrl.length <= 245000) {
    payload.avatarUrl = avatarUrl;
  } else if (avatarUrl === null) {
    payload.avatarUrl = deleteField();
  }
  try {
    await updateDoc(doc(db, 'chats', chatId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}`);
  }
}

export async function updateGroupPermissions(
  chatId: string,
  updates: Partial<
    Pick<
      ChatThread,
      | 'editSettingsAdminsOnly'
      | 'sendMessagesAdminsOnly'
      | 'addMembersAdminsOnly'
      | 'approveNewMembers'
    >
  >,
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.editSettingsAdminsOnly !== undefined) {
    payload.editSettingsAdminsOnly = Boolean(updates.editSettingsAdminsOnly);
  }
  if (updates.sendMessagesAdminsOnly !== undefined) {
    payload.sendMessagesAdminsOnly = Boolean(updates.sendMessagesAdminsOnly);
  }
  if (updates.addMembersAdminsOnly !== undefined) {
    payload.addMembersAdminsOnly = Boolean(updates.addMembersAdminsOnly);
  }
  if (updates.approveNewMembers !== undefined) {
    payload.approveNewMembers = Boolean(updates.approveNewMembers);
  }
  try {
    await updateDoc(doc(db, 'chats', chatId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}`);
  }
}

export async function addGroupMembers(chat: ChatThread, members: UserPublic[]): Promise<void> {
  const nextUids = Array.from(new Set([...chat.memberUids, ...members.map((m) => m.userId)])).slice(
    0,
    50,
  );
  const nextNames = { ...(chat.memberNames || {}) };
  for (const m of members) nextNames[m.userId] = m.displayName.slice(0, 80);
  try {
    await updateDoc(doc(db, 'chats', chat.id), {
      memberUids: nextUids,
      memberNames: nextNames,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chat.id}`);
  }
}

export async function removeGroupMember(chat: ChatThread, targetUid: string): Promise<void> {
  const nextUids = chat.memberUids.filter((u) => u !== targetUid);
  const nextAdmins = chat.adminUids.filter((u) => u !== targetUid);
  const nextNames = { ...(chat.memberNames || {}) };
  delete nextNames[targetUid];
  try {
    await updateDoc(doc(db, 'chats', chat.id), {
      memberUids: nextUids,
      adminUids: nextAdmins.length > 0 ? nextAdmins : nextUids.slice(0, 1),
      memberNames: nextNames,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chat.id}`);
  }
}

export async function toggleGroupAdmin(chat: ChatThread, targetUid: string): Promise<void> {
  const isAdmin = chat.adminUids.includes(targetUid);
  const nextAdmins = isAdmin
    ? chat.adminUids.filter((u) => u !== targetUid)
    : Array.from(new Set([...chat.adminUids, targetUid])).slice(0, 20);
  if (nextAdmins.length === 0) return;
  try {
    await updateDoc(doc(db, 'chats', chat.id), {
      adminUids: nextAdmins,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chat.id}`);
  }
}

export async function exitGroup(chat: ChatThread, currentUserName: string): Promise<void> {
  const uid = requireUid();
  const nextUids = chat.memberUids.filter((u) => u !== uid);
  const nextAdmins = chat.adminUids.filter((u) => u !== uid);
  const nextNames = { ...(chat.memberNames || {}) };
  delete nextNames[uid];
  try {
    if (nextUids.length === 0) {
      await deleteDoc(doc(db, 'chats', chat.id));
    } else {
      await updateDoc(doc(db, 'chats', chat.id), {
        memberUids: nextUids,
        adminUids: nextAdmins.length > 0 ? nextAdmins : nextUids.slice(0, 1),
        memberNames: nextNames,
        lastMessageText: `${currentUserName} left the group`,
        lastMessageType: 'SYSTEM',
        lastMessageSenderId: uid,
        lastMessageSenderName: currentUserName.slice(0, 80),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chat.id}`);
  }
}

export async function deleteGroup(chatId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'chats', chatId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chats/${chatId}`);
  }
}

export async function postStatus(params: {
  authorName: string;
  authorPhotoUrl?: string | null;
  statusType: StatusType;
  text: string;
  backgroundColorHex: number;
  mediaData?: string | null;
  songData?: string | null;
  songTitle?: string | null;
  songArtist?: string | null;
  songDurationSec?: number | null;
  audienceMode?: AudienceMode;
  allowedUids?: string[];
}): Promise<void> {
  const uid = requireUid();
  const statusId = makeId('st', 16);
  const mode: AudienceMode =
    params.audienceMode === 'ONLY' || params.audienceMode === 'EXCEPT' ? params.audienceMode : 'ALL';
  const visibility = mode === 'ALL' ? 'PUBLIC' : 'PRIVATE';
  const payload: Record<string, unknown> = {
    authorId: uid,
    authorName: (params.authorName.trim() || 'You').slice(0, 80),
    statusType: params.statusType,
    text: params.text.trim().slice(0, 500),
    backgroundColorHex: Math.trunc(params.backgroundColorHex),
    visibility,
    audienceMode: mode,
    allowedUids:
      mode === 'ALL'
        ? []
        : Array.from(new Set([...(params.allowedUids || []).filter(Boolean), uid])).slice(0, 200),
    viewedBy: [],
    viewerTimestamps: {},
    reactions: {},
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.authorPhotoUrl && params.authorPhotoUrl.length <= 245000) {
    payload.authorPhotoUrl = params.authorPhotoUrl;
  }
  if (params.mediaData && params.mediaData.length <= 895000) {
    payload.mediaData = params.mediaData;
  }
  if (params.songData && params.songData.length <= 695000) {
    payload.songData = params.songData;
    if (params.songTitle) payload.songTitle = params.songTitle.trim().slice(0, 100);
    if (params.songArtist) payload.songArtist = params.songArtist.trim().slice(0, 80);
    if (typeof params.songDurationSec === 'number' && Number.isFinite(params.songDurationSec)) {
      payload.songDurationSec = Math.max(0, Math.min(600, Math.round(params.songDurationSec)));
    }
  }
  try {
    await setDoc(doc(db, 'statuses', statusId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `statuses/${statusId}`);
  }
}

export async function markStatusViewed(status: StatusUpdate): Promise<void> {
  const uid = requireUid();
  if (status.authorId === uid || (status.viewedBy || []).includes(uid)) return;
  try {
    const nextTs = { ...(status.viewerTimestamps || {}), [uid]: Date.now() };
    await updateDoc(doc(db, 'statuses', status.id), {
      viewedBy: arrayUnion(uid),
      viewerTimestamps: nextTs,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Soft fail on view tracking
  }
}

export async function toggleStatusReaction(status: StatusUpdate, emoji: string): Promise<void> {
  const uid = requireUid();
  const reactions = { ...(status.reactions || {}) };
  if (reactions[uid] === emoji) delete reactions[uid];
  else reactions[uid] = emoji;
  try {
    await updateDoc(doc(db, 'statuses', status.id), {
      reactions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `statuses/${status.id}`);
  }
}

export async function deleteStatus(statusId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'statuses', statusId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `statuses/${statusId}`);
  }
}

const purgedExpiredStatusIds = new Set<string>();

export async function purgeExpiredOwnStatuses(statuses?: StatusUpdate[]): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const nowMs = Date.now();
  try {
    let candidates: StatusUpdate[] = [];
    if (statuses) {
      candidates = statuses.filter((s) => s.authorId === uid && isStatusExpiredAt(s, nowMs));
    } else {
      const snap = await getDocs(query(collection(db, 'statuses'), where('authorId', '==', uid)));
      candidates = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data({ serverTimestamps: 'estimate' }) as Omit<StatusUpdate, 'id'>),
        }))
        .filter((s) => isStatusExpiredAt(s, nowMs));
    }
    for (const st of candidates) {
      if (!st.id || purgedExpiredStatusIds.has(st.id)) continue;
      purgedExpiredStatusIds.add(st.id);
      try {
        await deleteDoc(doc(db, 'statuses', st.id));
      } catch {
        purgedExpiredStatusIds.delete(st.id);
      }
    }
  } catch {
    // Soft fail on background expiry cleanup
  }
}

export async function createChannel(name: string, description: string): Promise<string> {
  const uid = requireUid();
  const channelId = makeId('ch', 16);
  try {
    await setDoc(doc(db, 'channels', channelId), {
      ownerId: uid,
      name: name.trim().slice(0, 80),
      description: description.trim().slice(0, 300),
      visibility: 'PUBLIC',
      followerUids: [uid],
      followerCount: 1,
      lastPostText: 'Channel created',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return channelId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `channels/${channelId}`);
  }
}

export async function toggleFollowChannel(channel: Channel): Promise<void> {
  const uid = requireUid();
  const following = (channel.followerUids || []).includes(uid);
  const nextFollowers = following
    ? channel.followerUids.filter((u) => u !== uid)
    : Array.from(new Set([...(channel.followerUids || []), uid])).slice(0, 200);
  try {
    await updateDoc(doc(db, 'channels', channel.id), {
      followerUids: nextFollowers,
      followerCount: nextFollowers.length,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `channels/${channel.id}`);
  }
}

export async function postToChannel(channelId: string, text: string): Promise<void> {
  const uid = requireUid();
  const clean = text.trim().slice(0, 2000);
  if (!clean) return;
  const postId = makeId('cp', 16);
  try {
    await setDoc(doc(db, 'channels', channelId, 'posts', postId), {
      channelId,
      ownerId: uid,
      text: clean,
      visibility: 'PUBLIC',
      reactions: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'channels', channelId), {
      lastPostText: clean.slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `channels/${channelId}/posts/${postId}`);
  }
}

export async function toggleChannelPostReaction(
  channelId: string,
  postId: string,
  currentReactions: Record<string, string>,
  emoji: string,
): Promise<void> {
  const uid = requireUid();
  const next = { ...(currentReactions || {}) };
  if (next[uid] === emoji) delete next[uid];
  else next[uid] = emoji;
  try {
    await updateDoc(doc(db, 'channels', channelId, 'posts', postId), {
      reactions: next,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `channels/${channelId}/posts/${postId}`);
  }
}

export async function createCommunity(params: {
  name: string;
  description: string;
  announcementText: string;
  linkedGroupIds: string[];
  avatarUrl?: string | null;
}): Promise<string> {
  const uid = requireUid();
  const communityId = makeId('com', 16);
  const payload: Record<string, unknown> = {
    ownerId: uid,
    name: params.name.trim().slice(0, 100),
    description: params.description.trim().slice(0, 300),
    memberUids: [uid],
    linkedGroupIds: params.linkedGroupIds.slice(0, 20),
    announcementText: (params.announcementText.trim() || 'Welcome to the community!').slice(0, 500),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.avatarUrl && params.avatarUrl.length <= 245000) {
    payload.avatarUrl = params.avatarUrl;
  }
  try {
    await setDoc(doc(db, 'communities', communityId), payload);
    return communityId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `communities/${communityId}`);
  }
}

export async function updateCommunity(
  community: Community,
  updates: Partial<
    Pick<Community, 'name' | 'description' | 'announcementText' | 'linkedGroupIds' | 'avatarUrl'>
  >,
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 100);
  if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 300);
  if (updates.announcementText !== undefined) {
    payload.announcementText = updates.announcementText.trim().slice(0, 500);
  }
  if (updates.linkedGroupIds !== undefined) {
    payload.linkedGroupIds = updates.linkedGroupIds.slice(0, 20);
  }
  if (updates.avatarUrl && updates.avatarUrl.length <= 245000) {
    payload.avatarUrl = updates.avatarUrl;
  } else if (updates.avatarUrl === null) {
    payload.avatarUrl = deleteField();
  }
  try {
    await updateDoc(doc(db, 'communities', community.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `communities/${community.id}`);
  }
}

export async function deleteCommunity(communityId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'communities', communityId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `communities/${communityId}`);
  }
}

export async function logCall(params: {
  peerUid: string;
  peerName: string;
  peerPhotoUrl?: string | null;
  callType: CallType;
  direction: CallDirection;
  durationSeconds: number;
  postInChat?: boolean;
}): Promise<void> {
  const uid = requireUid();
  const callId = makeId('call', 16);
  const safePeerUid = params.peerUid.slice(0, 128);
  const safeDuration = Math.max(0, Math.min(86400, Math.round(params.durationSeconds)));
  const payload: Record<string, unknown> = {
    userId: uid,
    peerUid: safePeerUid,
    peerName: params.peerName.slice(0, 80),
    callType: params.callType,
    direction: params.direction,
    durationSeconds: safeDuration,
    createdAt: serverTimestamp(),
  };
  if (params.peerPhotoUrl && params.peerPhotoUrl.length <= 245000) {
    payload.peerPhotoUrl = params.peerPhotoUrl;
  }
  try {
    await setDoc(doc(db, 'users', uid, 'calls', callId), payload);

    // Also add a WhatsApp-style CALL log bubble inside the direct chat thread
    if ((params.postInChat ?? true) && safePeerUid && safePeerUid !== uid) {
      try {
        const myChats = await getDocs(
          query(collection(db, 'chats'), where('memberUids', 'array-contains', uid)),
        );
        const directChatDoc = myChats.docs.find((d) => {
          const data = d.data();
          const members = (data.memberUids as string[] | undefined) || [];
          return data.chatType === 'DIRECT' && members.length === 2 && members.includes(safePeerUid);
        });
        if (directChatDoc) {
          const chatId = directChatDoc.id;
          const chatData = directChatDoc.data();
          const members = Array.from(
            new Set(((chatData.memberUids as string[] | undefined) || [uid, safePeerUid])),
          ).slice(0, 50);
          const memberNames = (chatData.memberNames as Record<string, string> | undefined) || {};
          const senderName = (
            auth.currentUser?.displayName?.trim() ||
            memberNames[uid] ||
            'You'
          ).slice(0, 80);
          const kindLabel = params.callType === 'VIDEO' ? 'Video call' : 'Voice call';
          let summaryText = kindLabel;
          if (params.direction === 'MISSED') {
            summaryText = `Missed ${kindLabel.toLowerCase()}`;
          } else if (safeDuration > 0) {
            const mins = Math.floor(safeDuration / 60);
            const secs = safeDuration % 60;
            const durText = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
            summaryText = `${kindLabel} • ${durText}`;
          } else if (params.direction === 'OUTGOING') {
            summaryText = `${kindLabel} • No answer`;
          }

          const msgId = makeId('m_call', 14);
          await setDoc(doc(db, 'chats', chatId, 'messages', msgId), {
            chatId,
            senderId: uid,
            senderName,
            memberUids: members,
            messageType: 'CALL',
            text: summaryText.slice(0, 200),
            mediaDurationSec: Math.min(3600, safeDuration),
            mediaMimeType: params.callType,
            mediaFileName: params.direction,
            reactions: {},
            starredBy: [],
            readBy: [uid],
            forwarded: false,
            edited: false,
            deletedForEveryone: false,
            deletedForUids: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'chats', chatId), {
            lastMessageText: summaryText.slice(0, 500),
            lastMessageType: 'CALL',
            lastMessageSenderId: uid,
            lastMessageSenderName: senderName,
            lastMessageReadBy: [uid],
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-blocking in-chat call bubble
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/calls/${callId}`);
  }
}

export function makeCallSessionId(): string {
  return makeId('cs', 16);
}

export async function createCallSession(params: {
  sessionId?: string;
  callerName: string;
  callerPhotoUrl?: string | null;
  callee: UserPublic;
  callType: CallType;
  offerSdp?: string;
}): Promise<string> {
  const uid = requireUid();
  const sessionId = params.sessionId || makeCallSessionId();
  const safeCallerName = (params.callerName.trim() || 'VerdeChat User').slice(0, 80);
  const safeCalleeName = (params.callee.displayName.trim() || 'VerdeChat User').slice(0, 80);
  const payload: Record<string, unknown> = {
    callerUid: uid,
    callerName: safeCallerName,
    calleeUid: params.callee.userId,
    calleeName: safeCalleeName,
    memberUids: [uid, params.callee.userId],
    callType: params.callType,
    status: 'RINGING',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.callerPhotoUrl && params.callerPhotoUrl.length <= 245000) {
    payload.callerPhotoUrl = params.callerPhotoUrl;
  }
  if (params.callee.photoUrl && params.callee.photoUrl.length <= 245000) {
    payload.calleePhotoUrl = params.callee.photoUrl;
  }
  if (params.offerSdp) payload.offerSdp = params.offerSdp.slice(0, 29000);
  try {
    await setDoc(doc(db, 'call_sessions', sessionId), payload);
    return sessionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `call_sessions/${sessionId}`);
  }
}

export async function answerCallSession(sessionId: string, answerSdp: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'call_sessions', sessionId), {
      status: 'CONNECTED',
      answerSdp: answerSdp.slice(0, 29000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `call_sessions/${sessionId}`);
  }
}

export async function updateCallSessionStatus(sessionId: string, status: CallStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'call_sessions', sessionId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Session may already be ended/deleted
  }
}

export async function sendIceCandidate(params: {
  sessionId: string;
  memberUids: string[];
  sdpMid: string;
  sdpMLineIndex: number;
  candidate: string;
}): Promise<void> {
  const trimmedCandidate = params.candidate.trim().slice(0, 2000);
  if (!trimmedCandidate) return;
  const uid = requireUid();
  const candId = makeId('ice', 16);
  try {
    await setDoc(doc(db, 'call_sessions', params.sessionId, 'candidates', candId), {
      sessionId: params.sessionId,
      senderId: uid,
      memberUids: params.memberUids.slice(0, 2),
      sdpMid: (params.sdpMid || '0').slice(0, 50),
      sdpMLineIndex: Math.max(0, Math.min(32, Math.round(params.sdpMLineIndex))),
      candidate: trimmedCandidate,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Ignore ICE candidate write failures after call ends
  }
}

export async function saveChatList(name: string, chatIds: string[], existingId?: string): Promise<void> {
  const uid = requireUid();
  const id = existingId || makeId('list', 12);
  try {
    if (existingId) {
      await updateDoc(doc(db, 'users', uid, 'chat_lists', id), {
        name: name.trim().slice(0, 40),
        chatIds: chatIds.slice(0, 100),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'chat_lists', id), {
        name: name.trim().slice(0, 40),
        chatIds: chatIds.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/chat_lists/${id}`);
  }
}

export async function deleteChatList(listId: string): Promise<void> {
  const uid = requireUid();
  try {
    await deleteDoc(doc(db, 'users', uid, 'chat_lists', listId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/chat_lists/${listId}`);
  }
}

export async function saveScheduledMessage(params: {
  chatId: string;
  text: string;
  sendAtMillis: number;
  burnAfterRead?: boolean;
  effect?: string | null;
}): Promise<void> {
  const uid = requireUid();
  const id = makeId('sch', 12);
  const payload: Record<string, unknown> = {
    chatId: params.chatId.slice(0, 128),
    text: params.text.trim().slice(0, 4000),
    sendAtMillis: Math.round(params.sendAtMillis),
    burnAfterRead: Boolean(params.burnAfterRead),
    createdAt: serverTimestamp(),
  };
  if (params.effect) payload.effect = params.effect.slice(0, 30);
  try {
    await setDoc(doc(db, 'users', uid, 'scheduled_messages', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/scheduled_messages/${id}`);
  }
}

export async function deleteScheduledMessage(schedId: string): Promise<void> {
  const uid = requireUid();
  try {
    await deleteDoc(doc(db, 'users', uid, 'scheduled_messages', schedId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/scheduled_messages/${schedId}`);
  }
}

async function savedStickerIdFor(url: string): Promise<string> {
  const clean = url.trim();
  const data = new TextEncoder().encode(clean);
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashHex = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 24);
    return `stk_${hashHex}`;
  }
  // Deterministic fallback hash if subtle crypto is unavailable
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  const part3 = ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0');
  return `stk_${part1}${part2}${part3}`;
}

export async function recordStickerUsed(url: string, title: string): Promise<void> {
  const uid = requireUid();
  const cleanUrl = url.trim();
  if (!cleanUrl || cleanUrl.length > 900_000) return;
  const cleanTitle = (title.trim() || 'Sticker').slice(0, 100);
  const id = await savedStickerIdFor(cleanUrl);
  const path = `users/${uid}/saved_stickers/${id}`;
  const nowMs = Date.now();
  try {
    const ref = doc(db, 'users', uid, 'saved_stickers', id);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        title: cleanTitle,
        lastUsedMillis: nowMs,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        url: cleanUrl,
        title: cleanTitle,
        isFavorite: false,
        lastUsedMillis: nowMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleStickerFavorite(
  url: string,
  title: string,
  makeFavorite: boolean,
): Promise<void> {
  const uid = requireUid();
  const cleanUrl = url.trim();
  if (!cleanUrl || cleanUrl.length > 900_000) {
    throw new Error('Invalid sticker source.');
  }
  const cleanTitle = (title.trim() || 'Sticker').slice(0, 100);
  const id = await savedStickerIdFor(cleanUrl);
  const path = `users/${uid}/saved_stickers/${id}`;
  const nowMs = Date.now();
  try {
    const ref = doc(db, 'users', uid, 'saved_stickers', id);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        title: cleanTitle,
        isFavorite: makeFavorite,
        lastUsedMillis: nowMs,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        url: cleanUrl,
        title: cleanTitle,
        isFavorite: makeFavorite,
        lastUsedMillis: nowMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSavedSticker(stickerId: string): Promise<void> {
  const uid = requireUid();
  try {
    await deleteDoc(doc(db, 'users', uid, 'saved_stickers', stickerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/saved_stickers/${stickerId}`);
  }
}

export function isCurrentUserAdmin(): boolean {
  const user = auth.currentUser;
  if (!user || !user.email) return false;
  return user.email.toLowerCase() === VERDE_ADMIN_EMAIL.toLowerCase() && user.emailVerified;
}

export async function submitFeedbackReport(params: {
  category: FeedbackCategory;
  subject: string;
  message: string;
  userName: string;
}): Promise<void> {
  const uid = requireUid();
  const user = auth.currentUser;
  const cleanSubject = params.subject.trim().slice(0, 120);
  const cleanMessage = params.message.trim().slice(0, 2000);
  if (!cleanSubject) throw new Error('Please enter a brief subject.');
  if (!cleanMessage) throw new Error('Please describe your feedback or bug report.');
  const cleanName = (
    params.userName.trim() ||
    user?.displayName?.trim() ||
    'VerdeChat User'
  ).slice(0, 80);
  const reportId = makeId('fb', 18);
  const path = `feedback_reports/${reportId}`;
  const deviceInfo =
    typeof navigator !== 'undefined'
      ? `Web · ${(navigator.platform || 'Browser').slice(0, 40)}`
      : 'Web Browser';

  const payload: Record<string, unknown> = {
    userId: uid,
    userName: cleanName,
    category: params.category,
    subject: cleanSubject,
    message: cleanMessage,
    status: 'OPEN',
    appVersion: 'Web 1.0',
    deviceInfo: deviceInfo.slice(0, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (user?.email?.trim()) {
    payload.userEmail = user.email.trim().slice(0, 200);
  }
  try {
    await setDoc(doc(db, 'feedback_reports', reportId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function updateFeedbackReportStatus(
  reportId: string,
  status: FeedbackStatus,
  adminNote?: string | null,
): Promise<void> {
  requireUid();
  if (!isCurrentUserAdmin()) throw new Error('Admin access required.');
  const path = `feedback_reports/${reportId}`;
  const cleanNote = (adminNote || '').trim().slice(0, 1000);
  const updates: Record<string, unknown> = {
    status,
    adminNote: cleanNote ? cleanNote : deleteField(),
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, 'feedback_reports', reportId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function deleteFeedbackReport(reportId: string): Promise<void> {
  requireUid();
  if (!isCurrentUserAdmin()) throw new Error('Admin access required.');
  try {
    await deleteDoc(doc(db, 'feedback_reports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `feedback_reports/${reportId}`);
    throw error;
  }
}


