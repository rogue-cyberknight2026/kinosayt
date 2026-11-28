import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

export function FilmSynopsisSection() {
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const [showSpecs, setShowSpecs] = useState(false);

  const activeFrame = filmConfig.mysteryFrames[activeFrameIdx];

  return (
    <section id="film" className="relative py-24 sm:py-36 bg-[#050506]">
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          {/* Left: Sharp, Intriguing 2-Sentence Hook + Quick Info Toggle (5 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 space-y-6"
          >
            <p className="text-[11px] tracking-[0.3em] uppercase text-[#C8A46B]">
              {filmConfig.story.sectionLabel}
            </p>

            <h2 className="font-display text-3xl sm:text-5xl font-normal leading-[1.12] text-[#F4EFE6] text-balance">
              {filmConfig.story.headline}
            </h2>

            <p className="text-base sm:text-lg leading-[1.8] text-[#A8A095]">
              {filmConfig.story.hookCopy}
            </p>

            {/* Interactive Frame Switcher */}
            <div className="pt-4 space-y-3">
              <p className="text-[10px] tracking-[0.26em] uppercase text-[#A8A095]/75">
                Gizli Kadrlara Bax
              </p>
              <div className="flex flex-wrap gap-6 border-b border-white/10 pb-3">
                {filmConfig.mysteryFrames.map((frame, idx) => {
                  const isActive = idx === activeFrameIdx;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => setActiveFrameIdx(idx)}
                      className={`relative py-1 text-[11px] tracking-[0.2em] uppercase transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B] ${
                        isActive ? 'text-[#E0C08B]' : 'text-[#A8A095]/70 hover:text-[#F4EFE6]'
                      }`}
                    >
                      {frame.label}
                      <span
                        aria-hidden="true"
                        className={`block mt-1 h-px bg-[#C8A46B] transition-transform duration-300 origin-left ${
                          isActive ? 'scale-x-100' : 'scale-x-0'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Compact Specs Drawer via DAHA ƏTRAFLI */}
            <div className="pt-2">
              <button
                type="button"
                aria-expanded={showSpecs}
                onClick={() => setShowSpecs((prev) => !prev)}
                className="inline-flex items-center gap-3 min-h-[40px] text-[11px] tracking-[0.24em] uppercase text-[#C8A46B] hover:text-[#E0C08B] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
              >
                <span>{showSpecs ? 'GİZLƏT' : 'DAHA ƏTRAFLI'}</span>
                <span aria-hidden="true" className="h-px w-8 bg-[#C8A46B]/60" />
              </button>

              <AnimatePresence>
                {showSpecs && (
                  <motion.dl
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden pt-4 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/10 mt-3"
                  >
                    {filmConfig.story.specsSummary.map((item) => (
                      <div key={item.label}>
                        <dt className="text-[10px] tracking-[0.2em] uppercase text-[#A8A095]">
                          {item.label}
                        </dt>
                        <dd className="mt-1 font-display text-xl text-[#F4EFE6]">{item.value}</dd>
                      </div>
                    ))}
                  </motion.dl>
                )}
              </AnimatePresence>
            </div>
          </motion.div>

          {/* Right: Interactive Mystery Cinema Plate (7 cols) */}
          <div className="lg:col-span-7">
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0B0B0D]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeFrame.id}
                  initial={{ opacity: 0, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0"
                >
                  <CinemaImage
                    src={activeFrame.image}
                    alt={activeFrame.title}
                    className="w-full h-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#050506]/90 via-[#050506]/20 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10">
                    <p className="text-[10px] tracking-[0.26em] uppercase text-[#C8A46B] mb-2">
                      {activeFrame.title}
                    </p>
                    <p className="font-display italic text-2xl sm:text-3xl text-[#F4EFE6]">
                      {activeFrame.whisper}
                    </p>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
