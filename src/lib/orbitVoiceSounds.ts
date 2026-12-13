export type OrbitVoiceSoundTheme = 'orbit' | 'soft' | 'classic';

export type OrbitVoiceSoundCue =
  | 'voice_join'
  | 'voice_leave'
  | 'peer_join'
  | 'peer_leave'
  | 'mute'
  | 'unmute'
  | 'deafen'
  | 'undeafen';

export interface VoiceSoundThemeOption {
  value: OrbitVoiceSoundTheme;
  label: string;
  description: string;
}

export const VOICE_SOUND_THEMES: VoiceSoundThemeOption[] = [
  {
    value: 'orbit',
    label: 'Orbit Kozmik',
    description: 'Parlak yükselen katılma akoru ve sıcak inen ayrılma tınısı',
  },
  {
    value: 'soft',
    label: 'Yumuşak Kristal',
    description: 'Düşük parlaklıklı, sakin ve kulağı yormayan cam tınıları',
  },
  {
    value: 'classic',
    label: 'Klasik Stüdyo',
    description: 'Net çift tonlu stüdyo sinyalleri',
  },
];

interface SynthNote {
  freq: number;
  offset: number;
  dur: number;
  gain: number;
  wave?: OscillatorType;
  harmonicFreq?: number;
  harmonicGain?: number;
}

let cachedVoiceAudioCtx: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!cachedVoiceAudioCtx || cachedVoiceAudioCtx.state === 'closed') {
      cachedVoiceAudioCtx = new AudioCtx();
    }
    if (cachedVoiceAudioCtx.state === 'suspended') {
      void cachedVoiceAudioCtx.resume().catch(() => undefined);
    }
    return cachedVoiceAudioCtx;
  } catch {
    return null;
  }
}

export function getVoiceCueNotes(
  cue: OrbitVoiceSoundCue,
  theme: OrbitVoiceSoundTheme = 'orbit'
): SynthNote[] {
  if (cue === 'voice_join') {
    if (theme === 'soft') {
      return [
        { freq: 440, offset: 0, dur: 0.14, gain: 0.14, wave: 'sine' },
        { freq: 554.37, offset: 0.075, dur: 0.16, gain: 0.16, wave: 'sine' },
        { freq: 659.25, offset: 0.15, dur: 0.24, gain: 0.18, wave: 'sine', harmonicFreq: 1318.5, harmonicGain: 0.04 },
      ];
    }
    if (theme === 'classic') {
      return [
        { freq: 523.25, offset: 0, dur: 0.1, gain: 0.16, wave: 'triangle' },
        { freq: 783.99, offset: 0.09, dur: 0.2, gain: 0.2, wave: 'triangle' },
      ];
    }
    // 'orbit' cosmic ascending major-9th chime
    return [
      { freq: 523.25, offset: 0, dur: 0.13, gain: 0.15, wave: 'sine', harmonicFreq: 1046.5, harmonicGain: 0.04 },
      { freq: 659.25, offset: 0.068, dur: 0.14, gain: 0.17, wave: 'sine', harmonicFreq: 1318.5, harmonicGain: 0.045 },
      { freq: 783.99, offset: 0.136, dur: 0.18, gain: 0.19, wave: 'triangle', harmonicFreq: 1567.98, harmonicGain: 0.05 },
      { freq: 1174.66, offset: 0.205, dur: 0.26, gain: 0.15, wave: 'sine' },
    ];
  }

  if (cue === 'voice_leave') {
    if (theme === 'soft') {
      return [
        { freq: 587.33, offset: 0, dur: 0.13, gain: 0.15, wave: 'sine' },
        { freq: 440, offset: 0.085, dur: 0.16, gain: 0.14, wave: 'sine' },
        { freq: 329.63, offset: 0.17, dur: 0.24, gain: 0.12, wave: 'sine' },
      ];
    }
    if (theme === 'classic') {
      return [
        { freq: 659.25, offset: 0, dur: 0.1, gain: 0.16, wave: 'triangle' },
        { freq: 392.0, offset: 0.09, dur: 0.21, gain: 0.16, wave: 'triangle' },
      ];
    }
    // 'orbit' warm descending resolution
    return [
      { freq: 783.99, offset: 0, dur: 0.12, gain: 0.16, wave: 'triangle' },
      { freq: 587.33, offset: 0.075, dur: 0.14, gain: 0.15, wave: 'sine' },
      { freq: 392.0, offset: 0.15, dur: 0.24, gain: 0.14, wave: 'sine', harmonicFreq: 196.0, harmonicGain: 0.04 },
    ];
  }

  if (cue === 'peer_join') {
    return [
      { freq: 587.33, offset: 0, dur: 0.09, gain: 0.09, wave: 'sine' },
      { freq: 880.0, offset: 0.065, dur: 0.14, gain: 0.1, wave: 'sine' },
    ];
  }

  if (cue === 'peer_leave') {
    return [
      { freq: 698.46, offset: 0, dur: 0.09, gain: 0.085, wave: 'sine' },
      { freq: 466.16, offset: 0.07, dur: 0.14, gain: 0.08, wave: 'sine' },
    ];
  }

  if (cue === 'mute') {
    return [
      { freq: 440, offset: 0, dur: 0.065, gain: 0.11, wave: 'sine' },
      { freq: 329.63, offset: 0.045, dur: 0.08, gain: 0.09, wave: 'sine' },
    ];
  }

  if (cue === 'unmute') {
    return [
      { freq: 392.0, offset: 0, dur: 0.06, gain: 0.1, wave: 'sine' },
      { freq: 523.25, offset: 0.045, dur: 0.09, gain: 0.11, wave: 'sine' },
    ];
  }

  if (cue === 'deafen') {
    return [
      { freq: 349.23, offset: 0, dur: 0.075, gain: 0.11, wave: 'triangle' },
      { freq: 246.94, offset: 0.055, dur: 0.1, gain: 0.1, wave: 'sine' },
    ];
  }

  // 'undeafen'
  return [
    { freq: 392.0, offset: 0, dur: 0.07, gain: 0.1, wave: 'sine' },
    { freq: 587.33, offset: 0.05, dur: 0.11, gain: 0.12, wave: 'triangle' },
  ];
}

export function playOrbitVoiceSound(
  cue: OrbitVoiceSoundCue,
  options?: {
    volumePct?: number;
    theme?: OrbitVoiceSoundTheme;
    enabled?: boolean;
  }
): void {
  if (options?.enabled === false) return;
  const ctx = getSharedAudioContext();
  if (!ctx) return;

  const volumeScale = Math.max(0.05, Math.min(1, ((options?.volumePct ?? 85) / 100) * 0.85));
  const theme = options?.theme ?? 'orbit';
  const notes = getVoiceCueNotes(cue, theme);
  const now = ctx.currentTime;

  try {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(theme === 'soft' ? 2400 : 4200, now);
    filter.connect(ctx.destination);

    for (const note of notes) {
      const startAt = now + note.offset;
      const stopAt = startAt + note.dur;
      const peak = Math.max(0.005, note.gain * volumeScale);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.wave ?? 'sine';
      osc.frequency.setValueAtTime(note.freq, startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(peak, startAt + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

      osc.connect(gain);
      gain.connect(filter);
      osc.start(startAt);
      osc.stop(stopAt + 0.02);

      if (note.harmonicFreq && note.harmonicGain) {
        const harmOsc = ctx.createOscillator();
        const harmGain = ctx.createGain();
        const harmPeak = Math.max(0.002, note.harmonicGain * volumeScale);
        harmOsc.type = 'sine';
        harmOsc.frequency.setValueAtTime(note.harmonicFreq, startAt);
        harmGain.gain.setValueAtTime(0.0001, startAt);
        harmGain.gain.exponentialRampToValueAtTime(harmPeak, startAt + 0.012);
        harmGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
        harmOsc.connect(harmGain);
        harmGain.connect(filter);
        harmOsc.start(startAt);
        harmOsc.stop(stopAt + 0.02);
      }
    }
  } catch {
    // Ignore autoplay/device restriction errors gracefully
  }
}

export function playOrbitSoundboardTone(freq: number, volumePct: number): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(Math.max(0.02, (volumePct / 100) * 0.18), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  } catch {
    // Ignore Web Audio errors on restricted devices
  }
}

export function shouldPlayOrbitVoiceCue(
  cue: 'join' | 'leave' | 'peer_join' | 'peer_leave' | 'mute' | 'unmute' | 'deafen' | 'undeafen',
  options: { enabled?: boolean; outputVolume?: number; deafened?: boolean }
): boolean {
  if (options.enabled === false) return false;
  if ((options.outputVolume ?? 85) <= 0) return false;
  if (options.deafened && (cue === 'peer_join' || cue === 'peer_leave')) return false;
  return true;
}

export function playOrbitVoiceCue(
  cue: 'join' | 'leave' | 'peer_join' | 'peer_leave' | 'mute' | 'unmute' | 'deafen' | 'undeafen',
  options?: { volumePct?: number; outputVolume?: number; theme?: OrbitVoiceSoundTheme; enabled?: boolean }
): void {
  const cueMap: Record<typeof cue, OrbitVoiceSoundCue> = {
    join: 'voice_join',
    leave: 'voice_leave',
    peer_join: 'peer_join',
    peer_leave: 'peer_leave',
    mute: 'mute',
    unmute: 'unmute',
    deafen: 'deafen',
    undeafen: 'undeafen',
  };
  playOrbitVoiceSound(cueMap[cue], {
    volumePct: options?.volumePct ?? options?.outputVolume,
    theme: options?.theme,
    enabled: options?.enabled,
  });
}

export function diffVoiceRoomPeers(
  previousPeerUids: Set<string>,
  participantUids: string[],
  selfUid: string
): { nextPeerUids: Set<string>; joinedUids: string[]; leftUids: string[] } {
  const nextPeerUids = new Set(participantUids.filter((uid) => Boolean(uid) && uid !== selfUid));
  const joinedUids = Array.from(nextPeerUids).filter((uid) => !previousPeerUids.has(uid));
  const leftUids = Array.from(previousPeerUids).filter((uid) => !nextPeerUids.has(uid));
  return { nextPeerUids, joinedUids, leftUids };
}
