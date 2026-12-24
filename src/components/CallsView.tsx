import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  Video,
  VideoOff,
} from 'lucide-react';
import { formatDuration, formatRelativeTime } from '../lib/media';
import type { CallLog, CallSession, CallType, UserPublic } from '../types';
import { Avatar } from './Avatar';

interface CallsViewProps {
  callLogs: CallLog[];
  publicUsers: UserPublic[];
  myUid: string;
  onStartCall: (peer: UserPublic, callType: CallType) => void;
}

export function CallsView({ callLogs, publicUsers, myUid, onStartCall }: CallsViewProps) {
  const contacts = publicUsers.filter((u) => u.userId !== myUid);

  return (
    <div className="flex h-full w-full flex-col lg:flex-row bg-white dark:bg-[#111B21]">
      <div className="flex h-full w-full lg:w-[380px] shrink-0 flex-col border-r border-[#E9EDEF] dark:border-[#222D34]">
        <header className="flex h-[60px] shrink-0 items-center justify-between border-b border-[#E9EDEF] dark:border-[#222D34] px-4">
          <h2 className="font-display text-xl font-bold tracking-tight">Calls</h2>
        </header>
        <div className="flex-1 overflow-y-auto vc-scroll">
          <div className="px-4 py-3 text-xs font-semibold text-[#667781] dark:text-[#8696A0]">
            Recent
          </div>
          {callLogs.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-[#667781] dark:text-[#8696A0]">
              No calls yet. Pick a contact to start a voice or video call.
            </p>
          ) : (
            callLogs.map((log, idx) => {
              const peer: UserPublic = publicUsers.find((u) => u.userId === log.peerUid) || {
                id: log.peerUid,
                userId: log.peerUid,
                displayName: log.peerName || 'VerdeChat User',
                about: '',
                photoUrl: log.peerPhotoUrl || undefined,
                discoverable: true,
                online: false,
                createdAt: log.createdAt ?? null,
                updatedAt: log.createdAt ?? null,
              };
              return (
                <div
                  key={log.id}
                  style={{ animationDelay: `${Math.min(idx, 10) * 35}ms` }}
                  className="vc-row-in vc-row-press flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60"
                >
                  <Avatar name={log.peerName} src={log.peerPhotoUrl} size={42} />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-sm font-medium ${
                        log.direction === 'MISSED' ? 'text-red-500' : ''
                      }`}
                    >
                      {log.peerName}
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-[#667781] dark:text-[#8696A0]">
                      {log.direction === 'MISSED' ? (
                        <PhoneMissed className="h-3.5 w-3.5 text-red-500" />
                      ) : log.direction === 'INCOMING' ? (
                        <PhoneIncoming className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <PhoneOutgoing className="h-3.5 w-3.5 text-emerald-500" />
                      )}
                      <span>{formatRelativeTime(log.createdAt)}</span>
                      {log.durationSeconds > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {formatDuration(log.durationSeconds)}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartCall(peer, log.callType)}
                    className="vc-press flex h-9 w-9 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
                    style={{ color: 'var(--vc-accent)' }}
                    title={`Call ${peer.displayName}`}
                    aria-label={`Call ${peer.displayName}`}
                  >
                    {log.callType === 'VIDEO' ? (
                      <Video className="h-4 w-4" />
                    ) : (
                      <Phone className="h-4 w-4" />
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Contacts quick call grid */}
      <div className="flex-1 overflow-y-auto vc-scroll bg-[#F7F8FA] dark:bg-[#0B141A] p-6">
        <h3 className="font-display text-base font-semibold mb-4">Start a call</h3>
        {contacts.length === 0 ? (
          <p className="text-sm text-[#667781] dark:text-[#8696A0]">
            Other VerdeChat users will appear here once they sign in.
          </p>
        ) : (
          <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
            {contacts.map((user, idx) => (
              <div
                key={user.userId}
                style={{ animationDelay: `${Math.min(idx, 10) * 40}ms` }}
                className="vc-card-rise vc-card-hover flex items-center justify-between rounded-xl border border-[#E9EDEF] dark:border-[#222D34] bg-white dark:bg-[#111B21] p-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={user.displayName} src={user.photoUrl} size={40} online={user.online} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{user.displayName}</p>
                    <p className="truncate text-xs text-[#667781] dark:text-[#8696A0]">
                      {user.online ? 'Online' : 'Offline'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onStartCall(user, 'VOICE')}
                    className="vc-press flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
                    style={{ color: 'var(--vc-accent)' }}
                    title="Voice call"
                  >
                    <Phone className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCall(user, 'VIDEO')}
                    className="vc-press flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]"
                    style={{ color: 'var(--vc-accent)' }}
                    title="Video call"
                  >
                    <Video className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface ActiveCallOverlayProps {
  session: CallSession;
  myUid: string;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  muted: boolean;
  cameraOff: boolean;
  durationSec: number;
  statusNote?: string | null;
  onAccept: () => void;
  onDecline: () => void;
  onHangup: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
}

export function ActiveCallOverlay({
  session,
  myUid,
  localStream,
  remoteStream,
  muted,
  cameraOff,
  durationSec,
  statusNote,
  onAccept,
  onDecline,
  onHangup,
  onToggleMute,
  onToggleCamera,
}: ActiveCallOverlayProps) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const isIncomingRinging = session.calleeUid === myUid && session.status === 'RINGING';
  const waitingForOffer = isIncomingRinging && !session.offerSdp;
  const peerName = session.callerUid === myUid ? session.calleeName : session.callerName;
  const peerPhoto = session.callerUid === myUid ? session.calleePhotoUrl : session.callerPhotoUrl;

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
      void localVideoRef.current.play().catch(() => {});
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
      void remoteVideoRef.current.play().catch(() => {});
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      void remoteAudioRef.current.play().catch(() => {});
    }
  }, [remoteStream]);

  return (
    <div className="vc-modal-backdrop fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#0B141A] p-8 text-white">
      <audio ref={remoteAudioRef} autoPlay playsInline />
      {session.callType === 'VIDEO' && remoteStream && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="absolute inset-0 h-full w-full object-cover opacity-90"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/70 pointer-events-none" />

      <div className="relative z-10 text-center">
        <p className="text-xs uppercase tracking-wider text-emerald-300">
          {session.callType === 'VIDEO' ? 'Video call' : 'Voice call'}
        </p>
        <h3 className="mt-1 font-display text-2xl font-bold">{peerName}</h3>
        <p className="mt-1 font-mono-tabular text-sm text-white/75">
          {statusNote
            ? statusNote
            : session.status === 'CONNECTED'
              ? formatDuration(durationSec)
              : isIncomingRinging
                ? waitingForOffer
                  ? 'Connecting…'
                  : 'Incoming call…'
                : 'Calling…'}
        </p>
      </div>

      {session.callType === 'VIDEO' && localStream ? (
        <video
          ref={localVideoRef}
          autoPlay
          muted
          playsInline
          className="relative z-10 h-44 w-32 rounded-xl border border-white/20 object-cover shadow-xl"
        />
      ) : (
        <div className="relative z-10">
          {session.status !== 'CONNECTED' && (
            <>
              <span className="vc-ring-wave" aria-hidden="true" />
              <span className="vc-ring-wave vc-ring-wave-delay" aria-hidden="true" />
            </>
          )}
          <Avatar name={peerName} src={peerPhoto} size={120} />
        </div>
      )}

      <div className="relative z-10 flex items-center gap-4">
        {isIncomingRinging ? (
          <>
            <button
              type="button"
              onClick={onDecline}
              className="vc-press flex h-14 w-14 items-center justify-center rounded-full bg-red-600 hover:bg-red-700"
              aria-label="Decline call"
            >
              <PhoneOff className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={onAccept}
              disabled={waitingForOffer}
              className="vc-press flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] hover:bg-[#1fba58] disabled:opacity-50"
              aria-label={waitingForOffer ? 'Connecting call' : 'Accept call'}
            >
              <Phone className="h-6 w-6" />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onToggleMute}
              className={`vc-press flex h-12 w-12 items-center justify-center rounded-full ${
                muted ? 'bg-white text-[#111B21]' : 'bg-white/15 hover:bg-white/25'
              }`}
              aria-label={muted ? 'Unmute' : 'Mute'}
            >
              {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
            {session.callType === 'VIDEO' && (
              <button
                type="button"
                onClick={onToggleCamera}
                className={`vc-press flex h-12 w-12 items-center justify-center rounded-full ${
                  cameraOff ? 'bg-white text-[#111B21]' : 'bg-white/15 hover:bg-white/25'
                }`}
                aria-label={cameraOff ? 'Turn camera on' : 'Turn camera off'}
              >
                {cameraOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
              </button>
            )}
            <button
              type="button"
              onClick={onHangup}
              className="vc-press flex h-14 w-14 items-center justify-center rounded-full bg-red-600 hover:bg-red-700"
              aria-label="End call"
            >
              <PhoneOff className="h-6 w-6" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
