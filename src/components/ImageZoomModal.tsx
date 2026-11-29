import { useEffect, useRef, useState } from 'react';
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

interface ImageZoomModalProps {
  src: string;
  alt?: string;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 5;

function clamp(val: number, min: number, max: number) {
  return Math.min(max, Math.max(min, val));
}

function getTouchDistance(t1: React.Touch, t2: React.Touch) {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function getTouchMidpoint(t1: React.Touch, t2: React.Touch) {
  return {
    x: (t1.clientX + t2.clientX) / 2,
    y: (t1.clientY + t2.clientY) / 2,
  };
}

export function ImageZoomModal({ src, alt = 'Zoom Klinis', onClose }: ImageZoomModalProps) {
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scaleRef = useRef(1);
  const translateRef = useRef({ x: 0, y: 0 });

  // Touch gesture state
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef(1);
  const pinchStartMidRef = useRef<{ x: number; y: number } | null>(null);
  const pinchStartTranslateRef = useRef({ x: 0, y: 0 });

  const panStartRef = useRef<{ x: number; y: number } | null>(null);
  const panStartTranslateRef = useRef({ x: 0, y: 0 });
  const lastTapRef = useRef<number>(0);

  // Mouse drag state (desktop)
  const mouseDragStartRef = useRef<{ x: number; y: number } | null>(null);

  const clampTranslate = (tx: number, ty: number, nextScale: number) => {
    if (nextScale <= 1.01) return { x: 0, y: 0 };
    const el = containerRef.current;
    const w = el ? el.clientWidth : window.innerWidth;
    const h = el ? el.clientHeight : window.innerHeight;
    const maxX = ((nextScale - 1) * w) / 2 + 40;
    const maxY = ((nextScale - 1) * h) / 2 + 40;
    return {
      x: clamp(tx, -maxX, maxX),
      y: clamp(ty, -maxY, maxY),
    };
  };

  const applyTransform = (nextScale: number, nextTranslate: { x: number; y: number }) => {
    const s = clamp(nextScale, MIN_SCALE, MAX_SCALE);
    const t = clampTranslate(nextTranslate.x, nextTranslate.y, s);
    scaleRef.current = s;
    translateRef.current = t;
    setScale(s);
    setTranslate(t);
  };

  const resetZoom = () => {
    applyTransform(1, { x: 0, y: 0 });
  };

  const zoomStep = (delta: number) => {
    const next = clamp(scaleRef.current + delta, MIN_SCALE, MAX_SCALE);
    if (next <= 1.01) {
      resetZoom();
    } else {
      const ratio = next / scaleRef.current;
      applyTransform(next, {
        x: translateRef.current.x * ratio,
        y: translateRef.current.y * ratio,
      });
    }
  };

  // Lock background scroll & handle Escape key
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      // Begin 2-finger pinch-to-zoom
      panStartRef.current = null;
      setIsDragging(true);
      pinchStartDistRef.current = getTouchDistance(e.touches[0], e.touches[1]);
      pinchStartScaleRef.current = scaleRef.current;
      pinchStartMidRef.current = getTouchMidpoint(e.touches[0], e.touches[1]);
      pinchStartTranslateRef.current = { ...translateRef.current };
    } else if (e.touches.length === 1) {
      const now = Date.now();
      const t = e.touches[0];

      // Double-tap to toggle zoom (1x <-> 2.5x)
      if (now - lastTapRef.current < 280) {
        lastTapRef.current = 0;
        pinchStartDistRef.current = null;
        panStartRef.current = null;
        setIsDragging(false);

        if (scaleRef.current > 1.15) {
          resetZoom();
        } else {
          const el = containerRef.current;
          const rect = el?.getBoundingClientRect();
          const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
          const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
          const targetScale = 2.5;
          const dx = cx - t.clientX;
          const dy = cy - t.clientY;
          applyTransform(targetScale, {
            x: dx * (targetScale - 1) * 0.7,
            y: dy * (targetScale - 1) * 0.7,
          });
        }
        return;
      }
      lastTapRef.current = now;

      // Single-finger pan when zoomed in
      if (scaleRef.current > 1.01) {
        setIsDragging(true);
        panStartRef.current = { x: t.clientX, y: t.clientY };
        panStartTranslateRef.current = { ...translateRef.current };
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartDistRef.current && pinchStartMidRef.current) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
      const ratio = dist / pinchStartDistRef.current;
      const nextScale = clamp(pinchStartScaleRef.current * ratio, MIN_SCALE, MAX_SCALE);

      const el = containerRef.current;
      const rect = el?.getBoundingClientRect();
      const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;

      const startScale = pinchStartScaleRef.current;
      const startTx = pinchStartTranslateRef.current.x;
      const startTy = pinchStartTranslateRef.current.y;

      // Keep the pinch focal point anchored under the user's two fingers
      const focalX = pinchStartMidRef.current.x - cx;
      const focalY = pinchStartMidRef.current.y - cy;
      const scaleFactor = nextScale / startScale;

      const nextTx = (mid.x - cx) - (focalX - startTx) * scaleFactor;
      const nextTy = (mid.y - cy) - (focalY - startTy) * scaleFactor;

      applyTransform(nextScale, { x: nextTx, y: nextTy });
    } else if (e.touches.length === 1 && panStartRef.current && scaleRef.current > 1.01) {
      const t = e.touches[0];
      const dx = t.clientX - panStartRef.current.x;
      const dy = t.clientY - panStartRef.current.y;
      applyTransform(scaleRef.current, {
        x: panStartTranslateRef.current.x + dx,
        y: panStartTranslateRef.current.y + dy,
      });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStartDistRef.current = null;
      pinchStartMidRef.current = null;
    }
    if (e.touches.length === 1 && scaleRef.current > 1.01) {
      // Smooth handoff from 2-finger pinch to 1-finger pan
      const t = e.touches[0];
      panStartRef.current = { x: t.clientX, y: t.clientY };
      panStartTranslateRef.current = { ...translateRef.current };
    } else if (e.touches.length === 0) {
      panStartRef.current = null;
      setIsDragging(false);
      if (scaleRef.current < 1.04) {
        resetZoom();
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    zoomStep(delta);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (scaleRef.current <= 1.01) return;
    e.preventDefault();
    setIsDragging(true);
    mouseDragStartRef.current = { x: e.clientX, y: e.clientY };
    panStartTranslateRef.current = { ...translateRef.current };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!mouseDragStartRef.current || scaleRef.current <= 1.01) return;
    const dx = e.clientX - mouseDragStartRef.current.x;
    const dy = e.clientY - mouseDragStartRef.current.y;
    applyTransform(scaleRef.current, {
      x: panStartTranslateRef.current.x + dx,
      y: panStartTranslateRef.current.y + dy,
    });
  };

  const handleMouseUp = () => {
    mouseDragStartRef.current = null;
    setIsDragging(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95 select-none touch-none">
      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-4 pb-2">
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white/90 backdrop-blur-sm">
          {Math.round(scale * 100)}%
        </span>
        <div className="flex items-center gap-2">
          {scale > 1.05 && (
            <button
              type="button"
              onClick={resetZoom}
              className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold text-white active:scale-95"
              title="Reset zoom"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/15 p-2 text-white active:scale-95"
            aria-label="Tutup gambar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Interactive Pinch-Zoom & Pan Viewport */}
      <div
        ref={containerRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onDoubleClick={() => {
          if (scaleRef.current > 1.15) resetZoom();
          else applyTransform(2.5, { x: 0, y: 0 });
        }}
        className={`relative flex flex-1 items-center justify-center overflow-hidden p-3 ${
          scale > 1.01 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
        }`}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          style={{
            transform: `translate3d(${translate.x}px, ${translate.y}px, 0) scale(${scale})`,
            transition: isDragging ? 'none' : 'transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1)',
            transformOrigin: 'center center',
            willChange: 'transform',
          }}
          className="max-h-[80vh] max-w-full rounded-xl object-contain pointer-events-none"
        />
      </div>

      {/* Bottom Zoom Controls & Hint */}
      <div className="relative z-10 flex flex-col items-center gap-2 px-4 pb-5 pt-2">
        <div className="flex items-center gap-2 rounded-full bg-white/10 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => zoomStep(-0.5)}
            disabled={scale <= MIN_SCALE + 0.01}
            className="rounded-full p-2 text-white disabled:opacity-35 active:scale-95"
            aria-label="Perkecil"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={resetZoom}
            className="px-2.5 py-1 text-xs font-bold text-white/90 active:scale-95"
          >
            1×
          </button>
          <button
            type="button"
            onClick={() => zoomStep(0.5)}
            disabled={scale >= MAX_SCALE - 0.01}
            className="rounded-full p-2 text-white disabled:opacity-35 active:scale-95"
            aria-label="Perbesar"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>
        <p className="text-[11px] text-white/60">
          Cubit 2 jari atau ketuk 2× untuk zoom · Geser untuk melihat detail
        </p>
      </div>
    </div>
  );
}
