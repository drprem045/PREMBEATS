import React, { useState } from 'react';
import { Disc3 } from 'lucide-react';
import { getArtworkGradient } from '../utils/format';

interface ArtworkProps {
  src?: string;
  alt: string;
  className?: string;
  roundedClass?: string;
  seed?: string;
}

export const Artwork: React.FC<ArtworkProps> = ({
  src,
  alt,
  className = 'w-12 h-12',
  roundedClass = 'rounded-xl',
  seed,
}) => {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;

  if (!showImage) {
    return (
      <div
        className={`${className} ${roundedClass} flex items-center justify-center shrink-0 text-white/75 select-none`}
        style={{ background: getArtworkGradient(seed || alt) }}
        aria-label={alt}
      >
        <Disc3 className="w-[42%] h-[42%] opacity-80" strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} ${roundedClass} object-cover shrink-0 bg-slate-900/20`}
      loading="lazy"
    />
  );
};
