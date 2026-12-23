import { Music2 } from 'lucide-react';
import { useState } from 'react';
import { isSafeImageUrl } from '../lib/format';

interface CoverArtProps {
  src?: string;
  alt: string;
  className?: string;
  iconSize?: number;
}

export function CoverArt({ src, alt, className = 'w-full h-full', iconSize = 24 }: CoverArtProps) {
  const [failed, setFailed] = useState(false);
  const valid = isSafeImageUrl(src) && !failed;

  if (!valid) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-gradient-to-br from-zinc-800 via-zinc-900 to-black text-zinc-500`}
        aria-label={alt}
      >
        <Music2 style={{ width: iconSize, height: iconSize }} strokeWidth={1.75} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover bg-zinc-900`}
    />
  );
}
