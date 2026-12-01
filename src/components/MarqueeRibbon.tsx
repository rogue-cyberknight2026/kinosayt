import { filmConfig } from '../config/filmConfig';

export function MarqueeRibbon() {
  const items = filmConfig.marqueeItems;

  return (
    <div
      aria-hidden="true"
      className="marquee-wrapper relative w-full overflow-hidden border-y border-white/8 bg-[#080C10] py-3.5 select-none"
    >
      <div className="animate-marquee-slow items-center">
        {[0, 1].map((dup) => (
          <div key={dup} className="flex items-center shrink-0">
            {items.map((text, idx) => (
              <div key={`${dup}-${idx}`} className="flex items-center shrink-0">
                <span className="px-6 text-[11px] tracking-[0.28em] uppercase text-[#9CA8B3]/85 whitespace-nowrap">
                  {text}
                </span>
                <span className="text-[#D4A359]/65 text-xs">✦</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
