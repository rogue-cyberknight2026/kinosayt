import { useEffect, useRef } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowDown, Clock, Play, Star } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

interface HeroSectionProps {
  introDone: boolean;
  onWatchTrailer: () => void;
  onOpenTicketPage: () => void;
}

export function HeroSection({ introDone, onWatchTrailer, onOpenTicketPage }: HeroSectionProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const dustCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotionRef = useRef(false);
  const prevPointerRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });
  const backdropY = useTransform(scrollYProgress, [0, 1], ['0%', '18%']);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.75], [1, 0.2]);

  // Normalized cursor (-1..1) and spotlight percentage (0..100)
  const rawShiftX = useMotionValue(0);
  const rawShiftY = useMotionValue(0);
  const rawTiltX = useMotionValue(0);
  const rawTiltY = useMotionValue(0);
  const rawJitterX = useMotionValue(0);
  const rawJitterY = useMotionValue(0);
  const rawJitterRot = useMotionValue(0);
  const beamX = useMotionValue(52);
  const beamY = useMotionValue(48);

  const shiftX = useSpring(rawShiftX, { stiffness: 150, damping: 18, mass: 0.7 });
  const shiftY = useSpring(rawShiftY, { stiffness: 150, damping: 18, mass: 0.7 });
  const tiltX = useSpring(rawTiltX, { stiffness: 160, damping: 20, mass: 0.7 });
  const tiltY = useSpring(rawTiltY, { stiffness: 160, damping: 20, mass: 0.7 });

  // Underdamped micro-tremor springs so rapid mouse movement sends a tactile shudder through the frame
  const jitterX = useSpring(rawJitterX, { stiffness: 520, damping: 10, mass: 0.32 });
  const jitterY = useSpring(rawJitterY, { stiffness: 520, damping: 10, mass: 0.32 });
  const jitterRot = useSpring(rawJitterRot, { stiffness: 460, damping: 11, mass: 0.35 });

  const combinedX = useTransform([shiftX, jitterX], ([sx, jx]) => (sx as number) + (jx as number));
  const combinedY = useTransform([shiftY, jitterY], ([sy, jy]) => (sy as number) + (jy as number));
  const spotlightBackground = useMotionTemplate`radial-gradient(540px circle at ${beamX}% ${beamY}%, rgba(185,28,46,0.22), rgba(110,14,24,0.09) 42%, transparent 72%)`;

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    prefersReducedMotionRef.current = prefersReduced;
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
        ctx.fillStyle = `rgba(240, 140, 152, ${m.alpha})`;
        ctx.fill();
      }
      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const pctX = ((e.clientX - rect.left) / rect.width) * 100;
    const pctY = ((e.clientY - rect.top) / rect.height) * 100;
    beamX.set(pctX);
    beamY.set(pctY);

    if (prefersReducedMotionRef.current) return;

    const normX = (pctX / 100 - 0.5) * 2; // -1 .. 1
    const normY = (pctY / 100 - 0.5) * 2; // -1 .. 1

    rawShiftX.set(-normX * 18);
    rawShiftY.set(-normY * 14);
    rawTiltY.set(normX * 1.8);
    rawTiltX.set(-normY * 1.4);

    // Kinetic micro-tremor proportional to pointer speed
    const now = performance.now();
    const prev = prevPointerRef.current;
    if (prev) {
      const dt = Math.max(8, now - prev.at);
      const vx = ((e.clientX - prev.x) / dt) * 16;
      const vy = ((e.clientY - prev.y) / dt) * 16;
      const clamp = (val: number, max: number) => Math.max(-max, Math.min(max, val));
      const signFlip = Math.sin(now * 0.08) >= 0 ? 1 : -1;

      rawJitterX.set(clamp(vx * 0.42 + signFlip * Math.min(6, Math.hypot(vx, vy) * 0.18), 11));
      rawJitterY.set(clamp(vy * 0.42 - signFlip * Math.min(5, Math.hypot(vx, vy) * 0.15), 9));
      rawJitterRot.set(clamp((vx - vy) * 0.032 * signFlip, 0.75));
    }
    prevPointerRef.current = { x: e.clientX, y: e.clientY, at: now };

    if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(() => {
      rawJitterX.set(0);
      rawJitterY.set(0);
      rawJitterRot.set(0);
    }, 65);
  };

  const handlePointerLeave = () => {
    prevPointerRef.current = null;
    rawShiftX.set(0);
    rawShiftY.set(0);
    rawTiltX.set(0);
    rawTiltY.set(0);
    rawJitterX.set(0);
    rawJitterY.set(0);
    rawJitterRot.set(0);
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
      onPointerLeave={handlePointerLeave}
      className="relative min-h-[100svh] w-full overflow-hidden flex items-end pb-14 sm:pb-20 pt-28 bg-[#060405]"
    >
      {/* Opening Shot Background with scroll parallax, mouse depth & reactive tremor */}
      <motion.div
        style={{ y: backdropY, perspective: 1200 }}
        className="absolute inset-0 overflow-hidden"
      >
        <motion.div
          style={{
            x: combinedX,
            y: combinedY,
            rotateX: tiltX,
            rotateY: tiltY,
            rotateZ: jitterRot,
          }}
          className="w-full h-full scale-[1.07] will-change-transform"
        >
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
        </motion.div>

        {/* Oncoming night-road headlight haze (crimson brake-light & dark noir atmosphere) */}
        <div
          aria-hidden="true"
          style={{
            transformOrigin: '49% 54%',
            background:
              'conic-gradient(from 165deg at 49% 54%, transparent 0deg, rgba(185,28,46,0.16) 14deg, rgba(110,14,24,0.1) 30deg, transparent 52deg)',
          }}
          className="absolute inset-0 pointer-events-none animate-headlight-sweep"
        />

        {/* Interactive crimson spotlight following cursor */}
        <motion.div
          aria-hidden="true"
          style={{ background: spotlightBackground }}
          className="absolute inset-0 pointer-events-none"
        />

        {/* Measured directional scrims */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#060405]/96 via-[#060405]/62 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#060405] via-[#060405]/34 to-[#060405]/48"
        />

        <canvas
          ref={dustCanvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        <div aria-hidden="true" className="absolute inset-0 film-grain pointer-events-none" />

        {/* Ambient breathing crimson fog glow */}
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.35, 0.72, 0.35], scale: [0.97, 1.04, 0.97] }}
          transition={{ duration: 7.5, repeat: Infinity, ease: 'easeInOut' }}
          style={{
            background:
              'radial-gradient(680px circle at 28% 68%, rgba(158,27,43,0.22), rgba(110,14,24,0.08) 45%, transparent 72%)',
          }}
          className="absolute inset-0 pointer-events-none"
        />

        {/* Subtle 35mm Widescreen Cinema Framing Corners */}
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0, scale: 1.03 }}
          animate={introDone ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 1.03 }}
          transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1], delay: 0.25 }}
          className="pointer-events-none hidden md:block absolute inset-x-10 lg:inset-x-14 top-24 bottom-10"
        >
          <span className="absolute top-0 left-0 w-6 h-6 border-t border-l border-white/18" />
          <span className="absolute top-0 right-0 w-6 h-6 border-t border-r border-white/18" />
          <span className="absolute bottom-0 left-0 w-6 h-6 border-b border-l border-[#E0485A]/45" />
          <span className="absolute bottom-0 right-0 w-6 h-6 border-b border-r border-[#E0485A]/45" />
        </motion.div>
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
            className="text-[11px] sm:text-xs tracking-[0.28em] uppercase text-[#E0485A] mb-4"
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
            className="font-display text-[clamp(3.8rem,9.5vw,8.6rem)] font-normal leading-[0.88] text-[#F3ECEA] text-balance drop-shadow-[0_14px_42px_rgba(0,0,0,0.85)]"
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
            className="mt-3 text-sm sm:text-base tracking-[0.12em] text-[#A89C9E]"
          >
            {filmConfig.meta.directorCredit}
          </motion.p>

          {/* Rounded Animated Crimson Metadata Badges */}
          <div className="mt-5 flex flex-wrap items-center gap-2.5 text-[11px] tracking-[0.16em] uppercase">
            <motion.span
              initial={{ opacity: 0, y: 12, scale: 0.92 }}
              animate={
                introDone
                  ? { opacity: 1, y: 0, scale: 1 }
                  : { opacity: 0, y: 12, scale: 0.92 }
              }
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.3 }}
              whileHover={{ y: -2, scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
              className="group relative overflow-hidden inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-[#9E1B2B]/30 via-[#18070B]/90 to-[#0D0709]/90 backdrop-blur-md border border-[#E0485A]/50 hover:border-[#F06A78] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_20px_rgba(158,27,43,0.22)] hover:shadow-[0_0_26px_rgba(224,72,90,0.42)] text-[#F06A78] font-medium transition-[border-color,box-shadow] duration-300 select-none"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-[#F06A78]/20 to-transparent"
              />
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E0485A] opacity-65" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F06A78]" />
              </span>
              <span className="relative">{filmConfig.meta.genres.join(' / ')}</span>
            </motion.span>

            <motion.span
              initial={{ opacity: 0, y: 12, scale: 0.92 }}
              animate={
                introDone
                  ? { opacity: 1, y: 0, scale: 1 }
                  : { opacity: 0, y: 12, scale: 0.92 }
              }
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.38 }}
              whileHover={{ y: -2, scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
              className="group relative overflow-hidden inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0D0709]/85 backdrop-blur-md border border-white/15 hover:border-[#E0485A]/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:shadow-[0_0_22px_rgba(224,72,90,0.25)] font-mono tabular-nums text-[#F3ECEA]/90 transition-[border-color,box-shadow] duration-300 select-none"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/14 to-transparent"
              />
              <Clock
                className="relative w-3 h-3 text-[#E0485A] transition-transform duration-500 group-hover:rotate-45"
                aria-hidden="true"
              />
              <span className="relative">{filmConfig.meta.runtimeShort}</span>
            </motion.span>

            <motion.a
              href={filmConfig.meta.imdbUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`IMDb ${filmConfig.meta.imdbRating} səhifəsini aç`}
              initial={{ opacity: 0, y: 12, scale: 0.92 }}
              animate={
                introDone
                  ? { opacity: 1, y: 0, scale: 1 }
                  : { opacity: 0, y: 12, scale: 0.92 }
              }
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.46 }}
              whileHover={{ y: -2, scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
              className="group relative overflow-hidden inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0D0709]/85 backdrop-blur-md border border-white/15 hover:border-[#E0485A] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:shadow-[0_0_24px_rgba(224,72,90,0.35)] font-mono tabular-nums text-[#F3ECEA]/90 hover:text-[#F06A78] transition-[border-color,color,box-shadow] duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-[#F06A78]/20 to-transparent"
              />
              <motion.span
                aria-hidden="true"
                animate={{ scale: [1, 1.18, 1] }}
                transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                className="relative inline-flex"
              >
                <Star
                  className="w-3 h-3 text-[#E0485A] fill-[#E0485A] transition-transform duration-300 group-hover:rotate-12"
                  aria-hidden="true"
                />
              </motion.span>
              <span className="relative">IMDb {filmConfig.meta.imdbRating}</span>
            </motion.a>

            <motion.span
              initial={{ opacity: 0, y: 12, scale: 0.92 }}
              animate={
                introDone
                  ? {
                      opacity: 1,
                      y: 0,
                      scale: 1,
                      boxShadow: [
                        'inset 0 1px 0 rgba(255,255,255,0.08), 0 0 14px rgba(185,28,46,0.18)',
                        'inset 0 1px 0 rgba(255,255,255,0.08), 0 0 24px rgba(224,72,90,0.38)',
                        'inset 0 1px 0 rgba(255,255,255,0.08), 0 0 14px rgba(185,28,46,0.18)',
                      ],
                    }
                  : { opacity: 0, y: 12, scale: 0.92 }
              }
              transition={{
                opacity: { duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.54 },
                y: { duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.54 },
                scale: { duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.54 },
                boxShadow: { duration: 3.4, repeat: Infinity, ease: 'easeInOut', delay: 1.1 },
              }}
              whileHover={{ y: -2, scale: 1.05 }}
              whileTap={{ scale: 0.97 }}
              className="group relative overflow-hidden inline-flex items-center px-4 py-2 rounded-full bg-gradient-to-r from-[#18070B]/95 to-[#0D0709]/90 backdrop-blur-md border border-[#B91C2E]/65 hover:border-[#F06A78] font-mono tabular-nums text-[#F3ECEA] transition-colors duration-300 select-none"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-[#F06A78]/20 to-transparent"
              />
              <span className="relative">{filmConfig.meta.ageRating}</span>
            </motion.span>
          </div>

          {/* Cover Tagline */}
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1], delay: 0.38 }}
            className="mt-5 font-display italic text-xl sm:text-2xl text-[#F06A78]/95 max-w-xl leading-snug"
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
              onClick={onOpenTicketPage}
              className="group relative overflow-hidden inline-flex items-center justify-center min-h-[48px] px-7 py-3 bg-[#9E1B2B] hover:bg-[#B91C2E] border border-[#E0485A]/45 text-[#F3ECEA] text-[11px] tracking-[0.24em] uppercase font-medium transition-all duration-300 hover:shadow-[0_0_32px_rgba(185,28,46,0.65)] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A]"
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
              className="group inline-flex items-center gap-3 min-h-[48px] px-7 py-3 border border-white/20 hover:border-[#E0485A] bg-[#0D0709]/80 backdrop-blur-sm text-[#F3ECEA] hover:text-[#F06A78] text-[11px] tracking-[0.24em] uppercase font-medium transition-all duration-300 hover:shadow-[0_0_24px_rgba(224,72,90,0.22)] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A]"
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
              className="group relative min-h-[44px] px-2 py-2 text-[11px] tracking-[0.24em] uppercase text-[#A89C9E] hover:text-[#F06A78] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A]"
            >
              <span>FİLMİ KƏŞF ET</span>
              <span
                aria-hidden="true"
                className="block mt-1 h-px w-full bg-[#E0485A]/45 group-hover:bg-[#F06A78] transition-colors"
              />
            </button>
          </motion.div>
        </div>

        {/* Desktop Scroll Cue & Scene Coordinate */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={introDone ? { opacity: 1 } : { opacity: 0 }}
          transition={{ delay: 0.9, duration: 0.8 }}
          className="hidden lg:flex flex-col items-end gap-5 pb-2"
        >
          <span className="px-3 py-1 rounded-full border border-[#E0485A]/35 bg-[#0D0709]/80 backdrop-blur-sm font-mono text-[10px] tracking-[0.22em] uppercase text-[#F06A78]">
            PREMYERA · {filmConfig.premiere.date}
          </span>
          <p className="font-mono text-[10px] tracking-[0.26em] uppercase text-[#A89C9E]/75">
            SƏHNƏ 42 · SON YOL
          </p>
          <button
            type="button"
            onClick={() => scrollToSection('film')}
            aria-label="Aşağı sürüşdür"
            className="flex flex-col items-center gap-3 text-[10px] tracking-[0.28em] uppercase text-[#A89C9E] hover:text-[#F06A78] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A]"
          >
            <span className="[writing-mode:vertical-rl] rotate-180">AŞAĞI</span>
            <motion.span
              aria-hidden="true"
              animate={{ scaleY: [0.35, 1, 0.35], opacity: [0.35, 0.9, 0.35] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: 'top' }}
              className="w-px h-8 bg-gradient-to-b from-[#E0485A] to-transparent"
            />
            <motion.span
              animate={{ y: [0, 5, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              className="text-[#E0485A]"
            >
              <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
            </motion.span>
          </button>
        </motion.div>
      </motion.div>
    </section>
  );
}
