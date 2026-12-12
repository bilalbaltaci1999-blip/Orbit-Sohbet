import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createVoiceSessionId,
  deleteVoiceChannelSignal,
  fetchOrbitIceServers,
  isPolitePeer,
  removeVoiceChannelPeer,
  sendVoiceChannelSignal,
  subscribeVoiceChannelPeers,
  subscribeVoiceChannelSignals,
  translateMediaPermissionError,
  upsertVoiceChannelPeer,
  validateIceCandidatePayload,
  validateSdpPayload,
  type VoiceChannelPeerDoc,
  type VoiceChannelSignalDoc,
} from './orbitRtcSignaling';
import type { OrbitIceServer } from './orbitRtcConfig';

export interface VoiceRemotePeerMedia {
  uid: string;
  audioStream: MediaStream | null;
  videoStream: MediaStream | null;
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenEnabled: boolean;
  connectionState: RTCPeerConnectionState;
}

export interface ScreenShareMeta {
  width?: number;
  height?: number;
  frameRate?: number;
  hasAudio: boolean;
  label: string;
}

export interface UseVoiceChannelRtcOptions {
  selfUid: string | null;
  serverId: string | null;
  channelId: string | null;
  muted: boolean;
  deafened: boolean;
  canShareScreen?: boolean;
  screenShareResolution?: '720p' | '1080p' | 'source';
  screenShareFps?: 15 | 30 | 60;
  screenShareAudio?: boolean;
  inputMode: 'voice_activity' | 'push_to_talk';
  autoSensitivity: boolean;
  manualSensitivity: number;
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
  inputDeviceId?: string;
  outputDeviceId?: string;
  videoDeviceId?: string;
  outputVolume: number;
  onDevicesChanged?: () => void;
  onNotice?: (message: string) => void;
}

interface PeerRecord {
  uid: string;
  sessionId: string;
  pc: RTCPeerConnection;
  audioSender: RTCRtpSender | null;
  videoSender: RTCRtpSender | null;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingCandidates: RTCIceCandidateInit[];
  remoteAudioStream: MediaStream;
  remoteVideoStream: MediaStream;
  audioEl: HTMLAudioElement | null;
}

export function useVoiceChannelRtc({
  selfUid,
  serverId,
  channelId,
  muted,
  deafened,
  canShareScreen = true,
  screenShareResolution = '1080p',
  screenShareFps = 30,
  screenShareAudio = true,
  inputMode,
  autoSensitivity,
  manualSensitivity,
  echoCancellation,
  noiseSuppression,
  autoGainControl,
  inputDeviceId,
  outputDeviceId,
  videoDeviceId,
  outputVolume,
  onDevicesChanged,
  onNotice,
}: UseVoiceChannelRtcOptions) {
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [screenShareMeta, setScreenShareMeta] = useState<ScreenShareMeta | null>(null);
  const [screenShareError, setScreenShareError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isPttPressed, setIsPttPressed] = useState(false);
  const [remotePeers, setRemotePeers] = useState<Record<string, VoiceRemotePeerMedia>>({});
  const [channelPeerDocs, setChannelPeerDocs] = useState<VoiceChannelPeerDoc[]>([]);

  const sessionIdRef = useRef<string>(createVoiceSessionId());
  const iceServersRef = useRef<OrbitIceServer[]>([]);
  const peersRef = useRef<Map<string, PeerRecord>>(new Map());
  const localAudioStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const mixedAudioContextRef = useRef<AudioContext | null>(null);
  const mixedAudioStreamRef = useRef<MediaStream | null>(null);
  const mixedSourceKeyRef = useRef<string>('');
  const peerDocsRef = useRef<Record<string, VoiceChannelPeerDoc>>({});
  const holdUntilRef = useRef<number>(0);
  const onDevicesChangedRef = useRef(onDevicesChanged);
  onDevicesChangedRef.current = onDevicesChanged;
  const onNoticeRef = useRef(onNotice);
  onNoticeRef.current = onNotice;
  const lastPeerWriteKeyRef = useRef<string>('');

  const effectiveMicEnabled =
    Boolean(channelId) &&
    !muted &&
    !deafened &&
    (inputMode === 'voice_activity' || isPttPressed);

  const cleanupMixedAudio = useCallback(() => {
    mixedSourceKeyRef.current = '';
    if (mixedAudioStreamRef.current) {
      mixedAudioStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      mixedAudioStreamRef.current = null;
    }
    if (mixedAudioContextRef.current && mixedAudioContextRef.current.state !== 'closed') {
      void mixedAudioContextRef.current.close().catch(() => undefined);
    }
    mixedAudioContextRef.current = null;
  }, []);

  const refreshRemotePeerSnapshot = useCallback(() => {
    const next: Record<string, VoiceRemotePeerMedia> = {};
    peersRef.current.forEach((rec, uid) => {
      const meta = peerDocsRef.current[uid];
      const hasLiveAudio = rec.remoteAudioStream
        .getAudioTracks()
        .some((t) => t.readyState === 'live');
      const hasLiveVideo = Boolean(
        meta &&
          (meta.videoEnabled || meta.screenEnabled) &&
          rec.remoteVideoStream.getVideoTracks().some((t) => t.readyState === 'live')
      );
      next[uid] = {
        uid,
        audioStream: hasLiveAudio ? rec.remoteAudioStream : null,
        videoStream: hasLiveVideo ? rec.remoteVideoStream : null,
        audioEnabled: meta ? meta.audioEnabled : true,
        videoEnabled: meta ? meta.videoEnabled : false,
        screenEnabled: meta ? meta.screenEnabled : false,
        connectionState: rec.pc.connectionState,
      };
    });
    setRemotePeers(next);
  }, []);

  // Push-to-talk Space bar listener when in a voice channel with PTT mode
  useEffect(() => {
    if (!channelId || inputMode !== 'push_to_talk') {
      setIsPttPressed(false);
      return;
    }
    const isEditableElement = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && !isEditableElement(e.target)) {
        e.preventDefault();
        setIsPttPressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsPttPressed(false);
      }
    };
    const onBlur = () => setIsPttPressed(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [channelId, inputMode]);

  // Apply mic track enable/disable immediately when mute / deafen / PTT changes
  useEffect(() => {
    const stream = localAudioStreamRef.current;
    if (stream) {
      stream.getAudioTracks().forEach((track) => {
        track.enabled = effectiveMicEnabled;
      });
    }
    if (!effectiveMicEnabled) {
      setIsSpeaking(false);
      setMicLevel(0);
    }
  }, [effectiveMicEnabled]);

  // Apply output volume / deafen / sinkId to all connected remote peer audio elements
  useEffect(() => {
    const targetVolume = deafened ? 0 : Math.max(0, Math.min(1, outputVolume / 100));
    peersRef.current.forEach((rec) => {
      if (!rec.audioEl) return;
      rec.audioEl.muted = deafened;
      rec.audioEl.volume = targetVolume;
      const elWithSink = rec.audioEl as HTMLAudioElement & {
        setSinkId?: (id: string) => Promise<void>;
      };
      if (outputDeviceId && typeof elWithSink.setSinkId === 'function') {
        void elWithSink.setSinkId(outputDeviceId).catch(() => undefined);
      }
    });
  }, [deafened, outputDeviceId, outputVolume, remotePeers]);

  // Determine the outbound video track (screen share overrides camera track in the single video transceiver)
  const getActiveLocalVideoTrack = useCallback((): MediaStreamTrack | null => {
    const scrTrack = screenStreamRef.current?.getVideoTracks()[0];
    if (scrTrack && scrTrack.readyState === 'live') return scrTrack;
    const camTrack = cameraStreamRef.current?.getVideoTracks()[0];
    if (camTrack && camTrack.readyState === 'live') return camTrack;
    return null;
  }, []);

  // Mix microphone + display audio into a single outbound WebRTC audio track when screen sharing includes audio
  const getActiveLocalAudioTrack = useCallback((): MediaStreamTrack | null => {
    const micTrack =
      localAudioStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live') || null;
    const screenAudioTrack =
      screenStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live') || null;

    if (!screenAudioTrack) {
      cleanupMixedAudio();
      return micTrack;
    }

    if (!micTrack) {
      cleanupMixedAudio();
      return screenAudioTrack;
    }

    const sourceKey = `${micTrack.id}:${screenAudioTrack.id}`;
    const existingMixedTrack = mixedAudioStreamRef.current?.getAudioTracks()[0];
    if (
      mixedSourceKeyRef.current === sourceKey &&
      existingMixedTrack &&
      existingMixedTrack.readyState === 'live'
    ) {
      return existingMixedTrack;
    }

    cleanupMixedAudio();

    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!AudioCtx) {
      return micTrack;
    }

    try {
      const ctx = new AudioCtx();
      const dest = ctx.createMediaStreamDestination();
      const micSource = ctx.createMediaStreamSource(new MediaStream([micTrack]));
      const screenSource = ctx.createMediaStreamSource(new MediaStream([screenAudioTrack]));
      micSource.connect(dest);
      screenSource.connect(dest);
      mixedAudioContextRef.current = ctx;
      mixedAudioStreamRef.current = dest.stream;
      mixedSourceKeyRef.current = sourceKey;
      return dest.stream.getAudioTracks()[0] || micTrack;
    } catch {
      cleanupMixedAudio();
      return micTrack;
    }
  }, [cleanupMixedAudio]);

  const syncOutboundTracksToAllPeers = useCallback(async () => {
    const audioTrack = getActiveLocalAudioTrack();
    const videoTrack = getActiveLocalVideoTrack();
    await Promise.allSettled(
      Array.from(peersRef.current.values()).map(async (rec) => {
        if (rec.audioSender) {
          await rec.audioSender.replaceTrack(audioTrack).catch(() => undefined);
        }
        if (rec.videoSender) {
          await rec.videoSender.replaceTrack(videoTrack).catch(() => undefined);
        }
      })
    );
  }, [getActiveLocalAudioTrack, getActiveLocalVideoTrack]);

  // Capture microphone stream & measure RMS speaking state while in voice channel
  useEffect(() => {
    if (!selfUid || !serverId || !channelId) {
      setMicLevel(0);
      setIsSpeaking(false);
      setMicError(null);
      if (localAudioStreamRef.current) {
        localAudioStreamRef.current.getTracks().forEach((t) => t.stop());
        localAudioStreamRef.current = null;
      }
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicError('Tarayıcın canlı mikrofon yakalamayı desteklemiyor.');
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let timer: number | null = null;

    const initMic = async () => {
      try {
        setMicError(null);
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation,
            noiseSuppression,
            autoGainControl,
            ...(inputDeviceId && inputDeviceId !== 'default'
              ? { deviceId: { ideal: inputDeviceId } }
              : {}),
          },
          video: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.getAudioTracks().forEach((track) => {
          track.enabled = effectiveMicEnabled;
        });
        localAudioStreamRef.current = stream;
        onDevicesChangedRef.current?.();
        void syncOutboundTracksToAllPeers();

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.6;
        source.connect(analyser);

        const buffer = new Uint8Array(analyser.fftSize);
        const threshold = autoSensitivity
          ? 12
          : Math.max(6, Math.min(85, Math.round(manualSensitivity * 0.45)));

        timer = window.setInterval(() => {
          if (cancelled) return;
          const trackEnabled = stream?.getAudioTracks().some((t) => t.enabled);
          if (!trackEnabled) {
            setMicLevel((prev) => (prev === 0 ? prev : 0));
            setIsSpeaking((prev) => (prev === false ? prev : false));
            return;
          }
          analyser.getByteTimeDomainData(buffer);
          let sumSq = 0;
          for (let i = 0; i < buffer.length; i += 1) {
            const normalized = (buffer[i] - 128) / 128;
            sumSq += normalized * normalized;
          }
          const rms = Math.sqrt(sumSq / buffer.length);
          const pct = Math.min(100, Math.round(rms * 280));
          setMicLevel((prev) => (prev === pct ? prev : pct));
          const now = Date.now();
          if (pct >= threshold) {
            holdUntilRef.current = now + 450;
            setIsSpeaking((prev) => (prev === true ? prev : true));
          } else if (now > holdUntilRef.current) {
            setIsSpeaking((prev) => (prev === false ? prev : false));
          }
        }, 120);
      } catch (err) {
        if (cancelled) return;
        setMicError(translateMediaPermissionError(err, false));
        setMicLevel(0);
        setIsSpeaking(false);
      }
    };

    void initMic();

    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      if (localAudioStreamRef.current === stream) {
        localAudioStreamRef.current = null;
      }
      if (audioCtx && audioCtx.state !== 'closed') {
        void audioCtx.close().catch(() => undefined);
      }
    };
  }, [
    autoGainControl,
    autoSensitivity,
    channelId,
    echoCancellation,
    inputDeviceId,
    manualSensitivity,
    noiseSuppression,
    selfUid,
    serverId,
    syncOutboundTracksToAllPeers,
  ]);

  const cleanupPeerRecord = useCallback((uid: string) => {
    const rec = peersRef.current.get(uid);
    if (!rec) return;
    peersRef.current.delete(uid);
    try {
      rec.pc.ontrack = null;
      rec.pc.onicecandidate = null;
      rec.pc.onnegotiationneeded = null;
      rec.pc.onconnectionstatechange = null;
      rec.pc.close();
    } catch {
      // ignore
    }
    if (rec.audioEl) {
      try {
        rec.audioEl.pause();
        rec.audioEl.srcObject = null;
        rec.audioEl.remove();
      } catch {
        // ignore
      }
    }
  }, []);

  const stopCamera = useCallback(() => {
    setCameraStream((prev) => {
      if (prev) prev.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
      return null;
    });
    void syncOutboundTracksToAllPeers();
  }, [syncOutboundTracksToAllPeers]);

  const stopScreenShare = useCallback(() => {
    setScreenStream((prev) => {
      if (prev) prev.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      return null;
    });
    setScreenShareMeta(null);
    cleanupMixedAudio();
    void syncOutboundTracksToAllPeers();
  }, [cleanupMixedAudio, syncOutboundTracksToAllPeers]);

  // Immediately stop active screen share if server/channel permission is revoked mid-session
  useEffect(() => {
    if (canShareScreen === false && screenStreamRef.current) {
      stopScreenShare();
      const msg = 'Ekran paylaşımı iznin kaldırıldığı için yayın durduruldu.';
      setScreenShareError(msg);
      onNoticeRef.current?.(msg);
    }
  }, [canShareScreen, stopScreenShare]);

  const toggleCamera = useCallback(async () => {
    setCameraError(null);
    if (cameraStreamRef.current) {
      stopCamera();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Tarayıcın kamera erişimini desteklemiyor.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video:
          videoDeviceId && videoDeviceId !== 'default'
            ? { deviceId: { ideal: videoDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      stream.getVideoTracks().forEach((track) => {
        track.addEventListener('ended', () => {
          if (cameraStreamRef.current === stream) {
            cameraStreamRef.current = null;
            setCameraStream(null);
            void syncOutboundTracksToAllPeers();
          }
        });
      });
      cameraStreamRef.current = stream;
      setCameraStream(stream);
      await syncOutboundTracksToAllPeers();
    } catch (err) {
      const msg = translateMediaPermissionError(err, true);
      setCameraError(msg);
      onNoticeRef.current?.(msg);
    }
  }, [stopCamera, syncOutboundTracksToAllPeers, videoDeviceId]);

  const toggleScreenShare = useCallback(async () => {
    setScreenShareError(null);
    if (screenStreamRef.current) {
      stopScreenShare();
      return;
    }
    if (canShareScreen === false) {
      const msg = 'Bu kanalda ekran paylaşımı iznin bulunmuyor.';
      setScreenShareError(msg);
      onNoticeRef.current?.(msg);
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getDisplayMedia !== 'function'
    ) {
      const msg = 'Tarayıcın veya bu ortam canlı ekran paylaşımını desteklemiyor.';
      setScreenShareError(msg);
      onNoticeRef.current?.(msg);
      return;
    }

    const fps = screenShareFps || 30;
    const videoConstraints: MediaTrackConstraints =
      screenShareResolution === '720p'
        ? { width: { ideal: 1280, max: 1280 }, height: { ideal: 720, max: 720 }, frameRate: { ideal: fps, max: fps } }
        : screenShareResolution === '1080p'
          ? { width: { ideal: 1920, max: 1920 }, height: { ideal: 1080, max: 1080 }, frameRate: { ideal: fps, max: fps } }
          : { frameRate: { ideal: fps, max: fps } };
    const wantAudio = screenShareAudio !== false;

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: videoConstraints,
          audio: wantAudio,
        });
      } catch (firstErr) {
        const firstName =
          typeof firstErr === 'object' && firstErr !== null && 'name' in firstErr
            ? String((firstErr as { name?: unknown }).name)
            : '';
        if (
          wantAudio &&
          firstName !== 'AbortError' &&
          firstName !== 'NotAllowedError' &&
          firstName !== 'PermissionDeniedError'
        ) {
          stream = await navigator.mediaDevices.getDisplayMedia({
            video: videoConstraints,
            audio: false,
          });
        } else {
          throw firstErr;
        }
      }

      const primaryVideoTrack = stream.getVideoTracks()[0];
      const trackSettings = primaryVideoTrack?.getSettings?.();
      const hasAudio = stream.getAudioTracks().some((t) => t.readyState === 'live');
      const meta: ScreenShareMeta = {
        width: trackSettings?.width,
        height: trackSettings?.height,
        frameRate: trackSettings?.frameRate,
        hasAudio,
        label: primaryVideoTrack?.label || 'Ekran Akışı',
      };

      stream.getVideoTracks().forEach((track) => {
        track.addEventListener('ended', () => {
          if (screenStreamRef.current === stream) {
            stream.getTracks().forEach((t) => {
              try {
                t.stop();
              } catch {
                // ignore
              }
            });
            screenStreamRef.current = null;
            setScreenStream(null);
            setScreenShareMeta(null);
            cleanupMixedAudio();
            void syncOutboundTracksToAllPeers();
          }
        });
      });

      screenStreamRef.current = stream;
      setScreenStream(stream);
      setScreenShareMeta(meta);
      await syncOutboundTracksToAllPeers();
    } catch (err) {
      const name =
        typeof err === 'object' && err !== null && 'name' in err
          ? String((err as { name?: unknown }).name)
          : '';
      if (name === 'AbortError' || name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        const msg = 'Ekran paylaşımı izni verilmedi veya seçim iptal edildi.';
        setScreenShareError(msg);
        onNoticeRef.current?.(msg);
      } else {
        const msg = 'Ekran paylaşımı başlatılamadı.';
        setScreenShareError(msg);
        onNoticeRef.current?.(msg);
      }
    }
  }, [
    canShareScreen,
    cleanupMixedAudio,
    screenShareAudio,
    screenShareFps,
    screenShareResolution,
    stopScreenShare,
    syncOutboundTracksToAllPeers,
  ]);

  // Publish own voicePeer doc when joining/toggling media
  useEffect(() => {
    if (!selfUid || !serverId || !channelId) {
      lastPeerWriteKeyRef.current = '';
      return;
    }
    const writeKey = `${serverId}:${channelId}:${selfUid}:${sessionIdRef.current}:${effectiveMicEnabled}:${Boolean(cameraStream)}:${Boolean(screenStream)}`;
    if (lastPeerWriteKeyRef.current === writeKey) return;
    lastPeerWriteKeyRef.current = writeKey;
    void upsertVoiceChannelPeer({
      serverId,
      channelId,
      uid: selfUid,
      sessionId: sessionIdRef.current,
      audioEnabled: effectiveMicEnabled,
      videoEnabled: Boolean(cameraStream),
      screenEnabled: Boolean(screenStream),
    }).catch(() => undefined);
  }, [cameraStream, channelId, effectiveMicEnabled, screenStream, selfUid, serverId]);

  // Mesh WebRTC orchestration per active voice channel
  useEffect(() => {
    if (!selfUid || !serverId || !channelId) {
      peersRef.current.forEach((_, uid) => cleanupPeerRecord(uid));
      peerDocsRef.current = {};
      setRemotePeers({});
      setChannelPeerDocs([]);
      return;
    }

    const activeServerId = serverId;
    const activeChannelId = channelId;
    const mySessionId = createVoiceSessionId();
    sessionIdRef.current = mySessionId;
    let disposed = false;

    const createOrGetPeerRecord = async (remotePeer: VoiceChannelPeerDoc): Promise<PeerRecord> => {
      const existing = peersRef.current.get(remotePeer.uid);
      if (existing && existing.sessionId === remotePeer.sessionId) {
        return existing;
      }
      if (existing) {
        cleanupPeerRecord(remotePeer.uid);
      }

      if (iceServersRef.current.length === 0) {
        const cfg = await fetchOrbitIceServers();
        iceServersRef.current = cfg.iceServers;
      }

      const pc = new RTCPeerConnection({
        iceServers: iceServersRef.current,
        iceCandidatePoolSize: 3,
      });

      const remoteAudioStream = new MediaStream();
      const remoteVideoStream = new MediaStream();
      let audioEl: HTMLAudioElement | null = null;
      if (typeof document !== 'undefined') {
        audioEl = document.createElement('audio');
        audioEl.autoplay = true;
        audioEl.setAttribute('playsinline', 'true');
        audioEl.muted = deafened;
        audioEl.volume = deafened ? 0 : Math.max(0, Math.min(1, outputVolume / 100));
        audioEl.srcObject = remoteAudioStream;
        audioEl.style.display = 'none';
        document.body.appendChild(audioEl);
        const elWithSink = audioEl as HTMLAudioElement & {
          setSinkId?: (id: string) => Promise<void>;
        };
        if (outputDeviceId && typeof elWithSink.setSinkId === 'function') {
          void elWithSink.setSinkId(outputDeviceId).catch(() => undefined);
        }
      }

      const audioTransceiver = pc.addTransceiver('audio', { direction: 'sendrecv' });
      const localAudioTrack = getActiveLocalAudioTrack();
      if (localAudioTrack) {
        await audioTransceiver.sender.replaceTrack(localAudioTrack).catch(() => undefined);
      }

      const videoTransceiver = pc.addTransceiver('video', { direction: 'sendrecv' });
      const localVideoTrack = getActiveLocalVideoTrack();
      if (localVideoTrack) {
        await videoTransceiver.sender.replaceTrack(localVideoTrack).catch(() => undefined);
      }

      const rec: PeerRecord = {
        uid: remotePeer.uid,
        sessionId: remotePeer.sessionId,
        pc,
        audioSender: audioTransceiver.sender,
        videoSender: videoTransceiver.sender,
        makingOffer: false,
        ignoreOffer: false,
        pendingCandidates: [],
        remoteAudioStream,
        remoteVideoStream,
        audioEl,
      };
      peersRef.current.set(remotePeer.uid, rec);

      pc.ontrack = (event) => {
        const track = event.track;
        if (track.kind === 'audio') {
          if (!rec.remoteAudioStream.getTracks().some((t) => t.id === track.id)) {
            rec.remoteAudioStream.addTrack(track);
          }
          if (rec.audioEl) {
            rec.audioEl.srcObject = rec.remoteAudioStream;
            void rec.audioEl.play().catch(() => undefined);
          }
          track.addEventListener('ended', () => {
            rec.remoteAudioStream.removeTrack(track);
            refreshRemotePeerSnapshot();
          });
        } else if (track.kind === 'video') {
          if (!rec.remoteVideoStream.getTracks().some((t) => t.id === track.id)) {
            rec.remoteVideoStream.addTrack(track);
          }
          track.addEventListener('ended', () => {
            rec.remoteVideoStream.removeTrack(track);
            refreshRemotePeerSnapshot();
          });
        }
        refreshRemotePeerSnapshot();
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate || disposed) return;
        void sendVoiceChannelSignal({
          serverId: activeServerId,
          channelId: activeChannelId,
          fromUid: selfUid,
          toUid: remotePeer.uid,
          fromSessionId: mySessionId,
          toSessionId: remotePeer.sessionId,
          kind: 'ice',
          payload: event.candidate.toJSON(),
        });
      };

      pc.onconnectionstatechange = () => {
        refreshRemotePeerSnapshot();
      };

      // Only the lexicographically smaller UID initiates the initial offer so glare is prevented
      if (isPolitePeer(selfUid, remotePeer.uid)) {
        try {
          rec.makingOffer = true;
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await sendVoiceChannelSignal({
            serverId: activeServerId,
            channelId: activeChannelId,
            fromUid: selfUid,
            toUid: remotePeer.uid,
            fromSessionId: mySessionId,
            toSessionId: remotePeer.sessionId,
            kind: 'offer',
            payload: pc.localDescription,
          });
        } catch {
          // Will recover via peer update/reconnect
        } finally {
          rec.makingOffer = false;
        }
      }

      refreshRemotePeerSnapshot();
      return rec;
    };

    const handleIncomingSignal = async (sig: VoiceChannelSignalDoc) => {
      if (disposed) return;
      if (sig.toSessionId !== mySessionId && sig.kind !== 'offer') {
        void deleteVoiceChannelSignal(activeServerId, activeChannelId, sig.id);
        return;
      }

      const remoteDoc = peerDocsRef.current[sig.fromUid] || {
        uid: sig.fromUid,
        serverId: activeServerId,
        channelId: activeChannelId,
        sessionId: sig.fromSessionId,
        audioEnabled: true,
        videoEnabled: false,
        screenEnabled: false,
      };

      const rec = await createOrGetPeerRecord(remoteDoc);
      const pc = rec.pc;
      const polite = isPolitePeer(selfUid, sig.fromUid);

      try {
        if (sig.kind === 'offer' || sig.kind === 'answer') {
          const desc = validateSdpPayload(sig.payloadJson);
          if (!desc) return;

          const offerCollision =
            desc.type === 'offer' && (rec.makingOffer || pc.signalingState !== 'stable');
          rec.ignoreOffer = !polite && offerCollision;
          if (rec.ignoreOffer) return;

          await pc.setRemoteDescription(new RTCSessionDescription(desc));
          if (rec.pendingCandidates.length > 0) {
            const queued = [...rec.pendingCandidates];
            rec.pendingCandidates = [];
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => undefined);
            }
          }
          if (desc.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await sendVoiceChannelSignal({
              serverId: activeServerId,
              channelId: activeChannelId,
              fromUid: selfUid,
              toUid: sig.fromUid,
              fromSessionId: mySessionId,
              toSessionId: sig.fromSessionId,
              kind: 'answer',
              payload: pc.localDescription,
            });
          }
        } else if (sig.kind === 'ice') {
          const cand = validateIceCandidatePayload(sig.payloadJson);
          if (!cand) return;
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => undefined);
          } else {
            rec.pendingCandidates.push(cand);
          }
        }
      } finally {
        void deleteVoiceChannelSignal(activeServerId, activeChannelId, sig.id);
      }
    };

    void upsertVoiceChannelPeer({
      serverId: activeServerId,
      channelId: activeChannelId,
      uid: selfUid,
      sessionId: mySessionId,
      audioEnabled: effectiveMicEnabled,
      videoEnabled: Boolean(cameraStreamRef.current),
      screenEnabled: Boolean(screenStreamRef.current),
    }).catch(() => undefined);

    const unsubPeers = subscribeVoiceChannelPeers(activeServerId, activeChannelId, (peers) => {
      if (disposed) return;
      setChannelPeerDocs(peers);
      const nextMap: Record<string, VoiceChannelPeerDoc> = {};
      peers.forEach((p) => {
        if (p.uid !== selfUid) {
          nextMap[p.uid] = p;
        }
      });
      peerDocsRef.current = nextMap;

      // Remove peers that left
      Array.from(peersRef.current.keys()).forEach((uid) => {
        if (!nextMap[uid]) {
          cleanupPeerRecord(uid);
        }
      });

      // Connect to newly joined or refreshed peers
      Object.values(nextMap).forEach((remotePeer) => {
        void createOrGetPeerRecord(remotePeer);
      });
      refreshRemotePeerSnapshot();
    });

    const unsubSignals = subscribeVoiceChannelSignals(
      activeServerId,
      activeChannelId,
      selfUid,
      (sig) => {
        void handleIncomingSignal(sig);
      }
    );

    const handleBeforeUnload = () => {
      void removeVoiceChannelPeer(activeServerId, activeChannelId, selfUid);
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      disposed = true;
      window.removeEventListener('beforeunload', handleBeforeUnload);
      unsubPeers();
      unsubSignals();
      Array.from(peersRef.current.keys()).forEach((uid) => cleanupPeerRecord(uid));
      peerDocsRef.current = {};
      setRemotePeers({});
      setChannelPeerDocs([]);
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        cameraStreamRef.current = null;
        setCameraStream(null);
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
        setScreenStream(null);
      }
      setScreenShareMeta(null);
      cleanupMixedAudio();
      void removeVoiceChannelPeer(activeServerId, activeChannelId, selfUid);
    };
  }, [
    channelId,
    cleanupMixedAudio,
    cleanupPeerRecord,
    getActiveLocalAudioTrack,
    getActiveLocalVideoTrack,
    refreshRemotePeerSnapshot,
    selfUid,
    serverId,
  ]);

  return {
    micLevel,
    isSpeaking,
    micError,
    cameraStream,
    screenStream,
    screenShareMeta,
    cameraError,
    screenShareError,
    isPttPressed,
    setIsPttPressed,
    remotePeers,
    channelPeerDocs,
    toggleCamera,
    stopCamera,
    toggleScreenShare,
    stopScreenShare,
  };
}
