import { useEffect, useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import { ArrowDown, Play, Star } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

interface HeroSectionProps {
  introDone: boolean;
  onWatchTrailer: () => void;
}

export function HeroSection({ introDone, onWatchTrailer }: HeroSectionProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const dustCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [beamPos, setBeamPos] = useState({ x: 52, y: 48 });

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });
  const backdropY = useTransform(scrollYProgress, [0, 1], ['0%', '18%']);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.75], [1, 0.2]);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = dustCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const motes = Array.from({ length: 32 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.2 + 0.3,
      vx: (Math.random() - 0.5) * 0.14,
      vy: Math.random() * 0.38 + 0.14,
      alpha: Math.random() * 0.28 + 0.06,
    }));

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      for (const m of motes) {
        m.x += m.vx;
        m.y += m.vy;
        if (m.y > height + 10) m.y = -10;
        if (m.x < -10) m.x = width + 10;
        if (m.x > width + 10) m.x = -10;

        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(182, 214, 232, ${m.alpha})`;
        ctx.fill();
      }
      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setBeamPos({ x, y });
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section
      id="top"
      ref={sectionRef}
      onPointerMove={handlePointerMove}
      className="relative min-h-[100svh] w-full overflow-hidden flex items-end pb-14 sm:pb-20 pt-28 bg-[#050709]"
    >
      {/* Opening Shot Background with scroll parallax & slow anamorphic push */}
      <motion.div style={{ y: backdropY }} className="absolute inset-0 overflow-hidden">
        <div
          className={`w-full h-full transition-transform duration-[2200ms] ease-out ${
            introDone ? 'scale-100' : 'scale-[1.09]'
          }`}
        >
          <CinemaImage
            src={filmConfig.media.heroImage}
            alt={filmConfig.media.heroImageAlt}
            loading="eager"
            className="w-full h-full object-cover object-center animate-cinema-push opacity-92"
          />
        </div>

        {/* Oncoming night-road headlight haze */}
        <div
          aria-hidden="true"
          style={{
            transformOrigin: '49% 54%',
            background:
              'conic-gradient(from 165deg at 49% 54%, transparent 0deg, rgba(212,163,89,0.12) 14deg, rgba(21,81,110,0.1) 30deg, transparent 52deg)',
          }}
          className="absolute inset-0 pointer-events-none animate-headlight-sweep"
        />

        {/* Interactive warm streetlamp spotlight following cursor */}
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(540px circle at ${beamPos.x}% ${beamPos.y}%, rgba(212,163,89,0.13), rgba(21,81,110,0.06) 40%, transparent 70%)`,
          }}
          className="absolute inset-0 pointer-events-none transition-[background] duration-300 ease-out"
        />

        {/* Measured directional scrims */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#050709]/96 via-[#050709]/62 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#050709] via-[#050709]/34 to-[#050709]/48"
        />

        <canvas
          ref={dustCanvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        <div aria-hidden="true" className="absolute inset-0 film-grain pointer-events-none" />

        {/* Subtle 35mm Widescreen Cinema Framing Corners */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden md:block absolute inset-x-10 lg:inset-x-14 top-24 bottom-10"
        >
          <span className="absolute top-0 left-0 w-5 h-5 border-t border-l border-white/15" />
          <span className="absolute top-0 right-0 w-5 h-5 border-t border-r border-white/15" />
          <span className="absolute bottom-0 left-0 w-5 h-5 border-b border-l border-[#D4A359]/25" />
          <span className="absolute bottom-0 right-0 w-5 h-5 border-b border-r border-[#D4A359]/25" />
        </div>
      </motion.div>

      {/* Hero Cinema Information Hierarchy */}
      <motion.div
        style={{ opacity: contentOpacity }}
        className="relative z-10 max-w-[1440px] mx-auto w-full px-6 sm:px-10 lg:px-14 flex items-end justify-between gap-8"
      >
        <div className="max-w-2xl">
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.05 }}
            className="text-[11px] sm:text-xs tracking-[0.28em] uppercase text-[#D4A359] mb-4"
          >
            {filmConfig.meta.label}
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, y: 24, letterSpacing: '0.14em' }}
            animate={
              introDone
                ? { opacity: 1, y: 0, letterSpacing: '0.07em' }
                : { opacity: 0, y: 24, letterSpacing: '0.14em' }
            }
            transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1], delay: 0.14 }}
            className="font-display text-[clamp(3.8rem,9.5vw,8.6rem)] font-normal leading-[0.88] text-[#F2EFE9] text-balance"
          >
            {filmConfig.meta.title}
          </motion.h1>

          {/* Subtle Anamorphic Title Rule */}
          <motion.div
            aria-hidden="true"
            initial={{ scaleX: 0, opacity: 0 }}
            animate={introDone ? { scaleX: 1, opacity: 1 } : { scaleX: 0, opacity: 0 }}
            transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1], delay: 0.22 }}
            style={{ transformOrigin: 'left' }}
            className="mt-4 h-px w-48 sm:w-64 anamorphic-line"
          />

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1], delay: 0.26 }}
            className="mt-3 text-sm sm:text-base tracking-[0.12em] text-[#9CA8B3]"
          >
            {filmConfig.meta.directorCredit}
          </motion.p>

          {/* Unboxed Screenplay Metadata Strip (Zero-Pill Discipline) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1], delay: 0.32 }}
            className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs tracking-[0.12em] uppercase text-[#9CA8B3]"
          >
            <span className="text-[#E8C282] font-medium">
              {filmConfig.meta.genres.join(' / ')}
            </span>

            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <span className="font-mono tabular-nums text-[#F2EFE9]/90">
              {filmConfig.meta.runtimeShort}
            </span>

            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <a
              href={filmConfig.meta.imdbUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`IMDb ${filmConfig.meta.imdbRating} səhifəsini aç`}
              className="group inline-flex items-center gap-1.5 font-mono tabular-nums text-[#F2EFE9]/90 hover:text-[#E8C282] underline decoration-[#D4A359]/40 hover:decoration-[#E8C282] underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
            >
              <Star
                className="w-3 h-3 text-[#D4A359] fill-[#D4A359] transition-transform duration-200 group-hover:scale-110"
                aria-hidden="true"
              />
              <span>IMDb {filmConfig.meta.imdbRating}</span>
            </a>

            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <span className="font-mono tabular-nums text-[#F2EFE9]/90">
              {filmConfig.meta.ageRating}
            </span>
          </motion.div>

          {/* Cover Tagline */}
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1], delay: 0.38 }}
            className="mt-5 font-display italic text-xl sm:text-2xl text-[#E8C282]/95 max-w-xl leading-snug"
          >
            “{filmConfig.meta.tagline}”
          </motion.p>

          {/* Primary Actions */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1], delay: 0.52 }}
            className="mt-8 flex flex-wrap items-center gap-4 sm:gap-5"
          >
            <button
              type="button"
              onClick={() => scrollToSection('premyera')}
              className="group relative overflow-hidden inline-flex items-center justify-center min-h-[48px] px-7 py-3 bg-[#15516E] hover:bg-[#1C6A8F] border border-[#2D7DA1]/40 text-[#F2EFE9] text-[11px] tracking-[0.24em] uppercase font-medium transition-all duration-300 hover:shadow-[0_0_32px_rgba(21,81,110,0.65)] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/18 to-transparent"
              />
              <span className="relative">BİLET AL</span>
            </button>

            <button
              type="button"
              onClick={onWatchTrailer}
              className="group inline-flex items-center gap-3 min-h-[48px] px-7 py-3 border border-white/20 hover:border-[#D4A359] bg-[#090E13]/80 backdrop-blur-sm text-[#F2EFE9] hover:text-[#E8C282] text-[11px] tracking-[0.24em] uppercase font-medium transition-all duration-300 hover:shadow-[0_0_24px_rgba(212,163,89,0.18)] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
            >
              <Play
                className="w-3.5 h-3.5 fill-current transition-transform duration-300 group-hover:scale-110"
                aria-hidden="true"
              />
              <span>TREYLERƏ BAX</span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('film')}
              className="group relative min-h-[44px] px-2 py-2 text-[11px] tracking-[0.24em] uppercase text-[#9CA8B3] hover:text-[#E8C282] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
            >
              <span>FİLMİ KƏŞF ET</span>
              <span
                aria-hidden="true"
                className="block mt-1 h-px w-full bg-[#D4A359]/40 group-hover:bg-[#E8C282] transition-colors"
              />
            </button>
          </motion.div>
        </div>

        {/* Desktop Scroll Cue & Scene Coordinate */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={introDone ? { opacity: 1 } : { opacity: 0 }}
          transition={{ delay: 0.9, duration: 0.8 }}
          className="hidden lg:flex flex-col items-end gap-6 pb-2"
        >
          <p className="font-mono text-[10px] tracking-[0.26em] uppercase text-[#9CA8B3]/70">
            SƏHNƏ 42 · SON YOL
          </p>
          <button
            type="button"
            onClick={() => scrollToSection('film')}
            aria-label="Aşağı sürüşdür"
            className="flex flex-col items-center gap-3 text-[10px] tracking-[0.28em] uppercase text-[#9CA8B3] hover:text-[#E8C282] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
          >
            <span className="[writing-mode:vertical-rl] rotate-180">AŞAĞI</span>
            <motion.span
              animate={{ y: [0, 5, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              className="text-[#D4A359]"
            >
              <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
            </motion.span>
          </button>
        </motion.div>
      </motion.div>
    </section>
  );
}
