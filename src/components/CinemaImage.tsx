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
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1A080C] via-[#0A0507] to-[#9E1B2B]/40 text-[#A89C9E] p-6 text-center ${className}`}
      >
        <Film className="w-7 h-7 text-[#E0485A]/75 mb-2" aria-hidden="true" />
        <span className="font-display text-lg tracking-wider text-[#F3ECEA]/85">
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
