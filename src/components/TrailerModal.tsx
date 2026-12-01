import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Maximize2, Minimize2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

interface TrailerModalProps {
  isOpen: boolean;
  initialTime?: number;
  onClose: () => void;
}

const TEASER_TOTAL_SECONDS = 36;

export function TrailerModal({ isOpen, initialTime = 0, onClose }: TrailerModalProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialTime);
  const [duration, setDuration] = useState(TEASER_TOTAL_SECONDS);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);

  const hasRealVideo = Boolean(filmConfig.media.trailerVideoUrl?.trim());

  useEffect(() => {
    if (!isOpen || hasRealVideo) return;

    const startAmbientAudio = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(isMuted ? 0 : 0.085, ctx.currentTime);
        masterGain.connect(ctx.destination);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(380, ctx.currentTime);
        filter.connect(masterGain);

        // Melancholic D-minor cinematic pad (D2, A2, F3)
        const osc1 = ctx.createOscillator();
        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(73.42, ctx.currentTime);

        const osc2 = ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(110.0, ctx.currentTime);

        const osc3 = ctx.createOscillator();
        osc3.type = 'sine';
        osc3.frequency.setValueAtTime(174.61, ctx.currentTime);

        // Subtle heartbeat LFO modulating filter cutoff
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.65, ctx.currentTime);
        const lfoGain = ctx.createGain();
        lfoGain.gain.setValueAtTime(95, ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);

        const gain3 = ctx.createGain();
        gain3.gain.setValueAtTime(0.32, ctx.currentTime);

        osc1.connect(filter);
        osc2.connect(filter);
        osc3.connect(gain3);
        gain3.connect(filter);

        osc1.start();
        osc2.start();
        osc3.start();
        lfo.start();

        audioCtxRef.current = ctx;
        masterGainRef.current = masterGain;
      } catch {
        // Ignore browser autoplay restrictions
      }
    };

    startAmbientAudio();
    setCurrentTime(initialTime);
    setDuration(TEASER_TOTAL_SECONDS);
    setIsPlaying(true);

    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
        masterGainRef.current = null;
      }
    };
  }, [isOpen, initialTime, hasRealVideo]);

  useEffect(() => {
    if (!masterGainRef.current || !audioCtxRef.current) return;
    const now = audioCtxRef.current.currentTime;
    const target = isPlaying && !isMuted ? 0.085 : 0;
    masterGainRef.current.gain.setTargetAtTime(target, now, 0.15);
    if (isPlaying && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
  }, [isPlaying, isMuted]);

  useEffect(() => {
    if (!isOpen || hasRealVideo || !isPlaying) return;

    const interval = window.setInterval(() => {
      setCurrentTime((prev) => (prev + 0.1 >= TEASER_TOTAL_SECONDS ? 0 : prev + 0.1));
    }, 100);

    return () => window.clearInterval(interval);
  }, [isOpen, hasRealVideo, isPlaying]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'BUTTON') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isPlaying]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const togglePlay = () => {
    if (hasRealVideo && videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
        setIsPlaying(true);
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    } else {
      setIsPlaying((p) => !p);
    }
  };

  const toggleMute = () => {
    if (hasRealVideo && videoRef.current) {
      videoRef.current.muted = !videoRef.current.muted;
    }
    setIsMuted((m) => !m);
  };

  const handleSeek = (value: number) => {
    setCurrentTime(value);
    if (hasRealVideo && videoRef.current) {
      videoRef.current.currentTime = value;
    }
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen unavailability
    }
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const activeChapter =
    filmConfig.media.teaserChapters.find(
      (c) => currentTime >= c.timeStart && currentTime < c.timeEnd
    ) || filmConfig.media.teaserChapters[0];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Rəsmi treyler pəncərəsi"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
          className="fixed inset-0 z-50 bg-[#040608]/98 flex flex-col items-center justify-center p-4 sm:p-8"
        >
          <div ref={containerRef} className="relative w-full max-w-6xl bg-[#050709] flex flex-col">
            {/* Minimal Top Header */}
            <div className="flex items-center justify-between py-3 px-2 sm:px-0">
              <div className="flex items-center gap-3">
                <span className="font-display text-xl tracking-[0.18em] text-[#F2EFE9]">
                  {filmConfig.meta.title}
                </span>
                <span aria-hidden="true" className="text-[#15516E]">
                  ·
                </span>
                <span className="text-[11px] tracking-[0.22em] uppercase text-[#9CA8B3]">
                  {activeChapter.sceneTag}
                </span>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Treyleri bağla"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#9CA8B3] hover:text-[#F2EFE9] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 2.39:1 Screening Frame */}
            <div className="relative aspect-[16/9] sm:aspect-[2.39/1] w-full bg-[#030406] overflow-hidden flex items-center justify-center border border-[#15516E]/45">
              {hasRealVideo ? (
                <video
                  ref={videoRef}
                  src={filmConfig.media.trailerVideoUrl}
                  poster={filmConfig.media.trailerPoster}
                  autoPlay
                  playsInline
                  muted={isMuted}
                  onTimeUpdate={() => {
                    if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
                  }}
                  onLoadedMetadata={() => {
                    if (videoRef.current) setDuration(videoRef.current.duration || 60);
                  }}
                  onEnded={() => setIsPlaying(false)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="relative w-full h-full overflow-hidden">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeChapter.timeStart}
                      initial={{ opacity: 0, scale: 1.09 }}
                      animate={{ opacity: 0.78, scale: isPlaying ? 1.0 : 1.04 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 2.2, ease: 'easeOut' }}
                      className="absolute inset-0"
                    >
                      <CinemaImage
                        src={activeChapter.image}
                        alt={activeChapter.intertitle}
                        className="w-full h-full object-cover object-center"
                      />
                    </motion.div>
                  </AnimatePresence>

                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#050709]/95 via-[#050709]/35 to-[#050709]/65"
                  />
                  <div aria-hidden="true" className="absolute inset-0 film-grain pointer-events-none" />

                  <div className="relative z-10 h-full flex flex-col items-center justify-center text-center px-6 sm:px-12">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeChapter.intertitle}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                        className="max-w-3xl space-y-3"
                      >
                        <p className="font-mono text-[10px] tracking-[0.28em] uppercase text-[#D4A359]">
                          {activeChapter.sceneTag}
                        </p>
                        <p className="font-display text-3xl sm:text-5xl md:text-6xl tracking-[0.1em] text-[#F2EFE9] font-normal">
                          {activeChapter.intertitle}
                        </p>
                        <p className="font-display italic text-lg sm:text-2xl text-[#E8C282]">
                          {activeChapter.dialogue}
                        </p>
                        <p className="text-xs tracking-[0.14em] uppercase text-[#9CA8B3]">
                          {activeChapter.subtitle}
                        </p>
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>
              )}
            </div>

            {/* 6-Scene Chapter Jump Strip */}
            {!hasRealVideo && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-3">
                {filmConfig.media.teaserChapters.map((chapter, idx) => {
                  const isCurrent = activeChapter.timeStart === chapter.timeStart;
                  return (
                    <button
                      key={chapter.intertitle}
                      type="button"
                      onClick={() => handleSeek(chapter.timeStart + 0.05)}
                      className={`px-3 py-2 text-left border transition-colors cursor-pointer truncate ${
                        isCurrent
                          ? 'border-[#15516E] bg-[#0B1822] text-[#E8C282]'
                          : 'border-white/8 bg-[#050709] text-[#9CA8B3] hover:border-white/20 hover:text-[#F2EFE9]'
                      }`}
                    >
                      <span className="font-mono text-[10px] tracking-[0.14em] block tabular-nums truncate">
                        {String(idx + 1).padStart(2, '0')} · {chapter.intertitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Minimal Theatre Controls */}
            <div className="py-4 px-2 sm:px-0 space-y-3.5">
              <div className="flex items-center gap-4">
                <span className="font-mono text-[11px] tabular-nums text-[#9CA8B3] w-11">
                  {formatTime(currentTime)}
                </span>
                <input
                  type="range"
                  aria-label="Treyler zaman xətti"
                  min={0}
                  max={duration}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => handleSeek(parseFloat(e.target.value))}
                  className="w-full h-1 bg-white/15 accent-[#15516E] cursor-pointer"
                />
                <span className="font-mono text-[11px] tabular-nums text-[#9CA8B3] w-11 text-right">
                  {formatTime(duration)}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Fasilə ver' : 'Oynat'}
                    className="min-h-[40px] px-4 inline-flex items-center gap-2 text-[11px] tracking-[0.2em] uppercase text-[#F2EFE9] hover:text-[#E8C282] border border-white/15 hover:border-[#D4A359]/50 transition-colors cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isPlaying ? 'Fasilə' : 'Oynat'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted ? 'Səsi aç' : 'Səsi bağla'}
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[#9CA8B3] hover:text-[#F2EFE9] border border-white/15 transition-colors cursor-pointer"
                  >
                    {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>

                <div className="flex items-center gap-4">
                  <span className="hidden sm:inline text-[10px] font-mono tracking-[0.16em] uppercase text-[#9CA8B3]/65">
                    SPACE · Oynat &nbsp;|&nbsp; F · Tam ekran &nbsp;|&nbsp; ESC · Bağla
                  </span>
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    aria-label={isFullscreen ? 'Tam ekrandan çıx' : 'Tam ekran'}
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[#9CA8B3] hover:text-[#F2EFE9] border border-white/15 transition-colors cursor-pointer"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
