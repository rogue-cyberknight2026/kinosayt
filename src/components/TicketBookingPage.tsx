import { FormEvent, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Copy,
  MapPin,
  MessageCircle,
  Search,
  Sparkles,
  Ticket,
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
import { QrTicketCard } from './QrTicketCard';

export type TicketPageMode = 'book' | 'lookup';

interface TicketBookingPageProps {
  initialMode?: TicketPageMode;
  onModeChange?: (mode: TicketPageMode) => void;
  onClose: () => void;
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

function formatHoldRemaining(msRemaining: number): string {
  if (msRemaining <= 0) return '00:00';
  const totalSeconds = Math.floor(msRemaining / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TicketBookingPage({
  initialMode = 'book',
  onModeChange,
  onClose,
}: TicketBookingPageProps) {
  const [mode, setMode] = useState<TicketPageMode>(initialMode);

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

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    getBookingSettings()
      .then(setBookingSettings)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const unsub = subscribeSeatAvailability(selectedShowtimeId, setSeatLocks);
    return () => unsub();
  }, [selectedShowtimeId]);

  useEffect(() => {
    setSelectedSeats((prev) =>
      prev.filter((seatId) => !isSeatHoldActive(seatLocks[seatId], nowMs)),
    );
  }, [seatLocks, nowMs]);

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

  const switchMode = (next: TicketPageMode) => {
    setMode(next);
    onModeChange?.(next);
  };

  const activeShowtime =
    filmConfig.premiere.showtimes.find((s) => s.id === selectedShowtimeId) ||
    filmConfig.premiere.showtimes[0];

  const seatSummaryCounts = useMemo(() => {
    let sold = 0;
    let held = 0;
    filmConfig.premiere.seatRows.forEach((rowDef) => {
      for (let i = 1; i <= rowDef.seatsPerRow; i++) {
        const lock = seatLocks[`${rowDef.row}${i}`];
        if (lock?.status === 'sold') sold += 1;
        else if (
          lock?.status === 'held' &&
          lock.holdExpiresAt &&
          lock.holdExpiresAt.toMillis() > nowMs
        ) {
          held += 1;
        }
      }
    });
    const total = filmConfig.premiere.seatRows.reduce((acc, r) => acc + r.seatsPerRow, 0);
    return {
      total,
      sold,
      held,
      free: Math.max(0, total - sold - held),
    };
  }, [seatLocks, nowMs]);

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
        err instanceof Error ? err.message : 'Sifariş yaradılarkən xəta baş verdi. Yenidən cəhd edin.',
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

  const holdLeftMs = pendingOrder ? Math.max(0, pendingOrder.holdExpiresAtMs - nowMs) : 0;

  return (
    <div className="relative min-h-screen bg-[#060405] text-[#F3ECEA] p-4 sm:p-8 overflow-x-hidden">
      {/* Subtle studio ambient crimson backlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-80"
        style={{
          background:
            'radial-gradient(960px circle at 50% -10%, rgba(158, 27, 43, 0.2), transparent 60%)',
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 max-w-6xl mx-auto rounded-2xl bg-[#0B0608]/95 backdrop-blur-xl border border-[#9E1B2B]/50 shadow-[0_28px_90px_rgba(0,0,0,0.88)] overflow-hidden"
      >
        {/* Top crimson highlight line */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#E0485A] to-transparent opacity-85"
        />

        <div className="p-5 sm:p-8 lg:p-10 space-y-7">
          {/* Header */}
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#9E1B2B]/22 border border-[#E0485A]/40 font-mono text-[9px] tracking-[0.22em] uppercase text-[#E0485A]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-pulse" />
                  {filmConfig.meta.title} · ONLAYN KASSA
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] tracking-[0.14em] uppercase text-[#A89C9E]">
                  <MapPin className="w-3 h-3 text-[#E0485A]" aria-hidden="true" />
                  {filmConfig.premiere.venue}
                </span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl text-[#F3ECEA] tracking-tight">
                {filmConfig.premiere.noticeTitle}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 rounded-xl inline-flex items-center gap-2 bg-[#130A0D] border border-white/12 hover:border-[#E0485A]/60 text-xs text-[#E5DADC] hover:text-[#F3ECEA] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#E0485A]" aria-hidden="true" />
                <span>Sayta Qayıt</span>
              </button>
            </div>
          </header>

          {/* Mode Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => switchMode('book')}
                className={`min-h-[42px] px-5 rounded-xl inline-flex items-center gap-2 text-xs font-mono tracking-[0.16em] uppercase transition-all cursor-pointer ${
                  mode === 'book'
                    ? 'bg-[#9E1B2B] text-[#F3ECEA] border border-[#E0485A]/55 shadow-[0_8px_20px_rgba(158,27,43,0.35)]'
                    : 'bg-[#120A0D] border border-white/10 text-[#A89C9E] hover:text-[#F3ECEA]'
                }`}
              >
                <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Bilet Al və Yer Seç</span>
              </button>
              <button
                type="button"
                onClick={() => switchMode('lookup')}
                className={`min-h-[42px] px-5 rounded-xl inline-flex items-center gap-2 text-xs font-mono tracking-[0.16em] uppercase transition-all cursor-pointer ${
                  mode === 'lookup'
                    ? 'bg-[#9E1B2B] text-[#F3ECEA] border border-[#E0485A]/55 shadow-[0_8px_20px_rgba(158,27,43,0.35)]'
                    : 'bg-[#120A0D] border border-white/10 text-[#A89C9E] hover:text-[#F3ECEA]'
                }`}
              >
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sifarişi / Bileti Yoxla</span>
              </button>
            </div>

            {mode === 'book' && !pendingOrder && (
              <div className="flex items-center gap-3 font-mono text-[11px] text-[#A89C9E]">
                <span>
                  Boş yer:{' '}
                  <strong className="text-[#4ADE80] tabular-nums">{seatSummaryCounts.free}</strong>
                  /{seatSummaryCounts.total}
                </span>
                {seatSummaryCounts.held > 0 && (
                  <span>
                    · Bron:{' '}
                    <strong className="text-[#FBBF24] tabular-nums">
                      {seatSummaryCounts.held}
                    </strong>
                  </span>
                )}
              </div>
            )}
          </div>

          {mode === 'book' ? (
            !pendingOrder ? (
              <form onSubmit={(e) => void handleCreateWhatsAppOrder(e)} className="space-y-7">
                <p className="text-xs sm:text-sm leading-relaxed text-[#A89C9E] max-w-3xl">
                  {filmConfig.premiere.noticeBody}
                </p>

                {/* 1. Showtime Selector */}
                <div className="space-y-3">
                  <p className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#E0485A]">
                    1. Seans Tarixini Seçin
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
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
                          className={`rounded-xl p-4 text-left border transition-all cursor-pointer ${
                            active
                              ? 'border-[#E0485A] bg-[#22090D] shadow-[0_8px_24px_rgba(158,27,43,0.28)]'
                              : 'border-white/12 bg-[#070405] hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#E0485A]">
                              {st.tag}
                            </p>
                            <Calendar
                              className={`w-3.5 h-3.5 ${active ? 'text-[#E0485A]' : 'text-[#A89C9E]/60'}`}
                              aria-hidden="true"
                            />
                          </div>
                          <p className="mt-1.5 text-sm font-medium text-[#F3ECEA]">{st.label}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Cinema Hall Interactive Seat Map */}
                <div className="rounded-2xl bg-[#070405] border border-white/12 p-4 sm:p-6 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#E0485A]">
                      2. Zal Xəritəsindən Yer Seçin (60 yer)
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#A89C9E]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded border border-white/30 bg-[#0D0709] inline-block" />
                        Boş
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-[#B91C2E] border border-[#F3ECEA] inline-block" />
                        Seçilib
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-[#D97706]/40 border border-[#D97706] inline-block" />
                        Müvəqqəti Bron
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-white/10 inline-block opacity-45" />
                        Satılıb
                      </span>
                    </div>
                  </div>

                  {/* Cinema Screen */}
                  <div className="max-w-lg mx-auto text-center">
                    <div className="h-1.5 rounded-full bg-gradient-to-r from-transparent via-[#E0485A] to-transparent mb-1.5" />
                    <p className="font-mono text-[9px] tracking-[0.3em] uppercase text-[#A89C9E]/75">
                      EKRAN · SƏHNƏ
                    </p>
                  </div>

                  {/* Seat Rows A-F */}
                  <div className="space-y-2.5 overflow-x-auto pb-2">
                    {filmConfig.premiere.seatRows.map((rowDef) => (
                      <div
                        key={rowDef.row}
                        className="flex items-center justify-between gap-3 min-w-[500px] max-w-3xl mx-auto"
                      >
                        <div className="w-32 shrink-0 text-left">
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
                                className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg font-mono text-[10px] sm:text-[11px] border transition-all ${
                                  isSold
                                    ? 'bg-white/8 border-white/10 text-white/25 cursor-not-allowed line-through'
                                    : isHeld
                                      ? 'bg-[#D97706]/25 border-[#D97706]/70 text-[#FCD34D] cursor-not-allowed'
                                      : isSelected
                                        ? 'bg-[#B91C2E] border-[#F3ECEA] text-[#FFFFFF] font-bold shadow-[0_0_14px_rgba(224,72,90,0.5)] scale-105 cursor-pointer'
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
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5 rounded-2xl bg-[#070405] border border-[#9E1B2B]/55 p-6 space-y-3.5">
                    <p className="font-mono text-[10px] tracking-[0.22em] uppercase text-[#E0485A]">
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
                      <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#A89C9E]">
                        Ümumi Məbləğ:
                      </span>
                      <span className="font-display text-3xl text-[#F06A78] tabular-nums">
                        {totalAmount} AZN
                      </span>
                    </div>
                  </div>

                  <div className="lg:col-span-7 rounded-2xl bg-[#070405] border border-white/12 p-6 space-y-4">
                    <p className="font-mono text-[10px] tracking-[0.22em] uppercase text-[#E0485A]">
                      3. Qonaq Məlumatları
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="ticket-page-name"
                          className="block font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-2"
                        >
                          Ad və Soyad *
                        </label>
                        <input
                          id="ticket-page-name"
                          type="text"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Məs: Aydın Rzayev"
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] text-sm text-[#F3ECEA] placeholder:text-[#A89C9E]/45 outline-none transition-colors"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="ticket-page-phone"
                          className="block font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-2"
                        >
                          WhatsApp Nömrəniz *
                        </label>
                        <input
                          id="ticket-page-phone"
                          type="tel"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="+994 50 123 45 67"
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] text-sm text-[#F3ECEA] placeholder:text-[#A89C9E]/45 outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="ticket-page-email"
                        className="block font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-2"
                      >
                        E-poçt Ünvanı (Biletin e-poçta göndərilməsi üçün)
                      </label>
                      <input
                        id="ticket-page-email"
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="ad@numune.az"
                        className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] text-sm text-[#F3ECEA] placeholder:text-[#A89C9E]/45 outline-none transition-colors"
                      />
                    </div>

                    {errorMsg && (
                      <p className="rounded-xl bg-[#230B0E] border border-[#DC2626]/45 p-3 text-xs text-[#FCA5A5]">
                        {errorMsg}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                      <button
                        type="button"
                        onClick={onClose}
                        className="min-h-[46px] px-5 rounded-xl text-[11px] font-mono tracking-[0.18em] uppercase text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
                      >
                        Ləğv et
                      </button>
                      <button
                        type="submit"
                        disabled={bookingBusy || selectedSeats.length === 0}
                        className="min-h-[48px] px-7 rounded-xl inline-flex items-center gap-2.5 bg-[#15803D] hover:bg-[#16A34A] disabled:opacity-50 text-[#F3ECEA] font-mono text-xs tracking-[0.16em] uppercase font-semibold shadow-[0_8px_24px_rgba(21,128,61,0.35)] transition-all cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {bookingBusy ? 'Bron edilir...' : 'WhatsApp vasitəsilə ödəniş et'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            ) : liveStatus?.status === 'approved' && approvedTicket ? (
              <div className="max-w-3xl mx-auto space-y-6">
                <div className="rounded-2xl bg-[#081C11] border border-[#16A34A] p-4 sm:p-5 flex items-center gap-3.5 text-[#4ADE80]">
                  <Sparkles className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-mono text-xs tracking-[0.18em] uppercase font-semibold">
                      Ödənişiniz Təsdiqləndi — Poster Biletiniz Hazırdır!
                    </p>
                    <p className="text-xs text-[#D1FAE5]/85 mt-0.5">
                      Bilet linkini kopyalayın və ya poster biletinizi telefonunuza yükləyin. Qapıda
                      üzərindəki QR kod skan ediləcək.
                    </p>
                  </div>
                </div>

                <QrTicketCard ticket={approvedTicket} />

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={resetBookingFlow}
                    className="font-mono text-xs tracking-[0.18em] uppercase text-[#A89C9E] hover:text-[#F06A78] cursor-pointer"
                  >
                    Yeni bilet al
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[42px] px-6 rounded-xl border border-[#B91C2E]/60 hover:bg-[#9E1B2B] hover:text-[#F3ECEA] text-[#F06A78] font-mono text-xs tracking-[0.18em] uppercase transition-colors cursor-pointer"
                  >
                    Sayta Qayıt
                  </button>
                </div>
              </div>
            ) : liveStatus?.status === 'cancelled' ||
              (holdLeftMs <= 0 && liveStatus?.status !== 'approved') ? (
              <div className="max-w-xl mx-auto rounded-2xl bg-[#230B0E] border border-[#DC2626] p-8 text-center space-y-4">
                <p className="font-display text-2xl text-[#F3ECEA]">
                  Sifariş Ləğv Edildi ({pendingOrder.paymentCode})
                </p>
                <p className="text-sm text-[#FECACA]">
                  Ödəniş müddəti bitdiyi və ya admin tərəfindən ləğv edildiyi üçün seçilmiş yerlər
                  yenidən satışa açıldı.
                </p>
                <button
                  type="button"
                  onClick={resetBookingFlow}
                  className="min-h-[44px] px-6 rounded-xl bg-[#9E1B2B] hover:bg-[#B91C2E] font-mono text-xs tracking-[0.18em] uppercase text-[#F3ECEA] cursor-pointer"
                >
                  Yenidən Yer Seç
                </button>
              </div>
            ) : (
              <div className="max-w-3xl mx-auto space-y-6">
                <div className="rounded-2xl bg-[#070405] border border-[#E0485A]/60 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#E0485A]">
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

                  <div className="rounded-xl bg-[#0D0709] border border-[#B91C2E]/50 px-5 py-3 text-center">
                    <div className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.2em] uppercase text-[#E0485A]">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Qalan Vaxt</span>
                    </div>
                    <p className="mt-1 font-mono text-2xl text-[#F3ECEA] tabular-nums">
                      {formatHoldRemaining(holdLeftMs)}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#070405] border border-white/12 p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-mono text-xs tracking-[0.18em] uppercase text-[#F3ECEA]">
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

                  <pre className="rounded-xl whitespace-pre-wrap font-mono text-xs leading-relaxed text-[#F3ECEA] bg-[#0D0709] border border-white/10 p-4">
                    {waMessage}
                  </pre>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                    <p className="text-xs text-[#A89C9E] max-w-md">
                      Mesajı WhatsApp-la göndərdikdən sonra sizə kart məlumatı veriləcək. Ödənişi
                      etdikdən dərhal sonra admin təsdiqləyəcək və QR biletiniz burada avtomatik
                      açılacaq.
                    </p>

                    <a
                      href={buildWhatsAppUrl(bookingSettings.whatsappNumber, waMessage)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[48px] px-7 rounded-xl inline-flex items-center gap-2.5 bg-[#15803D] hover:bg-[#16A34A] text-[#F3ECEA] font-mono text-xs font-semibold tracking-[0.16em] uppercase transition-colors"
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
                    className="font-mono text-[11px] tracking-[0.18em] uppercase text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
                  >
                    Yeni sifariş
                  </button>
                </div>
              </div>
            )
          ) : (
            /* LOOKUP TAB */
            <div className="max-w-3xl mx-auto space-y-6">
              <form
                onSubmit={(e) => void handleLookupSubmit(e)}
                className="rounded-2xl bg-[#070405] border border-white/12 p-6 space-y-3"
              >
                <label
                  htmlFor="ticket-page-lookup"
                  className="block font-mono text-xs tracking-[0.2em] uppercase text-[#A89C9E]"
                >
                  Ödəniş Kodu (UCR-...) və ya Bilet Kodu (TKT-...) daxil edin
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    id="ticket-page-lookup"
                    type="text"
                    value={lookupCode}
                    onChange={(e) => setLookupCode(e.target.value)}
                    placeholder="Məs: UCR-7K9P2A və ya TKT-..."
                    className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] font-mono text-sm text-[#F3ECEA] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={lookupBusy || !lookupCode.trim()}
                    className="min-h-[46px] px-7 rounded-xl bg-[#9E1B2B] hover:bg-[#B91C2E] disabled:opacity-50 text-[#F3ECEA] font-mono text-xs font-semibold tracking-[0.2em] uppercase transition-colors cursor-pointer"
                  >
                    {lookupBusy ? 'Axtarılır...' : 'Yoxla'}
                  </button>
                </div>
              </form>

              {lookupError && (
                <p className="rounded-xl bg-[#230B0E] border border-[#DC2626]/45 p-3.5 text-xs text-[#FCA5A5]">
                  {lookupError}
                </p>
              )}

              {lookupOrderStatus && lookupOrderStatus.status === 'pending' && (
                <div className="rounded-2xl bg-[#070405] border border-[#E0485A]/60 p-6 space-y-2">
                  <p className="font-mono text-xs text-[#F06A78]">
                    {lookupOrderStatus.orderCode} · ÖDƏNİŞ GÖZLƏNİLİR
                  </p>
                  <p className="text-sm text-[#A89C9E]">
                    Sifarişiniz hələ admin tərəfindən təsdiqlənməyib. Ödəniş təsdiqləndiyi an QR
                    biletiniz avtomatik burada görünəcək.
                  </p>
                </div>
              )}

              {lookupOrderStatus && lookupOrderStatus.status === 'cancelled' && (
                <div className="rounded-2xl bg-[#230B0E] border border-[#DC2626] p-6">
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
        </div>
      </motion.div>
    </div>
  );
}
