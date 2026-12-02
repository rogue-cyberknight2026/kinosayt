import { useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import { Play } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

interface TrailerSectionProps {
  onOpenTrailer: (startSeconds?: number) => void;
}

export function TrailerSection({ onOpenTrailer }: TrailerSectionProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const [lensPos, setLensPos] = useState({ x: 50, y: 50 });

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
      className="relative py-24 sm:py-36 bg-[#0A0507]"
    >
      <div aria-hidden="true" className="editorial-divider absolute top-0 inset-x-0" />
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        {/* Quiet Section Heading */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10"
        >
          <div>
            <p className="text-[11px] tracking-[0.3em] uppercase text-[#E0485A] mb-3">
              02 · RƏSMİ TİZER
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-normal text-[#F3ECEA]">
              Qəza Gecəsindən Son Yola
            </h2>
          </div>

          <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-[#A89C9E] tabular-nums">
            {filmConfig.media.trailerDurationLabel}
          </p>
        </motion.div>

        {/* Scroll-expanded Widescreen Cinema Frame */}
        <motion.div style={{ scale: frameScale, opacity: frameOpacity }}>
          <button
            type="button"
            onClick={() => onOpenTrailer(0)}
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse') return;
              const rect = e.currentTarget.getBoundingClientRect();
              setLensPos({
                x: ((e.clientX - rect.left) / rect.width) * 100,
                y: ((e.clientY - rect.top) / rect.height) * 100,
              });
            }}
            aria-label={`${filmConfig.meta.title} rəsmi treyleri izlə`}
            className="group relative block w-full aspect-[16/9] sm:aspect-[2.3/1] rounded-2xl overflow-hidden bg-[#060405] border border-[#9E1B2B]/50 hover:border-[#E0485A]/80 shadow-[0_28px_80px_rgba(0,0,0,0.75)] hover:shadow-[0_30px_90px_rgba(158,27,43,0.35)] text-left cursor-pointer transition-[border-color,box-shadow] duration-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A]"
          >
            <CinemaImage
              src={filmConfig.media.trailerPoster}
              alt={filmConfig.media.trailerPosterAlt}
              className="w-full h-full object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.045] opacity-85 group-hover:opacity-95"
            />

            {/* Measured Vignette & Dynamic Cinema Letterbox */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#060405]/92 via-[#060405]/25 to-[#060405]/50"
            />
            <div
              aria-hidden="true"
              style={{
                background: `radial-gradient(500px circle at ${lensPos.x}% ${lensPos.y}%, rgba(224,72,90,0.2), transparent 68%)`,
              }}
              className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-5 sm:h-8 bg-[#060405] transition-transform duration-700 ease-out origin-top group-hover:scale-y-75"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-5 sm:h-8 bg-[#060405] transition-transform duration-700 ease-out origin-bottom group-hover:scale-y-75"
            />

            {/* Subtle Anamorphic Flare Line on Hover */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-1/2 -translate-y-1/2 h-px anamorphic-line opacity-0 group-hover:opacity-80 transition-opacity duration-700"
            />

            {/* Minimalist Play Medallion with Dual Signal Rings */}
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6">
              <div className="relative flex items-center justify-center">
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-[#E0485A]/60 animate-beacon-ring"
                />
                <span
                  aria-hidden="true"
                  style={{ animationDelay: '1.1s' }}
                  className="absolute -inset-2 rounded-full border border-[#E0485A]/30 animate-beacon-ring"
                />
                <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-[#E0485A]/70 group-hover:border-[#F06A78] bg-[#060405]/75 backdrop-blur-sm flex items-center justify-center transition-all duration-500 group-hover:scale-110 group-hover:shadow-[0_0_46px_rgba(185,28,46,0.65)]">
                  <Play
                    className="w-6 h-6 sm:w-7 sm:h-7 text-[#F3ECEA] group-hover:text-[#F06A78] fill-current translate-x-0.5 transition-transform duration-300 group-hover:scale-110"
                    aria-hidden="true"
                  />
                </div>
              </div>
              <span className="mt-5 text-[11px] tracking-[0.32em] group-hover:tracking-[0.38em] uppercase text-[#F3ECEA] group-hover:text-[#F06A78] transition-all duration-300">
                TİZERİ İZLƏ
              </span>
            </div>

            <div className="hidden sm:flex absolute inset-x-0 bottom-11 px-10 items-center justify-between text-xs text-[#A89C9E]">
              <span className="font-display italic text-lg text-[#F3ECEA]/90">
                “{filmConfig.meta.tagline}”
              </span>
              <span className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#E0485A]">
                SƏSLİ SƏHNƏ NÜMAYİŞİ
              </span>
            </div>
          </button>
        </motion.div>
      </div>
    </section>
  );
}
