import { apiFetch } from './api.ts';
import { wsClient } from './wsClient.ts';

export interface PeerStreamInfo {
  userId: string;
  stream: MediaStream;
  connectionState: RTCPeerConnectionState;
}

export type ScreenShareQuality =
  | '360p15'
  | '480p30'
  | '720p30'
  | '720p60'
  | '1080p30'
  | '1080p60'
  | '1440p60'
  | '2160p60';

export type AudioQualityMode = 'standard' | 'high' | 'studio';

export interface ScreenShareOptions {
  quality?: ScreenShareQuality;
  includeAudio?: boolean;
}

const QUALITY_PRESET_MAP: Record<
  ScreenShareQuality,
  { width: number; height: number; fps: number; maxBitrate: number; contentHint: 'detail' | 'motion' }
> = {
  '360p15': { width: 640, height: 360, fps: 15, maxBitrate: 600_000, contentHint: 'detail' },
  '480p30': { width: 854, height: 480, fps: 30, maxBitrate: 1_200_000, contentHint: 'detail' },
  '720p30': { width: 1280, height: 720, fps: 30, maxBitrate: 2_500_000, contentHint: 'detail' },
  '720p60': { width: 1280, height: 720, fps: 60, maxBitrate: 4_000_000, contentHint: 'motion' },
  '1080p30': { width: 1920, height: 1080, fps: 30, maxBitrate: 4_800_000, contentHint: 'detail' },
  '1080p60': { width: 1920, height: 1080, fps: 60, maxBitrate: 7_500_000, contentHint: 'motion' },
  '1440p60': { width: 2560, height: 1440, fps: 60, maxBitrate: 12_000_000, contentHint: 'motion' },
  '2160p60': { width: 3840, height: 2160, fps: 60, maxBitrate: 18_000_000, contentHint: 'motion' },
};

const AUDIO_BITRATE_MAP: Record<AudioQualityMode, number> = {
  standard: 64_000,
  high: 160_000,
  studio: 510_000,
};

function enhanceOpusSdp(sdp: string, quality: AudioQualityMode): string {
  const maxBitrate = AUDIO_BITRATE_MAP[quality] ?? 160_000;
  const stereo = quality === 'studio' ? '1' : '0';
  const lines = sdp.split('\r\n');
  let opusPayload: string | null = null;
  for (const line of lines) {
    const m = /^a=rtpmap:(\d+)\s+opus\/48000\/2/i.exec(line);
    if (m) {
      opusPayload = m[1];
      break;
    }
  }
  if (!opusPayload) return sdp;

  const extraParams = [
    `maxaveragebitrate=${maxBitrate}`,
    `stereo=${stereo}`,
    `sprop-stereo=${stereo}`,
    'minptime=10',
    'useinbandfec=1',
    ...(quality === 'studio' ? ['cbr=0', 'usedtx=0'] : []),
  ];

  let foundFmtp = false;
  const patched = lines.map((line) => {
    const prefix = `a=fmtp:${opusPayload} `;
    if (line.startsWith(prefix)) {
      foundFmtp = true;
      const existing = line.slice(prefix.length).trim();
      const map = new Map<string, string>();
      for (const token of existing.split(';')) {
        const clean = token.trim();
        if (!clean) continue;
        const eq = clean.indexOf('=');
        if (eq > 0) map.set(clean.slice(0, eq).trim(), clean.slice(eq + 1).trim());
        else map.set(clean, '');
      }
      for (const p of extraParams) {
        const eq = p.indexOf('=');
        map.set(p.slice(0, eq), p.slice(eq + 1));
      }
      const serialized = Array.from(map.entries())
        .map(([k, v]) => (v ? `${k}=${v}` : k))
        .join(';');
      return `${prefix}${serialized}`;
    }
    return line;
  });

  if (!foundFmtp) {
    const idx = patched.findIndex((l) => l.startsWith(`a=rtpmap:${opusPayload} `));
    if (idx !== -1) {
      patched.splice(idx + 1, 0, `a=fmtp:${opusPayload} ${extraParams.join(';')}`);
    }
  }
  return patched.join('\r\n');
}

export class WebRtcRoomManager {
  private peers = new Map<string, RTCPeerConnection>();
  private remoteStreams = new Map<string, MediaStream>();
  private pendingCandidates = new Map<string, RTCIceCandidateInit[]>();
  private pendingNegotiation = new Map<string, boolean>();
  private makingOffer = new Map<string, boolean>();
  private ignoreOffer = new Map<string, boolean>();
  private suppressNegotiation = new Map<string, boolean>();
  private screenAudioSenders = new Map<string, RTCRtpSender>();

  private localStream: MediaStream | null = null;
  private rawMicStream: MediaStream | null = null;
  private micGainContext: AudioContext | null = null;
  private micGainNode: GainNode | null = null;
  private screenStream: MediaStream | null = null;

  private audioQuality: AudioQualityMode = 'high';
  private micGainPct = 100;
  private lastScreenBitrate = QUALITY_PRESET_MAP['1080p60'].maxBitrate;

  private iceServers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  public turnConfigured = false;
  private roomKey: string | null = null;
  private myUserId: string | null = null;
  private audioContext: AudioContext | null = null;
  private speakingInterval: number | null = null;
  private isSpeaking = false;

  public onStreamsChange?: (streams: PeerStreamInfo[]) => void;
  public onSpeakingChange?: (speaking: boolean) => void;
  public onAudioLevelChange?: (level: number) => void;
  public onError?: (message: string) => void;

  public async loadConfig(): Promise<{ turnConfigured: boolean }> {
    try {
      const res = await apiFetch<{ iceServers: RTCIceServer[]; turnConfigured: boolean }>('/webrtc/config');
      if (Array.isArray(res.iceServers) && res.iceServers.length > 0) {
        this.iceServers = res.iceServers;
      }
      this.turnConfigured = res.turnConfigured;
      return { turnConfigured: res.turnConfigured };
    } catch {
      return { turnConfigured: false };
    }
  }

  public static isSecureContextForCapture(): boolean {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.isSecureContext ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1'
    );
  }

  public static isScreenShareSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      WebRtcRoomManager.isSecureContextForCapture() &&
      Boolean(navigator.mediaDevices?.getDisplayMedia)
    );
  }

  private buildAudioConstraints(deviceId?: string, noiseSuppression = true, quality: AudioQualityMode = 'high'): MediaTrackConstraints {
    const isStudio = quality === 'studio';
    const isHigh = quality === 'high';
    return {
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      echoCancellation: isStudio ? false : true,
      noiseSuppression: isStudio ? false : noiseSuppression,
      autoGainControl: isStudio || isHigh ? false : true,
      sampleRate: { ideal: 48000 },
      sampleSize: { ideal: 24 },
      channelCount: isStudio ? { ideal: 2 } : { ideal: 1 },
    };
  }

  private buildProcessedMicStream(rawAudioStream: MediaStream): MediaStream {
    this.cleanupMicGainPipeline();
    const rawTrack = rawAudioStream.getAudioTracks()[0];
    if (!rawTrack) return rawAudioStream;

    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return rawAudioStream;

      const ctx = new AudioCtx({ sampleRate: 48000 });
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const source = ctx.createMediaStreamSource(rawAudioStream);
      const gainNode = ctx.createGain();
      gainNode.gain.value = Math.max(0, Math.min(2, this.micGainPct / 100));
      const dest = ctx.createMediaStreamDestination();
      source.connect(gainNode);
      gainNode.connect(dest);

      this.micGainContext = ctx;
      this.micGainNode = gainNode;
      return dest.stream;
    } catch {
      return rawAudioStream;
    }
  }

  private cleanupMicGainPipeline(): void {
    if (this.micGainContext) {
      void this.micGainContext.close().catch(() => {});
      this.micGainContext = null;
      this.micGainNode = null;
    }
  }

  public setMicGain(gainPct: number): void {
    this.micGainPct = Math.max(0, Math.min(200, Math.round(gainPct)));
    if (this.micGainNode) {
      this.micGainNode.gain.value = this.micGainPct / 100;
    }
  }

  public async setAudioQuality(
    quality: AudioQualityMode,
    audioDeviceId?: string,
    noiseSuppression = true,
    keepMuted = false
  ): Promise<void> {
    this.audioQuality = quality;
    await this.switchAudioDevice(audioDeviceId || '', noiseSuppression, keepMuted);
    for (const [peerId, pc] of this.peers.entries()) {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === 'audio' && sender !== this.screenAudioSenders.get(peerId)) {
          try {
            const params = sender.getParameters();
            if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
            params.encodings[0].maxBitrate = AUDIO_BITRATE_MAP[quality];
            await sender.setParameters(params).catch(() => {});
          } catch {
            // Ignore unsupported setParameters
          }
        }
      }
      await this.renegotiatePeer(peerId);
    }
  }

  public async startLocalMedia(options: {
    audio: boolean;
    video: boolean;
    audioDeviceId?: string;
    videoDeviceId?: string;
    noiseSuppression?: boolean;
    audioQuality?: AudioQualityMode;
    micGainPct?: number;
  }): Promise<MediaStream> {
    this.audioQuality = options.audioQuality || this.audioQuality;
    if (typeof options.micGainPct === 'number') {
      this.micGainPct = Math.max(0, Math.min(200, Math.round(options.micGainPct)));
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      if (options.audio && !options.video) {
        const emptyStream = new MediaStream();
        this.localStream = emptyStream;
        this.onError?.('Tarayıcı mikrofon erişimi sunamadı; dinleyici modunda katıldınız.');
        return emptyStream;
      }
      throw new Error('Tarayıcınız mikrofon veya kamera erişimini desteklemiyor (HTTPS gerekli olabilir).');
    }

    const ns = options.noiseSuppression ?? true;
    try {
      const rawStream = await navigator.mediaDevices.getUserMedia({
        audio: options.audio ? this.buildAudioConstraints(options.audioDeviceId, ns, this.audioQuality) : false,
        video: options.video
          ? options.videoDeviceId
            ? { deviceId: { exact: options.videoDeviceId }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } }
            : { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } }
          : false,
      });

      this.rawMicStream = rawStream;
      const processedAudioStream = options.audio ? this.buildProcessedMicStream(rawStream) : new MediaStream();
      const combined = new MediaStream();
      for (const at of processedAudioStream.getAudioTracks()) combined.addTrack(at);
      for (const vt of rawStream.getVideoTracks()) combined.addTrack(vt);

      this.localStream = combined;
      this.setupSpeakingDetector(combined);
      return combined;
    } catch (err) {
      if (options.audio && !options.video) {
        const emptyStream = new MediaStream();
        this.localStream = emptyStream;
        this.onError?.('Mikrofon erişilemedi; dinleyici modunda katıldınız.');
        return emptyStream;
      }
      throw err;
    }
  }

  public async switchAudioDevice(audioDeviceId: string, noiseSuppression = true, keepMuted = false): Promise<void> {
    if (!this.localStream || !navigator.mediaDevices?.getUserMedia) return;
    const newRawAudio = await navigator.mediaDevices.getUserMedia({
      audio: this.buildAudioConstraints(audioDeviceId || undefined, noiseSuppression, this.audioQuality),
    });
    if (this.rawMicStream) {
      for (const t of this.rawMicStream.getAudioTracks()) t.stop();
    }
    this.rawMicStream = newRawAudio;

    const processedStream = this.buildProcessedMicStream(newRawAudio);
    const newTrack = processedStream.getAudioTracks()[0] || newRawAudio.getAudioTracks()[0];
    if (!newTrack) return;
    newTrack.enabled = !keepMuted;

    for (const oldTrack of this.localStream.getAudioTracks()) {
      oldTrack.stop();
      this.localStream.removeTrack(oldTrack);
    }
    this.localStream.addTrack(newTrack);

    for (const [peerId, pc] of this.peers.entries()) {
      const screenAudioSender = this.screenAudioSenders.get(peerId);
      const micSender = pc.getSenders().find((s) => s.track?.kind === 'audio' && s !== screenAudioSender);
      if (micSender) {
        await micSender.replaceTrack(newTrack).catch(() => {});
        try {
          const params = micSender.getParameters();
          if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
          params.encodings[0].maxBitrate = AUDIO_BITRATE_MAP[this.audioQuality];
          await micSender.setParameters(params).catch(() => {});
        } catch {
          // Ignore unsupported setParameters
        }
      } else {
        this.suppressNegotiation.set(peerId, true);
        pc.addTrack(newTrack, this.localStream);
        this.suppressNegotiation.set(peerId, false);
        await this.renegotiatePeer(peerId);
      }
    }
    this.setupSpeakingDetector(this.localStream);
  }

  public async getConnectionRttMs(): Promise<number | null> {
    for (const pc of this.peers.values()) {
      if (pc.connectionState !== 'connected') continue;
      try {
        const stats = await pc.getStats();
        for (const report of stats.values()) {
          if (
            report.type === 'candidate-pair' &&
            (report as RTCStats & { state?: string; currentRoundTripTime?: number }).state === 'succeeded' &&
            typeof (report as RTCStats & { currentRoundTripTime?: number }).currentRoundTripTime === 'number'
          ) {
            return Math.round(((report as RTCStats & { currentRoundTripTime: number }).currentRoundTripTime || 0) * 1000);
          }
        }
      } catch {
        // Ignore stats error
      }
    }
    return null;
  }

  public getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  public getScreenStream(): MediaStream | null {
    return this.screenStream;
  }

  public setMicMuted(muted: boolean): void {
    if (!this.localStream) return;
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = !muted;
    }
  }

  public async toggleVideo(enable: boolean, deviceId?: string): Promise<MediaStream | null> {
    if (!this.localStream) return null;
    if (!enable) {
      for (const track of this.localStream.getVideoTracks()) {
        track.stop();
        this.localStream.removeTrack(track);
      }
      if (!this.screenStream) {
        await this.replaceVideoTracksOnPeers(null);
      }
      return this.localStream;
    }

    const camStream = await navigator.mediaDevices.getUserMedia({
      video: deviceId
        ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } }
        : { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } },
    });
    const videoTrack = camStream.getVideoTracks()[0];
    if (videoTrack) {
      for (const old of this.localStream.getVideoTracks()) {
        old.stop();
        this.localStream.removeTrack(old);
      }
      this.localStream.addTrack(videoTrack);
      if (!this.screenStream) {
        await this.replaceVideoTracksOnPeers(videoTrack, this.localStream, 4_500_000, 'motion');
      }
    }
    return this.localStream;
  }

  public async updateBroadcastQuality(quality: ScreenShareQuality): Promise<void> {
    const preset = QUALITY_PRESET_MAP[quality] || QUALITY_PRESET_MAP['1080p60'];
    this.lastScreenBitrate = preset.maxBitrate;

    if (this.screenStream) {
      const track = this.screenStream.getVideoTracks()[0];
      if (track) {
        try {
          if ('contentHint' in track) {
            track.contentHint = preset.contentHint;
          }
          await track
            .applyConstraints({
              width: { ideal: preset.width },
              height: { ideal: preset.height },
              frameRate: { ideal: preset.fps, max: preset.fps },
            })
            .catch(() => {});
        } catch {
          // Ignore unsupported applyConstraints
        }
      }
      for (const pc of this.peers.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await this.applyVideoSenderParameters(sender, preset.maxBitrate, preset.contentHint);
        }
      }
    }
  }

  public async startScreenShare(options: ScreenShareOptions = {}): Promise<MediaStream> {
    if (!WebRtcRoomManager.isSecureContextForCapture()) {
      throw new Error(
        'Tarayıcı güvenliği gereği ekran paylaşımı için HTTPS bağlantısı gereklidir. Alternatif olarak Kamera Yayını veya Görsel Sunumu kullanabilirsiniz.'
      );
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      throw new Error(
        'Bu tarayıcı ekran yakalamayı (getDisplayMedia) desteklemiyor. Mobil/Safari cihazlarda Kamera Yayını veya Sunum Modunu kullanabilirsiniz.'
      );
    }

    const quality: ScreenShareQuality = options.quality || '1080p60';
    const preset = QUALITY_PRESET_MAP[quality] || QUALITY_PRESET_MAP['1080p60'];
    this.lastScreenBitrate = preset.maxBitrate;
    const wantAudio = options.includeAudio ?? true;

    const videoConstraints: MediaTrackConstraints = {
      frameRate: { ideal: preset.fps, max: preset.fps },
      width: { ideal: preset.width },
      height: { ideal: preset.height },
    };

    if (this.screenStream) {
      for (const t of this.screenStream.getTracks()) t.stop();
      this.screenStream = null;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: videoConstraints,
        audio: wantAudio
          ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false, sampleRate: 48000 }
          : false,
      });
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError') {
        throw new Error('Ekran paylaşımı izni reddedildi veya pencere seçilmeden kapatıldı.');
      }
      if (errName === 'AbortError') {
        throw new Error('Ekran seçimi iptal edildi.');
      }
      if (errName === 'NotFoundError') {
        throw new Error('Paylaşılabilecek ekran veya pencere kaynağı bulunamadı.');
      }
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: { ideal: preset.width }, height: { ideal: preset.height }, frameRate: { ideal: 30 } },
          audio: false,
        });
      } catch (retryErr1) {
        const name1 = retryErr1 instanceof DOMException ? retryErr1.name : '';
        if (name1 === 'NotAllowedError' || name1 === 'AbortError') {
          throw new Error('Ekran paylaşımı izni reddedildi veya iptal edildi.');
        }
        try {
          stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        } catch (retryErr2) {
          const name2 = retryErr2 instanceof DOMException ? retryErr2.name : '';
          if (name2 === 'NotAllowedError' || name2 === 'AbortError') {
            throw new Error('Ekran paylaşımı izni reddedildi veya iptal edildi.');
          }
          throw new Error(
            'Ekran yakalama başlatılamadı. Tarayıcı izinlerini kontrol edin veya Kamera/Sunum Yayınını deneyin.'
          );
        }
      }
    }

    this.screenStream = stream;
    const screenTrack = stream.getVideoTracks()[0];
    if (!screenTrack) {
      for (const t of stream.getTracks()) t.stop();
      this.screenStream = null;
      throw new Error('Seçilen kaynakta görüntü akışı bulunamadı.');
    }

    try {
      if ('contentHint' in screenTrack) {
        screenTrack.contentHint = preset.contentHint;
      }
    } catch {
      // Ignore read-only contentHint
    }

    const screenAudioTrack = wantAudio ? stream.getAudioTracks()[0] || null : null;
    await this.syncBroadcastTracksOnPeers(screenTrack, screenAudioTrack, stream, preset.maxBitrate, preset.contentHint);
    return stream;
  }

  public async startCameraBroadcast(deviceId?: string): Promise<MediaStream> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Kamera erişimi için HTTPS bağlantısı ve tarayıcı izni gereklidir.');
    }
    if (this.screenStream) {
      for (const t of this.screenStream.getTracks()) t.stop();
      this.screenStream = null;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: deviceId
        ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } }
        : { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } },
      audio: false,
    });
    this.screenStream = stream;
    const track = stream.getVideoTracks()[0];
    if (!track) {
      throw new Error('Kamera görüntü akışı başlatılamadı.');
    }
    await this.syncBroadcastTracksOnPeers(track, null, stream, 5_500_000, 'motion');
    return stream;
  }

  public async startPresentationStream(canvas: HTMLCanvasElement, fps = 30): Promise<MediaStream> {
    if (typeof canvas.captureStream !== 'function') {
      throw new Error('Bu tarayıcı sunum akışı yakalamayı desteklemiyor.');
    }
    if (this.screenStream) {
      for (const t of this.screenStream.getTracks()) t.stop();
      this.screenStream = null;
    }
    const stream = canvas.captureStream(fps);
    this.screenStream = stream;
    const track = stream.getVideoTracks()[0];
    if (!track) {
      throw new Error('Sunum görüntü akışı oluşturulamadı.');
    }
    await this.syncBroadcastTracksOnPeers(track, null, stream, 3_500_000, 'detail');
    return stream;
  }

  public async stopScreenShare(): Promise<void> {
    if (this.screenStream) {
      for (const t of this.screenStream.getTracks()) t.stop();
      this.screenStream = null;
    }
    const camTrack = this.localStream?.getVideoTracks()[0] || null;
    await this.syncBroadcastTracksOnPeers(camTrack, null, this.localStream || undefined, 4_500_000, 'motion');
  }

  private async applyVideoSenderParameters(
    sender: RTCRtpSender,
    maxBitrateBps: number,
    contentHint: 'detail' | 'motion' = 'motion'
  ): Promise<void> {
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
      params.encodings[0].maxBitrate = maxBitrateBps;
      (params as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference =
        contentHint === 'detail' ? 'maintain-resolution' : 'balanced';
      await sender.setParameters(params).catch(() => {});
    } catch {
      // Ignore unsupported setParameters
    }
  }

  private async replaceVideoTracksOnPeers(
    track: MediaStreamTrack | null,
    owningStream?: MediaStream,
    maxBitrateBps?: number,
    contentHint: 'detail' | 'motion' = 'motion'
  ): Promise<void> {
    await this.syncBroadcastTracksOnPeers(track, undefined, owningStream, maxBitrateBps, contentHint);
  }

  private async syncBroadcastTracksOnPeers(
    videoTrack: MediaStreamTrack | null,
    screenAudioTrack: MediaStreamTrack | null | undefined,
    owningStream?: MediaStream,
    maxBitrateBps?: number,
    contentHint: 'detail' | 'motion' = 'motion'
  ): Promise<void> {
    const stream = owningStream || this.localStream || new MediaStream();
    for (const [peerId, pc] of this.peers.entries()) {
      let needsRenegotiation = false;
      this.suppressNegotiation.set(peerId, true);
      try {
        const videoTransceiver = pc
          .getTransceivers()
          .find((t) => t.sender?.track?.kind === 'video' || t.receiver?.track?.kind === 'video');
        const existingScreenAudioSender = this.screenAudioSenders.get(peerId);
        const videoSender = videoTransceiver?.sender || pc.getSenders().find((s) => s.track?.kind === 'video');

        if (videoSender) {
          await videoSender.replaceTrack(videoTrack).catch(() => {});
          if (videoTrack && maxBitrateBps) {
            await this.applyVideoSenderParameters(videoSender, maxBitrateBps, contentHint);
          }
          if (videoTrack && videoTransceiver && videoTransceiver.direction === 'recvonly') {
            videoTransceiver.direction = 'sendrecv';
            needsRenegotiation = true;
          } else if (!videoTrack && videoTransceiver && videoTransceiver.direction === 'sendrecv') {
            needsRenegotiation = true;
          }
        } else if (videoTrack) {
          const addedSender = pc.addTrack(videoTrack, stream);
          if (maxBitrateBps) {
            await this.applyVideoSenderParameters(addedSender, maxBitrateBps, contentHint);
          }
          needsRenegotiation = true;
        }

        // Sync system / tab audio track cleanly without clobbering mic sender
        if (screenAudioTrack !== undefined) {
          if (screenAudioTrack) {
            if (existingScreenAudioSender) {
              await existingScreenAudioSender.replaceTrack(screenAudioTrack).catch(() => {});
            } else {
              const audioSender = pc.addTrack(screenAudioTrack, stream);
              this.screenAudioSenders.set(peerId, audioSender);
              try {
                const params = audioSender.getParameters();
                if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
                params.encodings[0].maxBitrate = 256_000;
                await audioSender.setParameters(params).catch(() => {});
              } catch {
                // Ignore unsupported setParameters
              }
              needsRenegotiation = true;
            }
          } else if (existingScreenAudioSender) {
            try {
              pc.removeTrack(existingScreenAudioSender);
              needsRenegotiation = true;
            } catch {
              await existingScreenAudioSender.replaceTrack(null).catch(() => {});
            }
            this.screenAudioSenders.delete(peerId);
          }
        }
      } finally {
        this.suppressNegotiation.set(peerId, false);
      }

      if (needsRenegotiation) {
        await this.renegotiatePeer(peerId);
      }
    }
  }

  public joinRoom(roomKey: string, myUserId: string, existingPeerIds: string[]): void {
    this.roomKey = roomKey;
    this.myUserId = myUserId;
    this.syncPeers(existingPeerIds);
  }

  public syncPeers(peerIds: string[]): void {
    if (!this.roomKey || !this.myUserId) return;
    const activeSet = new Set(peerIds);

    for (const [peerId, pc] of this.peers.entries()) {
      if (!activeSet.has(peerId)) {
        pc.close();
        this.peers.delete(peerId);
        this.remoteStreams.delete(peerId);
        this.pendingCandidates.delete(peerId);
        this.pendingNegotiation.delete(peerId);
        this.makingOffer.delete(peerId);
        this.ignoreOffer.delete(peerId);
        this.suppressNegotiation.delete(peerId);
        this.screenAudioSenders.delete(peerId);
      }
    }

    for (const peerId of peerIds) {
      if (peerId !== this.myUserId && !this.peers.has(peerId)) {
        this.createPeerConnection(peerId);
        if (this.myUserId > peerId) {
          void this.renegotiatePeer(peerId);
        }
      }
    }
    this.emitStreams();
  }

  private createPeerConnection(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.peers.set(peerId, pc);
    this.pendingCandidates.set(peerId, []);
    this.suppressNegotiation.set(peerId, true);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        // Skip local cam track if screen share is actively replacing video
        if (track.kind === 'video' && this.screenStream) continue;
        pc.addTrack(track, this.localStream);
      }
    }
    if (this.screenStream) {
      const screenVideo = this.screenStream.getVideoTracks()[0];
      if (screenVideo) {
        const sender = pc.addTrack(screenVideo, this.screenStream);
        void this.applyVideoSenderParameters(sender, this.lastScreenBitrate, 'motion');
      }
      const screenAudio = this.screenStream.getAudioTracks()[0];
      if (screenAudio) {
        const audioSender = pc.addTrack(screenAudio, this.screenStream);
        this.screenAudioSenders.set(peerId, audioSender);
      }
    }

    this.suppressNegotiation.set(peerId, false);

    pc.onicecandidate = (ev) => {
      if (ev.candidate && this.roomKey) {
        wsClient.send('voice:signal', {
          targetUserId: peerId,
          roomKey: this.roomKey,
          signal: { type: 'candidate', candidate: ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate },
        });
      }
    };

    pc.onnegotiationneeded = () => {
      if (this.suppressNegotiation.get(peerId)) return;
      if (pc.currentRemoteDescription || (this.myUserId && this.myUserId > peerId)) {
        void this.renegotiatePeer(peerId);
      }
    };

    pc.onsignalingstatechange = () => {
      if (pc.signalingState === 'stable' && this.pendingNegotiation.get(peerId) && !this.makingOffer.get(peerId)) {
        this.pendingNegotiation.set(peerId, false);
        void this.renegotiatePeer(peerId);
      }
    };

    pc.ontrack = (ev) => {
      let peerStream = this.remoteStreams.get(peerId);
      if (!peerStream) {
        peerStream = new MediaStream();
        this.remoteStreams.set(peerId, peerStream);
      }
      const incoming = ev.streams?.[0];
      if (incoming) {
        for (const t of incoming.getTracks()) {
          if (!peerStream.getTracks().some((existingTrack) => existingTrack.id === t.id)) {
            peerStream.addTrack(t);
          }
        }
      }
      if (!peerStream.getTracks().some((existingTrack) => existingTrack.id === ev.track.id)) {
        peerStream.addTrack(ev.track);
      }
      ev.track.onmute = () => this.emitStreams();
      ev.track.onunmute = () => this.emitStreams();
      ev.track.onended = () => {
        peerStream?.removeTrack(ev.track);
        this.emitStreams();
      };
      this.emitStreams();
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        pc.restartIce?.();
        this.onError?.(
          this.turnConfigured
            ? 'Eşler arası bağlantı kesildi, yeniden bağlanmaya çalışılıyor.'
            : 'NAT/güvenlik duvarı nedeniyle bağlantı kurulamadı. TURN sunucusu yapılandırılması gerekebilir.'
        );
      }
      this.emitStreams();
    };

    return pc;
  }

  private async renegotiatePeer(peerId: string): Promise<void> {
    if (!this.roomKey) return;
    const pc = this.createPeerConnection(peerId);
    if (this.makingOffer.get(peerId) || pc.signalingState !== 'stable') {
      this.pendingNegotiation.set(peerId, true);
      return;
    }
    this.pendingNegotiation.set(peerId, false);
    try {
      this.makingOffer.set(peerId, true);
      const offer = await pc.createOffer();
      if (pc.signalingState !== 'stable') {
        this.pendingNegotiation.set(peerId, true);
        return;
      }
      const enhancedOffer: RTCSessionDescriptionInit = {
        type: offer.type,
        sdp: offer.sdp ? enhanceOpusSdp(offer.sdp, this.audioQuality) : offer.sdp,
      };
      await pc.setLocalDescription(enhancedOffer);
      wsClient.send('voice:signal', {
        targetUserId: peerId,
        roomKey: this.roomKey,
        signal: { type: 'offer', sdp: pc.localDescription },
      });
    } catch {
      // Ignore transient negotiation race
    } finally {
      this.makingOffer.set(peerId, false);
      if (this.pendingNegotiation.get(peerId) && pc.signalingState === 'stable') {
        this.pendingNegotiation.set(peerId, false);
        void this.renegotiatePeer(peerId);
      }
    }
  }

  private async flushPendingCandidates(peerId: string, pc: RTCPeerConnection): Promise<void> {
    const queue = this.pendingCandidates.get(peerId);
    if (!queue || queue.length === 0 || !pc.remoteDescription) return;
    this.pendingCandidates.set(peerId, []);
    for (const candidate of queue) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
    }
  }

  public async handleSignal(fromUserId: string, roomKey: string, signal: Record<string, unknown>): Promise<void> {
    if (!this.roomKey || roomKey !== this.roomKey) return;
    const pc = this.createPeerConnection(fromUserId);
    const polite = Boolean(this.myUserId && this.myUserId < fromUserId);

    try {
      if (signal.type === 'offer' && signal.sdp) {
        const offerCollision = Boolean(this.makingOffer.get(fromUserId)) || pc.signalingState !== 'stable';
        const ignore = !polite && offerCollision;
        this.ignoreOffer.set(fromUserId, ignore);
        if (ignore) return;

        if (offerCollision && pc.signalingState === 'have-local-offer') {
          await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
        }
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp as RTCSessionDescriptionInit));
        await this.flushPendingCandidates(fromUserId, pc);
        const answer = await pc.createAnswer();
        const enhancedAnswer: RTCSessionDescriptionInit = {
          type: answer.type,
          sdp: answer.sdp ? enhanceOpusSdp(answer.sdp, this.audioQuality) : answer.sdp,
        };
        await pc.setLocalDescription(enhancedAnswer);
        wsClient.send('voice:signal', {
          targetUserId: fromUserId,
          roomKey: this.roomKey,
          signal: { type: 'answer', sdp: pc.localDescription },
        });
      } else if (signal.type === 'answer' && signal.sdp) {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp as RTCSessionDescriptionInit));
          await this.flushPendingCandidates(fromUserId, pc);
        }
      } else if (signal.type === 'candidate' && signal.candidate) {
        if (this.ignoreOffer.get(fromUserId)) return;
        const candInit = signal.candidate as RTCIceCandidateInit;
        if (!pc.remoteDescription || !pc.remoteDescription.type) {
          const queue = this.pendingCandidates.get(fromUserId) || [];
          queue.push(candInit);
          this.pendingCandidates.set(fromUserId, queue);
        } else {
          await pc.addIceCandidate(new RTCIceCandidate(candInit)).catch(() => {});
        }
      }
    } catch {
      // Ignore malformed/stale signal frames
    }
  }

  private setupSpeakingDetector(stream: MediaStream): void {
    try {
      if (this.speakingInterval) clearInterval(this.speakingInterval);
      if (this.audioContext) void this.audioContext.close();
      const audioTrack = stream.getAudioTracks()[0];
      if (!audioTrack) return;

      const ctx = new AudioContext();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      this.audioContext = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      this.speakingInterval = window.setInterval(() => {
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        if (!audioTrack.enabled || audioTrack.readyState !== 'live') {
          this.onAudioLevelChange?.(0);
          if (this.isSpeaking) {
            this.isSpeaking = false;
            this.onSpeakingChange?.(false);
          }
          return;
        }
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const normalizedLevel = Math.min(100, Math.round((avg / 64) * 100));
        this.onAudioLevelChange?.(normalizedLevel);
        const speakingNow = avg > 10;
        if (speakingNow !== this.isSpeaking) {
          this.isSpeaking = speakingNow;
          this.onSpeakingChange?.(speakingNow);
        }
      }, 150);
    } catch {
      // Ignore AudioContext blocks
    }
  }

  private emitStreams(): void {
    const list: PeerStreamInfo[] = [];
    for (const [userId, stream] of this.remoteStreams.entries()) {
      const pc = this.peers.get(userId);
      list.push({
        userId,
        stream: new MediaStream(stream.getTracks()),
        connectionState: pc?.connectionState || 'connecting',
      });
    }
    this.onStreamsChange?.(list);
  }

  public leave(): void {
    if (this.speakingInterval) {
      clearInterval(this.speakingInterval);
      this.speakingInterval = null;
    }
    if (this.audioContext) {
      void this.audioContext.close();
      this.audioContext = null;
    }
    this.cleanupMicGainPipeline();
    for (const pc of this.peers.values()) {
      pc.close();
    }
    this.peers.clear();
    this.remoteStreams.clear();
    this.pendingCandidates.clear();
    this.pendingNegotiation.clear();
    this.makingOffer.clear();
    this.ignoreOffer.clear();
    this.suppressNegotiation.clear();
    this.screenAudioSenders.clear();
    if (this.rawMicStream) {
      for (const t of this.rawMicStream.getTracks()) t.stop();
      this.rawMicStream = null;
    }
    if (this.localStream) {
      for (const t of this.localStream.getTracks()) t.stop();
      this.localStream = null;
    }
    if (this.screenStream) {
      for (const t of this.screenStream.getTracks()) t.stop();
      this.screenStream = null;
    }
    this.roomKey = null;
    this.emitStreams();
  }
}
