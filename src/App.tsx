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
import { FilmChatbot } from './components/FilmChatbot';
import { AdminPanelModal } from './components/AdminPanelModal';
import { GateScannerModal } from './components/GateScannerModal';
import { TicketBookingPage, type TicketPageMode } from './components/TicketBookingPage';
import { QrTicketCard } from './components/QrTicketCard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DigitalTicketDoc, fetchTicketById } from './lib/ticketingService';
import { syncDocumentSeo } from './lib/seo';

const INTRO_SESSION_KEY = 'ucurum_curtain_seen_v1';

type AppRoute = 'home' | 'bilet' | 'admin' | 'nezaret';

function resolveRouteFromLocation(): AppRoute {
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (path === '/admin' || hash === '#admin') return 'admin';
  if (path === '/nezaret' || path === '/gate' || hash === '#gate' || hash === '#nezaret') {
    return 'nezaret';
  }
  if (path === '/bilet' || hash === '#bilet') return 'bilet';
  return 'home';
}

function resolveTicketModeFromLocation(): TicketPageMode {
  try {
    const tab = new URLSearchParams(window.location.search).get('tab');
    return tab === 'yoxla' || tab === 'lookup' ? 'lookup' : 'book';
  } catch {
    return 'book';
  }
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => resolveRouteFromLocation());
  const [ticketMode, setTicketMode] = useState<TicketPageMode>(() =>
    resolveTicketModeFromLocation(),
  );
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      const hasTicketParam = new URLSearchParams(window.location.search).has('ticket');
      if (resolveRouteFromLocation() !== 'home' || hasTicketParam) return false;
      return sessionStorage.getItem(INTRO_SESSION_KEY) !== 'true';
    } catch {
      return true;
    }
  });
  const [introDone, setIntroDone] = useState<boolean>(() => {
    try {
      const hasTicketParam = new URLSearchParams(window.location.search).has('ticket');
      if (resolveRouteFromLocation() !== 'home' || hasTicketParam) return true;
      return sessionStorage.getItem(INTRO_SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailerStartTime, setTrailerStartTime] = useState(0);

  const [publicTicket, setPublicTicket] = useState<DigitalTicketDoc | null>(null);
  const [publicTicketOpen, setPublicTicketOpen] = useState(false);
  const [publicTicketError, setPublicTicketError] = useState('');

  const navigateTo = useCallback((nextRoute: AppRoute, nextTicketMode: TicketPageMode = 'book') => {
    let targetPath = '/';
    if (nextRoute === 'admin') targetPath = '/admin';
    else if (nextRoute === 'nezaret') targetPath = '/nezaret';
    else if (nextRoute === 'bilet') {
      targetPath = nextTicketMode === 'lookup' ? '/bilet?tab=yoxla' : '/bilet';
    }

    try {
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (currentFull !== targetPath || window.location.hash) {
        window.history.pushState({}, '', targetPath);
      }
    } catch {
      // ignore history errors
    }

    if (nextRoute === 'bilet') {
      setTicketMode(nextTicketMode);
    }
    setRoute(nextRoute);
    if (nextRoute !== 'home') {
      setShowIntro(false);
      setIntroDone(true);
    }
    try {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch {
      window.scrollTo(0, 0);
    }
  }, []);

  const handleTicketModeUrlSync = useCallback((mode: TicketPageMode) => {
    setTicketMode(mode);
    try {
      const target = mode === 'lookup' ? '/bilet?tab=yoxla' : '/bilet';
      window.history.replaceState({}, '', target);
    } catch {
      // ignore history errors
    }
  }, []);

  const openTrailer = useCallback((startSeconds = 0) => {
    setTrailerStartTime(startSeconds);
    setTrailerOpen(true);
  }, []);

  const handleRevealStart = useCallback(() => {
    setIntroDone(true);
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

  // Sync browser back/forward navigation and hashes
  useEffect(() => {
    const syncRoute = () => {
      setRoute(resolveRouteFromLocation());
      setTicketMode(resolveTicketModeFromLocation());
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  useEffect(() => {
    syncDocumentSeo(route, ticketMode);
  }, [route, ticketMode]);

  useEffect(() => {
    if (route === 'home' && (showIntro || trailerOpen || publicTicketOpen)) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [route, showIntro, trailerOpen, publicTicketOpen]);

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

  if (route === 'admin') {
    return (
      <ErrorBoundary>
        <AdminPanelModal
          isOpen={true}
          standalone={true}
          onClose={() => navigateTo('home')}
          onOpenGate={() => navigateTo('nezaret')}
        />
      </ErrorBoundary>
    );
  }

  if (route === 'nezaret') {
    return (
      <ErrorBoundary>
        <GateScannerModal
          isOpen={true}
          standalone={true}
          onClose={() => navigateTo('home')}
        />
      </ErrorBoundary>
    );
  }

  if (route === 'bilet') {
    return (
      <ErrorBoundary>
        <MotionConfig reducedMotion="user">
          <TicketBookingPage
            initialMode={ticketMode}
            onModeChange={handleTicketModeUrlSync}
            onClose={() => navigateTo('home')}
          />
          <FilmChatbot />
        </MotionConfig>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[#060405] text-[#F3ECEA] selection:bg-[#9E1B2B] selection:text-[#F3ECEA]">
          <TheatreCurtainIntro
            isOpen={showIntro}
            onRevealStart={handleRevealStart}
            onComplete={handleIntroComplete}
          />

          <Navbar
            introActive={showIntro}
            trailerOpen={trailerOpen}
            onOpenTicketPage={() => navigateTo('bilet', 'book')}
          />

          <main>
            <HeroSection
              introDone={introDone}
              onWatchTrailer={() => openTrailer(0)}
              onOpenTicketPage={() => navigateTo('bilet', 'book')}
            />
            <MarqueeRibbon />
            <FilmSynopsisSection />
            <TrailerSection onOpenTrailer={openTrailer} />
            <CastCrewSection />
            <GallerySection />
            <PremiereSection onOpenTicketPage={(m) => navigateTo('bilet', m)} />
          </main>

          <Footer />

          <FilmChatbot hidden={showIntro || trailerOpen || publicTicketOpen} />

          <TrailerModal
            isOpen={trailerOpen}
            initialTime={trailerStartTime}
            onClose={() => setTrailerOpen(false)}
          />

          {publicTicketOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Rəqəmsal QR Bilet"
              onClick={closePublicTicket}
              className="fixed inset-0 z-50 bg-[#040203]/93 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-2xl bg-[#0D0709] border border-[#9E1B2B] p-6 sm:p-8 space-y-5"
              >
                <button
                  type="button"
                  onClick={closePublicTicket}
                  aria-label="Bağla"
                  className="absolute top-4 right-4 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>

                <p className="font-mono text-[10px] tracking-[0.26em] uppercase text-[#E0485A]">
                  UÇURUM · RƏQƏMSAL QR BİLET
                </p>

                {publicTicket ? (
                  <QrTicketCard ticket={publicTicket} />
                ) : publicTicketError ? (
                  <div className="bg-[#230B0E] border border-[#DC2626] p-6 text-sm text-[#FECACA]">
                    {publicTicketError}
                  </div>
                ) : (
                  <p className="text-sm text-[#A89C9E] py-10 text-center">Bilet yüklənir...</p>
                )}
              </div>
            </div>
          )}
        </div>
      </MotionConfig>
    </ErrorBoundary>
  );
}
