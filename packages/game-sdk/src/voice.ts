import type { VoiceSignalPayload } from './protocol';

export interface VoiceTransportCallbacks {
  onSendSignal: (toPlayerId: string, payload: VoiceSignalPayload) => void;
  onSpeakingChange: (levels: Record<string, boolean>) => void;
  onError?: (err: Error) => void;
}

/**
 * Swappable transport contract. Wave 1 ships WebRtcMeshVoiceTransport (free STUN mesh <= 8 peers).
 * Can be swapped to LiveKit SFU / Cloudflare TURN without touching room UI components.
 */
export interface VoiceTransport {
  join(selfId: string, existingPeerIds: string[]): Promise<void>;
  leave(): void;
  setMuted(muted: boolean): void;
  setPeerVolume(peerId: string, volume: number): void;
  syncPeers(activePeerIds: string[]): void;
  handleSignal(fromPlayerId: string, payload: VoiceSignalPayload): Promise<void>;
  isJoined(): boolean;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
];

export class WebRtcMeshVoiceTransport implements VoiceTransport {
  private selfId = '';
  private joined = false;
  private muted = false;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audioElements = new Map<string, HTMLAudioElement>();
  private peerVolumes = new Map<string, number>();
  private audioCtx: AudioContext | null = null;
  private analysers = new Map<string, { analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> }>();
  private speakingTimer: number | null = null;
  private readonly callbacks: VoiceTransportCallbacks;
  private readonly iceServers: RTCIceServer[];

  constructor(callbacks: VoiceTransportCallbacks, iceServers: RTCIceServer[] = DEFAULT_ICE_SERVERS) {
    this.callbacks = callbacks;
    this.iceServers = iceServers;
  }

  isJoined(): boolean {
    return this.joined;
  }

  async join(selfId: string, existingPeerIds: string[]): Promise<void> {
    if (this.joined) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone API unavailable');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    this.selfId = selfId;
    this.localStream = stream;
    this.joined = true;
    this.setMuted(this.muted);

    try {
      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtor();
      this.attachAnalyser(selfId, stream);
    } catch {
      // Speaking rings are progressive enhancement
    }

    this.startSpeakingLoop();

    for (const peerId of existingPeerIds) {
      if (peerId === selfId) continue;
      await this.initiateOffer(peerId);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
  }

  setPeerVolume(peerId: string, volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.peerVolumes.set(peerId, clamped);
    const el = this.audioElements.get(peerId);
    if (el) el.volume = clamped;
  }

  syncPeers(activePeerIds: string[]): void {
    if (!this.joined) return;
    const valid = new Set(activePeerIds);

    for (const peerId of [...this.peers.keys()]) {
      if (!valid.has(peerId)) {
        this.closePeer(peerId);
      }
    }
  }

  async handleSignal(fromPlayerId: string, payload: VoiceSignalPayload): Promise<void> {
    if (!this.joined || fromPlayerId === this.selfId) return;

    const pc = this.ensurePeer(fromPlayerId);
    if (payload.kind === 'offer') {
      await pc.setRemoteDescription({ type: 'offer', sdp: payload.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      if (answer.sdp) {
        this.callbacks.onSendSignal(fromPlayerId, { kind: 'answer', sdp: answer.sdp });
      }
    } else if (payload.kind === 'answer') {
      if (pc.signalingState === 'have-local-offer') {
        await pc.setRemoteDescription({ type: 'answer', sdp: payload.sdp });
      }
    } else if (payload.kind === 'ice') {
      try {
        await pc.addIceCandidate(payload.candidate as RTCIceCandidateInit);
      } catch {
        // Ignore stale candidates
      }
    }
  }

  leave(): void {
    this.joined = false;
    if (this.speakingTimer !== null) {
      window.clearInterval(this.speakingTimer);
      this.speakingTimer = null;
    }

    for (const peerId of [...this.peers.keys()]) {
      this.closePeer(peerId);
    }

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }

    this.analysers.clear();
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
    this.callbacks.onSpeakingChange({});
  }

  private async initiateOffer(peerId: string): Promise<void> {
    const pc = this.ensurePeer(peerId);
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (offer.sdp) {
        this.callbacks.onSendSignal(peerId, { kind: 'offer', sdp: offer.sdp });
      }
    } catch (err) {
      this.callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  }

  private ensurePeer(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.peers.set(peerId, pc);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.callbacks.onSendSignal(peerId, {
          kind: 'ice',
          candidate: event.candidate.toJSON() as Record<string, unknown>,
        });
      }
    };

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (!remoteStream) return;
      let audioEl = this.audioElements.get(peerId);
      if (!audioEl && typeof document !== 'undefined') {
        audioEl = document.createElement('audio');
        audioEl.autoplay = true;
        audioEl.setAttribute('playsinline', 'true');
        this.audioElements.set(peerId, audioEl);
      }
      if (audioEl) {
        audioEl.srcObject = remoteStream;
        audioEl.volume = this.peerVolumes.get(peerId) ?? 1;
        audioEl.play().catch(() => undefined);
      }
      this.attachAnalyser(peerId, remoteStream);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.closePeer(peerId);
      }
    };

    return pc;
  }

  private closePeer(peerId: string): void {
    const pc = this.peers.get(peerId);
    if (pc) {
      pc.close();
      this.peers.delete(peerId);
    }
    const el = this.audioElements.get(peerId);
    if (el) {
      el.srcObject = null;
      this.audioElements.delete(peerId);
    }
    this.analysers.delete(peerId);
  }

  private attachAnalyser(id: string, stream: MediaStream): void {
    if (!this.audioCtx) return;
    try {
      const source = this.audioCtx.createMediaStreamSource(stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.analysers.set(id, { analyser, data });
    } catch {
      // Ignore analyser errors on restricted platforms
    }
  }

  private startSpeakingLoop(): void {
    if (typeof window === 'undefined') return;
    this.speakingTimer = window.setInterval(() => {
      const next: Record<string, boolean> = {};
      for (const [id, entry] of this.analysers.entries()) {
        if (id === this.selfId && this.muted) {
          next[id] = false;
          continue;
        }
        entry.analyser.getByteFrequencyData(entry.data);
        let sum = 0;
        for (let i = 0; i < entry.data.length; i += 1) {
          sum += entry.data[i];
        }
        const avg = sum / entry.data.length;
        next[id] = avg > 14;
      }
      this.callbacks.onSpeakingChange(next);
    }, 120);
  }
}
