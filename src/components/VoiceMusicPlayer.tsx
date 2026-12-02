import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronRight,
  Disc3,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  ListMusic,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Repeat1,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiFetch, ApiError, resolveMediaUrl, uploadFilesWithProgress } from '../client/api.ts';
import { useToast } from '../client/ToastContext.tsx';
import {
  buildSafeEmbedUrl,
  formatMusicDuration,
  getSpotifyUri,
  parseMusicSource,
  type MusicProvider,
} from '../shared/music.ts';
import type { VoiceMusicState, VoiceMusicTrack } from '../shared/types.ts';

// --- External Player SDK Types & Singleton Loaders ---

interface YouTubePlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YouTubeNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      width?: string | number;
      height?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YouTubePlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YouTubePlayerInstance }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YouTubePlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

interface SpotifyEmbedController {
  loadUri: (uri: string) => void;
  play: () => void;
  pause: () => void;
  resume: () => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  destroy?: () => void;
  addListener: (
    event: 'ready' | 'playback_update' | 'playback_started',
    callback: (event: { data?: { isPaused?: boolean; position?: number; duration?: number } }) => void
  ) => void;
}

interface SpotifyIframeApiNamespace {
  createController: (
    element: HTMLElement,
    options: { uri: string; width?: string | number; height?: string | number; theme?: string },
    callback: (controller: SpotifyEmbedController) => void
  ) => void;
}

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
    SpotifyIframeApi?: SpotifyIframeApiNamespace;
    onSpotifyIframeApiReady?: (api: SpotifyIframeApiNamespace) => void;
  }
}

let ytApiPromise: Promise<YouTubeNamespace | null> | null = null;
function loadYouTubeIframeApi(): Promise<YouTubeNamespace | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (ns: YouTubeNamespace | null) => {
      if (settled) return;
      settled = true;
      resolve(ns);
    };

    const timer = window.setTimeout(() => finish(window.YT?.Player ? window.YT : null), 7000);
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer);
      prevReady?.();
      finish(window.YT || null);
    };

    const existing = document.querySelector<HTMLScriptElement>('script[data-orbit-yt-api="1"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.dataset.orbitYtApi = '1';
      script.onerror = () => {
        window.clearTimeout(timer);
        finish(null);
      };
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

let spotifyApiPromise: Promise<SpotifyIframeApiNamespace | null> | null = null;
function loadSpotifyIframeApi(): Promise<SpotifyIframeApiNamespace | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.SpotifyIframeApi) return Promise.resolve(window.SpotifyIframeApi);
  if (spotifyApiPromise) return spotifyApiPromise;

  spotifyApiPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (ns: SpotifyIframeApiNamespace | null) => {
      if (settled) return;
      settled = true;
      resolve(ns);
    };

    const timer = window.setTimeout(() => finish(window.SpotifyIframeApi || null), 5000);
    const prevReady = window.onSpotifyIframeApiReady;
    window.onSpotifyIframeApiReady = (api) => {
      window.clearTimeout(timer);
      window.SpotifyIframeApi = api;
      prevReady?.(api);
      finish(api);
    };

    const existing = document.querySelector<HTMLScriptElement>('script[data-orbit-spotify-api="1"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://open.spotify.com/embed/iframe-api/v1';
      script.async = true;
      script.dataset.orbitSpotifyApi = '1';
      script.onerror = () => {
        window.clearTimeout(timer);
        finish(null);
      };
      document.head.appendChild(script);
    }
  });
  return spotifyApiPromise;
}

function getProviderLabel(provider?: MusicProvider): string {
  if (provider === 'youtube') return 'YouTube';
  if (provider === 'spotify') return 'Spotify';
  return 'Ses Dosyası';
}

function getProviderColorClass(provider?: MusicProvider): string {
  if (provider === 'youtube') return 'text-[#F87171]';
  if (provider === 'spotify') return 'text-[#22C55E]';
  return 'text-[#C084FC]';
}

function computeProjectedPosition(state: VoiceMusicState, durationSec: number): number {
  const base = Math.max(0, state.positionSec || 0);
  if (!state.isPlaying) return durationSec > 0 ? Math.min(durationSec, base) : base;
  const updatedMs = Date.parse(state.updatedAt);
  const elapsed = Number.isFinite(updatedMs) ? Math.max(0, (Date.now() - updatedMs) / 1000) : 0;
  const projected = base + elapsed;
  return durationSec > 0 ? Math.min(durationSec, projected) : projected;
}

function TrackArtwork({
  coverUrl,
  provider,
  title,
  sizeClass = 'w-11 h-11 rounded-xl',
}: {
  coverUrl?: string | null;
  provider?: MusicProvider;
  title: string;
  sizeClass?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [coverUrl]);

  if (coverUrl && !imgFailed) {
    return (
      <img
        src={coverUrl}
        alt={title}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} object-cover shrink-0 border border-[#29293D] bg-[#10111B]`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} shrink-0 border border-[#29293D] flex items-center justify-center ${
        provider === 'youtube'
          ? 'bg-[#EF4444]/15 text-[#F87171]'
          : provider === 'spotify'
          ? 'bg-[#22C55E]/15 text-[#22C55E]'
          : 'bg-[#7C3AED]/15 text-[#C084FC]'
      }`}
    >
      {provider === 'spotify' ? <Disc3 className="w-5 h-5" /> : <Music className="w-5 h-5" />}
    </div>
  );
}

interface VoiceMusicPlayerProps {
  roomId: string;
  myUserId?: string;
  canManageDj: boolean;
  deafened: boolean;
  tracks: VoiceMusicTrack[];
  musicState: VoiceMusicState;
  isExpanded: boolean;
  onExpand: () => void;
  onSyncUpdate: (tracks: VoiceMusicTrack[], state: VoiceMusicState) => void;
}

export function VoiceMusicPlayer({
  roomId,
  myUserId,
  canManageDj,
  deafened,
  tracks,
  musicState,
  isExpanded,
  onExpand,
  onSyncUpdate,
}: VoiceMusicPlayerProps) {
  const { showToast } = useToast();

  // Add-track & queue UI state
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [showCustomMeta, setShowCustomMeta] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [queueTab, setQueueTab] = useState<'queue' | 'history'>('queue');
  const [showVideoStage, setShowVideoStage] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Local playback & sync state
  const [localVolume, setLocalVolume] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('orbit_music_volume'));
      if (Number.isFinite(saved) && saved >= 0 && saved <= 100) return saved;
    } catch {
      // ignore storage errors
    }
    return 75;
  });
  const [localMuted, setLocalMuted] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [isSeeking, setIsSeeking] = useState(false);
  const [seekDraftSec, setSeekDraftSec] = useState(0);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [embedNotice, setEmbedNotice] = useState<string | null>(null);
  const [ytFallbackIframe, setYtFallbackIframe] = useState(false);
  const [spotifyFallbackIframe, setSpotifyFallbackIframe] = useState(false);

  // Player refs (kept strictly decoupled from React child DOM mutations)
  const audioRef = useRef<HTMLAudioElement>(null);
  const ytHostRef = useRef<HTMLDivElement>(null);
  const ytPlayerRef = useRef<YouTubePlayerInstance | null>(null);
  const spotifyHostRef = useRef<HTMLDivElement>(null);
  const spotifyControllerRef = useRef<SpotifyEmbedController | null>(null);

  // Sync & anti-loop guards
  const isRemoteSyncRef = useRef(false);
  const endedTrackGuardRef = useRef<string | null>(null);
  const reportedDurationTrackRef = useRef<string | null>(null);
  const musicStateRef = useRef(musicState);
  musicStateRef.current = musicState;

  const approvedTracks = useMemo(
    () => tracks.filter((t) => (t.requestStatus || 'approved') === 'approved'),
    [tracks]
  );
  const pendingTracks = useMemo(
    () => tracks.filter((t) => t.requestStatus === 'pending'),
    [tracks]
  );
  const currentTrack = useMemo(
    () =>
      approvedTracks.find((t) => t.id === musicState.currentTrackId) ||
      approvedTracks.find((t) => t.status === 'playing') ||
      null,
    [approvedTracks, musicState.currentTrackId]
  );
  const upcomingTracks = useMemo(
    () => approvedTracks.filter((t) => t.id !== currentTrack?.id && t.status !== 'played'),
    [approvedTracks, currentTrack?.id]
  );
  const historyTracks = useMemo(
    () => approvedTracks.filter((t) => t.id !== currentTrack?.id && t.status === 'played').reverse(),
    [approvedTracks, currentTrack?.id]
  );

  const parsedPreview = useMemo(() => {
    const trimmed = urlInput.trim();
    if (!trimmed) return null;
    return parseMusicSource(trimmed);
  }, [urlInput]);

  const effectiveVolume = deafened || localMuted ? 0 : localVolume;

  useEffect(() => {
    try {
      localStorage.setItem('orbit_music_volume', String(localVolume));
    } catch {
      // ignore
    }
  }, [localVolume]);

  // Reset per-track local trackers cleanly when active track changes
  useEffect(() => {
    endedTrackGuardRef.current = null;
    reportedDurationTrackRef.current = null;
    setEmbedNotice(null);
    setAutoplayBlocked(false);
    setYtFallbackIframe(false);
    setSpotifyFallbackIframe(false);
    const nextDur = currentTrack?.durationSec || 0;
    setDurationSec(nextDur);
    setCurrentSec(computeProjectedPosition(musicStateRef.current, nextDur));
  }, [currentTrack?.id, currentTrack?.durationSec]);

  // Keep live position ticker running smoothly when playing
  useEffect(() => {
    if (isSeeking) return;
    setCurrentSec(computeProjectedPosition(musicState, durationSec));
    if (!musicState.isPlaying || !currentTrack) return;
    const timer = window.setInterval(() => {
      setCurrentSec(computeProjectedPosition(musicStateRef.current, durationSec));
    }, 500);
    return () => window.clearInterval(timer);
  }, [musicState, currentTrack, durationSec, isSeeking]);

  // --- Room API Mutations ---
  const patchMusicState = useCallback(
    async (patch: Record<string, unknown>) => {
      try {
        const res = await apiFetch<{ tracks: VoiceMusicTrack[]; state: VoiceMusicState }>(
          `/channels/${roomId}/music/state`,
          {
            method: 'PATCH',
            body: JSON.stringify(patch),
          }
        );
        onSyncUpdate(res.tracks || [], res.state);
      } catch (err) {
        showToast(err instanceof ApiError ? err.message : 'Müzik durumu güncellenemedi.', 'error');
      }
    },
    [roomId, onSyncUpdate, showToast]
  );

  const reportTrackDuration = useCallback(
    (trackId: string, sec: number) => {
      const rounded = Math.round(sec);
      if (rounded <= 0 || reportedDurationTrackRef.current === trackId) return;
      reportedDurationTrackRef.current = trackId;
      setDurationSec(rounded);
      void apiFetch<{ tracks: VoiceMusicTrack[]; state: VoiceMusicState }>(`/channels/${roomId}/music/state`, {
        method: 'PATCH',
        body: JSON.stringify({ durationSec: rounded }),
      })
        .then((res) => onSyncUpdate(res.tracks || [], res.state))
        .catch(() => {});
    },
    [roomId, onSyncUpdate]
  );

  const handleAutoTrackEnded = useCallback(
    async (trackId: string) => {
      if (endedTrackGuardRef.current === trackId) return;
      endedTrackGuardRef.current = trackId;
      try {
        const res = await apiFetch<{ tracks: VoiceMusicTrack[]; state: VoiceMusicState }>(
          `/channels/${roomId}/music/next`,
          {
            method: 'POST',
            body: JSON.stringify({ reason: 'ended' }),
          }
        );
        onSyncUpdate(res.tracks || [], res.state);
      } catch {
        // Ignore race if another peer already advanced the track
      }
    },
    [roomId, onSyncUpdate]
  );

  const handleNextTrack = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ tracks: VoiceMusicTrack[]; state: VoiceMusicState }>(
        `/channels/${roomId}/music/next`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: 'manual' }),
        }
      );
      onSyncUpdate(res.tracks || [], res.state);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Sonraki parçaya geçilemedi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePrevTrack = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ tracks: VoiceMusicTrack[]; state: VoiceMusicState }>(
        `/channels/${roomId}/music/prev`,
        { method: 'POST' }
      );
      onSyncUpdate(res.tracks || [], res.state);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Önceki parçaya dönülemedi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePlayPause = async () => {
    if (!currentTrack) return;
    const nextPlaying = !musicState.isPlaying;
    const pos = Math.max(0, Math.round(currentSec));
    await patchMusicState({ isPlaying: nextPlaying, positionSec: pos });
  };

  const handleSeekCommit = async (targetSec: number) => {
    setIsSeeking(false);
    const clamped = Math.max(0, Math.round(targetSec));
    setCurrentSec(clamped);

    if (currentTrack?.provider === 'youtube' && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.seekTo(clamped, true);
      } catch {
        // ignore
      }
    } else if (currentTrack?.provider === 'spotify' && spotifyControllerRef.current) {
      try {
        spotifyControllerRef.current.seek(clamped);
      } catch {
        // ignore
      }
    } else if (audioRef.current) {
      try {
        audioRef.current.currentTime = clamped;
      } catch {
        // ignore
      }
    }

    await patchMusicState({ positionSec: clamped, isPlaying: musicState.isPlaying });
  };

  const handleForceResync = () => {
    if (!currentTrack) return;
    const targetPos = computeProjectedPosition(musicState, durationSec);
    setCurrentSec(targetPos);
    if (currentTrack.provider === 'youtube' && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.seekTo(targetPos, true);
        if (musicState.isPlaying) ytPlayerRef.current.playVideo();
        else ytPlayerRef.current.pauseVideo();
      } catch {
        // ignore
      }
    } else if (currentTrack.provider === 'spotify' && spotifyControllerRef.current) {
      try {
        spotifyControllerRef.current.seek(Math.floor(targetPos));
        if (musicState.isPlaying) spotifyControllerRef.current.resume();
        else spotifyControllerRef.current.pause();
      } catch {
        // ignore
      }
    } else if (audioRef.current) {
      try {
        audioRef.current.currentTime = targetPos;
        if (musicState.isPlaying) void audioRef.current.play().catch(() => setAutoplayBlocked(true));
        else audioRef.current.pause();
      } catch {
        // ignore
      }
    }
    showToast('Oynatıcı oda zamanlaması ile eşitlendi.', 'info');
  };

  // --- Engine 1: YouTube IFrame Player API ---
  useEffect(() => {
    const isYt = currentTrack?.provider === 'youtube' && Boolean(currentTrack.externalId);
    const host = ytHostRef.current;

    if (!isYt || !host) {
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
      if (host) host.innerHTML = '';
      return;
    }

    let cancelled = false;
    const trackId = currentTrack.id;
    const mediaKind = currentTrack.mediaKind || 'video';
    const externalId = currentTrack.externalId || '';

    void loadYouTubeIframeApi().then((YT) => {
      if (cancelled || !host) return;
      if (!YT?.Player) {
        setYtFallbackIframe(true);
        return;
      }

      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
      host.innerHTML = '';
      const mountEl = document.createElement('div');
      mountEl.className = 'w-full h-full';
      host.appendChild(mountEl);

      const playerVars: Record<string, string | number> = {
        autoplay: musicStateRef.current.isPlaying ? 1 : 0,
        controls: 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        enablejsapi: 1,
        origin: window.location.origin,
      };
      if (mediaKind === 'playlist') {
        playerVars.listType = 'playlist';
        playerVars.list = externalId;
      } else {
        const startAt = Math.floor(computeProjectedPosition(musicStateRef.current, currentTrack.durationSec || 0));
        if (startAt > 1) playerVars.start = startAt;
      }

      ytPlayerRef.current = new YT.Player(mountEl, {
        width: '100%',
        height: '100%',
        videoId: mediaKind === 'playlist' ? undefined : externalId,
        playerVars,
        events: {
          onReady: (ev) => {
            if (cancelled) return;
            const p = ev.target;
            p.setVolume(effectiveVolume);
            if (effectiveVolume === 0) p.mute();
            else p.unMute();

            const dur = p.getDuration();
            if (dur > 0 && (!currentTrack.durationSec || currentTrack.durationSec === 0)) {
              reportTrackDuration(trackId, dur);
            }
            const projected = computeProjectedPosition(musicStateRef.current, dur || currentTrack.durationSec || 0);
            if (projected > 1.5) {
              p.seekTo(projected, true);
            }
            isRemoteSyncRef.current = true;
            if (musicStateRef.current.isPlaying) {
              p.playVideo();
            } else {
              p.pauseVideo();
            }
            window.setTimeout(() => {
              isRemoteSyncRef.current = false;
            }, 500);
          },
          onStateChange: (ev) => {
            if (cancelled) return;
            const p = ev.target;
            const st = ev.data;
            if (st === 1) {
              setAutoplayBlocked(false);
              const dur = p.getDuration();
              if (dur > 0 && (!currentTrack.durationSec || currentTrack.durationSec === 0)) {
                reportTrackDuration(trackId, dur);
              }
              if (!isRemoteSyncRef.current && !musicStateRef.current.isPlaying) {
                void patchMusicState({ isPlaying: true, positionSec: Math.round(p.getCurrentTime()) });
              }
            } else if (st === 2) {
              if (!isRemoteSyncRef.current && musicStateRef.current.isPlaying) {
                void patchMusicState({ isPlaying: false, positionSec: Math.round(p.getCurrentTime()) });
              }
            } else if (st === 0) {
              void handleAutoTrackEnded(trackId);
            }
          },
          onError: (ev) => {
            if (cancelled) return;
            if (ev.data === 101 || ev.data === 150) {
              setEmbedNotice(
                'Video sahibi bu içeriğin gömülü oynatıcıda açılmasını kısıtlamış. YouTube üzerinden dinleyebilir veya sonraki parçaya geçebilirsiniz.'
              );
            } else {
              setEmbedNotice('YouTube videosu yüklenirken bir sorun oluştu. Bağlantıyı kontrol edin.');
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
      if (host) host.innerHTML = '';
    };
  }, [currentTrack?.id, currentTrack?.provider, currentTrack?.externalId, currentTrack?.mediaKind]);

  // Sync YouTube volume
  useEffect(() => {
    const p = ytPlayerRef.current;
    if (!p || currentTrack?.provider !== 'youtube') return;
    try {
      p.setVolume(effectiveVolume);
      if (effectiveVolume === 0) p.mute();
      else p.unMute();
    } catch {
      // ignore while initializing
    }
  }, [effectiveVolume, currentTrack?.provider]);

  // Sync YouTube play/pause & position drift from room state
  useEffect(() => {
    const p = ytPlayerRef.current;
    if (!p || currentTrack?.provider !== 'youtube') return;
    try {
      const targetPos = computeProjectedPosition(musicState, durationSec);
      const curPos = p.getCurrentTime?.() ?? 0;
      const ytState = p.getPlayerState?.();
      isRemoteSyncRef.current = true;
      if (Math.abs(curPos - targetPos) > 2.4 && targetPos >= 0) {
        p.seekTo(targetPos, true);
      }
      if (musicState.isPlaying && ytState !== 1 && ytState !== 3) {
        p.playVideo();
      } else if (!musicState.isPlaying && ytState === 1) {
        p.pauseVideo();
      }
      window.setTimeout(() => {
        isRemoteSyncRef.current = false;
      }, 450);
    } catch {
      // ignore if player not yet ready
    }
  }, [musicState, currentTrack?.provider, durationSec]);

  // --- Engine 2: Spotify Embed Controller + Resilient Iframe Fallback ---
  useEffect(() => {
    const isSpotify = currentTrack?.provider === 'spotify' && Boolean(currentTrack.externalId);
    const host = spotifyHostRef.current;

    if (!isSpotify || !host) {
      spotifyControllerRef.current?.destroy?.();
      spotifyControllerRef.current = null;
      if (host) host.innerHTML = '';
      return;
    }

    const spotifyUri = getSpotifyUri(currentTrack.mediaKind || 'track', currentTrack.externalId || '');
    if (!spotifyUri) {
      setSpotifyFallbackIframe(true);
      return;
    }

    let cancelled = false;
    const trackId = currentTrack.id;

    void loadSpotifyIframeApi().then((SpotifyApi) => {
      if (cancelled || !host) return;
      if (!SpotifyApi?.createController) {
        setSpotifyFallbackIframe(true);
        return;
      }

      if (spotifyControllerRef.current) {
        try {
          spotifyControllerRef.current.loadUri(spotifyUri);
          if (musicStateRef.current.isPlaying) {
            spotifyControllerRef.current.resume();
          }
          return;
        } catch {
          spotifyControllerRef.current = null;
        }
      }

      host.innerHTML = '';
      const mountEl = document.createElement('div');
      host.appendChild(mountEl);

      SpotifyApi.createController(
        mountEl,
        { uri: spotifyUri, width: '100%', height: 152, theme: 'dark' },
        (controller) => {
          if (cancelled) {
            controller.destroy?.();
            return;
          }
          spotifyControllerRef.current = controller;

          controller.addListener('ready', () => {
            if (cancelled) return;
            if (musicStateRef.current.isPlaying) {
              try {
                controller.resume();
              } catch {
                // Spotify autoplay requires gesture on some browsers
              }
            }
          });

          controller.addListener('playback_update', (ev) => {
            if (cancelled || !ev.data) return;
            const posSec = Math.floor((ev.data.position || 0) / 1000);
            const durSec = Math.floor((ev.data.duration || 0) / 1000);
            if (durSec > 0 && (!currentTrack.durationSec || currentTrack.durationSec === 0)) {
              reportTrackDuration(trackId, durSec);
            }
            if (!isSeeking) {
              setCurrentSec(posSec);
            }
            if (durSec > 3 && posSec >= durSec - 1 && ev.data.isPaused) {
              void handleAutoTrackEnded(trackId);
            }
          });
        }
      );
    });

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentTrack?.provider, currentTrack?.externalId, currentTrack?.mediaKind]);

  useEffect(() => {
    return () => {
      spotifyControllerRef.current?.destroy?.();
      spotifyControllerRef.current = null;
    };
  }, []);

  // Sync Spotify play/pause when room state toggles
  useEffect(() => {
    const ctrl = spotifyControllerRef.current;
    if (!ctrl || currentTrack?.provider !== 'spotify') return;
    try {
      if (musicState.isPlaying) ctrl.resume();
      else ctrl.pause();
    } catch {
      // ignore if user hasn't interacted with Spotify iframe yet
    }
  }, [musicState.isPlaying, currentTrack?.provider]);

  // --- Engine 3: Direct Audio Element ---
  useEffect(() => {
    const el = audioRef.current;
    if (!el || currentTrack?.provider === 'youtube' || currentTrack?.provider === 'spotify' || !currentTrack) return;

    el.volume = Math.max(0, Math.min(1, effectiveVolume / 100));
    el.muted = effectiveVolume === 0;

    const targetPos = computeProjectedPosition(musicState, durationSec);
    if (Number.isFinite(el.currentTime) && Math.abs(el.currentTime - targetPos) > 1.8 && targetPos >= 0) {
      try {
        el.currentTime = targetPos;
      } catch {
        // ignore before metadata loaded
      }
    }

    isRemoteSyncRef.current = true;
    if (musicState.isPlaying) {
      el.play()
        .then(() => setAutoplayBlocked(false))
        .catch(() => setAutoplayBlocked(true));
    } else {
      el.pause();
    }
    const t = window.setTimeout(() => {
      isRemoteSyncRef.current = false;
    }, 350);
    return () => window.clearTimeout(t);
  }, [currentTrack, musicState, effectiveVolume, durationSec]);

  // --- Form & Queue Handlers ---
  const handleAddTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!raw) {
      showToast('Lütfen bir YouTube, Spotify veya ses dosyası bağlantısı girin.', 'info');
      return;
    }
    const check = parseMusicSource(raw);
    if (!check.ok) {
      showToast(check.error, 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ tracks: VoiceMusicTrack[]; state: VoiceMusicState }>(
        `/channels/${roomId}/music`,
        {
          method: 'POST',
          body: JSON.stringify({
            sourceUrl: raw,
            title: titleInput.trim() || undefined,
          }),
        }
      );
      onSyncUpdate(res.tracks || [], res.state);
      setUrlInput('');
      setTitleInput('');
      setShowCustomMeta(false);
      showToast(`${getProviderLabel(check.provider)} parçası kuyruğa eklendi.`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Parça eklenemedi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setUploadPct(0);
    try {
      const formData = new FormData();
      formData.append('files', file);
      const uploaded = await uploadFilesWithProgress('/files/upload', formData, setUploadPct);
      const firstFile = uploaded.files?.[0];
      if (!firstFile?.url) {
        throw new Error('Yüklenen dosya adresi alınamadı.');
      }
      const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 80);
      const res = await apiFetch<{ tracks: VoiceMusicTrack[]; state: VoiceMusicState }>(
        `/channels/${roomId}/music`,
        {
          method: 'POST',
          body: JSON.stringify({
            sourceUrl: firstFile.url,
            title: cleanName,
          }),
        }
      );
      onSyncUpdate(res.tracks || [], res.state);
      showToast(`"${cleanName}" ses odası kuyruğuna eklendi.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ses dosyası yüklenemedi.', 'error');
    } finally {
      setUploading(false);
      setUploadPct(0);
    }
  };

  const handleSelectTrack = async (trackId: string) => {
    setBusy(true);
    try {
      await patchMusicState({ currentTrackId: trackId });
    } finally {
      setBusy(false);
    }
  };

  const handleReplayTrack = async (trackId: string, playNow: boolean) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ tracks: VoiceMusicTrack[]; state: VoiceMusicState }>(
        `/channels/${roomId}/music/${trackId}/replay`,
        {
          method: 'POST',
          body: JSON.stringify({ playNow }),
        }
      );
      onSyncUpdate(res.tracks || [], res.state);
      showToast(playNow ? 'Parça yeniden oynatılıyor.' : 'Parça sıraya eklendi.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Parça yeniden eklenemedi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveTrack = async (trackId: string) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ tracks: VoiceMusicTrack[]; state: VoiceMusicState }>(
        `/channels/${roomId}/music/${trackId}`,
        { method: 'DELETE' }
      );
      onSyncUpdate(res.tracks || [], res.state);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Parça kaldırılamadı.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleClearQueue = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ tracks: VoiceMusicTrack[]; state: VoiceMusicState }>(
        `/channels/${roomId}/music/clear`,
        { method: 'POST' }
      );
      onSyncUpdate(res.tracks || [], res.state);
      showToast('Müzik kuyruğu temizlendi.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kuyruk temizlenemedi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveTrack = async (trackId: string, approve: boolean) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ tracks: VoiceMusicTrack[]; state: VoiceMusicState }>(
        `/channels/${roomId}/music/${trackId}/${approve ? 'approve' : 'reject'}`,
        { method: 'POST' }
      );
      onSyncUpdate(res.tracks || [], res.state);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'İstek işlenemedi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCycleRepeat = () => {
    const next = musicState.repeatMode === 'off' ? 'all' : musicState.repeatMode === 'all' ? 'one' : 'off';
    void patchMusicState({ repeatMode: next });
  };

  const handleTriggerAutoplayUnlock = () => {
    setAutoplayBlocked(false);
    if (currentTrack?.provider === 'youtube' && ytPlayerRef.current) {
      ytPlayerRef.current.setVolume(effectiveVolume);
      ytPlayerRef.current.unMute();
      ytPlayerRef.current.playVideo();
    } else if (currentTrack?.provider === 'spotify' && spotifyControllerRef.current) {
      spotifyControllerRef.current.resume();
    } else if (audioRef.current) {
      void audioRef.current.play().catch(() => {});
    }
  };

  const provider = currentTrack?.provider || 'audio';
  const safeFallbackUrl = useMemo(() => {
    if (!currentTrack || !currentTrack.externalId) return null;
    return buildSafeEmbedUrl(
      currentTrack.provider || 'audio',
      currentTrack.mediaKind || 'video',
      currentTrack.externalId,
      typeof window !== 'undefined' ? window.location.origin : undefined
    );
  }, [currentTrack]);

  const directAudioUrl = useMemo(() => {
    if (!currentTrack || provider !== 'audio') return undefined;
    return resolveMediaUrl(currentTrack.sourceUrl);
  }, [currentTrack, provider]);

  const displayedPosition = isSeeking ? seekDraftSec : currentSec;
  const searchQueryText = urlInput.trim() && parsedPreview && !parsedPreview.ok ? urlInput.trim() : '';

  return (
    <>
      {/* Persistent audio element for direct MP3/WAV/OGG/WebM/Orbit files */}
      {currentTrack && provider === 'audio' && (
        <audio
          ref={audioRef}
          key={currentTrack.id}
          src={directAudioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              reportTrackDuration(currentTrack.id, dur);
            }
          }}
          onTimeUpdate={(e) => {
            if (!isSeeking) {
              setCurrentSec(e.currentTarget.currentTime);
            }
          }}
          onEnded={() => void handleAutoTrackEnded(currentTrack.id)}
          className="hidden"
        />
      )}

      {/* Full Stage View (when stageTab === 'music') vs Persistent Background Engine Wrapper */}
      <div
        className={
          isExpanded
            ? 'max-w-6xl mx-auto space-y-5'
            : currentTrack
            ? 'fixed -left-[9999px] top-0 w-[320px] h-[180px] opacity-0 pointer-events-none overflow-hidden'
            : 'hidden'
        }
        aria-hidden={!isExpanded}
      >
        {isExpanded && (
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#29293D]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/15 border border-[#A855F7]/30 flex items-center justify-center text-[#C084FC] shrink-0">
                <ListMusic className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold font-display text-[#F8FAFC] truncate">
                  Ortak Müzik & Dinleme Odası
                </h3>
                <p className="text-xs text-[#A1A1B5] flex items-center gap-2 flex-wrap">
                  <span>YouTube</span>
                  <span aria-hidden="true">·</span>
                  <span>Spotify</span>
                  <span aria-hidden="true">·</span>
                  <span>Ses Dosyaları</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#22C55E]">Oda ile senkron</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {canManageDj && (
                <button
                  type="button"
                  onClick={() => void patchMusicState({ requireApproval: !musicState.requireApproval })}
                  className={`h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    musicState.requireApproval
                      ? 'border-[#A855F7] bg-[#7C3AED]/20 text-[#C084FC]'
                      : 'border-[#29293D] bg-[#151522] text-[#A1A1B5] hover:text-[#F8FAFC]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {musicState.requireApproval ? 'DJ Onayı Açık' : 'Serbest Sıra'}
                </button>
              )}

              {canManageDj && approvedTracks.length + pendingTracks.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleClearQueue()}
                  className="h-9 px-3 rounded-xl border border-[#29293D] bg-[#151522] hover:bg-[#EF4444]/15 hover:border-[#EF4444]/40 text-xs font-medium text-[#A1A1B5] hover:text-[#EF4444] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Kuyruğu Temizle
                </button>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Active Player & Unified Transport Deck */}
          <div className="lg:col-span-7 rounded-2xl border border-[#29293D] bg-[#151522] overflow-hidden">
            {currentTrack ? (
              <div className="p-4 sm:p-5 space-y-4">
                {/* Active Track Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <TrackArtwork
                      coverUrl={currentTrack.coverUrl}
                      provider={currentTrack.provider}
                      title={currentTrack.title}
                      sizeClass="w-12 h-12 rounded-xl"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-[#A1A1B5] flex-wrap">
                        <span className={`font-semibold ${getProviderColorClass(provider)}`}>
                          {getProviderLabel(provider)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{musicState.isPlaying ? 'Şu an çalıyor' : 'Duraklatıldı'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">Ekleyen: {currentTrack.requestedByName}</span>
                      </div>
                      <h4 className="text-base sm:text-lg font-bold font-display text-[#F8FAFC] truncate mt-0.5 [text-wrap:balance]">
                        {currentTrack.title}
                      </h4>
                      {currentTrack.artist && (
                        <p className="text-xs text-[#A1A1B5] truncate">{currentTrack.artist}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {provider === 'youtube' && (
                      <button
                        type="button"
                        onClick={() => setShowVideoStage((v) => !v)}
                        title={showVideoStage ? 'Kompakt Ses Görünümü' : 'Video Oynatıcıyı Göster'}
                        className="h-8 px-2.5 rounded-lg border border-[#29293D] bg-[#10111B] hover:bg-[#19192A] text-xs text-[#A1A1B5] hover:text-[#F8FAFC] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        {showVideoStage ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span className="hidden sm:inline">{showVideoStage ? 'Gizle' : 'Video'}</span>
                      </button>
                    )}
                    <a
                      href={currentTrack.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Kaynağı yeni sekmede aç"
                      className="h-8 w-8 rounded-lg border border-[#29293D] bg-[#10111B] hover:bg-[#19192A] text-[#A1A1B5] hover:text-[#F8FAFC] inline-flex items-center justify-center transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                {/* Notices: Autoplay Blocked or Embed Restrictions */}
                {autoplayBlocked && (
                  <div className="rounded-xl border border-[#A855F7]/40 bg-[#7C3AED]/15 px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap text-xs">
                    <span className="text-[#F8FAFC]">
                      Tarayıcınız otomatik ses oynatmayı bekletti. Sesi duymak için oynatmayı başlatın.
                    </span>
                    <button
                      type="button"
                      onClick={handleTriggerAutoplayUnlock}
                      className="h-8 px-3 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold whitespace-nowrap transition-colors"
                    >
                      Oynatmayı Başlat
                    </button>
                  </div>
                )}

                {embedNotice && (
                  <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3.5 py-2.5 text-xs text-[#F59E0B] flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{embedNotice}</span>
                  </div>
                )}

                {/* Media Stage Container (Mounted persistently across tabs for continuous playback) */}
                {provider === 'youtube' && (
                  <div
                    className={`rounded-xl overflow-hidden border border-[#29293D] bg-black transition-all ${
                      showVideoStage || !isExpanded ? 'aspect-video w-full' : 'h-0 border-0 opacity-0 pointer-events-none'
                    }`}
                  >
                    {ytFallbackIframe && safeFallbackUrl ? (
                      <iframe
                        src={safeFallbackUrl}
                        title={currentTrack.title}
                        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    ) : (
                      <div ref={ytHostRef} className="w-full h-full" />
                    )}
                  </div>
                )}

                {provider === 'youtube' && !showVideoStage && isExpanded && (
                  <div className="rounded-xl border border-[#29293D] bg-[#10111B] p-5 flex items-center gap-4">
                    <TrackArtwork
                      coverUrl={currentTrack.coverUrl}
                      provider="youtube"
                      title={currentTrack.title}
                      sizeClass="w-16 h-16 rounded-xl"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-medium text-[#F87171]">YouTube Ses Odaklı Mod</p>
                      <p className="text-sm font-semibold text-[#F8FAFC] truncate">{currentTrack.title}</p>
                      <p className="text-xs text-[#A1A1B5]">Video gizlendi, ses arka planda devam ediyor.</p>
                    </div>
                  </div>
                )}

                {provider === 'spotify' && (
                  <div className="space-y-2">
                    <div className="rounded-xl overflow-hidden border border-[#29293D] bg-[#10111B] min-h-[152px]">
                      {spotifyFallbackIframe && safeFallbackUrl ? (
                        <iframe
                          src={safeFallbackUrl}
                          title={currentTrack.title}
                          width="100%"
                          height="152"
                          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                          loading="lazy"
                          className="w-full border-0"
                        />
                      ) : (
                        <div ref={spotifyHostRef} className="w-full min-h-[152px]" />
                      )}
                    </div>
                    {isExpanded && (
                      <p className="text-[11px] text-[#A1A1B5] flex items-center justify-between gap-2">
                        <span>Tarayıcınızda Spotify oturumu açıksa tam parça, açık değilse 30 sn önizleme çalar.</span>
                      </p>
                    )}
                  </div>
                )}

                {provider === 'audio' && isExpanded && (
                  <div className="rounded-xl border border-[#29293D] bg-[#10111B] p-5 flex items-center gap-4">
                    <div
                      className={`w-16 h-16 rounded-full border-2 border-[#A855F7]/40 bg-[#151522] flex items-center justify-center text-[#C084FC] shrink-0 ${
                        musicState.isPlaying ? 'orbit-spin-slow' : ''
                      }`}
                    >
                      <Disc3 className="w-8 h-8" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-medium text-[#C084FC]">Doğrudan Ses Akışı</p>
                      <p className="text-sm font-semibold text-[#F8FAFC] truncate">{currentTrack.title}</p>
                      <p className="text-xs text-[#A1A1B5] truncate">{currentTrack.artist || 'Orbit Ses Odası'}</p>
                    </div>
                  </div>
                )}

                {/* Scrubber & Timecodes */}
                {isExpanded && (
                  <div className="space-y-4 pt-1">
                    <div className="space-y-1.5">
                      <input
                        type="range"
                        aria-label="Parça konumu"
                        min={0}
                        max={Math.max(1, durationSec || 180)}
                        value={Math.min(Math.max(0, displayedPosition), Math.max(1, durationSec || 180))}
                        onPointerDown={() => {
                          setIsSeeking(true);
                          setSeekDraftSec(currentSec);
                        }}
                        onChange={(e) => setSeekDraftSec(Number(e.target.value))}
                        onPointerUp={(e) => void handleSeekCommit(Number((e.target as HTMLInputElement).value))}
                        onKeyUp={(e) => void handleSeekCommit(Number((e.target as HTMLInputElement).value))}
                        className="w-full h-1.5 rounded-lg accent-[#7C3AED] bg-[#10111B] cursor-pointer"
                      />
                      <div className="flex items-center justify-between text-[11px] font-mono text-[#A1A1B5] tabular-nums">
                        <span>{formatMusicDuration(displayedPosition)}</span>
                        <span>{durationSec > 0 ? formatMusicDuration(durationSec) : '--:--'}</span>
                      </div>
                    </div>

                    {/* Unified Room Playback Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void patchMusicState({ shuffle: !musicState.shuffle })}
                          title="Karıştır"
                          className={`h-9 w-9 rounded-xl border inline-flex items-center justify-center transition-colors ${
                            musicState.shuffle
                              ? 'border-[#A855F7] bg-[#7C3AED]/20 text-[#C084FC]'
                              : 'border-[#29293D] bg-[#10111B] text-[#A1A1B5] hover:text-[#F8FAFC]'
                          }`}
                        >
                          <Shuffle className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handlePrevTrack()}
                          title="Önceki Parça"
                          className="h-9 w-9 rounded-xl border border-[#29293D] bg-[#10111B] hover:bg-[#19192A] text-[#F8FAFC] inline-flex items-center justify-center transition-colors disabled:opacity-50"
                        >
                          <SkipBack className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTogglePlayPause()}
                          title={musicState.isPlaying ? 'Duraklat' : 'Oynat'}
                          className="h-10 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          {musicState.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                          <span>{musicState.isPlaying ? 'Duraklat' : 'Oynat'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleNextTrack()}
                          title="Sonraki Parça"
                          className="h-9 w-9 rounded-xl border border-[#29293D] bg-[#10111B] hover:bg-[#19192A] text-[#F8FAFC] inline-flex items-center justify-center transition-colors disabled:opacity-50"
                        >
                          <SkipForward className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={handleCycleRepeat}
                          title={
                            musicState.repeatMode === 'one'
                              ? 'Tekrar: Tek Parça'
                              : musicState.repeatMode === 'all'
                              ? 'Tekrar: Tüm Liste'
                              : 'Tekrar: Kapalı'
                          }
                          className={`h-9 w-9 rounded-xl border inline-flex items-center justify-center transition-colors ${
                            musicState.repeatMode !== 'off'
                              ? 'border-[#A855F7] bg-[#7C3AED]/20 text-[#C084FC]'
                              : 'border-[#29293D] bg-[#10111B] text-[#A1A1B5] hover:text-[#F8FAFC]'
                          }`}
                        >
                          {musicState.repeatMode === 'one' ? (
                            <Repeat1 className="w-4 h-4" />
                          ) : (
                            <Repeat className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={handleForceResync}
                          title="Oda zamanlamasıyla eşitle"
                          className="h-9 w-9 rounded-xl border border-[#29293D] bg-[#10111B] hover:bg-[#19192A] text-[#A1A1B5] hover:text-[#F8FAFC] inline-flex items-center justify-center transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Personal Volume Control */}
                      <div className="flex items-center gap-2 min-w-[140px]">
                        <button
                          type="button"
                          onClick={() => setLocalMuted((m) => !m)}
                          title={localMuted || deafened ? 'Sesi Aç' : 'Müziği Sessize Al'}
                          className="p-1.5 rounded-lg text-[#A1A1B5] hover:text-[#F8FAFC] transition-colors"
                        >
                          {effectiveVolume === 0 ? (
                            <VolumeX className="w-4 h-4 text-[#EF4444]" />
                          ) : (
                            <Volume2 className="w-4 h-4" />
                          )}
                        </button>
                        <input
                          type="range"
                          aria-label="Müzik ses düzeyi"
                          min={0}
                          max={100}
                          value={deafened ? 0 : localVolume}
                          disabled={deafened}
                          onChange={(e) => {
                            setLocalMuted(false);
                            setLocalVolume(Number(e.target.value));
                          }}
                          className="w-24 h-1.5 rounded-lg accent-[#A855F7] bg-[#10111B] cursor-pointer disabled:opacity-50"
                        />
                        <span className="text-[11px] font-mono text-[#A1A1B5] tabular-nums w-8 text-right">
                          %{effectiveVolume}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              isExpanded && (
                <div className="p-8 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#10111B] border border-[#29293D] flex items-center justify-center text-[#C084FC] mx-auto">
                    <Music className="w-6 h-6" />
                  </div>
                  <div className="space-y-1 max-w-md mx-auto">
                    <h4 className="text-sm font-bold text-[#F8FAFC]">Müzik kuyruğu şu an boş</h4>
                    <p className="text-xs text-[#A1A1B5]">
                      Sağ taraftan bir YouTube videosu, Spotify parçası/listesi veya ses dosyası ekleyin; ya da metin
                      sohbetinde <span className="font-mono text-[#C084FC]">/play &lt;url&gt;</span> yazın.
                    </p>
                  </div>
                </div>
              )
            )}
          </div>

          {/* Right Column: Add Source Form + Queue & History */}
          {isExpanded && (
            <div className="lg:col-span-5 space-y-4">
              {/* Smart Multi-Source Adder */}
              <form onSubmit={handleAddTrack} className="rounded-2xl border border-[#29293D] bg-[#151522] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="orbit-music-url" className="text-xs font-semibold text-[#F8FAFC]">
                    YouTube, Spotify veya Ses URL’si Ekle
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowCustomMeta((v) => !v)}
                    className="text-[11px] font-medium text-[#C084FC] hover:underline"
                  >
                    {showCustomMeta ? 'Başlığı gizle' : 'Özel başlık ekle'}
                  </button>
                </div>

                <input
                  id="orbit-music-url"
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://youtube.com/watch?v=... veya https://open.spotify.com/track/..."
                  className="w-full h-10 px-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs font-mono text-[#F8FAFC] placeholder:text-[#A1A1B5]/60 focus:border-[#A855F7] outline-none"
                />

                {/* Live Source Detection Feedback */}
                {parsedPreview && (
                  <div className="flex items-center justify-between gap-2 text-[11px] px-1">
                    {parsedPreview.ok ? (
                      <span className="text-[#22C55E] flex items-center gap-1.5 font-medium">
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        {getProviderLabel(parsedPreview.provider)} bağlantısı algılandı — başlık otomatik çekilecek.
                      </span>
                    ) : (
                      <div className="flex items-center justify-between gap-2 w-full flex-wrap text-[#A1A1B5]">
                        <span>Bağlantı değilse platformda arayın:</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={`https://www.youtube.com/results?search_query=${encodeURIComponent(searchQueryText)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#F87171] hover:underline font-medium inline-flex items-center gap-1"
                          >
                            YouTube’da Ara <ExternalLink className="w-3 h-3" />
                          </a>
                          <span aria-hidden="true">·</span>
                          <a
                            href={`https://open.spotify.com/search/${encodeURIComponent(searchQueryText)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#22C55E] hover:underline font-medium inline-flex items-center gap-1"
                          >
                            Spotify’da Ara <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {showCustomMeta && (
                  <input
                    type="text"
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder="Özel parça başlığı (isteğe bağlı)"
                    className="w-full h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs text-[#F8FAFC] focus:border-[#A855F7] outline-none"
                  />
                )}

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*,.mp3,.wav,.ogg,.webm,.m4a,.aac,.flac"
                    onChange={(e) => void handleUploadAudioFile(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploading || busy}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 px-3 rounded-xl border border-[#29293D] bg-[#10111B] hover:bg-[#19192A] text-xs font-medium text-[#A1A1B5] hover:text-[#F8FAFC] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span className="font-mono tabular-nums">%{uploadPct}</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        <span>Ses Dosyası Yükle</span>
                      </>
                    )}
                  </button>

                  <button
                    type="submit"
                    disabled={busy || uploading || !urlInput.trim() || !parsedPreview?.ok}
                    className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>Kuyruğa Ekle</span>
                  </button>
                </div>
              </form>

              {/* DJ Approval Requests */}
              {pendingTracks.length > 0 && (
                <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#151522] p-4 space-y-2.5">
                  <h4 className="text-xs font-bold text-[#F59E0B]">
                    Onay Bekleyen İstekler ({pendingTracks.length})
                  </h4>
                  <div className="space-y-1.5">
                    {pendingTracks.map((tr) => (
                      <div
                        key={tr.id}
                        className="px-3 py-2 rounded-xl bg-[#10111B] border border-[#29293D] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#F8FAFC] truncate">{tr.title}</p>
                          <p className="text-[11px] text-[#A1A1B5] truncate">
                            {getProviderLabel(tr.provider)} · {tr.requestedByName}
                          </p>
                        </div>
                        {canManageDj && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleApproveTrack(tr.id, true)}
                              title="Onayla"
                              className="p-1.5 rounded-lg bg-[#22C55E]/15 text-[#22C55E] hover:bg-[#22C55E]/25 transition-colors"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleApproveTrack(tr.id, false)}
                              title="Reddet"
                              className="p-1.5 rounded-lg bg-[#EF4444]/15 text-[#EF4444] hover:bg-[#EF4444]/25 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Queue & History Panel */}
              <div className="rounded-2xl border border-[#29293D] bg-[#151522] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg bg-[#10111B] border border-[#29293D] p-0.5">
                    <button
                      type="button"
                      onClick={() => setQueueTab('queue')}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        queueTab === 'queue' ? 'bg-[#7C3AED] text-white' : 'text-[#A1A1B5] hover:text-[#F8FAFC]'
                      }`}
                    >
                      Sıradakiler ({upcomingTracks.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setQueueTab('history')}
                      className={`px-3 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                        queueTab === 'history' ? 'bg-[#7C3AED] text-white' : 'text-[#A1A1B5] hover:text-[#F8FAFC]'
                      }`}
                    >
                      <History className="w-3 h-3" />
                      Geçmiş ({historyTracks.length})
                    </button>
                  </div>
                </div>

                {queueTab === 'queue' ? (
                  upcomingTracks.length > 0 ? (
                    <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-0.5">
                      {upcomingTracks.map((tr, idx) => {
                        const canRemove = tr.requestedBy === myUserId || canManageDj;
                        return (
                          <div
                            key={tr.id}
                            className="group px-2.5 py-2 rounded-xl bg-[#10111B] border border-[#29293D] hover:border-[#A855F7]/40 flex items-center justify-between gap-2.5 text-xs transition-colors"
                          >
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleSelectTrack(tr.id)}
                              className="min-w-0 flex-1 flex items-center gap-2.5 text-left"
                              title="Hemen çal"
                            >
                              <span className="font-mono text-[11px] text-[#A1A1B5] tabular-nums w-5 shrink-0">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <TrackArtwork
                                coverUrl={tr.coverUrl}
                                provider={tr.provider}
                                title={tr.title}
                                sizeClass="w-9 h-9 rounded-lg"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-[#F8FAFC] truncate group-hover:text-[#C084FC] transition-colors">
                                  {tr.title}
                                </p>
                                <p className="text-[11px] text-[#A1A1B5] truncate">
                                  <span className={getProviderColorClass(tr.provider)}>
                                    {getProviderLabel(tr.provider)}
                                  </span>
                                  {' · '}
                                  <span>{tr.requestedByName}</span>
                                  {tr.durationSec ? ` · ${formatMusicDuration(tr.durationSec)}` : ''}
                                </p>
                              </div>
                            </button>
                            {canRemove && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleRemoveTrack(tr.id)}
                                title="Kuyruktan Kaldır"
                                className="p-1.5 rounded-lg text-[#A1A1B5] hover:text-[#EF4444] hover:bg-[#EF4444]/15 transition-colors shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#29293D] bg-[#10111B] p-4 text-center text-xs text-[#A1A1B5]">
                      Sırada bekleyen parça yok. Yeni bağlantılar eklediğinizde burada sıralanır.
                    </div>
                  )
                ) : historyTracks.length > 0 ? (
                  <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-0.5">
                    {historyTracks.map((tr) => (
                      <div
                        key={tr.id}
                        className="px-2.5 py-2 rounded-xl bg-[#10111B] border border-[#29293D] flex items-center justify-between gap-2.5 text-xs"
                      >
                        <div className="min-w-0 flex items-center gap-2.5 flex-1">
                          <TrackArtwork
                            coverUrl={tr.coverUrl}
                            provider={tr.provider}
                            title={tr.title}
                            sizeClass="w-9 h-9 rounded-lg"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-[#F8FAFC] truncate">{tr.title}</p>
                            <p className="text-[11px] text-[#A1A1B5] truncate">
                              {getProviderLabel(tr.provider)} · {tr.requestedByName}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleReplayTrack(tr.id, !currentTrack)}
                          title={!currentTrack ? 'Yeniden Çal' : 'Sıraya Ekle'}
                          className="h-8 px-2.5 rounded-lg bg-[#19192A] hover:bg-[#7C3AED] border border-[#29293D] text-[#F8FAFC] text-[11px] font-medium inline-flex items-center gap-1 transition-colors shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{!currentTrack ? 'Çal' : 'Ekle'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#29293D] bg-[#10111B] p-4 text-center text-xs text-[#A1A1B5]">
                    Bu odada henüz tamamlanan parça yok.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compact Mini Now-Playing Dock Bar (shown on Katılımcılar/Oyunlar/Tahta/Pomodoro tabs while music continues) */}
      {!isExpanded && currentTrack && (
        <div className="mt-2 rounded-2xl border border-[#29293D] bg-[#151522] px-3.5 py-2.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExpand}
            className="min-w-0 flex items-center gap-2.5 text-left group flex-1"
          >
            <TrackArtwork
              coverUrl={currentTrack.coverUrl}
              provider={currentTrack.provider}
              title={currentTrack.title}
              sizeClass="w-9 h-9 rounded-lg"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#F8FAFC] truncate group-hover:text-[#C084FC] transition-colors">
                {currentTrack.title}
              </p>
              <p className="text-[11px] text-[#A1A1B5] truncate tabular-nums">
                <span className={getProviderColorClass(provider)}>{getProviderLabel(provider)}</span>
                {' · '}
                <span>{musicState.isPlaying ? 'Çalıyor' : 'Duraklatıldı'}</span>
                {durationSec > 0 ? ` · ${formatMusicDuration(currentSec)} / ${formatMusicDuration(durationSec)}` : ''}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setLocalMuted((m) => !m)}
              title={effectiveVolume === 0 ? 'Müziği Aç' : 'Müziği Sessize Al'}
              className="h-8 w-8 rounded-lg border border-[#29293D] bg-[#10111B] hover:bg-[#19192A] text-[#A1A1B5] hover:text-[#F8FAFC] inline-flex items-center justify-center transition-colors"
            >
              {effectiveVolume === 0 ? <VolumeX className="w-3.5 h-3.5 text-[#EF4444]" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleTogglePlayPause()}
              title={musicState.isPlaying ? 'Duraklat' : 'Oynat'}
              className="h-8 w-8 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white inline-flex items-center justify-center transition-colors"
            >
              {musicState.isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleNextTrack()}
              title="Sonraki Parça"
              className="h-8 w-8 rounded-lg border border-[#29293D] bg-[#10111B] hover:bg-[#19192A] text-[#F8FAFC] inline-flex items-center justify-center transition-colors"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onExpand}
              className="h-8 px-2.5 rounded-lg border border-[#29293D] bg-[#10111B] hover:bg-[#19192A] text-xs font-medium text-[#C084FC] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <span className="hidden sm:inline">Müzik</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
