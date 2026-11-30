import { FormEvent, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Ticket, X } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function getCountdown(targetIso: string): CountdownParts {
  const diff = Math.max(0, new Date(targetIso).getTime() - Date.now());
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds };
}

export function PremiereSection() {
  const [modalOpen, setModalOpen] = useState(false);
  const [countdown, setCountdown] = useState<CountdownParts>(() =>
    getCountdown(filmConfig.premiere.targetIsoDate)
  );
  const [selectedTier, setSelectedTier] = useState(filmConfig.premiere.ticketTiers[0].id);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [passCode, setPassCode] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(getCountdown(filmConfig.premiere.targetIsoDate));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = guestName.trim();
    const trimmedEmail = guestEmail.trim();
    if (!trimmedName || !trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Zəhmət olmasa adınızı və düzgün elektron poçt ünvanınızı daxil edin.');
      return;
    }
    setErrorMsg('');
    const randomCode = `UC-2027-${Math.floor(1000 + Math.random() * 9000)}`;
    setPassCode(randomCode);
  };

  const resetReservation = () => {
    setPassCode(null);
    setErrorMsg('');
    setGuestName('');
    setGuestEmail('');
  };

  const activeTierObj =
    filmConfig.premiere.ticketTiers.find((t) => t.id === selectedTier) ||
    filmConfig.premiere.ticketTiers[0];

  const countdownUnits = [
    { label: 'GÜN', value: String(countdown.days).padStart(3, '0') },
    { label: 'SAAT', value: String(countdown.hours).padStart(2, '0') },
    { label: 'DƏQİQƏ', value: String(countdown.minutes).padStart(2, '0') },
    { label: 'SANİYƏ', value: String(countdown.seconds).padStart(2, '0') },
  ];

  return (
    <section
      id="premyera"
      className="relative py-28 sm:py-40 bg-[#050506] border-t border-white/8 overflow-hidden"
    >
      {/* Subtle atmospheric stage glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(640px circle at 50% 45%, rgba(104, 18, 31, 0.16), transparent 70%)',
        }}
      />

      <div className="relative z-10 max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        <motion.div
          initial={{ opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-3xl mx-auto text-center"
        >
          <p className="text-[11px] tracking-[0.32em] uppercase text-[#C8A46B] mb-5">
            05 · {filmConfig.premiere.date} · {filmConfig.premiere.venue}
          </p>

          <h2 className="font-display italic text-3xl sm:text-5xl md:text-6xl font-normal text-[#F4EFE6] text-balance leading-[1.14]">
            “{filmConfig.meta.subTagline}”
          </h2>

          {/* Live Premiere Countdown */}
          <div
            aria-label="Premyeraya qalan vaxt"
            className="mt-12 grid grid-cols-4 gap-3 sm:gap-6 max-w-xl mx-auto border-y border-white/10 py-6"
          >
            {countdownUnits.map((unit) => (
              <div key={unit.label} className="text-center">
                <p className="font-display text-3xl sm:text-5xl text-[#F4EFE6] tabular-nums">
                  {unit.value}
                </p>
                <p className="mt-1.5 font-mono text-[9px] sm:text-[10px] tracking-[0.26em] uppercase text-[#C8A46B]">
                  {unit.label}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-11">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center justify-center gap-3 min-h-[52px] px-10 py-3.5 bg-[#68121F] hover:bg-[#821828] text-[#F4EFE6] text-[11px] tracking-[0.26em] uppercase font-medium transition-all duration-300 hover:shadow-[0_0_32px_rgba(104,18,31,0.55)] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
            >
              <Ticket className="w-4 h-4 text-[#E0C08B]" aria-hidden="true" />
              <span>{filmConfig.premiere.ctaLabel}</span>
            </button>
          </div>
        </motion.div>
      </div>

      {/* Interactive Premiere Reservation & Digital Cinema Pass Modal */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={filmConfig.premiere.noticeTitle}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 z-50 bg-[#040405]/92 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-xl bg-[#0A0A0D] border border-white/15 p-7 sm:p-10"
            >
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Bağla"
                className="absolute top-4 right-4 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[#A8A095] hover:text-[#F4EFE6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              {!passCode ? (
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div>
                    <p className="text-[10px] tracking-[0.28em] uppercase text-[#C8A46B] mb-2">
                      {filmConfig.meta.title} · {filmConfig.premiere.venue}
                    </p>
                    <h3 className="font-display text-3xl text-[#F4EFE6] leading-snug">
                      {filmConfig.premiere.noticeTitle}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#A8A095]">
                      {filmConfig.premiere.noticeBody}
                    </p>
                  </div>

                  {/* Seat / Tier Selector */}
                  <div className="space-y-2.5">
                    <p className="text-[10px] tracking-[0.24em] uppercase text-[#A8A095]">
                      Nümayiş Kateqoriyasını Seçin
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {filmConfig.premiere.ticketTiers.map((tier) => {
                        const active = selectedTier === tier.id;
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            onClick={() => setSelectedTier(tier.id)}
                            className={`p-3.5 text-left border transition-colors cursor-pointer ${
                              active
                                ? 'border-[#C8A46B] bg-[#14110E]'
                                : 'border-white/10 bg-[#050506] hover:border-white/25'
                            }`}
                          >
                            <p className="text-xs font-medium text-[#F4EFE6]">{tier.name}</p>
                            <p className="mt-1 text-[11px] leading-snug text-[#A8A095]">
                              {tier.desc}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="premiere-name"
                        className="block text-[10px] tracking-[0.22em] uppercase text-[#A8A095] mb-2"
                      >
                        Ad və Soyad
                      </label>
                      <input
                        id="premiere-name"
                        type="text"
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Məs: Aydın Rzayev"
                        className="w-full min-h-[44px] px-3.5 bg-[#050506] border border-white/15 focus:border-[#C8A46B] text-sm text-[#F4EFE6] placeholder:text-[#A8A095]/45 outline-none transition-colors"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="premiere-email"
                        className="block text-[10px] tracking-[0.22em] uppercase text-[#A8A095] mb-2"
                      >
                        E-poçt Ünvanı
                      </label>
                      <input
                        id="premiere-email"
                        type="email"
                        value={guestEmail}
                        onChange={(e) => setGuestEmail(e.target.value)}
                        placeholder="ad@numune.az"
                        className="w-full min-h-[44px] px-3.5 bg-[#050506] border border-white/15 focus:border-[#C8A46B] text-sm text-[#F4EFE6] placeholder:text-[#A8A095]/45 outline-none transition-colors"
                      />
                    </div>
                  </div>

                  {errorMsg && <p className="text-xs text-[#E07A85]">{errorMsg}</p>}

                  <div className="flex items-center justify-end gap-4 pt-2">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="min-h-[44px] px-5 text-[11px] tracking-[0.22em] uppercase text-[#A8A095] hover:text-[#F4EFE6] cursor-pointer"
                    >
                      Ləğv et
                    </button>
                    <button
                      type="submit"
                      className="min-h-[44px] px-7 bg-[#C8A46B] hover:bg-[#E0C08B] text-[#050506] text-[11px] tracking-[0.22em] uppercase font-semibold transition-colors cursor-pointer"
                    >
                      DƏVƏTNAMƏ YARAT
                    </button>
                  </div>
                </form>
              ) : (
                /* Generated Digital Premiere Pass */
                <div className="space-y-6">
                  <div className="flex items-center gap-3 text-[#C8A46B]">
                    <span className="w-7 h-7 rounded-full border border-[#C8A46B]/60 inline-flex items-center justify-center">
                      <Check className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <span className="text-[11px] tracking-[0.24em] uppercase">
                      İlkin Qeydiyyat Təsdiqləndi
                    </span>
                  </div>

                  <div className="bg-[#050506] border border-[#C8A46B]/45 p-6 space-y-5">
                    <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
                      <div>
                        <p className="font-display text-3xl tracking-[0.16em] text-[#F4EFE6]">
                          {filmConfig.meta.title}
                        </p>
                        <p className="mt-1 text-[11px] tracking-[0.2em] uppercase text-[#A8A095]">
                          {filmConfig.premiere.venue}
                        </p>
                      </div>
                      <span className="font-mono text-xs tracking-[0.18em] text-[#E0C08B] tabular-nums">
                        {passCode}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <p className="text-[10px] tracking-[0.2em] uppercase text-[#A8A095]">
                          Qonaq
                        </p>
                        <p className="mt-1 text-[#F4EFE6] font-medium">{guestName}</p>
                      </div>
                      <div>
                        <p className="text-[10px] tracking-[0.2em] uppercase text-[#A8A095]">
                          Kateqoriya
                        </p>
                        <p className="mt-1 text-[#E0C08B] font-medium">{activeTierObj.name}</p>
                      </div>
                      <div>
                        <p className="text-[10px] tracking-[0.2em] uppercase text-[#A8A095]">
                          Tarix
                        </p>
                        <p className="mt-1 text-[#F4EFE6]">{filmConfig.premiere.date}</p>
                      </div>
                      <div>
                        <p className="text-[10px] tracking-[0.2em] uppercase text-[#A8A095]">
                          Əlaqə
                        </p>
                        <p className="mt-1 text-[#F4EFE6] truncate">{guestEmail}</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={resetReservation}
                      className="text-[11px] tracking-[0.2em] uppercase text-[#A8A095] hover:text-[#E0C08B] cursor-pointer"
                    >
                      Yeni qeydiyyat
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="min-h-[44px] px-7 border border-[#C8A46B]/50 hover:bg-[#C8A46B] hover:text-[#050506] text-[#E0C08B] text-[11px] tracking-[0.24em] uppercase transition-colors cursor-pointer"
                    >
                      Bağla
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
