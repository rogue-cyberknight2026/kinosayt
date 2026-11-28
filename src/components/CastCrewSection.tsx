import { useEffect, useState } from 'react';
import { motion, PanInfo, useMotionValue, useSpring, useTransform } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

const STACK_SPRING = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 27,
  mass: 0.85,
};

const AUTO_ADVANCE_MS = 4200;

export function CastCrewSection() {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const dragX = useMotionValue(0);
  const activeRotate = useTransform(dragX, [-220, 0, 220], [-9, 0, 9]);

  // Desktop 3D spatial tilt values for active center card
  const tiltXRaw = useMotionValue(0);
  const tiltYRaw = useMotionValue(0);
  const tiltX = useSpring(tiltXRaw, { stiffness: 220, damping: 24 });
  const tiltY = useSpring(tiltYRaw, { stiffness: 220, damping: 24 });

  const total = filmConfig.cast.length;

  const goNext = () => setActiveIndex((prev) => (prev + 1) % total);
  const goPrev = () => setActiveIndex((prev) => (prev - 1 + total) % total);

  // Auto-advance every few seconds when not paused/dragging
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || isPaused || isDragging) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, AUTO_ADVANCE_MS);

    return () => window.clearInterval(timer);
  }, [isPaused, isDragging, activeIndex, total]);

  const handleDragStart = () => {
    setIsDragging(true);
    tiltXRaw.set(0);
    tiltYRaw.set(0);
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setIsDragging(false);
    const swipedFarEnough = Math.abs(info.offset.x) > 36;
    const swipedFastEnough = Math.abs(info.velocity.x) > 180;

    if (swipedFarEnough || swipedFastEnough) {
      if (info.offset.x < 0) goNext();
      else goPrev();
    }
    dragX.set(0);
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || isDragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    tiltYRaw.set(nx * 9);
    tiltXRaw.set(-ny * 9);
  };

  const resetCardTilt = () => {
    tiltXRaw.set(0);
    tiltYRaw.set(0);
  };

  return (
    <section id="cast" className="relative py-24 sm:py-36 bg-[#050506] overflow-x-clip">
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        <div className="mb-12 sm:mb-16 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] tracking-[0.3em] uppercase text-[#C8A46B] mb-3">
              03 · AKTYOR HEYƏTİ
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-normal text-[#F4EFE6]">
              Hər Sükutun Bir Üzü Var
            </h2>
          </div>

          <p className="text-xs tracking-[0.16em] uppercase text-[#A8A095]/75">
            {filmConfig.meta.directorCredit}
          </p>
        </div>

        {/* MOBILE: HyperOS-style Stacked & Swipeable Widget Deck */}
        <div
          className="md:hidden"
          onTouchStart={() => setIsPaused(true)}
          onTouchEnd={() => setIsPaused(false)}
        >
          <div className="relative h-[450px] w-full max-w-[340px] mx-auto select-none touch-pan-y">
            {filmConfig.cast.map((person, idx) => {
              const stackPos = (idx - activeIndex + total) % total;
              const isFront = stackPos === 0;

              const targetY = stackPos * 18;
              const targetScale = 1 - stackPos * 0.07;
              const targetOpacity = stackPos === 0 ? 1 : stackPos === 1 ? 0.82 : 0.56;
              const zIndex = total - stackPos;

              return (
                <motion.article
                  key={person.id}
                  style={{
                    zIndex,
                    x: isFront ? dragX : 0,
                    rotate: isFront ? activeRotate : 0,
                    transformOrigin: 'bottom center',
                  }}
                  animate={{
                    y: targetY,
                    scale: targetScale,
                    opacity: targetOpacity,
                  }}
                  transition={STACK_SPRING}
                  drag={isFront ? 'x' : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.9}
                  onDragStart={isFront ? handleDragStart : undefined}
                  onDragEnd={isFront ? handleDragEnd : undefined}
                  whileDrag={isFront ? { scale: 1.02 } : undefined}
                  onClick={() => {
                    if (!isFront) setActiveIndex(idx);
                  }}
                  className={`absolute inset-0 rounded-[26px] overflow-hidden bg-[#0B0B0E] border shadow-[0_22px_50px_rgba(0,0,0,0.75)] ${
                    isFront
                      ? 'border-[#C8A46B]/40 cursor-grab active:cursor-grabbing'
                      : 'border-white/12 cursor-pointer'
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
                        ? 'linear-gradient(to top, rgba(5,5,6,0.94) 8%, rgba(5,5,6,0.32) 48%, transparent 100%)'
                        : 'rgba(5, 5, 6, 0.45)',
                    }}
                  />

                  <div className="absolute inset-x-0 bottom-0 p-6 pointer-events-none">
                    <p className="text-[10px] tracking-[0.24em] uppercase text-[#C8A46B] mb-1">
                      {person.role} · {person.characterName}
                    </p>
                    <h3 className="font-display text-3xl text-[#F4EFE6] leading-tight">
                      {person.name}
                    </h3>
                    <p className="mt-2.5 font-display italic text-base text-[#F4EFE6]/90 leading-snug">
                      {person.hookLine}
                    </p>
                  </div>
                </motion.article>
              );
            })}
          </div>

          {/* Mobile Controls & Auto-Progress */}
          <div className="mt-12 max-w-[340px] mx-auto space-y-3 px-2">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Əvvəlki aktyor"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F4EFE6] hover:border-[#C8A46B] hover:text-[#E0C08B] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span className="font-mono text-xs tabular-nums text-[#C8A46B]">
                {String(activeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
              </span>

              <button
                type="button"
                onClick={goNext}
                aria-label="Növbəti aktyor"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F4EFE6] hover:border-[#C8A46B] hover:text-[#E0C08B] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="h-[2px] w-full bg-white/10 overflow-hidden">
              {!isPaused && !isDragging && (
                <motion.div
                  key={`m-bar-${activeIndex}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                  style={{ transformOrigin: 'left' }}
                  className="h-full bg-[#C8A46B]/80"
                />
              )}
            </div>
          </div>
        </div>

        {/* TABLET & DESKTOP: 3D Spatial Layered CoverFlow Stack (1:1 Mouse Drag + Auto-Timer) */}
        <div
          className="hidden md:block"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => {
            setIsPaused(false);
            resetCardTilt();
          }}
        >
          <div
            style={{ perspective: '1400px' }}
            className="relative h-[520px] lg:h-[580px] w-full max-w-5xl mx-auto flex items-center justify-center select-none"
          >
            {filmConfig.cast.map((person, idx) => {
              let rel = (idx - activeIndex + total) % total;
              if (rel === 2) rel = -1;

              const isFront = rel === 0;
              const targetX = rel * 245;
              const targetScale = isFront ? 1 : 0.84;
              const targetRotateY = rel * -14;
              const targetOpacity = isFront ? 1 : 0.62;
              const zIndex = isFront ? 30 : 15;

              return (
                <motion.div
                  key={person.id}
                  style={{ zIndex, transformStyle: 'preserve-3d' }}
                  animate={{
                    x: targetX,
                    scale: targetScale,
                    opacity: targetOpacity,
                    rotateY: targetRotateY,
                  }}
                  transition={STACK_SPRING}
                  className="absolute w-[340px] lg:w-[390px] aspect-[3/4]"
                >
                  <motion.article
                    style={{
                      x: isFront ? dragX : 0,
                      rotate: isFront ? activeRotate : 0,
                      rotateX: isFront && !isDragging ? tiltX : 0,
                      rotateY: isFront && !isDragging ? tiltY : 0,
                      transformStyle: 'preserve-3d',
                    }}
                    drag={isFront ? 'x' : false}
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={1}
                    dragMomentum={false}
                    onDragStart={isFront ? handleDragStart : undefined}
                    onDragEnd={isFront ? handleDragEnd : undefined}
                    whileDrag={isFront ? { scale: 1.02 } : undefined}
                    onPointerMove={isFront ? handleCardPointerMove : undefined}
                    onPointerLeave={isFront ? resetCardTilt : undefined}
                    onClick={() => {
                      if (!isFront) {
                        resetCardTilt();
                        setActiveIndex(idx);
                      }
                    }}
                    className={`w-full h-full rounded-[24px] overflow-hidden bg-[#0B0B0E] border shadow-[0_30px_70px_rgba(0,0,0,0.85)] ${
                      isFront
                        ? 'border-[#C8A46B]/45 cursor-grab active:cursor-grabbing'
                        : 'border-white/12 cursor-pointer hover:border-white/30'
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

                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: isFront
                          ? 'linear-gradient(to top, rgba(5,5,6,0.95) 8%, rgba(5,5,6,0.28) 50%, transparent 100%)'
                          : 'linear-gradient(to top, rgba(5,5,6,0.9) 10%, rgba(5,5,6,0.52) 100%)',
                      }}
                    />

                    <div className="absolute inset-x-0 bottom-0 p-7 pointer-events-none">
                      <p className="text-[10px] tracking-[0.24em] uppercase text-[#C8A46B] mb-1.5">
                        {person.role} · {person.characterName}
                      </p>
                      <h3 className="font-display text-3xl lg:text-4xl text-[#F4EFE6] leading-tight">
                        {person.name}
                      </h3>
                      <p
                        className={`mt-3 font-display italic text-lg text-[#F4EFE6]/90 leading-snug transition-opacity duration-500 ${
                          isFront ? 'opacity-100' : 'opacity-0'
                        }`}
                      >
                        {person.hookLine}
                      </p>
                    </div>
                  </motion.article>
                </motion.div>
              );
            })}
          </div>

          {/* Tablet/Desktop Stack Controls & Progress Line */}
          <div className="mt-8 max-w-sm mx-auto space-y-3">
            <div className="flex items-center justify-center gap-6">
              <button
                type="button"
                onClick={() => {
                  resetCardTilt();
                  goPrev();
                }}
                aria-label="Əvvəlki aktyor"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F4EFE6] hover:border-[#C8A46B] hover:text-[#E0C08B] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span className="font-mono text-xs tabular-nums text-[#C8A46B]">
                {String(activeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
              </span>

              <button
                type="button"
                onClick={() => {
                  resetCardTilt();
                  goNext();
                }}
                aria-label="Növbəti aktyor"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F4EFE6] hover:border-[#C8A46B] hover:text-[#E0C08B] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="h-[2px] w-48 mx-auto bg-white/10 overflow-hidden">
              {!isPaused && !isDragging && (
                <motion.div
                  key={`d-bar-${activeIndex}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                  style={{ transformOrigin: 'left' }}
                  className="h-full bg-[#C8A46B]/80"
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
