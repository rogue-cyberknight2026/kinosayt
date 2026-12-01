import { Heart } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';

export function Footer() {
  return (
    <footer className="bg-[#060405] border-t border-white/8 py-16 sm:py-20">
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-10 pb-12 border-b border-white/8">
          <div>
            <p className="font-display text-3xl sm:text-4xl tracking-[0.18em] text-[#F3ECEA]">
              {filmConfig.meta.title}
            </p>
            <p className="mt-2 text-[11px] tracking-[0.24em] uppercase text-[#E0485A]">
              {filmConfig.meta.label}
            </p>
          </div>

          <a
            href={`mailto:${filmConfig.meta.contactEmail}`}
            className="text-[11px] tracking-[0.2em] uppercase text-[#A89C9E] hover:text-[#F3ECEA] transition-colors"
          >
            Mətbuat və Festival Əlaqəsi
          </a>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#A89C9E]/80">
          <p>
            © {filmConfig.meta.releaseYear} {filmConfig.meta.title}. Bütün hüquqlar qorunur.
          </p>
          <p className="inline-flex items-center gap-1.5 tracking-[0.14em] text-[#A89C9E]">
            <span>Made with</span>
            <Heart className="w-3.5 h-3.5 text-[#D93848] fill-[#D93848]" aria-label="heart" />
            <span>by</span>
            <span className="text-[#F3ECEA] font-medium">Hasan Alakbarzzde</span>
          </p>
          <p className="tracking-[0.2em] uppercase">{filmConfig.meta.directorCredit}</p>
        </div>
      </div>
    </footer>
  );
}
