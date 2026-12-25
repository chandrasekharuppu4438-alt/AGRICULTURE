# AgriMarket Intelligence AI 2.0 — Phase 1 Security Audit & Safeguards Report

**Scope:** Authentication, Token Lifecycle, Role-Based Access Control (RBAC), Marketplace Privacy & Audit Integrity, IoT Telemetry Security, HTTP Security Headers, and Failure-Mode Behavior.

---

## 1. Verified Security Safeguards

### 1.1 Authentication & Credential Storage
- **Salted Password Hashing:** User passwords and claimed admin passcodes use per-record 16-byte random salts with `crypto.scryptSync` and timing-safe comparison (`crypto.timingSafeEqual`). Plaintext passwords are never persisted or logged.
- **Account Enumeration Protection:** Failed login attempts return a single generic `401` message whether the phone number is unknown or the password is incorrect.
- **Privilege Escalation Prevention:** Public registration (`POST /api/auth/register`) explicitly blocks `role === 'admin'` with HTTP `403`. Admin bootstrap (`POST /api/auth/admin/claim`) is single-use, persisted across restarts, and rejects subsequent claim attempts with HTTP `409`.
- **Persistent Token Revocation:** Logout (`POST /api/auth/logout`) records the token identifier (`jti`) and expiry in persistent storage. Revoked tokens are rejected with `401` both immediately and after server restarts, with automatic cleanup of expired entries.

### 1.2 Token Signing Secret Management
- **Production Fail-Fast:** On startup with `NODE_ENV=production`, `resolveAuthTokenSecret()` validates that `AUTH_TOKEN_SECRET` is present, at least 32 characters long, not a placeholder or weak default, and has sufficient character entropy. Startup halts immediately if invalid.
- **No Secret Leakage:** Neither startup validation nor runtime error handlers log `AUTH_TOKEN_SECRET`, `ADMIN_PASSCODE`, `GEMINI_API_KEY`, or device keys.
- **Client Token Storage:** Browser session tokens remain in memory (`src/lib/liveApi.ts`) rather than `localStorage`, reducing exposure from browser storage inspection.

### 1.3 Marketplace Privacy, Ownership & Audit Integrity
- **Buyer Verification Gate:** Unverified buyer accounts cannot publish crop requirements or create offers (`403`) until verified by an Admin (`PATCH /api/marketplace/admin/buyers/:id/verify`), which records a verification timestamp and immutable audit entry.
- **Per-Caller Contact Masking:** Buyer contact information (`contactLabel`) is stripped at the server before returning `GET /api/marketplace/state`. Only an Admin, the buyer company's owner, or a signed-in farmer with an **accepted** offer directly linked to that buyer receives the unmasked contact. Unrelated farmers and unauthenticated visitors always receive masked placeholders.
- **Strict Offer Ownership:** Buyer-created offers targeted at a farmer bind `farmerUserId`. Only the assigned farmer (or Admin) can accept/decline an offer; unrelated farmers receive `403`. Delivery and payment status updates are restricted to the participating farmer, buyer owner, or Admin.
- **Deletion Lock & Immutable Audit Trail:** `DELETE` requests against marketplace buyers, requirements, and offers are blocked (`401`/`403`/`405`) so verification and transaction audit trails remain tamper-resistant.

### 1.4 IoT Device Provisioning & Telemetry Protection
- **Authenticated Provisioning:** `POST /api/iot/devices`, `GET /api/iot/devices`, and `PATCH /api/iot/devices/:id/revoke` require an authenticated `farmer` or `admin` role (`401`/`403`).
- **One-Time Key Exposure:** Generated `deviceKey` values are returned once during provisioning and stored only as salted `scrypt` hashes (`saltHex` + `keyHashHex`).
- **Physical Bounds & Revocation:** `POST /api/iot/readings` validates `x-device-id` and `x-device-key` against persisted hashes, rejects revoked devices with `401` (including across restarts), and enforces physical sensor limits (moisture `0–100%`, air temp `-10..70°C`, humidity `0–100%`, pH `0–14`).

### 1.5 HTTP Security Headers
Enforced on every response via `server/securityConfig.ts`:
- `Content-Security-Policy` — Restricts script, style, font, image, media, and network origins to required application domains (`self`, Google Fonts, Firebase Auth/Firestore, Open-Meteo, `data:`/`blob:` previews and audio) with no `'unsafe-eval'` in production and iframe compatibility preserved.
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(self), geolocation=()`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains` (production / HTTPS)

### 1.6 Explicit Failure Handling
- Storage and persistence failures throw `PersistenceUnavailableError` and return HTTP `503` (`PERSISTENCE_UNAVAILABLE`) so clients never receive false success responses during backend outages.

---

## 2. Residual Recommendations for Future Phases (Not Started in Phase 1)
1. **Persistent Disk / Cloud Firestore Cutover:** Ensure Render Persistent Disk (`DATA_STORE_DIR=/var/data`) is mounted in production, or upgrade the Firebase Starter Tier project to a user-owned GCP project to enable the Cloud Firestore Admin SDK adapter.
2. **HttpOnly Refresh Cookies & Distributed Rate Limiting:** Currently, session tokens are held in client memory and rate-limiting buckets are per-instance; multi-instance horizontal scaling in a later phase should adopt a shared rate-limit store and HttpOnly refresh cookies with CSRF protection.
3. **Automated Dependency Scanning in CI:** Add `npm test`, `npm run lint`, `npm run build`, and `npm audit` to GitHub Actions on pull requests to `main`.
