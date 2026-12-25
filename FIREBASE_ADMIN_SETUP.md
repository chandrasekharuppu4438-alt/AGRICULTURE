# Firebase & Firestore Persistence Setup Guide — AgriMarket Intelligence AI 2.0

## 1. Current Project Configuration

The workspace currently contains `firebase-applet-config.json` provisioned on Google's Starter Tier:

- **Project ID:** `protean-cairn-24flp`
- **Firestore Database ID:** `ai-studio-7853dc8b-b9e5-4bb9-b663-5ccc5e5589de`
- **Frontend SDK:** `firebase` (`v13.5.1`) with hardened `firestore.rules` validated via `@firebase/eslint-plugin-security-rules`.

On Google-hosted Starter Tier projects, the Firebase project is managed by Google rather than a user-owned Google Cloud IAM/billing account, so server-side `firebase-admin` service credentials cannot be provisioned on it.

---

## 2. Two Supported Architecture Paths

### Option A — Current Working Production Path (Zero Extra Cloud Setup)
- **Browser / Client Features:** Continue using the existing client-side Firebase SDK (`firebase`) protected by `firestore.rules`.
- **Express Backend Persistence (Phase 1):** Uses `PersistentFilePhase1Repository` (`server/phase1Repository.ts`) with Firestore-aligned collection schemas (`users`, `revokedTokens`, `adminConfig`, `marketplaceBuyers`, `marketplaceRequirements`, `marketplaceOffers`, `marketplaceAuditLogs`, `iotDevices`, `iotReadings`), atomic temp-file + rename writes, and a serialized write queue.
- **On Render:** Attach a Render Persistent Disk (e.g. `/var/data`) and set `DATA_STORE_DIR=/var/data` so all accounts, revoked tokens, admin claims, marketplace records, audit logs, and IoT devices survive every restart and redeploy.

### Option B — Upgrading to Cloud Firestore with Firebase Admin SDK (User-Owned GCP Project)
If you want the Express backend on Render to read and write directly to Cloud Firestore via `firebase-admin`:

1. **Upgrade ("grow out") your Firebase project** to a standard Google Cloud project that you own and manage in Cloud Console:
   - Guide: `https://docs.cloud.google.com/docs/starter-tier`
   - Console: `https://console.cloud.google.com/welcome`
2. **Grant least-privilege IAM access (no static service-account JSON keys):**
   - Attach a dedicated runtime service account / workload identity to your hosting environment with the `roles/datastore.user` (Cloud Datastore User) IAM role.
   - Avoid downloading or committing long-lived service-account JSON key files; use Application Default Credentials (ADC) or workload identity federation instead.
3. **Plug in the Firestore Admin Adapter:**
   - All Express routes in `server.ts` already depend exclusively on the async `Phase1Repository` interface (`server/phase1Repository.ts`).
   - Once you confirm your Firebase project has been upgraded to a user-owned GCP project, a `FirestoreAdminPhase1Repository` implementing `Phase1Repository` can be added without modifying any Express route handlers or frontend code.

---

## 3. Firestore Collection Schema Alignment (`Phase1Repository`)

The Phase 1 repository already mirrors the target Firestore collection structure for seamless future cutover:

| Collection | Document Key | Stored Fields |
|---|---|---|
| `users` | `user.id` | `name`, `phone`, `role`, `saltHex`, `passwordHashHex`, `consentAt`, `createdAt` |
| `revokedTokens` | `jti` | `jti`, `exp`, `revokedAt` |
| `adminConfig` | `primary` | `id`, `name`, `saltHex`, `passcodeHashHex`, `claimedAt` |
| `marketplaceBuyers` | `buyer.id` | `ownerUserId`, `companyName`, `licenceOrGst`, `state`, `district`, `contactLabel`, `verified`, `verifiedAt`, `reliabilityScore`, `createdAt` |
| `marketplaceRequirements` | `requirement.id` | `buyerId`, `commodityId`, `neededQtyQuintals`, `offeredPriceRsQ`, `grade`, `validTill`, `district`, `createdAt` |
| `marketplaceOffers` | `offer.id` | `listingLabel`, `buyerId`, `buyerCompany`, `farmerUserId`, `offeredPriceRsQ`, `quantityQuintals`, `status`, `deliveryStatus`, `paymentStatus`, `createdAt`, `updatedAt` |
| `marketplaceAuditLogs` | `log.id` | `entry`, `actorId`, `actorRole`, `action`, `targetId`, `createdAt` |
| `iotDevices` | `deviceId` | `ownerUserId`, `ownerName`, `ownerRole`, `label`, `district`, `saltHex`, `keyHashHex`, `createdAt`, `revoked`, `revokedAt` |
| `iotReadings` | `reading.id` | `deviceId`, `district`, `moisture`, `temp`, `humidity`, `ph`, `at` |

---

## 4. Security Rules Hygiene

- Never weaken `firestore.rules` to `allow read, write: if true;`.
- Always validate rules changes locally with:
  ```bash
  npx eslint firestore.rules
  ```
- Never commit `.env`, service-account JSON files, or API keys to GitHub.
