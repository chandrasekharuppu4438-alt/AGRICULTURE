# FIRESTORE MIGRATION REPORT — AGRIMARKET INTELLIGENCE AI 2.0

**Date:** 2026-12-25  
**Target Persistence Driver (Production):** `firestore-admin` (`firebase-admin/firestore`)  
**Fallback Policy in Production (`NODE_ENV=production`):** **STRICTLY DISABLED (fail-fast with `[FATAL PERSISTENCE CONFIG]`)**

---

## 1. Architecture Overview

Phase 3 eliminates all Render Free ephemeral-disk data loss by replacing local JSON storage (`data/phase1-store.json` and `data/procurement-store.json`) with Cloud Firestore via the Firebase Admin SDK while preserving 100% of existing repository interfaces (`Phase1Repository` and `ProcurementPersistenceAdapter`).

### Server-Managed Cloud Firestore Collections

| Domain | Firestore Collection | Document Keying & Guarantees |
|---|---|---|
| User Accounts | `server_auth_users` | Keyed by `user.id`; stores salted `scrypt` `saltHex` + `passwordHashHex` (never plaintext) |
| Phone Uniqueness Index | `server_auth_phone_index` | Keyed by normalized 10-digit phone; `createDocIfAbsent` enforces atomic `DUPLICATE_PHONE` |
| Revoked Session Tokens | `server_revoked_tokens` | Keyed by token `jti`; persists logout and refresh-rotation revocations across restarts |
| Single Admin Claim | `server_config` (`admin_claim`) | `createDocIfAbsent` guarantees single-claim lock (`ADMIN_ALREADY_CLAIMED` -> `HTTP 409`) |
| Marketplace Buyers | `server_marketplace_buyers` | Keyed by `buyer.id`; verification status & `verifiedAt` persisted |
| Buyer Requirements | `server_marketplace_requirements` | Keyed by `requirement.id` |
| Marketplace Offers | `server_marketplace_offers` | Keyed by `offer.id`; controls per-farmer contact unmasking |
| Marketplace Audit Trail | `server_marketplace_audit_logs` | Keyed by `log.id` |
| IoT Devices | `server_iot_devices` | Keyed by `deviceId`; stores salted `scrypt` `keyHashHex` (never plaintext device key) & `revoked` state |
| IoT Readings | `server_iot_readings` | Keyed by `reading.id`; filtered by `ownerUserId`'s owned devices |
| Farmer Produce Listings | `server_farmer_listings` | Keyed by `listing.id` |
| Soil Health Reports | `server_soil_reports` | Keyed by `report.id`; preserves micronutrients + `retestRecommended` flag |
| Leaf Screening Diagnoses | `server_leaf_diagnoses` | Keyed by `diagnosis.id`; preserves confidence gate + IPM steps |
| PMFBY Insurance Drafts | `server_insurance_drafts` | Keyed by `draft.id`; enforces `prepared_not_submitted` + official portal link |
| Security Audit Events | `server_security_events` | Keyed by `event.id`; Admin-only read access via `GET /api/security/events` |
| APMARKFED Procurement Store | `server_procurement_store` | Sharded documents (`meta`, `import_history`, `seasonal_chunk_0..N` @ 250 rows/doc, `rbk_chunk_0..N` @ 350 rows/doc) to guarantee every document stays far below Firestore's 1 MiB document size limit |

### Client-Side Firebase Firestore Rules Compatibility
- Client-side Google Sign-in subcollections (`users/{userId}/marketObservations`, `listings`, `soilReports`, `insuranceDrafts`, `alerts`) remain untouched in `firestore.rules` and continue working with Google Sign-in.
- Server-side Admin SDK collections (`server_*`) bypass client security rules and are **implicitly denied** to all browser/unauthenticated Firestore SDK clients by `firestore.rules` (which has no `allow` rules for `server_*` collections).

---

## 2. Important Note on AI Studio Starter Tier vs. Your Firebase Project

The workspace's client config (`firebase-applet-config.json`) references an AI Studio Starter Tier project (`protean-cairn-24flp`). Google Cloud Starter Tier projects do not allow creating external service account keys for Render deployment until upgraded ("grown out") or replaced with your own Firebase project:

- **Option A (Recommended for Render Free Production):** Create or use your own Firebase project in Firebase Console -> enable **Cloud Firestore (Native mode)** -> generate a Service Account JSON key (or assign `roles/datastore.user` / `Cloud Datastore User` IAM role) -> configure the env vars on Render.
- **Option B:** Upgrade the AI Studio Starter Tier project (`https://docs.cloud.google.com/docs/starter-tier`) so IAM service accounts can be created for that project.

---

## 3. Environment Variable Configuration (`server/firestoreAdmin.ts`)

Three secure initialization modes are supported (in priority order):

1. **Single JSON secret (easiest on Render):**
   - `FIREBASE_SERVICE_ACCOUNT_JSON` — raw service account JSON string **or** base64-encoded JSON string
   - `FIREBASE_DATABASE_ID` *(optional)* — only needed if using a named non-`(default)` Firestore database
2. **Discrete env vars:**
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_CLIENT_EMAIL`
   - `FIREBASE_PRIVATE_KEY` (supports `\n` escaped newlines automatically)
   - `FIREBASE_DATABASE_ID` *(optional)*
3. **Application Default Credentials (GCP Cloud Run / Compute Engine):**
   - `GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_USE_ADC=true`

If **none** of these are configured when `NODE_ENV=production`, `createApp()` throws immediately at startup:
```text
[FATAL PERSISTENCE CONFIG] Cloud Firestore credentials are required in production (NODE_ENV=production).
Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY (or FIREBASE_SERVICE_ACCOUNT_JSON) in Render environment variables.
Local-file and in-memory fallbacks are disabled in production.
```

---

## 4. Safe Idempotent Migration from Legacy Local JSON Files

If you have existing local `data/phase1-store.json` or `data/procurement-store.json` files from Phase 1/2 that you want to import into Cloud Firestore without duplicates:

```bash
# Set your target Firebase Admin env vars (in .env or shell), then run:
bun run migrate:firestore
# (or with Node 22+: node server/migrateToFirestore.ts)
```

### What the Migration Guarantees (Verified in `tests/phase3.test.ts` Test #7)
- Migrates **all** Phase 1 collections (users, phone index, revoked tokens, admin claim, marketplace buyers/requirements/offers/audit logs, IoT devices/readings) AND **all 5 Phase 2 collections** (farmer listings, soil reports, leaf diagnoses, PMFBY insurance drafts, security events).
- Migrates custom APMARKFED procurement seasonal records, RBK records, and import history using cryptographic `rowHash` + batch ID deduplication while preserving all 97 + 2,170 official baseline records intact.
- **Strictly Idempotent:** Running `migrateLocalJsonToFirestore()` a second time against the same dataset produced `phase1MigratedRecords: 0`, `procurementSeasonalAdded: 0`, `procurementHistoryAdded: 0` (zero duplicates).

---

## 5. Failure Handling & Rollback Verification

- Every Cloud Firestore read/write failure is wrapped in `PersistenceUnavailableError` and mapped by Express's global error handler to **`HTTP 503`** (`{ code: "PERSISTENCE_UNAVAILABLE", requestId: "..." }`).
- `GET /api/health` probes **both** `phase1Repo.healthCheck()` and `procurementService.checkStorageHealth()` and returns **`HTTP 503` (`status: "degraded"`)** during any Firestore outage.
- `POST /api/procurement/import` (`mode: "commit"`) takes a snapshot before mutating in-memory arrays; if Firestore write fails, it restores the previous in-memory state cleanly and returns **`HTTP 503`** (verified in `tests/phase3.test.ts` Test #6).
