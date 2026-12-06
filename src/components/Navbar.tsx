import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useScroll, useSpring } from 'motion/react';
import { Menu, X } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';
import { CinemaAudioPlayer } from './CinemaAudioPlayer';

const NAV_ITEMS = [
  { id: 'film', label: 'FİLM HAQQINDA' },
  { id: 'trailer', label: 'TREYLER' },
  { id: 'cast', label: 'AKTYOR HEYƏTİ' },
  { id: 'gallery', label: 'KADR ARXASI' },
  { id: 'premyera', label: 'PREMYERA' },
];

interface NavbarProps {
  introActive: boolean;
  trailerOpen: boolean;
  onOpenTicketPage: () => void;
}

export function Navbar({ introActive, trailerOpen, onOpenTicketPage }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [activeId, setActiveId] = useState<string>('film');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 56);

      const offsets = NAV_ITEMS.map((item) => {
        const el = document.getElementById(item.id);
        if (!el) return { id: item.id, top: Number.POSITIVE_INFINITY };
        const rect = el.getBoundingClientRect();
        return { id: item.id, top: Math.abs(rect.top - 160) };
      });
      offsets.sort((a, b) => a.top - b.top);
      if (offsets[0] && offsets[0].top < window.innerHeight * 0.9) {
        setActiveId(offsets[0].id);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-all duration-500 ${
        scrolled && !introActive
          ? 'bg-[#060405]/90 backdrop-blur-md border-b border-white/10 py-3.5'
          : 'bg-gradient-to-b from-[#060405]/85 to-transparent py-5'
      }`}
    >
      {/* Top hairline scroll progress bar */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
        className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#5E0C18] via-[#B91C2E] to-[#F06A78]"
      />

      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 flex items-center justify-between gap-8">
        {/* Zone 1: Single wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="font-display text-xl sm:text-2xl font-medium tracking-[0.2em] text-[#F3ECEA] hover:text-[#F06A78] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A]"
        >
          {filmConfig.meta.title}
        </a>

        {/* Zone 2: Minimalist single-line editorial links */}
        <nav aria-label="Əsas naviqasiya" className="hidden lg:flex items-center gap-8">
          {NAV_ITEMS.map((item) => {
            const isActive = activeId === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(item.id);
                }}
                className={`relative py-1.5 text-[11px] tracking-[0.22em] uppercase transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A] ${
                  isActive ? 'text-[#F3ECEA]' : 'text-[#A89C9E] hover:text-[#F3ECEA]'
                }`}
              >
                {item.label}
                {isActive && (
                  <motion.span
                    layoutId="nav-active-underline"
                    aria-hidden="true"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-gradient-to-r from-[#E0485A] via-[#F06A78] to-[#E0485A] shadow-[0_0_10px_rgba(224,72,90,0.65)]"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Minimal soundtrack control & ticket action */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <CinemaAudioPlayer trailerOpen={trailerOpen} />

          <button
            type="button"
            onClick={onOpenTicketPage}
            className="hidden sm:inline-flex items-center justify-center min-h-[40px] px-5 py-2 text-[11px] tracking-[0.22em] uppercase font-medium text-[#F06A78] hover:text-[#F3ECEA] border border-[#B91C2E]/60 hover:bg-[#9E1B2B] transition-all duration-300 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A]"
          >
            BİLET AL
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Menyunu bağla' : 'Menyunu aç'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[#F3ECEA] hover:text-[#E0485A] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="lg:hidden bg-[#0A0506]/98 backdrop-blur-md border-t border-white/10 px-6 py-8"
          >
            <nav aria-label="Mobil naviqasiya" className="flex flex-col gap-2">
              {NAV_ITEMS.map((item, idx) => (
                <motion.a
                  key={item.id}
                  href={`#${item.id}`}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25, delay: idx * 0.04 }}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(item.id);
                  }}
                  className="min-h-[44px] flex items-center text-xs tracking-[0.24em] uppercase text-[#F3ECEA] hover:text-[#F06A78] border-b border-white/6 transition-colors"
                >
                  {item.label}
                </motion.a>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenTicketPage();
                }}
                className="mt-5 min-h-[44px] w-full text-xs tracking-[0.22em] uppercase font-medium text-[#F3ECEA] bg-[#9E1B2B] hover:bg-[#B91C2E] transition-colors cursor-pointer"
              >
                BİLET AL
              </button>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
