import { useState } from 'react';
import { Film } from 'lucide-react';

interface CinemaImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  loading?: 'eager' | 'lazy';
}

export function CinemaImage({
  src,
  alt,
  className = '',
  fallbackTitle,
  loading = 'lazy',
}: CinemaImageProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0F171E] via-[#070B0E] to-[#15516E]/45 text-[#9CA8B3] p-6 text-center ${className}`}
      >
        <Film className="w-7 h-7 text-[#D4A359]/65 mb-2" aria-hidden="true" />
        <span className="font-display text-lg tracking-wider text-[#F2EFE9]/85">
          {fallbackTitle || 'UÇURUM'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`select-none ${className}`}
    />
  );
}
