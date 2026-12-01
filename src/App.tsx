import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { TheatreCurtainIntro } from './components/TheatreCurtainIntro';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { MarqueeRibbon } from './components/MarqueeRibbon';
import { FilmSynopsisSection } from './components/FilmSynopsisSection';
import { TrailerSection } from './components/TrailerSection';
import { TrailerModal } from './components/TrailerModal';
import { CastCrewSection } from './components/CastCrewSection';
import { GallerySection } from './components/GallerySection';
import { PremiereSection } from './components/PremiereSection';
import { Footer } from './components/Footer';

const INTRO_SESSION_KEY = 'ucurum_curtain_seen_v1';

export default function App() {
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(INTRO_SESSION_KEY) !== 'true';
    } catch {
      return true;
    }
  });
  const [introDone, setIntroDone] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(INTRO_SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailerStartTime, setTrailerStartTime] = useState(0);

  const openTrailer = useCallback((startSeconds = 0) => {
    setTrailerStartTime(startSeconds);
    setTrailerOpen(true);
  }, []);

  const handleIntroComplete = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, 'true');
    } catch {
      // ignore storage failure
    }
    setShowIntro(false);
    setIntroDone(true);
  }, []);

  useEffect(() => {
    if (showIntro || trailerOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [showIntro, trailerOpen]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#050709] text-[#F2EFE9] selection:bg-[#15516E] selection:text-[#F2EFE9]">
        <TheatreCurtainIntro isOpen={showIntro} onComplete={handleIntroComplete} />

        <Navbar introActive={showIntro} />

        <main>
          <HeroSection introDone={introDone} onWatchTrailer={() => openTrailer(0)} />
          <MarqueeRibbon />
          <FilmSynopsisSection />
          <TrailerSection onOpenTrailer={openTrailer} />
          <CastCrewSection />
          <GallerySection />
          <PremiereSection />
        </main>

        <Footer />

        <TrailerModal
          isOpen={trailerOpen}
          initialTime={trailerStartTime}
          onClose={() => setTrailerOpen(false)}
        />
      </div>
    </MotionConfig>
  );
}
