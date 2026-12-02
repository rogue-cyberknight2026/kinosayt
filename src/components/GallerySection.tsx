import { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  PanInfo,
  useMotionValue,
  useSpring,
  useTransform,
} from 'motion/react';
import { ChevronLeft, ChevronRight, Expand, X } from 'lucide-react';
import { filmConfig, GalleryEntry } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

const DECK_SPRING = {
  type: 'spring' as const,
  stiffness: 300,
  damping: 26,
  mass: 0.85,
};

const AUTO_ADVANCE_MS = 4500;

export function GallerySection() {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const didDragRef = useRef(false);

  const items = filmConfig.gallery;
  const total = items.length;

  const dragX = useMotionValue(0);
  const dragRotate = useTransform(dragX, [-260, 0, 260], [-8, 0, 8]);

  const tiltXRaw = useMotionValue(0);
  const tiltYRaw = useMotionValue(0);
  const tiltX = useSpring(tiltXRaw, { stiffness: 200, damping: 24 });
  const tiltY = useSpring(tiltYRaw, { stiffness: 200, damping: 24 });

  const goNext = () => setActiveIndex((prev) => (prev + 1) % total);
  const goPrev = () => setActiveIndex((prev) => (prev - 1 + total) % total);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || isPaused || isDragging || lightboxIndex !== null) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, AUTO_ADVANCE_MS);

    return () => window.clearInterval(timer);
  }, [isPaused, isDragging, lightboxIndex, activeIndex, total]);

  const handleDragStart = () => {
    didDragRef.current = false;
    setIsDragging(true);
    tiltXRaw.set(0);
    tiltYRaw.set(0);
  };

  const handleDrag = (_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (Math.abs(info.offset.x) > 6) {
      didDragRef.current = true;
    }
  };

  const handleDragEnd = (_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setIsDragging(false);
    const swipedFar = Math.abs(info.offset.x) > 36;
    const swipedFast = Math.abs(info.velocity.x) > 180;
    if (swipedFar || swipedFast) {
      if (info.offset.x < 0) goNext();
      else goPrev();
    }
    dragX.set(0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || isDragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    tiltYRaw.set(nx * 6);
    tiltXRaw.set(-ny * 6);
  };

  const resetTilt = () => {
    tiltXRaw.set(0);
    tiltYRaw.set(0);
  };

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight')
        setLightboxIndex((i) => (i === null ? null : (i + 1) % total));
      if (e.key === 'ArrowLeft')
        setLightboxIndex((i) => (i === null ? null : (i - 1 + total) % total));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, total]);

  const activeLightboxItem: GalleryEntry | null =
    lightboxIndex !== null ? items[lightboxIndex] : null;

  return (
    <section id="gallery" className="relative py-24 sm:py-36 bg-[#0A0507] overflow-x-clip">
      <div aria-hidden="true" className="editorial-divider absolute top-0 inset-x-0" />

      {/* Subtle Crimson Atmospheric Stage Glow */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.65, 1, 0.65], scale: [0.98, 1.03, 0.98] }}
        transition={{ duration: 8.5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute inset-x-0 top-20 h-[560px]"
        style={{
          background:
            'radial-gradient(620px circle at 50% 48%, rgba(158, 27, 43, 0.2), transparent 72%)',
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
            04 · FİLMDƏN KADRLAR
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-normal text-[#F3ECEA] text-balance">
            Səhnələrdən Görüntülər
          </h2>
        </motion.div>

        {/* Stacked Swipeable & Auto-Advancing Photo Deck */}
        <div
          style={{ perspective: '1400px' }}
          className="max-w-4xl mx-auto"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => {
            setIsPaused(false);
            resetTilt();
          }}
          onTouchStart={() => setIsPaused(true)}
          onTouchEnd={() => setIsPaused(false)}
        >
          <div className="relative h-[320px] sm:h-[440px] md:h-[490px] w-full select-none touch-pan-y">
            {items.map((item, idx) => {
              const stackPos = (idx - activeIndex + total) % total;
              const isFront = stackPos === 0;

              const targetY = stackPos * 20;
              const targetX = stackPos === 0 ? 0 : stackPos === 1 ? 18 : -16;
              const targetRotateZ = stackPos === 0 ? 0 : stackPos === 1 ? 2.2 : -2.2;
              const targetScale = 1 - stackPos * 0.065;
              const targetOpacity = stackPos === 0 ? 1 : stackPos === 1 ? 0.78 : 0.5;
              const zIndex = total - stackPos;

              return (
                <motion.div
                  key={item.id}
                  style={{
                    zIndex,
                    transformOrigin: 'bottom center',
                    transformStyle: 'preserve-3d',
                  }}
                  animate={{
                    x: targetX,
                    y: targetY,
                    scale: targetScale,
                    opacity: targetOpacity,
                    rotate: targetRotateZ,
                  }}
                  transition={DECK_SPRING}
                  className="absolute inset-0"
                >
                  <motion.article
                    style={{
                      x: isFront ? dragX : 0,
                      rotate: isFront ? dragRotate : 0,
                      rotateX: isFront && !isDragging ? tiltX : 0,
                      rotateY: isFront && !isDragging ? tiltY : 0,
                      transformOrigin: 'bottom center',
                      transformStyle: 'preserve-3d',
                    }}
                    drag={isFront ? 'x' : false}
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={1}
                    dragMomentum={false}
                    onDragStart={isFront ? handleDragStart : undefined}
                    onDrag={isFront ? handleDrag : undefined}
                    onDragEnd={isFront ? handleDragEnd : undefined}
                    whileDrag={isFront ? { scale: 1.015 } : undefined}
                    onPointerMove={isFront ? handlePointerMove : undefined}
                    onPointerLeave={isFront ? resetTilt : undefined}
                    onClick={() => {
                      if (isFront) {
                        if (!didDragRef.current) {
                          setLightboxIndex(idx);
                        }
                      } else {
                        resetTilt();
                        setActiveIndex(idx);
                      }
                    }}
                    className={`w-full h-full rounded-[24px] sm:rounded-[28px] overflow-hidden bg-[#060405] border shadow-[0_26px_64px_rgba(0,0,0,0.82)] ${
                      isFront
                        ? 'border-[#B91C2E] cursor-grab active:cursor-grabbing shadow-[0_28px_72px_rgba(158,27,43,0.3)]'
                        : 'border-white/12 cursor-pointer hover:border-white/30'
                    }`}
                  >
                    <CinemaImage
                      src={item.image}
                      alt={item.title}
                      className="w-full h-full object-cover pointer-events-none"
                    />

                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: isFront
                          ? 'linear-gradient(to top, rgba(6,4,5,0.92) 6%, rgba(6,4,5,0.22) 48%, transparent 100%)'
                          : 'rgba(6, 4, 5, 0.5)',
                      }}
                    />

                    {isFront && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxIndex(idx);
                        }}
                        aria-label={`${item.title} tam ekran aç`}
                        className="absolute top-4 right-4 sm:top-6 sm:right-6 min-h-[40px] min-w-[40px] rounded-full bg-[#060405]/75 border border-white/15 hover:border-[#E0485A] text-[#F3ECEA] hover:text-[#F06A78] inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Expand className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}

                    <div className="absolute inset-x-0 bottom-0 p-6 sm:p-9 pointer-events-none">
                      <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#E0485A] mb-2">
                        {item.location} · {item.technicalSpec}
                      </p>
                      <h3 className="font-display text-2xl sm:text-4xl text-[#F3ECEA] leading-tight">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-xs sm:text-sm text-[#A89C9E] max-w-lg">
                        {item.caption}
                      </p>
                    </div>
                  </motion.article>
                </motion.div>
              );
            })}
          </div>

          <div className="mt-14 space-y-4 px-2">
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => {
                  resetTilt();
                  goPrev();
                }}
                aria-label="Əvvəlki kadr"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F3ECEA] hover:border-[#E0485A] hover:text-[#F06A78] transition-colors cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="hidden sm:flex items-center gap-6">
                {items.map((item, idx) => {
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        resetTilt();
                        setActiveIndex(idx);
                      }}
                      className={`py-2 text-[11px] tracking-[0.18em] uppercase transition-colors cursor-pointer whitespace-nowrap ${
                        active ? 'text-[#F06A78] font-medium' : 'text-[#A89C9E]/70 hover:text-[#F3ECEA]'
                      }`}
                    >
                      {item.location}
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

              <span className="sm:hidden font-mono text-xs tabular-nums text-[#E0485A]">
                {String(activeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
              </span>

              <button
                type="button"
                onClick={() => {
                  resetTilt();
                  goNext();
                }}
                aria-label="Növbəti kadr"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F3ECEA] hover:border-[#E0485A] hover:text-[#F06A78] transition-colors cursor-pointer shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="h-[2px] w-48 mx-auto bg-white/10 overflow-hidden">
              {!isPaused && !isDragging && lightboxIndex === null && (
                <motion.div
                  key={`g-bar-${activeIndex}`}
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
      </div>

      {/* Fullscreen Lightbox */}
      <AnimatePresence>
        {activeLightboxItem && lightboxIndex !== null && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={activeLightboxItem.title}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxIndex(null)}
            className="fixed inset-0 z-50 bg-[#040203]/97 backdrop-blur-sm flex flex-col justify-between p-5 sm:p-10"
          >
            <div className="flex items-center justify-between max-w-5xl mx-auto w-full">
              <span className="font-mono text-[11px] tracking-[0.22em] uppercase text-[#E0485A]">
                UÇURUM · {activeLightboxItem.location}
              </span>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Bağla"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#F3ECEA] hover:text-[#E0485A] cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-5xl mx-auto w-full my-auto text-center space-y-5"
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeLightboxItem.id}
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.35 }}
                >
                  <CinemaImage
                    src={activeLightboxItem.image}
                    alt={activeLightboxItem.title}
                    className="w-full max-h-[64vh] object-contain mx-auto"
                  />
                </motion.div>
              </AnimatePresence>
              <div>
                <p className="font-mono text-[10px] tracking-[0.22em] uppercase text-[#E0485A]/85 mb-1.5">
                  {activeLightboxItem.technicalSpec}
                </p>
                <h3 className="font-display text-2xl sm:text-3xl text-[#F3ECEA]">
                  {activeLightboxItem.title}
                </h3>
                <p className="mt-1 text-sm text-[#A89C9E]">{activeLightboxItem.caption}</p>
              </div>
            </div>

            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-5xl mx-auto w-full flex items-center justify-between pt-4 border-t border-white/10"
            >
              <button
                type="button"
                onClick={() => setLightboxIndex((lightboxIndex - 1 + total) % total)}
                className="min-h-[44px] px-4 inline-flex items-center gap-2 text-[11px] tracking-[0.22em] uppercase text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Əvvəlki
              </button>

              <span className="font-mono text-xs tabular-nums text-[#A89C9E]">
                {String(lightboxIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
              </span>

              <button
                type="button"
                onClick={() => setLightboxIndex((lightboxIndex + 1) % total)}
                className="min-h-[44px] px-4 inline-flex items-center gap-2 text-[11px] tracking-[0.22em] uppercase text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
              >
                Növbəti
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
