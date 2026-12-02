import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { type User } from 'firebase/auth';
import { filmConfig } from '../config/filmConfig';
import {
  createStaffAuthAccount,
  db,
  handleFirestoreError,
  INITIAL_ADMIN_EMAIL,
  OperationType,
  registerPrimaryAuthUser,
} from './firebase';

export interface SeatLockDoc {
  showtimeId: string;
  seatId: string;
  status: 'held' | 'sold';
  orderCode: string;
  holdExpiresAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TicketOrderDoc {
  paymentCode: string;
  showtimeId: string;
  showtimeLabel: string;
  seats: string[];
  tierName: string;
  totalAmount: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  status: 'pending' | 'approved' | 'cancelled';
  ticketId: string;
  createdAt: Timestamp;
  holdExpiresAt: Timestamp;
  updatedAt: Timestamp;
}

export interface OrderStatusDoc {
  orderCode: string;
  status: 'pending' | 'approved' | 'cancelled';
  ticketId: string;
  updatedAt: Timestamp;
}

export interface DigitalTicketDoc {
  ticketId: string;
  qrToken: string;
  orderCode: string;
  showtimeId: string;
  showtimeLabel: string;
  seats: string[];
  tierName: string;
  holderName: string;
  totalAmount: number;
  status: 'valid' | 'used' | 'cancelled';
  issuedAt: Timestamp;
  checkedInAt: Timestamp | null;
  checkedInBy: string;
}

export interface StaffMemberDoc {
  uid: string;
  accessCode: string;
  displayName: string;
  role: 'admin' | 'gate';
  createdAt: Timestamp;
}

export interface BookingSettingsDoc {
  whatsappNumber: string;
  holdMinutes: number;
  updatedAt?: Timestamp;
}

export const TOTAL_HALL_CAPACITY =
  filmConfig.premiere.showtimes.length *
  filmConfig.premiere.seatRows.reduce((acc, row) => acc + row.seatsPerRow, 0);

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomChars(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return out;
}

export function generatePaymentCode(): string {
  return `UCR-${randomChars(6)}`;
}

export function generateTicketCredentials(): { ticketId: string; qrToken: string } {
  return {
    ticketId: `TKT-${randomChars(12)}`,
    qrToken: `QRT-${randomChars(14)}`,
  };
}

export function buildQrPayload(ticketId: string, qrToken: string): string {
  return `UCR|${ticketId}|${qrToken}`;
}

export function parseQrPayload(raw: string): { ticketId: string; qrToken: string | null } {
  const trimmed = raw.trim();
  if (trimmed.startsWith('UCR|')) {
    const parts = trimmed.split('|');
    return {
      ticketId: (parts[1] || '').trim().toUpperCase(),
      qrToken: (parts[2] || '').trim().toUpperCase() || null,
    };
  }
  // Support ticket link URL pasted directly
  try {
    if (trimmed.startsWith('http')) {
      const url = new URL(trimmed);
      const t = url.searchParams.get('ticket');
      if (t) return { ticketId: t.trim().toUpperCase(), qrToken: null };
    }
  } catch {
    // ignore URL parse error
  }
  return { ticketId: trimmed.toUpperCase(), qrToken: null };
}

export function getSeatPrice(seatId: string): { price: number; tierName: string } {
  const rowChar = seatId.charAt(0).toUpperCase();
  const rowDef = filmConfig.premiere.seatRows.find((r) => r.row === rowChar);
  if (!rowDef) return { price: 10, tierName: 'Əsas Zal' };
  return { price: rowDef.priceAzn, tierName: rowDef.tierName };
}

export function summarizeTierNames(seats: string[]): string {
  const unique = Array.from(new Set(seats.map((s) => getSeatPrice(s).tierName)));
  return unique.join(' + ').slice(0, 40) || 'Əsas Zal';
}

export function calculateSeatsTotal(seats: string[]): number {
  return seats.reduce((sum, s) => sum + getSeatPrice(s).price, 0);
}

export function isSeatHoldActive(lock: SeatLockDoc | undefined, nowMs = Date.now()): boolean {
  if (!lock) return false;
  if (lock.status === 'sold') return true;
  if (lock.status === 'held') {
    return lock.holdExpiresAt.toMillis() > nowMs;
  }
  return false;
}

export function formatAzeTimestamp(ts: Timestamp | null | undefined): string {
  if (!ts) return '—';
  const d = ts.toDate();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${dd}.${mm}.${yyyy} · ${hh}:${min}:${ss}`;
}

export function buildWhatsAppPaymentMessage(params: {
  paymentCode: string;
  customerName: string;
  showtimeLabel: string;
  seats: string[];
  tierName: string;
  totalAmount: number;
}): string {
  return [
    'Salam! «UÇURUM» filmi üçün bilet sifarişi:',
    `Ödəniş kodu: ${params.paymentCode}`,
    `Ad və Soyad: ${params.customerName}`,
    `Seans: ${params.showtimeLabel}`,
    `Seçilmiş yerlər: ${params.seats.join(', ')} (${params.tierName})`,
    `Məbləğ: ${params.totalAmount} AZN`,
    '',
    'Zəhmət olmasa ödəniş üçün kart göndərin.',
  ].join('\n');
}

export function sanitizePhoneForWhatsApp(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    return `994${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppUrl(phoneDigits: string, message: string): string {
  const clean = sanitizePhoneForWhatsApp(phoneDigits) || filmConfig.premiere.defaultWhatsappNumber;
  return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
}

export function getTicketPublicUrl(ticketId: string): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?ticket=${encodeURIComponent(ticketId)}`;
}

export function buildCustomerTicketMessage(order: TicketOrderDoc, ticketId: string): string {
  const ticketUrl = getTicketPublicUrl(ticketId);
  return [
    `Hörmətli ${order.customerName}, «UÇURUM» filmi üçün ödənişiniz təsdiqləndi!`,
    `Ödəniş kodu: ${order.paymentCode}`,
    `Bilet kodu: ${ticketId}`,
    `Seans: ${order.showtimeLabel}`,
    `Yerlər: ${order.seats.join(', ')}`,
    `Məbləğ: ${order.totalAmount} AZN`,
    '',
    `QR kodlu biletiniz: ${ticketUrl}`,
    'Zala daxil olarkən QR kodu nəzarətçiyə təqdim edin.',
  ].join('\n');
}

export async function getBookingSettings(): Promise<BookingSettingsDoc> {
  const path = 'settings/booking';
  try {
    const snap = await getDoc(doc(db, 'settings', 'booking'));
    if (snap.exists()) {
      const data = snap.data() as BookingSettingsDoc;
      return {
        whatsappNumber: data.whatsappNumber || filmConfig.premiere.defaultWhatsappNumber,
        holdMinutes: data.holdMinutes || filmConfig.premiere.holdMinutes,
        updatedAt: data.updatedAt,
      };
    }
  } catch {
    // fallback to defaults if not created yet
  }
  return {
    whatsappNumber: filmConfig.premiere.defaultWhatsappNumber,
    holdMinutes: filmConfig.premiere.holdMinutes,
  };
}

export async function saveBookingSettings(
  whatsappNumber: string,
  holdMinutes: number
): Promise<void> {
  const path = 'settings/booking';
  const cleanPhone = sanitizePhoneForWhatsApp(whatsappNumber);
  if (cleanPhone.length < 7 || cleanPhone.length > 20) {
    throw new Error('WhatsApp nömrəsi düzgün formatda deyil (məs: 994501234567).');
  }
  try {
    await setDoc(doc(db, 'settings', 'booking'), {
      whatsappNumber: cleanPhone,
      holdMinutes: Math.max(5, Math.min(60, Math.round(holdMinutes))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeSeatAvailability(
  showtimeId: string,
  onData: (locksBySeat: Record<string, SeatLockDoc>) => void
): Unsubscribe {
  const path = 'seatAvailability';
  const q = query(collection(db, path), where('showtimeId', '==', showtimeId));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, SeatLockDoc> = {};
      snapshot.forEach((d) => {
        const data = d.data() as SeatLockDoc;
        map[data.seatId] = data;
      });
      onData(map);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeAllSeatAvailability(
  onData: (locks: SeatLockDoc[]) => void
): Unsubscribe {
  const path = 'seatAvailability';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: SeatLockDoc[] = [];
      snapshot.forEach((d) => list.push(d.data() as SeatLockDoc));
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function createPendingOrderWithHold(params: {
  showtimeId: string;
  showtimeLabel: string;
  seats: string[];
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  holdMinutes: number;
}): Promise<{ paymentCode: string; holdExpiresAtMs: number; totalAmount: number; tierName: string }> {
  const cleanName = params.customerName.trim().slice(0, 80);
  const cleanPhone = params.customerPhone.trim().slice(0, 25);
  const cleanEmail = params.customerEmail.trim().slice(0, 100);
  const seats = Array.from(new Set(params.seats)).sort();

  if (seats.length === 0 || seats.length > 10) {
    throw new Error('Zəhmət olmasa ən azı 1, ən çoxu 10 yer seçin.');
  }
  if (cleanName.length < 2) {
    throw new Error('Zəhmət olmasa ad və soyadınızı daxil edin.');
  }
  if (cleanPhone.length < 7) {
    throw new Error('Zəhmət olmasa aktiv WhatsApp nömrənizi daxil edin.');
  }

  // Verify live server availability for every selected seat before writing
  const existingChecks = await Promise.all(
    seats.map((seatId) => getDocFromServer(doc(db, 'seatAvailability', `${params.showtimeId}_${seatId}`)))
  );

  const nowMs = Date.now();
  for (let i = 0; i < existingChecks.length; i++) {
    const snap = existingChecks[i];
    if (snap.exists()) {
      const lock = snap.data() as SeatLockDoc;
      if (lock.status === 'sold') {
        throw new Error(`${seats[i]} yeri artıq satılıb. Zəhmət olmasa başqa yer seçin.`);
      }
      if (lock.status === 'held' && lock.holdExpiresAt.toMillis() > nowMs) {
        throw new Error(`${seats[i]} yeri hazırda başqa müştəri tərəfindən müvəqqəti bron edilib.`);
      }
    }
  }

  const paymentCode = generatePaymentCode();
  const totalAmount = calculateSeatsTotal(seats);
  const tierName = summarizeTierNames(seats);
  const safeHoldMins = Math.max(15, Math.min(20, params.holdMinutes));
  const holdExpiresAtMs = nowMs + safeHoldMins * 60 * 1000;
  const holdExpiresAt = Timestamp.fromMillis(holdExpiresAtMs);

  const batch = writeBatch(db);

  batch.set(doc(db, 'orders', paymentCode), {
    paymentCode,
    showtimeId: params.showtimeId,
    showtimeLabel: params.showtimeLabel.slice(0, 80),
    seats,
    tierName,
    totalAmount,
    customerName: cleanName,
    customerPhone: cleanPhone,
    customerEmail: cleanEmail,
    status: 'pending',
    ticketId: '',
    createdAt: serverTimestamp(),
    holdExpiresAt,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'orderStatus', paymentCode), {
    orderCode: paymentCode,
    status: 'pending',
    ticketId: '',
    updatedAt: serverTimestamp(),
  });

  for (const seatId of seats) {
    batch.set(doc(db, 'seatAvailability', `${params.showtimeId}_${seatId}`), {
      showtimeId: params.showtimeId,
      seatId,
      status: 'held',
      orderCode: paymentCode,
      holdExpiresAt,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${paymentCode}`);
  }

  return { paymentCode, holdExpiresAtMs, totalAmount, tierName };
}

export function subscribeOrderStatus(
  orderCode: string,
  onData: (status: OrderStatusDoc | null) => void
): Unsubscribe {
  const path = `orderStatus/${orderCode}`;
  return onSnapshot(
    doc(db, 'orderStatus', orderCode),
    (snap) => {
      onData(snap.exists() ? (snap.data() as OrderStatusDoc) : null);
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeAllOrders(
  onData: (orders: TicketOrderDoc[]) => void
): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: TicketOrderDoc[] = [];
      snapshot.forEach((d) => list.push(d.data() as TicketOrderDoc));
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeAllTickets(
  onData: (tickets: DigitalTicketDoc[]) => void
): Unsubscribe {
  const path = 'tickets';
  const q = query(collection(db, path), orderBy('issuedAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: DigitalTicketDoc[] = [];
      snapshot.forEach((d) => list.push(d.data() as DigitalTicketDoc));
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function approveOrderAndIssueTicket(order: TicketOrderDoc): Promise<string> {
  if (order.status === 'approved' && order.ticketId) {
    return order.ticketId;
  }

  const { ticketId, qrToken } = generateTicketCredentials();
  const batch = writeBatch(db);

  batch.update(doc(db, 'orders', order.paymentCode), {
    status: 'approved',
    ticketId,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'orderStatus', order.paymentCode), {
    status: 'approved',
    ticketId,
    updatedAt: serverTimestamp(),
  });

  for (const seatId of order.seats) {
    batch.set(doc(db, 'seatAvailability', `${order.showtimeId}_${seatId}`), {
      showtimeId: order.showtimeId,
      seatId,
      status: 'sold',
      orderCode: order.paymentCode,
      holdExpiresAt: order.holdExpiresAt,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'tickets', ticketId), {
    ticketId,
    qrToken,
    orderCode: order.paymentCode,
    showtimeId: order.showtimeId,
    showtimeLabel: order.showtimeLabel,
    seats: order.seats,
    tierName: order.tierName,
    holderName: order.customerName,
    totalAmount: order.totalAmount,
    status: 'valid',
    issuedAt: serverTimestamp(),
    checkedInAt: null,
    checkedInBy: '',
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${order.paymentCode}`);
  }

  return ticketId;
}

export async function cancelOrderAndReleaseSeats(order: TicketOrderDoc): Promise<void> {
  const [seatChecks, orderStatusSnap] = await Promise.all([
    Promise.all(
      order.seats.map(async (seatId) => {
        const ref = doc(db, 'seatAvailability', `${order.showtimeId}_${seatId}`);
        const snap = await getDocFromServer(ref);
        return { ref, snap };
      })
    ),
    getDocFromServer(doc(db, 'orderStatus', order.paymentCode)),
  ]);

  const batch = writeBatch(db);

  batch.update(doc(db, 'orders', order.paymentCode), {
    status: 'cancelled',
    updatedAt: serverTimestamp(),
  });

  if (orderStatusSnap.exists()) {
    batch.update(doc(db, 'orderStatus', order.paymentCode), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(doc(db, 'orderStatus', order.paymentCode), {
      orderCode: order.paymentCode,
      status: 'cancelled',
      ticketId: order.ticketId || '',
      updatedAt: serverTimestamp(),
    });
  }

  for (const { ref, snap } of seatChecks) {
    if (snap.exists()) {
      const lock = snap.data() as SeatLockDoc;
      if (lock.orderCode === order.paymentCode) {
        batch.delete(ref);
      }
    }
  }

  if (order.ticketId) {
    batch.update(doc(db, 'tickets', order.ticketId), {
      status: 'cancelled',
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${order.paymentCode}`);
  }
}

export async function expireOrderAndReleaseSeats(order: TicketOrderDoc): Promise<void> {
  if (order.status !== 'pending') return;

  const [seatChecks, orderStatusSnap] = await Promise.all([
    Promise.all(
      order.seats.map(async (seatId) => {
        const ref = doc(db, 'seatAvailability', `${order.showtimeId}_${seatId}`);
        const snap = await getDocFromServer(ref);
        return { ref, snap };
      })
    ),
    getDocFromServer(doc(db, 'orderStatus', order.paymentCode)),
  ]);

  const batch = writeBatch(db);

  batch.update(doc(db, 'orders', order.paymentCode), {
    status: 'cancelled',
    updatedAt: serverTimestamp(),
  });

  if (orderStatusSnap.exists()) {
    batch.update(doc(db, 'orderStatus', order.paymentCode), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(doc(db, 'orderStatus', order.paymentCode), {
      orderCode: order.paymentCode,
      status: 'cancelled',
      ticketId: '',
      updatedAt: serverTimestamp(),
    });
  }

  for (const { ref, snap } of seatChecks) {
    if (snap.exists()) {
      const lock = snap.data() as SeatLockDoc;
      if (lock.orderCode === order.paymentCode) {
        batch.delete(ref);
      }
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${order.paymentCode}`);
  }
}

export async function fetchTicketById(ticketId: string): Promise<DigitalTicketDoc | null> {
  const cleanId = ticketId.trim().toUpperCase();
  if (!cleanId) return null;
  const path = `tickets/${cleanId}`;
  try {
    const snap = await getDocFromServer(doc(db, 'tickets', cleanId));
    return snap.exists() ? (snap.data() as DigitalTicketDoc) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export type GateScanResult =
  | {
      verdict: 'approved_entry';
      title: string;
      message: string;
      ticket: DigitalTicketDoc;
      checkedInTimeLabel: string;
    }
  | {
      verdict: 'already_used';
      title: string;
      message: string;
      ticket: DigitalTicketDoc;
      lastUsedTimeLabel: string;
    }
  | {
      verdict: 'invalid' | 'cancelled';
      title: string;
      message: string;
      ticket: DigitalTicketDoc | null;
    };

export async function verifyAndCheckInTicket(
  rawInput: string,
  staffDisplayName: string
): Promise<GateScanResult> {
  const { ticketId, qrToken } = parseQrPayload(rawInput);
  if (!ticketId || !/^[A-Z0-9_-]{6,40}$/.test(ticketId)) {
    return {
      verdict: 'invalid',
      title: 'SAXTA VƏ YA YANLIŞ KOD',
      message: 'Daxil edilən QR kod və ya bilet kodu sistem formatına uyğun deyil. Giriş qadağandır.',
      ticket: null,
    };
  }

  const ticketRef = doc(db, 'tickets', ticketId);
  const path = `tickets/${ticketId}`;
  const cleanStaffName = (staffDisplayName || 'Nəzarətçi').trim().slice(0, 80) || 'Nəzarətçi';

  let txResult:
    | { kind: 'missing' }
    | { kind: 'bad_signature' }
    | { kind: 'cancelled'; ticket: DigitalTicketDoc }
    | { kind: 'already_used'; ticket: DigitalTicketDoc }
    | { kind: 'checked_in'; ticket: DigitalTicketDoc };

  try {
    txResult = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ticketRef);
      if (!snap.exists()) {
        return { kind: 'missing' as const };
      }

      const ticket = snap.data() as DigitalTicketDoc;

      if (qrToken && ticket.qrToken !== qrToken) {
        return { kind: 'bad_signature' as const };
      }

      if (ticket.status === 'cancelled') {
        return { kind: 'cancelled' as const, ticket };
      }

      if (ticket.status === 'used') {
        return { kind: 'already_used' as const, ticket };
      }

      tx.update(ticketRef, {
        status: 'used',
        checkedInAt: serverTimestamp(),
        checkedInBy: cleanStaffName,
      });

      return { kind: 'checked_in' as const, ticket };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }

  if (txResult.kind === 'missing') {
    return {
      verdict: 'invalid',
      title: 'BİLET TAPILMADI — SAXTA QR',
      message: `«${ticketId}» kodlu təsdiqlənmiş bilet bazada mövcud deyil. İçəri buraxılmasın!`,
      ticket: null,
    };
  }

  if (txResult.kind === 'bad_signature') {
    return {
      verdict: 'invalid',
      title: 'SAXTA QR İMZASI',
      message: 'QR kodun təhlükəsizlik imzası etibarsızdır. Saxta bilet cəhdi — içəri buraxılmasın!',
      ticket: null,
    };
  }

  if (txResult.kind === 'cancelled') {
    return {
      verdict: 'cancelled',
      title: 'LƏĞV EDİLMİŞ BİLET',
      message: 'Bu bilet admin tərəfindən ləğv edilib. Girişə icazə verilmir.',
      ticket: txResult.ticket,
    };
  }

  if (txResult.kind === 'already_used') {
    return {
      verdict: 'already_used',
      title: 'ARTIQ İSTİFADƏ OLUNUB — BURAXILMASIN!',
      message: 'Bu QR kodla artıq zala giriş edilib. Təkrar giriş qadağandır.',
      ticket: txResult.ticket,
      lastUsedTimeLabel: formatAzeTimestamp(txResult.ticket.checkedInAt),
    };
  }

  let updatedTicket: DigitalTicketDoc = {
    ...txResult.ticket,
    status: 'used',
    checkedInAt: Timestamp.now(),
    checkedInBy: cleanStaffName,
  };

  try {
    const updatedSnap = await getDocFromServer(ticketRef);
    if (updatedSnap.exists()) {
      updatedTicket = updatedSnap.data() as DigitalTicketDoc;
    }
  } catch {
    // Non-fatal: atomic check-in transaction already succeeded on server
  }

  return {
    verdict: 'approved_entry',
    title: 'TƏSDİQLƏNDİ — İÇƏRİ KEÇƏ BİLƏR',
    message: 'Bilet etibarlıdır və ilk dəfə istifadə olunur. Qonaq zala buraxıla bilər.',
    ticket: updatedTicket,
    checkedInTimeLabel: formatAzeTimestamp(updatedTicket.checkedInAt),
  };
}

export async function isAdminBootstrapClaimed(): Promise<boolean> {
  try {
    const snap = await getDocFromServer(doc(db, 'settings', 'authBootstrap'));
    return snap.exists();
  } catch {
    return true;
  }
}

export async function claimInitialAdminAccount(params: {
  accessCode: string;
  displayName: string;
  password: string;
}): Promise<void> {
  const cleanName = params.displayName.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Zəhmət olmasa ad və soyadınızı daxil edin.');
  }

  const alreadyClaimed = await isAdminBootstrapClaimed();
  if (alreadyClaimed) {
    throw new Error('İlkin admin hesabı artıq yaradılıb. Mövcud kod və parolunuzla daxil olun.');
  }

  const { credential, accessCode } = await registerPrimaryAuthUser(
    params.accessCode,
    params.password
  );
  const uid = credential.user.uid;

  const batch = writeBatch(db);
  batch.set(doc(db, 'staff', uid), {
    uid,
    accessCode,
    displayName: cleanName,
    role: 'admin',
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'settings', 'authBootstrap'), {
    adminUid: uid,
    claimedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staff/${uid}`);
  }
}

export async function resolveUserRole(
  user: User | null
): Promise<{ role: 'admin' | 'gate' | null; displayName: string; accessCode: string }> {
  if (!user) return { role: null, displayName: '', accessCode: '' };
  if (
    user.email &&
    user.emailVerified &&
    user.email.trim().toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase()
  ) {
    return {
      role: 'admin',
      displayName: user.displayName || 'Baş Admin',
      accessCode: user.email,
    };
  }
  try {
    const snap = await getDocFromServer(doc(db, 'staff', user.uid));
    if (snap.exists()) {
      const data = snap.data() as StaffMemberDoc;
      return {
        role: data.role,
        displayName: data.displayName,
        accessCode: data.accessCode,
      };
    }
  } catch {
    return { role: null, displayName: '', accessCode: '' };
  }
  return { role: null, displayName: '', accessCode: '' };
}

export function subscribeStaffRoster(onData: (staff: StaffMemberDoc[]) => void): Unsubscribe {
  const path = 'staff';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: StaffMemberDoc[] = [];
      snapshot.forEach((d) => list.push(d.data() as StaffMemberDoc));
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function createStaffWithCredentials(params: {
  accessCode: string;
  displayName: string;
  password: string;
  role: 'admin' | 'gate';
}): Promise<void> {
  const cleanName = params.displayName.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Əməkdaşın adını daxil edin.');
  }

  const { uid, accessCode } = await createStaffAuthAccount(params.accessCode, params.password);
  const path = `staff/${uid}`;
  try {
    await setDoc(doc(db, 'staff', uid), {
      uid,
      accessCode,
      displayName: cleanName,
      role: params.role,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeStaffMember(uid: string): Promise<void> {
  const path = `staff/${uid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'staff', uid));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listOrdersOnce(): Promise<TicketOrderDoc[]> {
  const snap = await getDocs(collection(db, 'orders'));
  const list: TicketOrderDoc[] = [];
  snap.forEach((d) => list.push(d.data() as TicketOrderDoc));
  return list;
}
