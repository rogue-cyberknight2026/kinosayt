import { FormEvent, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BellRing,
  Check,
  Clock,
  Copy,
  MessageCircle,
  Search,
  Sparkles,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { filmConfig } from '../config/filmConfig';
import {
  BookingSettingsDoc,
  buildWhatsAppPaymentMessage,
  buildWhatsAppUrl,
  calculateSeatsTotal,
  createPendingOrderWithHold,
  DigitalTicketDoc,
  fetchTicketById,
  getBookingSettings,
  isSeatHoldActive,
  OrderStatusDoc,
  SeatLockDoc,
  subscribeOrderStatus,
  subscribeSeatAvailability,
  summarizeTierNames,
} from '../lib/ticketingService';
import {
  joinPremiereWaitlist,
  readLocalJoinedFlag,
  subscribePremiereWaitlistCount,
  verifyVisitorJoinedState,
} from '../lib/waitlistService';
import { QrTicketCard } from './QrTicketCard';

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

function formatHoldRemaining(msRemaining: number): string {
  if (msRemaining <= 0) return '00:00';
  const totalSeconds = Math.floor(msRemaining / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface PendingOrderState {
  paymentCode: string;
  showtimeLabel: string;
  seats: string[];
  tierName: string;
  totalAmount: number;
  customerName: string;
  holdExpiresAtMs: number;
}

type ModalMode = 'book' | 'lookup';

export function PremiereSection() {
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('book');
  const [countdown, setCountdown] = useState<CountdownParts>(() =>
    getCountdown(filmConfig.premiere.targetIsoDate)
  );

  // Booking state
  const [selectedShowtimeId, setSelectedShowtimeId] = useState(filmConfig.premiere.showtimes[0].id);
  const [seatLocks, setSeatLocks] = useState<Record<string, SeatLockDoc>>({});
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [bookingSettings, setBookingSettings] = useState<BookingSettingsDoc>({
    whatsappNumber: filmConfig.premiere.defaultWhatsappNumber,
    holdMinutes: filmConfig.premiere.holdMinutes,
  });

  // Pending hold & live approval state
  const [pendingOrder, setPendingOrder] = useState<PendingOrderState | null>(null);
  const [liveStatus, setLiveStatus] = useState<OrderStatusDoc | null>(null);
  const [approvedTicket, setApprovedTicket] = useState<DigitalTicketDoc | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Lookup state
  const [lookupCode, setLookupCode] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupOrderStatus, setLookupOrderStatus] = useState<OrderStatusDoc | null>(null);
  const [lookupTicket, setLookupTicket] = useState<DigitalTicketDoc | null>(null);

  // Real-time premiere waitlist counter
  const [waitingCount, setWaitingCount] = useState<number | null>(null);
  const [hasJoinedWaitlist, setHasJoinedWaitlist] = useState<boolean>(() => readLocalJoinedFlag());
  const [waitlistBusy, setWaitlistBusy] = useState(false);
  const [waitlistError, setWaitlistError] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(getCountdown(filmConfig.premiere.targetIsoDate));
      setNowMs(Date.now());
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

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  // Load cinema WhatsApp settings when modal opens
  useEffect(() => {
    if (!modalOpen) return;
    getBookingSettings()
      .then(setBookingSettings)
      .catch(() => {});
  }, [modalOpen]);

  // Subscribe live seat locks for selected showtime
  useEffect(() => {
    if (!modalOpen) return;
    const unsub = subscribeSeatAvailability(selectedShowtimeId, setSeatLocks);
    return () => unsub();
  }, [modalOpen, selectedShowtimeId]);

  // Clear selected seats if another customer grabbed one while user was choosing
  useEffect(() => {
    setSelectedSeats((prev) =>
      prev.filter((seatId) => !isSeatHoldActive(seatLocks[seatId], nowMs))
    );
  }, [seatLocks, nowMs]);

  // Subscribe live to pending order approval status
  useEffect(() => {
    if (!pendingOrder) return;
    const unsub = subscribeOrderStatus(pendingOrder.paymentCode, (statusDoc) => {
      setLiveStatus(statusDoc);
      if (statusDoc && statusDoc.status === 'approved' && statusDoc.ticketId) {
        fetchTicketById(statusDoc.ticketId)
          .then((ticket) => {
            if (ticket) setApprovedTicket(ticket);
          })
          .catch(() => {});
      }
    });
    return () => unsub();
  }, [pendingOrder]);

  // Subscribe live if lookup is tracking a pending UCR-... payment code
  useEffect(() => {
    if (!lookupOrderStatus || lookupOrderStatus.status !== 'pending') return;
    const unsub = subscribeOrderStatus(lookupOrderStatus.orderCode, (statusDoc) => {
      setLookupOrderStatus(statusDoc);
      if (statusDoc && statusDoc.status === 'approved' && statusDoc.ticketId) {
        fetchTicketById(statusDoc.ticketId)
          .then((ticket) => {
            if (ticket) setLookupTicket(ticket);
          })
          .catch(() => {});
      }
    });
    return () => unsub();
  }, [lookupOrderStatus?.orderCode, lookupOrderStatus?.status]);

  const activeShowtime =
    filmConfig.premiere.showtimes.find((s) => s.id === selectedShowtimeId) ||
    filmConfig.premiere.showtimes[0];

  const totalAmount = useMemo(() => calculateSeatsTotal(selectedSeats), [selectedSeats]);
  const tierSummary = useMemo(() => summarizeTierNames(selectedSeats), [selectedSeats]);

  const handleToggleSeat = (seatId: string) => {
    if (isSeatHoldActive(seatLocks[seatId], nowMs)) return;
    setErrorMsg('');
    setSelectedSeats((prev) => {
      if (prev.includes(seatId)) {
        return prev.filter((s) => s !== seatId);
      }
      if (prev.length >= 10) {
        setErrorMsg('Bir sifarişdə ən çoxu 10 yer seçə bilərsiniz.');
        return prev;
      }
      return [...prev, seatId].sort();
    });
  };

  const handleCreateWhatsAppOrder = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (selectedSeats.length === 0) {
      setErrorMsg('Zəhmət olmasa zal xəritəsindən ən azı 1 yer seçin.');
      return;
    }
    if (customerName.trim().length < 2) {
      setErrorMsg('Zəhmət olmasa ad və soyadınızı daxil edin.');
      return;
    }
    if (customerPhone.trim().length < 7) {
      setErrorMsg('Zəhmət olmasa aktiv WhatsApp nömrənizi daxil edin.');
      return;
    }

    setBookingBusy(true);
    try {
      const res = await createPendingOrderWithHold({
        showtimeId: activeShowtime.id,
        showtimeLabel: activeShowtime.label,
        seats: selectedSeats,
        customerName,
        customerPhone,
        customerEmail,
        holdMinutes: bookingSettings.holdMinutes,
      });

      setApprovedTicket(null);
      setLiveStatus(null);
      setPendingOrder({
        paymentCode: res.paymentCode,
        showtimeLabel: activeShowtime.label,
        seats: [...selectedSeats].sort(),
        tierName: res.tierName,
        totalAmount: res.totalAmount,
        customerName: customerName.trim(),
        holdExpiresAtMs: res.holdExpiresAtMs,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Sifariş yaradılarkən xəta baş verdi. Yenidən cəhd edin.'
      );
    } finally {
      setBookingBusy(false);
    }
  };

  const resetBookingFlow = () => {
    setPendingOrder(null);
    setLiveStatus(null);
    setApprovedTicket(null);
    setSelectedSeats([]);
    setErrorMsg('');
  };

  const waMessage = useMemo(() => {
    if (!pendingOrder) return '';
    return buildWhatsAppPaymentMessage({
      paymentCode: pendingOrder.paymentCode,
      customerName: pendingOrder.customerName,
      showtimeLabel: pendingOrder.showtimeLabel,
      seats: pendingOrder.seats,
      tierName: pendingOrder.tierName,
      totalAmount: pendingOrder.totalAmount,
    });
  }, [pendingOrder]);

  const handleCopyWaMessage = async () => {
    if (!waMessage) return;
    try {
      await navigator.clipboard.writeText(waMessage);
      setCopiedMsg(true);
      window.setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleLookupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = lookupCode.trim().toUpperCase();
    if (!clean) return;
    setLookupBusy(true);
    setLookupError('');
    setLookupTicket(null);
    setLookupOrderStatus(null);

    try {
      if (clean.startsWith('TKT-')) {
        const t = await fetchTicketById(clean);
        if (!t) {
          setLookupError('Bu kodla təsdiqlənmiş bilet tapılmadı.');
        } else {
          setLookupTicket(t);
        }
      } else {
        // Subscribe once via onSnapshot wrapper for UCR-... order code
        await new Promise<void>((resolve) => {
          let settled = false;
          const unsub = subscribeOrderStatus(clean, async (docData) => {
            if (settled) return;
            settled = true;
            unsub();
            if (!docData) {
              setLookupError('Bu ödəniş kodu üzrə sifariş tapılmadı.');
            } else {
              setLookupOrderStatus(docData);
              if (docData.status === 'approved' && docData.ticketId) {
                const t = await fetchTicketById(docData.ticketId);
                if (t) setLookupTicket(t);
              }
            }
            resolve();
          });
        });
      }
    } catch {
      setLookupError('Yoxlama zamanı xəta baş verdi.');
    } finally {
      setLookupBusy(false);
    }
  };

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

  const holdLeftMs = pendingOrder ? Math.max(0, pendingOrder.holdExpiresAtMs - nowMs) : 0;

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
              onClick={() => {
                setModalMode('book');
                setModalOpen(true);
              }}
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
              onClick={() => {
                setModalMode('lookup');
                setModalOpen(true);
              }}
              className="min-h-[52px] px-7 inline-flex items-center justify-center gap-2 border border-white/15 hover:border-[#E0485A] text-[#A89C9E] hover:text-[#F06A78] text-[11px] tracking-[0.22em] uppercase transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>Sifarişi / Bileti Yoxla</span>
            </motion.button>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E]/80">
            <span>{filmConfig.premiere.venue}</span>
            <span aria-hidden="true" className="text-[#E0485A]">·</span>
            <span>3 Seans · 14:00 / 16:30 / 19:00</span>
            <span aria-hidden="true" className="text-[#E0485A]">·</span>
            <span>Rəqəmsal QR Bilet</span>
          </div>
        </motion.div>
      </div>

      {/* Interactive Cinema Seat Booking & WhatsApp Hold Modal */}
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
            className="fixed inset-0 z-50 bg-[#040203]/93 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#0D0709] border border-[#9E1B2B]/65 p-6 sm:p-9 space-y-6 my-auto"
            >
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Bağla"
                className="absolute top-4 right-4 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Header & Mode Switcher */}
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5 pr-10">
                <div>
                  <p className="text-[10px] tracking-[0.28em] uppercase text-[#E0485A] mb-1.5">
                    {filmConfig.meta.title} · {filmConfig.premiere.venue}
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl text-[#F3ECEA]">
                    {filmConfig.premiere.noticeTitle}
                  </h3>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setModalMode('book')}
                    className={`min-h-[38px] px-4 text-[11px] tracking-[0.16em] uppercase border cursor-pointer ${
                      modalMode === 'book'
                        ? 'bg-[#9E1B2B] border-[#E0485A] text-[#F3ECEA]'
                        : 'bg-[#060405] border-white/15 text-[#A89C9E] hover:text-[#F3ECEA]'
                    }`}
                  >
                    Bilet Al
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalMode('lookup')}
                    className={`min-h-[38px] px-4 text-[11px] tracking-[0.16em] uppercase border cursor-pointer ${
                      modalMode === 'lookup'
                        ? 'bg-[#9E1B2B] border-[#E0485A] text-[#F3ECEA]'
                        : 'bg-[#060405] border-white/15 text-[#A89C9E] hover:text-[#F3ECEA]'
                    }`}
                  >
                    Sifarişi / Bileti Yoxla
                  </button>
                </div>
              </div>

              {modalMode === 'book' ? (
                !pendingOrder ? (
                  <form onSubmit={(e) => void handleCreateWhatsAppOrder(e)} className="space-y-6">
                    <p className="text-xs sm:text-sm leading-relaxed text-[#A89C9E]">
                      {filmConfig.premiere.noticeBody}
                    </p>

                    {/* 1. Showtime Selector */}
                    <div className="space-y-2.5">
                      <p className="text-[10px] tracking-[0.24em] uppercase text-[#A89C9E]">
                        1. Seans Tarixini Seçin
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {filmConfig.premiere.showtimes.map((st) => {
                          const active = selectedShowtimeId === st.id;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => {
                                setSelectedShowtimeId(st.id);
                                setSelectedSeats([]);
                              }}
                              className={`p-3.5 text-left border transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#E0485A] bg-[#22090D]'
                                  : 'border-white/12 bg-[#060405] hover:border-white/25'
                              }`}
                            >
                              <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#E0485A]">
                                {st.tag}
                              </p>
                              <p className="mt-1 text-xs sm:text-sm font-medium text-[#F3ECEA]">
                                {st.label}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 2. Cinema Hall Interactive Seat Map */}
                    <div className="bg-[#060405] border border-white/12 p-4 sm:p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-[10px] tracking-[0.24em] uppercase text-[#A89C9E]">
                          2. Zal Xəritəsindən Yer Seçin (60 yer)
                        </p>

                        <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#A89C9E]">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 border border-white/30 bg-[#0D0709] inline-block" />
                            Boş
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 bg-[#B91C2E] border border-[#F3ECEA] inline-block" />
                            Seçilib
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 bg-[#D97706]/40 border border-[#D97706] inline-block" />
                            Müvəqqəti Bron
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 bg-white/10 inline-block opacity-45" />
                            Satılıb
                          </span>
                        </div>
                      </div>

                      {/* Cinema Screen */}
                      <div className="max-w-lg mx-auto text-center">
                        <div className="h-1.5 bg-gradient-to-r from-transparent via-[#B91C2E] to-transparent mb-1.5" />
                        <p className="font-mono text-[9px] tracking-[0.3em] uppercase text-[#A89C9E]/75">
                          EKRAN · SƏHNƏ
                        </p>
                      </div>

                      {/* Seat Rows A-F */}
                      <div className="space-y-2.5 overflow-x-auto pb-2">
                        {filmConfig.premiere.seatRows.map((rowDef) => (
                          <div
                            key={rowDef.row}
                            className="flex items-center justify-between gap-2 min-w-[460px]"
                          >
                            <div className="w-28 shrink-0 text-left">
                              <span className="font-mono text-xs text-[#F3ECEA] font-semibold">
                                {rowDef.row} sırası
                              </span>
                              <span className="block text-[10px] text-[#A89C9E]">
                                {rowDef.tierName} · {rowDef.priceAzn} AZN
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 sm:gap-2">
                              {Array.from({ length: rowDef.seatsPerRow }, (_, i) => {
                                const seatId = `${rowDef.row}${i + 1}`;
                                const lock = seatLocks[seatId];
                                const isSold = lock?.status === 'sold';
                                const isHeld =
                                  lock?.status === 'held' &&
                                  lock.holdExpiresAt &&
                                  lock.holdExpiresAt.toMillis() > nowMs;
                                const isSelected = selectedSeats.includes(seatId);
                                const unavailable = isSold || isHeld;

                                return (
                                  <button
                                    key={seatId}
                                    type="button"
                                    disabled={unavailable}
                                    onClick={() => handleToggleSeat(seatId)}
                                    title={`${seatId} — ${rowDef.tierName} (${rowDef.priceAzn} AZN)`}
                                    className={`w-8 h-8 sm:w-9 sm:h-9 font-mono text-[10px] border transition-colors ${
                                      isSold
                                        ? 'bg-white/8 border-white/10 text-white/25 cursor-not-allowed line-through'
                                        : isHeld
                                          ? 'bg-[#D97706]/25 border-[#D97706]/70 text-[#FCD34D] cursor-not-allowed'
                                          : isSelected
                                            ? 'bg-[#B91C2E] border-[#F3ECEA] text-[#FFFFFF] font-bold shadow-[0_0_12px_rgba(224,72,90,0.45)] cursor-pointer'
                                            : rowDef.tierId === 'qala'
                                              ? 'bg-[#1B090D] border-[#9E1B2B]/65 hover:border-[#F06A78] text-[#F3ECEA] cursor-pointer'
                                              : 'bg-[#0D0709] border-white/20 hover:border-[#F06A78] text-[#F3ECEA] cursor-pointer'
                                    }`}
                                  >
                                    {seatId}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 3. Summary & Customer Details */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                      <div className="lg:col-span-5 bg-[#060405] border border-[#9E1B2B]/55 p-5 space-y-3">
                        <p className="text-[10px] tracking-[0.22em] uppercase text-[#E0485A]">
                          Sifariş Xülasəsi
                        </p>
                        <div className="flex justify-between text-xs border-b border-white/10 pb-2.5">
                          <span className="text-[#A89C9E]">Seans:</span>
                          <span className="text-[#F3ECEA] font-medium text-right">
                            {activeShowtime.label}
                          </span>
                        </div>
                        <div className="flex justify-between text-xs border-b border-white/10 pb-2.5">
                          <span className="text-[#A89C9E]">Seçilmiş yerlər:</span>
                          <span className="font-mono text-[#F06A78] text-right">
                            {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'Seçilməyib'}
                          </span>
                        </div>
                        {selectedSeats.length > 0 && (
                          <div className="flex justify-between text-xs border-b border-white/10 pb-2.5">
                            <span className="text-[#A89C9E]">Kateqoriya:</span>
                            <span className="text-[#F3ECEA]">{tierSummary}</span>
                          </div>
                        )}
                        <div className="flex justify-between items-baseline pt-1">
                          <span className="text-xs uppercase tracking-[0.18em] text-[#A89C9E]">
                            Ümumi Məbləğ:
                          </span>
                          <span className="font-display text-3xl text-[#F06A78] tabular-nums">
                            {totalAmount} AZN
                          </span>
                        </div>
                      </div>

                      <div className="lg:col-span-7 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label
                              htmlFor="premiere-name"
                              className="block text-[10px] tracking-[0.22em] uppercase text-[#A89C9E] mb-2"
                            >
                              Ad və Soyad *
                            </label>
                            <input
                              id="premiere-name"
                              type="text"
                              value={customerName}
                              onChange={(e) => setCustomerName(e.target.value)}
                              placeholder="Məs: Aydın Rzayev"
                              className="w-full min-h-[44px] px-3.5 bg-[#060405] border border-white/15 focus:border-[#B91C2E] text-sm text-[#F3ECEA] placeholder:text-[#A89C9E]/45 outline-none"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="premiere-phone"
                              className="block text-[10px] tracking-[0.22em] uppercase text-[#A89C9E] mb-2"
                            >
                              WhatsApp Nömrəniz *
                            </label>
                            <input
                              id="premiere-phone"
                              type="tel"
                              value={customerPhone}
                              onChange={(e) => setCustomerPhone(e.target.value)}
                              placeholder="+994 50 123 45 67"
                              className="w-full min-h-[44px] px-3.5 bg-[#060405] border border-white/15 focus:border-[#B91C2E] text-sm text-[#F3ECEA] placeholder:text-[#A89C9E]/45 outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="premiere-email"
                            className="block text-[10px] tracking-[0.22em] uppercase text-[#A89C9E] mb-2"
                          >
                            E-poçt Ünvanı (Biletin e-poçta göndərilməsi üçün)
                          </label>
                          <input
                            id="premiere-email"
                            type="email"
                            value={customerEmail}
                            onChange={(e) => setCustomerEmail(e.target.value)}
                            placeholder="ad@numune.az"
                            className="w-full min-h-[44px] px-3.5 bg-[#060405] border border-white/15 focus:border-[#B91C2E] text-sm text-[#F3ECEA] placeholder:text-[#A89C9E]/45 outline-none"
                          />
                        </div>

                        {errorMsg && <p className="text-xs text-[#FCA5A5]">{errorMsg}</p>}

                        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="min-h-[46px] px-5 text-[11px] tracking-[0.2em] uppercase text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
                          >
                            Ləğv et
                          </button>
                          <button
                            type="submit"
                            disabled={bookingBusy || selectedSeats.length === 0}
                            className="min-h-[46px] px-7 inline-flex items-center gap-2.5 bg-[#15803D] hover:bg-[#16A34A] disabled:opacity-50 text-[#F3ECEA] text-[11px] tracking-[0.2em] uppercase font-semibold transition-colors cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4" aria-hidden="true" />
                            <span>
                              {bookingBusy
                                ? 'Bron edilir...'
                                : 'WhatsApp vasitəsilə ödəniş et'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </form>
                ) : liveStatus?.status === 'approved' && approvedTicket ? (
                  /* APPROVED -> AUTOMATIC QR TICKET DISPLAY */
                  <div className="space-y-6">
                    <div className="bg-[#081C11] border border-[#16A34A] p-4 flex items-center gap-3 text-[#4ADE80]">
                      <Sparkles className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-xs tracking-[0.2em] uppercase font-semibold">
                          Ödənişiniz Təsdiqləndi — QR Biletiniz Hazırdır!
                        </p>
                        <p className="text-xs text-[#D1FAE5]/85 mt-0.5">
                          Bilet linkini kopyalayın və ya poster biletinizi telefonunuza yükləyin.
                          Qapıda üzərindəki QR kod skan ediləcək.
                        </p>
                      </div>
                    </div>

                    <QrTicketCard ticket={approvedTicket} />

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={resetBookingFlow}
                        className="text-[11px] tracking-[0.2em] uppercase text-[#A89C9E] hover:text-[#F06A78] cursor-pointer"
                      >
                        Yeni bilet al
                      </button>
                      <button
                        type="button"
                        onClick={() => setModalOpen(false)}
                        className="min-h-[42px] px-6 border border-[#B91C2E]/60 hover:bg-[#9E1B2B] hover:text-[#F3ECEA] text-[#F06A78] text-[11px] tracking-[0.22em] uppercase cursor-pointer"
                      >
                        Bağla
                      </button>
                    </div>
                  </div>
                ) : liveStatus?.status === 'cancelled' || (holdLeftMs <= 0 && liveStatus?.status !== 'approved') ? (
                  /* CANCELLED OR EXPIRED */
                  <div className="bg-[#230B0E] border border-[#DC2626] p-7 text-center space-y-4">
                    <p className="font-display text-2xl text-[#F3ECEA]">
                      Sifariş Ləğv Edildi ({pendingOrder.paymentCode})
                    </p>
                    <p className="text-sm text-[#FECACA]">
                      Ödəniş müddəti bitdiyi və ya admin tərəfindən ləğv edildiyi üçün seçilmiş
                      yerlər yenidən satışa açıldı.
                    </p>
                    <button
                      type="button"
                      onClick={resetBookingFlow}
                      className="min-h-[44px] px-6 bg-[#9E1B2B] hover:bg-[#B91C2E] text-xs tracking-[0.2em] uppercase text-[#F3ECEA] cursor-pointer"
                    >
                      Yenidən Yer Seç
                    </button>
                  </div>
                ) : (
                  /* PENDING WHATSAPP PAYMENT & 20-MIN HOLD COUNTDOWN */
                  <div className="space-y-6">
                    <div className="bg-[#060405] border border-[#E0485A]/60 p-5 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-[10px] tracking-[0.24em] uppercase text-[#E0485A]">
                          MÜVƏQQƏTİ BRON AKTİVDİR
                        </p>
                        <p className="mt-1 font-mono text-2xl text-[#F06A78] font-bold tabular-nums">
                          Ödəniş Kodu: {pendingOrder.paymentCode}
                        </p>
                        <p className="mt-1 text-xs text-[#A89C9E]">
                          Yerlər ({pendingOrder.seats.join(', ')}) {bookingSettings.holdMinutes}{' '}
                          dəqiqəlik yalnız sizin adınıza saxlanılır.
                        </p>
                      </div>

                      <div className="bg-[#0D0709] border border-[#B91C2E]/50 px-5 py-3 text-center">
                        <div className="inline-flex items-center gap-1.5 text-[10px] tracking-[0.2em] uppercase text-[#E0485A]">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Qalan Vaxt</span>
                        </div>
                        <p className="mt-1 font-mono text-2xl text-[#F3ECEA] tabular-nums">
                          {formatHoldRemaining(holdLeftMs)}
                        </p>
                      </div>
                    </div>

                    {/* Auto-Generated WhatsApp Message */}
                    <div className="bg-[#060405] border border-white/12 p-5 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs tracking-[0.2em] uppercase text-[#F3ECEA]">
                          Avtomatik Hazırlanan WhatsApp Mesajı
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleCopyWaMessage()}
                          className="inline-flex items-center gap-1.5 text-[11px] text-[#F06A78] hover:underline cursor-pointer"
                        >
                          {copiedMsg ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
                              <span>Kopyalandı</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Mətni Kopyala</span>
                            </>
                          )}
                        </button>
                      </div>

                      <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-[#F3ECEA] bg-[#0D0709] border border-white/10 p-4">
                        {waMessage}
                      </pre>

                      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                        <p className="text-xs text-[#A89C9E] max-w-md">
                          Mesajı WhatsApp-la göndərdikdən sonra sizə kart məlumatı veriləcək.
                          Ödənişi etdikdən dərhal sonra admin təsdiqləyəcək və QR biletiniz burada
                          avtomatik açılacaq.
                        </p>

                        <a
                          href={buildWhatsAppUrl(bookingSettings.whatsappNumber, waMessage)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[48px] px-7 inline-flex items-center gap-2.5 bg-[#15803D] hover:bg-[#16A34A] text-[#F3ECEA] text-xs font-semibold tracking-[0.18em] uppercase transition-colors"
                        >
                          <MessageCircle className="w-4 h-4" aria-hidden="true" />
                          <span>WhatsApp-da Mesajı Göndər</span>
                        </a>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="inline-flex items-center gap-2 text-[#F06A78]">
                        <span className="w-2 h-2 rounded-full bg-[#E0485A] animate-pulse" />
                        Ödəniş təsdiqi canlı izlənilir...
                      </span>
                      <button
                        type="button"
                        onClick={resetBookingFlow}
                        className="text-[11px] tracking-[0.18em] uppercase text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
                      >
                        Yeni sifariş
                      </button>
                    </div>
                  </div>
                )
              ) : (
                /* TAB: ORDER / TICKET LOOKUP */
                <div className="space-y-6">
                  <form onSubmit={(e) => void handleLookupSubmit(e)} className="space-y-3">
                    <label
                      htmlFor="ticket-lookup-input"
                      className="block text-xs tracking-[0.2em] uppercase text-[#A89C9E]"
                    >
                      Ödəniş Kodu (UCR-...) və ya Bilet Kodu (TKT-...) daxil edin
                    </label>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        id="ticket-lookup-input"
                        type="text"
                        value={lookupCode}
                        onChange={(e) => setLookupCode(e.target.value)}
                        placeholder="Məs: UCR-7K9P2A və ya TKT-..."
                        className="flex-1 min-h-[46px] px-4 bg-[#060405] border border-white/15 focus:border-[#B91C2E] font-mono text-sm text-[#F3ECEA] outline-none"
                      />
                      <button
                        type="submit"
                        disabled={lookupBusy || !lookupCode.trim()}
                        className="min-h-[46px] px-7 bg-[#B91C2E] hover:bg-[#D1283C] disabled:opacity-50 text-[#F3ECEA] text-xs font-semibold tracking-[0.2em] uppercase cursor-pointer"
                      >
                        {lookupBusy ? 'Axtarılır...' : 'Yoxla'}
                      </button>
                    </div>
                  </form>

                  {lookupError && <p className="text-xs text-[#FCA5A5]">{lookupError}</p>}

                  {lookupOrderStatus && lookupOrderStatus.status === 'pending' && (
                    <div className="bg-[#060405] border border-[#E0485A]/60 p-6 space-y-2">
                      <p className="font-mono text-xs text-[#F06A78]">
                        {lookupOrderStatus.orderCode} · ÖDƏNİŞ GÖZLƏNİLİR
                      </p>
                      <p className="text-sm text-[#A89C9E]">
                        Sifarişiniz hələ admin tərəfindən təsdiqlənməyib. Ödəniş təsdiqləndiyi an
                        QR biletiniz avtomatik burada görünəcək.
                      </p>
                    </div>
                  )}

                  {lookupOrderStatus && lookupOrderStatus.status === 'cancelled' && (
                    <div className="bg-[#230B0E] border border-[#DC2626] p-6">
                      <p className="font-mono text-xs text-[#FCA5A5]">
                        {lookupOrderStatus.orderCode} · LƏĞV EDİLİB
                      </p>
                      <p className="text-sm text-[#FECACA] mt-1">
                        Bu sifariş ləğv olunub və bron edilmiş yerlər boşaldılıb.
                      </p>
                    </div>
                  )}

                  {lookupTicket && <QrTicketCard ticket={lookupTicket} />}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
