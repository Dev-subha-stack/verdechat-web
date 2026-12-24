import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import type { CallType, IceCandidateRecord } from '../types';
import { answerCallSession, sendIceCandidate } from './firestore';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export function describeMediaError(err: unknown): string {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return 'Calling requires microphone access over a secure HTTPS connection in a supported browser.';
  }
  const name = err instanceof DOMException || err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone/camera access was denied. Allow permission in your browser settings and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone or camera was found on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your microphone or camera is currently in use by another app or tab.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Could not access microphone or camera for this call.';
}

export class WebRtcCallController {
  pc: RTCPeerConnection | null = null;
  localStream: MediaStream | null = null;
  remoteStream: MediaStream = new MediaStream();
  private unsubCandidates: (() => void) | null = null;
  private addedCandidates = new Set<string>();
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private pendingLocalCandidates: Array<{
    sdpMid: string;
    sdpMLineIndex: number;
    candidate: string;
  }> = [];
  private sessionReady = false;
  private activeSessionId: string | null = null;
  private activeMemberUids: string[] = [];

  async initLocalMedia(
    callType: CallType,
  ): Promise<{ stream: MediaStream; effectiveCallType: CallType; fellBackToAudio: boolean }> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error(
        'Calling requires microphone access over a secure HTTPS connection in a supported browser.',
      );
    }
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callType === 'VIDEO',
      });
      return { stream: this.localStream, effectiveCallType: callType, fellBackToAudio: false };
    } catch (err) {
      const name = err instanceof DOMException || err instanceof Error ? err.name : '';
      // If a video call fails because no camera exists or camera is busy, gracefully fall back to voice.
      if (
        callType === 'VIDEO' &&
        (name === 'NotFoundError' ||
          name === 'DevicesNotFoundError' ||
          name === 'NotReadableError' ||
          name === 'OverconstrainedError')
      ) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        return { stream: this.localStream, effectiveCallType: 'VOICE', fellBackToAudio: true };
      }
      throw err;
    }
  }

  private createPeerConnection(
    sessionId: string,
    memberUids: string[],
    onRemoteTrack: (s: MediaStream) => void,
    deferLocalCandidates = false,
  ) {
    this.activeSessionId = sessionId;
    this.activeMemberUids = memberUids;
    this.sessionReady = !deferLocalCandidates;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.pc = pc;
    this.localStream?.getTracks().forEach((track) => pc.addTrack(track, this.localStream!));

    pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((track) => {
        if (!this.remoteStream.getTracks().some((t) => t.id === track.id)) {
          this.remoteStream.addTrack(track);
        }
      });
      if (!event.streams[0] && event.track) {
        if (!this.remoteStream.getTracks().some((t) => t.id === event.track.id)) {
          this.remoteStream.addTrack(event.track);
        }
      }
      onRemoteTrack(this.remoteStream);
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate || !event.candidate.candidate) return;
      const entry = {
        sdpMid: event.candidate.sdpMid || '0',
        sdpMLineIndex: event.candidate.sdpMLineIndex ?? 0,
        candidate: event.candidate.candidate,
      };
      if (!this.sessionReady || !this.activeSessionId) {
        this.pendingLocalCandidates.push(entry);
        return;
      }
      void sendIceCandidate({
        sessionId: this.activeSessionId,
        memberUids: this.activeMemberUids,
        ...entry,
      });
    };

    return pc;
  }

  private async flushRemoteCandidates() {
    if (!this.pc || !this.pc.remoteDescription) return;
    const queued = this.pendingRemoteCandidates.splice(0, this.pendingRemoteCandidates.length);
    for (const candidate of queued) {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
    }
  }

  markSessionCreated(sessionId: string, myUid: string) {
    this.activeSessionId = sessionId;
    this.sessionReady = true;
    const queued = this.pendingLocalCandidates.splice(0, this.pendingLocalCandidates.length);
    for (const entry of queued) {
      void sendIceCandidate({
        sessionId,
        memberUids: this.activeMemberUids,
        ...entry,
      });
    }
    this.listenRemoteCandidates(sessionId, myUid);
  }

  listenRemoteCandidates(sessionId: string, myUid: string) {
    this.unsubCandidates?.();
    const q = query(
      collection(db, 'call_sessions', sessionId, 'candidates'),
      where('memberUids', 'array-contains', myUid),
    );
    this.unsubCandidates = onSnapshot(
      q,
      (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const data = change.doc.data() as IceCandidateRecord;
          if (data.senderId === myUid || this.addedCandidates.has(change.doc.id)) return;
          this.addedCandidates.add(change.doc.id);
          const candidateInit: RTCIceCandidateInit = {
            sdpMid: data.sdpMid,
            sdpMLineIndex: data.sdpMLineIndex,
            candidate: data.candidate,
          };
          if (this.pc && this.pc.remoteDescription) {
            void this.pc.addIceCandidate(new RTCIceCandidate(candidateInit)).catch(() => {});
          } else {
            this.pendingRemoteCandidates.push(candidateInit);
          }
        });
      },
      () => {},
    );
  }

  async createOffer(
    sessionId: string,
    memberUids: string[],
    myUid: string,
    onRemoteTrack: (s: MediaStream) => void,
    deferSessionBinding = false,
  ): Promise<string> {
    const pc = this.createPeerConnection(
      sessionId,
      memberUids,
      onRemoteTrack,
      deferSessionBinding,
    );
    if (!deferSessionBinding) {
      this.listenRemoteCandidates(sessionId, myUid);
    }
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    return offer.sdp || '';
  }

  async applyAnswer(answerSdp: string): Promise<void> {
    if (!this.pc || this.pc.signalingState !== 'have-local-offer') return;
    await this.pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: answerSdp }));
    await this.flushRemoteCandidates();
  }

  async answerOffer(
    sessionId: string,
    memberUids: string[],
    myUid: string,
    offerSdp: string,
    onRemoteTrack: (s: MediaStream) => void,
  ): Promise<void> {
    const pc = this.createPeerConnection(sessionId, memberUids, onRemoteTrack, false);
    this.listenRemoteCandidates(sessionId, myUid);
    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: offerSdp }));
    await this.flushRemoteCandidates();
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await answerCallSession(sessionId, answer.sdp || '');
  }

  setMuted(muted: boolean) {
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
  }

  setCameraEnabled(enabled: boolean) {
    this.localStream?.getVideoTracks().forEach((t) => {
      t.enabled = enabled;
    });
  }

  cleanup() {
    this.unsubCandidates?.();
    this.unsubCandidates = null;
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    this.pc?.close();
    this.pc = null;
    this.addedCandidates.clear();
    this.pendingRemoteCandidates = [];
    this.pendingLocalCandidates = [];
    this.sessionReady = false;
    this.activeSessionId = null;
    this.remoteStream = new MediaStream();
  }
}
