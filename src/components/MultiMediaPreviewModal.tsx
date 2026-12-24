import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Play,
  SendHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { formatByteSize } from '../lib/mediaCache';

export interface MediaPreviewDraft {
  id: string;
  file: File;
  previewUrl: string;
  isVideo: boolean;
  isGif: boolean;
  caption: string;
}

interface MultiMediaPreviewModalProps {
  initialFiles: File[];
  recipientName: string;
  initialCaption?: string;
  onClose: () => void;
  onSend: (items: MediaPreviewDraft[], isHd: boolean) => void;
}

function makeDraftFromFile(file: File, initialCaption = ''): MediaPreviewDraft {
  const mime = (file.type || '').toLowerCase();
  const isVideo = mime.startsWith('video/') || /\.(mp4|mov|webm|mkv|3gp)$/i.test(file.name || '');
  const isGif = mime === 'image/gif' || /\.gif$/i.test(file.name || '');
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    file,
    previewUrl: URL.createObjectURL(file),
    isVideo,
    isGif,
    caption: initialCaption,
  };
}

export function MultiMediaPreviewModal({
  initialFiles,
  recipientName,
  initialCaption = '',
  onClose,
  onSend,
}: MultiMediaPreviewModalProps) {
  const [drafts, setDrafts] = useState<MediaPreviewDraft[]>(() =>
    initialFiles.map((f, idx) => makeDraftFromFile(f, idx === 0 ? initialCaption : '')),
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHd, setIsHd] = useState(false);
  const addMoreRef = useRef<HTMLInputElement | null>(null);
  const handedOffRef = useRef(false);

  // Revoke unused object URLs if modal closes without handing off ownership to the upload queue.
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  useEffect(() => {
    return () => {
      if (!handedOffRef.current) {
        draftsRef.current.forEach((d) => URL.revokeObjectURL(d.previewUrl));
      }
    };
  }, []);

  const current = drafts[Math.min(activeIndex, Math.max(0, drafts.length - 1))];
  const hasPhoto = useMemo(() => drafts.some((d) => !d.isVideo && !d.isGif), [drafts]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') setActiveIndex((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowRight') setActiveIndex((i) => Math.min(drafts.length - 1, i + 1));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drafts.length, onClose]);

  const handleAddMore = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length === 0) return;
    const additions = picked.map((f) => makeDraftFromFile(f));
    setDrafts((prev) => {
      const next = [...prev, ...additions];
      setActiveIndex(prev.length);
      return next;
    });
  };

  const handleRemove = (idx: number) => {
    setDrafts((prev) => {
      const removed = prev[idx];
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      const next = prev.filter((_, i) => i !== idx);
      if (next.length === 0) {
        window.setTimeout(onClose, 0);
        return prev;
      }
      setActiveIndex((cur) => Math.min(cur, next.length - 1));
      return next;
    });
  };

  const handleCaptionChange = (value: string) => {
    setDrafts((prev) =>
      prev.map((item, i) => (i === activeIndex ? { ...item, caption: value } : item)),
    );
  };

  const handleSend = () => {
    if (drafts.length === 0) return;
    handedOffRef.current = true;
    onSend(drafts, isHd);
    onClose();
  };

  if (!current) return null;

  return (
    <div
      className="vc-modal-backdrop fixed inset-0 z-[130] flex flex-col bg-[#06090B] text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Preview media before sending"
    >
      <input
        ref={addMoreRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={handleAddMore}
      />

      {/* Top bar */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-black/60 px-3 sm:px-5 backdrop-blur-md">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/85 hover:bg-white/12 transition-colors"
            aria-label="Close media preview"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{recipientName}</p>
            <p className="text-[11px] text-white/65 tabular-nums">
              {drafts.length > 1 ? `${activeIndex + 1} of ${drafts.length} · ` : ''}
              {formatByteSize(current.file.size)}
              {current.isGif ? ' · GIF' : current.isVideo ? ' · Video' : isHd ? ' · HD quality' : ' · Standard quality'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {hasPhoto && (
            <button
              type="button"
              onClick={() => setIsHd((v) => !v)}
              className={`vc-press inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold tracking-wide transition-colors ${
                isHd
                  ? 'border-[#25D366] bg-[#25D366]/20 text-[#25D366]'
                  : 'border-white/25 bg-white/10 text-white/85 hover:bg-white/15'
              }`}
              title={
                isHd
                  ? 'HD quality: up to 3840px, minimal compression'
                  : 'Standard quality: up to 1600px, faster uploads'
              }
            >
              <span>HD</span>
              <span className="font-normal opacity-85">{isHd ? 'ON' : 'OFF'}</span>
            </button>
          )}
          {drafts.length > 1 && (
            <button
              type="button"
              onClick={() => handleRemove(activeIndex)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-white/80 hover:bg-white/12 hover:text-red-300 transition-colors"
              title="Remove this item"
              aria-label="Remove this item"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Preview Stage */}
      <div className="relative flex flex-1 min-h-0 items-center justify-center overflow-hidden p-4 sm:p-8">
        {drafts.length > 1 && (
          <button
            type="button"
            disabled={activeIndex === 0}
            onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
            className="absolute left-3 sm:left-6 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/80 disabled:opacity-25 transition-colors"
            aria-label="Previous item"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        {current.isVideo ? (
          <video
            key={current.id}
            src={current.previewUrl}
            controls
            playsInline
            className="max-h-full max-w-full rounded-xl bg-black shadow-2xl"
          />
        ) : (
          <img
            key={current.id}
            src={current.previewUrl}
            alt={current.caption || 'Preview'}
            className="max-h-full max-w-full rounded-xl object-contain shadow-2xl select-none"
          />
        )}

        {drafts.length > 1 && (
          <button
            type="button"
            disabled={activeIndex >= drafts.length - 1}
            onClick={() => setActiveIndex((i) => Math.min(drafts.length - 1, i + 1))}
            className="absolute right-3 sm:right-6 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/80 disabled:opacity-25 transition-colors"
            aria-label="Next item"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Bottom Thumbnail Strip & Caption Composer */}
      <div className="shrink-0 space-y-3 border-t border-white/10 bg-black/75 px-3 sm:px-5 py-3 backdrop-blur-md">
        <div className="vc-no-scrollbar mx-auto flex max-w-2xl items-center justify-center gap-2 overflow-x-auto py-0.5">
          {drafts.map((item, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                  active ? 'border-[#25D366] scale-105' : 'border-transparent opacity-65 hover:opacity-100'
                }`}
              >
                {item.isVideo ? (
                  <div className="flex h-full w-full items-center justify-center bg-[#182229]">
                    <Play className="h-4 w-4 text-white" />
                  </div>
                ) : (
                  <img
                    src={item.previewUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => addMoreRef.current?.click()}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-dashed border-white/35 bg-white/8 text-white/80 hover:bg-white/15 hover:text-white transition-colors"
            title="Add more photos or videos"
            aria-label="Add more media"
          >
            <ImagePlus className="h-5 w-5" />
          </button>
        </div>

        <div className="mx-auto flex max-w-2xl items-center gap-2.5">
          <input
            type="text"
            value={current.isGif ? '' : current.caption}
            disabled={current.isGif}
            onChange={(e) => handleCaptionChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={
              current.isGif
                ? 'GIFs send without a caption'
                : drafts.length > 1
                  ? `Add a caption for item ${activeIndex + 1}…`
                  : 'Add a caption…'
            }
            className="flex-1 rounded-full border border-white/15 bg-[#1F2C34] px-4 py-2.5 text-sm text-white placeholder:text-white/50 outline-none focus:border-[#25D366] disabled:opacity-50"
          />
          <button
            type="button"
            onClick={handleSend}
            className="vc-press flex h-11 items-center gap-1.5 rounded-full bg-[#25D366] px-4 text-sm font-semibold text-[#0B141A] shadow-lg hover:bg-[#20c55d]"
            aria-label={`Send ${drafts.length} item${drafts.length === 1 ? '' : 's'}`}
          >
            <SendHorizontal className="h-4 w-4" />
            {drafts.length > 1 && <span className="tabular-nums">{drafts.length}</span>}
          </button>
        </div>
      </div>
    </div>
  );
}
