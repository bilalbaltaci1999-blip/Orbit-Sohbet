export type OrbitVoiceCueType =
  | 'join'
  | 'leave'
  | 'peer_join'
  | 'peer_leave'
  | 'mute'
  | 'unmute'
  | 'deafen'
  | 'undeafen';

export interface VoiceCuePlayOptions {
  enabled?: boolean;
  outputVolume?: number;
  deafened?: boolean;
}

interface CueNote {
  freq: number;
  endFreq?: number;
  offset: number;
  dur: number;
  type: OscillatorType;
  peakGain: number;
}

const VOICE_CUE_SEQUENCES: Record<OrbitVoiceCueType, readonly CueNote[]> = {
  // Warm ascending Orbit join chime (E5 -> A5 -> C#6)
  join: [
    { freq: 659.25, offset: 0, dur: 0.11, type: 'triangle', peakGain: 0.11 },
    { freq: 880.0, offset: 0.085, dur: 0.13, type: 'triangle', peakGain: 0.12 },
    { freq: 1108.73, offset: 0.17, dur: 0.18, type: 'sine', peakGain: 0.1 },
  ],
  // Soft descending Orbit leave chime (A4 -> E4)
  leave: [
    { freq: 493.88, offset: 0, dur: 0.11, type: 'triangle', peakGain: 0.1 },
    { freq: 329.63, offset: 0.095, dur: 0.2, type: 'sine', peakGain: 0.11 },
  ],
  // Subtle upward pop when a peer joins the room
  peer_join: [
    { freq: 698.46, offset: 0, dur: 0.075, type: 'sine', peakGain: 0.075 },
    { freq: 987.77, offset: 0.065, dur: 0.12, type: 'sine', peakGain: 0.085 },
  ],
  // Subtle downward pop when a peer leaves the room
  peer_leave: [
    { freq: 783.99, offset: 0, dur: 0.075, type: 'sine', peakGain: 0.075 },
    { freq: 523.25, offset: 0.065, dur: 0.13, type: 'sine', peakGain: 0.08 },
  ],
  mute: [
    { freq: 440, endFreq: 310, offset: 0, dur: 0.085, type: 'sine', peakGain: 0.08 },
  ],
  unmute: [
    { freq: 330, endFreq: 520, offset: 0, dur: 0.09, type: 'sine', peakGain: 0.085 },
  ],
  deafen: [
    { freq: 523.25, offset: 0, dur: 0.065, type: 'triangle', peakGain: 0.08 },
    { freq: 349.23, offset: 0.06, dur: 0.11, type: 'sine', peakGain: 0.09 },
  ],
  undeafen: [
    { freq: 349.23, offset: 0, dur: 0.065, type: 'sine', peakGain: 0.08 },
    { freq: 587.33, offset: 0.06, dur: 0.12, type: 'triangle', peakGain: 0.09 },
  ],
};

export function shouldPlayOrbitVoiceCue(
  cue: OrbitVoiceCueType,
  options?: VoiceCuePlayOptions
): boolean {
  if (options?.enabled === false) return false;
  // When deafened, suppress incoming room peer events, but still confirm user's own actions (leave/undeafen/etc.)
  if (options?.deafened && (cue === 'peer_join' || cue === 'peer_leave')) {
    return false;
  }
  const volume = options?.outputVolume ?? 72;
  if (Number.isFinite(volume) && volume <= 0) return false;
  return true;
}

export function diffVoiceRoomPeers(
  prevPeerUids: ReadonlySet<string>,
  nextParticipantUids: readonly string[],
  selfUid: string
): {
  nextPeerUids: Set<string>;
  joinedUids: string[];
  leftUids: string[];
} {
  const nextPeerUids = new Set<string>();
  for (const uid of nextParticipantUids) {
    if (uid && uid !== selfUid) {
      nextPeerUids.add(uid);
    }
  }
  const joinedUids: string[] = [];
  const leftUids: string[] = [];

  for (const uid of nextPeerUids) {
    if (!prevPeerUids.has(uid)) {
      joinedUids.push(uid);
    }
  }
  for (const uid of prevPeerUids) {
    if (!nextPeerUids.has(uid)) {
      leftUids.push(uid);
    }
  }

  return { nextPeerUids, joinedUids, leftUids };
}

let cachedVoiceAudioCtx: AudioContext | null = null;

export function playOrbitVoiceCue(
  cue: OrbitVoiceCueType,
  options?: VoiceCuePlayOptions
): boolean {
  if (!shouldPlayOrbitVoiceCue(cue, options)) return false;
  if (typeof window === 'undefined') return false;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!cachedVoiceAudioCtx || cachedVoiceAudioCtx.state === 'closed') {
      cachedVoiceAudioCtx = new AudioCtx();
    }
    const ctx = cachedVoiceAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }

    const volPct = Math.max(0, Math.min(100, options?.outputVolume ?? 72));
    const volumeScale = Math.max(0.25, volPct / 100);
    const now = ctx.currentTime;
    const notes = VOICE_CUE_SEQUENCES[cue];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startTime = now + note.offset;
      const peak = Math.max(0.005, note.peakGain * volumeScale);

      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, startTime);
      if (note.endFreq) {
        osc.frequency.exponentialRampToValueAtTime(note.endFreq, startTime + note.dur);
      }

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(peak, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + note.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + note.dur + 0.025);
    }
    return true;
  } catch {
    return false;
  }
}
