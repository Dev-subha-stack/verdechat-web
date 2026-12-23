import { useEffect, useState } from 'react';
import { Download, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

export interface PhotoViewerItem {
  url: string;
  caption?: string;
  senderName?: string;
  timestamp?: string;
  isGif?: boolean;
}

interface PhotoViewerModalProps {
  item: PhotoViewerItem;
  onClose: () => void;
}

export function PhotoViewerModal({ item, onClose }: PhotoViewerModalProps) {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)));
      else if (e.key === '-') setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)));
      else if (e.key === '0') setZoom(1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = item.url;
    link.download = item.isGif ? 'verdechat-gif.gif' : 'verdechat-photo.jpg';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="vc-modal-backdrop fixed inset-0 z-[120] flex flex-col bg-black/95 text-white"
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="flex h-14 shrink-0 items-center justify-between bg-black/40 px-4 backdrop-blur-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="flex items-center gap-2 truncate text-sm font-semibold">
            <span>{item.senderName || 'Media'}</span>
            {item.isGif && (
              <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold">GIF</span>
            )}
          </p>
          {item.timestamp && (
            <p className="text-[11px] text-white/65">{item.timestamp}</p>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}
            className="rounded-full p-2 text-white/80 hover:bg-white/15 hover:text-white"
            title="Zoom out (-)"
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="w-11 text-center font-mono-tabular text-[11px] text-white/80">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}
            className="rounded-full p-2 text-white/80 hover:bg-white/15 hover:text-white"
            title="Zoom in (+)"
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          {zoom !== 1 && (
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="rounded-full p-2 text-white/80 hover:bg-white/15 hover:text-white"
              title="Reset zoom (0)"
              aria-label="Reset zoom"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            className="rounded-full p-2 text-white/80 hover:bg-white/15 hover:text-white"
            title="Download"
            aria-label="Download media"
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ml-1 rounded-full p-2 text-white/80 hover:bg-white/15 hover:text-white"
            title="Close (Esc)"
            aria-label="Close viewer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Image Canvas */}
      <div
        className="flex flex-1 items-center justify-center overflow-auto p-4"
        onClick={onClose}
      >
        <img
          src={item.url}
          alt={item.caption || 'Shared media'}
          referrerPolicy="no-referrer"
          onClick={(e) => {
            e.stopPropagation();
            setZoom((z) => (z === 1 ? 2 : 1));
          }}
          style={{ transform: `scale(${zoom})` }}
          className="max-h-full max-w-full cursor-zoom-in rounded-lg object-contain transition-transform duration-200 select-none"
        />
      </div>

      {/* Caption Bar */}
      {item.caption && (
        <div
          className="shrink-0 bg-black/55 px-6 py-3 text-center text-sm text-white/95 backdrop-blur-md"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="mx-auto max-w-2xl whitespace-pre-wrap break-words">{item.caption}</p>
        </div>
      )}
    </div>
  );
}
