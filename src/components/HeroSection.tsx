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
  const [beamPos, setBeamPos] = useState({ x: 72, y: 42 });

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

    const motes = Array.from({ length: 30 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.3 + 0.35,
      vx: (Math.random() - 0.5) * 0.16,
      vy: -(Math.random() * 0.2 + 0.05),
      alpha: Math.random() * 0.34 + 0.08,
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
        if (m.y < -10) m.y = height + 10;
        if (m.x < -10) m.x = width + 10;
        if (m.x > width + 10) m.x = -10;

        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224, 192, 139, ${m.alpha})`;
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
      className="relative min-h-[100svh] w-full overflow-hidden flex items-end pb-14 sm:pb-20 pt-28 bg-[#050506]"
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
            className="w-full h-full object-cover object-center animate-cinema-push opacity-90"
          />
        </div>

        {/* Distant sweeping lighthouse beam cutting through Caspian mist */}
        <div
          aria-hidden="true"
          style={{
            transformOrigin: '78% 36%',
            background:
              'conic-gradient(from 235deg at 78% 36%, transparent 0deg, rgba(224,192,139,0.12) 18deg, rgba(244,239,230,0.05) 32deg, transparent 52deg)',
          }}
          className="absolute inset-0 pointer-events-none animate-lighthouse-sweep"
        />

        {/* Interactive warm ambient spotlight following cursor */}
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(540px circle at ${beamPos.x}% ${beamPos.y}%, rgba(224,192,139,0.14), transparent 65%)`,
          }}
          className="absolute inset-0 pointer-events-none transition-[background] duration-300 ease-out"
        />

        {/* Measured directional scrims */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#050506]/96 via-[#050506]/60 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#050506] via-[#050506]/32 to-[#050506]/45"
        />

        <canvas
          ref={dustCanvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        <div aria-hidden="true" className="absolute inset-0 film-grain pointer-events-none" />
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
            className="text-[11px] sm:text-xs tracking-[0.3em] uppercase text-[#C8A46B] mb-4"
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
            className="font-display text-[clamp(3.8rem,9.5vw,8.6rem)] font-normal leading-[0.88] text-[#F4EFE6] text-balance"
          >
            {filmConfig.meta.title}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1], delay: 0.24 }}
            className="mt-3 text-sm sm:text-base tracking-[0.14em] text-[#A8A095]"
          >
            {filmConfig.meta.directorCredit}
          </motion.p>

          {/* Unboxed Editorial Metadata Strip (Zero-Pill Discipline) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1], delay: 0.32 }}
            className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs tracking-[0.12em] uppercase text-[#A8A095]"
          >
            <a
              href={filmConfig.meta.imdbUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="IMDb səhifəsinə keçid"
              className="inline-flex items-center gap-1.5 text-[#E0C08B] hover:text-[#F4EFE6] font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
            >
              <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span className="tabular-nums">{filmConfig.meta.imdbDisplay}</span>
            </a>

            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <span className="font-mono tabular-nums text-[#F4EFE6]/90">
              {filmConfig.meta.ageRating}
            </span>

            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <span className="font-mono tabular-nums text-[#F4EFE6]/85">
              {filmConfig.meta.runtimeShort}
            </span>

            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <span className="text-[#F4EFE6]/85">{filmConfig.meta.genres.join(' / ')}</span>
          </motion.div>

          {/* Brief 2-line Story Hook */}
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.42 }}
            className="mt-6 text-sm sm:text-base leading-[1.75] text-[#F4EFE6]/85 max-w-xl"
          >
            {filmConfig.meta.heroSynopsis}
          </motion.p>

          {/* Primary Actions */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1], delay: 0.52 }}
            className="mt-9 flex flex-wrap items-center gap-4 sm:gap-5"
          >
            <button
              type="button"
              onClick={() => scrollToSection('premyera')}
              className="inline-flex items-center justify-center min-h-[48px] px-7 py-3 bg-[#68121F] hover:bg-[#821828] text-[#F4EFE6] text-[11px] tracking-[0.24em] uppercase font-medium transition-all duration-300 hover:shadow-[0_0_28px_rgba(104,18,31,0.55)] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
            >
              BİLET AL
            </button>

            <button
              type="button"
              onClick={onWatchTrailer}
              className="inline-flex items-center gap-3 min-h-[48px] px-7 py-3 border border-white/20 hover:border-[#C8A46B] bg-[#0B0B0D]/75 text-[#F4EFE6] hover:text-[#E0C08B] text-[11px] tracking-[0.24em] uppercase font-medium transition-colors duration-300 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>TREYLERƏ BAX</span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('film')}
              className="group relative min-h-[44px] px-2 py-2 text-[11px] tracking-[0.24em] uppercase text-[#A8A095] hover:text-[#E0C08B] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
            >
              <span>FİLMİ KƏŞF ET</span>
              <span
                aria-hidden="true"
                className="block mt-1 h-px w-full bg-[#C8A46B]/40 group-hover:bg-[#E0C08B] transition-colors"
              />
            </button>
          </motion.div>
        </div>

        {/* Desktop Scroll Cue */}
        <motion.button
          type="button"
          onClick={() => scrollToSection('film')}
          initial={{ opacity: 0 }}
          animate={introDone ? { opacity: 1 } : { opacity: 0 }}
          transition={{ delay: 0.9, duration: 0.8 }}
          aria-label="Aşağı sürüşdür"
          className="hidden lg:flex flex-col items-center gap-3 text-[10px] tracking-[0.28em] uppercase text-[#A8A095] hover:text-[#E0C08B] transition-colors cursor-pointer pb-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
        >
          <span className="[writing-mode:vertical-rl] rotate-180">AŞAĞI</span>
          <motion.span
            animate={{ y: [0, 5, 0] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            className="text-[#C8A46B]"
          >
            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
          </motion.span>
        </motion.button>
      </motion.div>
    </section>
  );
}
