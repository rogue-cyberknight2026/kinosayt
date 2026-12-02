import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { cinemaScore } from '../lib/cinemaScoreEngine';

interface CinemaAudioPlayerProps {
  trailerOpen: boolean;
}

export function CinemaAudioPlayer({ trailerOpen }: CinemaAudioPlayerProps) {
  const [playing, setPlaying] = useState(false);
  const [bars, setBars] = useState<[number, number, number, number]>([0.2, 0.2, 0.2, 0.2]);
  const playerBtnRef = useRef<HTMLButtonElement | null>(null);
  const userPausedRef = useRef(false);
  const pausedForTrailerRef = useRef(false);

  // Smoothly start the original score on the visitor's first page interaction
  // unless they explicitly muted it, clicked the player button itself, or opened the trailer.
  useEffect(() => {
    const handleFirstGesture = async (e: Event) => {
      if (e.target instanceof Node && playerBtnRef.current?.contains(e.target)) return;
      if (userPausedRef.current || trailerOpen || cinemaScore.getActive()) return;
      const started = await cinemaScore.start();
      if (started) setPlaying(true);
    };

    window.addEventListener('pointerdown', handleFirstGesture, { once: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, [trailerOpen]);

  // Automatically pause score while trailer plays, and resume afterward if it was active
  useEffect(() => {
    if (trailerOpen) {
      if (cinemaScore.getActive()) {
        pausedForTrailerRef.current = true;
        cinemaScore.pause();
        setPlaying(false);
      }
    } else if (pausedForTrailerRef.current && !userPausedRef.current) {
      pausedForTrailerRef.current = false;
      cinemaScore.start().then((started) => {
        if (started) setPlaying(true);
      });
    }
  }, [trailerOpen]);

  // Live FFT equalizer bar animation while playing
  useEffect(() => {
    if (!playing) {
      setBars([0.26, 0.45, 0.32, 0.2]);
      return;
    }

    let rafId = 0;
    let lastSample = 0;
    const loop = (ts: number) => {
      if (ts - lastSample > 70) {
        lastSample = ts;
        setBars(cinemaScore.sampleMeterLevels());
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [playing]);

  // Pause cleanly if component unmounts (e.g., navigating to /admin or /nezaret)
  useEffect(() => {
    return () => {
      cinemaScore.pause();
    };
  }, []);

  const togglePlay = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (cinemaScore.getActive()) {
      userPausedRef.current = true;
      pausedForTrailerRef.current = false;
      cinemaScore.pause();
      setPlaying(false);
    } else {
      userPausedRef.current = false;
      const started = await cinemaScore.start();
      setPlaying(started);
    }
  };

  return (
    <button
      ref={playerBtnRef}
      type="button"
      onClick={togglePlay}
      title={playing ? 'Kino musiqisini dayandır' : 'Orijinal kino musiqisini səsləndir'}
      aria-label={playing ? 'Kino musiqisini dayandır' : 'Kino musiqisini səsləndir'}
      aria-pressed={playing}
      className={`group inline-flex items-center gap-2 min-h-[40px] px-3 sm:px-3.5 border transition-all duration-300 cursor-pointer select-none whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A] ${
        playing
          ? 'border-[#E0485A]/60 bg-[#9E1B2B]/25 text-[#F3ECEA] hover:border-[#F06A78]'
          : 'border-white/15 bg-transparent text-[#A89C9E] hover:text-[#F3ECEA] hover:border-white/35'
      }`}
    >
      {playing ? (
        <Volume2 className="w-3.5 h-3.5 text-[#F06A78] shrink-0" aria-hidden="true" />
      ) : (
        <VolumeX
          className="w-3.5 h-3.5 text-[#A89C9E] group-hover:text-[#F06A78] shrink-0 transition-colors"
          aria-hidden="true"
        />
      )}

      {/* Subtle Equalizer Bars */}
      <span className="flex items-end gap-[2.5px] h-3" aria-hidden="true">
        {bars.map((val, idx) => (
          <span
            key={idx}
            style={{
              height: `${Math.round(val * 100)}%`,
            }}
            className={`w-[2px] transition-[height,background-color] duration-150 ${
              playing ? 'bg-[#F06A78]' : 'bg-[#A89C9E]/45'
            }`}
          />
        ))}
      </span>

      <span className="hidden sm:inline text-[10px] tracking-[0.22em] uppercase font-medium">
        {playing ? 'SƏS' : 'MUSİQİ'}
      </span>
    </button>
  );
}
