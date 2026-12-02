import { useEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useTransform,
} from 'motion/react';
import { ChevronLeft, ChevronRight, RotateCw } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

const STACK_SPRING = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 27,
  mass: 0.85,
};

const FLIP_SPRING = {
  type: 'spring' as const,
  stiffness: 240,
  damping: 23,
  mass: 0.85,
};

const AUTO_ADVANCE_MS = 4400;

export function CastCrewSection() {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [sheenPos, setSheenPos] = useState({ x: 50, y: 30 });
  const mobileDragX = useMotionValue(0);
  const mobileDragRotate = useTransform(mobileDragX, [-220, 0, 220], [-9, 0, 9]);
  const mobileDidDragRef = useRef(false);
  const mobileDragSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    active: boolean;
    abortedForScroll: boolean;
    target: HTMLElement;
  } | null>(null);

  const desktopDragX = useMotionValue(0);
  const desktopDragRotate = useTransform(desktopDragX, [-260, 0, 260], [-7, 0, 7]);
  const desktopDidDragRef = useRef(false);
  const desktopDragSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startTime: number;
    active: boolean;
    target: HTMLElement;
  } | null>(null);

  const total = filmConfig.cast.length;

  const goToIndex = (nextIdx: number) => {
    mobileDragX.set(0);
    desktopDragX.set(0);
    setIsFlipped(false);
    setActiveIndex(nextIdx);
  };

  const goNext = () => {
    mobileDragX.set(0);
    desktopDragX.set(0);
    setIsFlipped(false);
    setActiveIndex((prev) => (prev + 1) % total);
  };

  const goPrev = () => {
    mobileDragX.set(0);
    desktopDragX.set(0);
    setIsFlipped(false);
    setActiveIndex((prev) => (prev - 1 + total) % total);
  };

  useEffect(() => {
    if (!isFlipped) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFlipped(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFlipped]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || isPaused || isDragging || isFlipped) return;

    const timer = window.setInterval(() => {
      mobileDragX.set(0);
      desktopDragX.set(0);
      setIsFlipped(false);
      setActiveIndex((prev) => (prev + 1) % total);
    }, AUTO_ADVANCE_MS);

    return () => window.clearInterval(timer);
  }, [isPaused, isDragging, isFlipped, activeIndex, total, mobileDragX, desktopDragX]);

  const handleMobilePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    isFront: boolean
  ) => {
    if (!isFront) return;
    mobileDidDragRef.current = false;
    mobileDragSessionRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      active: false,
      abortedForScroll: false,
      target: e.currentTarget,
    };
  };

  const handleMobilePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const session = mobileDragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId || session.abortedForScroll) return;

    const dx = e.clientX - session.startX;
    const dy = e.clientY - session.startY;

    if (!session.active) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        session.abortedForScroll = true;
        return;
      }
      if (Math.abs(dx) < 10) return;

      session.active = true;
      mobileDidDragRef.current = true;
      setIsDragging(true);
      try {
        session.target.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }
    }

    mobileDragX.set(dx);
  };

  const handleMobilePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    const session = mobileDragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    mobileDragSessionRef.current = null;

    if (!session.active) return;

    try {
      if (session.target.hasPointerCapture(e.pointerId)) {
        session.target.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release failure
    }

    const dx = e.clientX - session.startX;
    const dt = Math.max(performance.now() - session.startTime, 16);
    const vx = (dx / dt) * 1000;
    const swiped = Math.abs(dx) > 38 || Math.abs(vx) > 200;

    setIsDragging(false);

    if (swiped) {
      if (dx < 0) goNext();
      else goPrev();
    } else {
      animate(mobileDragX, 0, STACK_SPRING);
    }

    window.setTimeout(() => {
      mobileDidDragRef.current = false;
    }, 60);
  };

  const handleDesktopPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    isFront: boolean
  ) => {
    if (!isFront || (e.pointerType === 'mouse' && e.button !== 0)) return;
    desktopDidDragRef.current = false;
    desktopDragSessionRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startTime: performance.now(),
      active: false,
      target: e.currentTarget,
    };
  };

  const handleDesktopPointerMove = (
    e: React.PointerEvent<HTMLButtonElement>,
    isFront: boolean,
    cardFlipped: boolean
  ) => {
    if (isFront && e.pointerType === 'mouse' && !cardFlipped) {
      const rect = e.currentTarget.getBoundingClientRect();
      setSheenPos({
        x: ((e.clientX - rect.left) / rect.width) * 100,
        y: ((e.clientY - rect.top) / rect.height) * 100,
      });
    }

    const session = desktopDragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;

    const dx = e.clientX - session.startX;
    if (!session.active) {
      if (Math.abs(dx) < 8) return;
      session.active = true;
      desktopDidDragRef.current = true;
      setIsDragging(true);
      try {
        session.target.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic pointers
      }
    }

    desktopDragX.set(dx);
  };

  const handleDesktopPointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    const session = desktopDragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    desktopDragSessionRef.current = null;

    if (!session.active) return;

    try {
      if (session.target.hasPointerCapture(e.pointerId)) {
        session.target.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release failure
    }

    const dx = e.clientX - session.startX;
    const dt = Math.max(performance.now() - session.startTime, 16);
    const vx = (dx / dt) * 1000;
    const swiped = Math.abs(dx) > 48 || Math.abs(vx) > 260;

    setIsDragging(false);

    if (swiped) {
      if (dx < 0) goNext();
      else goPrev();
    } else {
      animate(desktopDragX, 0, STACK_SPRING);
    }

    window.setTimeout(() => {
      desktopDidDragRef.current = false;
    }, 60);
  };

  return (
    <section id="cast" className="relative py-24 sm:py-36 bg-[#060405] overflow-x-clip">
      <div aria-hidden="true" className="editorial-divider absolute top-0 inset-x-0" />

      {/* Ambient Crimson Cinema Stage Glow behind Portrait Deck */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.65, 1, 0.65], scale: [0.98, 1.03, 0.98] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute inset-x-0 top-24 h-[620px]"
        style={{
          background:
            'radial-gradient(640px circle at 50% 45%, rgba(158, 27, 43, 0.22), rgba(224, 72, 90, 0.06) 45%, transparent 72%)',
        }}
      />

      <div className="relative z-10 max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          className="mb-12 sm:mb-16"
        >
          <p className="text-[11px] tracking-[0.3em] uppercase text-[#E0485A] mb-3">
            03 · OBRAZLAR VƏ MÜƏLLİF
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-normal text-[#F3ECEA] text-balance">
            Hekayənin Mərkəzindəki Üzlər
          </h2>
        </motion.div>

        {/* MOBILE: Stacked & Swipeable Quizlet-Flip Deck */}
        <div
          className="md:hidden"
          onTouchStart={() => setIsPaused(true)}
          onTouchEnd={() => setIsPaused(false)}
        >
          <div
            style={{ perspective: '1200px' }}
            className="relative h-[450px] w-full max-w-[340px] mx-auto select-none touch-pan-y"
          >
            {filmConfig.cast.map((person, idx) => {
              const stackPos = (idx - activeIndex + total) % total;
              const isFront = stackPos === 0;
              const cardFlipped = isFront && isFlipped;

              const targetY = stackPos * 16;
              const targetScale = 1 - stackPos * 0.06;
              const targetOpacity =
                stackPos === 0 ? 1 : stackPos === 1 ? 0.82 : stackPos === 2 ? 0.56 : 0;
              const zIndex = total - stackPos;

              return (
                <motion.article
                  key={person.id}
                  style={{
                    zIndex,
                    transformOrigin: 'bottom center',
                    transformStyle: 'preserve-3d',
                    pointerEvents: stackPos > 2 ? 'none' : 'auto',
                  }}
                  animate={{
                    y: targetY,
                    scale: targetScale,
                    opacity: targetOpacity,
                  }}
                  transition={STACK_SPRING}
                  className="absolute inset-0"
                >
                  <motion.div
                    style={{
                      x: isFront ? mobileDragX : 0,
                      rotate: isFront ? mobileDragRotate : 0,
                      transformOrigin: 'bottom center',
                      transformStyle: 'preserve-3d',
                    }}
                    className="relative w-full h-full"
                  >
                    <button
                      type="button"
                      tabIndex={isFront ? 0 : -1}
                      onPointerDown={(e) => handleMobilePointerDown(e, isFront)}
                      onPointerMove={isFront ? handleMobilePointerMove : undefined}
                      onPointerUp={isFront ? handleMobilePointerEnd : undefined}
                      onPointerCancel={isFront ? handleMobilePointerEnd : undefined}
                      onClick={() => {
                        if (mobileDidDragRef.current) return;
                        if (isFront) {
                          setIsFlipped((prev) => !prev);
                        } else {
                          goToIndex(idx);
                        }
                      }}
                      aria-label={
                        isFront
                          ? `${person.name} — ${cardFlipped ? 'ön üzü göstər' : 'kartı çevir'}`
                          : `${person.name} kartını önə gətir`
                      }
                      style={{
                        perspective: '1200px',
                        transformStyle: 'preserve-3d',
                        WebkitTapHighlightColor: 'transparent',
                      }}
                      className="relative block w-full h-full text-left touch-pan-y select-none cursor-pointer focus-visible:outline-none"
                    >
                      <motion.div
                        animate={{ rotateY: cardFlipped ? 180 : 0 }}
                        transition={FLIP_SPRING}
                        style={{ transformStyle: 'preserve-3d' }}
                        className="relative w-full h-full"
                      >
                    {/* FRONT FACE (Portrait) */}
                    <div
                      style={{
                        backfaceVisibility: 'hidden',
                        WebkitBackfaceVisibility: 'hidden',
                        transform: 'rotateY(0deg)',
                        pointerEvents: cardFlipped ? 'none' : 'auto',
                      }}
                      className={`absolute inset-0 rounded-[26px] overflow-hidden bg-[#0D0709] border shadow-[0_22px_50px_rgba(0,0,0,0.75)] ${
                        isFront ? 'border-[#B91C2E]' : 'border-white/12'
                      }`}
                    >
                      <CinemaImage
                        src={person.image}
                        alt={`${person.name} — ${person.role}`}
                        fallbackTitle={person.name}
                        className="w-full h-full object-cover object-top pointer-events-none"
                      />

                      <div
                        aria-hidden="true"
                        className="absolute inset-0 transition-opacity duration-300 pointer-events-none"
                        style={{
                          background: isFront
                            ? 'linear-gradient(to top, rgba(6,4,5,0.95) 8%, rgba(6,4,5,0.34) 48%, transparent 100%)'
                            : 'rgba(6, 4, 5, 0.48)',
                        }}
                      />

                      {isFront && (
                        <div className="absolute top-4 right-4 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#060405]/75 border border-white/15 text-[9px] tracking-[0.2em] uppercase text-[#F06A78] pointer-events-none">
                          <RotateCw className="w-2.5 h-2.5" aria-hidden="true" />
                          <span>ÇEVİR</span>
                        </div>
                      )}

                      <div className="absolute inset-x-0 bottom-0 p-6 pointer-events-none">
                        <p className="text-[10px] tracking-[0.24em] uppercase text-[#E0485A] mb-1">
                          {person.role} · {person.ageLabel}
                        </p>
                        <h3 className="font-display text-3xl text-[#F3ECEA] leading-tight">
                          {person.name}
                        </h3>
                        <p className="mt-2.5 font-display italic text-base text-[#F3ECEA]/90 leading-snug">
                          {person.hookLine}
                        </p>
                      </div>
                    </div>

                    {/* BACK FACE (Quizlet Dossier Reveal) */}
                    <div
                      style={{
                        backfaceVisibility: 'hidden',
                        WebkitBackfaceVisibility: 'hidden',
                        transform: 'rotateY(180deg)',
                        pointerEvents: cardFlipped ? 'auto' : 'none',
                      }}
                      className="absolute inset-0 rounded-[26px] overflow-hidden bg-gradient-to-b from-[#17080C] via-[#0C0507] to-[#060405] border border-[#B91C2E] shadow-[0_24px_60px_rgba(158,27,43,0.35)] p-6 flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10px] tracking-[0.22em] uppercase text-[#E0485A] truncate">
                          {person.role} · {person.ageLabel}
                        </p>
                        <span className="inline-flex items-center gap-1 text-[9px] tracking-[0.2em] uppercase text-[#F06A78] shrink-0">
                          <RotateCw className="w-3 h-3" aria-hidden="true" />
                          <span>ÖN ÜZ</span>
                        </span>
                      </div>

                      <div className="my-auto py-3">
                        <h3 className="font-display text-3xl text-[#F3ECEA] leading-tight">
                          {person.name}
                        </h3>
                        <p className="mt-1 text-xs text-[#A89C9E]">{person.characterName}</p>
                        <div aria-hidden="true" className="h-px w-12 bg-[#B91C2E] my-3.5" />
                        <p className="font-display italic text-base text-[#F06A78] leading-snug">
                          {person.hookLine}
                        </p>
                        <p className="mt-3 text-xs leading-relaxed text-[#A89C9E]">
                          {person.bio}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#E0485A]/90 truncate">
                          {person.keyScene}
                        </span>
                        <span className="text-[10px] tracking-[0.16em] uppercase text-[#A89C9E] shrink-0">
                          Toxun & Çevir
                        </span>
                      </div>
                    </div>
                      </motion.div>
                    </button>
                  </motion.div>
                </motion.article>
              );
            })}
          </div>

          <div className="mt-12 max-w-[340px] mx-auto space-y-3 px-2">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Əvvəlki obraz"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F3ECEA] hover:border-[#E0485A] hover:text-[#F06A78] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span className="font-mono text-xs tabular-nums text-[#E0485A]">
                {String(activeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
              </span>

              <button
                type="button"
                onClick={goNext}
                aria-label="Növbəti obraz"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F3ECEA] hover:border-[#E0485A] hover:text-[#F06A78] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="h-[2px] w-full bg-white/10 overflow-hidden">
              {!isPaused && !isDragging && !isFlipped && (
                <motion.div
                  key={`m-bar-${activeIndex}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                  style={{ transformOrigin: 'left' }}
                  className="h-full bg-[#B91C2E]"
                />
              )}
            </div>
          </div>
        </div>

        {/* TABLET & DESKTOP: 3D Spatial Layered CoverFlow + Quizlet 3D Card Flip */}
        <div
          className="hidden md:block"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          <div
            style={{ perspective: '1500px' }}
            className="relative h-[520px] lg:h-[580px] w-full max-w-5xl mx-auto flex items-center justify-center select-none"
          >
            {filmConfig.cast.map((person, idx) => {
              let rel = (idx - activeIndex + total) % total;
              if (rel > total / 2) rel -= total;

              const isFront = rel === 0;
              const isSide = Math.abs(rel) === 1;
              const cardFlipped = isFront && isFlipped;
              const targetX = rel * 245;
              const targetScale = isFront ? 1 : isSide ? 0.84 : 0.72;
              const targetRotateY = rel * -14;
              const targetOpacity = isFront ? 1 : isSide ? 0.64 : 0;
              const zIndex = isFront ? 30 : isSide ? 15 : 5;

              return (
                <motion.div
                  key={person.id}
                  style={{
                    zIndex,
                    transformStyle: 'preserve-3d',
                    pointerEvents: isFront || isSide ? 'auto' : 'none',
                  }}
                  animate={{
                    x: targetX,
                    scale: targetScale,
                    opacity: targetOpacity,
                    rotateY: targetRotateY,
                  }}
                  transition={STACK_SPRING}
                  className="absolute w-[340px] lg:w-[390px] aspect-[3/4]"
                >
                  <motion.div
                    style={{
                      x: isFront ? desktopDragX : 0,
                      rotate: isFront ? desktopDragRotate : 0,
                      transformStyle: 'preserve-3d',
                    }}
                    className="relative w-full h-full"
                  >
                    <button
                      type="button"
                      tabIndex={isFront || isSide ? 0 : -1}
                      onPointerDown={(e) => handleDesktopPointerDown(e, isFront)}
                      onPointerMove={(e) => handleDesktopPointerMove(e, isFront, cardFlipped)}
                      onPointerUp={handleDesktopPointerEnd}
                      onPointerCancel={handleDesktopPointerEnd}
                      onClick={() => {
                        if (desktopDidDragRef.current) return;
                        if (isFront) {
                          setIsFlipped((prev) => !prev);
                        } else {
                          goToIndex(idx);
                        }
                      }}
                      aria-label={
                        isFront
                          ? `${person.name} — ${cardFlipped ? 'ön üzü göstər' : 'kartı çevir və dosyenı gör'}`
                          : `${person.name} kartını önə gətir`
                      }
                      style={{
                        perspective: '1500px',
                        transformStyle: 'preserve-3d',
                        WebkitTapHighlightColor: 'transparent',
                      }}
                      className={`group relative block w-full h-full text-left select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A] rounded-[24px] ${
                        isFront ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                      }`}
                    >
                      <motion.div
                        animate={{ rotateY: cardFlipped ? 180 : 0 }}
                        transition={FLIP_SPRING}
                        style={{ transformStyle: 'preserve-3d' }}
                        className="relative w-full h-full"
                      >
                      {/* FRONT FACE */}
                      <div
                        style={{
                          backfaceVisibility: 'hidden',
                          WebkitBackfaceVisibility: 'hidden',
                          transform: 'rotateY(0deg)',
                          pointerEvents: cardFlipped ? 'none' : 'auto',
                        }}
                        className={`absolute inset-0 rounded-[24px] overflow-hidden bg-[#0D0709] border shadow-[0_30px_70px_rgba(0,0,0,0.85)] transition-colors duration-300 ${
                          isFront
                            ? 'border-[#B91C2E] group-hover:border-[#E0485A] shadow-[0_30px_80px_rgba(158,27,43,0.32)]'
                            : 'border-white/12 hover:border-white/30'
                        }`}
                      >
                        <CinemaImage
                          src={person.image}
                          alt={`${person.name} — ${person.role}`}
                          fallbackTitle={person.name}
                          className={`w-full h-full object-cover object-top pointer-events-none transition-[filter] duration-500 ${
                            isFront ? 'grayscale-0' : 'grayscale-[35%]'
                          }`}
                        />

                        {isFront && (
                          <div
                            aria-hidden="true"
                            style={{
                              background: `radial-gradient(380px circle at ${sheenPos.x}% ${sheenPos.y}%, rgba(224,72,90,0.22), transparent 65%)`,
                            }}
                            className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                          />
                        )}

                        <div
                          aria-hidden="true"
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            background: isFront
                              ? 'linear-gradient(to top, rgba(6,4,5,0.95) 8%, rgba(6,4,5,0.28) 50%, transparent 100%)'
                              : 'linear-gradient(to top, rgba(6,4,5,0.9) 10%, rgba(6,4,5,0.52) 100%)',
                          }}
                        />

                        {isFront && (
                          <div className="absolute top-5 right-5 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#060405]/85 border border-[#E0485A]/45 group-hover:border-[#F06A78] text-[10px] tracking-[0.2em] uppercase text-[#F06A78] transition-colors pointer-events-none">
                            <RotateCw className="w-3 h-3" aria-hidden="true" />
                            <span>KARTI ÇEVİR</span>
                          </div>
                        )}

                        <div className="absolute inset-x-0 bottom-0 p-7 pointer-events-none">
                          <p className="text-[10px] tracking-[0.24em] uppercase text-[#E0485A] mb-1.5">
                            {person.role} · {person.ageLabel}
                          </p>
                          <h3 className="font-display text-3xl lg:text-4xl text-[#F3ECEA] leading-tight">
                            {person.name}
                          </h3>
                          <p
                            className={`mt-3 font-display italic text-lg text-[#F3ECEA]/90 leading-snug transition-opacity duration-500 ${
                              isFront ? 'opacity-100' : 'opacity-0'
                            }`}
                          >
                            {person.hookLine}
                          </p>
                        </div>
                      </div>

                      {/* BACK FACE (Quizlet-Style Flip Card Back) */}
                      <div
                        style={{
                          backfaceVisibility: 'hidden',
                          WebkitBackfaceVisibility: 'hidden',
                          transform: 'rotateY(180deg)',
                          pointerEvents: cardFlipped ? 'auto' : 'none',
                        }}
                        className="absolute inset-0 rounded-[24px] overflow-hidden bg-gradient-to-b from-[#17080C] via-[#0C0507] to-[#060405] border border-[#B91C2E] shadow-[0_30px_80px_rgba(158,27,43,0.4)] p-7 lg:p-8 flex flex-col justify-between"
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute -top-24 -right-24 w-56 h-56 rounded-full"
                          style={{
                            background:
                              'radial-gradient(circle, rgba(224,72,90,0.16), transparent 70%)',
                          }}
                        />

                        <div className="relative z-10 flex items-center justify-between gap-2">
                          <p className="text-[10px] tracking-[0.24em] uppercase text-[#E0485A] truncate">
                            {person.role} · {person.ageLabel}
                          </p>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#060405]/70 border border-white/15 text-[9px] tracking-[0.2em] uppercase text-[#F06A78] shrink-0">
                            <RotateCw className="w-2.5 h-2.5" aria-hidden="true" />
                            <span>ÖN ÜZ</span>
                          </span>
                        </div>

                        <div className="relative z-10 my-auto py-4">
                          <h3 className="font-display text-3xl lg:text-4xl text-[#F3ECEA] leading-tight">
                            {person.name}
                          </h3>
                          <p className="mt-1 text-xs text-[#A89C9E]">{person.characterName}</p>
                          <div aria-hidden="true" className="h-px w-14 bg-[#B91C2E] my-4" />
                          <p className="font-display italic text-lg text-[#F06A78] leading-snug">
                            {person.hookLine}
                          </p>
                          <p className="mt-4 text-sm leading-relaxed text-[#A89C9E]">
                            {person.bio}
                          </p>
                        </div>

                        <div className="relative z-10 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                          <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#E0485A]/90 truncate">
                            {person.keyScene}
                          </span>
                          <span className="text-[10px] tracking-[0.18em] uppercase text-[#A89C9E] shrink-0">
                            Geri Çevir ↻
                          </span>
                        </div>
                      </div>
                      </motion.div>
                    </button>
                  </motion.div>
                </motion.div>
              );
            })}
          </div>

          <div className="mt-8 max-w-4xl mx-auto space-y-5">
            <div className="flex flex-wrap items-center justify-center gap-5">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Əvvəlki obraz"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F3ECEA] hover:border-[#E0485A] hover:text-[#F06A78] transition-colors cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="text-center min-w-[140px]">
                <span className="font-mono text-xs tabular-nums text-[#E0485A]">
                  {String(activeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
                </span>
                <p className="text-xs tracking-[0.2em] uppercase text-[#F3ECEA] mt-0.5 whitespace-nowrap">
                  {filmConfig.cast[activeIndex]?.name}
                </p>
              </div>

              <button
                type="button"
                onClick={goNext}
                aria-label="Növbəti obraz"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F3ECEA] hover:border-[#E0485A] hover:text-[#F06A78] transition-colors cursor-pointer shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="h-[2px] w-48 mx-auto bg-white/10 overflow-hidden">
              {!isPaused && !isDragging && !isFlipped && (
                <motion.div
                  key={`d-bar-${activeIndex}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                  style={{ transformOrigin: 'left' }}
                  className="h-full bg-[#B91C2E]"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 pt-1">
              {filmConfig.cast.map((person, idx) => {
                const active = idx === activeIndex;
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => goToIndex(idx)}
                    className={`py-1.5 text-[11px] tracking-[0.18em] uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active ? 'text-[#F06A78] font-medium' : 'text-[#A89C9E]/75 hover:text-[#F3ECEA]'
                    }`}
                  >
                    {person.name}
                    <span
                      aria-hidden="true"
                      className={`block mt-1 h-px transition-all duration-300 ${
                        active ? 'w-full bg-[#E0485A]' : 'w-0 bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
