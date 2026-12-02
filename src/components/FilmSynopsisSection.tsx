import { useState } from 'react';
import { motion } from 'motion/react';
import { filmConfig } from '../config/filmConfig';
import { CinemaImage } from './CinemaImage';

export function FilmSynopsisSection() {
  const { leadFrame } = filmConfig.story;
  const [frameGlow, setFrameGlow] = useState({ x: 50, y: 50 });

  return (
    <section id="film" className="relative py-24 sm:py-36 bg-[#060405]">
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-stretch">
          {/* Left: Screenplay Synopsis & Core Conflict (5 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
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
              <motion.div
                aria-hidden="true"
                initial={{ scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ duration: 0.9, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
                style={{ transformOrigin: 'left' }}
                className="w-32 anamorphic-line h-px mb-5"
              />
              <motion.blockquote
                initial={{ opacity: 0, x: -10 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ duration: 0.8, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="border-l-2 border-[#B91C2E] pl-5 py-2 bg-gradient-to-r from-[#9E1B2B]/12 to-transparent font-display italic text-xl sm:text-2xl text-[#F06A78]/95"
              >
                {filmConfig.story.internalQuote}
              </motion.blockquote>
            </div>
          </motion.div>

          {/* Right: Atmospheric Empty Building Still (7 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.95, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 flex flex-col"
          >
            <div
              onPointerMove={(e) => {
                if (e.pointerType !== 'mouse') return;
                const rect = e.currentTarget.getBoundingClientRect();
                setFrameGlow({
                  x: ((e.clientX - rect.left) / rect.width) * 100,
                  y: ((e.clientY - rect.top) / rect.height) * 100,
                });
              }}
              className="group relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[#0D0709] border border-[#9E1B2B]/50 hover:border-[#E0485A]/80 shadow-[0_30px_80px_rgba(0,0,0,0.72)] hover:shadow-[0_30px_90px_rgba(158,27,43,0.28)] transition-[border-color,box-shadow] duration-500"
            >
              <CinemaImage
                src={leadFrame.image}
                alt={leadFrame.title}
                className="w-full h-full object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.045]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#060405]/92 via-[#060405]/24 to-[#060405]/40"
              />

              {/* Subtle Mouse-Tracking Crimson Lens Spotlight */}
              <div
                aria-hidden="true"
                style={{
                  background: `radial-gradient(420px circle at ${frameGlow.x}% ${frameGlow.y}%, rgba(224,72,90,0.18), transparent 68%)`,
                }}
                className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
              />

              <div className="absolute top-5 inset-x-6 sm:inset-x-8 flex items-center justify-between text-[10px] font-mono tracking-[0.22em] text-[#F3ECEA]/85">
                <span className="inline-flex items-center gap-2">
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E0485A] opacity-65" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#E0485A]" />
                  </span>
                  <span>{leadFrame.coordinate}</span>
                </span>
                <span className="text-[#E0485A]">{filmConfig.meta.title}</span>
              </div>

              {/* Delicate 35mm Cinema Viewfinder Corner Ticks */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 transition-all duration-500 group-hover:inset-3"
              >
                <span className="absolute top-0 left-0 w-4 h-4 border-t border-l border-[#E0485A]/55 group-hover:border-[#F06A78] transition-colors" />
                <span className="absolute top-0 right-0 w-4 h-4 border-t border-r border-[#E0485A]/55 group-hover:border-[#F06A78] transition-colors" />
                <span className="absolute bottom-0 left-0 w-4 h-4 border-b border-l border-[#E0485A]/55 group-hover:border-[#F06A78] transition-colors" />
                <span className="absolute bottom-0 right-0 w-4 h-4 border-b border-r border-[#E0485A]/55 group-hover:border-[#F06A78] transition-colors" />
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
        <dl className="mt-16 pt-10 border-t border-white/10 grid grid-cols-2 md:grid-cols-4 gap-8">
          {filmConfig.story.specsSummary.map((item, idx) => (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.7, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="group relative pt-1 md:border-r md:last:border-r-0 border-white/6 md:pr-6"
            >
              <span
                aria-hidden="true"
                className="block h-[2px] w-0 group-hover:w-10 bg-[#E0485A] transition-all duration-500 mb-3"
              />
              <dt className="text-[10px] tracking-[0.24em] uppercase text-[#A89C9E] group-hover:text-[#E0485A] transition-colors">
                {item.label}
              </dt>
              <dd className="mt-2 font-display text-2xl sm:text-3xl text-[#F3ECEA] group-hover:text-white tabular-nums transition-colors">
                {item.value}
              </dd>
            </motion.div>
          ))}
        </dl>
      </div>
    </section>
  );
}
