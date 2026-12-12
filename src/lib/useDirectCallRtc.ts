import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createCallId,
  createDmCallSession,
  fetchOrbitIceServers,
  sendDmCallCandidate,
  subscribeDmCallCandidates,
  subscribeDmCallDoc,
  subscribeUserDmCalls,
  translateMediaPermissionError,
  updateDmCallSession,
  validateIceCandidatePayload,
  validateSdpPayload,
  type DmCallMode,
  type OrbitDmCallDoc,
} from './orbitRtcSignaling';
import { createOrGetDmThread, sendVoiceCallNotification } from './orbitFirestore';
import { playOrbitNotificationSound } from './orbitNotifications';
import { playOrbitVoiceSound, type OrbitVoiceSoundTheme } from './orbitVoiceSounds';
import type { UserPublicProfile } from './orbitTypes';

export type DirectCallPhase =
  | 'idle'
  | 'outgoing_ringing'
  | 'incoming_ringing'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

export interface DirectCallVoicePreferences {
  inputDeviceId?: string;
  outputDeviceId?: string;
  videoDeviceId?: string;
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
  outputVolume: number;
  screenShareResolution?: '720p' | '1080p' | 'source';
  screenShareFps?: 15 | 30 | 60;
  screenShareAudio?: boolean;
  muteRingtone?: boolean;
  playSoundCues?: boolean;
  soundVolumePct?: number;
  soundTheme?: OrbitVoiceSoundTheme;
}

export interface UseDirectCallRtcOptions {
  currentUser: UserPublicProfile | null;
  preferences: DirectCallVoicePreferences;
  onNotice?: (message: string, tone?: 'info' | 'warning' | 'error' | 'success') => void;
}

const CALL_RING_TIMEOUT_MS = 45_000;

export function useDirectCallRtc({
  currentUser,
  preferences,
  onNotice,
}: UseDirectCallRtcOptions) {
  const [calls, setCalls] = useState<OrbitDmCallDoc[]>([]);
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [activeCallDoc, setActiveCallDoc] = useState<OrbitDmCallDoc | null>(null);
  const [phase, setPhase] = useState<DirectCallPhase>('idle');
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraEnabled, setIsCameraEnabled] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [hasTurnServer, setHasTurnServer] = useState(false);
  const [iceState, setIceState] = useState<RTCIceConnectionState>('new');
  const [minimized, setMinimized] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const cameraBackupTrackRef = useRef<MediaStreamTrack | null>(null);
  const mixedAudioContextRef = useRef<AudioContext | null>(null);
  const mixedAudioStreamRef = useRef<MediaStream | null>(null);
  const videoSenderRef = useRef<RTCRtpSender | null>(null);
  const audioSenderRef = useRef<RTCRtpSender | null>(null);
  const appliedAnswerEpochRef = useRef<number>(0);
  const appliedOfferEpochRef = useRef<number>(0);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const activeCallDocRef = useRef<OrbitDmCallDoc | null>(null);
  const connectedAtMsRef = useRef<number | null>(null);
  const closingRef = useRef(false);
  const joinedChimeCallIdRef = useRef<string | null>(null);
  const onNoticeRef = useRef(onNotice);
  onNoticeRef.current = onNotice;

  useEffect(() => {
    activeCallDocRef.current = activeCallDoc;
  }, [activeCallDoc]);

  const cleanupMixedAudio = useCallback(() => {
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

  const stopAllMediaAndPeer = useCallback(() => {
    closingRef.current = true;
    cleanupMixedAudio();
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      });
      screenStreamRef.current = null;
    }
    if (cameraBackupTrackRef.current) {
      try {
        cameraBackupTrackRef.current.stop();
      } catch {
        // Ignore
      }
      cameraBackupTrackRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      });
      remoteStreamRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // Ignore PC close errors
      }
      pcRef.current = null;
    }
    videoSenderRef.current = null;
    audioSenderRef.current = null;
    appliedAnswerEpochRef.current = 0;
    appliedOfferEpochRef.current = 0;
    pendingIceCandidatesRef.current = [];
    connectedAtMsRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setIsCameraEnabled(false);
    setIsScreenSharing(false);
    setDurationSec(0);
    setIceState('new');
    setMinimized(false);
    setTimeout(() => {
      closingRef.current = false;
    }, 80);
  }, [cleanupMixedAudio]);

  // Subscribe to ringing/active calls addressed to or started by current user
  useEffect(() => {
    if (!currentUser?.uid) {
      setCalls([]);
      return;
    }
    const unsub = subscribeUserDmCalls(
      currentUser.uid,
      (nextCalls) => {
        setCalls(nextCalls);
      },
      () => undefined
    );
    return unsub;
  }, [currentUser?.uid]);

  // Incoming ringing call (if not already in a call)
  const incomingCall = useMemo(() => {
    if (!currentUser?.uid || activeCallId) return null;
    return (
      calls.find((c) => c.calleeUid === currentUser.uid && c.status === 'ringing') || null
    );
  }, [activeCallId, calls, currentUser?.uid]);

  // Play polite incoming ringtone while ringing
  useEffect(() => {
    if (!incomingCall || preferences.muteRingtone) return;
    playOrbitNotificationSound('voice_call');
    const timer = window.setInterval(() => {
      playOrbitNotificationSound('voice_call');
    }, 3200);
    return () => window.clearInterval(timer);
  }, [incomingCall, preferences.muteRingtone]);

  // Watch active call document transitions
  useEffect(() => {
    if (!activeCallId || !currentUser?.uid) {
      setActiveCallDoc(null);
      return;
    }
    const unsub = subscribeDmCallDoc(activeCallId, (docData) => {
      if (!docData) {
        stopAllMediaAndPeer();
        setActiveCallId(null);
        setPhase('idle');
        return;
      }
      setActiveCallDoc(docData);
      if (docData.status === 'ended' || docData.status === 'rejected' || docData.status === 'missed') {
        if (docData.status === 'rejected' && docData.endedByUid !== currentUser.uid) {
          onNoticeRef.current?.(`${docData.calleeName} aramayı reddetti.`, 'info');
        } else if (docData.status === 'missed' && docData.endedByUid !== currentUser.uid) {
          onNoticeRef.current?.('Arama yanıtlanmadığı için sonlandırıldı.', 'info');
        } else if (docData.status === 'ended' && docData.endedByUid && docData.endedByUid !== currentUser.uid) {
          onNoticeRef.current?.('Karşı taraf aramayı sonlandırdı.', 'info');
        }
        if (docData.endedByUid !== currentUser.uid && !preferences.muteRingtone && preferences.playSoundCues !== false) {
          playOrbitVoiceSound('voice_leave', {
            volumePct: preferences.soundVolumePct ?? 85,
            theme: preferences.soundTheme ?? 'orbit',
          });
        }
        joinedChimeCallIdRef.current = null;
        stopAllMediaAndPeer();
        setActiveCallId(null);
        setPhase('idle');
      }
    });
    return unsub;
  }, [activeCallId, currentUser?.uid, preferences.muteRingtone, preferences.playSoundCues, preferences.soundTheme, preferences.soundVolumePct, stopAllMediaAndPeer]);

  // Call duration timer & join chime while connected
  useEffect(() => {
    if (phase !== 'connected') return;
    if (activeCallId && joinedChimeCallIdRef.current !== activeCallId) {
      joinedChimeCallIdRef.current = activeCallId;
      if (!preferences.muteRingtone && preferences.playSoundCues !== false) {
        playOrbitVoiceSound('voice_join', {
          volumePct: preferences.soundVolumePct ?? 85,
          theme: preferences.soundTheme ?? 'orbit',
        });
      }
    }
    if (!connectedAtMsRef.current) {
      connectedAtMsRef.current = Date.now();
    }
    const interval = window.setInterval(() => {
      if (!connectedAtMsRef.current) return;
      setDurationSec(Math.max(0, Math.floor((Date.now() - connectedAtMsRef.current) / 1000)));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeCallId, phase, preferences.muteRingtone, preferences.playSoundCues, preferences.soundTheme, preferences.soundVolumePct]);

  // Helper to acquire user media cleanly with audio-fallback if video hardware missing
  const acquireCallMedia = useCallback(
    async (withVideo: boolean, preferredFacing: 'user' | 'environment'): Promise<{
      stream: MediaStream;
      hasVideo: boolean;
      warning?: string;
    }> => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('Tarayıcınız gerçek zamanlı WebRTC medya erişimini desteklemiyor.');
      }

      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: preferences.echoCancellation,
        noiseSuppression: preferences.noiseSuppression,
        autoGainControl: preferences.autoGainControl,
        ...(preferences.inputDeviceId && preferences.inputDeviceId !== 'default'
          ? { deviceId: { ideal: preferences.inputDeviceId } }
          : {}),
      };

      if (!withVideo) {
        const audioStream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: false,
        });
        return { stream: audioStream, hasVideo: false };
      }

      const videoConstraints: MediaTrackConstraints = {
        width: { ideal: 1280, max: 1920 },
        height: { ideal: 720, max: 1080 },
        frameRate: { ideal: 24, max: 30 },
        ...(preferences.videoDeviceId && preferences.videoDeviceId !== 'default'
          ? { deviceId: { ideal: preferences.videoDeviceId } }
          : { facingMode: { ideal: preferredFacing } }),
      };

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: videoConstraints,
        });
        return { stream, hasVideo: stream.getVideoTracks().length > 0 };
      } catch (err) {
        // Retry audio-only if camera failed with non-audio error so user isn't blocked from talking
        const obj = typeof err === 'object' && err !== null ? (err as { name?: string }) : {};
        if (obj.name === 'NotFoundError' || obj.name === 'OverconstrainedError') {
          const fallbackStream = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraints,
            video: false,
          });
          return {
            stream: fallbackStream,
            hasVideo: false,
            warning: 'Kamera bulunamadığı için arama sesli modda başlatıldı.',
          };
        }
        throw err;
      }
    },
    [
      preferences.autoGainControl,
      preferences.echoCancellation,
      preferences.inputDeviceId,
      preferences.noiseSuppression,
      preferences.videoDeviceId,
    ]
  );

  // Build RTCPeerConnection with pre-negotiated sendrecv audio + video transceivers
  const buildPeerConnection = useCallback(
    async (
      callId: string,
      participantUids: string[],
      selfUid: string,
      peerUid: string,
      localMedia: MediaStream
    ): Promise<RTCPeerConnection> => {
      const iceConfig = await fetchOrbitIceServers();
      setHasTurnServer(iceConfig.hasTurn);

      const pc = new RTCPeerConnection({
        iceServers: iceConfig.iceServers,
        iceCandidatePoolSize: 4,
      });

      const remoteMedia = new MediaStream();
      remoteStreamRef.current = remoteMedia;
      setRemoteStream(remoteMedia);

      const audioTrack = localMedia.getAudioTracks()[0] || null;
      const videoTrack = localMedia.getVideoTracks()[0] || null;

      const audioTransceiver = pc.addTransceiver('audio', {
        direction: 'sendrecv',
        streams: [localMedia],
      });
      if (audioTrack) {
        await audioTransceiver.sender.replaceTrack(audioTrack);
      }
      audioSenderRef.current = audioTransceiver.sender;

      const videoTransceiver = pc.addTransceiver('video', {
        direction: 'sendrecv',
        streams: [localMedia],
      });
      if (videoTrack) {
        await videoTransceiver.sender.replaceTrack(videoTrack);
      }
      videoSenderRef.current = videoTransceiver.sender;

      pc.ontrack = (event) => {
        const stream = remoteStreamRef.current;
        if (!stream) return;
        const incomingTracks = event.streams[0]?.getTracks() || [event.track];
        incomingTracks.forEach((track) => {
          if (!stream.getTracks().some((t) => t.id === track.id)) {
            stream.addTrack(track);
          }
        });
        // Trigger React state refresh with shallow clone
        setRemoteStream(new MediaStream(stream.getTracks()));
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate || closingRef.current) return;
        const epoch = activeCallDocRef.current?.callerOfferEpoch || 1;
        void sendDmCallCandidate({
          callId,
          participantUids,
          senderUid: selfUid,
          targetUid: peerUid,
          epoch,
          candidate: event.candidate.toJSON(),
        });
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        setIceState(state);
        if (state === 'connected' || state === 'completed') {
          setPhase('connected');
          setMediaError(null);
        } else if (state === 'disconnected') {
          setPhase('reconnecting');
        } else if (state === 'failed') {
          setPhase('reconnecting');
          setMediaError('Ağ bağlantısı koptu. Yeniden bağlanma deneniyor...');
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setPhase('connected');
          setMediaError(null);
        } else if (pc.connectionState === 'failed') {
          setPhase('reconnecting');
        }
      };

      pcRef.current = pc;
      return pc;
    },
    []
  );

  // Flush queued remote ICE candidates once remoteDescription is set
  const flushPendingCandidates = useCallback(async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription || pendingIceCandidatesRef.current.length === 0) return;
    const queued = [...pendingIceCandidatesRef.current];
    pendingIceCandidatesRef.current = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale ICE candidate errors
      }
    }
  }, []);

  // Subscribe to ICE candidates for the active call
  useEffect(() => {
    if (!activeCallId || !currentUser?.uid) return;
    const unsub = subscribeDmCallCandidates(activeCallId, currentUser.uid, (candDoc) => {
      const candidate = validateIceCandidatePayload(candDoc.candidateJson);
      if (!candidate) return;
      const pc = pcRef.current;
      if (pc && pc.remoteDescription) {
        void pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => undefined);
      } else {
        pendingIceCandidatesRef.current.push(candidate);
      }
    });
    return unsub;
  }, [activeCallId, currentUser?.uid]);

  // Apply incoming answer (caller side) or renegotiated offer (callee side)
  useEffect(() => {
    const pc = pcRef.current;
    const docData = activeCallDoc;
    if (!pc || !docData || !currentUser?.uid) return;

    const isCaller = docData.callerUid === currentUser.uid;
    if (isCaller && docData.answerSdp) {
      const answerEpoch = docData.calleeAnswerEpoch || 1;
      if (answerEpoch > appliedAnswerEpochRef.current) {
        const parsedAnswer = validateSdpPayload(docData.answerSdp);
        if (parsedAnswer && pc.signalingState === 'have-local-offer') {
          appliedAnswerEpochRef.current = answerEpoch;
          void pc
            .setRemoteDescription(new RTCSessionDescription(parsedAnswer))
            .then(() => flushPendingCandidates(pc))
            .then(() => {
              setPhase((prev) => (prev === 'outgoing_ringing' ? 'connecting' : prev));
            })
            .catch(() => {
              setMediaError('Karşı taraf yanıtı (SDP) işlenemedi.');
            });
        }
      }
    } else if (!isCaller && docData.offerSdp) {
      const offerEpoch = docData.callerOfferEpoch || 1;
      if (offerEpoch > appliedOfferEpochRef.current) {
        const parsedOffer = validateSdpPayload(docData.offerSdp);
        if (parsedOffer) {
          appliedOfferEpochRef.current = offerEpoch;
          void pc
            .setRemoteDescription(new RTCSessionDescription(parsedOffer))
            .then(() => flushPendingCandidates(pc))
            .then(async () => {
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              await updateDmCallSession(docData.id, {
                answerSdp: JSON.stringify(pc.localDescription),
                calleeAnswerEpoch: offerEpoch,
              });
            })
            .catch(() => {
              setMediaError('Yeniden bağlantı teklifi uygulanamadı.');
            });
        }
      }
    }
  }, [activeCallDoc, currentUser?.uid, flushPendingCandidates]);

  // Start outgoing call timeout when ringing too long without answer
  useEffect(() => {
    if (phase !== 'outgoing_ringing' || !activeCallDoc || !currentUser?.uid) return;
    const timeout = window.setTimeout(() => {
      if (activeCallDocRef.current?.id === activeCallDoc.id && activeCallDocRef.current.status === 'ringing') {
        void updateDmCallSession(activeCallDoc.id, {
          status: 'missed',
          endedByUid: currentUser.uid,
          endedAtMs: Date.now(),
        }).catch(() => undefined);
        stopAllMediaAndPeer();
        setActiveCallId(null);
        setPhase('idle');
        onNoticeRef.current?.('Arama yanıtlanmadığı için zaman aşımına uğradı.', 'info');
      }
    }, CALL_RING_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [activeCallDoc, currentUser?.uid, phase, stopAllMediaAndPeer]);

  const startCall = useCallback(
    async (peer: UserPublicProfile, mode: DmCallMode, existingThreadId?: string) => {
      if (!currentUser?.uid) return;
      if (peer.uid === currentUser.uid) return;
      if (activeCallId) {
        onNoticeRef.current?.('Zaten devam eden bir aramanız var.', 'warning');
        return;
      }
      setMediaError(null);

      try {
        const { stream, hasVideo, warning } = await acquireCallMedia(mode === 'video', 'user');
        if (warning) onNoticeRef.current?.(warning, 'warning');
        localStreamRef.current = stream;
        setLocalStream(stream);
        setIsMuted(false);
        setIsCameraEnabled(hasVideo);
        setFacingMode('user');

        const threadId = existingThreadId || (await createOrGetDmThread(currentUser, peer));
        const callId = createCallId(currentUser.uid, peer.uid);
        const participantUids = [currentUser.uid, peer.uid].sort();

        const pc = await buildPeerConnection(callId, participantUids, currentUser.uid, peer.uid, stream);
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        await pc.setLocalDescription(offer);

        setActiveCallId(callId);
        setPhase('outgoing_ringing');

        await createDmCallSession({
          callId,
          threadId,
          caller: currentUser,
          callee: peer,
          mode,
          offerSdp: JSON.stringify(pc.localDescription),
          callerMuted: false,
          callerVideoEnabled: hasVideo,
        });

        void sendVoiceCallNotification({
          sender: currentUser,
          recipientUid: peer.uid,
          dmThreadId: threadId,
          isVideo: mode === 'video',
        });
      } catch (err) {
        stopAllMediaAndPeer();
        setActiveCallId(null);
        setPhase('idle');
        const msg = translateMediaPermissionError(err, mode === 'video');
        setMediaError(msg);
        onNoticeRef.current?.(msg, 'error');
      }
    },
    [acquireCallMedia, activeCallId, buildPeerConnection, currentUser, stopAllMediaAndPeer]
  );

  const acceptCall = useCallback(
    async (call: OrbitDmCallDoc, overrideMode?: DmCallMode) => {
      if (!currentUser?.uid) return;
      const desiredVideo = (overrideMode || call.mode) === 'video';
      setMediaError(null);
      try {
        const offerDesc = validateSdpPayload(call.offerSdp);
        if (!offerDesc) {
          throw new Error('Arama oturumu sinyali geçersiz veya süresi dolmuş.');
        }

        const { stream, hasVideo, warning } = await acquireCallMedia(desiredVideo, 'user');
        if (warning) onNoticeRef.current?.(warning, 'warning');
        localStreamRef.current = stream;
        setLocalStream(stream);
        setIsMuted(false);
        setIsCameraEnabled(hasVideo);
        setFacingMode('user');

        setActiveCallId(call.id);
        setActiveCallDoc(call);
        setPhase('connecting');

        const pc = await buildPeerConnection(
          call.id,
          call.participantUids,
          currentUser.uid,
          call.callerUid,
          stream
        );
        const offerEpoch = call.callerOfferEpoch || 1;
        appliedOfferEpochRef.current = offerEpoch;

        await pc.setRemoteDescription(new RTCSessionDescription(offerDesc));
        await flushPendingCandidates(pc);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        await updateDmCallSession(call.id, {
          status: 'active',
          mode: hasVideo || call.callerVideoEnabled ? 'video' : call.mode,
          answerSdp: JSON.stringify(pc.localDescription),
          calleeAnswerEpoch: offerEpoch,
          calleeMuted: false,
          calleeVideoEnabled: hasVideo,
        });
      } catch (err) {
        stopAllMediaAndPeer();
        setActiveCallId(null);
        setPhase('idle');
        const msg = translateMediaPermissionError(err, desiredVideo);
        setMediaError(msg);
        onNoticeRef.current?.(msg, 'error');
      }
    },
    [acquireCallMedia, buildPeerConnection, currentUser?.uid, flushPendingCandidates, stopAllMediaAndPeer]
  );

  const rejectCall = useCallback(
    async (callId: string) => {
      if (!currentUser?.uid) return;
      try {
        await updateDmCallSession(callId, {
          status: 'rejected',
          endedByUid: currentUser.uid,
          endedAtMs: Date.now(),
        });
      } catch {
        // Ignore if already ended
      }
    },
    [currentUser?.uid]
  );

  const endCall = useCallback(
    async (statusOverride?: 'ended' | 'missed') => {
      const current = activeCallDocRef.current;
      const uid = currentUser?.uid;
      if (current && !preferences.muteRingtone && preferences.playSoundCues !== false) {
        playOrbitVoiceSound('voice_leave', {
          volumePct: preferences.soundVolumePct ?? 85,
          theme: preferences.soundTheme ?? 'orbit',
        });
      }
      joinedChimeCallIdRef.current = null;
      stopAllMediaAndPeer();
      setActiveCallId(null);
      setPhase('idle');
      setMediaError(null);
      if (current && uid) {
        const finalStatus = statusOverride || (current.status === 'ringing' && current.callerUid === uid ? 'missed' : 'ended');
        await updateDmCallSession(current.id, {
          status: finalStatus,
          endedByUid: uid,
          endedAtMs: Date.now(),
        }).catch(() => undefined);
      }
    },
    [currentUser?.uid, preferences.muteRingtone, preferences.playSoundCues, preferences.soundTheme, preferences.soundVolumePct, stopAllMediaAndPeer]
  );

  const toggleMute = useCallback(async () => {
    const nextMuted = !isMuted;
    const stream = localStreamRef.current;
    if (stream) {
      stream.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
    setIsMuted(nextMuted);
    const docData = activeCallDocRef.current;
    if (docData && currentUser?.uid) {
      const isCaller = docData.callerUid === currentUser.uid;
      await updateDmCallSession(docData.id, {
        ...(isCaller ? { callerMuted: nextMuted } : { calleeMuted: nextMuted }),
      }).catch(() => undefined);
    }
  }, [currentUser?.uid, isMuted]);

  const toggleCamera = useCallback(async () => {
    const stream = localStreamRef.current;
    const sender = videoSenderRef.current;
    const docData = activeCallDocRef.current;
    if (!stream || !currentUser?.uid) return;

    if (isCameraEnabled) {
      stream.getVideoTracks().forEach((track) => {
        track.enabled = false;
        track.stop();
        stream.removeTrack(track);
      });
      if (sender) {
        await sender.replaceTrack(null).catch(() => undefined);
      }
      setLocalStream(new MediaStream(stream.getTracks()));
      setIsCameraEnabled(false);
      if (docData) {
        const isCaller = docData.callerUid === currentUser.uid;
        await updateDmCallSession(docData.id, {
          ...(isCaller ? { callerVideoEnabled: false } : { calleeVideoEnabled: false }),
        }).catch(() => undefined);
      }
      return;
    }

    // Turn camera ON dynamically even if started in voice mode
    try {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
        screenStreamRef.current = null;
        setIsScreenSharing(false);
      }
      if (cameraBackupTrackRef.current) {
        try {
          cameraBackupTrackRef.current.stop();
        } catch {
          // ignore
        }
        cameraBackupTrackRef.current = null;
      }
      cleanupMixedAudio();
      const micTrack = stream.getAudioTracks()[0] || null;
      if (audioSenderRef.current && micTrack) {
        await audioSenderRef.current.replaceTrack(micTrack).catch(() => undefined);
      }

      const camStream = await navigator.mediaDevices.getUserMedia({
        video: preferences.videoDeviceId && preferences.videoDeviceId !== 'default'
          ? { deviceId: { ideal: preferences.videoDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const newTrack = camStream.getVideoTracks()[0];
      if (!newTrack) throw new Error('Kamera akışı alınamadı.');
      stream.getVideoTracks().forEach((oldTrack) => {
        oldTrack.stop();
        stream.removeTrack(oldTrack);
      });
      stream.addTrack(newTrack);
      if (sender) {
        await sender.replaceTrack(newTrack);
      }
      setLocalStream(new MediaStream(stream.getTracks()));
      setIsCameraEnabled(true);
      setMediaError(null);
      if (docData) {
        const isCaller = docData.callerUid === currentUser.uid;
        await updateDmCallSession(docData.id, {
          mode: 'video',
          ...(isCaller ? { callerVideoEnabled: true } : { calleeVideoEnabled: true }),
        }).catch(() => undefined);
      }
    } catch (err) {
      const msg = translateMediaPermissionError(err, true);
      setMediaError(msg);
      onNoticeRef.current?.(msg, 'error');
    }
  }, [cleanupMixedAudio, currentUser?.uid, facingMode, isCameraEnabled, preferences.videoDeviceId]);

  const stopScreenShare = useCallback(async () => {
    const stream = localStreamRef.current;
    const videoSender = videoSenderRef.current;
    const audioSender = audioSenderRef.current;
    const docData = activeCallDocRef.current;

    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      screenStreamRef.current = null;
    }

    cleanupMixedAudio();
    if (audioSender && stream) {
      const micTrack = stream.getAudioTracks()[0] || null;
      await audioSender.replaceTrack(micTrack).catch(() => undefined);
    }

    if (stream) {
      stream.getVideoTracks().forEach((track) => {
        stream.removeTrack(track);
      });
    }

    const backupCam = cameraBackupTrackRef.current;
    cameraBackupTrackRef.current = null;
    const canRestoreCamera = Boolean(backupCam && backupCam.readyState === 'live');
    if (canRestoreCamera && backupCam && stream) {
      backupCam.enabled = true;
      stream.addTrack(backupCam);
      if (videoSender) {
        await videoSender.replaceTrack(backupCam).catch(() => undefined);
      }
      setIsCameraEnabled(true);
    } else {
      if (backupCam) {
        try {
          backupCam.stop();
        } catch {
          // ignore
        }
      }
      if (videoSender) {
        await videoSender.replaceTrack(null).catch(() => undefined);
      }
      setIsCameraEnabled(false);
    }

    if (stream) {
      setLocalStream(new MediaStream(stream.getTracks()));
    } else {
      setLocalStream(null);
    }
    setIsScreenSharing(false);

    if (docData && currentUser?.uid) {
      const isCaller = docData.callerUid === currentUser.uid;
      await updateDmCallSession(docData.id, {
        ...(isCaller
          ? { callerVideoEnabled: canRestoreCamera }
          : { calleeVideoEnabled: canRestoreCamera }),
      }).catch(() => undefined);
    }
  }, [cleanupMixedAudio, currentUser?.uid]);

  const toggleScreenShare = useCallback(async () => {
    const stream = localStreamRef.current;
    const videoSender = videoSenderRef.current;
    const audioSender = audioSenderRef.current;
    const docData = activeCallDocRef.current;
    if (!stream || !currentUser?.uid) return;

    if (screenStreamRef.current) {
      await stopScreenShare();
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      const msg = 'Tarayıcın veya cihazın canlı ekran paylaşımını desteklemiyor.';
      setMediaError(msg);
      onNoticeRef.current?.(msg, 'error');
      return;
    }

    const targetFps = preferences.screenShareFps ?? 30;
    const resPreset = preferences.screenShareResolution ?? '1080p';
    const wantAudio = preferences.screenShareAudio !== false;
    const videoConstraints: MediaTrackConstraints =
      resPreset === '720p'
        ? { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: targetFps } }
        : resPreset === '1080p'
          ? { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: targetFps } }
          : { frameRate: { ideal: targetFps } };

    try {
      let displayStream: MediaStream;
      try {
        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: videoConstraints,
          audio: wantAudio,
        });
      } catch (firstErr) {
        const firstName =
          typeof firstErr === 'object' && firstErr !== null && 'name' in firstErr
            ? String((firstErr as { name?: unknown }).name)
            : '';
        if (
          firstName === 'AbortError' ||
          firstName === 'NotAllowedError' ||
          firstName === 'PermissionDeniedError'
        ) {
          throw firstErr;
        }
        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: videoConstraints,
          audio: false,
        });
      }

      const displayVideoTrack = displayStream.getVideoTracks()[0];
      if (!displayVideoTrack) {
        displayStream.getTracks().forEach((t) => t.stop());
        throw new Error('Ekran video akışı alınamadı.');
      }

      // Preserve active camera track so stopping screen share restores it cleanly
      const existingCamTrack = stream.getVideoTracks().find((t) => t.readyState === 'live') || null;
      if (existingCamTrack && isCameraEnabled) {
        cameraBackupTrackRef.current = existingCamTrack;
        stream.removeTrack(existingCamTrack);
      } else {
        stream.getVideoTracks().forEach((oldTrack) => {
          oldTrack.stop();
          stream.removeTrack(oldTrack);
        });
      }

      displayStream.getVideoTracks().forEach((track) => {
        track.addEventListener('ended', () => {
          if (screenStreamRef.current === displayStream) {
            void stopScreenShare();
          }
        });
      });

      screenStreamRef.current = displayStream;
      stream.addTrack(displayVideoTrack);
      if (videoSender) {
        await videoSender.replaceTrack(displayVideoTrack).catch(() => undefined);
      }

      const displayAudioTrack = displayStream
        .getAudioTracks()
        .find((t) => t.readyState === 'live');
      const micTrack = stream.getAudioTracks()[0] || null;
      if (displayAudioTrack && audioSender) {
        try {
          cleanupMixedAudio();
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const dest = ctx.createMediaStreamDestination();
            if (micTrack && micTrack.readyState === 'live') {
              ctx.createMediaStreamSource(new MediaStream([micTrack])).connect(dest);
            }
            ctx.createMediaStreamSource(new MediaStream([displayAudioTrack])).connect(dest);
            mixedAudioContextRef.current = ctx;
            mixedAudioStreamRef.current = dest.stream;
            const mixedTrack = dest.stream.getAudioTracks()[0] || null;
            if (mixedTrack) {
              mixedTrack.enabled = true;
              await audioSender.replaceTrack(mixedTrack).catch(() => undefined);
            }
          }
        } catch {
          cleanupMixedAudio();
        }
      }

      setLocalStream(new MediaStream(stream.getTracks()));
      setIsScreenSharing(true);
      setMediaError(null);

      if (docData) {
        const isCaller = docData.callerUid === currentUser.uid;
        await updateDmCallSession(docData.id, {
          mode: 'video',
          ...(isCaller ? { callerVideoEnabled: true } : { calleeVideoEnabled: true }),
        }).catch(() => undefined);
      }
    } catch (err) {
      const name =
        typeof err === 'object' && err !== null && 'name' in err
          ? String((err as { name?: unknown }).name)
          : '';
      if (name === 'AbortError' || name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        const msg = 'Ekran paylaşımı izni verilmedi veya seçim iptal edildi.';
        setMediaError(msg);
        onNoticeRef.current?.(msg, 'warning');
      } else {
        const msg = 'Ekran paylaşımı başlatılamadı.';
        setMediaError(msg);
        onNoticeRef.current?.(msg, 'error');
      }
    }
  }, [
    cleanupMixedAudio,
    currentUser?.uid,
    isCameraEnabled,
    preferences.screenShareAudio,
    preferences.screenShareFps,
    preferences.screenShareResolution,
    stopScreenShare,
  ]);

  const flipCamera = useCallback(async () => {
    const stream = localStreamRef.current;
    const sender = videoSenderRef.current;
    if (!stream || !isCameraEnabled || isScreenSharing) return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { exact: nextFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      }).catch(() =>
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: nextFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
      );
      const nextTrack = camStream.getVideoTracks()[0];
      if (!nextTrack) return;
      stream.getVideoTracks().forEach((oldTrack) => {
        oldTrack.stop();
        stream.removeTrack(oldTrack);
      });
      stream.addTrack(nextTrack);
      if (sender) {
        await sender.replaceTrack(nextTrack);
      }
      setLocalStream(new MediaStream(stream.getTracks()));
      setFacingMode(nextFacing);
      setMediaError(null);
    } catch (err) {
      const msg = translateMediaPermissionError(err, true);
      onNoticeRef.current?.(msg, 'warning');
    }
  }, [facingMode, isCameraEnabled, isScreenSharing]);

  const reconnectMedia = useCallback(async () => {
    const pc = pcRef.current;
    const docData = activeCallDocRef.current;
    if (!pc || !docData || !currentUser?.uid) return;
    if (docData.callerUid !== currentUser.uid) {
      onNoticeRef.current?.('Yeniden bağlantı isteği karşı tarafa iletiliyor...', 'info');
      return;
    }
    try {
      setPhase('reconnecting');
      const offer = await pc.createOffer({ iceRestart: true });
      await pc.setLocalDescription(offer);
      const nextEpoch = (docData.callerOfferEpoch || 1) + 1;
      await updateDmCallSession(docData.id, {
        offerSdp: JSON.stringify(pc.localDescription),
        callerOfferEpoch: nextEpoch,
      });
      setMediaError(null);
    } catch {
      setMediaError('Yeniden bağlantı teklifi başlatılamadı.');
    }
  }, [currentUser?.uid]);

  // Clean up tracks on unmount
  useEffect(() => {
    return () => {
      stopAllMediaAndPeer();
    };
  }, [stopAllMediaAndPeer]);

  return {
    incomingCall,
    activeCall: activeCallDoc,
    phase,
    localStream,
    remoteStream,
    isMuted,
    isCameraEnabled,
    isScreenSharing,
    facingMode,
    mediaError,
    durationSec,
    hasTurnServer,
    iceState,
    minimized,
    setMinimized,
    clearMediaError: () => setMediaError(null),
    startCall,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
    stopScreenShare,
    flipCamera,
    reconnectMedia,
  };
}
