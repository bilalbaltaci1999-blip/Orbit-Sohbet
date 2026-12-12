import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { DEFAULT_ORBIT_STUN_SERVERS, type OrbitIceServer } from './orbitRtcConfig';
import type { OrbitAvatarId, UserPublicProfile } from './orbitTypes';

export type DmCallMode = 'voice' | 'video';
export type DmCallStatus = 'ringing' | 'active' | 'ended' | 'rejected' | 'missed';

export interface OrbitDmCallDoc {
  id: string;
  threadId: string;
  callerUid: string;
  calleeUid: string;
  participantUids: string[];
  callerName: string;
  callerAvatarId: OrbitAvatarId;
  callerCustomAvatarUrl?: string;
  calleeName: string;
  calleeAvatarId: OrbitAvatarId;
  calleeCustomAvatarUrl?: string;
  mode: DmCallMode;
  status: DmCallStatus;
  offerSdp?: string;
  answerSdp?: string;
  callerOfferEpoch?: number;
  calleeAnswerEpoch?: number;
  callerMuted: boolean;
  calleeMuted: boolean;
  callerVideoEnabled: boolean;
  calleeVideoEnabled: boolean;
  endedByUid?: string;
  endedAtMs?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrbitDmCallCandidateDoc {
  id: string;
  callId: string;
  participantUids: string[];
  senderUid: string;
  targetUid: string;
  epoch: number;
  candidateJson: string;
}

export interface VoiceChannelPeerDoc {
  uid: string;
  serverId: string;
  channelId: string;
  sessionId: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenEnabled: boolean;
  updatedAt?: unknown;
}

export type VoiceSignalKind = 'offer' | 'answer' | 'ice';

export interface VoiceChannelSignalDoc {
  id: string;
  serverId: string;
  channelId: string;
  fromUid: string;
  toUid: string;
  fromSessionId: string;
  toSessionId: string;
  kind: VoiceSignalKind;
  payloadJson: string;
  createdAt?: unknown;
}

const VALID_AVATARS = new Set<OrbitAvatarId>(['eclipse', 'horizon', 'acoustics', 'monogram']);

function safeAvatar(id: OrbitAvatarId | undefined): OrbitAvatarId {
  return id && VALID_AVATARS.has(id) ? id : 'eclipse';
}

function sanitizeAvatarUrl(url: string | undefined): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if ((trimmed.startsWith('data:image/') || trimmed.startsWith('https://')) && trimmed.length <= 180000) {
    return trimmed;
  }
  return undefined;
}

/**
 * Deterministic Perfect Negotiation role assignment:
 * Lexicographically smaller UID acts as the polite peer on offer glare.
 */
export function isPolitePeer(selfUid: string, remoteUid: string): boolean {
  return selfUid < remoteUid;
}

export function createCallId(callerUid: string, calleeUid: string): string {
  const a = callerUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'u1';
  const b = calleeUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'u2';
  const rand = Math.random().toString(36).slice(2, 8);
  return `call-${a}-${b}-${Date.now().toString(36)}-${rand}`.slice(0, 120);
}

export function createVoiceSessionId(): string {
  return `vs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function validateSdpPayload(raw: unknown): RTCSessionDescriptionInit | null {
  if (typeof raw !== 'string' || !raw || raw.length > 65536) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<RTCSessionDescriptionInit>;
    if (
      (parsed.type === 'offer' || parsed.type === 'answer') &&
      typeof parsed.sdp === 'string' &&
      parsed.sdp.length > 0 &&
      parsed.sdp.length <= 65000
    ) {
      return { type: parsed.type, sdp: parsed.sdp };
    }
    return null;
  } catch {
    return null;
  }
}

export function validateIceCandidatePayload(raw: unknown): RTCIceCandidateInit | null {
  if (typeof raw !== 'string' || raw.length < 2 || raw.length > 4096) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<RTCIceCandidateInit>;
    if (typeof parsed.candidate === 'string') {
      return {
        candidate: parsed.candidate,
        sdpMid: typeof parsed.sdpMid === 'string' ? parsed.sdpMid : null,
        sdpMLineIndex: typeof parsed.sdpMLineIndex === 'number' ? parsed.sdpMLineIndex : null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function translateMediaPermissionError(err: unknown, needsVideo: boolean): string {
  const obj = typeof err === 'object' && err !== null ? (err as { name?: string; message?: string }) : {};
  const name = obj.name || '';
  const target = needsVideo ? 'kamera ve mikrofon' : 'mikrofon';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return `${needsVideo ? 'Kamera veya mikrofon' : 'Mikrofon'} izni reddedildi. Tarayıcı adres çubuğundaki kilit/izin menüsünden ${target} erişimine izin verin.`;
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return needsVideo
      ? 'Kullanılabilir kamera veya mikrofon bulunamadı. Cihaz bağlantısını kontrol edin.'
      : 'Kullanılabilir bir mikrofon bulunamadı. Ses giriş cihazınızı kontrol edin.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return `${needsVideo ? 'Kamera veya mikrofon' : 'Mikrofon'} başka bir uygulama tarafından kullanılıyor olabilir.`;
  }
  if (name === 'OverconstrainedError') {
    return 'Seçili ses/görüntü cihazı desteklenmeyen ayarlar istiyor. Varsayılan cihazla tekrar deneyin.';
  }
  if (name === 'SecurityError') {
    return 'Medya erişimi yalnızca güvenli HTTPS veya localhost bağlantısında kullanılabilir.';
  }
  if (typeof obj.message === 'string' && obj.message.trim()) {
    return obj.message.trim();
  }
  return `${needsVideo ? 'Kamera/mikrofon' : 'Mikrofon'} başlatılamadı.`;
}

export async function fetchOrbitIceServers(): Promise<{
  iceServers: OrbitIceServer[];
  hasTurn: boolean;
}> {
  const fallback = {
    iceServers: [...DEFAULT_ORBIT_STUN_SERVERS],
    hasTurn: false,
  };
  if (typeof fetch === 'undefined') return fallback;
  try {
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) return fallback;
    const res = await fetch('/api/rtc/ice-servers', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      ok?: boolean;
      iceServers?: OrbitIceServer[];
      hasTurn?: boolean;
    };
    if (data.ok && Array.isArray(data.iceServers) && data.iceServers.length > 0) {
      return {
        iceServers: data.iceServers,
        hasTurn: Boolean(data.hasTurn),
      };
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export async function createDmCallSession(input: {
  callId: string;
  threadId: string;
  caller: UserPublicProfile;
  callee: UserPublicProfile;
  mode: DmCallMode;
  offerSdp: string;
  callerMuted: boolean;
  callerVideoEnabled: boolean;
}): Promise<void> {
  const participantUids = Array.from(new Set([input.caller.uid, input.callee.uid])).sort();
  if (participantUids.length !== 2) {
    throw new Error('Arama için iki farklı kullanıcı gereklidir.');
  }
  const payload: Record<string, unknown> = {
    id: input.callId,
    threadId: input.threadId,
    callerUid: input.caller.uid,
    calleeUid: input.callee.uid,
    participantUids,
    callerName: (input.caller.displayName || input.caller.username || 'Kullanıcı').trim().slice(0, 32),
    callerAvatarId: safeAvatar(input.caller.avatarId),
    calleeName: (input.callee.displayName || input.callee.username || 'Kullanıcı').trim().slice(0, 32),
    calleeAvatarId: safeAvatar(input.callee.avatarId),
    mode: input.mode,
    status: 'ringing',
    offerSdp: input.offerSdp.slice(0, 65536),
    callerOfferEpoch: 1,
    calleeAnswerEpoch: 0,
    callerMuted: input.callerMuted,
    calleeMuted: false,
    callerVideoEnabled: input.callerVideoEnabled,
    calleeVideoEnabled: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const callerAvatarUrl = sanitizeAvatarUrl(input.caller.customAvatarUrl);
  const calleeAvatarUrl = sanitizeAvatarUrl(input.callee.customAvatarUrl);
  if (callerAvatarUrl) payload.callerCustomAvatarUrl = callerAvatarUrl;
  if (calleeAvatarUrl) payload.calleeCustomAvatarUrl = calleeAvatarUrl;

  const path = `dmCalls/${input.callId}`;
  try {
    await setDoc(doc(db, 'dmCalls', input.callId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDmCallSession(
  callId: string,
  patch: Partial<{
    mode: DmCallMode;
    status: DmCallStatus;
    offerSdp: string;
    answerSdp: string;
    callerOfferEpoch: number;
    calleeAnswerEpoch: number;
    callerMuted: boolean;
    calleeMuted: boolean;
    callerVideoEnabled: boolean;
    calleeVideoEnabled: boolean;
    endedByUid: string;
    endedAtMs: number;
  }>
): Promise<void> {
  const path = `dmCalls/${callId}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.mode !== undefined) cleanPatch.mode = patch.mode;
  if (patch.status !== undefined) cleanPatch.status = patch.status;
  if (patch.offerSdp !== undefined) cleanPatch.offerSdp = patch.offerSdp.slice(0, 65536);
  if (patch.answerSdp !== undefined) cleanPatch.answerSdp = patch.answerSdp.slice(0, 65536);
  if (patch.callerOfferEpoch !== undefined) cleanPatch.callerOfferEpoch = patch.callerOfferEpoch;
  if (patch.calleeAnswerEpoch !== undefined) cleanPatch.calleeAnswerEpoch = patch.calleeAnswerEpoch;
  if (patch.callerMuted !== undefined) cleanPatch.callerMuted = patch.callerMuted;
  if (patch.calleeMuted !== undefined) cleanPatch.calleeMuted = patch.calleeMuted;
  if (patch.callerVideoEnabled !== undefined) cleanPatch.callerVideoEnabled = patch.callerVideoEnabled;
  if (patch.calleeVideoEnabled !== undefined) cleanPatch.calleeVideoEnabled = patch.calleeVideoEnabled;
  if (patch.endedByUid !== undefined) cleanPatch.endedByUid = patch.endedByUid.slice(0, 128);
  if (patch.endedAtMs !== undefined) cleanPatch.endedAtMs = Math.max(0, Math.round(patch.endedAtMs));

  try {
    await updateDoc(doc(db, 'dmCalls', callId), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendDmCallCandidate(input: {
  callId: string;
  participantUids: string[];
  senderUid: string;
  targetUid: string;
  epoch: number;
  candidate: RTCIceCandidateInit;
}): Promise<void> {
  const candidateJson = JSON.stringify(input.candidate);
  if (candidateJson.length > 4096) return;
  const candidateId = `ice-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `dmCalls/${input.callId}/candidates/${candidateId}`;
  try {
    await setDoc(doc(db, 'dmCalls', input.callId, 'candidates', candidateId), {
      id: candidateId,
      callId: input.callId,
      participantUids: input.participantUids,
      senderUid: input.senderUid,
      targetUid: input.targetUid,
      epoch: Math.max(0, Math.round(input.epoch)),
      candidateJson,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserDmCalls(
  uid: string,
  onCalls: (calls: OrbitDmCallDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'dmCalls'),
    where('participantUids', 'array-contains', uid),
    limit(15)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as OrbitDmCallDoc)
        .filter((c) => c.status === 'ringing' || c.status === 'active');
      onCalls(items);
    },
    (error) => {
      onError?.(error);
    }
  );
}

export function subscribeDmCallDoc(
  callId: string,
  onDoc: (call: OrbitDmCallDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'dmCalls', callId),
    (snap) => {
      onDoc(snap.exists() ? (snap.data() as OrbitDmCallDoc) : null);
    },
    (error) => {
      onError?.(error);
    }
  );
}

export function subscribeDmCallCandidates(
  callId: string,
  selfUid: string,
  onCandidate: (candidate: OrbitDmCallCandidateDoc) => void
): Unsubscribe {
  const seen = new Set<string>();
  const q = query(
    collection(db, 'dmCalls', callId, 'candidates'),
    where('participantUids', 'array-contains', selfUid),
    limit(120)
  );
  return onSnapshot(
    q,
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type !== 'added') return;
        const data = change.doc.data() as OrbitDmCallCandidateDoc;
        if (data.targetUid !== selfUid || seen.has(data.id)) return;
        seen.add(data.id);
        onCandidate(data);
      });
    },
    () => undefined
  );
}

export async function upsertVoiceChannelPeer(input: {
  serverId: string;
  channelId: string;
  uid: string;
  sessionId: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenEnabled: boolean;
}): Promise<void> {
  const path = `servers/${input.serverId}/channels/${input.channelId}/voicePeers/${input.uid}`;
  try {
    await setDoc(doc(db, 'servers', input.serverId, 'channels', input.channelId, 'voicePeers', input.uid), {
      uid: input.uid,
      serverId: input.serverId,
      channelId: input.channelId,
      sessionId: input.sessionId,
      audioEnabled: input.audioEnabled,
      videoEnabled: input.videoEnabled,
      screenEnabled: input.screenEnabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeVoiceChannelPeer(
  serverId: string,
  channelId: string,
  uid: string
): Promise<void> {
  try {
    await deleteDoc(
      doc(db, 'servers', serverId, 'channels', channelId, 'voicePeers', uid)
    );
  } catch {
    // Best-effort cleanup on disconnect
  }
}

export function subscribeVoiceChannelPeers(
  serverId: string,
  channelId: string,
  onPeers: (peers: VoiceChannelPeerDoc[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'servers', serverId, 'channels', channelId, 'voicePeers'),
    limit(25)
  );
  return onSnapshot(
    q,
    (snap) => {
      onPeers(snap.docs.map((d) => d.data() as VoiceChannelPeerDoc));
    },
    () => undefined
  );
}

export async function sendVoiceChannelSignal(input: {
  serverId: string;
  channelId: string;
  fromUid: string;
  toUid: string;
  fromSessionId: string;
  toSessionId: string;
  kind: VoiceSignalKind;
  payload: unknown;
}): Promise<void> {
  const payloadJson = JSON.stringify(input.payload);
  if (payloadJson.length < 2 || payloadJson.length > 65536) return;
  const signalId = `sig-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(
      doc(db, 'servers', input.serverId, 'channels', input.channelId, 'voiceSignals', signalId),
      {
        id: signalId,
        serverId: input.serverId,
        channelId: input.channelId,
        fromUid: input.fromUid,
        toUid: input.toUid,
        fromSessionId: input.fromSessionId,
        toSessionId: input.toSessionId,
        kind: input.kind,
        payloadJson,
        createdAt: serverTimestamp(),
      }
    );
  } catch {
    // Non-fatal signaling drop; ICE restart or peer reconnect recovers
  }
}

export function subscribeVoiceChannelSignals(
  serverId: string,
  channelId: string,
  selfUid: string,
  onSignal: (signal: VoiceChannelSignalDoc) => void
): Unsubscribe {
  const seen = new Set<string>();
  const q = query(
    collection(db, 'servers', serverId, 'channels', channelId, 'voiceSignals'),
    where('toUid', '==', selfUid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type !== 'added') return;
        const sig = change.doc.data() as VoiceChannelSignalDoc;
        if (seen.has(sig.id)) return;
        seen.add(sig.id);
        onSignal(sig);
      });
    },
    () => undefined
  );
}

export async function deleteVoiceChannelSignal(
  serverId: string,
  channelId: string,
  signalId: string
): Promise<void> {
  try {
    await deleteDoc(
      doc(db, 'servers', serverId, 'channels', channelId, 'voiceSignals', signalId)
    );
  } catch {
    // Cleanup is best-effort
  }
}
