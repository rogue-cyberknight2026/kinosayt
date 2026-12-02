import { filmConfig } from '../config/filmConfig';

export function MarqueeRibbon() {
  const items = filmConfig.marqueeItems;

  return (
    <div
      aria-hidden="true"
      className="marquee-wrapper relative w-full overflow-hidden border-y border-white/8 bg-gradient-to-b from-[#0A0507] via-[#0D0609] to-[#080405] py-4 select-none"
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 w-16 sm:w-28 z-10 bg-gradient-to-r from-[#060405] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-16 sm:w-28 z-10 bg-gradient-to-l from-[#060405] to-transparent" />
      <div className="animate-marquee-slow items-center">
        {[0, 1].map((dup) => (
          <div key={dup} className="flex items-center shrink-0">
            {items.map((text, idx) => (
              <div key={`${dup}-${idx}`} className="flex items-center shrink-0">
                <span className="px-6 text-[11px] tracking-[0.28em] uppercase text-[#A89C9E] whitespace-nowrap">
                  {text}
                </span>
                <span className="text-[#E0485A]/80 text-xs">✦</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
