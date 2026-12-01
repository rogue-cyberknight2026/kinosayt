import { FormEvent, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  CheckCircle2,
  Clock,
  Eye,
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
import { auth, googleProvider, INITIAL_ADMIN_EMAIL, signInWithPopup, signOut } from '../lib/firebase';
import {
  addOrUpdateStaffMember,
  approveOrderAndIssueTicket,
  BookingSettingsDoc,
  buildCustomerTicketMessage,
  buildWhatsAppUrl,
  cancelOrderAndReleaseSeats,
  DigitalTicketDoc,
  fetchTicketById,
  formatAzeTimestamp,
  getBookingSettings,
  getTicketPublicUrl,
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

export function AdminPanelModal({ isOpen, onClose, onOpenGate }: AdminPanelModalProps) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [role, setRole] = useState<'admin' | 'gate' | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [orders, setOrders] = useState<TicketOrderDoc[]>([]);
  const [seatLocks, setSeatLocks] = useState<SeatLockDoc[]>([]);
  const [tickets, setTickets] = useState<DigitalTicketDoc[]>([]);
  const [staffRoster, setStaffRoster] = useState<StaffMemberDoc[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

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

  // Add staff form
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<'gate' | 'admin'>('gate');
  const [staffSaving, setStaffSaving] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u && u.emailVerified) {
        const resolved = await resolveUserRole(u.email);
        setRole(resolved);
      } else {
        setRole(null);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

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
      if (e.key === 'Escape') {
        if (previewTicket) {
          setPreviewTicket(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, previewTicket]);

  const kpis = useMemo(() => {
    const soldSeats = seatLocks.filter((s) => s.status === 'sold').length;
    const activeHeldSeats = seatLocks.filter(
      (s) => s.status === 'held' && s.holdExpiresAt && s.holdExpiresAt.toMillis() > nowMs
    ).length;
    const totalRevenueAzn = orders
      .filter((o) => o.status === 'approved')
      .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const pendingCount = orders.filter((o) => o.status === 'pending').length;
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

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Admin login error:', err);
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
      await addOrUpdateStaffMember(newStaffEmail, newStaffName, newStaffRole);
      setNewStaffEmail('');
      setNewStaffName('');
      setActionFeedback({ type: 'ok', text: 'Əməkdaş siyahıya əlavə edildi.' });
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Əməkdaş əlavə edilərkən xəta baş verdi.',
      });
    } finally {
      setStaffSaving(false);
    }
  };

  const handleRemoveStaff = async (email: string) => {
    setActionFeedback(null);
    try {
      await removeStaffMember(email);
      setActionFeedback({ type: 'ok', text: `${email} siyahıdan silindi.` });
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
      role="dialog"
      aria-modal="true"
      aria-label="Admin İdarəetmə Paneli"
      className="fixed inset-0 z-50 bg-[#040608]/95 backdrop-blur-md overflow-y-auto p-4 sm:p-8"
    >
      <div className="max-w-6xl mx-auto bg-[#090E13] border border-[#15516E]/60 p-6 sm:p-9 space-y-7">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="font-mono text-[10px] tracking-[0.26em] uppercase text-[#D4A359]">
              UÇURUM · BİLET VƏ ÖDƏNİŞ İDARƏETMƏSİ
            </p>
            <h2 className="mt-1 font-display text-3xl text-[#F2EFE9]">Admin İdarəetmə Paneli</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {role === 'admin' && (
              <button
                type="button"
                onClick={onOpenGate}
                className="min-h-[40px] px-4 inline-flex items-center gap-2 bg-[#15516E] hover:bg-[#1C6A8F] text-xs tracking-[0.16em] uppercase text-[#F2EFE9] cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-[#E8C282]" aria-hidden="true" />
                <span>Qapı Skaneri</span>
              </button>
            )}
            {user && (
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="min-h-[40px] px-4 inline-flex items-center gap-2 border border-white/15 hover:border-[#D4A359] text-xs text-[#9CA8B3] hover:text-[#F2EFE9] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Çıxış</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Bağla"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center border border-white/15 text-[#9CA8B3] hover:text-[#F2EFE9] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Auth Gate */}
        {authLoading ? (
          <p className="text-sm text-[#9CA8B3] py-14 text-center">Yoxlanılır...</p>
        ) : !user ? (
          <div className="py-14 text-center space-y-5 max-w-md mx-auto">
            <Ticket className="w-10 h-10 text-[#D4A359] mx-auto" aria-hidden="true" />
            <h3 className="font-display text-2xl text-[#F2EFE9]">Admin Girişi Tələb Olunur</h3>
            <p className="text-sm text-[#9CA8B3]">
              Ödənişləri təsdiqləmək, gəlirləri izləmək və QR biletləri göndərmək üçün admin Google
              hesabınızla daxil olun.
            </p>
            <button
              type="button"
              onClick={() => void handleLogin()}
              className="min-h-[46px] px-7 inline-flex items-center gap-2.5 bg-[#15516E] hover:bg-[#1C6A8F] text-[#F2EFE9] text-xs tracking-[0.2em] uppercase cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Google ilə Daxil Ol</span>
            </button>
          </div>
        ) : role !== 'admin' ? (
          <div className="py-14 text-center space-y-4 max-w-md mx-auto">
            <ShieldAlert className="w-10 h-10 text-[#DC2626] mx-auto" aria-hidden="true" />
            <h3 className="font-display text-2xl text-[#F2EFE9]">Admin İcazəsi Yoxdur</h3>
            <p className="text-sm text-[#9CA8B3]">
              «{user.email}» hesabı admin səlahiyyətinə malik deyil. Yalnız təsdiqlənmiş admin
              hesabı daxil ola bilər.
            </p>
          </div>
        ) : (
          <div className="space-y-7">
            {/* 4 Real-time KPI Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#050709] border border-white/10 p-5">
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#9CA8B3]">
                  Ümumi Bilet Sayı
                </p>
                <p className="mt-2 font-display text-3xl sm:text-4xl text-[#F2EFE9] tabular-nums">
                  {kpis.totalCapacity}
                </p>
                <p className="mt-1 text-[11px] text-[#9CA8B3]/75">
                  {filmConfig.premiere.showtimes.length} seans × 60 yer
                </p>
              </div>

              <div className="bg-[#050709] border border-[#16A34A]/35 p-5">
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#4ADE80]">
                  Satılan Biletlər
                </p>
                <p className="mt-2 font-display text-3xl sm:text-4xl text-[#F2EFE9] tabular-nums">
                  {kpis.soldSeats}
                </p>
                <p className="mt-1 text-[11px] text-[#9CA8B3]/75">
                  Doluluq: {Math.round((kpis.soldSeats / kpis.totalCapacity) * 100)}%
                </p>
              </div>

              <div className="bg-[#050709] border border-[#D4A359]/35 p-5">
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#D4A359]">
                  Müvəqqəti Bron
                </p>
                <p className="mt-2 font-display text-3xl sm:text-4xl text-[#F2EFE9] tabular-nums">
                  {kpis.activeHeldSeats}
                </p>
                <p className="mt-1 text-[11px] text-[#9CA8B3]/75">
                  {kpis.pendingCount} gözləyən sifariş
                </p>
              </div>

              <div className="bg-[#050709] border border-[#15516E]/60 p-5">
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#67B7DC]">
                  Ümumi Gəlir
                </p>
                <p className="mt-2 font-display text-3xl sm:text-4xl text-[#E8C282] tabular-nums">
                  {kpis.totalRevenueAzn} <span className="text-lg">AZN</span>
                </p>
                <p className="mt-1 text-[11px] text-[#9CA8B3]/75">Təsdiqlənmiş ödənişlər</p>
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
                      ? 'bg-[#15516E] border-[#2D7DA1] text-[#F2EFE9]'
                      : 'bg-[#050709] border-white/10 text-[#9CA8B3] hover:text-[#F2EFE9]'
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
                      ? 'bg-[#15516E] border-[#2D7DA1] text-[#F2EFE9]'
                      : 'bg-[#050709] border-white/10 text-[#9CA8B3] hover:text-[#F2EFE9]'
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
                      ? 'bg-[#15516E] border-[#2D7DA1] text-[#F2EFE9]'
                      : 'bg-[#050709] border-white/10 text-[#9CA8B3] hover:text-[#F2EFE9]'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Parametrlər və Nəzarətçilər</span>
                </button>
              </div>

              {activeTab !== 'settings' && (
                <div className="relative w-full sm:w-80">
                  <Search
                    className="w-4 h-4 text-[#9CA8B3] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ödəniş kodu, Ad Soyad, telefon..."
                    className="w-full min-h-[40px] pl-9 pr-3 bg-[#050709] border border-white/15 focus:border-[#15516E] text-xs text-[#F2EFE9] outline-none"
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
                          ? 'border-[#D4A359] text-[#E8C282] bg-[#D4A359]/10'
                          : 'border-white/10 text-[#9CA8B3] hover:text-[#F2EFE9]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="bg-[#050709] border border-white/10 p-10 text-center text-sm text-[#9CA8B3]">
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
                          className="bg-[#050709] border border-white/12 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                        >
                          <div className="space-y-2 flex-1">
                            <div className="flex flex-wrap items-center gap-3">
                              <span className="font-mono text-sm font-semibold text-[#E8C282] tabular-nums">
                                {order.paymentCode}
                              </span>

                              {isPending && (
                                <span
                                  className={`inline-flex items-center gap-1.5 font-mono text-[11px] px-2.5 py-0.5 border ${
                                    holdMsLeft > 0
                                      ? 'border-[#D4A359]/50 text-[#E8C282] bg-[#D4A359]/10'
                                      : 'border-[#DC2626]/50 text-[#FCA5A5] bg-[#DC2626]/10'
                                  }`}
                                >
                                  <Clock className="w-3 h-3" aria-hidden="true" />
                                  {holdMsLeft > 0
                                    ? `Bron qalır: ${formatCountdownMs(holdMsLeft)}`
                                    : 'Bron vaxtı bitib'}
                                </span>
                              )}

                              {isApproved && (
                                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] px-2.5 py-0.5 border border-[#16A34A]/50 text-[#4ADE80] bg-[#16A34A]/10">
                                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                  Təsdiqlənib · {order.ticketId}
                                </span>
                              )}

                              {order.status === 'cancelled' && (
                                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] px-2.5 py-0.5 border border-white/15 text-[#9CA8B3]">
                                  <XCircle className="w-3 h-3" aria-hidden="true" />
                                  Ləğv edilib
                                </span>
                              )}

                              <span className="font-mono text-xs text-[#9CA8B3]">
                                {formatAzeTimestamp(order.createdAt)}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs pt-1">
                              <div>
                                <p className="text-[10px] uppercase tracking-[0.18em] text-[#9CA8B3]">
                                  Müştəri
                                </p>
                                <p className="mt-0.5 text-[#F2EFE9] font-medium">
                                  {order.customerName}
                                </p>
                              </div>
                              <div>
                                <p className="text-[10px] uppercase tracking-[0.18em] text-[#9CA8B3]">
                                  Əlaqə
                                </p>
                                <p className="mt-0.5 font-mono text-[#F2EFE9]">
                                  {order.customerPhone}
                                </p>
                                {order.customerEmail && (
                                  <p className="text-[11px] text-[#9CA8B3] truncate">
                                    {order.customerEmail}
                                  </p>
                                )}
                              </div>
                              <div>
                                <p className="text-[10px] uppercase tracking-[0.18em] text-[#9CA8B3]">
                                  Seans və Yerlər
                                </p>
                                <p className="mt-0.5 text-[#F2EFE9]">{order.showtimeLabel}</p>
                                <p className="font-mono text-[#E8C282]">
                                  {order.seats.join(', ')} ({order.tierName})
                                </p>
                              </div>
                              <div>
                                <p className="text-[10px] uppercase tracking-[0.18em] text-[#9CA8B3]">
                                  Məbləğ
                                </p>
                                <p className="mt-0.5 font-mono text-base text-[#F2EFE9] tabular-nums">
                                  {order.totalAmount} AZN
                                </p>
                              </div>
                            </div>
                          </div>

                          {/* Order Actions */}
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {isPending && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleApproveOrder(order)}
                                  className="min-h-[40px] px-4 inline-flex items-center gap-2 bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-50 text-[#050709] text-xs font-semibold tracking-[0.14em] uppercase cursor-pointer"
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
                                  className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 border border-[#15516E] hover:bg-[#15516E]/25 text-xs text-[#F2EFE9] cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#E8C282]" aria-hidden="true" />
                                  <span>QR Bileti Gör</span>
                                </button>

                                {waDispatchUrl && (
                                  <a
                                    href={waDispatchUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 bg-[#15803D] hover:bg-[#16A34A] text-xs font-medium text-[#F2EFE9]"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>WhatsApp ilə Göndər</span>
                                  </a>
                                )}

                                {mailtoHref && (
                                  <a
                                    href={mailtoHref}
                                    className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 border border-white/15 hover:border-[#D4A359] text-xs text-[#F2EFE9]"
                                  >
                                    <Mail className="w-3.5 h-3.5 text-[#D4A359]" aria-hidden="true" />
                                    <span>E-poçt ilə Göndər</span>
                                  </a>
                                )}

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleCancelOrder(order)}
                                  title="Bileti ləğv et və yerləri boşalt"
                                  className="min-h-[40px] px-3 inline-flex items-center gap-1 border border-white/15 hover:border-[#DC2626] text-xs text-[#9CA8B3] hover:text-[#FCA5A5] cursor-pointer"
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
              <div className="bg-[#050709] border border-white/10 p-5 overflow-x-auto">
                {filteredTickets.length === 0 ? (
                  <p className="text-sm text-[#9CA8B3] py-8 text-center">
                    Hələ təsdiqlənmiş QR bilet yoxdur.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 text-[10px] tracking-[0.18em] uppercase text-[#9CA8B3]">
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
                        <tr key={t.ticketId} className="border-b border-white/6 text-[#F2EFE9]">
                          <td className="py-3 pr-4 font-mono text-[#E8C282] tabular-nums">
                            {t.ticketId}
                          </td>
                          <td className="py-3 pr-4 font-mono text-[#9CA8B3]">{t.orderCode}</td>
                          <td className="py-3 pr-4 font-medium">{t.holderName}</td>
                          <td className="py-3 pr-4">
                            <div>{t.showtimeLabel}</div>
                            <div className="font-mono text-[#E8C282]">{t.seats.join(', ')}</div>
                          </td>
                          <td className="py-3 pr-4">
                            {t.status === 'valid' && (
                              <span className="text-[#4ADE80] font-mono">İstifadəsiz</span>
                            )}
                            {t.status === 'used' && (
                              <span className="text-[#D4A359] font-mono">İstifadə olunub</span>
                            )}
                            {t.status === 'cancelled' && (
                              <span className="text-[#FCA5A5] font-mono">Ləğv edilib</span>
                            )}
                          </td>
                          <td className="py-3 pr-4 font-mono text-[#9CA8B3] tabular-nums">
                            {t.checkedInAt ? formatAzeTimestamp(t.checkedInAt) : '—'}
                          </td>
                          <td className="py-3">
                            <button
                              type="button"
                              onClick={() => setPreviewTicket(t)}
                              className="px-3 py-1.5 border border-[#15516E] hover:bg-[#15516E]/30 text-[11px] uppercase tracking-[0.14em] text-[#F2EFE9] cursor-pointer"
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
                  className="lg:col-span-5 bg-[#050709] border border-white/12 p-6 space-y-5"
                >
                  <div>
                    <p className="text-[10px] tracking-[0.22em] uppercase text-[#D4A359]">
                      ÖDƏNİŞ VƏ BRON PARAMETRLƏRİ
                    </p>
                    <h3 className="mt-1 font-display text-2xl text-[#F2EFE9]">
                      WhatsApp Qəbul Nömrəsi
                    </h3>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-wa-phone"
                      className="block text-[10px] tracking-[0.2em] uppercase text-[#9CA8B3] mb-2"
                    >
                      Kassa WhatsApp Nömrəsi (Beynəlxalq format)
                    </label>
                    <input
                      id="admin-wa-phone"
                      type="text"
                      value={whatsappInput}
                      onChange={(e) => setWhatsappInput(e.target.value)}
                      placeholder="994501234567"
                      className="w-full min-h-[42px] px-3.5 bg-[#090E13] border border-white/15 focus:border-[#15516E] font-mono text-sm text-[#F2EFE9] outline-none"
                    />
                    <p className="mt-1.5 text-[11px] text-[#9CA8B3]">
                      Müştəri «WhatsApp vasitəsilə ödəniş et» düyməsini basdıqda mesaj avtomatik bu
                      nömrəyə yönlənəcək.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-hold-mins"
                      className="block text-[10px] tracking-[0.2em] uppercase text-[#9CA8B3] mb-2"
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
                      className="w-full min-h-[42px] px-3.5 bg-[#090E13] border border-white/15 focus:border-[#15516E] font-mono text-sm text-[#F2EFE9] outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={settingsSaving}
                    className="min-h-[44px] px-6 bg-[#D4A359] hover:bg-[#E8C282] disabled:opacity-50 text-[#050709] text-xs font-semibold tracking-[0.2em] uppercase cursor-pointer"
                  >
                    {settingsSaving ? 'Yadda saxlanılır...' : 'Parametrləri Yadda Saxla'}
                  </button>
                </form>

                {/* Gate Staff & Admin RBAC */}
                <div className="lg:col-span-7 bg-[#050709] border border-white/12 p-6 space-y-6">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] tracking-[0.22em] uppercase text-[#D4A359]">
                        ROL VƏ İCAZƏ İDARƏETMƏSİ
                      </p>
                      <h3 className="mt-1 font-display text-2xl text-[#F2EFE9]">
                        Qapı Nəzarətçiləri və Adminlər
                      </h3>
                    </div>
                    <Users className="w-6 h-6 text-[#15516E]" aria-hidden="true" />
                  </div>

                  <form
                    onSubmit={(e) => void handleAddStaff(e)}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-3 border-b border-white/10 pb-5"
                  >
                    <input
                      type="email"
                      value={newStaffEmail}
                      onChange={(e) => setNewStaffEmail(e.target.value)}
                      placeholder="Google e-poçt ünvanı"
                      className="sm:col-span-5 min-h-[42px] px-3 bg-[#090E13] border border-white/15 text-xs text-[#F2EFE9] outline-none"
                    />
                    <input
                      type="text"
                      value={newStaffName}
                      onChange={(e) => setNewStaffName(e.target.value)}
                      placeholder="Ad Soyad"
                      className="sm:col-span-3 min-h-[42px] px-3 bg-[#090E13] border border-white/15 text-xs text-[#F2EFE9] outline-none"
                    />
                    <select
                      value={newStaffRole}
                      onChange={(e) => setNewStaffRole(e.target.value as 'gate' | 'admin')}
                      className="sm:col-span-2 min-h-[42px] px-2.5 bg-[#090E13] border border-white/15 text-xs text-[#F2EFE9] outline-none"
                    >
                      <option value="gate">Nəzarətçi</option>
                      <option value="admin">Admin</option>
                    </select>
                    <button
                      type="submit"
                      disabled={staffSaving}
                      className="sm:col-span-2 min-h-[42px] px-3 inline-flex items-center justify-center gap-1.5 bg-[#15516E] hover:bg-[#1C6A8F] text-xs uppercase tracking-[0.12em] text-[#F2EFE9] cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Əlavə</span>
                    </button>
                  </form>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3 p-3 bg-[#090E13] border border-[#D4A359]/30 text-xs">
                      <div>
                        <p className="text-[#F2EFE9] font-medium">Baş Admin (Sistem)</p>
                        <p className="font-mono text-[11px] text-[#9CA8B3]">
                          {INITIAL_ADMIN_EMAIL}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] uppercase text-[#E8C282]">Admin</span>
                    </div>

                    {staffRoster.map((member) => (
                      <div
                        key={member.email}
                        className="flex items-center justify-between gap-3 p-3 bg-[#090E13] border border-white/10 text-xs"
                      >
                        <div>
                          <p className="text-[#F2EFE9] font-medium">{member.displayName}</p>
                          <p className="font-mono text-[11px] text-[#9CA8B3]">{member.email}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-[11px] uppercase text-[#67B7DC]">
                            {member.role === 'admin' ? 'Admin' : 'Nəzarətçi'}
                          </span>
                          {member.email.toLowerCase() !== INITIAL_ADMIN_EMAIL.toLowerCase() && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveStaff(member.email)}
                              aria-label={`${member.email} sil`}
                              className="p-1.5 text-[#9CA8B3] hover:text-[#FCA5A5] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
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
          className="fixed inset-0 z-[60] bg-[#040608]/90 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-[#090E13] border border-[#D4A359]/50 p-5 sm:p-7 space-y-4"
          >
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-[#D4A359]">
                QR Bilet Baxışı · {getTicketPublicUrl(previewTicket.ticketId)}
              </p>
              <button
                type="button"
                onClick={() => setPreviewTicket(null)}
                aria-label="Bağla"
                className="p-1.5 text-[#9CA8B3] hover:text-[#F2EFE9] cursor-pointer"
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
