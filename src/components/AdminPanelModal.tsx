import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Armchair,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LayoutGrid,
  LogIn,
  LogOut,
  Mail,
  MessageCircle,
  QrCode,
  Search,
  Settings,
  ShieldAlert,
  Ticket,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  auth,
  getAuthErrorMessage,
  signInWithCodeAndPassword,
  signOut,
} from '../lib/firebase';
import {
  approveOrderAndIssueTicket,
  BookingSettingsDoc,
  buildCustomerTicketMessage,
  buildWhatsAppUrl,
  cancelOrderAndReleaseSeats,
  claimInitialAdminAccount,
  createStaffWithCredentials,
  DigitalTicketDoc,
  expireOrderAndReleaseSeats,
  fetchTicketById,
  formatAzeTimestamp,
  getBookingSettings,
  getTicketPublicUrl,
  isAdminBootstrapClaimed,
  removeStaffMember,
  resolveUserRole,
  saveBookingSettings,
  SeatLockDoc,
  StaffMemberDoc,
  subscribeAllOrders,
  subscribeAllSeatAvailability,
  subscribeAllTickets,
  subscribeStaffRoster,
  TicketOrderDoc,
  TOTAL_HALL_CAPACITY,
} from '../lib/ticketingService';
import { subscribePremiereWaitlistCount } from '../lib/waitlistService';
import { filmConfig } from '../config/filmConfig';
import { QrTicketCard } from './QrTicketCard';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenGate: () => void;
  standalone?: boolean;
}

type AdminTab = 'orders' | 'tickets' | 'hall' | 'settings';
type OrderFilter = 'all' | 'pending' | 'approved' | 'cancelled';
type TicketFilter = 'all' | 'valid' | 'used' | 'cancelled';

function formatCountdownMs(msRemaining: number): string {
  if (msRemaining <= 0) return 'Müddət bitib';
  const totalSec = Math.floor(msRemaining / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function AdminPanelModal({
  isOpen,
  onClose,
  onOpenGate,
  standalone = true,
}: AdminPanelModalProps) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [role, setRole] = useState<'admin' | 'gate' | null>(null);
  const [staffProfileName, setStaffProfileName] = useState('');
  const [authLoading, setAuthLoading] = useState(true);

  // Code + password login / bootstrap state
  const [bootstrapClaimed, setBootstrapClaimed] = useState<boolean>(true);
  const [authMode, setAuthMode] = useState<'login' | 'setup'>('login');
  const [loginCode, setLoginCode] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [setupDisplayName, setSetupDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [orders, setOrders] = useState<TicketOrderDoc[]>([]);
  const [seatLocks, setSeatLocks] = useState<SeatLockDoc[]>([]);
  const [tickets, setTickets] = useState<DigitalTicketDoc[]>([]);
  const [staffRoster, setStaffRoster] = useState<StaffMemberDoc[]>([]);
  const [waitlistCount, setWaitlistCount] = useState<number>(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoExpiringRef = useRef<Set<string>>(new Set());

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderFilter>('all');
  const [showtimeFilter, setShowtimeFilter] = useState<string>('all');
  const [ticketFilter, setTicketFilter] = useState<TicketFilter>('all');
  const [hallShowtimeId, setHallShowtimeId] = useState<string>(filmConfig.premiere.showtimes[0].id);

  const [busyOrderCode, setBusyOrderCode] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [previewTicket, setPreviewTicket] = useState<DigitalTicketDoc | null>(null);

  // Settings state
  const [whatsappInput, setWhatsappInput] = useState(filmConfig.premiere.defaultWhatsappNumber);
  const [holdMinutesInput, setHoldMinutesInput] = useState(filmConfig.premiere.holdMinutes);
  const [settingsSaving, setSettingsSaving] = useState(false);

  // Add staff form (Code + Password)
  const [newStaffCode, setNewStaffCode] = useState('');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<'gate' | 'admin'>('gate');
  const [staffSaving, setStaffSaving] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const resolved = await resolveUserRole(u);
        setRole(resolved.role);
        setStaffProfileName(resolved.displayName || resolved.accessCode);
      } else {
        setRole(null);
        setStaffProfileName('');
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    isAdminBootstrapClaimed()
      .then((claimed) => {
        setBootstrapClaimed(claimed);
        if (!claimed) setAuthMode('setup');
      })
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || role !== 'admin') return;
    const unsubOrders = subscribeAllOrders(setOrders);
    const unsubSeats = subscribeAllSeatAvailability(setSeatLocks);
    const unsubTickets = subscribeAllTickets(setTickets);
    const unsubStaff = subscribeStaffRoster(setStaffRoster);
    const unsubWaitlist = subscribePremiereWaitlistCount(setWaitlistCount);

    getBookingSettings()
      .then((s: BookingSettingsDoc) => {
        setWhatsappInput(s.whatsappNumber);
        setHoldMinutesInput(s.holdMinutes);
      })
      .catch(() => {});

    return () => {
      unsubOrders();
      unsubSeats();
      unsubTickets();
      unsubStaff();
      unsubWaitlist();
    };
  }, [isOpen, role]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && previewTicket) {
        setPreviewTicket(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, previewTicket]);

  useEffect(() => {
    if (!isOpen || role !== 'admin' || orders.length === 0) return;

    const expiredPending = orders.filter(
      (o) =>
        o.status === 'pending' &&
        o.holdExpiresAt &&
        o.holdExpiresAt.toMillis() <= nowMs &&
        !autoExpiringRef.current.has(o.paymentCode),
    );

    if (expiredPending.length === 0) return;

    expiredPending.forEach((order) => {
      autoExpiringRef.current.add(order.paymentCode);
      expireOrderAndReleaseSeats(order).catch(() => {
        autoExpiringRef.current.delete(order.paymentCode);
      });
    });
  }, [isOpen, role, orders, nowMs]);

  const kpis = useMemo(() => {
    const soldSeats = seatLocks.filter((s) => s.status === 'sold').length;
    const activeHeldSeats = seatLocks.filter(
      (s) => s.status === 'held' && s.holdExpiresAt && s.holdExpiresAt.toMillis() > nowMs,
    ).length;
    const totalRevenueAzn = orders
      .filter((o) => o.status === 'approved')
      .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const pendingCount = orders.filter(
      (o) => o.status === 'pending' && (!o.holdExpiresAt || o.holdExpiresAt.toMillis() > nowMs),
    ).length;
    const occupancyPct = Math.round((soldSeats / TOTAL_HALL_CAPACITY) * 100);
    const usedTicketsCount = tickets.filter((t) => t.status === 'used').length;

    return {
      totalCapacity: TOTAL_HALL_CAPACITY,
      soldSeats,
      activeHeldSeats,
      availableSeats: Math.max(0, TOTAL_HALL_CAPACITY - soldSeats - activeHeldSeats),
      occupancyPct,
      totalRevenueAzn,
      pendingCount,
      usedTicketsCount,
    };
  }, [seatLocks, orders, tickets, nowMs]);

  const orderStatusCounts = useMemo(() => {
    return {
      all: orders.length,
      pending: orders.filter((o) => o.status === 'pending').length,
      approved: orders.filter((o) => o.status === 'approved').length,
      cancelled: orders.filter((o) => o.status === 'cancelled').length,
    };
  }, [orders]);

  const ticketStatusCounts = useMemo(() => {
    return {
      all: tickets.length,
      valid: tickets.filter((t) => t.status === 'valid').length,
      used: tickets.filter((t) => t.status === 'used').length,
      cancelled: tickets.filter((t) => t.status === 'cancelled').length,
    };
  }, [tickets]);

  const showtimeStats = useMemo(() => {
    return filmConfig.premiere.showtimes.map((st) => {
      const locks = seatLocks.filter((l) => l.showtimeId === st.id);
      const sold = locks.filter((l) => l.status === 'sold').length;
      const held = locks.filter(
        (l) => l.status === 'held' && l.holdExpiresAt && l.holdExpiresAt.toMillis() > nowMs,
      ).length;
      const revenue = orders
        .filter((o) => o.showtimeId === st.id && o.status === 'approved')
        .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
      return {
        ...st,
        sold,
        held,
        free: Math.max(0, 60 - sold - held),
        revenue,
      };
    });
  }, [seatLocks, orders, nowMs]);

  const hallSeatMap = useMemo(() => {
    const map: Record<string, SeatLockDoc> = {};
    seatLocks
      .filter((s) => s.showtimeId === hallShowtimeId)
      .forEach((s) => {
        map[s.seatId] = s;
      });
    return map;
  }, [seatLocks, hallShowtimeId]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (showtimeFilter !== 'all' && o.showtimeId !== showtimeFilter) return false;
      if (!q) return true;
      return (
        o.paymentCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        (o.customerEmail || '').toLowerCase().includes(q) ||
        o.seats.join(',').toLowerCase().includes(q) ||
        (o.ticketId || '').toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, statusFilter, showtimeFilter]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (ticketFilter !== 'all' && t.status !== ticketFilter) return false;
      if (!q) return true;
      return (
        t.ticketId.toLowerCase().includes(q) ||
        t.orderCode.toLowerCase().includes(q) ||
        t.holderName.toLowerCase().includes(q) ||
        t.seats.join(',').toLowerCase().includes(q)
      );
    });
  }, [tickets, ticketFilter, searchQuery]);

  const ticketsById = useMemo(() => {
    const map: Record<string, DigitalTicketDoc> = {};
    tickets.forEach((t) => {
      map[t.ticketId] = t;
    });
    return map;
  }, [tickets]);

  const ordersByCode = useMemo(() => {
    const map: Record<string, TicketOrderDoc> = {};
    orders.forEach((o) => {
      map[o.paymentCode] = o;
    });
    return map;
  }, [orders]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loginBusy) return;
    setLoginBusy(true);
    setLoginError('');
    try {
      if (authMode === 'setup' && !bootstrapClaimed) {
        await claimInitialAdminAccount({
          accessCode: loginCode,
          displayName: setupDisplayName,
          password: loginPassword,
        });
        setBootstrapClaimed(true);
        const current = auth.currentUser;
        if (current) {
          const resolved = await resolveUserRole(current);
          setRole(resolved.role);
          setStaffProfileName(resolved.displayName || resolved.accessCode);
        }
      } else {
        const cred = await signInWithCodeAndPassword(loginCode, loginPassword);
        const resolved = await resolveUserRole(cred.user);
        setRole(resolved.role);
        setStaffProfileName(resolved.displayName || resolved.accessCode);
      }
      setLoginPassword('');
    } catch (err) {
      setLoginError(getAuthErrorMessage(err));
    } finally {
      setLoginBusy(false);
    }
  };

  const handleApproveOrder = async (order: TicketOrderDoc) => {
    setBusyOrderCode(order.paymentCode);
    setActionFeedback(null);
    try {
      const ticketId = await approveOrderAndIssueTicket(order);
      setActionFeedback({
        type: 'ok',
        text: `${order.paymentCode} təsdiqləndi və ${ticketId} QR bileti yaradıldı. WhatsApp və ya E-poçtla göndərə bilərsiniz.`,
      });
      const fetched = await fetchTicketById(ticketId);
      if (fetched) setPreviewTicket(fetched);
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Sifariş təsdiqlənərkən xəta baş verdi.',
      });
    } finally {
      setBusyOrderCode(null);
    }
  };

  const handleCancelOrder = async (order: TicketOrderDoc) => {
    setBusyOrderCode(order.paymentCode);
    setActionFeedback(null);
    try {
      await cancelOrderAndReleaseSeats(order);
      setActionFeedback({
        type: 'ok',
        text: `${order.paymentCode} ləğv edildi və ${order.seats.join(', ')} yerləri yenidən satışa açıldı.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Ləğv edilərkən xəta baş verdi.',
      });
    } finally {
      setBusyOrderCode(null);
    }
  };

  const handleOpenTicketPreview = async (ticketId: string) => {
    const cached = ticketsById[ticketId];
    if (cached) {
      setPreviewTicket(cached);
      return;
    }
    const fetched = await fetchTicketById(ticketId);
    if (fetched) setPreviewTicket(fetched);
  };

  const handleExportOrdersCsv = () => {
    const headers = [
      'Ödəniş Kodu',
      'Status',
      'Müştəri',
      'Telefon',
      'E-poçt',
      'Seans',
      'Yerlər',
      'Kateqoriya',
      'Məbləğ (AZN)',
      'Bilet Kodu',
      'Tarix',
    ];
    const escapeCsv = (val: string | number) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = filteredOrders.map((o) =>
      [
        o.paymentCode,
        o.status,
        o.customerName,
        o.customerPhone,
        o.customerEmail || '',
        o.showtimeLabel,
        o.seats.join(' '),
        o.tierName,
        o.totalAmount,
        o.ticketId || '',
        formatAzeTimestamp(o.createdAt),
      ]
        .map(escapeCsv)
        .join(','),
    );
    const csv = `\uFEFF${headers.map(escapeCsv).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ucurum-sifarisler-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsSaving(true);
    setActionFeedback(null);
    try {
      await saveBookingSettings(whatsappInput, holdMinutesInput);
      setActionFeedback({
        type: 'ok',
        text: 'WhatsApp nömrəsi və müvəqqəti bron müddəti yadda saxlanıldı.',
      });
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Parametrlər yadda saxlanılmadı.',
      });
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleAddStaff = async (e: FormEvent) => {
    e.preventDefault();
    setStaffSaving(true);
    setActionFeedback(null);
    try {
      await createStaffWithCredentials({
        accessCode: newStaffCode,
        displayName: newStaffName,
        password: newStaffPassword,
        role: newStaffRole,
      });
      setNewStaffCode('');
      setNewStaffName('');
      setNewStaffPassword('');
      setActionFeedback({
        type: 'ok',
        text: `Əməkdaş (${newStaffCode.trim()}) yaradıldı. İndi /nezaret və ya /admin səhifəsindən kodu və parolu ilə daxil ola bilər.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: getAuthErrorMessage(err),
      });
    } finally {
      setStaffSaving(false);
    }
  };

  const handleRemoveStaff = async (member: StaffMemberDoc) => {
    setActionFeedback(null);
    try {
      await removeStaffMember(member.uid);
      setActionFeedback({
        type: 'ok',
        text: `${member.displayName} (${member.accessCode}) icazəsi silindi.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Silinmə zamanı xəta baş verdi.',
      });
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className={
        standalone
          ? 'relative min-h-screen bg-[#060405] text-[#F3ECEA] p-4 sm:p-8 overflow-x-hidden'
          : 'fixed inset-0 z-50 bg-[#040203]/95 backdrop-blur-md overflow-y-auto p-4 sm:p-8'
      }
    >
      {/* Subtle studio ambient crimson backlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-75"
        style={{
          background:
            'radial-gradient(960px circle at 50% -10%, rgba(158, 27, 43, 0.16), transparent 60%)',
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto rounded-2xl bg-[#0B0608]/95 backdrop-blur-xl border border-[#9E1B2B]/45 shadow-[0_28px_90px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Top crimson highlight line */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#E0485A] to-transparent opacity-80"
        />

        <div className="p-5 sm:p-8 lg:p-10 space-y-7">
          {/* Executive Header */}
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#9E1B2B]/20 border border-[#E0485A]/40 font-mono text-[9px] tracking-[0.22em] uppercase text-[#E0485A]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-pulse" />
                  UÇURUM · KASSA VƏ İDARƏETMƏ
                </span>
                {role === 'admin' && (
                  <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.16em] uppercase text-[#A89C9E]">
                    · {waitlistCount} nəfər premyeranı gözləyir
                  </span>
                )}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl text-[#F3ECEA] tracking-tight">
                Admin İdarəetmə Mərkəzi
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {role === 'admin' && (
                <button
                  type="button"
                  onClick={onOpenGate}
                  className="min-h-[42px] px-4 rounded-xl inline-flex items-center gap-2 bg-[#9E1B2B] hover:bg-[#B91C2E] border border-[#E0485A]/45 text-xs font-medium tracking-[0.14em] uppercase text-[#F3ECEA] shadow-[0_6px_20px_rgba(158,27,43,0.35)] transition-all cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5 text-[#F3ECEA]" aria-hidden="true" />
                  <span>Nəzarət Skaneri</span>
                </button>
              )}
              {user && (
                <button
                  type="button"
                  onClick={() => void signOut(auth)}
                  className="min-h-[42px] px-4 rounded-xl inline-flex items-center gap-2 bg-[#130A0D] border border-white/12 hover:border-[#E0485A]/60 text-xs text-[#E5DADC] hover:text-[#F3ECEA] transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 text-[#E0485A]" aria-hidden="true" />
                  <span>Çıxış {staffProfileName ? `(${staffProfileName})` : ''}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 rounded-xl inline-flex items-center gap-2 bg-[#130A0D] border border-white/12 hover:border-white/30 text-xs text-[#A89C9E] hover:text-[#F3ECEA] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sayta Qayıt</span>
              </button>
            </div>
          </header>

          {/* Auth Gate: Code + Password */}
          {authLoading ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-8 h-8 rounded-full border-2 border-[#9E1B2B] border-t-[#E0485A] animate-spin mx-auto" />
              <p className="font-mono text-xs tracking-[0.2em] uppercase text-[#A89C9E]">
                Sessiya yoxlanılır...
              </p>
            </div>
          ) : !user ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="py-8 max-w-md mx-auto space-y-6"
            >
              <div className="text-center space-y-2.5">
                <div className="w-14 h-14 rounded-2xl bg-[#9E1B2B]/18 border border-[#9E1B2B]/50 flex items-center justify-center mx-auto">
                  <KeyRound className="w-7 h-7 text-[#E0485A]" aria-hidden="true" />
                </div>
                <h2 className="font-display text-3xl text-[#F3ECEA]">
                  {authMode === 'setup' && !bootstrapClaimed
                    ? 'İlkin Admin Hesabını Yaradın'
                    : 'Admin Girişi'}
                </h2>
                <p className="text-xs sm:text-sm text-[#A89C9E]">
                  {authMode === 'setup' && !bootstrapClaimed
                    ? 'Sistemə ilk dəfə daxil olursunuz. Öz admin giriş kodunuzu və parolunuzu təyin edin.'
                    : 'Ödənişləri təsdiqləmək və biletləri idarə etmək üçün giriş kodunuzu və parolunuzu yazın.'}
                </p>
              </div>

              {!bootstrapClaimed && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#070405] border border-white/12">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('setup');
                      setLoginError('');
                    }}
                    className={`py-2.5 rounded-lg text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                      authMode === 'setup'
                        ? 'bg-[#9E1B2B] text-[#F3ECEA]'
                        : 'text-[#A89C9E] hover:text-[#F3ECEA]'
                    }`}
                  >
                    İlk Hesab Yarat
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setLoginError('');
                    }}
                    className={`py-2.5 rounded-lg text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                      authMode === 'login'
                        ? 'bg-[#9E1B2B] text-[#F3ECEA]'
                        : 'text-[#A89C9E] hover:text-[#F3ECEA]'
                    }`}
                  >
                    Mövcud Giriş
                  </button>
                </div>
              )}

              <form
                onSubmit={(e) => void handleAuthSubmit(e)}
                className="rounded-2xl bg-[#070405] border border-white/12 p-6 space-y-4 shadow-xl"
              >
                {authMode === 'setup' && !bootstrapClaimed && (
                  <div>
                    <label
                      htmlFor="admin-setup-name"
                      className="block font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-1.5"
                    >
                      Ad və Soyad
                    </label>
                    <input
                      id="admin-setup-name"
                      type="text"
                      required
                      value={setupDisplayName}
                      onChange={(e) => setSetupDisplayName(e.target.value)}
                      placeholder="Məs: Həsən Ələkbərzadə"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] text-sm text-[#F3ECEA] outline-none transition-colors"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="admin-login-code"
                    className="block font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-1.5"
                  >
                    Giriş Kodu
                  </label>
                  <input
                    id="admin-login-code"
                    type="text"
                    required
                    autoComplete="username"
                    value={loginCode}
                    onChange={(e) => setLoginCode(e.target.value)}
                    placeholder="Məs: admin"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] font-mono text-sm text-[#F3ECEA] outline-none transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-login-password"
                    className="block font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-1.5"
                  >
                    Parol
                  </label>
                  <div className="relative">
                    <input
                      id="admin-login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete={authMode === 'setup' ? 'new-password' : 'current-password'}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] text-sm text-[#F3ECEA] outline-none transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Parolu gizlət' : 'Parolu göstər'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {loginError && (
                  <p className="text-xs text-[#FCA5A5] leading-relaxed rounded-xl bg-[#230B0E] border border-[#DC2626]/45 p-3">
                    {loginError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loginBusy}
                  className="w-full min-h-[46px] px-6 rounded-xl inline-flex items-center justify-center gap-2.5 bg-[#9E1B2B] hover:bg-[#B91C2E] disabled:opacity-60 text-[#F3ECEA] text-xs font-semibold tracking-[0.2em] uppercase transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {loginBusy
                      ? 'Yoxlanılır...'
                      : authMode === 'setup' && !bootstrapClaimed
                        ? 'Admin Hesabını Yarat və Daxil Ol'
                        : 'Daxil Ol'}
                  </span>
                </button>
              </form>
            </motion.div>
          ) : role !== 'admin' ? (
            <div className="py-14 text-center space-y-4 max-w-md mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-[#DC2626]/15 border border-[#DC2626]/45 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-7 h-7 text-[#DC2626]" aria-hidden="true" />
              </div>
              <h2 className="font-display text-2xl text-[#F3ECEA]">Admin İcazəsi Yoxdur</h2>
              <p className="text-sm text-[#A89C9E]">
                Bu hesab admin səlahiyyətinə malik deyil. Çıxış edib admin kodu və parolu ilə daxil
                olun.
              </p>
            </div>
          ) : (
            <div className="space-y-7">
              {/* 4 Executive KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="relative overflow-hidden rounded-2xl bg-[#070405] border border-white/10 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E]">
                        Ümumi Zal Tutumu
                      </p>
                      <p className="mt-2 font-display text-3xl sm:text-4xl text-[#F3ECEA] tabular-nums">
                        {kpis.totalCapacity}
                      </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
                      <Armchair className="w-4.5 h-4.5 text-[#A89C9E]" aria-hidden="true" />
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] text-[#A89C9E]/80">
                    {filmConfig.premiere.showtimes.length} seans × 60 yer · {kpis.availableSeats} boş
                  </p>
                </div>

                <div className="relative overflow-hidden rounded-2xl bg-[#070405] border border-[#16A34A]/35 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#4ADE80]">
                        Satılan Biletlər
                      </p>
                      <p className="mt-2 font-display text-3xl sm:text-4xl text-[#F3ECEA] tabular-nums">
                        {kpis.soldSeats}
                      </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-[#16A34A]/15 border border-[#16A34A]/40 flex items-center justify-center">
                      <CheckCircle2 className="w-4.5 h-4.5 text-[#4ADE80]" aria-hidden="true" />
                    </div>
                  </div>
                  <div className="mt-3 space-y-1.5">
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#16A34A] to-[#4ADE80] transition-all duration-500"
                        style={{ width: `${Math.min(100, kpis.occupancyPct)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#A89C9E]/85 flex justify-between">
                      <span>Doluluq: {kpis.occupancyPct}%</span>
                      <span className="font-mono text-[#4ADE80]">{kpis.usedTicketsCount} qapıdan keçib</span>
                    </p>
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-2xl bg-[#070405] border border-[#D97706]/40 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#FBBF24]">
                        Müvəqqəti Bron
                      </p>
                      <p className="mt-2 font-display text-3xl sm:text-4xl text-[#F3ECEA] tabular-nums">
                        {kpis.activeHeldSeats}
                      </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-[#D97706]/15 border border-[#D97706]/40 flex items-center justify-center">
                      <Clock className="w-4.5 h-4.5 text-[#FBBF24]" aria-hidden="true" />
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] text-[#A89C9E]/85">
                    {kpis.pendingCount} ödəniş gözləyən sifariş
                  </p>
                </div>

                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#14070A] to-[#070405] border border-[#9E1B2B]/60 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#E0485A]">
                        Ümumi Gəlir
                      </p>
                      <p className="mt-2 font-display text-3xl sm:text-4xl text-[#F06A78] tabular-nums">
                        {kpis.totalRevenueAzn} <span className="text-lg">AZN</span>
                      </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-[#9E1B2B]/25 border border-[#E0485A]/45 flex items-center justify-center">
                      <Banknote className="w-4.5 h-4.5 text-[#E0485A]" aria-hidden="true" />
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] text-[#A89C9E]/85">
                    Təsdiqlənmiş ödənişlər · {orderStatusCounts.approved} sifariş
                  </p>
                </div>
              </div>

              {/* Showtime Quick Summary Strip */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {showtimeStats.map((st) => (
                  <div
                    key={st.id}
                    className="rounded-xl bg-[#070405]/90 border border-white/8 px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[9px] tracking-[0.2em] uppercase text-[#E0485A]">
                        {st.tag}
                      </p>
                      <p className="text-xs font-medium text-[#F3ECEA] truncate">{st.label}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-xs text-[#F3ECEA] tabular-nums">
                        <span className="text-[#4ADE80]">{st.sold}</span>
                        {st.held > 0 && <span className="text-[#FBBF24]">+{st.held}</span>} / 60
                      </p>
                      <p className="font-mono text-[10px] text-[#A89C9E] tabular-nums">
                        {st.revenue} AZN
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Navigation Tabs & Global Search */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      {
                        id: 'orders',
                        label: `Sifarişlər (${orders.length})`,
                        icon: Ticket,
                        badge: kpis.pendingCount > 0 ? kpis.pendingCount : undefined,
                      },
                      {
                        id: 'tickets',
                        label: `QR Biletlər (${tickets.length})`,
                        icon: QrCode,
                      },
                      {
                        id: 'hall',
                        label: 'Zal Xəritəsi',
                        icon: LayoutGrid,
                      },
                      {
                        id: 'settings',
                        label: 'Parametrlər və Heyət',
                        icon: Settings,
                      },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`min-h-[42px] px-4 rounded-xl inline-flex items-center gap-2 text-xs font-medium tracking-[0.12em] uppercase border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#9E1B2B] border-[#E0485A]/70 text-[#F3ECEA] shadow-[0_4px_18px_rgba(158,27,43,0.35)]'
                            : 'bg-[#070405] border-white/10 text-[#A89C9E] hover:text-[#F3ECEA] hover:border-white/25'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{tab.label}</span>
                        {'badge' in tab && tab.badge ? (
                          <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#FBBF24] text-[#060405] font-mono text-[10px] font-bold leading-none">
                            {tab.badge}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {(activeTab === 'orders' || activeTab === 'tickets') && (
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="relative flex-1 sm:w-72">
                      <Search
                        className="w-4 h-4 text-[#A89C9E] absolute left-3.5 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Kod, ad, telefon, yer..."
                        className="w-full min-h-[42px] pl-10 pr-8 rounded-xl bg-[#070405] border border-white/12 focus:border-[#E0485A] text-xs text-[#F3ECEA] placeholder:text-[#A89C9E]/60 outline-none transition-colors"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Axtarışı təmizlə"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {activeTab === 'orders' && (
                      <button
                        type="button"
                        onClick={handleExportOrdersCsv}
                        disabled={filteredOrders.length === 0}
                        title="Filtrlənmiş sifarişləri CSV kimi yüklə"
                        className="min-h-[42px] px-3.5 rounded-xl inline-flex items-center gap-1.5 bg-[#070405] border border-white/12 hover:border-[#E0485A]/60 disabled:opacity-40 text-xs text-[#E5DADC] transition-colors cursor-pointer shrink-0"
                      >
                        <Download className="w-3.5 h-3.5 text-[#E0485A]" aria-hidden="true" />
                        <span className="hidden md:inline">CSV</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Action Feedback Alert */}
              <AnimatePresence>
                {actionFeedback && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className={`rounded-xl p-4 border text-xs flex items-center justify-between gap-4 ${
                      actionFeedback.type === 'ok'
                        ? 'bg-[#081C11] border-[#16A34A]/60 text-[#D1FAE5]'
                        : 'bg-[#230B0E] border-[#DC2626]/60 text-[#FECACA]'
                    }`}
                  >
                    <span>{actionFeedback.text}</span>
                    <button
                      type="button"
                      onClick={() => setActionFeedback(null)}
                      className="text-white/70 hover:text-white cursor-pointer"
                      aria-label="Bildirişi bağla"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* TAB 1: ORDERS */}
              {activeTab === 'orders' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          { id: 'all', label: `Hamısı (${orderStatusCounts.all})` },
                          { id: 'pending', label: `Gözləyən (${orderStatusCounts.pending})` },
                          { id: 'approved', label: `Təsdiqli (${orderStatusCounts.approved})` },
                          { id: 'cancelled', label: `Ləğv (${orderStatusCounts.cancelled})` },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setStatusFilter(f.id)}
                          className={`px-3.5 py-1.5 rounded-xl font-mono text-[10px] tracking-[0.14em] uppercase border transition-colors cursor-pointer ${
                            statusFilter === f.id
                              ? 'border-[#E0485A] text-[#F3ECEA] bg-[#9E1B2B]/28'
                              : 'border-white/10 bg-[#070405] text-[#A89C9E] hover:text-[#F3ECEA]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <select
                      aria-label="Seans üzrə filtr"
                      value={showtimeFilter}
                      onChange={(e) => setShowtimeFilter(e.target.value)}
                      className="min-h-[36px] px-3 rounded-xl bg-[#070405] border border-white/12 text-xs text-[#E5DADC] outline-none focus:border-[#E0485A]"
                    >
                      <option value="all">Bütün Seanslar</option>
                      {filmConfig.premiere.showtimes.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label} ({st.tag})
                        </option>
                      ))}
                    </select>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <div className="rounded-2xl bg-[#070405] border border-white/10 p-12 text-center text-sm text-[#A89C9E]">
                      Axtarışa və ya filtrə uyğun sifariş tapılmadı.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredOrders.map((order) => {
                        const isPending = order.status === 'pending';
                        const isApproved = order.status === 'approved';
                        const isBusy = busyOrderCode === order.paymentCode;
                        const holdMsLeft = order.holdExpiresAt
                          ? order.holdExpiresAt.toMillis() - nowMs
                          : 0;
                        const issuedTicket = order.ticketId ? ticketsById[order.ticketId] : undefined;
                        const waDispatchUrl =
                          order.ticketId &&
                          buildWhatsAppUrl(
                            order.customerPhone,
                            buildCustomerTicketMessage(order, order.ticketId),
                          );
                        const mailtoSubject = encodeURIComponent(
                          `«UÇURUM» Film Bileti — ${order.ticketId}`,
                        );
                        const mailtoBody = encodeURIComponent(
                          order.ticketId ? buildCustomerTicketMessage(order, order.ticketId) : '',
                        );
                        const mailtoHref =
                          order.customerEmail && order.ticketId
                            ? `mailto:${order.customerEmail}?subject=${mailtoSubject}&body=${mailtoBody}`
                            : order.ticketId
                              ? `mailto:?subject=${mailtoSubject}&body=${mailtoBody}`
                              : '';

                        return (
                          <div
                            key={order.paymentCode}
                            className={`rounded-2xl bg-[#070405] border border-white/10 hover:border-white/20 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5 transition-colors border-l-4 ${
                              isPending
                                ? 'border-l-[#D97706]'
                                : isApproved
                                  ? 'border-l-[#16A34A]'
                                  : 'border-l-[#DC2626]/65'
                            }`}
                          >
                            <div className="space-y-2.5 flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span className="font-mono text-sm font-semibold text-[#F06A78] tabular-nums">
                                  {order.paymentCode}
                                </span>

                                {isPending && (
                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-lg font-mono text-[10px] px-2.5 py-0.5 border ${
                                      holdMsLeft > 0
                                        ? 'border-[#D97706]/55 text-[#FCD34D] bg-[#D97706]/12'
                                        : 'border-[#DC2626]/50 text-[#FCA5A5] bg-[#DC2626]/12'
                                    }`}
                                  >
                                    <Clock className="w-3 h-3" aria-hidden="true" />
                                    {holdMsLeft > 0
                                      ? `Bron qalır: ${formatCountdownMs(holdMsLeft)}`
                                      : 'Bron vaxtı bitib · Ləğv edilir...'}
                                  </span>
                                )}

                                {isApproved && (
                                  <span className="inline-flex items-center gap-1.5 rounded-lg font-mono text-[10px] px-2.5 py-0.5 border border-[#16A34A]/50 text-[#4ADE80] bg-[#16A34A]/12">
                                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                    Təsdiqlənib · {order.ticketId}
                                  </span>
                                )}

                                {issuedTicket?.status === 'used' && (
                                  <span className="inline-flex items-center gap-1 rounded-lg font-mono text-[10px] px-2.5 py-0.5 border border-[#FBBF24]/45 text-[#FCD34D] bg-[#FBBF24]/10">
                                    Qapıdan keçib
                                  </span>
                                )}

                                {order.status === 'cancelled' && (
                                  <span className="inline-flex items-center gap-1.5 rounded-lg font-mono text-[10px] px-2.5 py-0.5 border border-[#DC2626]/35 text-[#FCA5A5]/90 bg-[#DC2626]/10">
                                    <XCircle className="w-3 h-3" aria-hidden="true" />
                                    {!order.ticketId &&
                                    order.holdExpiresAt &&
                                    order.updatedAt &&
                                    order.updatedAt.toMillis() >= order.holdExpiresAt.toMillis()
                                      ? 'Ləğv edilib (Bron vaxtı bitib)'
                                      : 'Ləğv edilib'}
                                  </span>
                                )}

                                <span className="font-mono text-[11px] text-[#A89C9E]">
                                  {formatAzeTimestamp(order.createdAt)}
                                </span>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-0.5">
                                <div>
                                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#A89C9E]">
                                    Müştəri
                                  </p>
                                  <p className="mt-0.5 text-[#F3ECEA] font-medium truncate">
                                    {order.customerName}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#A89C9E]">
                                    Əlaqə
                                  </p>
                                  <p className="mt-0.5 font-mono text-[#F3ECEA]">
                                    {order.customerPhone}
                                  </p>
                                  {order.customerEmail && (
                                    <p className="text-[11px] text-[#A89C9E] truncate">
                                      {order.customerEmail}
                                    </p>
                                  )}
                                </div>
                                <div>
                                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#A89C9E]">
                                    Seans və Yerlər
                                  </p>
                                  <p className="mt-0.5 text-[#F3ECEA] truncate">
                                    {order.showtimeLabel}
                                  </p>
                                  <p className="font-mono text-[#F06A78]">
                                    {order.seats.join(', ')} ({order.tierName})
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#A89C9E]">
                                    Məbləğ
                                  </p>
                                  <p className="mt-0.5 font-mono text-base font-semibold text-[#F3ECEA] tabular-nums">
                                    {order.totalAmount} AZN
                                  </p>
                                </div>
                              </div>
                            </div>

                            {/* Order Actions */}
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {isPending && holdMsLeft > 0 && (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleApproveOrder(order)}
                                    className="min-h-[40px] px-4 rounded-xl inline-flex items-center gap-2 bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-50 text-[#04140A] text-xs font-bold tracking-[0.12em] uppercase transition-colors cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                                    <span>{isBusy ? 'Yaradılır...' : 'Təsdiq et (Bilet Yarat)'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleCancelOrder(order)}
                                    className="min-h-[40px] px-3.5 rounded-xl inline-flex items-center gap-1.5 border border-[#DC2626]/50 hover:bg-[#DC2626]/15 text-xs text-[#FCA5A5] transition-colors cursor-pointer"
                                  >
                                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Ləğv et</span>
                                  </button>
                                </>
                              )}

                              {isApproved && order.ticketId && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleOpenTicketPreview(order.ticketId)}
                                    className="min-h-[40px] px-3.5 rounded-xl inline-flex items-center gap-1.5 border border-[#9E1B2B]/70 hover:bg-[#9E1B2B]/25 text-xs text-[#F3ECEA] transition-colors cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-[#F06A78]" aria-hidden="true" />
                                    <span>QR Bileti Gör</span>
                                  </button>

                                  {waDispatchUrl && (
                                    <a
                                      href={waDispatchUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="min-h-[40px] px-3.5 rounded-xl inline-flex items-center gap-1.5 bg-[#15803D] hover:bg-[#16A34A] text-xs font-medium text-[#F3ECEA] transition-colors"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>WhatsApp</span>
                                    </a>
                                  )}

                                  {mailtoHref && (
                                    <a
                                      href={mailtoHref}
                                      className="min-h-[40px] px-3.5 rounded-xl inline-flex items-center gap-1.5 border border-white/15 hover:border-[#E0485A] text-xs text-[#F3ECEA] transition-colors"
                                    >
                                      <Mail className="w-3.5 h-3.5 text-[#E0485A]" aria-hidden="true" />
                                      <span>E-poçt</span>
                                    </a>
                                  )}

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleCancelOrder(order)}
                                    title="Bileti ləğv et və yerləri boşalt"
                                    aria-label={`${order.paymentCode} ləğv et`}
                                    className="min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1 border border-white/15 hover:border-[#DC2626] text-xs text-[#A89C9E] hover:text-[#FCA5A5] transition-colors cursor-pointer"
                                  >
                                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: ISSUED QR TICKETS */}
              {activeTab === 'tickets' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          { id: 'all', label: `Hamısı (${ticketStatusCounts.all})` },
                          { id: 'valid', label: `İstifadəsiz (${ticketStatusCounts.valid})` },
                          { id: 'used', label: `Zala Girib (${ticketStatusCounts.used})` },
                          { id: 'cancelled', label: `Ləğv (${ticketStatusCounts.cancelled})` },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setTicketFilter(f.id)}
                          className={`px-3.5 py-1.5 rounded-xl font-mono text-[10px] tracking-[0.14em] uppercase border transition-colors cursor-pointer ${
                            ticketFilter === f.id
                              ? 'border-[#E0485A] text-[#F3ECEA] bg-[#9E1B2B]/28'
                              : 'border-white/10 bg-[#070405] text-[#A89C9E] hover:text-[#F3ECEA]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#070405] border border-white/10 p-5 overflow-x-auto">
                    {filteredTickets.length === 0 ? (
                      <p className="text-sm text-[#A89C9E] py-10 text-center">
                        Bu filtrə uyğun QR bilet yoxdur.
                      </p>
                    ) : (
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-white/10 font-mono text-[10px] tracking-[0.18em] uppercase text-[#A89C9E]">
                            <th className="py-3 pr-4">Bilet Kodu</th>
                            <th className="py-3 pr-4">Ödəniş Kodu</th>
                            <th className="py-3 pr-4">Qonaq</th>
                            <th className="py-3 pr-4">Seans & Yerlər</th>
                            <th className="py-3 pr-4">Status</th>
                            <th className="py-3 pr-4">Son Giriş Saatı</th>
                            <th className="py-3 text-right">Əməliyyat</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredTickets.map((t) => {
                            const parentOrder = ordersByCode[t.orderCode];
                            return (
                              <tr
                                key={t.ticketId}
                                className="border-b border-white/6 last:border-b-0 hover:bg-white/[0.025] text-[#F3ECEA] transition-colors"
                              >
                                <td className="py-3.5 pr-4 font-mono text-[#F06A78] tabular-nums">
                                  {t.ticketId}
                                </td>
                                <td className="py-3.5 pr-4 font-mono text-[#A89C9E]">
                                  {t.orderCode}
                                </td>
                                <td className="py-3.5 pr-4">
                                  <div className="font-medium">{t.holderName}</div>
                                  {parentOrder?.customerPhone && (
                                    <div className="font-mono text-[11px] text-[#A89C9E]">
                                      {parentOrder.customerPhone}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3.5 pr-4">
                                  <div>{t.showtimeLabel}</div>
                                  <div className="font-mono text-[#F06A78]">
                                    {t.seats.join(', ')}
                                  </div>
                                </td>
                                <td className="py-3.5 pr-4">
                                  {t.status === 'valid' && (
                                    <span className="inline-flex px-2 py-0.5 rounded-lg bg-[#16A34A]/15 border border-[#16A34A]/40 text-[#4ADE80] font-mono text-[11px]">
                                      İstifadəsiz
                                    </span>
                                  )}
                                  {t.status === 'used' && (
                                    <span className="inline-flex px-2 py-0.5 rounded-lg bg-[#D97706]/15 border border-[#D97706]/45 text-[#FBBF24] font-mono text-[11px]">
                                      İstifadə olunub
                                    </span>
                                  )}
                                  {t.status === 'cancelled' && (
                                    <span className="inline-flex px-2 py-0.5 rounded-lg bg-[#DC2626]/15 border border-[#DC2626]/40 text-[#FCA5A5] font-mono text-[11px]">
                                      Ləğv edilib
                                    </span>
                                  )}
                                </td>
                                <td className="py-3.5 pr-4 font-mono text-[#A89C9E] tabular-nums">
                                  {t.checkedInAt ? formatAzeTimestamp(t.checkedInAt) : '—'}
                                </td>
                                <td className="py-3.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewTicket(t)}
                                    className="px-3.5 py-1.5 rounded-lg border border-[#9E1B2B]/70 hover:bg-[#9E1B2B]/30 text-[11px] uppercase tracking-[0.14em] text-[#F3ECEA] transition-colors cursor-pointer"
                                  >
                                    QR Aç
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: LIVE HALL SEAT MAP */}
              {activeTab === 'hall' && (
                <div className="rounded-2xl bg-[#070405] border border-white/10 p-5 sm:p-7 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-mono text-[10px] tracking-[0.22em] uppercase text-[#E0485A]">
                        CANLI ZAL VƏZİYYƏTİ
                      </p>
                      <h2 className="mt-1 font-display text-2xl text-[#F3ECEA]">
                        Seans üzrə Oturacaq Xəritəsi
                      </h2>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {filmConfig.premiere.showtimes.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setHallShowtimeId(st.id)}
                          className={`px-3.5 py-2 rounded-xl text-left border transition-colors cursor-pointer ${
                            hallShowtimeId === st.id
                              ? 'bg-[#9E1B2B]/25 border-[#E0485A] text-[#F3ECEA]'
                              : 'bg-[#0D0709] border-white/10 text-[#A89C9E] hover:text-[#F3ECEA]'
                          }`}
                        >
                          <span className="block font-mono text-[9px] uppercase tracking-[0.16em] text-[#E0485A]">
                            {st.tag}
                          </span>
                          <span className="block text-xs font-medium">{st.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Screen + Legend */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-y border-white/8 py-3 text-[11px] text-[#A89C9E]">
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-[#0D0709] border border-white/25 inline-block" />
                        Boş
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-[#D97706]/30 border border-[#D97706] inline-block" />
                        Müvəqqəti Bron
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-[#16A34A]/30 border border-[#4ADE80] inline-block" />
                        Satılıb (Təsdiqli)
                      </span>
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em]">
                      60 yerlik zal · klikləyərək sifarişi açın
                    </span>
                  </div>

                  <div className="max-w-lg mx-auto text-center">
                    <div className="h-1.5 rounded-full bg-gradient-to-r from-transparent via-[#E0485A] to-transparent mb-1.5" />
                    <p className="font-mono text-[9px] tracking-[0.3em] uppercase text-[#A89C9E]/75">
                      EKRAN · SƏHNƏ
                    </p>
                  </div>

                  <div className="space-y-2.5 overflow-x-auto pb-2">
                    {filmConfig.premiere.seatRows.map((rowDef) => (
                      <div
                        key={rowDef.row}
                        className="flex items-center justify-between gap-3 min-w-[520px] max-w-3xl mx-auto"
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
                            const lock = hallSeatMap[seatId];
                            const isSold = lock?.status === 'sold';
                            const isHeld =
                              lock?.status === 'held' &&
                              lock.holdExpiresAt &&
                              lock.holdExpiresAt.toMillis() > nowMs;
                            const linkedOrder = lock?.orderCode
                              ? ordersByCode[lock.orderCode]
                              : undefined;

                            return (
                              <button
                                key={seatId}
                                type="button"
                                disabled={!linkedOrder}
                                onClick={() => {
                                  if (!linkedOrder) return;
                                  setActiveTab('orders');
                                  setStatusFilter('all');
                                  setShowtimeFilter(hallShowtimeId);
                                  setSearchQuery(linkedOrder.paymentCode);
                                }}
                                title={
                                  linkedOrder
                                    ? `${seatId} — ${linkedOrder.customerName} (${linkedOrder.paymentCode})`
                                    : `${seatId} — Boş yer`
                                }
                                className={`w-9 h-9 rounded-lg font-mono text-[10px] border transition-all ${
                                  isSold
                                    ? 'bg-[#16A34A]/25 border-[#4ADE80]/70 text-[#86EFAC] hover:scale-105 cursor-pointer'
                                    : isHeld
                                      ? 'bg-[#D97706]/25 border-[#D97706]/75 text-[#FCD34D] hover:scale-105 cursor-pointer'
                                      : 'bg-[#0D0709] border-white/15 text-[#A89C9E]/65 cursor-default'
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
              )}

              {/* TAB 4: SETTINGS & STAFF RBAC */}
              {activeTab === 'settings' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Cinema WhatsApp & Hold Settings */}
                  <form
                    onSubmit={(e) => void handleSaveSettings(e)}
                    className="lg:col-span-5 rounded-2xl bg-[#070405] border border-white/12 p-6 space-y-5"
                  >
                    <div>
                      <p className="font-mono text-[10px] tracking-[0.22em] uppercase text-[#E0485A]">
                        ÖDƏNİŞ VƏ BRON PARAMETRLƏRİ
                      </p>
                      <h2 className="mt-1 font-display text-2xl text-[#F3ECEA]">
                        WhatsApp Qəbul Nömrəsi
                      </h2>
                    </div>

                    <div>
                      <label
                        htmlFor="admin-wa-phone"
                        className="block font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-2"
                      >
                        Kassa WhatsApp Nömrəsi (Beynəlxalq format)
                      </label>
                      <input
                        id="admin-wa-phone"
                        type="text"
                        value={whatsappInput}
                        onChange={(e) => setWhatsappInput(e.target.value)}
                        placeholder="994501234567"
                        className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] font-mono text-sm text-[#F3ECEA] outline-none transition-colors"
                      />
                      <p className="mt-1.5 text-[11px] text-[#A89C9E]">
                        Müştəri «WhatsApp vasitəsilə ödəniş et» düyməsini basdıqda mesaj avtomatik bu
                        nömrəyə yönlənəcək.
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="admin-hold-mins"
                        className="block font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-2"
                      >
                        Müvəqqəti Bron Müddəti (dəqiqə: 15–20)
                      </label>
                      <input
                        id="admin-hold-mins"
                        type="number"
                        min={15}
                        max={20}
                        value={holdMinutesInput}
                        onChange={(e) => setHoldMinutesInput(Number(e.target.value))}
                        className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] font-mono text-sm text-[#F3ECEA] outline-none transition-colors"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={settingsSaving}
                      className="min-h-[44px] px-6 rounded-xl bg-[#9E1B2B] hover:bg-[#B91C2E] disabled:opacity-50 text-[#F3ECEA] text-xs font-semibold tracking-[0.18em] uppercase transition-colors cursor-pointer"
                    >
                      {settingsSaving ? 'Yadda saxlanılır...' : 'Parametrləri Yadda Saxla'}
                    </button>
                  </form>

                  {/* Gate Staff & Admin RBAC (Code + Password creation) */}
                  <div className="lg:col-span-7 rounded-2xl bg-[#070405] border border-white/12 p-6 space-y-6">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-mono text-[10px] tracking-[0.22em] uppercase text-[#E0485A]">
                          ROL VƏ İCAZƏ İDARƏETMƏSİ
                        </p>
                        <h2 className="mt-1 font-display text-2xl text-[#F3ECEA]">
                          Qapı Nəzarətçiləri və Adminlər
                        </h2>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-[#9E1B2B]/15 border border-[#9E1B2B]/40 flex items-center justify-center">
                        <Users className="w-5 h-5 text-[#E0485A]" aria-hidden="true" />
                      </div>
                    </div>

                    <form
                      onSubmit={(e) => void handleAddStaff(e)}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 border-b border-white/10 pb-5"
                    >
                      <input
                        type="text"
                        required
                        value={newStaffCode}
                        onChange={(e) => setNewStaffCode(e.target.value)}
                        placeholder="Giriş kodu (məs: nezaret1)"
                        className="sm:col-span-3 min-h-[42px] px-3 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] font-mono text-xs text-[#F3ECEA] outline-none"
                      />
                      <input
                        type="text"
                        required
                        value={newStaffName}
                        onChange={(e) => setNewStaffName(e.target.value)}
                        placeholder="Ad Soyad"
                        className="sm:col-span-3 min-h-[42px] px-3 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] text-xs text-[#F3ECEA] outline-none"
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newStaffPassword}
                        onChange={(e) => setNewStaffPassword(e.target.value)}
                        placeholder="Parol (min 6)"
                        className="sm:col-span-3 min-h-[42px] px-3 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] text-xs text-[#F3ECEA] outline-none"
                      />
                      <select
                        value={newStaffRole}
                        onChange={(e) => setNewStaffRole(e.target.value as 'gate' | 'admin')}
                        className="sm:col-span-2 min-h-[42px] px-2.5 rounded-xl bg-[#0D0709] border border-white/15 text-xs text-[#F3ECEA] outline-none"
                      >
                        <option value="gate">Nəzarətçi</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button
                        type="submit"
                        disabled={staffSaving}
                        title="Əməkdaş əlavə et"
                        className="sm:col-span-1 min-h-[42px] px-2 rounded-xl inline-flex items-center justify-center bg-[#9E1B2B] hover:bg-[#B91C2E] disabled:opacity-50 text-xs text-[#F3ECEA] transition-colors cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </form>

                    <div className="space-y-2.5">
                      {staffRoster.length === 0 ? (
                        <p className="text-xs text-[#A89C9E]">
                          Əlavə nəzarətçi və ya admin hesabı yaratmaq üçün yuxarıdakı formadan
                          istifadə edin.
                        </p>
                      ) : (
                        staffRoster.map((member) => (
                          <div
                            key={member.uid}
                            className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0D0709] border border-white/10 text-xs"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center font-mono text-[11px] font-semibold text-[#E0485A] shrink-0">
                                {member.displayName.slice(0, 2).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <p className="text-[#F3ECEA] font-medium truncate">
                                  {member.displayName}
                                  {member.uid === user?.uid && (
                                    <span className="ml-2 text-[10px] font-mono text-[#4ADE80]">
                                      (Siz)
                                    </span>
                                  )}
                                </p>
                                <p className="font-mono text-[11px] text-[#A89C9E] truncate">
                                  Giriş kodu: {member.accessCode}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              <span
                                className={`px-2.5 py-0.5 rounded-lg font-mono text-[10px] uppercase border ${
                                  member.role === 'admin'
                                    ? 'bg-[#9E1B2B]/20 border-[#E0485A]/45 text-[#F06A78]'
                                    : 'bg-white/5 border-white/15 text-[#A89C9E]'
                                }`}
                              >
                                {member.role === 'admin' ? 'Admin' : 'Nəzarətçi'}
                              </span>
                              {member.uid !== user?.uid && (
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveStaff(member)}
                                  aria-label={`${member.accessCode} sil`}
                                  className="p-1.5 rounded-lg text-[#A89C9E] hover:text-[#FCA5A5] hover:bg-[#DC2626]/15 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sub-modal: Preview Ticket QR Card & Dispatch Link */}
      <AnimatePresence>
        {previewTicket && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewTicket(null)}
            className="fixed inset-0 z-[60] bg-[#040203]/90 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.25 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-2xl bg-[#0D0709] border border-[#9E1B2B]/65 p-5 sm:p-7 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-[#E0485A] truncate">
                  QR Bilet Baxışı · {getTicketPublicUrl(previewTicket.ticketId)}
                </p>
                <button
                  type="button"
                  onClick={() => setPreviewTicket(null)}
                  aria-label="Bağla"
                  className="p-1.5 rounded-lg text-[#A89C9E] hover:text-[#F3ECEA] hover:bg-white/5 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <QrTicketCard ticket={previewTicket} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
