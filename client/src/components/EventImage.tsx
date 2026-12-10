import { useEffect, useState } from 'react';
import { EventCategory } from '../types/api';
import { CATEGORY_LABELS } from '../utils/format';

interface EventImageProps {
  src?: string;
  alt: string;
  category?: EventCategory;
  className?: string;
  compact?: boolean;
}

const CATEGORY_GRADIENTS: Record<EventCategory, string> = {
  concert: 'from-[#2A1B4E] via-[#1A1B21] to-[#0C0E13]',
  sports: 'from-[#0E3140] via-[#1A1B21] to-[#0C0E13]',
  theatre: 'from-[#3D1D2E] via-[#1A1B21] to-[#0C0E13]',
  conference: 'from-[#1F2544] via-[#1A1B21] to-[#0C0E13]',
};

export function EventImage({
  src,
  alt,
  category = 'concert',
  className = '',
  compact = false,
}: EventImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    if (compact) {
      return (
        <div
          role="img"
          aria-label={alt}
          className={`w-full h-full bg-gradient-to-br ${CATEGORY_GRADIENTS[category]} flex items-center justify-center ${className}`}
        >
          <span className="font-mono text-[10px] font-semibold text-secondary uppercase tracking-wider">
            {category.slice(0, 3)}
          </span>
        </div>
      );
    }

    return (
      <div
        role="img"
        aria-label={alt}
        className={`w-full h-full bg-gradient-to-br ${CATEGORY_GRADIENTS[category]} flex flex-col items-center justify-center p-6 text-center ${className}`}
      >
        <span className="font-mono text-mono-sm text-secondary uppercase tracking-widest">
          EVENTLY · {CATEGORY_LABELS[category]}
        </span>
        <span className="font-headline text-title-md text-on-surface mt-2 line-clamp-2 max-w-xs">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
