import { motion } from 'motion/react';
import { filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

export function FilmSynopsisSection() {
  const leadFrame = filmConfig.mysteryFrames[0];

  return (
    <section id="film" className="relative py-24 sm:py-36 bg-[#050506]">
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-stretch">
          {/* Left: Clean Editorial Story Hook (5 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 flex flex-col justify-center space-y-6"
          >
            <p className="text-[11px] tracking-[0.3em] uppercase text-[#C8A46B]">
              {filmConfig.story.sectionLabel}
            </p>

            <h2 className="font-display text-3xl sm:text-5xl font-normal leading-[1.1] text-[#F4EFE6] text-balance">
              {filmConfig.story.headline}
            </h2>

            <p className="text-base sm:text-lg leading-[1.8] text-[#A8A095]">
              {filmConfig.story.hookCopy}
            </p>
          </motion.div>

          {/* Right: Atmospheric Cinema Plate (7 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.9, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 flex flex-col"
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0B0B0D] border border-white/10">
              <CinemaImage
                src={leadFrame.image}
                alt={leadFrame.title}
                className="w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#050506]/92 via-[#050506]/25 to-[#050506]/35"
              />

              <div className="absolute top-5 inset-x-6 sm:inset-x-8 flex items-center justify-between text-[10px] font-mono tracking-[0.22em] text-[#F4EFE6]/75">
                <span>{leadFrame.coordinate}</span>
                <span className="text-[#C8A46B]">{filmConfig.meta.title}</span>
              </div>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 border border-white/8"
              />

              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10">
                <p className="text-[10px] tracking-[0.26em] uppercase text-[#C8A46B] mb-2">
                  {leadFrame.title}
                </p>
                <p className="font-display italic text-2xl sm:text-3xl text-[#F4EFE6]">
                  {leadFrame.whisper}
                </p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Full-Width 4-Column Architectural Specs Strip */}
        <motion.dl
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="mt-16 pt-10 border-t border-white/10 grid grid-cols-2 md:grid-cols-4 gap-8"
        >
          {filmConfig.story.specsSummary.map((item) => (
            <div key={item.label}>
              <dt className="text-[10px] tracking-[0.24em] uppercase text-[#A8A095]">
                {item.label}
              </dt>
              <dd className="mt-2 font-display text-2xl sm:text-3xl text-[#F4EFE6] tabular-nums">
                {item.value}
              </dd>
            </div>
          ))}
        </motion.dl>
      </div>
    </section>
  );
}
