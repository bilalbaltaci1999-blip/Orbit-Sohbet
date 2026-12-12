import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Phone,
  PhoneOff,
  RefreshCw,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  Wifi,
} from 'lucide-react';
import { OrbitAvatar } from './OrbitBrand';
import type { DirectCallPhase } from '../lib/useDirectCallRtc';
import type { OrbitDmCallDoc } from '../lib/orbitRtcSignaling';
import type { VoiceDeviceOption } from '../lib/useVoiceAudio';

interface DirectCallModalProps {
  currentUid: string;
  incomingCall: OrbitDmCallDoc | null;
  activeCall: OrbitDmCallDoc | null;
  phase: DirectCallPhase;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMuted: boolean;
  isCameraEnabled: boolean;
  isScreenSharing: boolean;
  facingMode: 'user' | 'environment';
  mediaError: string | null;
  durationSec: number;
  iceState: RTCIceConnectionState;
  hasTurnServer: boolean;
  minimized: boolean;
  outputDevices: VoiceDeviceOption[];
  selectedOutputDeviceId?: string;
  outputVolume: number;
  onChangeOutputDevice?: (deviceId: string) => void;
  onSetMinimized: (minimized: boolean) => void;
  onClearError: () => void;
  onAcceptCall: (call: OrbitDmCallDoc, mode?: 'voice' | 'video') => void;
  onRejectCall: (callId: string) => void;
  onEndCall: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onFlipCamera: () => void;
  onReconnect: () => void;
}

function formatCallDuration(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const DirectCallModal: React.FC<DirectCallModalProps> = ({
  currentUid,
  incomingCall,
  activeCall,
  phase,
  localStream,
  remoteStream,
  isMuted,
  isCameraEnabled,
  isScreenSharing,
  facingMode,
  mediaError,
  durationSec,
  iceState,
  hasTurnServer,
  minimized,
  outputDevices,
  selectedOutputDeviceId,
  outputVolume,
  onChangeOutputDevice,
  onSetMinimized,
  onClearError,
  onAcceptCall,
  onRejectCall,
  onEndCall,
  onToggleMute,
  onToggleCamera,
  onToggleScreenShare,
  onFlipCamera,
  onReconnect,
}) => {
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const [speakerMenuOpen, setSpeakerMenuOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const supportsSetSinkId = useMemo(() => {
    if (typeof document === 'undefined') return false;
    const proto = HTMLMediaElement.prototype as HTMLMediaElement & { setSinkId?: unknown };
    return typeof proto.setSinkId === 'function';
  }, []);

  // Attach remote stream to always-mounted audio element so minimizing never cuts audio
  useEffect(() => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl) return;
    if (remoteStream) {
      audioEl.srcObject = remoteStream;
      audioEl.volume = Math.max(0, Math.min(1, outputVolume / 100));
      void audioEl.play().catch(() => undefined);
    } else {
      audioEl.srcObject = null;
    }
  }, [outputVolume, remoteStream]);

  // Apply selected audio output sink when supported
  useEffect(() => {
    const audioEl = remoteAudioRef.current as (HTMLAudioElement & {
      setSinkId?: (id: string) => Promise<void>;
    }) | null;
    if (!audioEl || !selectedOutputDeviceId || typeof audioEl.setSinkId !== 'function') return;
    void audioEl.setSinkId(selectedOutputDeviceId).catch(() => undefined);
  }, [selectedOutputDeviceId, remoteStream]);

  // Attach remote video stream
  useEffect(() => {
    const videoEl = remoteVideoRef.current;
    if (!videoEl) return;
    if (remoteStream) {
      videoEl.srcObject = remoteStream;
      void videoEl.play().catch(() => undefined);
    } else {
      videoEl.srcObject = null;
    }
  }, [remoteStream, minimized, isExpanded]);

  // Attach local video / screen share preview
  useEffect(() => {
    const videoEl = localVideoRef.current;
    if (!videoEl) return;
    if (localStream && (isCameraEnabled || isScreenSharing)) {
      videoEl.srcObject = localStream;
      void videoEl.play().catch(() => undefined);
    } else {
      videoEl.srcObject = null;
    }
  }, [isCameraEnabled, isScreenSharing, localStream, minimized, isExpanded]);

  const callToShow = activeCall || incomingCall;
  if (!callToShow && phase === 'idle') {
    return <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />;
  }

  const isCaller = callToShow ? callToShow.callerUid === currentUid : false;
  const peerName = callToShow ? (isCaller ? callToShow.calleeName : callToShow.callerName) : 'Kullanıcı';
  const peerAvatarId = callToShow ? (isCaller ? callToShow.calleeAvatarId : callToShow.callerAvatarId) : 'eclipse';
  const peerCustomAvatarUrl = callToShow
    ? isCaller
      ? callToShow.calleeCustomAvatarUrl
      : callToShow.callerCustomAvatarUrl
    : undefined;

  const remoteMuted = callToShow ? (isCaller ? callToShow.calleeMuted : callToShow.callerMuted) : false;
  const remoteVideoEnabled = callToShow
    ? isCaller
      ? callToShow.calleeVideoEnabled
      : callToShow.callerVideoEnabled
    : false;

  const hasRemoteVideoTrack =
    Boolean(remoteVideoEnabled) &&
    Boolean(remoteStream && remoteStream.getVideoTracks().some((t) => t.readyState === 'live'));
  const showVideoStage = hasRemoteVideoTrack || isCameraEnabled || isScreenSharing;

  const statusText = (() => {
    if (incomingCall && !activeCall) {
      return incomingCall.mode === 'video' ? 'Gelen Görüntülü Arama...' : 'Gelen Sesli Arama...';
    }
    if (phase === 'outgoing_ringing') return 'Aranıyor · Çalıyor...';
    if (phase === 'connecting') return 'WebRTC Bağlantısı Kuruluyor...';
    if (phase === 'reconnecting') return 'Yeniden Bağlanılıyor...';
    if (phase === 'connected') return `Bağlı · ${formatCallDuration(durationSec)}`;
    return 'Hazırlanıyor...';
  })();

  const qualityBadge = (() => {
    if (iceState === 'connected' || iceState === 'completed') {
      return {
        label: hasTurnServer ? 'HD · Relay Aktif' : 'HD · P2P',
        cls: 'text-emerald-300 border-emerald-400/25 bg-emerald-500/12',
      };
    }
    if (iceState === 'checking' || phase === 'connecting') {
      return {
        label: 'Bağlanıyor',
        cls: 'text-amber-200 border-amber-400/25 bg-amber-500/12',
      };
    }
    if (iceState === 'disconnected' || iceState === 'failed' || phase === 'reconnecting') {
      return {
        label: 'Ağ Zayıf',
        cls: 'text-rose-200 border-rose-400/30 bg-rose-500/15',
      };
    }
    return {
      label: 'Bekleniyor',
      cls: 'text-white/70 border-white/15 bg-white/8',
    };
  })();

  // Always keep hidden audio mounted so audio persists in minimized mode
  if (activeCall && minimized) {
    return (
      <>
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
        <div
          className="fixed bottom-4 right-4 z-[90] flex items-center gap-3 rounded-2xl border border-emerald-400/25 bg-[#10121a]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-xl"
          role="region"
          aria-label="Aktif Arama Kontrol Çubuğu"
        >
          <OrbitAvatar avatarId={peerAvatarId} customUrl={peerCustomAvatarUrl} displayName={peerName} size="sm" />
          <div className="min-w-0 pr-1">
            <p className="truncate text-xs font-semibold text-white">{peerName}</p>
            <p className="text-[11px] font-medium text-emerald-300">{statusText}</p>
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Mikrofonu Aç' : 'Mikrofonu Kapat'}
            className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
              isMuted
                ? 'border-rose-400/40 bg-rose-500/20 text-rose-200'
                : 'border-white/15 bg-white/8 text-white hover:bg-white/15'
            }`}
          >
            {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => onSetMinimized(false)}
            aria-label="Arama Penceresini Büyüt"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-white transition hover:bg-white/15"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onEndCall}
            aria-label="Aramayı Sonlandır"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500 text-white transition hover:bg-rose-400"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      <div
        className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label={incomingCall && !activeCall ? 'Gelen Arama' : 'Sesli ve Görüntülü Arama'}
      >
        <div
          className={`relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0c0e14] shadow-2xl transition-all ${
            isExpanded ? 'max-w-5xl' : 'max-w-3xl'
          }`}
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white sm:text-base">{peerName}</p>
                <p className="text-xs text-white/65">{statusText}</p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${qualityBadge.cls}`}
              >
                <Wifi className="h-3 w-3" />
                {qualityBadge.label}
              </span>
            </div>
            {activeCall ? (
              <div className="flex items-center gap-1.5 shrink-0">
                {showVideoStage ? (
                  <button
                    type="button"
                    onClick={() => setIsExpanded((v) => !v)}
                    aria-label={isExpanded ? 'Görünümü Normalleştir' : 'Görünümü Büyüt'}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/80 transition hover:bg-white/12 hover:text-white"
                    title={isExpanded ? 'Küçült' : 'Tam Boyut'}
                  >
                    {isExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => onSetMinimized(true)}
                  aria-label="Aramayı Küçült"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/80 transition hover:bg-white/12 hover:text-white"
                >
                  <Minimize2 className="h-4 w-4" />
                </button>
              </div>
            ) : null}
          </div>

          {/* Media Stage */}
          <div className="relative flex min-h-[280px] flex-1 flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#131722] to-[#0a0c11] p-4 sm:min-h-[380px]">
            {mediaError ? (
              <div className="absolute left-4 right-4 top-4 z-20 flex items-center justify-between gap-3 rounded-2xl border border-rose-400/35 bg-rose-950/85 px-4 py-2.5 text-xs text-rose-100 backdrop-blur-md">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
                  <span>{mediaError}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {activeCall ? (
                    <button
                      type="button"
                      onClick={onReconnect}
                      className="rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25"
                    >
                      Yeniden Bağlan
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={onClearError}
                    className="rounded-lg px-2 py-1 text-[11px] text-rose-200 hover:bg-white/10"
                  >
                    Kapat
                  </button>
                </div>
              </div>
            ) : null}

            {showVideoStage && activeCall ? (
              <div className="relative h-full min-h-[260px] w-full overflow-hidden rounded-2xl border border-white/10 bg-black sm:min-h-[360px]">
                {hasRemoteVideoTrack ? (
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    playsInline
                    className={`h-full w-full ${
                      isExpanded ? 'max-h-[75dvh] object-contain' : 'max-h-[60dvh] object-contain sm:object-cover'
                    }`}
                  />
                ) : (
                  <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 p-6 sm:min-h-[360px]">
                    <OrbitAvatar
                      avatarId={peerAvatarId}
                      customUrl={peerCustomAvatarUrl}
                      displayName={peerName}
                      size="lg"
                    />
                    <p className="text-sm font-medium text-white/80">
                      {isScreenSharing
                        ? 'Ekranını paylaşıyorsun'
                        : `${peerName} kamerasını kapattı`}
                    </p>
                  </div>
                )}

                {remoteMuted ? (
                  <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-xl bg-black/70 px-2.5 py-1 text-xs font-medium text-rose-200 backdrop-blur-md">
                    <MicOff className="h-3.5 w-3.5" />
                    Mikrofonu kapalı
                  </div>
                ) : null}

                {isCameraEnabled || isScreenSharing ? (
                  <div className="absolute bottom-3 right-3 h-28 w-24 overflow-hidden rounded-2xl border border-white/25 bg-black shadow-xl sm:h-36 sm:w-52">
                    <video
                      ref={localVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className={`h-full w-full ${
                        isScreenSharing
                          ? 'object-contain bg-black'
                          : `object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`
                      }`}
                    />
                    {isScreenSharing ? (
                      <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-md bg-emerald-500/85 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
                        <MonitorUp className="h-3 w-3" />
                        Ekran Paylaşımı
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-4 py-8 text-center">
                <div className="relative">
                  {phase === 'incoming_ringing' || phase === 'outgoing_ringing' || (!activeCall && incomingCall) ? (
                    <span className="absolute -inset-3 animate-ping rounded-full bg-indigo-500/25" />
                  ) : null}
                  <OrbitAvatar
                    avatarId={peerAvatarId}
                    customUrl={peerCustomAvatarUrl}
                    displayName={peerName}
                    size="xl"
                  />
                </div>
                <div className="space-y-1">
                  <h3 className="text-xl font-bold text-white">{peerName}</h3>
                  <p className="text-sm text-white/65">{statusText}</p>
                </div>
                {remoteMuted && activeCall ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/25 bg-rose-500/15 px-3 py-1 text-xs text-rose-200">
                    <MicOff className="h-3.5 w-3.5" />
                    {peerName} mikrofonunu kapattı
                  </span>
                ) : null}
              </div>
            )}
          </div>

          {/* Action Controls Bar */}
          <div className="relative border-t border-white/10 bg-[#0b0d13] px-4 py-4 sm:px-6">
            {incomingCall && !activeCall ? (
              <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => onRejectCall(incomingCall.id)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-rose-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-400"
                >
                  <PhoneOff className="h-4 w-4" />
                  Reddet
                </button>
                <button
                  type="button"
                  onClick={() => onAcceptCall(incomingCall, 'voice')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-400"
                >
                  <Phone className="h-4 w-4" />
                  Sesli Yanıtla
                </button>
                {incomingCall.mode === 'video' ? (
                  <button
                    type="button"
                    onClick={() => onAcceptCall(incomingCall, 'video')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-indigo-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400"
                  >
                    <Video className="h-4 w-4" />
                    Görüntülü Yanıtla
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5">
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={isMuted ? 'Mikrofonu Aç' : 'Mikrofonu Kapat'}
                  className={`flex h-12 min-w-[48px] items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-medium transition ${
                    isMuted
                      ? 'border-rose-400/40 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                      : 'border-white/15 bg-white/8 text-white hover:bg-white/15'
                  }`}
                >
                  {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  <span className="hidden sm:inline">{isMuted ? 'Ses Aç' : 'Sustur'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleCamera}
                  aria-label={isCameraEnabled ? 'Kamerayı Kapat' : 'Kamerayı Aç'}
                  className={`flex h-12 min-w-[48px] items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-medium transition ${
                    isCameraEnabled
                      ? 'border-indigo-400/40 bg-indigo-500/25 text-indigo-100 hover:bg-indigo-500/35'
                      : 'border-white/15 bg-white/8 text-white hover:bg-white/15'
                  }`}
                >
                  {isCameraEnabled ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
                  <span className="hidden sm:inline">{isCameraEnabled ? 'Kamera Açık' : 'Kamera'}</span>
                </button>

                {isCameraEnabled && !isScreenSharing ? (
                  <button
                    type="button"
                    onClick={onFlipCamera}
                    aria-label="Ön/Arka Kamera Değiştir"
                    className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/8 text-white transition hover:bg-white/15"
                    title="Ön / Arka Kamera Geçişi"
                  >
                    <SwitchCamera className="h-5 w-5" />
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={onToggleScreenShare}
                  aria-label={isScreenSharing ? 'Ekran Paylaşımını Durdur' : 'Ekran Paylaş'}
                  className={`flex h-12 min-w-[48px] items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-medium transition ${
                    isScreenSharing
                      ? 'border-emerald-400/45 bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/35'
                      : 'border-white/15 bg-white/8 text-white hover:bg-white/15'
                  }`}
                >
                  <MonitorUp className="h-5 w-5" />
                  <span className="hidden sm:inline">
                    {isScreenSharing ? 'Paylaşımı Durdur' : 'Ekran Paylaş'}
                  </span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setSpeakerMenuOpen((v) => !v)}
                    aria-label="Ses Çıkışı / Hoparlör Seç"
                    className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/8 text-white transition hover:bg-white/15"
                    title="Ses Çıkış Cihazı"
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>

                  {speakerMenuOpen ? (
                    <div className="absolute bottom-14 right-0 z-30 w-64 rounded-2xl border border-white/15 bg-[#141722] p-2 shadow-2xl">
                      <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/50">
                        Ses Çıkış Cihazı
                      </p>
                      {!supportsSetSinkId ? (
                        <p className="px-2 py-1.5 text-xs text-white/70">
                          Bu tarayıcıda ses çıkışı cihazınızın sistem ses ayarlarından yönetilir.
                        </p>
                      ) : outputDevices.length === 0 ? (
                        <p className="px-2 py-1.5 text-xs text-white/70">Varsayılan Sistem Çıkışı</p>
                      ) : (
                        <div className="max-h-44 space-y-1 overflow-y-auto">
                          {outputDevices.map((dev) => {
                            const active = (selectedOutputDeviceId || 'default') === dev.deviceId;
                            return (
                              <button
                                key={dev.deviceId}
                                type="button"
                                onClick={() => {
                                  onChangeOutputDevice?.(dev.deviceId);
                                  setSpeakerMenuOpen(false);
                                }}
                                className={`w-full rounded-xl px-2.5 py-1.5 text-left text-xs transition ${
                                  active
                                    ? 'bg-indigo-500/25 font-semibold text-white'
                                    : 'text-white/75 hover:bg-white/10'
                                }`}
                              >
                                {dev.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>

                {phase === 'reconnecting' || iceState === 'disconnected' || iceState === 'failed' ? (
                  <button
                    type="button"
                    onClick={onReconnect}
                    aria-label="Bağlantıyı Yenile"
                    className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/15 text-amber-200 transition hover:bg-amber-500/25"
                    title="Yeniden Bağlan"
                  >
                    <RefreshCw className="h-5 w-5" />
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={onEndCall}
                  aria-label="Aramayı Sonlandır"
                  className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-rose-500 px-5 text-sm font-semibold text-white transition hover:bg-rose-400"
                >
                  <PhoneOff className="h-5 w-5" />
                  <span className="hidden sm:inline">Sonlandır</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};
