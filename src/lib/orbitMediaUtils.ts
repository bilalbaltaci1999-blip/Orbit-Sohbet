import { useCallback, useEffect, useRef, useState } from 'react';

const MAX_IMAGE_DATA_URL_LENGTH = 240000;
const MAX_AVATAR_ANIMATED_DATA_URL_LENGTH = 175000;
const MAX_BANNER_ANIMATED_DATA_URL_LENGTH = 215000;
const MAX_WALLPAPER_DATA_URL_LENGTH = 200000;
const MAX_VOICE_DATA_URL_LENGTH = 270000;
const MAX_VOICE_SECONDS = 60;
const WAVEFORM_BAR_COUNT = 28;

export interface AnimatedImageDetectionResult {
  animated: boolean;
  format: 'gif' | 'webp' | 'static';
}

export function detectAnimatedImageBytes(bytes: Uint8Array): AnimatedImageDetectionResult {
  if (bytes.length < 16) return { animated: false, format: 'static' };

  // Check GIF87a / GIF89a
  const isGifHeader =
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61;

  if (isGifHeader) {
    let offset = 6;
    if (offset + 7 > bytes.length) return { animated: false, format: 'gif' };
    const packed = bytes[offset + 4];
    offset += 7;
    if ((packed & 0x80) !== 0) {
      const gctSize = 3 * (1 << ((packed & 0x07) + 1));
      offset += gctSize;
    }

    let frameCount = 0;
    while (offset < bytes.length) {
      const introducer = bytes[offset++];
      if (introducer === 0x3b) break; // Trailer
      if (introducer === 0x2c) {
        // Image Descriptor
        frameCount += 1;
        if (frameCount > 1) return { animated: true, format: 'gif' };
        if (offset + 9 > bytes.length) break;
        const imgPacked = bytes[offset + 8];
        offset += 9;
        if ((imgPacked & 0x80) !== 0) {
          offset += 3 * (1 << ((imgPacked & 0x07) + 1));
        }
        if (offset >= bytes.length) break;
        offset += 1; // LZW min code size
        while (offset < bytes.length) {
          const subLen = bytes[offset++];
          if (subLen === 0) break;
          offset += subLen;
        }
      } else if (introducer === 0x21) {
        // Extension block
        if (offset >= bytes.length) break;
        const label = bytes[offset++];
        if (label === 0xff && offset + 12 <= bytes.length) {
          const appLen = bytes[offset];
          if (appLen === 11) {
            const sig = String.fromCharCode(
              bytes[offset + 1],
              bytes[offset + 2],
              bytes[offset + 3],
              bytes[offset + 4],
              bytes[offset + 5],
              bytes[offset + 6],
              bytes[offset + 7],
              bytes[offset + 8]
            );
            if (sig === 'NETSCAPE' || sig === 'ANIMEXTS') {
              return { animated: true, format: 'gif' };
            }
          }
        }
        while (offset < bytes.length) {
          const subLen = bytes[offset++];
          if (subLen === 0) break;
          offset += subLen;
        }
      } else {
        break;
      }
    }
    return { animated: frameCount > 1, format: 'gif' };
  }

  // Check RIFF....WEBP
  const isWebpHeader =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;

  if (isWebpHeader) {
    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const fourcc = String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3]
      );
      const chunkSize =
        bytes[offset + 4] |
        (bytes[offset + 5] << 8) |
        (bytes[offset + 6] << 16) |
        (bytes[offset + 7] << 24);
      if (fourcc === 'ANIM' || fourcc === 'ANMF') {
        return { animated: true, format: 'webp' };
      }
      if (fourcc === 'VP8X' && offset + 9 <= bytes.length) {
        const flags = bytes[offset + 8];
        if ((flags & 0x02) !== 0) {
          return { animated: true, format: 'webp' };
        }
      }
      if (chunkSize <= 0) break;
      offset += 8 + chunkSize + (chunkSize & 1);
    }
    return { animated: false, format: 'webp' };
  }

  return { animated: false, format: 'static' };
}

export async function detectAnimatedImageFile(file: File): Promise<AnimatedImageDetectionResult> {
  if (file.type !== 'image/gif' && file.type !== 'image/webp') {
    return { animated: false, format: 'static' };
  }
  try {
    const buffer = await file.arrayBuffer();
    return detectAnimatedImageBytes(new Uint8Array(buffer));
  } catch {
    return { animated: file.type === 'image/gif', format: file.type === 'image/gif' ? 'gif' : 'webp' };
  }
}

export function isAnimatedImageDataUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:image/gif')) return true;
  if (/\.gif(\?|#|$)/i.test(trimmed)) return true;
  if (trimmed.startsWith('data:image/webp;base64,') && typeof atob === 'function') {
    try {
      const b64 = trimmed.slice('data:image/webp;base64,'.length, 'data:image/webp;base64,'.length + 96);
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      return detectAnimatedImageBytes(bytes).animated;
    } catch {
      return false;
    }
  }
  return false;
}

export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.readAsDataURL(file);
  });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Görsel yüklenemedi.'));
    img.src = src;
  });
}

export async function compressImageFileToDataUrl(
  file: File
): Promise<{ dataUrl: string; fileName: string; isAnimatedGif: boolean }> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  if (!allowed.includes(file.type)) {
    throw new Error('Desteklenen fotoğraf formatları: PNG, JPG, WEBP veya GIF.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Görsel boyutu 12 MB sınırını aşamaz.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  if (file.type === 'image/gif' && rawDataUrl.length <= MAX_IMAGE_DATA_URL_LENGTH) {
    return {
      dataUrl: rawDataUrl,
      fileName: file.name || 'animasyon.gif',
      isAnimatedGif: true,
    };
  }

  const img = await loadImageElement(rawDataUrl);
  const maxDimension = 1080;
  let width = img.naturalWidth || 800;
  let height = img.naturalHeight || 600;
  if (width > maxDimension || height > maxDimension) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Görsel işleme tuvali başlatılamadı.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  const mime = canvas.toDataURL('image/webp').startsWith('data:image/webp')
    ? 'image/webp'
    : 'image/jpeg';

  let quality = 0.84;
  let encoded = canvas.toDataURL(mime, quality);
  while (encoded.length > MAX_IMAGE_DATA_URL_LENGTH && quality > 0.45) {
    quality -= 0.1;
    encoded = canvas.toDataURL(mime, quality);
  }

  if (encoded.length > MAX_IMAGE_DATA_URL_LENGTH) {
    // Final downscale pass if very dense photo
    const scale = 0.7;
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    encoded = canvas.toDataURL(mime, 0.72);
  }

  if (encoded.length > MAX_IMAGE_DATA_URL_LENGTH) {
    throw new Error('Görsel sıkıştırıldıktan sonra bile boyut sınırını aşıyor.');
  }

  return {
    dataUrl: encoded,
    fileName: file.name || 'fotograf.webp',
    isAnimatedGif: false,
  };
}

export interface ImageCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export function computeCropRect(
  naturalWidth: number,
  naturalHeight: number,
  targetAspectRatio: number,
  zoom: number,
  offsetXRatio: number,
  offsetYRatio: number
): ImageCropRect {
  const safeZoom = Math.max(1, Math.min(4, zoom));
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const srcRatio = safeW / safeH;

  let baseW = safeW;
  let baseH = safeH;
  if (srcRatio > targetAspectRatio) {
    baseW = safeH * targetAspectRatio;
  } else {
    baseH = safeW / targetAspectRatio;
  }

  const sw = Math.max(1, baseW / safeZoom);
  const sh = Math.max(1, baseH / safeZoom);
  const maxPanX = Math.max(0, (safeW - sw) / 2);
  const maxPanY = Math.max(0, (safeH - sh) / 2);

  const clampedXRatio = Math.max(-1, Math.min(1, offsetXRatio));
  const clampedYRatio = Math.max(-1, Math.min(1, offsetYRatio));

  const sx = Math.max(0, Math.min(safeW - sw, (safeW - sw) / 2 - clampedXRatio * maxPanX));
  const sy = Math.max(0, Math.min(safeH - sh, (safeH - sh) / 2 - clampedYRatio * maxPanY));

  return {
    sx: Math.round(sx),
    sy: Math.round(sy),
    sw: Math.max(1, Math.round(sw)),
    sh: Math.max(1, Math.round(sh)),
  };
}

export async function renderCroppedDataUrlFromSource(
  rawDataUrl: string,
  cropRect: ImageCropRect,
  targetWidth: number,
  targetHeight: number,
  maxChars: number
): Promise<string> {
  const img = await loadImageElement(rawDataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Görsel işleme tuvali başlatılamadı.');
  }
  ctx.drawImage(
    img,
    cropRect.sx,
    cropRect.sy,
    cropRect.sw,
    cropRect.sh,
    0,
    0,
    targetWidth,
    targetHeight
  );

  const mime = canvas.toDataURL('image/webp').startsWith('data:image/webp')
    ? 'image/webp'
    : 'image/jpeg';

  let quality = 0.88;
  let encoded = canvas.toDataURL(mime, quality);
  while (encoded.length > maxChars && quality > 0.42) {
    quality -= 0.08;
    encoded = canvas.toDataURL(mime, quality);
  }

  if (encoded.length > maxChars) {
    canvas.width = Math.max(64, Math.round(targetWidth * 0.72));
    canvas.height = Math.max(64, Math.round(targetHeight * 0.72));
    ctx.drawImage(
      img,
      cropRect.sx,
      cropRect.sy,
      cropRect.sw,
      cropRect.sh,
      0,
      0,
      canvas.width,
      canvas.height
    );
    encoded = canvas.toDataURL(mime, 0.72);
  }

  if (encoded.length > maxChars) {
    throw new Error('Görsel sıkıştırıldıktan sonra bile boyut sınırını aşıyor.');
  }

  return encoded;
}

async function compressCoverCropToDataUrl(
  file: File,
  targetWidth: number,
  targetHeight: number,
  maxChars: number,
  animatedMaxChars: number,
  isAvatar: boolean
): Promise<string> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  if (!allowed.includes(file.type)) {
    throw new Error('Desteklenen görsel formatları: PNG, JPG, WEBP veya GIF.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Görsel boyutu 12 MB sınırını aşamaz.');
  }

  const animCheck = await detectAnimatedImageFile(file);
  const rawDataUrl = await readFileAsDataUrl(file);

  if (animCheck.animated) {
    if (rawDataUrl.length <= animatedMaxChars) {
      return rawDataUrl;
    }
    const maxKb = Math.round((animatedMaxChars * 0.75) / 1024);
    throw new Error(
      isAvatar
        ? `Hareketli GIF/WEBP profil fotoğrafı ${maxKb} KB sınırını aşıyor. Animasyonun bozulmaması için daha küçük boyutlu bir dosya seçin.`
        : `Hareketli kapak görseli ${maxKb} KB sınırını aşıyor. Daha küçük boyutlu bir dosya seçin.`
    );
  }

  const img = await loadImageElement(rawDataUrl);
  const srcW = img.naturalWidth || targetWidth;
  const srcH = img.naturalHeight || targetHeight;
  const cropRect = computeCropRect(srcW, srcH, targetWidth / targetHeight, 1, 0, 0);
  return renderCroppedDataUrlFromSource(rawDataUrl, cropRect, targetWidth, targetHeight, maxChars);
}

export async function compressAvatarFileToDataUrl(file: File): Promise<string> {
  return compressCoverCropToDataUrl(
    file,
    256,
    256,
    130000,
    MAX_AVATAR_ANIMATED_DATA_URL_LENGTH,
    true
  );
}

export async function compressBannerFileToDataUrl(file: File): Promise<string> {
  return compressCoverCropToDataUrl(
    file,
    720,
    225,
    185000,
    MAX_BANNER_ANIMATED_DATA_URL_LENGTH,
    false
  );
}

export async function compressWallpaperFileToDataUrl(file: File): Promise<string> {
  return compressCoverCropToDataUrl(
    file,
    1280,
    720,
    MAX_WALLPAPER_DATA_URL_LENGTH,
    MAX_WALLPAPER_DATA_URL_LENGTH,
    false
  );
}

export interface ExportedVoiceNote {
  dataUrl: string;
  durationSec: number;
  waveform: number[];
  fileName: string;
}

function normalizeWaveformSamples(samples: number[]): number[] {
  if (samples.length === 0) {
    return Array.from({ length: WAVEFORM_BAR_COUNT }, (_, idx) =>
      Math.round(24 + ((idx * 17) % 45))
    );
  }
  const result: number[] = [];
  for (let i = 0; i < WAVEFORM_BAR_COUNT; i += 1) {
    const startIdx = Math.floor((i / WAVEFORM_BAR_COUNT) * samples.length);
    const endIdx = Math.max(
      startIdx + 1,
      Math.floor(((i + 1) / WAVEFORM_BAR_COUNT) * samples.length)
    );
    let sum = 0;
    let count = 0;
    for (let j = startIdx; j < endIdx && j < samples.length; j += 1) {
      sum += samples[j];
      count += 1;
    }
    const avg = count > 0 ? sum / count : 24;
    result.push(Math.max(12, Math.min(100, Math.round(avg))));
  }
  return result;
}

export type VoiceRecorderErrorReason =
  | 'unsupported'
  | 'permission_denied'
  | 'not_found'
  | 'error';

export async function getMicrophonePermissionStatus(): Promise<
  'granted' | 'denied' | 'prompt' | 'unknown' | 'unsupported'
> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === 'undefined'
  ) {
    return 'unsupported';
  }
  try {
    if (navigator.permissions?.query) {
      const status = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      if (
        status.state === 'granted' ||
        status.state === 'denied' ||
        status.state === 'prompt'
      ) {
        return status.state;
      }
    }
  } catch {
    // Some browsers do not support permissions.query({ name: 'microphone' })
  }
  return 'unknown';
}

export function useVoiceMessageRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [liveBars, setLiveBars] = useState<number[]>(() =>
    Array.from({ length: WAVEFORM_BAR_COUNT }, () => 18)
  );
  const [error, setError] = useState<string | null>(null);
  const [errorReason, setErrorReason] = useState<VoiceRecorderErrorReason | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const samplesRef = useRef<number[]>([]);
  const startedAtRef = useRef<number>(0);
  const cancelledRef = useRef(false);
  const resolveStopRef = useRef<((value: ExportedVoiceNote | null) => void) | null>(null);

  const cleanupResources = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    recorderRef.current = null;
    setIsRecording(false);
  }, []);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupResources();
    };
  }, [cleanupResources]);

  const startRecording = useCallback(async () => {
    setError(null);
    setErrorReason(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorReason('unsupported');
      setError('Tarayıcınız sesli mesaj kaydını desteklemiyor.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      cancelledRef.current = false;
      chunksRef.current = [];
      samplesRef.current = [];
      setDurationSec(0);

      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
      ];
      const supportedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime, audioBitsPerSecond: 24000 })
        : new MediaRecorder(stream);

      recorderRef.current = recorder;

      // Setup real-time analyser for visual waveform
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const tickWave = () => {
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i += 1) {
            sum += dataArray[i];
          }
          const avg = dataArray.length > 0 ? sum / dataArray.length : 0;
          const level = Math.max(12, Math.min(100, Math.round((avg / 140) * 100)));
          samplesRef.current.push(level);
          setLiveBars((prev) => [...prev.slice(1), level]);
          rafRef.current = requestAnimationFrame(tickWave);
        };
        rafRef.current = requestAnimationFrame(tickWave);
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const elapsed = Math.max(
          1,
          Math.min(MAX_VOICE_SECONDS, Math.round((Date.now() - startedAtRef.current) / 1000))
        );
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const finalWave = normalizeWaveformSamples(samplesRef.current);
        cleanupResources();

        if (cancelledRef.current || blob.size === 0) {
          resolveStopRef.current?.(null);
          resolveStopRef.current = null;
          return;
        }

        try {
          const dataUrl = await readFileAsDataUrl(blob);
          if (dataUrl.length > MAX_VOICE_DATA_URL_LENGTH) {
            setError('Ses kaydı 60 saniye / boyut sınırını aştı. Daha kısa bir kayıt deneyin.');
            resolveStopRef.current?.(null);
          } else {
            resolveStopRef.current?.({
              dataUrl,
              durationSec: elapsed,
              waveform: finalWave,
              fileName: `sesli-mesaj-${elapsed}sn.webm`,
            });
          }
        } catch {
          setError('Ses kaydı işlenemedi.');
          resolveStopRef.current?.(null);
        } finally {
          resolveStopRef.current = null;
        }
      };

      startedAtRef.current = Date.now();
      recorder.start(250);
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setDurationSec(secs);
        if (secs >= MAX_VOICE_SECONDS && recorderRef.current?.state === 'recording') {
          recorderRef.current.stop();
        }
      }, 250);

      return true;
    } catch (err) {
      cleanupResources();
      const errName =
        typeof err === 'object' && err !== null && 'name' in err
          ? String((err as { name?: unknown }).name || '')
          : '';
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setErrorReason('not_found');
        setError('Mikrofon cihazı bulunamadı. Lütfen bir mikrofon bağlayıp tekrar deneyin.');
      } else {
        setErrorReason('permission_denied');
        setError('Mikrofon izni alınamadı. Tarayıcı adres çubuğundan mikrofon izni verin.');
      }
      return false;
    }
  }, [cleanupResources]);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      cleanupResources();
      resolveStopRef.current?.(null);
      resolveStopRef.current = null;
    }
  }, [cleanupResources]);

  const stopAndExport = useCallback((): Promise<ExportedVoiceNote | null> => {
    return new Promise((resolve) => {
      if (!recorderRef.current || recorderRef.current.state === 'inactive') {
        cleanupResources();
        resolve(null);
        return;
      }
      cancelledRef.current = false;
      resolveStopRef.current = resolve;
      recorderRef.current.stop();
    });
  }, [cleanupResources]);

  return {
    isRecording,
    durationSec,
    maxSeconds: MAX_VOICE_SECONDS,
    liveBars,
    error,
    errorReason,
    clearError: () => {
      setError(null);
      setErrorReason(null);
    },
    startRecording,
    cancelRecording,
    stopAndExport,
  };
}
