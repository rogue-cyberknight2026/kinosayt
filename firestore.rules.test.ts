/**
 * Security Rules Verification Suite — UÇURUM Ticketing & Gate Access Control
 * Covers the Dirty Dozen adversarial payloads from security_spec.md.
 */

export const DIRTY_DOZEN_CASES = [
  {
    id: 1,
    name: 'Unauthenticated list on /orders (PII scraping)',
    collection: 'orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unauthenticated get on /orders/{paymentCode}',
    collection: 'orders',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Public create /orders with pre-approved status',
    collection: 'orders',
    operation: 'create',
    payload: { status: 'approved' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow field injection (isAdminApproved: true) on /orders',
    collection: 'orders',
    operation: 'create',
    payload: { isAdminApproved: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Permanent seat lock DoS (holdExpiresAt > 25m)',
    collection: 'seatAvailability',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Overwrite active non-expired seat hold or sold seat',
    collection: 'seatAvailability',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Public user forging a /tickets document',
    collection: 'tickets',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unverified email spoof attempting admin access',
    auth: { email: 'h3sn.cybersec@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Gatekeeper reverting used ticket back to valid',
    collection: 'tickets',
    operation: 'update',
    payload: { status: 'valid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Gatekeeper mutating qrToken or seats on check-in',
    collection: 'tickets',
    operation: 'update',
    payload: { qrToken: 'FORGED' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Public user listing /tickets or /waitlistEntries to scrape IDs',
    collection: 'tickets',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Oversized document ID poisoning (>128 chars)',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Public user inflating /filmStats/premiereWaitlist waitingCount by +100 or -1',
    collection: 'filmStats',
    operation: 'update',
    payload: { waitingCount: 9999 },
    expected: 'PERMISSION_DENIED',
  },
] as const;
