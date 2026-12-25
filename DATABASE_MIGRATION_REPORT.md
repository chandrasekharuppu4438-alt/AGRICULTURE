# DATABASE MIGRATION REPORT — Cloud Firestore Production Persistence

**Project:** AgriMarket Intelligence AI 2.0  
**Persistence Driver (Production):** `firestore-admin` (`server/firestoreRepository.ts` + `server/firestoreProcurementStore.ts`)  
**Migration Tool:** `bun run migrate:firestore` (`server/migrateToFirestore.ts`)

---

## 1. Firestore Collection Architecture (All 15 Server Collections + Sharded Procurement)

Every production domain entity has been migrated to deterministic, server-validated Cloud Firestore collections:

| Domain | Firestore Collection | Document ID Strategy | Atomic / Integrity Controls |
|---|---|---|---|
| User Accounts | `server_users` | `usr_<uuid>` + phone index `server_user_phones/<phone>` | Atomic transaction prevents duplicate phone registration (`DUPLICATE_PHONE`) |
| Token Revocation | `server_revoked_tokens` | `jti` (unique token ID) | Checked on every authenticated request; survives restarts |
| Admin Claim Record | `server_meta/admin_claim` | Singleton doc `admin_claim` | Atomic first-run claim (`ADMIN_ALREADY_CLAIMED`); overridden by `ADMIN_PASSCODE` env var |
| Buyer Accounts | `server_buyers` | `buyer_<uuid>` | Verified flag controlled strictly by `admin` role |
| Buyer Crop Requirements | `server_buyer_requirements` | `req_<uuid>` | Blocked (`HTTP 403`) unless buyer is verified by admin |
| Marketplace Offers | `server_marketplace_offers` | `off_<uuid>` | Farmer/buyer ownership enforced; contact masking until accepted |
| Marketplace Audit Logs | `server_marketplace_audits` | `aud_<ts>_<hex>` | Append-only governance trail |
| IoT Registered Devices | `server_iot_devices` | `dev_<hex>` | Device key stored as salted `scrypt` hash (`salt + hash`), never plaintext |
| IoT Sensor Readings | `server_iot_readings` | `iot_<ts>_<hex>` | Validated moisture/temp/humidity/pH bounds; farmer-scoped reads |
| Farmer Produce Listings | `server_farmer_listings` | `lst_<uuid>` | Strict owner-only mutation (`HTTP 403` on cross-farmer edit) |
| Soil Health Reports | `server_soil_reports` | `soil_<uuid>` | Strict cross-farmer privacy isolation + >730-day re-test warning |
| Crop Leaf Diagnoses | `server_leaf_diagnoses` | `diag_<uuid>` | Owner-scoped history |
| PMFBY Insurance Drafts | `server_insurance_drafts` | `ins_<uuid>` | Server-validated area (`> 0`), sum insured, and statutory Kharif/Rabi caps |
| Security Audit Events | `server_security_events` | `sec_<ts>_<hex>` | Persisted across restarts; readable strictly by `admin` role |
| APMARKFED Procurement Store | `server_procurement_store` | `meta` + sharded docs `seasonal_shard_<n>` (250 rows/doc) & `rbk_shard_<n>` (350 rows/doc) | Stays well below Firestore's 1 MiB document size limit; atomic rollback in memory + `HTTP 503` if Firestore commit fails |

---

## 2. Migration Verification & Idempotency Results

Verified directly in `tests/phase1.test.ts` #16 and `tests/phase3.test.ts` #7:

- **Full Legacy Snapshot → Cloud Firestore Migration:** Transferred all Phase 1 (users, revoked tokens, admin claim, buyers, requirements, offers, IoT devices/readings), Phase 2 (farmer listings, soil reports, leaf diagnoses, insurance drafts, security events), and APMARKFED procurement datasets (`97` seasonal + `2,170` RBK + import history) cleanly.
- **Repeat-Run Idempotency:** Running `migrateLocalJsonToFirestore()` a second time inserted **`0` duplicate records** across all collections.
- **Fault Injection / Outage Safety:**
  - Verified in `tests/phase1.test.ts` #15: Firestore outage returns explicit **`HTTP 503`** (never silent `200`).
  - Verified in `tests/phase3.test.ts` #6: Failed Firestore commit during `POST /api/procurement/import` rolls back in-memory state cleanly and returns **`HTTP 503`**.
- **Source Files Preserved:** All original CSV files under `public/assets/aistudio/` remain untouched and bit-for-bit verified by SHA-256.

---

## 3. Running Migration Against Production (If Migrating Existing Local Data)

```bash
export FIREBASE_SERVICE_ACCOUNT_JSON='<paste-service-account-json>'
bun run migrate:firestore
```

If starting fresh in `agrimarket-intelligence-ai` `(default)`, no manual migration is required: on first boot in Render with `FIREBASE_SERVICE_ACCOUNT_JSON`, `ProcurementService.ready()` automatically bootstraps the `97` seasonal and `2,170` RBK official APMARKFED records into `server_procurement_store` with full SHA-256 duplicate protection.
