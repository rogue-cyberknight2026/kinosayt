import { motion } from 'motion/react';
import { filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

export function FilmSynopsisSection() {
  const { leadFrame } = filmConfig.story;

  return (
    <section id="film" className="relative py-24 sm:py-36 bg-[#060405]">
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-stretch">
          {/* Left: Screenplay Synopsis & Core Conflict (5 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 flex flex-col justify-center space-y-6"
          >
            <p className="text-[11px] tracking-[0.3em] uppercase text-[#E0485A]">
              {filmConfig.story.sectionLabel}
            </p>

            <h2 className="font-display text-3xl sm:text-5xl font-normal leading-[1.1] text-[#F3ECEA] text-balance">
              {filmConfig.story.headline}
            </h2>

            <p className="text-base sm:text-lg leading-[1.8] text-[#A89C9E]">
              {filmConfig.story.hookCopy}
            </p>

            <div className="pt-3">
              <div aria-hidden="true" className="w-32 anamorphic-line h-px mb-5" />
              <p className="font-display italic text-xl sm:text-2xl text-[#F06A78]/95">
                {filmConfig.story.internalQuote}
              </p>
            </div>
          </motion.div>

          {/* Right: Atmospheric Empty Building Still (7 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.9, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 flex flex-col"
          >
            <div className="group relative aspect-[16/10] w-full overflow-hidden bg-[#0D0709] border border-[#9E1B2B]/50 shadow-[0_30px_80px_rgba(0,0,0,0.72)]">
              <CinemaImage
                src={leadFrame.image}
                alt={leadFrame.title}
                className="w-full h-full object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.035]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#060405]/92 via-[#060405]/24 to-[#060405]/40"
              />

              <div className="absolute top-5 inset-x-6 sm:inset-x-8 flex items-center justify-between text-[10px] font-mono tracking-[0.22em] text-[#F3ECEA]/85">
                <span>{leadFrame.coordinate}</span>
                <span className="text-[#E0485A]">{filmConfig.meta.title}</span>
              </div>

              {/* Delicate 35mm Cinema Viewfinder Corner Ticks */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4"
              >
                <span className="absolute top-0 left-0 w-4 h-4 border-t border-l border-[#E0485A]/55" />
                <span className="absolute top-0 right-0 w-4 h-4 border-t border-r border-[#E0485A]/55" />
                <span className="absolute bottom-0 left-0 w-4 h-4 border-b border-l border-[#E0485A]/55" />
                <span className="absolute bottom-0 right-0 w-4 h-4 border-b border-r border-[#E0485A]/55" />
              </div>

              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10">
                <p className="text-[10px] tracking-[0.26em] uppercase text-[#E0485A] mb-2">
                  {leadFrame.title}
                </p>
                <p className="font-display italic text-2xl sm:text-3xl text-[#F3ECEA]">
                  {leadFrame.whisper}
                </p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Full-Width 4-Column Architectural Specs Strip from Screenplay Page 2 */}
        <motion.dl
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="mt-16 pt-10 border-t border-white/10 grid grid-cols-2 md:grid-cols-4 gap-8"
        >
          {filmConfig.story.specsSummary.map((item) => (
            <div
              key={item.label}
              className="group relative pt-1 md:border-r md:last:border-r-0 border-white/6 md:pr-6"
            >
              <dt className="text-[10px] tracking-[0.24em] uppercase text-[#A89C9E] group-hover:text-[#E0485A] transition-colors">
                {item.label}
              </dt>
              <dd className="mt-2 font-display text-2xl sm:text-3xl text-[#F3ECEA] tabular-nums">
                {item.value}
              </dd>
            </div>
          ))}
        </motion.dl>
      </div>
    </section>
  );
}
