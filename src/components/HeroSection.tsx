import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Play } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

interface HeroSectionProps {
  introDone: boolean;
  onWatchTrailer: () => void;
}

export function HeroSection({ introDone, onWatchTrailer }: HeroSectionProps) {
  const dustCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [beamPos, setBeamPos] = useState({ x: 72, y: 42 });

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

    const motes = Array.from({ length: 26 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.2 + 0.3,
      vx: (Math.random() - 0.5) * 0.14,
      vy: -(Math.random() * 0.18 + 0.04),
      alpha: Math.random() * 0.3 + 0.06,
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

  const scrollToFilm = () => {
    const el = document.getElementById('film');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section
      id="top"
      onPointerMove={handlePointerMove}
      className="relative min-h-[100svh] w-full overflow-hidden flex items-end pb-16 sm:pb-24 pt-32 bg-[#050506]"
    >
      {/* Opening Shot Background with slow camera push */}
      <div className="absolute inset-0 overflow-hidden">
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

        {/* Interactive warm ambient spotlight following cursor through the fog */}
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(520px circle at ${beamPos.x}% ${beamPos.y}%, rgba(224,192,139,0.14), transparent 65%)`,
          }}
          className="absolute inset-0 pointer-events-none transition-[background] duration-300 ease-out"
        />

        {/* Measured directional scrims */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#050506]/95 via-[#050506]/48 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#050506] via-[#050506]/25 to-[#050506]/45"
        />

        <canvas
          ref={dustCanvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        <div aria-hidden="true" className="absolute inset-0 film-grain pointer-events-none" />
      </div>

      {/* Movie Poster Typography & Hook */}
      <div className="relative z-10 max-w-[1440px] mx-auto w-full px-6 sm:px-10 lg:px-14">
        <div className="max-w-3xl">
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.05 }}
            className="text-[11px] sm:text-xs tracking-[0.34em] uppercase text-[#C8A46B] mb-5"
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
            className="font-display text-[clamp(4.2rem,10.5vw,9.4rem)] font-normal leading-[0.88] text-[#F4EFE6] text-balance"
          >
            {filmConfig.meta.title}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.32 }}
            className="mt-7 font-display italic text-2xl sm:text-3xl md:text-[2.15rem] text-[#F4EFE6]/92 leading-snug max-w-xl"
          >
            “{filmConfig.meta.tagline}”
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={introDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1], delay: 0.48 }}
            className="mt-10 flex flex-wrap items-center gap-8"
          >
            <button
              type="button"
              onClick={onWatchTrailer}
              className="group inline-flex items-center gap-3.5 min-h-[48px] px-7 py-3 bg-[#68121F] hover:bg-[#821828] text-[#F4EFE6] text-[11px] tracking-[0.26em] uppercase font-medium transition-colors duration-300 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>TREYLERƏ BAX</span>
            </button>

            <button
              type="button"
              onClick={scrollToFilm}
              className="group relative min-h-[44px] py-2 text-[11px] tracking-[0.26em] uppercase text-[#F4EFE6]/85 hover:text-[#E0C08B] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
            >
              <span>FİLMİ KƏŞF ET</span>
              <span
                aria-hidden="true"
                className="block mt-1.5 h-px w-full bg-[#C8A46B]/50 group-hover:bg-[#E0C08B] transition-colors"
              />
            </button>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
