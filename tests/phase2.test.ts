import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../server.ts';
import { InMemoryFirestoreDocumentStore } from '../server/firestoreRepository.ts';
import type { FirestoreDocumentStore } from '../server/firestoreRepository.ts';

const TEST_SECRET = 'c8d4e1f7a2b9053618ef2a4c7d9b0e3f5a1c8d2e4f6a9b1c3d5e7f0a2b4c6d8e';

interface RunningServer {
  baseUrl: string;
  close: () => Promise<void>;
}

async function startTestServer(opts: {
  firestoreStore: FirestoreDocumentStore;
  isProd?: boolean;
  rateLimitOverrides?: {
    windowMs?: number;
    authMax?: number;
    aiMax?: number;
    iotMax?: number;
    importMax?: number;
  };
}): Promise<RunningServer> {
  const { app } = await createApp({
    isProd: opts.isProd ?? true,
    authTokenSecret: TEST_SECRET,
    adminPasscode: 'Phase2Admin#2026',
    firestoreStore: opts.firestoreStore,
    skipFrontend: true,
    rateLimitOverrides: opts.rateLimitOverrides,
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

describe('Phase 2: Operational Resilience, Session Rotation, Farmer Domain Persistence & Rate Limiting', () => {
  let firestoreStore: InMemoryFirestoreDocumentStore;
  let server: RunningServer;

  let farmer1Token = '';
  let farmer2Token = '';
  let buyerToken = '';
  let adminToken = '';
  let listingId = '';

  before(async () => {
    firestoreStore = new InMemoryFirestoreDocumentStore();
    server = await startTestServer({ firestoreStore });
  });

  after(async () => {
    await server.close();
  });

  it('1. Request ID tracing & unified health probe (Cloud Firestore repository + Cloud Firestore Procurement)', async () => {
    const health = await apiJson(server.baseUrl, '/api/health', {
      headers: { 'x-request-id': 'trace_phase2_check_001' },
    });
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('x-request-id'), 'trace_phase2_check_001');
    assert.equal(health.data.status, 'ok');
    const persistence = health.data.persistence as { healthy: boolean; driver: string };
    assert.equal(persistence.healthy, true);
    assert.equal(persistence.driver, 'firestore-admin');
    const proc = health.data.procurement as {
      healthy: boolean;
      driver: string;
      seasonalRecords: number;
      rbkRecords: number;
    };
    assert.equal(proc.healthy, true);
    assert.equal(proc.driver, 'firestore-admin');
    assert.ok(proc.seasonalRecords >= 97);
    assert.ok(proc.rbkRecords >= 2170);
  });

  it('2. Session token rotation (POST /api/auth/refresh) revokes previous token atomically', async () => {
    const regF1 = await apiJson(server.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Lakshmi Narayana',
        phone: '9849011111',
        password: 'FarmerP2#2026',
        role: 'farmer',
        consentAccepted: true,
      },
    });
    assert.equal(regF1.status, 201);
    const initialToken = regF1.data.token as string;

    const regF2 = await apiJson(server.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Venkatesh Rao',
        phone: '9849022222',
        password: 'FarmerTwoP2#2026',
        role: 'farmer',
        consentAccepted: true,
      },
    });
    assert.equal(regF2.status, 201);
    farmer2Token = regF2.data.token as string;

    const regBuyer = await apiJson(server.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Deccan Mills',
        phone: '9849033333',
        password: 'BuyerP2#2026',
        role: 'buyer',
        consentAccepted: true,
      },
    });
    assert.equal(regBuyer.status, 201);
    buyerToken = regBuyer.data.token as string;

    const adm = await apiJson(server.baseUrl, '/api/auth/admin/login', {
      method: 'POST',
      body: { passcode: 'Phase2Admin#2026' },
    });
    assert.equal(adm.status, 200);
    adminToken = adm.data.token as string;

    // Rotate Farmer 1's token
    const refreshed = await apiJson(server.baseUrl, '/api/auth/refresh', {
      method: 'POST',
      token: initialToken,
    });
    assert.equal(refreshed.status, 200);
    farmer1Token = refreshed.data.token as string;
    assert.notEqual(farmer1Token, initialToken);

    // Old token MUST immediately fail /api/auth/me (401)
    const oldCheck = await apiJson(server.baseUrl, '/api/auth/me', { token: initialToken });
    assert.equal(oldCheck.status, 401);

    // New rotated token works (200)
    const newCheck = await apiJson(server.baseUrl, '/api/auth/me', { token: farmer1Token });
    assert.equal(newCheck.status, 200);
  });

  it('3. Persistent Farmer Produce Listings with strict owner-only modification', async () => {
    // Buyer cannot create a farmer produce listing (403)
    const buyerCreate = await apiJson(server.baseUrl, '/api/listings', {
      method: 'POST',
      token: buyerToken,
      body: {
        commodityId: 'chilli',
        variety: 'Teja',
        district: 'Guntur',
        quantityQuintals: 30,
        expectedPriceRsQ: 19200,
      },
    });
    assert.equal(buyerCreate.status, 403);

    // Farmer 1 creates produce listing (201)
    const created = await apiJson(server.baseUrl, '/api/listings', {
      method: 'POST',
      token: farmer1Token,
      body: {
        commodityId: 'chilli',
        variety: 'Teja Grade A',
        district: 'Guntur',
        mandi: 'Guntur Chilli Yard',
        quantityQuintals: 35,
        expectedPriceRsQ: 19500,
      },
    });
    assert.equal(created.status, 201);
    listingId = (created.data.listing as { id: string }).id;

    // Farmer 2 CANNOT modify Farmer 1's listing (403)
    const unauthorizedPatch = await apiJson(server.baseUrl, `/api/listings/${listingId}`, {
      method: 'PATCH',
      token: farmer2Token,
      body: { status: 'closed' },
    });
    assert.equal(unauthorizedPatch.status, 403);

    // Farmer 1 CAN update own listing (200)
    const okPatch = await apiJson(server.baseUrl, `/api/listings/${listingId}`, {
      method: 'PATCH',
      token: farmer1Token,
      body: { expectedPriceRsQ: 19800, status: 'reserved' },
    });
    assert.equal(okPatch.status, 200);
    assert.equal((okPatch.data.listing as { expectedPriceRsQ: number }).expectedPriceRsQ, 19800);
    assert.equal((okPatch.data.listing as { status: string }).status, 'reserved');
  });

  it('4. Soil Health Reports: >2-year re-test warning & strict cross-farmer privacy isolation', async () => {
    // Report dated 3 years ago MUST set retestRecommended: true (Report Test Case T6)
    const oldSoil = await apiJson(server.baseUrl, '/api/health/soil', {
      method: 'POST',
      token: farmer1Token,
      body: {
        district: 'Guntur',
        commodityId: 'tomato',
        nitrogen: 180,
        phosphorus: 22,
        potassium: 210,
        ph: 6.4,
        ec: 0.45,
        moisture: 44,
        organicCarbonPct: 0.52,
        zincPpm: 0.7,
        testDate: '2022-05-15',
      },
    });
    assert.equal(oldSoil.status, 201);
    assert.equal((oldSoil.data.report as { retestRecommended: boolean }).retestRecommended, true);

    // Farmer 2 must NOT see Farmer 1's soil report
    const f2Soil = await apiJson(server.baseUrl, '/api/health/soil', { token: farmer2Token });
    assert.equal(f2Soil.status, 200);
    assert.equal((f2Soil.data.reports as unknown[]).length, 0);

    // Farmer 1 sees own report
    const f1Soil = await apiJson(server.baseUrl, '/api/health/soil', { token: farmer1Token });
    assert.equal(f1Soil.status, 200);
    assert.equal((f1Soil.data.reports as unknown[]).length, 1);
  });

  it('5. Leaf Diagnosis History & PMFBY Insurance Drafts: validation, premium caps & privacy isolation', async () => {
    const diag = await apiJson(server.baseUrl, '/api/health/diagnoses', {
      method: 'POST',
      token: farmer1Token,
      body: {
        cropName: 'Tomato',
        district: 'Guntur',
        category: 'UNCERTAIN',
        primaryLabel: 'Early Blight vs Magnesium Chlorosis',
        confidencePct: 62,
        visualObservations: 'Lower leaf yellowing with faint rings.',
        soilLinkageCauses: ['Low soil nitrogen reference value'],
        ipmSteps: ['Retake photo in daylight and consult Mandal Agriculture Officer'],
      },
    });
    assert.equal(diag.status, 201);
    // Confidence < 70% automatically enforces uncertainGateTriggered = true
    assert.equal((diag.data.diagnosis as { uncertainGateTriggered: boolean }).uncertainGateTriggered, true);

    // PMFBY draft missing positive area MUST fail with 400 (Report Test Case T9)
    const badInsurance = await apiJson(server.baseUrl, '/api/insurance/drafts', {
      method: 'POST',
      token: farmer1Token,
      body: {
        state: 'Andhra Pradesh',
        district: 'Guntur',
        cropName: 'Chilli',
        season: 'Kharif',
        areaHectares: 0,
      },
    });
    assert.equal(badInsurance.status, 400);

    // Valid PMFBY draft computes 2% Kharif cap and enforces prepared_not_submitted
    const okInsurance = await apiJson(server.baseUrl, '/api/insurance/drafts', {
      method: 'POST',
      token: farmer1Token,
      body: {
        state: 'Andhra Pradesh',
        district: 'Guntur',
        cropName: 'Paddy',
        season: 'Kharif',
        areaHectares: 2,
        sumInsuredPerHa: 50000,
      },
    });
    assert.equal(okInsurance.status, 201);
    const draft = okInsurance.data.draft as {
      sumInsuredRs: number;
      farmerPremiumRs: number;
      status: string;
      portalUrl: string;
    };
    assert.equal(draft.sumInsuredRs, 100000);
    assert.equal(draft.farmerPremiumRs, 2000); // 2% Kharif cap
    assert.equal(draft.status, 'prepared_not_submitted');
    assert.equal(draft.portalUrl, 'https://pmfby.gov.in/');

    // Cross-farmer isolation: Farmer 2 sees 0 diagnoses and 0 insurance drafts
    const f2Diag = await apiJson(server.baseUrl, '/api/health/diagnoses', { token: farmer2Token });
    assert.equal((f2Diag.data.diagnoses as unknown[]).length, 0);
    const f2Ins = await apiJson(server.baseUrl, '/api/insurance/drafts', { token: farmer2Token });
    assert.equal((f2Ins.data.drafts as unknown[]).length, 0);
  });

  it('6. Procurement CSV import & Phase 2 records + security events survive simulated server restart', async () => {
    const customCsv = [
      'District,Commodity,Season,Qty(MTs),No of Farmers,Amount(Rs)',
      'Guntur,Redgram,Kharif-2026-Test,125.5,48,8785000',
    ].join('\n');

    const importRes = await apiJson(server.baseUrl, '/api/procurement/import', {
      method: 'POST',
      token: adminToken,
      body: {
        fileName: 'phase2_test_import.csv',
        csvText: customCsv,
        datasetType: 'seasonal',
        mode: 'commit',
      },
    });
    assert.equal(importRes.status, 201);

    // Wait briefly for non-blocking security event write queue to flush, then restart server
    await new Promise((r) => setTimeout(r, 80));
    await server.close();
    server = await startTestServer({ firestoreStore });

    // Procurement CSV import survived restart inside Cloud Firestore!
    const seasonal = await apiJson(server.baseUrl, '/api/procurement/seasonal?district=Guntur');
    assert.equal(seasonal.status, 200);
    const rows = seasonal.data.records as Array<{ season: string }>;
    assert.ok(rows.some((r) => r.season === 'Kharif-2026-Test'));

    // Farmer listings, soil reports, leaf diagnoses, insurance drafts all survived restart!
    const f1Listings = await apiJson(server.baseUrl, '/api/listings?mine=true', { token: farmer1Token });
    assert.equal((f1Listings.data.listings as unknown[]).length, 1);

    const f1Soil = await apiJson(server.baseUrl, '/api/health/soil', { token: farmer1Token });
    assert.equal((f1Soil.data.reports as unknown[]).length, 1);

    const f1Diag = await apiJson(server.baseUrl, '/api/health/diagnoses', { token: farmer1Token });
    assert.equal((f1Diag.data.diagnoses as unknown[]).length, 1);

    const f1Ins = await apiJson(server.baseUrl, '/api/insurance/drafts', { token: farmer1Token });
    assert.equal((f1Ins.data.drafts as unknown[]).length, 1);

    // Persistent security events survived restart (now protected by Admin RBAC)!
    const secEvents = await apiJson(server.baseUrl, '/api/security/events', { token: adminToken });
    assert.equal(secEvents.status, 200);
    const events = secEvents.data.events as Array<{ action: string }>;
    assert.ok(events.some((e) => e.action === 'TOKEN_ROTATED'));
    assert.ok(events.some((e) => e.action === 'PROCUREMENT_CSV_IMPORTED'));
  });

  it('7. Rate limiting enforces HTTP 429 with RateLimit-* and Retry-After headers on AI & Auth bursts', async () => {
    const rlStore = new InMemoryFirestoreDocumentStore();
    const rlServer = await startTestServer({
      firestoreStore: rlStore,
      rateLimitOverrides: { windowMs: 60_000, authMax: 2, aiMax: 2, iotMax: 2, importMax: 2 },
    });
    try {
      // Trigger Auth rate limit on 3rd request
      const a1 = await apiJson(rlServer.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { phone: '9849000001', password: 'WrongPassword1' },
      });
      assert.equal(a1.status, 401);
      assert.equal(a1.headers.get('ratelimit-limit'), '2');
      assert.equal(a1.headers.get('ratelimit-remaining'), '1');

      const a2 = await apiJson(rlServer.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { phone: '9849000001', password: 'WrongPassword1' },
      });
      assert.equal(a2.status, 401);
      assert.equal(a2.headers.get('ratelimit-remaining'), '0');

      const a3 = await apiJson(rlServer.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { phone: '9849000001', password: 'WrongPassword1' },
      });
      assert.equal(a3.status, 429);
      assert.equal(a3.data.code, 'RATE_LIMIT_EXCEEDED');
      assert.ok(Number(a3.headers.get('retry-after')) >= 1);

      // Trigger AI proxy rate limit on 3rd request
      await apiJson(rlServer.baseUrl, '/api/gemini/chat', { method: 'POST', body: {} });
      await apiJson(rlServer.baseUrl, '/api/gemini/chat', { method: 'POST', body: {} });
      const g3 = await apiJson(rlServer.baseUrl, '/api/gemini/chat', { method: 'POST', body: {} });
      assert.equal(g3.status, 429);
      assert.equal(g3.data.code, 'RATE_LIMIT_EXCEEDED');
      assert.ok(Number(g3.headers.get('retry-after')) >= 1);
    } finally {
      await rlServer.close();
    }
  });
});
