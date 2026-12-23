import { useState } from 'react';
import { getAvatarColor, getInitials } from '../lib/media';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: number;
  online?: boolean;
  ringColor?: string;
  className?: string;
}

export function Avatar({
  name,
  src,
  size = 44,
  online = false,
  ringColor,
  className = '',
}: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const bg = getAvatarColor(name || 'VerdeChat');
  const showImage = Boolean(src) && !failed;
  const fontSize = Math.max(11, Math.round(size * 0.36));

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full select-none ${className}`}
      style={{
        width: size,
        height: size,
        padding: ringColor ? 2 : 0,
        border: ringColor ? `2px solid ${ringColor}` : undefined,
      }}
    >
      <div
        className="flex h-full w-full items-center justify-center overflow-hidden rounded-full font-display font-semibold text-white"
        style={{ backgroundColor: showImage ? undefined : bg, fontSize }}
      >
        {showImage ? (
          <img
            src={src!}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>
      {online && (
        <span
          className="vc-badge-pop vc-online-pulse absolute bottom-0 right-0 rounded-full border-2 border-white dark:border-[#111B21] bg-[#25D366]"
          style={{ width: Math.max(10, Math.round(size * 0.25)), height: Math.max(10, Math.round(size * 0.25)) }}
          title="Online"
        />
      )}
    </div>
  );
}
