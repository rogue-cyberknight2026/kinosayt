import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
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
import { filmConfig } from '../config/filmConfig';
import { QrTicketCard } from './QrTicketCard';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenGate: () => void;
  standalone?: boolean;
}

type AdminTab = 'orders' | 'tickets' | 'settings';
type OrderFilter = 'all' | 'pending' | 'approved' | 'cancelled';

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
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoExpiringRef = useRef<Set<string>>(new Set());

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderFilter>('all');
  const [busyOrderCode, setBusyOrderCode] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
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
        !autoExpiringRef.current.has(o.paymentCode)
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
      (s) => s.status === 'held' && s.holdExpiresAt && s.holdExpiresAt.toMillis() > nowMs
    ).length;
    const totalRevenueAzn = orders
      .filter((o) => o.status === 'approved')
      .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const pendingCount = orders.filter(
      (o) => o.status === 'pending' && (!o.holdExpiresAt || o.holdExpiresAt.toMillis() > nowMs)
    ).length;
    return {
      totalCapacity: TOTAL_HALL_CAPACITY,
      soldSeats,
      activeHeldSeats,
      totalRevenueAzn,
      pendingCount,
    };
  }, [seatLocks, orders, nowMs]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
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
  }, [orders, searchQuery, statusFilter]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tickets;
    return tickets.filter(
      (t) =>
        t.ticketId.toLowerCase().includes(q) ||
        t.orderCode.toLowerCase().includes(q) ||
        t.holderName.toLowerCase().includes(q) ||
        t.seats.join(',').toLowerCase().includes(q)
    );
  }, [tickets, searchQuery]);

  const ticketsById = useMemo(() => {
    const map: Record<string, DigitalTicketDoc> = {};
    tickets.forEach((t) => {
      map[t.ticketId] = t;
    });
    return map;
  }, [tickets]);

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
          ? 'min-h-screen bg-[#060405] text-[#F3ECEA] p-4 sm:p-8'
          : 'fixed inset-0 z-50 bg-[#040203]/95 backdrop-blur-md overflow-y-auto p-4 sm:p-8'
      }
    >
      <div className="max-w-6xl mx-auto bg-[#0D0709] border border-[#9E1B2B]/65 p-6 sm:p-9 space-y-7">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="font-mono text-[10px] tracking-[0.26em] uppercase text-[#E0485A]">
              UÇURUM · BİLET VƏ ÖDƏNİŞ İDARƏETMƏSİ
            </p>
            <h1 className="mt-1 font-display text-3xl text-[#F3ECEA]">Admin İdarəetmə Paneli</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {role === 'admin' && (
              <button
                type="button"
                onClick={onOpenGate}
                className="min-h-[40px] px-4 inline-flex items-center gap-2 bg-[#9E1B2B] hover:bg-[#B91C2E] text-xs tracking-[0.16em] uppercase text-[#F3ECEA] cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-[#F3ECEA]" aria-hidden="true" />
                <span>Nəzarət Skaneri</span>
              </button>
            )}
            {user && (
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="min-h-[40px] px-4 inline-flex items-center gap-2 border border-white/15 hover:border-[#E0485A] text-xs text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Çıxış {staffProfileName ? `(${staffProfileName})` : ''}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 inline-flex items-center gap-2 border border-white/15 text-xs text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sayta Qayıt</span>
            </button>
          </div>
        </div>

        {/* Auth Gate: Code + Password */}
        {authLoading ? (
          <p className="text-sm text-[#A89C9E] py-14 text-center">Yoxlanılır...</p>
        ) : !user ? (
          <div className="py-8 max-w-md mx-auto space-y-6">
            <div className="text-center space-y-2">
              <KeyRound className="w-10 h-10 text-[#E0485A] mx-auto" aria-hidden="true" />
              <h2 className="font-display text-2xl text-[#F3ECEA]">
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
              <div className="grid grid-cols-2 border border-white/15">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('setup');
                    setLoginError('');
                  }}
                  className={`py-2.5 text-xs tracking-[0.16em] uppercase cursor-pointer ${
                    authMode === 'setup'
                      ? 'bg-[#9E1B2B] text-[#F3ECEA]'
                      : 'bg-[#060405] text-[#A89C9E]'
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
                  className={`py-2.5 text-xs tracking-[0.16em] uppercase cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-[#9E1B2B] text-[#F3ECEA]'
                      : 'bg-[#060405] text-[#A89C9E]'
                  }`}
                >
                  Mövcud Giriş
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => void handleAuthSubmit(e)}
              className="bg-[#060405] border border-white/12 p-6 space-y-4"
            >
              {authMode === 'setup' && !bootstrapClaimed && (
                <div>
                  <label
                    htmlFor="admin-setup-name"
                    className="block text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-1.5"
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
                    className="w-full min-h-[44px] px-3.5 bg-[#0D0709] border border-white/15 focus:border-[#B91C2E] text-sm text-[#F3ECEA] outline-none"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-login-code"
                  className="block text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-1.5"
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
                  className="w-full min-h-[44px] px-3.5 bg-[#0D0709] border border-white/15 focus:border-[#B91C2E] font-mono text-sm text-[#F3ECEA] outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-login-password"
                  className="block text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-1.5"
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
                    className="w-full min-h-[44px] pl-3.5 pr-11 bg-[#0D0709] border border-white/15 focus:border-[#B91C2E] text-sm text-[#F3ECEA] outline-none"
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
                <p className="text-xs text-[#FCA5A5] leading-relaxed bg-[#230B0E] border border-[#DC2626]/40 p-3">
                  {loginError}
                </p>
              )}

              <button
                type="submit"
                disabled={loginBusy}
                className="w-full min-h-[46px] px-6 inline-flex items-center justify-center gap-2.5 bg-[#9E1B2B] hover:bg-[#B91C2E] disabled:opacity-60 text-[#F3ECEA] text-xs tracking-[0.2em] uppercase cursor-pointer"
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
          </div>
        ) : role !== 'admin' ? (
          <div className="py-14 text-center space-y-4 max-w-md mx-auto">
            <ShieldAlert className="w-10 h-10 text-[#DC2626] mx-auto" aria-hidden="true" />
            <h2 className="font-display text-2xl text-[#F3ECEA]">Admin İcazəsi Yoxdur</h2>
            <p className="text-sm text-[#A89C9E]">
              Bu hesab admin səlahiyyətinə malik deyil. Çıxış edib admin kodu və parolu ilə daxil
              olun.
            </p>
          </div>
        ) : (
          <div className="space-y-7">
            {/* 4 Real-time KPI Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#060405] border border-white/10 p-5">
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#A89C9E]">
                  Ümumi Bilet Sayı
                </p>
                <p className="mt-2 font-display text-3xl sm:text-4xl text-[#F3ECEA] tabular-nums">
                  {kpis.totalCapacity}
                </p>
                <p className="mt-1 text-[11px] text-[#A89C9E]/75">
                  {filmConfig.premiere.showtimes.length} seans × 60 yer
                </p>
              </div>

              <div className="bg-[#060405] border border-[#16A34A]/35 p-5">
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#4ADE80]">
                  Satılan Biletlər
                </p>
                <p className="mt-2 font-display text-3xl sm:text-4xl text-[#F3ECEA] tabular-nums">
                  {kpis.soldSeats}
                </p>
                <p className="mt-1 text-[11px] text-[#A89C9E]/75">
                  Doluluq: {Math.round((kpis.soldSeats / kpis.totalCapacity) * 100)}%
                </p>
              </div>

              <div className="bg-[#060405] border border-[#D97706]/40 p-5">
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#FBBF24]">
                  Müvəqqəti Bron
                </p>
                <p className="mt-2 font-display text-3xl sm:text-4xl text-[#F3ECEA] tabular-nums">
                  {kpis.activeHeldSeats}
                </p>
                <p className="mt-1 text-[11px] text-[#A89C9E]/75">
                  {kpis.pendingCount} gözləyən sifariş
                </p>
              </div>

              <div className="bg-[#060405] border border-[#9E1B2B]/65 p-5">
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#E0485A]">
                  Ümumi Gəlir
                </p>
                <p className="mt-2 font-display text-3xl sm:text-4xl text-[#F06A78] tabular-nums">
                  {kpis.totalRevenueAzn} <span className="text-lg">AZN</span>
                </p>
                <p className="mt-1 text-[11px] text-[#A89C9E]/75">Təsdiqlənmiş ödənişlər</p>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className={`min-h-[40px] px-4 inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase border transition-colors cursor-pointer ${
                    activeTab === 'orders'
                      ? 'bg-[#9E1B2B] border-[#E0485A] text-[#F3ECEA]'
                      : 'bg-[#060405] border-white/10 text-[#A89C9E] hover:text-[#F3ECEA]'
                  }`}
                >
                  <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sifarişlər ({orders.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('tickets')}
                  className={`min-h-[40px] px-4 inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase border transition-colors cursor-pointer ${
                    activeTab === 'tickets'
                      ? 'bg-[#9E1B2B] border-[#E0485A] text-[#F3ECEA]'
                      : 'bg-[#060405] border-white/10 text-[#A89C9E] hover:text-[#F3ECEA]'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>QR Biletlər ({tickets.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className={`min-h-[40px] px-4 inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase border transition-colors cursor-pointer ${
                    activeTab === 'settings'
                      ? 'bg-[#9E1B2B] border-[#E0485A] text-[#F3ECEA]'
                      : 'bg-[#060405] border-white/10 text-[#A89C9E] hover:text-[#F3ECEA]'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Parametrlər və Nəzarətçilər</span>
                </button>
              </div>

              {activeTab !== 'settings' && (
                <div className="relative w-full sm:w-80">
                  <Search
                    className="w-4 h-4 text-[#A89C9E] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ödəniş kodu, Ad Soyad, telefon..."
                    className="w-full min-h-[40px] pl-9 pr-3 bg-[#060405] border border-white/15 focus:border-[#B91C2E] text-xs text-[#F3ECEA] outline-none"
                  />
                </div>
              )}
            </div>

            {actionFeedback && (
              <div
                className={`p-4 border text-xs flex items-center justify-between gap-4 ${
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
              </div>
            )}

            {/* TAB 1: ORDERS */}
            {activeTab === 'orders' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'all', label: 'Hamısı' },
                      { id: 'pending', label: 'Ödəniş Gözləyir' },
                      { id: 'approved', label: 'Təsdiqlənib' },
                      { id: 'cancelled', label: 'Ləğv edilib' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStatusFilter(f.id)}
                      className={`px-3 py-1.5 text-[11px] tracking-[0.14em] uppercase border cursor-pointer ${
                        statusFilter === f.id
                          ? 'border-[#E0485A] text-[#F06A78] bg-[#9E1B2B]/20'
                          : 'border-white/10 text-[#A89C9E] hover:text-[#F3ECEA]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="bg-[#060405] border border-white/10 p-10 text-center text-sm text-[#A89C9E]">
                    Axtarışa uyğun sifariş tapılmadı.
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
                      const waDispatchUrl =
                        order.ticketId &&
                        buildWhatsAppUrl(
                          order.customerPhone,
                          buildCustomerTicketMessage(order, order.ticketId)
                        );
                      const mailtoSubject = encodeURIComponent(
                        `«UÇURUM» Film Bileti — ${order.ticketId}`
                      );
                      const mailtoBody = encodeURIComponent(
                        order.ticketId ? buildCustomerTicketMessage(order, order.ticketId) : ''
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
                          className="bg-[#060405] border border-white/12 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                        >
                          <div className="space-y-2 flex-1">
                            <div className="flex flex-wrap items-center gap-3">
                              <span className="font-mono text-sm font-semibold text-[#F06A78] tabular-nums">
                                {order.paymentCode}
                              </span>

                              {isPending && (
                                <span
                                  className={`inline-flex items-center gap-1.5 font-mono text-[11px] px-2.5 py-0.5 border ${
                                    holdMsLeft > 0
                                      ? 'border-[#D97706]/55 text-[#FCD34D] bg-[#D97706]/10'
                                      : 'border-[#DC2626]/50 text-[#FCA5A5] bg-[#DC2626]/10'
                                  }`}
                                >
                                  <Clock className="w-3 h-3" aria-hidden="true" />
                                  {holdMsLeft > 0
                                    ? `Bron qalır: ${formatCountdownMs(holdMsLeft)}`
                                    : 'Bron vaxtı bitib · Ləğv edilir...'}
                                </span>
                              )}

                              {isApproved && (
                                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] px-2.5 py-0.5 border border-[#16A34A]/50 text-[#4ADE80] bg-[#16A34A]/10">
                                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                  Təsdiqlənib · {order.ticketId}
                                </span>
                              )}

                              {order.status === 'cancelled' && (
                                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] px-2.5 py-0.5 border border-[#DC2626]/35 text-[#FCA5A5]/90 bg-[#DC2626]/10">
                                  <XCircle className="w-3 h-3" aria-hidden="true" />
                                  {!order.ticketId &&
                                  order.holdExpiresAt &&
                                  order.updatedAt &&
                                  order.updatedAt.toMillis() >= order.holdExpiresAt.toMillis()
                                    ? 'Ləğv edilib (Bron vaxtı bitib)'
                                    : 'Ləğv edilib'}
                                </span>
                              )}

                              <span className="font-mono text-xs text-[#A89C9E]">
                                {formatAzeTimestamp(order.createdAt)}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs pt-1">
                              <div>
                                <p className="text-[10px] uppercase tracking-[0.18em] text-[#A89C9E]">
                                  Müştəri
                                </p>
                                <p className="mt-0.5 text-[#F3ECEA] font-medium">
                                  {order.customerName}
                                </p>
                              </div>
                              <div>
                                <p className="text-[10px] uppercase tracking-[0.18em] text-[#A89C9E]">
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
                                <p className="text-[10px] uppercase tracking-[0.18em] text-[#A89C9E]">
                                  Seans və Yerlər
                                </p>
                                <p className="mt-0.5 text-[#F3ECEA]">{order.showtimeLabel}</p>
                                <p className="font-mono text-[#F06A78]">
                                  {order.seats.join(', ')} ({order.tierName})
                                </p>
                              </div>
                              <div>
                                <p className="text-[10px] uppercase tracking-[0.18em] text-[#A89C9E]">
                                  Məbləğ
                                </p>
                                <p className="mt-0.5 font-mono text-base text-[#F3ECEA] tabular-nums">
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
                                  className="min-h-[40px] px-4 inline-flex items-center gap-2 bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-50 text-[#060405] text-xs font-semibold tracking-[0.14em] uppercase cursor-pointer"
                                >
                                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                                  <span>{isBusy ? 'Yaradılır...' : 'Təsdiq et (Bilet Yarat)'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleCancelOrder(order)}
                                  className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 border border-[#DC2626]/50 hover:bg-[#DC2626]/15 text-xs text-[#FCA5A5] cursor-pointer"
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
                                  className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 border border-[#9E1B2B] hover:bg-[#9E1B2B]/25 text-xs text-[#F3ECEA] cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#F06A78]" aria-hidden="true" />
                                  <span>QR Bileti Gör</span>
                                </button>

                                {waDispatchUrl && (
                                  <a
                                    href={waDispatchUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 bg-[#15803D] hover:bg-[#16A34A] text-xs font-medium text-[#F3ECEA]"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>WhatsApp ilə Göndər</span>
                                  </a>
                                )}

                                {mailtoHref && (
                                  <a
                                    href={mailtoHref}
                                    className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 border border-white/15 hover:border-[#E0485A] text-xs text-[#F3ECEA]"
                                  >
                                    <Mail className="w-3.5 h-3.5 text-[#E0485A]" aria-hidden="true" />
                                    <span>E-poçt ilə Göndər</span>
                                  </a>
                                )}

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleCancelOrder(order)}
                                  title="Bileti ləğv et və yerləri boşalt"
                                  className="min-h-[40px] px-3 inline-flex items-center gap-1 border border-white/15 hover:border-[#DC2626] text-xs text-[#A89C9E] hover:text-[#FCA5A5] cursor-pointer"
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
              <div className="bg-[#060405] border border-white/10 p-5 overflow-x-auto">
                {filteredTickets.length === 0 ? (
                  <p className="text-sm text-[#A89C9E] py-8 text-center">
                    Hələ təsdiqlənmiş QR bilet yoxdur.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 text-[10px] tracking-[0.18em] uppercase text-[#A89C9E]">
                        <th className="py-3 pr-4">Bilet Kodu</th>
                        <th className="py-3 pr-4">Ödəniş Kodu</th>
                        <th className="py-3 pr-4">Qonaq</th>
                        <th className="py-3 pr-4">Seans & Yerlər</th>
                        <th className="py-3 pr-4">Status</th>
                        <th className="py-3 pr-4">Son Giriş Saatı</th>
                        <th className="py-3">Əməliyyat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTickets.map((t) => (
                        <tr key={t.ticketId} className="border-b border-white/6 text-[#F3ECEA]">
                          <td className="py-3 pr-4 font-mono text-[#F06A78] tabular-nums">
                            {t.ticketId}
                          </td>
                          <td className="py-3 pr-4 font-mono text-[#A89C9E]">{t.orderCode}</td>
                          <td className="py-3 pr-4 font-medium">{t.holderName}</td>
                          <td className="py-3 pr-4">
                            <div>{t.showtimeLabel}</div>
                            <div className="font-mono text-[#F06A78]">{t.seats.join(', ')}</div>
                          </td>
                          <td className="py-3 pr-4">
                            {t.status === 'valid' && (
                              <span className="text-[#4ADE80] font-mono">İstifadəsiz</span>
                            )}
                            {t.status === 'used' && (
                              <span className="text-[#FBBF24] font-mono">İstifadə olunub</span>
                            )}
                            {t.status === 'cancelled' && (
                              <span className="text-[#FCA5A5] font-mono">Ləğv edilib</span>
                            )}
                          </td>
                          <td className="py-3 pr-4 font-mono text-[#A89C9E] tabular-nums">
                            {t.checkedInAt ? formatAzeTimestamp(t.checkedInAt) : '—'}
                          </td>
                          <td className="py-3">
                            <button
                              type="button"
                              onClick={() => setPreviewTicket(t)}
                              className="px-3 py-1.5 border border-[#9E1B2B] hover:bg-[#9E1B2B]/30 text-[11px] uppercase tracking-[0.14em] text-[#F3ECEA] cursor-pointer"
                            >
                              QR Aç
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* TAB 3: SETTINGS & STAFF RBAC */}
            {activeTab === 'settings' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Cinema WhatsApp & Hold Settings */}
                <form
                  onSubmit={(e) => void handleSaveSettings(e)}
                  className="lg:col-span-5 bg-[#060405] border border-white/12 p-6 space-y-5"
                >
                  <div>
                    <p className="text-[10px] tracking-[0.22em] uppercase text-[#E0485A]">
                      ÖDƏNİŞ VƏ BRON PARAMETRLƏRİ
                    </p>
                    <h2 className="mt-1 font-display text-2xl text-[#F3ECEA]">
                      WhatsApp Qəbul Nömrəsi
                    </h2>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-wa-phone"
                      className="block text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-2"
                    >
                      Kassa WhatsApp Nömrəsi (Beynəlxalq format)
                    </label>
                    <input
                      id="admin-wa-phone"
                      type="text"
                      value={whatsappInput}
                      onChange={(e) => setWhatsappInput(e.target.value)}
                      placeholder="994501234567"
                      className="w-full min-h-[42px] px-3.5 bg-[#0D0709] border border-white/15 focus:border-[#B91C2E] font-mono text-sm text-[#F3ECEA] outline-none"
                    />
                    <p className="mt-1.5 text-[11px] text-[#A89C9E]">
                      Müştəri «WhatsApp vasitəsilə ödəniş et» düyməsini basdıqda mesaj avtomatik bu
                      nömrəyə yönlənəcək.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-hold-mins"
                      className="block text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-2"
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
                      className="w-full min-h-[42px] px-3.5 bg-[#0D0709] border border-white/15 focus:border-[#B91C2E] font-mono text-sm text-[#F3ECEA] outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={settingsSaving}
                    className="min-h-[44px] px-6 bg-[#9E1B2B] hover:bg-[#B91C2E] disabled:opacity-50 text-[#F3ECEA] text-xs font-semibold tracking-[0.2em] uppercase cursor-pointer"
                  >
                    {settingsSaving ? 'Yadda saxlanılır...' : 'Parametrləri Yadda Saxla'}
                  </button>
                </form>

                {/* Gate Staff & Admin RBAC (Code + Password creation) */}
                <div className="lg:col-span-7 bg-[#060405] border border-white/12 p-6 space-y-6">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] tracking-[0.22em] uppercase text-[#E0485A]">
                        ROL VƏ İCAZƏ İDARƏETMƏSİ
                      </p>
                      <h2 className="mt-1 font-display text-2xl text-[#F3ECEA]">
                        Qapı Nəzarətçiləri və Adminlər
                      </h2>
                    </div>
                    <Users className="w-6 h-6 text-[#E0485A]" aria-hidden="true" />
                  </div>

                  <form
                    onSubmit={(e) => void handleAddStaff(e)}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-3 border-b border-white/10 pb-5"
                  >
                    <input
                      type="text"
                      required
                      value={newStaffCode}
                      onChange={(e) => setNewStaffCode(e.target.value)}
                      placeholder="Giriş kodu (məs: nezaret1)"
                      className="sm:col-span-3 min-h-[42px] px-3 bg-[#0D0709] border border-white/15 font-mono text-xs text-[#F3ECEA] outline-none"
                    />
                    <input
                      type="text"
                      required
                      value={newStaffName}
                      onChange={(e) => setNewStaffName(e.target.value)}
                      placeholder="Ad Soyad"
                      className="sm:col-span-3 min-h-[42px] px-3 bg-[#0D0709] border border-white/15 text-xs text-[#F3ECEA] outline-none"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newStaffPassword}
                      onChange={(e) => setNewStaffPassword(e.target.value)}
                      placeholder="Parol (min 6 simvol)"
                      className="sm:col-span-3 min-h-[42px] px-3 bg-[#0D0709] border border-white/15 text-xs text-[#F3ECEA] outline-none"
                    />
                    <select
                      value={newStaffRole}
                      onChange={(e) => setNewStaffRole(e.target.value as 'gate' | 'admin')}
                      className="sm:col-span-2 min-h-[42px] px-2 bg-[#0D0709] border border-white/15 text-xs text-[#F3ECEA] outline-none"
                    >
                      <option value="gate">Nəzarətçi</option>
                      <option value="admin">Admin</option>
                    </select>
                    <button
                      type="submit"
                      disabled={staffSaving}
                      title="Əməkdaş əlavə et"
                      className="sm:col-span-1 min-h-[42px] px-2 inline-flex items-center justify-center bg-[#9E1B2B] hover:bg-[#B91C2E] disabled:opacity-50 text-xs text-[#F3ECEA] cursor-pointer"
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
                          className="flex items-center justify-between gap-3 p-3 bg-[#0D0709] border border-white/10 text-xs"
                        >
                          <div>
                            <p className="text-[#F3ECEA] font-medium">{member.displayName}</p>
                            <p className="font-mono text-[11px] text-[#A89C9E]">
                              Giriş kodu: {member.accessCode}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-[11px] uppercase text-[#F06A78]">
                              {member.role === 'admin' ? 'Admin' : 'Nəzarətçi'}
                            </span>
                            {member.uid !== user?.uid && (
                              <button
                                type="button"
                                onClick={() => void handleRemoveStaff(member)}
                                aria-label={`${member.accessCode} sil`}
                                className="p-1.5 text-[#A89C9E] hover:text-[#FCA5A5] cursor-pointer"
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

      {/* Sub-modal: Preview Ticket QR Card & Dispatch Link */}
      {previewTicket && (
        <div
          onClick={() => setPreviewTicket(null)}
          className="fixed inset-0 z-[60] bg-[#040203]/90 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-[#0D0709] border border-[#9E1B2B]/65 p-5 sm:p-7 space-y-4"
          >
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-[#E0485A] truncate">
                QR Bilet Baxışı · {getTicketPublicUrl(previewTicket.ticketId)}
              </p>
              <button
                type="button"
                onClick={() => setPreviewTicket(null)}
                aria-label="Bağla"
                className="p-1.5 text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <QrTicketCard ticket={previewTicket} />
          </div>
        </div>
      )}
    </div>
  );
}
