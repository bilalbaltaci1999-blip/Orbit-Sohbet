import { useCallback, useEffect, useRef, useState } from 'react';

export interface VoiceDeviceOption {
  deviceId: string;
  label: string;
}

export interface UseVoiceAudioOptions {
  active: boolean;
  inputDeviceId?: string;
  autoSensitivity: boolean;
  manualSensitivity: number;
  echoCancellation?: boolean;
  noiseSuppression?: boolean;
  autoGainControl?: boolean;
}

export function useVoiceAudio({
  active,
  inputDeviceId,
  autoSensitivity,
  manualSensitivity,
  echoCancellation = true,
  noiseSuppression = true,
  autoGainControl = true,
}: UseVoiceAudioOptions) {
  const [inputDevices, setInputDevices] = useState<VoiceDeviceOption[]>([]);
  const [outputDevices, setOutputDevices] = useState<VoiceDeviceOption[]>([]);
  const [videoDevices, setVideoDevices] = useState<VoiceDeviceOption[]>([]);
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const holdUntilRef = useRef<number>(0);

  const refreshDevices = useCallback(async () => {
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
        return;
      }
      const list = await navigator.mediaDevices.enumerateDevices();
      const inputs: VoiceDeviceOption[] = [];
      const outputs: VoiceDeviceOption[] = [];
      const videos: VoiceDeviceOption[] = [];

      list.forEach((d) => {
        if (d.kind === 'audioinput') {
          inputs.push({
            deviceId: d.deviceId,
            label: d.label || `Mikrofon ${inputs.length + 1}`,
          });
        } else if (d.kind === 'audiooutput') {
          outputs.push({
            deviceId: d.deviceId,
            label: d.label || `Hoparlör / Kulaklık ${outputs.length + 1}`,
          });
        } else if (d.kind === 'videoinput') {
          videos.push({
            deviceId: d.deviceId,
            label: d.label || `Kamera ${videos.length + 1}`,
          });
        }
      });
      setInputDevices(inputs);
      setOutputDevices(outputs);
      setVideoDevices(videos);
    } catch {
      // ignore enumeration errors on restricted browsers
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.addEventListener) {
      return;
    }
    const handleChange = () => {
      void refreshDevices();
    };
    navigator.mediaDevices.addEventListener('devicechange', handleChange);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', handleChange);
    };
  }, [refreshDevices]);

  useEffect(() => {
    if (!active) {
      setMicLevel(0);
      setIsSpeaking(false);
      setMicError(null);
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

    const startAudio = async () => {
      try {
        setMicError(null);
        const audioConstraints: MediaTrackConstraints = {
          echoCancellation,
          noiseSuppression,
          autoGainControl,
          ...(inputDeviceId ? { deviceId: { exact: inputDeviceId } } : {}),
        };
        stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        // Labels become populated after permission grant
        void refreshDevices();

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
          analyser.getByteTimeDomainData(buffer);
          let sumSq = 0;
          for (let i = 0; i < buffer.length; i += 1) {
            const normalized = (buffer[i] - 128) / 128;
            sumSq += normalized * normalized;
          }
          const rms = Math.sqrt(sumSq / buffer.length);
          const pct = Math.min(100, Math.round(rms * 280));
          setMicLevel(pct);

          const now = Date.now();
          if (pct >= threshold) {
            holdUntilRef.current = now + 450;
            setIsSpeaking(true);
          } else if (now > holdUntilRef.current) {
            setIsSpeaking(false);
          }
        }, 90);
      } catch (err) {
        if (cancelled) return;
        const name =
          typeof err === 'object' && err !== null && 'name' in err
            ? String((err as { name?: unknown }).name)
            : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setMicError(
            'Mikrofon izni verilmedi. Tarayıcı adres çubuğundan mikrofon erişimine izin ver.'
          );
        } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
          setMicError('Seçilen mikrofon cihazı bulunamadı veya kullanılamıyor.');
        } else {
          setMicError('Mikrofon başlatılamadı. Cihaz bağlantını kontrol et.');
        }
        setMicLevel(0);
        setIsSpeaking(false);
      }
    };

    void startAudio();

    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      if (audioCtx && audioCtx.state !== 'closed') {
        void audioCtx.close().catch(() => undefined);
      }
    };
  }, [
    active,
    inputDeviceId,
    autoSensitivity,
    manualSensitivity,
    echoCancellation,
    noiseSuppression,
    autoGainControl,
    refreshDevices,
  ]);

  return {
    micLevel,
    isSpeaking,
    inputDevices,
    outputDevices,
    videoDevices,
    micError,
    refreshDevices,
  };
}
