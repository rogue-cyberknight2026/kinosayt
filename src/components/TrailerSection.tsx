import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import { Play } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

interface TrailerSectionProps {
  onOpenTrailer: () => void;
}

export function TrailerSection({ onOpenTrailer }: TrailerSectionProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start end', 'center center'],
  });
  const frameScale = useTransform(scrollYProgress, [0, 1], [0.94, 1]);
  const frameOpacity = useTransform(scrollYProgress, [0, 0.5], [0.55, 1]);

  return (
    <section
      id="trailer"
      ref={containerRef}
      className="relative py-24 sm:py-36 bg-[#070709]"
    >
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        {/* Quiet Section Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-[11px] tracking-[0.3em] uppercase text-[#C8A46B] mb-3">
              02 · Rəsmi Treyler
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-normal text-[#F4EFE6]">
              Qaranlıqdan İlk Kadrlar
            </h2>
          </div>

          <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-[#A8A095]">
            {filmConfig.media.trailerDurationLabel}
          </p>
        </div>

        {/* Scroll-expanded Widescreen Cinema Frame */}
        <motion.div style={{ scale: frameScale, opacity: frameOpacity }}>
          <button
            type="button"
            onClick={onOpenTrailer}
            aria-label={`${filmConfig.meta.title} rəsmi treyleri izlə`}
            className="group relative block w-full aspect-[16/9] sm:aspect-[2.3/1] overflow-hidden bg-[#050506] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
          >
            <CinemaImage
              src={filmConfig.media.trailerPoster}
              alt={filmConfig.media.trailerPosterAlt}
              className="w-full h-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-[1.03] opacity-80 group-hover:opacity-92"
            />

            {/* Measured Vignette & Letterbox */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#050506]/85 via-[#050506]/25 to-[#050506]/45"
            />
            <div aria-hidden="true" className="absolute inset-x-0 top-0 h-5 sm:h-8 bg-[#050506]" />
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-5 sm:h-8 bg-[#050506]" />

            {/* Minimalist Play Medallion */}
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6">
              <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-[#C8A46B]/55 group-hover:border-[#E0C08B] bg-[#050506]/55 flex items-center justify-center transition-all duration-500 group-hover:scale-105">
                <Play
                  className="w-6 h-6 sm:w-7 sm:h-7 text-[#F4EFE6] group-hover:text-[#E0C08B] fill-current translate-x-0.5 transition-colors"
                  aria-hidden="true"
                />
              </div>
              <span className="mt-5 text-[11px] tracking-[0.32em] uppercase text-[#F4EFE6] group-hover:text-[#E0C08B] transition-colors">
                TREYLERƏ BAX
              </span>
            </div>

            <div className="hidden sm:flex absolute inset-x-0 bottom-11 px-10 items-center justify-between text-xs text-[#A8A095]/85">
              <span className="font-display italic text-lg text-[#F4EFE6]/85">
                “{filmConfig.meta.tagline}”
              </span>
              <span className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#C8A46B]">
                TAM EKRAN NÜMAYİŞ
              </span>
            </div>
          </button>
        </motion.div>
      </div>
    </section>
  );
}
