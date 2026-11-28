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
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#141418] via-[#0B0B0D] to-[#210A10] text-[#B8B0A2] p-6 text-center ${className}`}
      >
        <Film className="w-7 h-7 text-[#C8A46B]/60 mb-2" aria-hidden="true" />
        <span className="font-display text-lg tracking-wider text-[#F3EDE2]/80">
          {fallbackTitle || 'SON İŞIQ'}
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
