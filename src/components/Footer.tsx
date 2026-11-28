import { filmConfig } from '../config/filmConfig';

export function Footer() {
  return (
    <footer className="bg-[#050506] border-t border-white/8 py-16 sm:py-20">
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-10 pb-12 border-b border-white/8">
          <div>
            <p className="font-display text-3xl sm:text-4xl tracking-[0.18em] text-[#F4EFE6]">
              {filmConfig.meta.title}
            </p>
            <p className="mt-2 text-[11px] tracking-[0.24em] uppercase text-[#C8A46B]">
              {filmConfig.meta.label}
            </p>
          </div>

          <a
            href={`mailto:${filmConfig.meta.contactEmail}`}
            className="text-[11px] tracking-[0.2em] uppercase text-[#A8A095] hover:text-[#F4EFE6] transition-colors"
          >
            Mətbuat və Festival Əlaqəsi
          </a>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#A8A095]/65">
          <p>
            © {filmConfig.meta.releaseYear} {filmConfig.meta.title}. Bütün hüquqlar qorunur.
          </p>
          <p className="tracking-[0.2em] uppercase">Şirvan · Azərbaycan</p>
        </div>
      </div>
    </footer>
  );
}
