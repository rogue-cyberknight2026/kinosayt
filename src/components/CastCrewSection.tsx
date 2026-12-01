import { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  PanInfo,
  useMotionValue,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowUpRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { CastMember, filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

const STACK_SPRING = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 27,
  mass: 0.85,
};

const AUTO_ADVANCE_MS = 4400;

export function CastCrewSection() {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [selectedPerson, setSelectedPerson] = useState<CastMember | null>(null);
  const [sheenPos, setSheenPos] = useState({ x: 50, y: 30 });
  const didDragRef = useRef(false);

  const dragX = useMotionValue(0);
  const activeRotate = useTransform(dragX, [-220, 0, 220], [-9, 0, 9]);

  const tiltXRaw = useMotionValue(0);
  const tiltYRaw = useMotionValue(0);
  const tiltX = useSpring(tiltXRaw, { stiffness: 220, damping: 24 });
  const tiltY = useSpring(tiltYRaw, { stiffness: 220, damping: 24 });

  const total = filmConfig.cast.length;

  const goNext = () => setActiveIndex((prev) => (prev + 1) % total);
  const goPrev = () => setActiveIndex((prev) => (prev - 1 + total) % total);

  useEffect(() => {
    if (!selectedPerson) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPerson(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPerson]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || isPaused || isDragging || selectedPerson !== null) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, AUTO_ADVANCE_MS);

    return () => window.clearInterval(timer);
  }, [isPaused, isDragging, selectedPerson, activeIndex, total]);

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
    setSheenPos({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    });
  };

  const resetCardTilt = () => {
    tiltXRaw.set(0);
    tiltYRaw.set(0);
  };

  return (
    <section id="cast" className="relative py-24 sm:py-36 bg-[#050709] overflow-x-clip">
      <div aria-hidden="true" className="editorial-divider absolute top-0 inset-x-0" />

      {/* Ambient Cinema Stage Glow behind Portrait Deck */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-24 h-[620px]"
        style={{
          background:
            'radial-gradient(640px circle at 50% 45%, rgba(21, 81, 110, 0.16), rgba(212, 163, 89, 0.05) 45%, transparent 72%)',
        }}
      />

      <div className="relative z-10 max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        <div className="mb-12 sm:mb-16">
          <p className="text-[11px] tracking-[0.3em] uppercase text-[#D4A359] mb-3">
            03 · OBRAZLAR VƏ MÜƏLLİF
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-normal text-[#F2EFE9] text-balance">
            Hekayənin Mərkəzindəki Üzlər
          </h2>
        </div>

        {/* MOBILE: Stacked & Swipeable Widget Deck */}
        <div
          className="md:hidden"
          onTouchStart={() => setIsPaused(true)}
          onTouchEnd={() => setIsPaused(false)}
        >
          <div className="relative h-[450px] w-full max-w-[340px] mx-auto select-none touch-pan-y">
            {filmConfig.cast.map((person, idx) => {
              const stackPos = (idx - activeIndex + total) % total;
              const isFront = stackPos === 0;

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
                    x: isFront ? dragX : 0,
                    rotate: isFront ? activeRotate : 0,
                    transformOrigin: 'bottom center',
                    pointerEvents: stackPos > 2 ? 'none' : 'auto',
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
                  onDrag={isFront ? handleDrag : undefined}
                  onDragEnd={isFront ? handleDragEnd : undefined}
                  whileDrag={isFront ? { scale: 1.02 } : undefined}
                  onClick={() => {
                    if (isFront) {
                      if (!didDragRef.current) setSelectedPerson(person);
                    } else {
                      setActiveIndex(idx);
                    }
                  }}
                  className={`absolute inset-0 rounded-[26px] overflow-hidden bg-[#090E13] border shadow-[0_22px_50px_rgba(0,0,0,0.75)] ${
                    isFront
                      ? 'border-[#15516E] cursor-grab active:cursor-grabbing'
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
                        ? 'linear-gradient(to top, rgba(5,7,9,0.95) 8%, rgba(5,7,9,0.34) 48%, transparent 100%)'
                        : 'rgba(5, 7, 9, 0.45)',
                    }}
                  />

                  <div className="absolute inset-x-0 bottom-0 p-6 pointer-events-none">
                    <p className="text-[10px] tracking-[0.24em] uppercase text-[#D4A359] mb-1">
                      {person.role} · {person.ageLabel}
                    </p>
                    <h3 className="font-display text-3xl text-[#F2EFE9] leading-tight">
                      {person.name}
                    </h3>
                    <p className="mt-2.5 font-display italic text-base text-[#F2EFE9]/90 leading-snug">
                      {person.hookLine}
                    </p>
                  </div>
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
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F2EFE9] hover:border-[#D4A359] hover:text-[#E8C282] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span className="font-mono text-xs tabular-nums text-[#D4A359]">
                {String(activeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
              </span>

              <button
                type="button"
                onClick={goNext}
                aria-label="Növbəti obraz"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F2EFE9] hover:border-[#D4A359] hover:text-[#E8C282] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="h-[2px] w-full bg-white/10 overflow-hidden">
              {!isPaused && !isDragging && selectedPerson === null && (
                <motion.div
                  key={`m-bar-${activeIndex}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                  style={{ transformOrigin: 'left' }}
                  className="h-full bg-[#15516E]"
                />
              )}
            </div>
          </div>
        </div>

        {/* TABLET & DESKTOP: 3D Spatial Layered CoverFlow Stack */}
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
              if (rel > total / 2) rel -= total;

              const isFront = rel === 0;
              const isSide = Math.abs(rel) === 1;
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
                    onDrag={isFront ? handleDrag : undefined}
                    onDragEnd={isFront ? handleDragEnd : undefined}
                    whileDrag={isFront ? { scale: 1.02 } : undefined}
                    onPointerMove={isFront ? handleCardPointerMove : undefined}
                    onPointerLeave={isFront ? resetCardTilt : undefined}
                    onClick={() => {
                      if (isFront) {
                        if (!didDragRef.current) setSelectedPerson(person);
                      } else {
                        resetCardTilt();
                        setActiveIndex(idx);
                      }
                    }}
                    className={`group relative w-full h-full rounded-[24px] overflow-hidden bg-[#090E13] border shadow-[0_30px_70px_rgba(0,0,0,0.85)] ${
                      isFront
                        ? 'border-[#15516E] cursor-pointer shadow-[0_30px_80px_rgba(21,81,110,0.28)]'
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

                    {/* Dynamic Specular Rim-Light Sheen */}
                    {isFront && (
                      <div
                        aria-hidden="true"
                        style={{
                          background: `radial-gradient(380px circle at ${sheenPos.x}% ${sheenPos.y}%, rgba(212,163,89,0.22), transparent 65%)`,
                        }}
                        className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                      />
                    )}

                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: isFront
                          ? 'linear-gradient(to top, rgba(5,7,9,0.95) 8%, rgba(5,7,9,0.28) 50%, transparent 100%)'
                          : 'linear-gradient(to top, rgba(5,7,9,0.9) 10%, rgba(5,7,9,0.52) 100%)',
                      }}
                    />

                    {isFront && (
                      <div className="absolute top-5 right-5 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#050709]/75 border border-white/15 text-[10px] tracking-[0.2em] uppercase text-[#E8C282] opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
                        <span>DOSYE</span>
                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                      </div>
                    )}

                    <div className="absolute inset-x-0 bottom-0 p-7 pointer-events-none">
                      <p className="text-[10px] tracking-[0.24em] uppercase text-[#D4A359] mb-1.5">
                        {person.role} · {person.ageLabel}
                      </p>
                      <h3 className="font-display text-3xl lg:text-4xl text-[#F2EFE9] leading-tight">
                        {person.name}
                      </h3>
                      <p
                        className={`mt-3 font-display italic text-lg text-[#F2EFE9]/90 leading-snug transition-opacity duration-500 ${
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

          <div className="mt-8 max-w-md mx-auto space-y-4">
            <div className="flex items-center justify-center gap-6">
              <button
                type="button"
                onClick={() => {
                  resetCardTilt();
                  goPrev();
                }}
                aria-label="Əvvəlki obraz"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F2EFE9] hover:border-[#D4A359] hover:text-[#E8C282] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-4">
                {filmConfig.cast.map((person, idx) => {
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => {
                        resetCardTilt();
                        setActiveIndex(idx);
                      }}
                      className={`py-2 text-[11px] tracking-[0.2em] uppercase transition-colors cursor-pointer whitespace-nowrap ${
                        active ? 'text-[#E8C282] font-medium' : 'text-[#9CA8B3]/65 hover:text-[#F2EFE9]'
                      }`}
                    >
                      {person.name.split(' ')[0]}
                      <span
                        aria-hidden="true"
                        className={`block mt-1 h-px transition-all duration-300 ${
                          active ? 'w-full bg-[#D4A359]' : 'w-0 bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  resetCardTilt();
                  goNext();
                }}
                aria-label="Növbəti obraz"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-white/15 text-[#F2EFE9] hover:border-[#D4A359] hover:text-[#E8C282] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="h-[2px] w-48 mx-auto bg-white/10 overflow-hidden">
              {!isPaused && !isDragging && selectedPerson === null && (
                <motion.div
                  key={`d-bar-${activeIndex}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                  style={{ transformOrigin: 'left' }}
                  className="h-full bg-[#15516E]"
                />
              )}
            </div>
          </div>
        </div>

        {/* Full Screenplay Ensemble Roster (Remaining Key Characters from Pages 2–3) */}
        <div className="mt-20 pt-14 border-t border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-10">
            <p className="text-[11px] tracking-[0.28em] uppercase text-[#D4A359]">
              SSENARİNİN DİGƏR ƏSAS OBRAZLARI
            </p>
            <p className="font-mono text-[11px] tracking-[0.18em] uppercase text-[#9CA8B3]">
              CƏMİ 12 ƏSAS OBRAZ
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-10">
            {filmConfig.ensembleCharacters.map((char, idx) => (
              <div
                key={char.name}
                className="group relative border-t border-white/10 pt-5 space-y-2 transition-colors"
              >
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-0 h-px w-0 group-hover:w-full bg-[#D4A359]/65 transition-all duration-500"
                />
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-display italic text-sm text-[#D4A359]/75 tabular-nums">
                      {String(idx + 5).padStart(2, '0')}
                    </span>
                    <h3 className="font-display text-2xl text-[#F2EFE9] group-hover:text-[#E8C282] transition-colors">
                      {char.name}
                    </h3>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[#9CA8B3]">
                    {char.age} yaş
                  </span>
                </div>
                <p className="text-[11px] tracking-[0.16em] uppercase text-[#D4A359]/80">
                  {char.role}
                </p>
                <p className="text-sm leading-relaxed text-[#9CA8B3]">{char.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Character & Creator Editorial Dossier Modal */}
      <AnimatePresence>
        {selectedPerson && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedPerson.name} dosyası`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedPerson(null)}
            className="fixed inset-0 z-50 bg-[#040608]/92 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl bg-[#090E13] border border-[#15516E]/60 overflow-hidden grid grid-cols-1 sm:grid-cols-12"
            >
              <button
                type="button"
                onClick={() => setSelectedPerson(null)}
                aria-label="Bağla"
                className="absolute top-3 right-3 z-10 min-h-[40px] min-w-[40px] inline-flex items-center justify-center bg-[#050709]/75 text-[#9CA8B3] hover:text-[#F2EFE9] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="sm:col-span-5 aspect-[3/4] sm:aspect-auto bg-[#050709]">
                <CinemaImage
                  src={selectedPerson.image}
                  alt={selectedPerson.name}
                  className="w-full h-full object-cover object-top"
                />
              </div>

              <div className="sm:col-span-7 p-7 sm:p-9 flex flex-col justify-between space-y-6">
                <div>
                  <p className="text-[10px] tracking-[0.26em] uppercase text-[#D4A359]">
                    {selectedPerson.role} · {selectedPerson.ageLabel}
                  </p>
                  <h3 className="mt-2 font-display text-3xl sm:text-4xl text-[#F2EFE9]">
                    {selectedPerson.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#9CA8B3]">{selectedPerson.characterName}</p>
                  <p className="mt-4 font-display italic text-xl text-[#E8C282]">
                    {selectedPerson.hookLine}
                  </p>
                  <p className="mt-5 text-sm leading-relaxed text-[#9CA8B3]">
                    {selectedPerson.bio}
                  </p>
                </div>

                <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-4">
                  <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#9CA8B3]">
                    {selectedPerson.keyScene}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedPerson(null)}
                    className="min-h-[40px] px-5 border border-[#D4A359]/50 hover:bg-[#D4A359] hover:text-[#050709] text-[#E8C282] text-[10px] tracking-[0.22em] uppercase transition-colors cursor-pointer"
                  >
                    Bağla
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
