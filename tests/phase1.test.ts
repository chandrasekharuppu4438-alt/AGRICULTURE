import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../server.ts';
import {
  PersistenceUnavailableError,
  PersistentFilePhase1Repository,
} from '../server/phase1Repository.ts';
import type { Phase1Repository } from '../server/phase1Repository.ts';
import { InMemoryFirestoreDocumentStore } from '../server/firestoreRepository.ts';
import type { FirestoreDocumentStore } from '../server/firestoreRepository.ts';
import { FirestoreProcurementStore } from '../server/firestoreProcurementStore.ts';
import { buildContentSecurityPolicy, resolveAuthTokenSecret } from '../server/securityConfig.ts';

const TEST_SECRET = 'a9f3e7b1c4d8029561ef3a7c9b2d40e8f1a3c5b7d9e0f2a4c6b8d0e2f4a6c8b0';

interface RunningServer {
  baseUrl: string;
  close: () => Promise<void>;
}

async function startTestServer(opts: {
  firestoreStore?: FirestoreDocumentStore;
  isProd?: boolean;
  authTokenSecret?: string;
  adminPasscode?: string;
  phase1Repository?: Phase1Repository;
}): Promise<RunningServer> {
  const { app } = await createApp({
    isProd: opts.isProd ?? false,
    authTokenSecret: opts.authTokenSecret ?? TEST_SECRET,
    adminPasscode: opts.adminPasscode ?? '',
    firestoreStore: opts.firestoreStore,
    procurementAdapter: opts.firestoreStore
      ? new FirestoreProcurementStore(opts.firestoreStore)
      : undefined,
    phase1Repository: opts.phase1Repository,
    skipFrontend: true,
  });

  return await new Promise<RunningServer>((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise<void>((res, rej) => {
            server.close((err) => (err ? rej(err) : res()));
          }),
      });
    });
    server.on('error', reject);
  });
}

async function apiJson(
  baseUrl: string,
  route: string,
  init: {
    method?: string;
    token?: string;
    headers?: Record<string, string>;
    body?: unknown;
  } = {}
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
    ...(init.headers ?? {}),
  };
  const res = await fetch(`${baseUrl}${route}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { raw: text };
  }
  return { status: res.status, headers: res.headers, data };
}

describe('Phase 1: Production Foundation, Security & Persistent Data Storage', () => {
  let tmpDir: string;
  let firestoreStore: InMemoryFirestoreDocumentStore;
  let server: RunningServer;

  // Shared state across ordered end-to-end tests + restart check
  let farmer1Token = '';
  let farmer1Id = '';
  let farmer2Token = '';
  let buyerToken = '';
  let buyerUserId = '';
  let adminToken = '';
  let buyerAccountId = '';
  let offerId = '';
  let iotDeviceId = '';
  let iotDeviceKey = '';

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agrimarket-phase1-'));
    firestoreStore = new InMemoryFirestoreDocumentStore();
    server = await startTestServer({ firestoreStore, isProd: true });
  });

  after(async () => {
    await server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('0. Token Secret & Production Security Headers Enforcement', async () => {
    // Missing secret in production fails fast
    assert.throws(
      () => resolveAuthTokenSecret({ envSecret: '', isProd: true }),
      /AUTH_TOKEN_SECRET is required in production/
    );
    // Short secret fails fast
    assert.throws(
      () => resolveAuthTokenSecret({ envSecret: 'too-short-secret', isProd: true }),
      /at least 32 characters/
    );
    // Placeholder secret fails fast
    assert.throws(
      () =>
        resolveAuthTokenSecret({
          envSecret: 'YOUR_64_CHAR_RANDOM_HEX_SECRET_REPLACE_ME_NOW',
          isProd: true,
        }),
      /weak or placeholder value/
    );
    // Low entropy repeated secret fails fast
    assert.throws(
      () => resolveAuthTokenSecret({ envSecret: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', isProd: true }),
      /insufficient character entropy/
    );
    // Valid secret succeeds
    const ok = resolveAuthTokenSecret({ envSecret: TEST_SECRET, isProd: true });
    assert.equal(ok.source, 'env');
    assert.equal(ok.secret, TEST_SECRET);

    // Development fallback works without env secret
    const devFallback = resolveAuthTokenSecret({ envSecret: '', isProd: false });
    assert.equal(devFallback.source, 'ephemeral-dev');
    assert.ok(devFallback.secret.length >= 64);

    // Verify HTTP security headers on live production Express instance
    const health = await apiJson(server.baseUrl, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(
      health.headers.get('permissions-policy'),
      'camera=(), microphone=(self), geolocation=()'
    );
    assert.ok(
      (health.headers.get('strict-transport-security') ?? '').includes('max-age=31536000')
    );

    const csp = health.headers.get('content-security-policy') ?? '';
    assert.equal(csp, buildContentSecurityPolicy(true));
    assert.ok(csp.includes("default-src 'self'"));
    assert.ok(csp.includes('https://fonts.googleapis.com'));
    assert.ok(csp.includes('https://firestore.googleapis.com'));
    assert.ok(csp.includes('https://api.open-meteo.com'));
    assert.ok(!csp.includes("'unsafe-eval'"));
  });

  it('1. User registration and login (salted password hash persisted, never plaintext)', async () => {
    const regFarmer1 = await apiJson(server.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Ramesh Reddy',
        phone: '9848011111',
        password: 'FarmerPass#2026',
        role: 'farmer',
        consentAccepted: true,
      },
    });
    assert.equal(regFarmer1.status, 201);
    assert.equal((regFarmer1.data.user as { role: string }).role, 'farmer');
    assert.ok(typeof regFarmer1.data.token === 'string');
    farmer1Token = regFarmer1.data.token as string;
    farmer1Id = (regFarmer1.data.user as { id: string }).id;

    const regFarmer2 = await apiJson(server.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Sita Devi',
        phone: '9848022222',
        password: 'FarmerTwo#2026',
        role: 'farmer',
        consentAccepted: true,
      },
    });
    assert.equal(regFarmer2.status, 201);
    farmer2Token = regFarmer2.data.token as string;

    const regBuyer = await apiJson(server.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Prasad Agro Foods',
        phone: '9848033333',
        password: 'BuyerPass#2026',
        role: 'buyer',
        consentAccepted: true,
      },
    });
    assert.equal(regBuyer.status, 201);
    buyerToken = regBuyer.data.token as string;
    buyerUserId = (regBuyer.data.user as { id: string }).id;

    // Login works with correct password
    const loginRes = await apiJson(server.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { phone: '9848011111', password: 'FarmerPass#2026' },
    });
    assert.equal(loginRes.status, 200);
    assert.equal((loginRes.data.user as { id: string }).id, farmer1Id);

    // Persisted Cloud Firestore store must NOT contain plaintext passwords
    const rawStore = JSON.stringify(firestoreStore.dump());
    assert.ok(!rawStore.includes('FarmerPass#2026'));
    assert.ok(!rawStore.includes('BuyerPass#2026'));
    assert.ok(rawStore.includes('passwordHashHex'));
  });

  it('2. Invalid login rejection (generic 401 without user enumeration)', async () => {
    const wrongPass = await apiJson(server.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { phone: '9848011111', password: 'WrongPassword99!' },
    });
    assert.equal(wrongPass.status, 401);

    const unknownPhone = await apiJson(server.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { phone: '9999988888', password: 'WrongPassword99!' },
    });
    assert.equal(unknownPhone.status, 401);
    assert.equal(wrongPass.data.message, unknownPhone.data.message);
  });

  it('3. Role authorization (farmer vs buyer vs admin endpoints)', async () => {
    // Farmer cannot register a buyer company
    const farmerAsBuyer = await apiJson(server.baseUrl, '/api/marketplace/buyers', {
      method: 'POST',
      token: farmer1Token,
      body: {
        companyName: 'Unauthorized Corp',
        licenceOrGst: '37ABCDE1234F1Z5',
        state: 'Andhra Pradesh',
        district: 'Guntur',
        contactLabel: 'ops@example.com',
      },
    });
    assert.equal(farmerAsBuyer.status, 403);

    // Buyer cannot approve buyers as admin
    const buyerAsAdmin = await apiJson(
      server.baseUrl,
      '/api/marketplace/admin/buyers/nonexistent/verify',
      {
        method: 'PATCH',
        token: buyerToken,
        body: { approve: true },
      }
    );
    assert.equal(buyerAsAdmin.status, 403);
  });

  it('4. Admin privilege escalation rejection & single persistent admin claim', async () => {
    // Public registration MUST reject role === 'admin'
    const escalate = await apiJson(server.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Attacker Admin',
        phone: '9848044444',
        password: 'AttackPass#2026',
        role: 'admin',
        consentAccepted: true,
      },
    });
    assert.equal(escalate.status, 403);

    // First-run admin claim succeeds once
    const claim1 = await apiJson(server.baseUrl, '/api/auth/admin/claim', {
      method: 'POST',
      body: { name: 'District Admin', passcode: 'AdminSecure#2026' },
    });
    assert.equal(claim1.status, 201);
    adminToken = claim1.data.token as string;

    // Second admin claim MUST fail with 409
    const claim2 = await apiJson(server.baseUrl, '/api/auth/admin/claim', {
      method: 'POST',
      body: { name: 'Second Attacker', passcode: 'AnotherPass#2026' },
    });
    assert.equal(claim2.status, 409);
  });

  it('5. Logout and token revocation', async () => {
    const loginTemp = await apiJson(server.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { phone: '9848011111', password: 'FarmerPass#2026' },
    });
    assert.equal(loginTemp.status, 200);
    const tempToken = loginTemp.data.token as string;

    const meBefore = await apiJson(server.baseUrl, '/api/auth/me', { token: tempToken });
    assert.equal(meBefore.status, 200);

    const logoutRes = await apiJson(server.baseUrl, '/api/auth/logout', {
      method: 'POST',
      token: tempToken,
    });
    assert.equal(logoutRes.status, 200);

    const meAfter = await apiJson(server.baseUrl, '/api/auth/me', { token: tempToken });
    assert.equal(meAfter.status, 401);

    // Store revoked token for restart persistence test (#6)
    (globalThis as Record<string, unknown>).__phase1RevokedToken = tempToken;
  });

  it('7 & 8. Unverified buyer restrictions followed by Admin buyer verification', async () => {
    const createBuyer = await apiJson(server.baseUrl, '/api/marketplace/buyers', {
      method: 'POST',
      token: buyerToken,
      body: {
        companyName: 'Godavari Spice Mills Pvt Ltd',
        licenceOrGst: '37AABCG1234K1Z9',
        state: 'Andhra Pradesh',
        district: 'Guntur',
        contactLabel: '+91-98480-99887 · procurement@godavarispice.in',
      },
    });
    assert.equal(createBuyer.status, 201);
    const buyerObj = createBuyer.data.buyer as { id: string; verified: boolean; ownerUserId: string };
    assert.equal(buyerObj.verified, false);
    assert.equal(buyerObj.ownerUserId, buyerUserId);
    buyerAccountId = buyerObj.id;

    // Unverified buyer MUST be blocked from posting a requirement (403)
    const blockedReq = await apiJson(server.baseUrl, '/api/marketplace/requirements', {
      method: 'POST',
      token: buyerToken,
      body: {
        buyerId: buyerAccountId,
        commodityId: 'chilli',
        neededQtyQuintals: 40,
        offeredPriceRsQ: 18500,
        grade: 'Teja Grade A',
        validTill: '2026-12-31',
      },
    });
    assert.equal(blockedReq.status, 403);

    // Unverified buyer MUST also be blocked from creating an offer (403)
    const blockedOffer = await apiJson(server.baseUrl, '/api/marketplace/offers', {
      method: 'POST',
      token: buyerToken,
      body: {
        buyerId: buyerAccountId,
        listingLabel: 'Guntur Teja Chilli · 25q',
        offeredPriceRsQ: 18600,
        quantityQuintals: 25,
      },
    });
    assert.equal(blockedOffer.status, 403);

    // Admin verifies buyer with dated record & audit log
    const verifyRes = await apiJson(
      server.baseUrl,
      `/api/marketplace/admin/buyers/${buyerAccountId}/verify`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { approve: true },
      }
    );
    assert.equal(verifyRes.status, 200);
    assert.equal((verifyRes.data.buyer as { verified: boolean }).verified, true);
    assert.ok((verifyRes.data.buyer as { verifiedAt: string | null }).verifiedAt);

    // Now verified buyer can post requirement & create offer
    const okReq = await apiJson(server.baseUrl, '/api/marketplace/requirements', {
      method: 'POST',
      token: buyerToken,
      body: {
        buyerId: buyerAccountId,
        commodityId: 'chilli',
        neededQtyQuintals: 40,
        offeredPriceRsQ: 18500,
        grade: 'Teja Grade A',
        validTill: '2026-12-31',
      },
    });
    assert.equal(okReq.status, 201);

    const okOffer = await apiJson(server.baseUrl, '/api/marketplace/offers', {
      method: 'POST',
      token: buyerToken,
      body: {
        buyerId: buyerAccountId,
        listingLabel: 'Guntur Teja Chilli · 25q',
        offeredPriceRsQ: 18600,
        quantityQuintals: 25,
        farmerUserId: farmer1Id,
      },
    });
    assert.equal(okOffer.status, 201);
    offerId = (okOffer.data.offer as { id: string }).id;
  });

  it('9 & 10. Marketplace contact masking, offer acceptance ownership checks, and deletion block', async () => {
    // Before acceptance: unauthenticated, farmer1, and farmer2 all see masked contact
    for (const token of [undefined, farmer1Token, farmer2Token]) {
      const state = await apiJson(server.baseUrl, '/api/marketplace/state', { token });
      assert.equal(state.status, 200);
      const b = (state.data.buyers as Array<{ id: string; contactLabel: string }>).find(
        (x) => x.id === buyerAccountId
      );
      assert.ok(b);
      assert.equal(b.contactLabel, 'Verified Desk · Unlocks Only After Offer Acceptance');
      assert.ok(!b.contactLabel.includes('99887'));
    }

    // Farmer 2 (NOT assigned to this offer) MUST be blocked from accepting Farmer 1's offer
    const wrongFarmerAccept = await apiJson(
      server.baseUrl,
      `/api/marketplace/offers/${offerId}`,
      {
        method: 'PATCH',
        token: farmer2Token,
        body: { status: 'accepted' },
      }
    );
    assert.equal(wrongFarmerAccept.status, 403);

    // Farmer 1 (assigned farmer) accepts offer -> contact unlocked ONLY for Farmer 1
    const acceptRes = await apiJson(server.baseUrl, `/api/marketplace/offers/${offerId}`, {
      method: 'PATCH',
      token: farmer1Token,
      body: { status: 'accepted' },
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.data.unlockedContact, '+91-98480-99887 · procurement@godavarispice.in');

    // After acceptance:
    // - Farmer 1 sees unmasked contact
    const stateFarmer1 = await apiJson(server.baseUrl, '/api/marketplace/state', {
      token: farmer1Token,
    });
    const b1 = (stateFarmer1.data.buyers as Array<{ id: string; contactLabel: string }>).find(
      (x) => x.id === buyerAccountId
    );
    assert.equal(b1?.contactLabel, '+91-98480-99887 · procurement@godavarispice.in');

    // - Farmer 2 (unrelated farmer) STILL sees masked contact!
    const stateFarmer2 = await apiJson(server.baseUrl, '/api/marketplace/state', {
      token: farmer2Token,
    });
    const b2 = (stateFarmer2.data.buyers as Array<{ id: string; contactLabel: string }>).find(
      (x) => x.id === buyerAccountId
    );
    assert.equal(b2?.contactLabel, 'Verified Desk · Unlocks Only After Offer Acceptance');
    assert.ok(!b2?.contactLabel.includes('99887'));

    // - Public unauthenticated visitor STILL sees masked contact!
    const statePublic = await apiJson(server.baseUrl, '/api/marketplace/state');
    const bPub = (statePublic.data.buyers as Array<{ id: string; contactLabel: string }>).find(
      (x) => x.id === buyerAccountId
    );
    assert.equal(bPub?.contactLabel, 'Verified Desk · Unlocks Only After Offer Acceptance');
    assert.ok(!bPub?.contactLabel.includes('99887'));

    // - Admin sees unmasked contact + audit logs
    const stateAdmin = await apiJson(server.baseUrl, '/api/marketplace/state', {
      token: adminToken,
    });
    const bAdm = (stateAdmin.data.buyers as Array<{ id: string; contactLabel: string }>).find(
      (x) => x.id === buyerAccountId
    );
    assert.equal(bAdm?.contactLabel, '+91-98480-99887 · procurement@godavarispice.in');
    assert.ok((stateAdmin.data.auditLogs as string[]).length >= 3);

    // Unauthorized Farmer 2 cannot modify delivery/payment status on Farmer 1's offer
    const unauthDelivery = await apiJson(
      server.baseUrl,
      `/api/marketplace/offers/${offerId}`,
      {
        method: 'PATCH',
        token: farmer2Token,
        body: { deliveryStatus: 'Delivered' },
      }
    );
    assert.equal(unauthDelivery.status, 403);

    // Buyer owner CAN update delivery status
    const okDelivery = await apiJson(server.baseUrl, `/api/marketplace/offers/${offerId}`, {
      method: 'PATCH',
      token: buyerToken,
      body: { deliveryStatus: 'Dispatched', paymentStatus: 'Settled' },
    });
    assert.equal(okDelivery.status, 200);

    // Unauthorized deletion of marketplace records is blocked
    const delUnauth = await apiJson(
      server.baseUrl,
      `/api/marketplace/buyers/${buyerAccountId}`,
      { method: 'DELETE' }
    );
    assert.equal(delUnauth.status, 401);

    const delFarmer = await apiJson(
      server.baseUrl,
      `/api/marketplace/offers/${offerId}`,
      { method: 'DELETE', token: farmer1Token }
    );
    assert.equal(delFarmer.status, 403);
  });

  it('11, 12, 13. IoT RBAC registration, salted hash storage, and invalid sensor reading rejection', async () => {
    // 11a. Unauthenticated IoT registration rejected (401)
    const unauthReg = await apiJson(server.baseUrl, '/api/iot/devices', {
      method: 'POST',
      body: { label: 'Rogue-ESP32', district: 'Guntur' },
    });
    assert.equal(unauthReg.status, 401);

    // 11b. Buyer role rejected from IoT registration (403)
    const buyerReg = await apiJson(server.baseUrl, '/api/iot/devices', {
      method: 'POST',
      token: buyerToken,
      body: { label: 'Buyer-ESP32', district: 'Guntur' },
    });
    assert.equal(buyerReg.status, 403);

    // 12. Farmer registration succeeds (201), plaintext key NOT persisted
    const farmerReg = await apiJson(server.baseUrl, '/api/iot/devices', {
      method: 'POST',
      token: farmer1Token,
      body: { label: 'ESP32-Guntur-PlotA', district: 'Guntur' },
    });
    assert.equal(farmerReg.status, 201);
    iotDeviceId = farmerReg.data.deviceId as string;
    iotDeviceKey = farmerReg.data.deviceKey as string;
    assert.match(iotDeviceId, /^[a-f0-9]{24}$/);
    assert.ok(iotDeviceKey.length >= 32);

    const rawStore = JSON.stringify(firestoreStore.dump());
    assert.ok(!rawStore.includes(iotDeviceKey), 'Plaintext IoT device key must never be stored');
    assert.ok(rawStore.includes('keyHashHex'));

    // Valid ESP32 telemetry packet succeeds (201)
    const okReading = await apiJson(server.baseUrl, '/api/iot/readings', {
      method: 'POST',
      headers: {
        'x-device-id': iotDeviceId,
        'x-device-key': iotDeviceKey,
      },
      body: { moisture: 52, temp: 30.5, humidity: 65, ph: 6.6 },
    });
    assert.equal(okReading.status, 201);

    // 13a. Wrong device key rejected (401)
    const wrongKey = await apiJson(server.baseUrl, '/api/iot/readings', {
      method: 'POST',
      headers: {
        'x-device-id': iotDeviceId,
        'x-device-key': 'forged_key_value_0000',
      },
      body: { moisture: 52, temp: 30.5, humidity: 65 },
    });
    assert.equal(wrongKey.status, 401);

    // 13b. Physically out-of-bounds reading rejected (400)
    const invalidBounds = await apiJson(server.baseUrl, '/api/iot/readings', {
      method: 'POST',
      headers: {
        'x-device-id': iotDeviceId,
        'x-device-key': iotDeviceKey,
      },
      body: { moisture: 150, temp: 120, humidity: -5, ph: 20 },
    });
    assert.equal(invalidBounds.status, 400);
  });

  it('6. Persistence after simulated server restart (auth, revoked tokens, admin claim, marketplace, IoT)', async () => {
    // Shut down Server #1 completely
    await server.close();

    // Start a brand-new Server #2 pointing to the exact same persistent Cloud Firestore store & token secret
    server = await startTestServer({ firestoreStore, isProd: true });

    // Registered user can still log in after restart
    const loginAfterRestart = await apiJson(server.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { phone: '9848011111', password: 'FarmerPass#2026' },
    });
    assert.equal(loginAfterRestart.status, 200);
    farmer1Token = loginAfterRestart.data.token as string;

    // Claimed admin persists across restart and can still log in
    const adminLoginAfterRestart = await apiJson(server.baseUrl, '/api/auth/admin/login', {
      method: 'POST',
      body: { passcode: 'AdminSecure#2026' },
    });
    assert.equal(adminLoginAfterRestart.status, 200);
    adminToken = adminLoginAfterRestart.data.token as string;

    // Admin claim remains locked across restart
    const reclaim = await apiJson(server.baseUrl, '/api/auth/admin/claim', {
      method: 'POST',
      body: { name: 'PostRestartAttacker', passcode: 'HijackPass#2026' },
    });
    assert.equal(reclaim.status, 409);

    // Token revoked BEFORE restart MUST STAY revoked AFTER restart
    const revokedToken = (globalThis as Record<string, unknown>).__phase1RevokedToken as string;
    const revokedCheck = await apiJson(server.baseUrl, '/api/auth/me', { token: revokedToken });
    assert.equal(revokedCheck.status, 401);

    // Marketplace buyers, requirements, offers, audit logs persist across restart
    const stateAfterRestart = await apiJson(server.baseUrl, '/api/marketplace/state', {
      token: adminToken,
    });
    assert.equal(stateAfterRestart.status, 200);
    assert.equal((stateAfterRestart.data.buyers as unknown[]).length, 1);
    assert.equal((stateAfterRestart.data.requirements as unknown[]).length, 1);
    assert.equal((stateAfterRestart.data.offers as unknown[]).length, 1);
    assert.ok((stateAfterRestart.data.auditLogs as unknown[]).length >= 3);

    // IoT device & readings persist across restart (now protected by Farmer/Admin RBAC)
    const readingsAfterRestart = await apiJson(
      server.baseUrl,
      `/api/iot/readings?deviceId=${iotDeviceId}`,
      { token: farmer1Token }
    );
    assert.equal(readingsAfterRestart.status, 200);
    assert.equal((readingsAfterRestart.data.readings as unknown[]).length, 1);
  });

  it('14. IoT device revocation blocks subsequent sensor packets (even after restart)', async () => {
    // Non-owner farmer cannot revoke Farmer 1's device (403)
    const nonOwnerRevoke = await apiJson(
      server.baseUrl,
      `/api/iot/devices/${iotDeviceId}/revoke`,
      { method: 'PATCH', token: farmer2Token }
    );
    assert.equal(nonOwnerRevoke.status, 403);

    // Owner farmer revokes device (200)
    const ownerRevoke = await apiJson(
      server.baseUrl,
      `/api/iot/devices/${iotDeviceId}/revoke`,
      { method: 'PATCH', token: farmer1Token }
    );
    assert.equal(ownerRevoke.status, 200);
    assert.equal((ownerRevoke.data.device as { revoked: boolean }).revoked, true);

    // Previously valid device key MUST now be rejected (401)
    const rejectedReading = await apiJson(server.baseUrl, '/api/iot/readings', {
      method: 'POST',
      headers: {
        'x-device-id': iotDeviceId,
        'x-device-key': iotDeviceKey,
      },
      body: { moisture: 50, temp: 29, humidity: 60 },
    });
    assert.equal(rejectedReading.status, 401);

    // Restart server again to confirm revocation stays persisted
    await server.close();
    server = await startTestServer({ firestoreStore, isProd: true });

    const stillRejected = await apiJson(server.baseUrl, '/api/iot/readings', {
      method: 'POST',
      headers: {
        'x-device-id': iotDeviceId,
        'x-device-key': iotDeviceKey,
      },
      body: { moisture: 50, temp: 29, humidity: 60 },
    });
    assert.equal(stillRejected.status, 401);
  });

  it('15. Database/Persistence failure handling returns explicit HTTP 503 (never silent success)', async () => {
    const dbFailure = () => {
      throw new PersistenceUnavailableError('Simulated storage outage for Phase 1 test');
    };
    const brokenRepo: Phase1Repository = {
      driver: 'simulated-outage',
      healthCheck: async () => ({ healthy: false, driver: 'simulated-outage', detail: 'Outage' }),
      getUserByPhone: async () => dbFailure(),
      getUserById: async () => dbFailure(),
      createUser: async () => dbFailure(),
      isTokenRevoked: async () => dbFailure(),
      revokeToken: async () => dbFailure(),
      getClaimedAdmin: async () => dbFailure(),
      claimAdmin: async () => dbFailure(),
      listBuyers: async () => dbFailure(),
      getBuyerById: async () => dbFailure(),
      createBuyer: async () => dbFailure(),
      updateBuyerVerification: async () => dbFailure(),
      listRequirements: async () => dbFailure(),
      createRequirement: async () => dbFailure(),
      listOffers: async () => dbFailure(),
      getOfferById: async () => dbFailure(),
      createOffer: async () => dbFailure(),
      updateOffer: async () => dbFailure(),
      listAuditLogs: async () => dbFailure(),
      appendAuditLog: async () => dbFailure(),
      listIotDevices: async () => dbFailure(),
      getIotDeviceById: async () => dbFailure(),
      createIotDevice: async () => dbFailure(),
      revokeIotDevice: async () => dbFailure(),
      appendIotReading: async () => dbFailure(),
      listIotReadings: async () => dbFailure(),
      listFarmerListings: async () => dbFailure(),
      getFarmerListingById: async () => dbFailure(),
      createFarmerListing: async () => dbFailure(),
      updateFarmerListing: async () => dbFailure(),
      listSoilReports: async () => dbFailure(),
      createSoilReport: async () => dbFailure(),
      listLeafDiagnoses: async () => dbFailure(),
      createLeafDiagnosis: async () => dbFailure(),
      listInsuranceDrafts: async () => dbFailure(),
      createInsuranceDraft: async () => dbFailure(),
      listSecurityEvents: async () => dbFailure(),
      appendSecurityEvent: async () => dbFailure(),
      migrateLegacySnapshot: async () => dbFailure(),
    };

    const outageServer = await startTestServer({
      phase1Repository: brokenRepo,
      firestoreStore,
      isProd: true,
    });
    try {
      const health = await apiJson(outageServer.baseUrl, '/api/health');
      assert.equal(health.status, 503);
      assert.equal(health.data.status, 'degraded');

      const reg = await apiJson(outageServer.baseUrl, '/api/auth/register', {
        method: 'POST',
        body: {
          name: 'Outage Test',
          phone: '9848055555',
          password: 'OutagePass#2026',
          role: 'farmer',
          consentAccepted: true,
        },
      });
      assert.equal(reg.status, 503);
      assert.equal(reg.data.code, 'PERSISTENCE_UNAVAILABLE');

      const market = await apiJson(outageServer.baseUrl, '/api/marketplace/state');
      assert.equal(market.status, 503);
      assert.equal(market.data.code, 'PERSISTENCE_UNAVAILABLE');

      const iot = await apiJson(outageServer.baseUrl, '/api/iot/readings', {
        token: farmer1Token,
      });
      assert.equal(iot.status, 503);
      assert.equal(iot.data.code, 'PERSISTENCE_UNAVAILABLE');
    } finally {
      await outageServer.close();
    }
  });

  it('16. Safe idempotent legacy migration does not create duplicates on repeat runs', async () => {
    const migPath = path.join(tmpDir, 'migration-test.json');
    const repo = new PersistentFilePhase1Repository(migPath);

    const samplePayload = {
      users: [
        {
          id: 'u_legacy_1',
          name: 'Legacy Farmer',
          phone: '9848099999',
          role: 'farmer' as const,
          saltHex: '00112233445566778899aabbccddeeff',
          passwordHashHex: 'deadbeef',
          consentAt: '2026-01-01T00:00:00.000Z',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      marketplaceAuditLogs: [
        {
          id: 'log_legacy_1',
          entry: 'Legacy verified entry',
          actorId: 'admin',
          actorRole: 'admin' as const,
          action: 'VERIFY_BUYER',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    };

    const first = await repo.migrateLegacySnapshot(samplePayload);
    assert.equal(first.migratedRecords, 2);

    const second = await repo.migrateLegacySnapshot(samplePayload);
    assert.equal(second.migratedRecords, 0);

    const logs = await repo.listAuditLogs();
    assert.equal(logs.length, 1);
  });
});
