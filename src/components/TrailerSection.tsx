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

          <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-[#A8A095] tabular-nums">
            TİZER · {filmConfig.media.trailerDurationLabel}
          </p>
        </div>

        {/* Scroll-expanded Widescreen Cinema Frame */}
        <motion.div style={{ scale: frameScale, opacity: frameOpacity }}>
          <button
            type="button"
            onClick={onOpenTrailer}
            aria-label={`${filmConfig.meta.title} rəsmi treyleri izlə`}
            className="group relative block w-full aspect-[16/9] sm:aspect-[2.3/1] overflow-hidden bg-[#050506] border border-white/10 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
          >
            <CinemaImage
              src={filmConfig.media.trailerPoster}
              alt={filmConfig.media.trailerPosterAlt}
              className="w-full h-full object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.04] opacity-80 group-hover:opacity-95"
            />

            {/* Measured Vignette & Dynamic Cinema Letterbox */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#050506]/90 via-[#050506]/25 to-[#050506]/50"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-5 sm:h-8 bg-[#050506] transition-transform duration-700 ease-out origin-top group-hover:scale-y-75"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-5 sm:h-8 bg-[#050506] transition-transform duration-700 ease-out origin-bottom group-hover:scale-y-75"
            />

            {/* Minimalist Play Medallion with Beacon Signal Ring */}
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6">
              <div className="relative flex items-center justify-center">
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-[#C8A46B]/55 animate-beacon-ring"
                />
                <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-[#C8A46B]/60 group-hover:border-[#E0C08B] bg-[#050506]/65 backdrop-blur-sm flex items-center justify-center transition-all duration-500 group-hover:scale-108 group-hover:shadow-[0_0_36px_rgba(200,164,107,0.3)]">
                  <Play
                    className="w-6 h-6 sm:w-7 sm:h-7 text-[#F4EFE6] group-hover:text-[#E0C08B] fill-current translate-x-0.5 transition-colors"
                    aria-hidden="true"
                  />
                </div>
              </div>
              <span className="mt-5 text-[11px] tracking-[0.32em] uppercase text-[#F4EFE6] group-hover:text-[#E0C08B] transition-colors">
                TREYLERƏ BAX
              </span>
            </div>

            <div className="hidden sm:flex absolute inset-x-0 bottom-11 px-10 items-center justify-between text-xs text-[#A8A095]/85">
              <span className="font-display italic text-lg text-[#F4EFE6]/90">
                “{filmConfig.meta.tagline}”
              </span>
              <span className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#C8A46B]">
                TAM EKRAN NÜMAYİŞ · WEB AUDIO
              </span>
            </div>
          </button>
        </motion.div>

        {/* Chapter Preview Strip */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          {filmConfig.media.teaserChapters.map((chapter, idx) => (
            <button
              key={chapter.intertitle}
              type="button"
              onClick={onOpenTrailer}
              className="group text-left p-4 bg-[#050506]/80 border border-white/8 hover:border-[#C8A46B]/45 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
            >
              <p className="font-mono text-[10px] tracking-[0.2em] text-[#C8A46B] tabular-nums">
                FƏSİL {String(idx + 1).padStart(2, '0')} · 00:
                {String(chapter.timeStart).padStart(2, '0')}
              </p>
              <p className="mt-1.5 font-display text-lg text-[#F4EFE6] group-hover:text-[#E0C08B] transition-colors truncate">
                {chapter.intertitle}
              </p>
              <p className="mt-0.5 text-xs text-[#A8A095] truncate">{chapter.subtitle}</p>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
