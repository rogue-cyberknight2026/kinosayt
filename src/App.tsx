import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { X } from 'lucide-react';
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
import { AdminPanelModal } from './components/AdminPanelModal';
import { GateScannerModal } from './components/GateScannerModal';
import { QrTicketCard } from './components/QrTicketCard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DigitalTicketDoc, fetchTicketById } from './lib/ticketingService';

const INTRO_SESSION_KEY = 'ucurum_curtain_seen_v1';

export default function App() {
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      const hasTicketParam = new URLSearchParams(window.location.search).has('ticket');
      const hasToolHash =
        window.location.hash === '#admin' || window.location.hash === '#gate';
      if (hasTicketParam || hasToolHash) return false;
      return sessionStorage.getItem(INTRO_SESSION_KEY) !== 'true';
    } catch {
      return true;
    }
  });
  const [introDone, setIntroDone] = useState<boolean>(() => {
    try {
      const hasTicketParam = new URLSearchParams(window.location.search).has('ticket');
      const hasToolHash =
        window.location.hash === '#admin' || window.location.hash === '#gate';
      if (hasTicketParam || hasToolHash) return true;
      return sessionStorage.getItem(INTRO_SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailerStartTime, setTrailerStartTime] = useState(0);

  const [adminOpen, setAdminOpen] = useState<boolean>(
    () => window.location.hash === '#admin'
  );
  const [gateOpen, setGateOpen] = useState<boolean>(
    () => window.location.hash === '#gate'
  );
  const [publicTicket, setPublicTicket] = useState<DigitalTicketDoc | null>(null);
  const [publicTicketOpen, setPublicTicketOpen] = useState(false);
  const [publicTicketError, setPublicTicketError] = useState('');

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

  // Open shared ?ticket=TKT-... link directly
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ticketParam = params.get('ticket');
    if (!ticketParam) return;
    setPublicTicketOpen(true);
    fetchTicketById(ticketParam)
      .then((docData) => {
        if (docData) {
          setPublicTicket(docData);
          setPublicTicketError('');
        } else {
          setPublicTicketError('Bu kodla aktiv bilet tapılmadı.');
        }
      })
      .catch(() => {
        setPublicTicketError('Bilet məlumatları yüklənərkən xəta baş verdi.');
      });
  }, []);

  // Support #admin and #gate URL hash triggers
  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#admin') {
        setGateOpen(false);
        setAdminOpen(true);
      } else if (window.location.hash === '#gate') {
        setAdminOpen(false);
        setGateOpen(true);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (showIntro || trailerOpen || adminOpen || gateOpen || publicTicketOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [showIntro, trailerOpen, adminOpen, gateOpen, publicTicketOpen]);

  const closePublicTicket = () => {
    setPublicTicketOpen(false);
    setPublicTicket(null);
    setPublicTicketError('');
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('ticket');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
  };

  return (
    <ErrorBoundary>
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

          <Footer
            onOpenAdmin={() => {
              setGateOpen(false);
              setAdminOpen(true);
            }}
            onOpenGate={() => {
              setAdminOpen(false);
              setGateOpen(true);
            }}
          />

          <TrailerModal
            isOpen={trailerOpen}
            initialTime={trailerStartTime}
            onClose={() => setTrailerOpen(false)}
          />

          <AdminPanelModal
            isOpen={adminOpen}
            onClose={() => {
              setAdminOpen(false);
              if (window.location.hash === '#admin') {
                window.history.replaceState({}, '', window.location.pathname + window.location.search);
              }
            }}
            onOpenGate={() => {
              setAdminOpen(false);
              setGateOpen(true);
            }}
          />

          <GateScannerModal
            isOpen={gateOpen}
            onClose={() => {
              setGateOpen(false);
              if (window.location.hash === '#gate') {
                window.history.replaceState({}, '', window.location.pathname + window.location.search);
              }
            }}
          />

          {publicTicketOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Rəqəmsal QR Bilet"
              onClick={closePublicTicket}
              className="fixed inset-0 z-50 bg-[#040608]/93 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-2xl bg-[#090E13] border border-[#15516E] p-6 sm:p-8 space-y-5"
              >
                <button
                  type="button"
                  onClick={closePublicTicket}
                  aria-label="Bağla"
                  className="absolute top-4 right-4 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[#9CA8B3] hover:text-[#F2EFE9] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>

                <p className="font-mono text-[10px] tracking-[0.26em] uppercase text-[#D4A359]">
                  UÇURUM · RƏQƏMSAL QR BİLET
                </p>

                {publicTicket ? (
                  <QrTicketCard ticket={publicTicket} />
                ) : publicTicketError ? (
                  <div className="bg-[#230B0E] border border-[#DC2626] p-6 text-sm text-[#FECACA]">
                    {publicTicketError}
                  </div>
                ) : (
                  <p className="text-sm text-[#9CA8B3] py-10 text-center">Bilet yüklənir...</p>
                )}
              </div>
            </div>
          )}
        </div>
      </MotionConfig>
    </ErrorBoundary>
  );
}
