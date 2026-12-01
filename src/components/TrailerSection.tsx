import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import { Play } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

interface TrailerSectionProps {
  onOpenTrailer: (startSeconds?: number) => void;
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
      className="relative py-24 sm:py-36 bg-[#080C10]"
    >
      <div aria-hidden="true" className="editorial-divider absolute top-0 inset-x-0" />
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        {/* Quiet Section Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-[11px] tracking-[0.3em] uppercase text-[#D4A359] mb-3">
              02 · RƏSMİ TİZER
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-normal text-[#F2EFE9]">
              Qəza Gecəsindən Son Yola
            </h2>
          </div>

          <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-[#9CA8B3] tabular-nums">
            6 SƏHNƏ · {filmConfig.media.trailerDurationLabel}
          </p>
        </div>

        {/* Scroll-expanded Widescreen Cinema Frame */}
        <motion.div style={{ scale: frameScale, opacity: frameOpacity }}>
          <button
            type="button"
            onClick={() => onOpenTrailer(0)}
            aria-label={`${filmConfig.meta.title} rəsmi treyleri izlə`}
            className="group relative block w-full aspect-[16/9] sm:aspect-[2.3/1] overflow-hidden bg-[#050709] border border-[#15516E]/40 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
          >
            <CinemaImage
              src={filmConfig.media.trailerPoster}
              alt={filmConfig.media.trailerPosterAlt}
              className="w-full h-full object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.04] opacity-85 group-hover:opacity-95"
            />

            {/* Measured Vignette & Dynamic Cinema Letterbox */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#050709]/92 via-[#050709]/25 to-[#050709]/50"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-5 sm:h-8 bg-[#050709] transition-transform duration-700 ease-out origin-top group-hover:scale-y-75"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-5 sm:h-8 bg-[#050709] transition-transform duration-700 ease-out origin-bottom group-hover:scale-y-75"
            />

            {/* Subtle Anamorphic Flare Line on Hover */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-1/2 -translate-y-1/2 h-px anamorphic-line opacity-0 group-hover:opacity-80 transition-opacity duration-700"
            />

            {/* Minimalist Play Medallion with Signal Ring */}
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6">
              <div className="relative flex items-center justify-center">
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-[#D4A359]/55 animate-beacon-ring"
                />
                <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-[#D4A359]/65 group-hover:border-[#E8C282] bg-[#050709]/70 backdrop-blur-sm flex items-center justify-center transition-all duration-500 group-hover:scale-108 group-hover:shadow-[0_0_40px_rgba(21,81,110,0.55)]">
                  <Play
                    className="w-6 h-6 sm:w-7 sm:h-7 text-[#F2EFE9] group-hover:text-[#E8C282] fill-current translate-x-0.5 transition-colors"
                    aria-hidden="true"
                  />
                </div>
              </div>
              <span className="mt-5 text-[11px] tracking-[0.32em] uppercase text-[#F2EFE9] group-hover:text-[#E8C282] transition-colors">
                TİZERİ İZLƏ
              </span>
            </div>

            <div className="hidden sm:flex absolute inset-x-0 bottom-11 px-10 items-center justify-between text-xs text-[#9CA8B3]">
              <span className="font-display italic text-lg text-[#F2EFE9]/90">
                “{filmConfig.meta.tagline}”
              </span>
              <span className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#D4A359]">
                SƏSLİ SƏHNƏ NÜMAYİŞİ
              </span>
            </div>
          </button>
        </motion.div>

        {/* Screenplay Key Sequence Strip with Visual Scene Thumbnails */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filmConfig.media.teaserChapters.map((chapter, idx) => (
            <button
              key={chapter.intertitle}
              type="button"
              onClick={() => onOpenTrailer(chapter.timeStart)}
              className="group relative overflow-hidden text-left p-5 bg-[#050709] border border-white/10 hover:border-[#D4A359]/55 transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
            >
              {/* Atmospheric Scene Thumbnail Backdrop */}
              <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
                <CinemaImage
                  src={chapter.image}
                  alt={chapter.intertitle}
                  className="w-full h-full object-cover opacity-22 group-hover:opacity-42 transition-all duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#050709]/96 via-[#050709]/84 to-[#050709]/55" />
              </div>

              <div className="relative z-10">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] tracking-[0.18em] text-[#D4A359] tabular-nums">
                    {chapter.sceneTag}
                  </p>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[#9CA8B3] group-hover:text-[#E8C282] tabular-nums transition-colors">
                    <Play className="w-2.5 h-2.5 fill-current opacity-65 group-hover:opacity-100" aria-hidden="true" />
                    00:{String(chapter.timeStart).padStart(2, '0')}
                  </span>
                </div>
                <p className="mt-2 font-display text-2xl text-[#F2EFE9] group-hover:text-[#E8C282] transition-colors truncate">
                  {String(idx + 1).padStart(2, '0')}. {chapter.intertitle}
                </p>
                <p className="mt-1.5 text-xs text-[#9CA8B3] line-clamp-1">{chapter.dialogue}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
