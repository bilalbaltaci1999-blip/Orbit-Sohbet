import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { fetchSystemCapabilities } from './orbitApi';
import {
  deleteRtcSignal,
  removeRtcParticipant,
  sendRtcSignal,
  upsertRtcParticipant,
} from './orbitFirestore';
import type {
  OrbitUserSettings,
  RtcParticipantDoc,
  RtcRoomType,
  RtcSignalDoc,
  UserPublicProfile,
} from './orbitTypes';

export interface ActiveRtcRoomTarget {
  roomId: string;
  roomType: RtcRoomType;
  serverId?: string;
  channelId?: string;
  groupId?: string;
  dmThreadId?: string;
  roomLabel?: string;
}

export interface RemoteRtcMediaStream {
  uid: string;
  stream: MediaStream;
  displayName: string;
}

export function buildRtcRoomId(input: {
  roomType: RtcRoomType;
  serverId?: string;
  channelId?: string;
  groupId?: string;
  dmThreadId?: string;
}): string {
  const safe = (v?: string) => (v || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  if (input.roomType === 'voice_channel') {
    return `srv-${safe(input.serverId)}-${safe(input.channelId)}`.slice(0, 120);
  }
  if (input.roomType === 'group_call') {
    return `grp-${safe(input.groupId)}`.slice(0, 120);
  }
  return `dm-${safe(input.dmThreadId)}`.slice(0, 120);
}

/**
 * Deterministic tie-breaker for WebRTC mesh connections:
 * the lexicographically smaller UID initiates the initial offer; the larger UID is polite.
 */
export function isRtcInitiator(selfUid: string, peerUid: string): boolean {
  return selfUid.localeCompare(peerUid) < 0;
}

export function isScreenShareSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices) &&
    typeof navigator.mediaDevices.getDisplayMedia === 'function'
  );
}

export function computeOutputAudioGain(
  outputVolume: number,
  deafened: boolean,
  streamDucking: boolean,
  someoneSpeaking: boolean,
  isScreenAudio = false
): number {
  if (deafened) return 0;
  const clamped = Math.max(0, Math.min(100, Number.isFinite(outputVolume) ? outputVolume : 72));
  const base = clamped / 100;
  if (isScreenAudio && streamDucking && someoneSpeaking) {
    return Number((base * 0.32).toFixed(3));
  }
  return Number(base.toFixed(3));
}

interface PeerEntry {
  pc: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  audioSenders: RTCRtpSender[];
  screenSenders: RTCRtpSender[];
  pendingIce: RTCIceCandidateInit[];
  remoteDescSet: boolean;
}

export function useOrbitRtcCall(options: {
  profile: UserPublicProfile | null;
  activeRoom: ActiveRtcRoomTarget | null;
  voiceSettings: OrbitUserSettings['voice'];
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
  joinedAtMs: number;
}) {
  const { profile, activeRoom, voiceSettings, muted, deafened, speaking, joinedAtMs } = options;

  const [participants, setParticipants] = useState<RtcParticipantDoc[]>([]);
  const [participantsLoadedRoomId, setParticipantsLoadedRoomId] = useState<string>('');
  const [peerStates, setPeerStates] = useState<Record<string, RTCPeerConnectionState>>({});
  const [remoteAudioStreams, setRemoteAudioStreams] = useState<RemoteRtcMediaStream[]>([]);
  const [remoteScreenStreams, setRemoteScreenStreams] = useState<RemoteRtcMediaStream[]>([]);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [micPermissionGranted, setMicPermissionGranted] = useState(false);
  const [rtcError, setRtcError] = useState<string | null>(null);

  const peersRef = useRef<Map<string, PeerEntry>>(new Map());
  const localMicStreamRef = useRef<MediaStream | null>(null);
  const localScreenStreamRef = useRef<MediaStream | null>(null);
  const processedSignalsRef = useRef<Set<string>>(new Set());
  const iceServersRef = useRef<RTCIceServer[]>([
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ]);
  const participantsRef = useRef<RtcParticipantDoc[]>([]);
  participantsRef.current = participants;

  const clearRtcError = useCallback(() => setRtcError(null), []);

  const roomKey = activeRoom?.roomId || '';
  const selfUid = profile?.uid || '';

  const cleanupPeer = useCallback((peerUid: string) => {
    const entry = peersRef.current.get(peerUid);
    if (entry) {
      try {
        entry.pc.onicecandidate = null;
        entry.pc.ontrack = null;
        entry.pc.onnegotiationneeded = null;
        entry.pc.onconnectionstatechange = null;
        entry.pc.close();
      } catch {
        // ignore close errors
      }
      peersRef.current.delete(peerUid);
    }
    setPeerStates((prev) => {
      if (!(peerUid in prev)) return prev;
      const next = { ...prev };
      delete next[peerUid];
      return next;
    });
    setRemoteAudioStreams((prev) => prev.filter((item) => item.uid !== peerUid));
    setRemoteScreenStreams((prev) => prev.filter((item) => item.uid !== peerUid));
  }, []);

  const stopLocalScreenTracks = useCallback(() => {
    const stream = localScreenStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.onended = null;
          track.stop();
        } catch {
          // ignore
        }
      });
      localScreenStreamRef.current = null;
    }
    for (const entry of peersRef.current.values()) {
      for (const sender of entry.screenSenders) {
        try {
          entry.pc.removeTrack(sender);
        } catch {
          // ignore
        }
      }
      entry.screenSenders = [];
    }
    setLocalScreenStream(null);
    setIsScreenSharing(false);
  }, []);

  const stopAllMediaAndPeers = useCallback(() => {
    stopLocalScreenTracks();
    for (const peerUid of Array.from(peersRef.current.keys())) {
      cleanupPeer(peerUid);
    }
    if (localMicStreamRef.current) {
      localMicStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      localMicStreamRef.current = null;
    }
    setMicPermissionGranted(false);
    setRemoteAudioStreams([]);
    setRemoteScreenStreams([]);
    setPeerStates({});
    processedSignalsRef.current.clear();
  }, [cleanupPeer, stopLocalScreenTracks]);

  const sendSignalForRoom = useCallback(
    async (
      toUid: string,
      type: 'offer' | 'answer' | 'ice' | 'bye',
      payload?: { sdp?: string; candidate?: string }
    ) => {
      if (!roomKey || !selfUid || !toUid || toUid === selfUid) return;
      await sendRtcSignal({
        roomId: roomKey,
        fromUid: selfUid,
        toUid,
        type,
        sdp: payload?.sdp,
        candidate: payload?.candidate,
      });
    },
    [roomKey, selfUid]
  );

  const ensurePeerConnection = useCallback(
    (peerUid: string): PeerEntry | null => {
      if (!roomKey || !selfUid || !peerUid || peerUid === selfUid) return null;
      const existing = peersRef.current.get(peerUid);
      if (existing) return existing;
      if (typeof RTCPeerConnection === 'undefined') return null;

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      const entry: PeerEntry = {
        pc,
        makingOffer: false,
        ignoreOffer: false,
        isSettingRemoteAnswerPending: false,
        audioSenders: [],
        screenSenders: [],
        pendingIce: [],
        remoteDescSet: false,
      };
      peersRef.current.set(peerUid, entry);

      // Attach local mic tracks
      if (localMicStreamRef.current) {
        for (const track of localMicStreamRef.current.getAudioTracks()) {
          entry.audioSenders.push(pc.addTrack(track, localMicStreamRef.current));
        }
      }
      // Attach local screen tracks if actively sharing
      if (localScreenStreamRef.current) {
        for (const track of localScreenStreamRef.current.getTracks()) {
          entry.screenSenders.push(pc.addTrack(track, localScreenStreamRef.current));
        }
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          void sendSignalForRoom(peerUid, 'ice', {
            candidate: JSON.stringify(ev.candidate.toJSON()),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        setPeerStates((prev) => ({ ...prev, [peerUid]: state }));
        if (state === 'failed') {
          try {
            pc.restartIce();
          } catch {
            // ignore if unsupported
          }
        }
      };

      pc.onnegotiationneeded = async () => {
        // Initial offer tie-breaker: if no remote description yet, only smaller UID sends initial offer
        if (!pc.currentRemoteDescription && !isRtcInitiator(selfUid, peerUid)) {
          return;
        }
        try {
          entry.makingOffer = true;
          await pc.setLocalDescription();
          if (pc.localDescription?.sdp) {
            await sendSignalForRoom(peerUid, 'offer', {
              sdp: pc.localDescription.sdp,
            });
          }
        } catch (err) {
          console.warn('Orbit RTC negotiation error:', err);
        } finally {
          entry.makingOffer = false;
        }
      };

      pc.ontrack = (event) => {
        const displayName =
          participantsRef.current.find((p) => p.uid === peerUid)?.displayName || 'Katılımcı';
        const track = event.track;
        const sourceStream = event.streams[0] || new MediaStream([track]);

        if (track.kind === 'video') {
          setRemoteScreenStreams((prev) => {
            const without = prev.filter((item) => item.uid !== peerUid);
            return [...without, { uid: peerUid, stream: sourceStream, displayName }];
          });
          track.onended = () => {
            setRemoteScreenStreams((prev) => prev.filter((item) => item.uid !== peerUid));
          };
        } else if (track.kind === 'audio') {
          setRemoteAudioStreams((prev) => {
            const without = prev.filter((item) => item.uid !== peerUid);
            return [...without, { uid: peerUid, stream: sourceStream, displayName }];
          });
          track.onended = () => {
            setRemoteAudioStreams((prev) => prev.filter((item) => item.uid !== peerUid));
          };
        }
      };

      return entry;
    },
    [roomKey, selfUid, sendSignalForRoom]
  );

  // Sync microphone mute state dynamically
  useEffect(() => {
    const stream = localMicStreamRef.current;
    if (!stream) return;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }, [muted]);

  // Main lifecycle when joining / leaving an active RTC room
  useEffect(() => {
    if (!activeRoom || !profile) {
      setParticipants([]);
      setParticipantsLoadedRoomId('');
      stopAllMediaAndPeers();
      return;
    }

    let cancelled = false;

    const initRoom = async () => {
      try {
        const caps = await fetchSystemCapabilities();
        if (!cancelled && Array.isArray(caps.iceServers) && caps.iceServers.length > 0) {
          iceServersRef.current = caps.iceServers;
        }
      } catch {
        // Keep fallback STUN servers
      }

      if (
        typeof navigator !== 'undefined' &&
        navigator.mediaDevices?.getUserMedia &&
        !localMicStreamRef.current
      ) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              ...(voiceSettings.voiceInputDeviceId
                ? { deviceId: { exact: voiceSettings.voiceInputDeviceId } }
                : {}),
              echoCancellation: voiceSettings.echoCancellation !== false,
              noiseSuppression: voiceSettings.noiseSuppression !== 'none',
              autoGainControl: voiceSettings.autoGainControl !== false,
            },
          });
          if (cancelled) {
            micStream.getTracks().forEach((t) => t.stop());
            return;
          }
          micStream.getAudioTracks().forEach((t) => {
            t.enabled = !muted;
          });
          localMicStreamRef.current = micStream;
          setMicPermissionGranted(true);

          // Attach tracks to any peers already waiting
          for (const [peerUid, entry] of peersRef.current.entries()) {
            if (entry.audioSenders.length === 0) {
              for (const track of micStream.getAudioTracks()) {
                entry.audioSenders.push(entry.pc.addTrack(track, micStream));
              }
              if (isRtcInitiator(profile.uid, peerUid)) {
                try {
                  entry.makingOffer = true;
                  await entry.pc.setLocalDescription();
                  if (entry.pc.localDescription?.sdp) {
                    await sendSignalForRoom(peerUid, 'offer', {
                      sdp: entry.pc.localDescription.sdp,
                    });
                  }
                } catch {
                  // ignore
                } finally {
                  entry.makingOffer = false;
                }
              }
            }
          }
        } catch {
          // Receive-only fallback when microphone permission is denied or unavailable
          setMicPermissionGranted(false);
        }
      }
    };

    void initRoom();

    const unsubParticipants = onSnapshot(
      collection(db, 'rtcRooms', activeRoom.roomId, 'participants'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as RtcParticipantDoc)
          .sort((a, b) => (a.joinedAtMs || 0) - (b.joinedAtMs || 0));
        setParticipants(list);
        setParticipantsLoadedRoomId(activeRoom.roomId);

        const activePeerUids = new Set(list.filter((p) => p.uid !== profile.uid).map((p) => p.uid));

        // Tear down disconnected peers
        for (const existingPeerUid of Array.from(peersRef.current.keys())) {
          if (!activePeerUids.has(existingPeerUid)) {
            cleanupPeer(existingPeerUid);
          }
        }

        // Remove stale screen shares if participant stopped sharing
        const sharingUids = new Set(list.filter((p) => p.screenSharing).map((p) => p.uid));
        setRemoteScreenStreams((prev) => prev.filter((item) => sharingUids.has(item.uid)));

        // Connect to active peers
        for (const peer of list) {
          if (peer.uid === profile.uid) continue;
          const entry = ensurePeerConnection(peer.uid);
          if (
            entry &&
            isRtcInitiator(profile.uid, peer.uid) &&
            entry.pc.signalingState === 'stable' &&
            !entry.pc.currentRemoteDescription &&
            !entry.makingOffer
          ) {
            void (async () => {
              try {
                entry.makingOffer = true;
                await entry.pc.setLocalDescription();
                if (entry.pc.localDescription?.sdp) {
                  await sendSignalForRoom(peer.uid, 'offer', {
                    sdp: entry.pc.localDescription.sdp,
                  });
                }
              } catch {
                // ignore
              } finally {
                entry.makingOffer = false;
              }
            })();
          }
        }
      },
      () => {
        setParticipants([]);
      }
    );

    const signalsQuery = query(
      collection(db, 'rtcRooms', activeRoom.roomId, 'signals'),
      where('toUid', '==', profile.uid)
    );

    const unsubSignals = onSnapshot(
      signalsQuery,
      (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const sig = change.doc.data() as RtcSignalDoc;
          if (!sig?.id || processedSignalsRef.current.has(sig.id)) return;
          processedSignalsRef.current.add(sig.id);
          void deleteRtcSignal(activeRoom.roomId, sig.id);

          if (!sig.fromUid || sig.fromUid === profile.uid) return;
          if (sig.type === 'bye') {
            cleanupPeer(sig.fromUid);
            return;
          }

          const entry = ensurePeerConnection(sig.fromUid);
          if (!entry) return;
          const { pc } = entry;
          const polite = !isRtcInitiator(profile.uid, sig.fromUid);

          void (async () => {
            try {
              if (sig.type === 'offer' && sig.sdp) {
                const readyForOffer =
                  !entry.makingOffer &&
                  (pc.signalingState === 'stable' || entry.isSettingRemoteAnswerPending);
                const offerCollision = !readyForOffer;
                entry.ignoreOffer = !polite && offerCollision;
                if (entry.ignoreOffer) return;

                await pc.setRemoteDescription({ type: 'offer', sdp: sig.sdp });
                entry.remoteDescSet = true;
                for (const queued of entry.pendingIce.splice(0)) {
                  await pc.addIceCandidate(queued).catch(() => undefined);
                }
                await pc.setLocalDescription();
                if (pc.localDescription?.sdp) {
                  await sendSignalForRoom(sig.fromUid, 'answer', {
                    sdp: pc.localDescription.sdp,
                  });
                }
              } else if (sig.type === 'answer' && sig.sdp) {
                entry.isSettingRemoteAnswerPending = true;
                await pc.setRemoteDescription({ type: 'answer', sdp: sig.sdp });
                entry.remoteDescSet = true;
                entry.isSettingRemoteAnswerPending = false;
                for (const queued of entry.pendingIce.splice(0)) {
                  await pc.addIceCandidate(queued).catch(() => undefined);
                }
              } else if (sig.type === 'ice' && sig.candidate) {
                const parsed = JSON.parse(sig.candidate) as RTCIceCandidateInit;
                if (entry.remoteDescSet) {
                  await pc.addIceCandidate(parsed).catch(() => undefined);
                } else {
                  entry.pendingIce.push(parsed);
                }
              }
            } catch (err) {
              entry.isSettingRemoteAnswerPending = false;
              console.warn('Orbit RTC signal handling warning:', err);
            }
          })();
        });
      },
      () => undefined
    );

    return () => {
      cancelled = true;
      unsubParticipants();
      unsubSignals();
      void removeRtcParticipant(activeRoom.roomId, profile.uid);
      stopAllMediaAndPeers();
    };
    // Intentionally scoped to activeRoom.roomId & profile.uid to keep RTCPeerConnections stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoom?.roomId, profile?.uid]);

  // Publish live participant state (muted / deafened / speaking / screenSharing)
  useEffect(() => {
    if (!activeRoom || !profile) return;
    void upsertRtcParticipant({
      roomId: activeRoom.roomId,
      roomType: activeRoom.roomType,
      serverId: activeRoom.serverId,
      channelId: activeRoom.channelId,
      groupId: activeRoom.groupId,
      dmThreadId: activeRoom.dmThreadId,
      profile,
      muted,
      deafened,
      speaking: !muted && speaking,
      screenSharing: isScreenSharing,
      joinedAtMs: joinedAtMs || Date.now(),
    });
  }, [
    activeRoom,
    profile,
    muted,
    deafened,
    speaking,
    isScreenSharing,
    joinedAtMs,
  ]);

  const stopScreenShare = useCallback(async () => {
    stopLocalScreenTracks();
    for (const [peerUid, entry] of peersRef.current.entries()) {
      if (entry.pc.signalingState === 'stable') {
        try {
          entry.makingOffer = true;
          await entry.pc.setLocalDescription();
          if (entry.pc.localDescription?.sdp) {
            await sendSignalForRoom(peerUid, 'offer', {
              sdp: entry.pc.localDescription.sdp,
            });
          }
        } catch {
          // ignore
        } finally {
          entry.makingOffer = false;
        }
      }
    }
  }, [sendSignalForRoom, stopLocalScreenTracks]);

  const startScreenShare = useCallback(
    async (includeAudio = true): Promise<boolean> => {
      setRtcError(null);
      if (!activeRoom || !profile) {
        setRtcError('Ekran paylaşımı başlatmak için önce bir sesli aramaya katılın.');
        return false;
      }
      if (!isScreenShareSupported()) {
        setRtcError(
          'Bu tarayıcı veya mobil cihazda ekran paylaşımı (getDisplayMedia) desteklenmiyor.'
        );
        return false;
      }

      try {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            frameRate: { ideal: 24, max: 30 },
          },
          audio: includeAudio,
        });

        stopLocalScreenTracks();
        localScreenStreamRef.current = displayStream;
        setLocalScreenStream(displayStream);
        setIsScreenSharing(true);

        const videoTrack = displayStream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            void stopScreenShare();
          };
        }

        for (const [peerUid, entry] of peersRef.current.entries()) {
          for (const track of displayStream.getTracks()) {
            entry.screenSenders.push(entry.pc.addTrack(track, displayStream));
          }
          if (entry.pc.signalingState === 'stable') {
            try {
              entry.makingOffer = true;
              await entry.pc.setLocalDescription();
              if (entry.pc.localDescription?.sdp) {
                await sendSignalForRoom(peerUid, 'offer', {
                  sdp: entry.pc.localDescription.sdp,
                });
              }
            } catch {
              // ignore
            } finally {
              entry.makingOffer = false;
            }
          }
        }

        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('cancel')) {
          setRtcError('Ekran paylaşımı izni iptal edildi.');
        } else {
          setRtcError('Ekran paylaşımı başlatılamadı. Tarayıcı izinlerinizi kontrol edin.');
        }
        return false;
      }
    },
    [activeRoom, profile, sendSignalForRoom, stopLocalScreenTracks, stopScreenShare]
  );

  const screenShareSupported = useMemo(() => isScreenShareSupported(), []);

  const connectionState = useMemo(() => {
    const states = Object.values(peerStates);
    if (states.includes('failed') || states.includes('disconnected')) return 'failed';
    if (states.includes('connecting') || states.includes('new')) return 'connecting';
    if (states.includes('connected')) return 'connected';
    return activeRoom ? 'connected' : 'idle';
  }, [peerStates, activeRoom]);

  return {
    participants,
    participantsLoadedRoomId,
    peerStates,
    connectionState,
    remoteAudioStreams,
    remoteScreenStreams,
    localScreenStream,
    isScreenSharing,
    screenShareSupported,
    micPermissionGranted,
    rtcError,
    clearRtcError,
    startScreenShare,
    stopScreenShare,
  };
}
