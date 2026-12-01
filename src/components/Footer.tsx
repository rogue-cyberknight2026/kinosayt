import { Heart, QrCode, Shield } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';

interface FooterProps {
  onOpenAdmin?: () => void;
  onOpenGate?: () => void;
}

export function Footer({ onOpenAdmin, onOpenGate }: FooterProps) {
  return (
    <footer className="bg-[#050709] border-t border-white/8 py-16 sm:py-20">
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-10 pb-12 border-b border-white/8">
          <div>
            <p className="font-display text-3xl sm:text-4xl tracking-[0.18em] text-[#F2EFE9]">
              {filmConfig.meta.title}
            </p>
            <p className="mt-2 text-[11px] tracking-[0.24em] uppercase text-[#D4A359]">
              {filmConfig.meta.label}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            {onOpenGate && (
              <button
                type="button"
                onClick={onOpenGate}
                className="inline-flex items-center gap-1.5 text-[11px] tracking-[0.18em] uppercase text-[#9CA8B3]/80 hover:text-[#E8C282] transition-colors cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Nəzarət-Buraxılış</span>
              </button>
            )}

            {onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 text-[11px] tracking-[0.18em] uppercase text-[#9CA8B3]/80 hover:text-[#E8C282] transition-colors cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Admin Panel</span>
              </button>
            )}

            <a
              href={`mailto:${filmConfig.meta.contactEmail}`}
              className="text-[11px] tracking-[0.2em] uppercase text-[#9CA8B3] hover:text-[#F2EFE9] transition-colors"
            >
              Mətbuat və Festival Əlaqəsi
            </a>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#9CA8B3]/75">
          <p>
            © {filmConfig.meta.releaseYear} {filmConfig.meta.title}. Bütün hüquqlar qorunur.
          </p>
          <p className="inline-flex items-center gap-1.5 tracking-[0.14em] text-[#9CA8B3]">
            <span>Made with</span>
            <Heart className="w-3.5 h-3.5 text-[#D93848] fill-[#D93848]" aria-label="heart" />
            <span>by</span>
            <span className="text-[#F2EFE9] font-medium">Hasan Alakbarzzde</span>
          </p>
          <p className="tracking-[0.2em] uppercase">{filmConfig.meta.directorCredit}</p>
        </div>
      </div>
    </footer>
  );
}
