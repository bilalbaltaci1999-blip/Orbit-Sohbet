import React, { useEffect, useRef, useState } from 'react';
import { Check, Crop, Monitor, RotateCcw, Smartphone, ZoomIn, ZoomOut } from 'lucide-react';
import { Button, Modal } from '../../design-system';
import {
  computeCropRect,
  renderCroppedDataUrlFromSource,
} from '../../lib/orbitMediaUtils';

export interface ImageCropModalProps {
  open: boolean;
  mode: 'avatar' | 'banner';
  sourceDataUrl: string | null;
  title?: string;
  onClose: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

export function ImageCropModal({
  open,
  mode,
  sourceDataUrl,
  title,
  onClose,
  onConfirm,
}: ImageCropModalProps) {
  const aspectRatio = mode === 'avatar' ? 1 : 720 / 225;
  const targetWidth = mode === 'avatar' ? 256 : 720;
  const targetHeight = mode === 'avatar' ? 256 : 225;
  const maxChars = mode === 'avatar' ? 130000 : 185000;

  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0); // -1..1
  const [offsetY, setOffsetY] = useState(0); // -1..1
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dragStartRef = useRef<{
    x: number;
    y: number;
    startOx: number;
    startOy: number;
  } | null>(null);

  useEffect(() => {
    if (!open || !sourceDataUrl) return;
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setError(null);
    const img = new Image();
    img.onload = () => {
      setNaturalSize({
        w: img.naturalWidth || 800,
        h: img.naturalHeight || 600,
      });
    };
    img.src = sourceDataUrl;
  }, [open, sourceDataUrl]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startOx: offsetX,
      startOy: offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const sensitivity = 0.008;
    setOffsetX(Math.max(-1, Math.min(1, dragStartRef.current.startOx + dx * sensitivity)));
    setOffsetY(Math.max(-1, Math.min(1, dragStartRef.current.startOy + dy * sensitivity)));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current) {
      dragStartRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleConfirm = async () => {
    if (!sourceDataUrl) return;
    setSaving(true);
    setError(null);
    try {
      const rect = computeCropRect(
        naturalSize.w,
        naturalSize.h,
        aspectRatio,
        zoom,
        offsetX,
        offsetY
      );
      const encoded = await renderCroppedDataUrlFromSource(
        sourceDataUrl,
        rect,
        targetWidth,
        targetHeight,
        maxChars
      );
      onConfirm(encoded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Görsel kırpılamadı.');
    } finally {
      setSaving(false);
    }
  };

  const imgTransformStyle: React.CSSProperties = {
    transform: `translate(${offsetX * 28}%, ${offsetY * 28}%) scale(${zoom})`,
    transformOrigin: 'center center',
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        title ||
        (mode === 'avatar' ? 'Profil Fotoğrafını Kırp ve Hizala' : 'Kapak Fotoğrafını Kırp ve Hizala')
      }
      description="Görseli sürükleyerek konumlandırın ve yakınlaştırma seviyesini ayarlayın."
      size="lg"
    >
      <div className="space-y-4">
        {/* Interactive Crop Stage */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative mx-auto overflow-hidden border border-[var(--orb-border-subtle)] bg-black/75 select-none touch-none cursor-grab active:cursor-grabbing ${
            mode === 'avatar'
              ? 'w-56 h-56 rounded-full ring-2 ring-[var(--orb-accent)]'
              : 'w-full aspect-[16/5] rounded-[var(--orb-radius-lg)]'
          }`}
        >
          {sourceDataUrl && (
            <img
              src={sourceDataUrl}
              alt="Kırpma önizleme"
              draggable={false}
              style={imgTransformStyle}
              className="w-full h-full object-cover pointer-events-none select-none transition-transform duration-75"
            />
          )}
          <div className="pointer-events-none absolute inset-0 border border-white/25" />
          <div className="pointer-events-none absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-semibold text-white inline-flex items-center gap-1">
            <Crop className="w-3 h-3" />
            Sürükle
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-3 px-2 py-2 rounded-[var(--orb-radius-md)] orbit-surface">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
            className="p-1.5 rounded hover:bg-[var(--orb-bg-hover)] text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
            aria-label="Uzaklaştır"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <input
            type="range"
            min={1}
            max={3.5}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label="Yakınlaştırma"
            className="flex-1 accent-[var(--orb-accent)] cursor-pointer"
          />
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))))}
            className="p-1.5 rounded hover:bg-[var(--orb-bg-hover)] text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
            aria-label="Yakınlaştır"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono text-[var(--orb-text-muted)] w-10 text-right tabular-nums">
            {zoom.toFixed(1)}x
          </span>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={RotateCcw}
            onClick={() => {
              setZoom(1);
              setOffsetX(0);
              setOffsetY(0);
            }}
          >
            Sıfırla
          </Button>
        </div>

        {/* Desktop & Mobile Live Card Previews for Cover Banner (#27) */}
        {mode === 'banner' && sourceDataUrl && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-[var(--orb-radius-md)] orbit-surface p-2.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--orb-text-muted)]">
                <Monitor className="w-3.5 h-3.5" />
                Masaüstü Kart Önizlemesi
              </div>
              <div className="h-14 rounded overflow-hidden relative bg-black/40 border border-[var(--orb-border-subtle)]">
                <img
                  src={sourceDataUrl}
                  alt="Masaüstü kapak önizlemesi"
                  style={imgTransformStyle}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="rounded-[var(--orb-radius-md)] orbit-surface p-2.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--orb-text-muted)]">
                <Smartphone className="w-3.5 h-3.5" />
                Mobil Profil Önizlemesi
              </div>
              <div className="h-14 w-3/4 mx-auto rounded overflow-hidden relative bg-black/40 border border-[var(--orb-border-subtle)]">
                <img
                  src={sourceDataUrl}
                  alt="Mobil kapak önizlemesi"
                  style={imgTransformStyle}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        )}

        {error && (
          <p className="text-xs font-medium text-[var(--orb-danger-text)] bg-[var(--orb-danger-soft)] px-3 py-2 rounded-[var(--orb-radius-md)]">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--orb-divider)]">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Vazgeç
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={Check}
            loading={saving}
            onClick={() => void handleConfirm()}
          >
            Kırpmayı Uygula
          </Button>
        </div>
      </div>
    </Modal>
  );
}
