import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';

export function PremiereSection() {
  const [noticeOpen, setNoticeOpen] = useState(false);

  useEffect(() => {
    if (!noticeOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNoticeOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [noticeOpen]);

  return (
    <section
      id="premyera"
      className="relative py-28 sm:py-40 bg-[#050506] border-t border-white/8 overflow-hidden"
    >
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        <motion.div
          initial={{ opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-3xl mx-auto text-center"
        >
          <p className="text-[11px] tracking-[0.32em] uppercase text-[#C8A46B] mb-5">
            {filmConfig.premiere.date} · {filmConfig.premiere.venue}
          </p>

          <h2 className="font-display italic text-3xl sm:text-5xl md:text-6xl font-normal text-[#F4EFE6] text-balance leading-[1.14]">
            “{filmConfig.meta.subTagline}”
          </h2>

          <div className="mt-11">
            <button
              type="button"
              onClick={() => setNoticeOpen(true)}
              className="inline-flex items-center justify-center min-h-[50px] px-10 py-3.5 bg-[#68121F] hover:bg-[#821828] text-[#F4EFE6] text-[11px] tracking-[0.28em] uppercase font-medium transition-colors duration-300 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
            >
              {filmConfig.premiere.ctaLabel}
            </button>
          </div>
        </motion.div>
      </div>

      {/* Premiere Information Modal */}
      <AnimatePresence>
        {noticeOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={filmConfig.premiere.noticeTitle}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setNoticeOpen(false)}
            className="fixed inset-0 z-50 bg-[#040405]/92 flex items-center justify-center p-5"
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-lg bg-[#0A0A0D] border border-white/15 p-8 sm:p-11 text-center"
            >
              <button
                type="button"
                onClick={() => setNoticeOpen(false)}
                aria-label="Bağla"
                className="absolute top-4 right-4 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[#A8A095] hover:text-[#F4EFE6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <p className="text-[10px] tracking-[0.28em] uppercase text-[#C8A46B] mb-4">
                {filmConfig.meta.title} · {filmConfig.premiere.venue}
              </p>

              <h3 className="font-display text-3xl text-[#F4EFE6] leading-snug">
                {filmConfig.premiere.noticeTitle}
              </h3>

              <p className="mt-4 text-sm leading-relaxed text-[#A8A095]">
                {filmConfig.premiere.noticeBody}
              </p>

              <button
                type="button"
                onClick={() => setNoticeOpen(false)}
                className="mt-8 min-h-[44px] px-8 border border-[#C8A46B]/50 hover:bg-[#C8A46B] hover:text-[#050506] text-[#E0C08B] text-[11px] tracking-[0.24em] uppercase transition-colors cursor-pointer"
              >
                Bağla
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
