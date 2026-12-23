import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatByteSize } from '../lib/mediaCache';

export interface PhotoViewerItem {
  id?: string;
  url: string;
  kind?: 'IMAGE' | 'GIF' | 'VIDEO';
  caption?: string;
  senderName?: string;
  timestamp?: string;
  fileName?: string;
  sizeBytes?: number;
  isGif?: boolean;
}

interface PhotoViewerModalProps {
  item: PhotoViewerItem;
  items?: PhotoViewerItem[];
  initialIndex?: number;
  onClose: () => void;
}

export function PhotoViewerModal({
  item,
  items,
  initialIndex = 0,
  onClose,
}: PhotoViewerModalProps) {
  const gallery = items && items.length > 0 ? items : [item];
  const [index, setIndex] = useState(() =>
    Math.min(Math.max(initialIndex, 0), Math.max(0, gallery.length - 1)),
  );
  const current = gallery[index] || item;
  const isVideo = current.kind === 'VIDEO';
  const isGif = current.isGif || current.kind === 'GIF';

  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [showChrome, setShowChrome] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const filmstripRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const resetTransform = useCallback(() => {
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
  }, []);

  const goPrev = useCallback(() => {
    if (gallery.length <= 1) return;
    setIndex((prev) => (prev - 1 + gallery.length) % gallery.length);
    resetTransform();
  }, [gallery.length, resetTransform]);

  const goNext = useCallback(() => {
    if (gallery.length <= 1) return;
    setIndex((prev) => (prev + 1) % gallery.length);
    resetTransform();
  }, [gallery.length, resetTransform]);

  // Keep selected item synced if external props change
  useEffect(() => {
    if (items && items.length > 0) {
      setIndex(Math.min(Math.max(initialIndex, 0), items.length - 1));
    } else {
      setIndex(0);
    }
    resetTransform();
  }, [initialIndex, item.url, items?.length, resetTransform]);

  // Scroll active filmstrip thumbnail into view
  useEffect(() => {
    const strip = filmstripRef.current;
    if (!strip) return;
    const activeThumb = strip.children[index] as HTMLElement | undefined;
    activeThumb?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [index]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      }
    } catch {
      // Fullscreen may be blocked by iframe permissions
    }
  };

  // Keyboard navigation & shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        } else {
          onClose();
        }
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (!isVideo && (e.key === '+' || e.key === '=')) {
        setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)));
      } else if (!isVideo && e.key === '-') {
        setZoom((z) => {
          const next = Math.max(0.5, +(z - 0.25).toFixed(2));
          if (next <= 1) setPan({ x: 0, y: 0 });
          return next;
        });
      } else if (!isVideo && e.key === '0') {
        resetTransform();
      } else if (!isVideo && (e.key === 'r' || e.key === 'R')) {
        setRotation((r) => (r + 90) % 360);
      } else if (e.key === 'f' || e.key === 'F') {
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, isVideo, onClose, resetTransform]);

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (isVideo) return;
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.2 : -0.2;
      setZoom((z) => {
        const next = Math.min(4, Math.max(0.5, +(z + delta).toFixed(2)));
        if (next <= 1) setPan({ x: 0, y: 0 });
        return next;
      });
    }
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLImageElement>) => {
    if (zoom <= 1) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLImageElement>) => {
    if (!dragging || !dragStartRef.current) return;
    setPan({
      x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = current.url;
    link.download =
      current.fileName ||
      (isVideo ? 'verdechat-video.mp4' : isGif ? 'verdechat-gif.gif' : 'verdechat-photo.jpg');
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const hasTransformed = zoom !== 1 || rotation !== 0 || pan.x !== 0 || pan.y !== 0;

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Media viewer"
      className="vc-modal-backdrop fixed inset-0 z-[120] flex flex-col bg-[#06090B]/96 text-white select-none"
      onClick={() => setShowChrome((v) => !v)}
    >
      {/* Top Controls Bar */}
      <div
        className={`z-20 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-black/55 px-4 backdrop-blur-md transition-opacity duration-200 ${
          showChrome ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">
            {current.senderName || 'Media'}
            {isGif && <span className="ml-2 text-[11px] font-medium text-emerald-300">GIF</span>}
            {isVideo && <span className="ml-2 text-[11px] font-medium text-emerald-300">Video</span>}
          </p>
          <p className="truncate text-[11px] text-white/65 tabular-nums">
            {[
              current.timestamp,
              gallery.length > 1 ? `${index + 1} of ${gallery.length}` : null,
              current.sizeBytes ? formatByteSize(current.sizeBytes) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          {!isVideo && (
            <>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => {
                    const next = Math.max(0.5, +(z - 0.25).toFixed(2));
                    if (next <= 1) setPan({ x: 0, y: 0 });
                    return next;
                  })
                }
                className="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/12 hover:text-white transition-colors"
                title="Zoom out (-)"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={resetTransform}
                className="min-w-[46px] rounded-lg px-1.5 py-1 text-center font-mono-tabular text-[11px] text-white/80 hover:bg-white/12 hover:text-white transition-colors"
                title="Reset view (0)"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/12 hover:text-white transition-colors"
                title="Zoom in (+)"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/12 hover:text-white transition-colors"
                title="Rotate 90° (R)"
                aria-label="Rotate clockwise"
              >
                <RotateCw className="h-4 w-4" />
              </button>
              {hasTransformed && (
                <button
                  type="button"
                  onClick={resetTransform}
                  className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/12 hover:text-white transition-colors"
                  title="Reset zoom and rotation (0)"
                  aria-label="Reset view"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <span className="mx-1 h-5 w-px bg-white/15" aria-hidden="true" />
            </>
          )}

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/12 hover:text-white transition-colors"
            title={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/12 hover:text-white transition-colors"
            title="Download"
            aria-label="Download media"
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ml-0.5 flex h-9 w-9 items-center justify-center rounded-lg text-white/85 hover:bg-white/15 hover:text-white transition-colors"
            title="Close (Esc)"
            aria-label="Close media viewer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Stage */}
      <div
        className="relative flex flex-1 min-h-0 items-center justify-center overflow-hidden p-3 sm:p-6"
        onWheel={handleWheel}
      >
        {/* Previous Button */}
        {gallery.length > 1 && showChrome && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            className="absolute left-3 sm:left-5 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white/90 backdrop-blur-md hover:bg-black/80 transition-colors"
            aria-label="Previous media"
            title="Previous (←)"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        {isVideo ? (
          <video
            key={current.url}
            src={current.url}
            controls
            autoPlay
            playsInline
            onClick={(e) => e.stopPropagation()}
            className="max-h-full max-w-full rounded-lg bg-black shadow-2xl"
          />
        ) : (
          <img
            key={current.url}
            src={current.url}
            alt={current.caption || 'Shared media'}
            referrerPolicy="no-referrer"
            draggable={false}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (zoom > 1) {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              } else {
                setZoom(2.25);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom}) rotate(${rotation}deg)`,
            }}
            className={`max-h-full max-w-full rounded-md object-contain shadow-2xl ${
              dragging ? 'cursor-grabbing transition-none' : zoom > 1 ? 'cursor-grab transition-transform duration-150' : 'cursor-zoom-in transition-transform duration-200'
            }`}
          />
        )}

        {/* Next Button */}
        {gallery.length > 1 && showChrome && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            className="absolute right-3 sm:right-5 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white/90 backdrop-blur-md hover:bg-black/80 transition-colors"
            aria-label="Next media"
            title="Next (→)"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>

      {/* Bottom Caption + Thumbnail Filmstrip */}
      {(current.caption || gallery.length > 1) && (
        <div
          className={`z-20 shrink-0 border-t border-white/10 bg-black/60 backdrop-blur-md transition-opacity duration-200 ${
            showChrome ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {current.caption && (
            <p className="mx-auto max-w-2xl px-6 pt-3 pb-1 text-center text-sm leading-relaxed text-white/95 whitespace-pre-wrap break-words">
              {current.caption}
            </p>
          )}
          {gallery.length > 1 && (
            <div
              ref={filmstripRef}
              className="vc-no-scrollbar flex items-center justify-center gap-2 overflow-x-auto px-4 py-3"
            >
              {gallery.map((entry, idx) => {
                const active = idx === index;
                const entryIsVideo = entry.kind === 'VIDEO';
                return (
                  <button
                    key={entry.id || `${entry.url.slice(0, 24)}_${idx}`}
                    type="button"
                    onClick={() => {
                      setIndex(idx);
                      resetTransform();
                    }}
                    aria-label={`View media ${idx + 1}`}
                    className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-md transition-all ${
                      active
                        ? 'ring-2 ring-[#25D366] scale-105 opacity-100'
                        : 'opacity-50 hover:opacity-85'
                    }`}
                  >
                    {entryIsVideo ? (
                      <div className="flex h-full w-full items-center justify-center bg-[#182229] text-white">
                        <Play className="h-4 w-4 fill-white" />
                      </div>
                    ) : (
                      <img
                        src={entry.url}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
