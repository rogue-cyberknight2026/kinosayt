# Security Specification — UÇURUM Ticketing & Gate Access Control

## 1. Data Invariants
1. Seat locks (`/seatAvailability/{lockId}`) contain zero buyer PII (`customerPhone`, `customerEmail`, `customerName`).
2. Public ticket orders (`/orders/{paymentCode}`) can be created only in `pending` state with empty `ticketId`, server timestamps (`request.time`), and a bounded temporary hold (`holdExpiresAt <= request.time + 25m`), and atomically alongside `/seatAvailability` locks.
3. Only verified Admins (`h3sn.cybersec@gmail.com` or `/staff` role `admin` with `email_verified == true`) can list or read `/orders`, approve payments, issue `/tickets`, or cancel orders.
4. Digital tickets (`/tickets/{ticketId}`) contain no phone or email PII, use unguessable `ticketId` + `qrToken`, cannot be listed by the public, and once `status == 'used'`, gatekeepers cannot revert status back to `'valid'`.
5. Only Admins can manage `/settings/booking` or `/staff/{staffKey}` RBAC records.
6. The live premiere waitlist counter (`/filmStats/premiereWaitlist`) contains zero PII, cannot be listed, initializes at `1`, and can only be incremented by exact `+1` alongside a new `/waitlistEntries/{visitorToken}` document.

## 2. Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated `list` on `/orders` (PII scraping attempt).
2. Unauthenticated `get` on `/orders/{paymentCode}` (PII exposure attempt).
3. Unauthenticated `create` on `/orders/{paymentCode}` with `status: "approved"` (bypass payment approval).
4. Unauthenticated `create` on `/orders/{paymentCode}` with extra ghost field `isAdminApproved: true` (shadow field injection).
5. Unauthenticated `create` on `/orders/{paymentCode}` with `holdExpiresAt` set 30 days in the future (Denial-of-Service permanent seat lock).
6. Unauthenticated `update` on `/seatAvailability/{lockId}` overwriting an active non-expired hold (`holdExpiresAt > request.time`) or `sold` seat.
7. Unauthenticated `create` on `/tickets/{ticketId}` attempting to forge a valid QR ticket.
8. Unverified email spoof (`email: "h3sn.cybersec@gmail.com", email_verified: false`) attempting Admin read/write.
9. Gatekeeper (`role: "gate"`) attempting to `update` `/tickets/{ticketId}` from `status: "used"` back to `status: "valid"` (anti-reuse bypass).
10. Gatekeeper (`role: "gate"`) attempting to `update` `qrToken` or `seats` during check-in.
11. Public user attempting `list` on `/tickets` or `/waitlistEntries` to harvest IDs/tokens.
12. Public user attempting to jump `/filmStats/premiereWaitlist` `waitingCount` by `+100` or `-1` instead of strict `+1` atomic increment.
