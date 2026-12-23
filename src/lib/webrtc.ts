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

export class WebRtcCallController {
  pc: RTCPeerConnection | null = null;
  localStream: MediaStream | null = null;
  remoteStream: MediaStream = new MediaStream();
  private unsubCandidates: (() => void) | null = null;
  private addedCandidates = new Set<string>();

  async initLocalMedia(callType: CallType): Promise<MediaStream> {
    this.localStream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === 'VIDEO',
    });
    return this.localStream;
  }

  private createPeerConnection(sessionId: string, memberUids: string[], onRemoteTrack: (s: MediaStream) => void) {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.pc = pc;
    this.localStream?.getTracks().forEach((track) => pc.addTrack(track, this.localStream!));

    pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((track) => {
        if (!this.remoteStream.getTracks().some((t) => t.id === track.id)) {
          this.remoteStream.addTrack(track);
        }
      });
      onRemoteTrack(this.remoteStream);
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void sendIceCandidate({
          sessionId,
          memberUids,
          sdpMid: event.candidate.sdpMid || '0',
          sdpMLineIndex: event.candidate.sdpMLineIndex ?? 0,
          candidate: event.candidate.candidate,
        });
      }
    };

    return pc;
  }

  listenRemoteCandidates(sessionId: string, myUid: string) {
    this.unsubCandidates?.();
    const q = query(
      collection(db, 'call_sessions', sessionId, 'candidates'),
      where('memberUids', 'array-contains', myUid),
    );
    this.unsubCandidates = onSnapshot(q, (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type !== 'added') return;
        const data = change.doc.data() as IceCandidateRecord;
        if (data.senderId === myUid || this.addedCandidates.has(change.doc.id)) return;
        this.addedCandidates.add(change.doc.id);
        if (this.pc && this.pc.remoteDescription) {
          void this.pc
            .addIceCandidate(
              new RTCIceCandidate({
                sdpMid: data.sdpMid,
                sdpMLineIndex: data.sdpMLineIndex,
                candidate: data.candidate,
              }),
            )
            .catch(() => {});
        }
      });
    });
  }

  async createOffer(
    sessionId: string,
    memberUids: string[],
    myUid: string,
    onRemoteTrack: (s: MediaStream) => void,
  ): Promise<string> {
    const pc = this.createPeerConnection(sessionId, memberUids, onRemoteTrack);
    this.listenRemoteCandidates(sessionId, myUid);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    return offer.sdp || '';
  }

  async applyAnswer(answerSdp: string): Promise<void> {
    if (!this.pc || this.pc.signalingState !== 'have-local-offer') return;
    await this.pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: answerSdp }));
  }

  async answerOffer(
    sessionId: string,
    memberUids: string[],
    myUid: string,
    offerSdp: string,
    onRemoteTrack: (s: MediaStream) => void,
  ): Promise<void> {
    const pc = this.createPeerConnection(sessionId, memberUids, onRemoteTrack);
    this.listenRemoteCandidates(sessionId, myUid);
    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: offerSdp }));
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
    this.remoteStream = new MediaStream();
  }
}
