import { filmConfig } from '../config/filmConfig';

export function MarqueeRibbon() {
  const items = filmConfig.marqueeItems;

  return (
    <div
      aria-hidden="true"
      className="marquee-wrapper relative w-full overflow-hidden border-y border-white/8 bg-[#0A0507] py-3.5 select-none"
    >
      <div className="animate-marquee-slow items-center">
        {[0, 1].map((dup) => (
          <div key={dup} className="flex items-center shrink-0">
            {items.map((text, idx) => (
              <div key={`${dup}-${idx}`} className="flex items-center shrink-0">
                <span className="px-6 text-[11px] tracking-[0.28em] uppercase text-[#A89C9E] whitespace-nowrap">
                  {text}
                </span>
                <span className="text-[#E0485A]/75 text-xs">✦</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
