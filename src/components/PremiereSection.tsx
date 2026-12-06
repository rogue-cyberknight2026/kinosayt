import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { BellRing, Check, Search, Ticket, Users } from 'lucide-react';
import { filmConfig } from '../config/filmConfig';
import {
  joinPremiereWaitlist,
  readLocalJoinedFlag,
  subscribePremiereWaitlistCount,
  verifyVisitorJoinedState,
} from '../lib/waitlistService';
import type { TicketPageMode } from './TicketBookingPage';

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

interface PremiereSectionProps {
  onOpenTicketPage: (mode: TicketPageMode) => void;
}

export function PremiereSection({ onOpenTicketPage }: PremiereSectionProps) {
  const [countdown, setCountdown] = useState<CountdownParts>(() =>
    getCountdown(filmConfig.premiere.targetIsoDate),
  );

  // Real-time premiere waitlist counter
  const [waitingCount, setWaitingCount] = useState<number | null>(null);
  const [hasJoinedWaitlist, setHasJoinedWaitlist] = useState<boolean>(() => readLocalJoinedFlag());
  const [waitlistBusy, setWaitlistBusy] = useState(false);
  const [waitlistError, setWaitlistError] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(getCountdown(filmConfig.premiere.targetIsoDate));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const unsub = subscribePremiereWaitlistCount((count) => {
      if (active) setWaitingCount(count);
    });
    verifyVisitorJoinedState()
      .then((joined) => {
        if (active && joined) setHasJoinedWaitlist(true);
      })
      .catch(() => {});

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const handleJoinWaitlist = async () => {
    if (hasJoinedWaitlist || waitlistBusy) return;
    setWaitlistBusy(true);
    setWaitlistError('');
    try {
      const nextCount = await joinPremiereWaitlist();
      setWaitingCount(nextCount);
      setHasJoinedWaitlist(true);
    } catch {
      setWaitlistError('Qeydiyyat zamanı bağlantı xətası baş verdi. Yenidən cəhd edin.');
    } finally {
      setWaitlistBusy(false);
    }
  };

  const countdownUnits = [
    { label: 'GÜN', value: String(countdown.days).padStart(3, '0') },
    { label: 'SAAT', value: String(countdown.hours).padStart(2, '0') },
    { label: 'DƏQİQƏ', value: String(countdown.minutes).padStart(2, '0') },
    { label: 'SANİYƏ', value: String(countdown.seconds).padStart(2, '0') },
  ];

  return (
    <section
      id="premyera"
      className="relative py-28 sm:py-40 bg-[#060405] overflow-hidden"
    >
      <div aria-hidden="true" className="editorial-divider absolute top-0 inset-x-0" />

      {/* Atmospheric Crimson Spotlight */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.65, 1, 0.65], scale: [0.96, 1.04, 0.96] }}
        transition={{ duration: 7.5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(680px circle at 50% 42%, rgba(158, 27, 43, 0.28), rgba(224, 72, 90, 0.08) 45%, transparent 72%)',
        }}
      />

      <div className="relative z-10 max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-3xl mx-auto text-center"
        >
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#120609]/80 border border-[#E0485A]/30 text-[11px] tracking-[0.28em] uppercase text-[#E0485A] mb-6">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E0485A] opacity-70" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F06A78]" />
            </span>
            <span>
              05 · {filmConfig.premiere.date} · {filmConfig.premiere.venue}
            </span>
          </div>

          <h2 className="font-display italic text-3xl sm:text-5xl font-normal text-[#F3ECEA] text-balance leading-[1.18]">
            “{filmConfig.meta.subTagline}”
          </h2>

          {/* Live Premiere Countdown Cards */}
          <div
            aria-label="Premyeraya qalan vaxt"
            className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-5 max-w-2xl mx-auto"
          >
            {countdownUnits.map((unit, idx) => (
              <motion.div
                key={unit.label}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.6, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ y: -3 }}
                className="group relative overflow-hidden rounded-2xl bg-[#0D0709]/85 backdrop-blur-sm border border-white/10 hover:border-[#E0485A]/55 py-5 px-3 text-center transition-[border-color,box-shadow] duration-300 hover:shadow-[0_12px_32px_rgba(158,27,43,0.28)]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#E0485A]/50 to-transparent opacity-60 group-hover:opacity-100 transition-opacity"
                />
                <p className="font-display text-4xl sm:text-5xl text-[#F3ECEA] tabular-nums">
                  {unit.value}
                </p>
                <p className="mt-1.5 font-mono text-[9px] sm:text-[10px] tracking-[0.26em] uppercase text-[#E0485A]">
                  {unit.label}
                </p>
              </motion.div>
            ))}
          </div>

          {/* Real-time Premiere Waiting Counter */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.7, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="mt-6 max-w-2xl mx-auto rounded-2xl bg-[#0D0709]/90 backdrop-blur-sm border border-[#9E1B2B]/40 px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-left shadow-[0_12px_36px_rgba(0,0,0,0.45)]"
          >
            <div className="flex items-center gap-3.5">
              <div className="relative w-11 h-11 rounded-xl bg-[#9E1B2B]/18 border border-[#9E1B2B]/50 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 text-[#E0485A]" aria-hidden="true" />
                <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#4ADE80] opacity-70" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#4ADE80] ring-2 ring-[#0D0709]" />
                </span>
              </div>

              <div>
                <div className="flex items-baseline gap-2 flex-wrap">
                  <motion.span
                    key={waitingCount ?? 'loading'}
                    initial={{ opacity: 0.5, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25 }}
                    className="font-display text-2xl sm:text-3xl text-[#F3ECEA] tabular-nums"
                  >
                    {waitingCount === null ? '—' : waitingCount.toLocaleString('az-AZ')}
                  </motion.span>
                  <span className="text-sm text-[#E5DADC]">
                    {waitingCount === 0
                      ? 'nəfər — ilk gözləyən sən ol'
                      : 'nəfər premyeranı gözləyir'}
                  </span>
                </div>
                <p className="font-mono text-[9px] tracking-[0.22em] uppercase text-[#A89C9E]/80 mt-0.5">
                  CANLI SAYĞAC · REAL VAXTDA YENİLƏNİR
                </p>
              </div>
            </div>

            <div className="shrink-0 w-full sm:w-auto flex flex-col items-center sm:items-end">
              {hasJoinedWaitlist ? (
                <div className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-xl bg-[#0B2215] border border-[#16A34A]/55 text-[#86EFAC] font-mono text-[10px] tracking-[0.18em] uppercase">
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                  <span>Gözləyənlər sırasındasan</span>
                </div>
              ) : (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  disabled={waitlistBusy}
                  onClick={() => void handleJoinWaitlist()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-xl bg-[#1D080D] hover:bg-[#9E1B2B] border border-[#E0485A]/55 text-[#F3ECEA] font-mono text-[10px] tracking-[0.18em] uppercase transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 text-[#E0485A]" aria-hidden="true" />
                  <span>{waitlistBusy ? 'Qeyd edilir...' : 'Mən də gözləyirəm'}</span>
                </motion.button>
              )}
            </div>
          </motion.div>

          {waitlistError && (
            <p className="mt-2 text-xs text-[#FCA5A5] text-center">{waitlistError}</p>
          )}

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <motion.button
              type="button"
              whileHover={{ y: -2, scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onOpenTicketPage('book')}
              className="group relative overflow-hidden inline-flex items-center justify-center gap-3 min-h-[52px] px-10 py-3.5 bg-[#9E1B2B] hover:bg-[#B91C2E] border border-[#E0485A]/45 text-[#F3ECEA] text-[11px] tracking-[0.26em] uppercase font-medium transition-all duration-300 hover:shadow-[0_0_36px_rgba(185,28,46,0.65)] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/18 to-transparent"
              />
              <Ticket className="relative w-4 h-4 text-[#F3ECEA]" aria-hidden="true" />
              <span className="relative">{filmConfig.premiere.ctaLabel}</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onOpenTicketPage('lookup')}
              className="min-h-[52px] px-7 inline-flex items-center justify-center gap-2 border border-white/15 hover:border-[#E0485A] text-[#A89C9E] hover:text-[#F06A78] text-[11px] tracking-[0.22em] uppercase transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>Sifarişi / Bileti Yoxla</span>
            </motion.button>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E]/80">
            <span>{filmConfig.premiere.venue}</span>
            <span aria-hidden="true" className="text-[#E0485A]">·</span>
            <span>3 Seans · 02–04 Aprel 2027</span>
            <span aria-hidden="true" className="text-[#E0485A]">·</span>
            <span>Poster QR Bilet</span>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
