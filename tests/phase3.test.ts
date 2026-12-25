import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../server.ts';
import {
  hasFirebaseAdminCredentials,
  resolveFirebaseAdminConfig,
} from '../server/firestoreAdmin.ts';
import {
  FirestorePhase1Repository,
  InMemoryFirestoreDocumentStore,
} from '../server/firestoreRepository.ts';
import { FirestoreProcurementStore } from '../server/firestoreProcurementStore.ts';
import { migrateLocalJsonToFirestore } from '../server/migrateToFirestore.ts';
import {
  PersistenceUnavailableError,
  PersistentFilePhase1Repository,
  createPhase1Repository,
} from '../server/phase1Repository.ts';
import { ProcurementService } from '../server/procurementService.ts';
import { buildContentSecurityPolicy } from '../server/securityConfig.ts';

const TEST_SECRET = 'f1e2d3c4b5a69788796a5b4c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e';

interface RunningServer {
  baseUrl: string;
  close: () => Promise<void>;
}

async function startProdFirestoreServer(opts: {
  firestoreStore: InMemoryFirestoreDocumentStore;
  adminPasscode?: string;
}): Promise<RunningServer> {
  const { app } = await createApp({
    isProd: true,
    authTokenSecret: TEST_SECRET,
    adminPasscode: opts.adminPasscode ?? 'Phase3Admin#2026',
    firestoreStore: opts.firestoreStore,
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

describe('Phase 3: Cloud Firestore Production Persistence, Security Hardening & Migration', () => {
  let firestoreStore: InMemoryFirestoreDocumentStore;
  let server: RunningServer;
  let farmer1Token = '';
  let farmer2Token = '';
  let buyerToken = '';
  let adminToken = '';
  let farmer1DeviceId = '';
  let farmer1DeviceKey = '';
  let farmer2DeviceId = '';
  let farmer2DeviceKey = '';

  before(async () => {
    firestoreStore = new InMemoryFirestoreDocumentStore();
    server = await startProdFirestoreServer({ firestoreStore });
  });

  after(async () => {
    await server.close();
  });

  it('1. Production fail-fast forbids silent local-file or in-memory fallback when Firestore credentials are absent', async () => {
    // Direct createPhase1Repository refuses local file fallback in production
    assert.throws(
      () => createPhase1Repository({ workspaceRoot: process.cwd(), isProd: true }),
      (err: unknown) => err instanceof PersistenceUnavailableError
    );

    // Full createApp({ isProd: true }) without Firebase Admin env vars MUST reject with fatal config error
    const savedKeys = [
      'FIREBASE_SERVICE_ACCOUNT_JSON',
      'FIREBASE_PROJECT_ID',
      'FIREBASE_CLIENT_EMAIL',
      'FIREBASE_PRIVATE_KEY',
      'GOOGLE_APPLICATION_CREDENTIALS',
      'FIREBASE_USE_ADC',
    ] as const;
    const backup: Record<string, string | undefined> = {};
    for (const key of savedKeys) {
      backup[key] = process.env[key];
      delete process.env[key];
    }
    try {
      await assert.rejects(
        () =>
          createApp({
            isProd: true,
            authTokenSecret: TEST_SECRET,
            skipFrontend: true,
          }),
        /\[FATAL PERSISTENCE CONFIG\].*Cloud Firestore credentials are required in production/
      );
    } finally {
      for (const key of savedKeys) {
        if (backup[key] !== undefined) process.env[key] = backup[key];
      }
    }
  });

  it('2. Firebase Admin env-var credential resolver validates formats securely without leaking secrets', () => {
    const fakeKey = '-----BEGIN PRIVATE KEY-----\\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSj\\n-----END PRIVATE KEY-----\\n';

    // Discrete env vars
    const discrete = resolveFirebaseAdminConfig({
      FIREBASE_PROJECT_ID: 'agrimarket-prod-01',
      FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@agrimarket-prod-01.iam.gserviceaccount.com',
      FIREBASE_PRIVATE_KEY: fakeKey,
      FIREBASE_DATABASE_ID: 'agri-prod-db',
    });
    assert.ok(discrete);
    assert.equal(discrete.mode, 'service-account-env');
    assert.equal(discrete.projectId, 'agrimarket-prod-01');
    assert.equal(discrete.databaseId, 'agri-prod-db');
    assert.ok(discrete.serviceAccount?.privateKey?.includes('\n'));

    // Base64-encoded FIREBASE_SERVICE_ACCOUNT_JSON
    const saJson = JSON.stringify({
      project_id: 'agrimarket-b64',
      client_email: 'sa@agrimarket-b64.iam.gserviceaccount.com',
      private_key: '-----BEGIN PRIVATE KEY-----\nTEST\n-----END PRIVATE KEY-----\n',
    });
    const b64 = resolveFirebaseAdminConfig({
      FIREBASE_SERVICE_ACCOUNT_JSON: Buffer.from(saJson, 'utf8').toString('base64'),
    });
    assert.ok(b64);
    assert.equal(b64.mode, 'service-account-json');
    assert.equal(b64.projectId, 'agrimarket-b64');

    // Malformed private key MUST throw without printing the raw secret
    const badSecret = 'SUPER_SECRET_INVALID_KEY_MATERIAL_99999';
    assert.throws(
      () =>
        resolveFirebaseAdminConfig({
          FIREBASE_PROJECT_ID: 'p1',
          FIREBASE_CLIENT_EMAIL: 'a@b.iam.gserviceaccount.com',
          FIREBASE_PRIVATE_KEY: badSecret,
        }),
      (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        return msg.includes('PEM private key') && !msg.includes(badSecret);
      }
    );

    assert.equal(hasFirebaseAdminCredentials({}), false);
    assert.equal(
      hasFirebaseAdminCredentials({
        FIREBASE_PROJECT_ID: 'p1',
        FIREBASE_CLIENT_EMAIL: 'a@b.iam.gserviceaccount.com',
        FIREBASE_PRIVATE_KEY: fakeKey,
      }),
      true
    );
  });

  it('3. Production CSP hardens script-src by removing unsafe-inline and unsafe-eval', () => {
    const prodCsp = buildContentSecurityPolicy(true);
    const scriptDirective = prodCsp
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith('script-src '));
    assert.ok(scriptDirective, 'Production CSP must declare script-src');
    assert.ok(!scriptDirective.includes("'unsafe-inline'"), 'script-src must not allow unsafe-inline in production');
    assert.ok(!scriptDirective.includes("'unsafe-eval'"), 'script-src must not allow unsafe-eval in production');
    assert.ok(scriptDirective.includes("'self'"));
    assert.ok(scriptDirective.includes('https://apis.google.com'));
  });

  it('4. Security RBAC: GET /api/security/events is strictly Admin-only (401/403/200)', async () => {
    // Register Farmer 1, Farmer 2, Buyer and log in as Admin
    const f1 = await apiJson(server.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Phase3 Farmer One',
        phone: '9847011111',
        password: 'FarmerOne#2026',
        role: 'farmer',
        consentAccepted: true,
      },
    });
    assert.equal(f1.status, 201);
    farmer1Token = f1.data.token as string;

    const f2 = await apiJson(server.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Phase3 Farmer Two',
        phone: '9847022222',
        password: 'FarmerTwo#2026',
        role: 'farmer',
        consentAccepted: true,
      },
    });
    assert.equal(f2.status, 201);
    farmer2Token = f2.data.token as string;

    const buy = await apiJson(server.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Phase3 Buyer Desk',
        phone: '9847033333',
        password: 'BuyerDesk#2026',
        role: 'buyer',
        consentAccepted: true,
      },
    });
    assert.equal(buy.status, 201);
    buyerToken = buy.data.token as string;

    const adm = await apiJson(server.baseUrl, '/api/auth/admin/login', {
      method: 'POST',
      body: { passcode: 'Phase3Admin#2026' },
    });
    assert.equal(adm.status, 200);
    adminToken = adm.data.token as string;

    // Unauthenticated -> 401
    const unauth = await apiJson(server.baseUrl, '/api/security/events');
    assert.equal(unauth.status, 401);

    // Farmer -> 403
    const asFarmer = await apiJson(server.baseUrl, '/api/security/events', { token: farmer1Token });
    assert.equal(asFarmer.status, 403);

    // Buyer -> 403
    const asBuyer = await apiJson(server.baseUrl, '/api/security/events', { token: buyerToken });
    assert.equal(asBuyer.status, 403);

    // Admin -> 200
    const asAdmin = await apiJson(server.baseUrl, '/api/security/events', { token: adminToken });
    assert.equal(asAdmin.status, 200);
    assert.equal(asAdmin.data.source, 'LIVE_SERVER_EVENTS');
    assert.ok(Array.isArray(asAdmin.data.events));
  });

  it('5. Security RBAC & Ownership Isolation: GET /api/iot/readings enforces Farmer/Admin auth and device ownership', async () => {
    // Provision one ESP32 device for Farmer 1 and one for Farmer 2
    const d1 = await apiJson(server.baseUrl, '/api/iot/devices', {
      method: 'POST',
      token: farmer1Token,
      body: { label: 'Guntur-Node-F1', district: 'Guntur' },
    });
    assert.equal(d1.status, 201);
    farmer1DeviceId = d1.data.deviceId as string;
    farmer1DeviceKey = d1.data.deviceKey as string;

    const d2 = await apiJson(server.baseUrl, '/api/iot/devices', {
      method: 'POST',
      token: farmer2Token,
      body: { label: 'Warangal-Node-F2', district: 'Warangal' },
    });
    assert.equal(d2.status, 201);
    farmer2DeviceId = d2.data.deviceId as string;
    farmer2DeviceKey = d2.data.deviceKey as string;

    // Ingest one telemetry packet from each device
    const r1 = await apiJson(server.baseUrl, '/api/iot/readings', {
      method: 'POST',
      headers: { 'x-device-id': farmer1DeviceId, 'x-device-key': farmer1DeviceKey },
      body: { moisture: 55, temp: 31, humidity: 62, ph: 6.7 },
    });
    assert.equal(r1.status, 201);

    const r2 = await apiJson(server.baseUrl, '/api/iot/readings', {
      method: 'POST',
      headers: { 'x-device-id': farmer2DeviceId, 'x-device-key': farmer2DeviceKey },
      body: { moisture: 48, temp: 33, humidity: 58, ph: 6.9 },
    });
    assert.equal(r2.status, 201);

    // Unauthenticated -> 401
    const unauth = await apiJson(server.baseUrl, '/api/iot/readings');
    assert.equal(unauth.status, 401);

    // Buyer -> 403
    const asBuyer = await apiJson(server.baseUrl, '/api/iot/readings', { token: buyerToken });
    assert.equal(asBuyer.status, 403);

    // Farmer 1 list only returns Farmer 1's device readings
    const f1All = await apiJson(server.baseUrl, '/api/iot/readings', { token: farmer1Token });
    assert.equal(f1All.status, 200);
    const f1Readings = f1All.data.readings as Array<{ deviceId: string }>;
    assert.equal(f1Readings.length, 1);
    assert.equal(f1Readings[0].deviceId, farmer1DeviceId);

    // Farmer 2 requesting Farmer 1's explicit ?deviceId -> 403 Forbidden!
    const crossDevice = await apiJson(
      server.baseUrl,
      `/api/iot/readings?deviceId=${farmer1DeviceId}`,
      { token: farmer2Token }
    );
    assert.equal(crossDevice.status, 403);

    // Admin sees readings from both farmers' devices
    const adminAll = await apiJson(server.baseUrl, '/api/iot/readings', { token: adminToken });
    assert.equal(adminAll.status, 200);
    assert.equal((adminAll.data.readings as unknown[]).length, 2);
  });

  it('6. Procurement commit persistence failure rolls back in-memory state and returns explicit HTTP 503', async () => {
    const beforeSeasonal = await apiJson(server.baseUrl, '/api/procurement/seasonal?district=Guntur');
    assert.equal(beforeSeasonal.status, 200);
    const beforeCount = (beforeSeasonal.data.records as unknown[]).length;

    // Simulate Cloud Firestore write outage
    firestoreStore.failWrites = true;

    const failedImport = await apiJson(server.baseUrl, '/api/procurement/import', {
      method: 'POST',
      token: adminToken,
      body: {
        fileName: 'outage_rollback_test.csv',
        csvText: [
          'District,Commodity,Season,Qty(MTs),No of Farmers,Amount(Rs)',
          'Guntur,Redgram,Kharif-Outage-2026,88.5,24,6195000',
        ].join('\n'),
        datasetType: 'seasonal',
        mode: 'commit',
      },
    });
    assert.equal(failedImport.status, 503);
    assert.equal(failedImport.data.code, 'PERSISTENCE_UNAVAILABLE');

    // Restore Firestore health and verify in-memory state was cleanly rolled back (no phantom record!)
    firestoreStore.failWrites = false;
    const seasonalCheck = await apiJson(server.baseUrl, '/api/procurement/seasonal?district=Guntur');
    assert.equal(seasonalCheck.status, 200);
    const records = seasonalCheck.data.records as Array<{ season: string }>;
    assert.equal(records.length, beforeCount);
    assert.equal(
      records.some((r) => r.season === 'Kharif-Outage-2026'),
      false,
      'Rolled-back record must not remain in memory'
    );

    // Health check reports degraded 503 during read outage
    firestoreStore.failAllOps = true;
    const degradedHealth = await apiJson(server.baseUrl, '/api/health');
    assert.equal(degradedHealth.status, 503);
    assert.equal(degradedHealth.data.status, 'degraded');
    firestoreStore.failAllOps = false;
  });

  it('7. Complete idempotent migration transfers ALL Phase 1, Phase 2, and Procurement collections to Cloud Firestore with zero duplicates', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agrimarket-phase3-mig-'));
    try {
      const legacyPhase1Path = path.join(tmpDir, 'phase1-store.json');
      const legacyProcPath = path.join(tmpDir, 'procurement-store.json');

      // Seed a legacy local phase1-store.json with Phase 1 + ALL 5 Phase 2 collections
      const fileRepo = new PersistentFilePhase1Repository(legacyPhase1Path);
      const seedRes = await fileRepo.migrateLegacySnapshot({
        users: [
          {
            id: 'mig_user_1',
            name: 'Migrated Farmer',
            phone: '9846011111',
            role: 'farmer',
            saltHex: '00112233445566778899aabbccddeeff',
            passwordHashHex: 'abcd1234',
            consentAt: '2026-01-01T00:00:00.000Z',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        farmerListings: [
          {
            id: 'mig_lst_1',
            ownerUserId: 'mig_user_1',
            farmerName: 'Migrated Farmer',
            commodityId: 'chilli',
            variety: 'Teja',
            district: 'Guntur',
            mandi: 'Guntur Mirchi Yard',
            quantityQuintals: 25,
            expectedPriceRsQ: 19000,
            status: 'open',
            createdAt: '2026-01-02T00:00:00.000Z',
            updatedAt: '2026-01-02T00:00:00.000Z',
          },
        ],
        soilReports: [
          {
            id: 'mig_soil_1',
            ownerUserId: 'mig_user_1',
            district: 'Guntur',
            commodityId: 'chilli',
            nitrogen: 210,
            phosphorus: 25,
            potassium: 230,
            ph: 6.8,
            ec: 0.6,
            moisture: 55,
            testDate: '2025-11-01',
            retestRecommended: false,
            summaryNote: 'Balanced reference band',
            createdAt: '2026-01-03T00:00:00.000Z',
          },
        ],
        leafDiagnoses: [
          {
            id: 'mig_diag_1',
            ownerUserId: 'mig_user_1',
            cropName: 'Chilli',
            district: 'Guntur',
            category: 'PEST_STRESS',
            primaryLabel: 'Leaf Curl Virus',
            confidencePct: 84,
            uncertainGateTriggered: false,
            visualObservations: 'Upward leaf curling.',
            soilLinkageCauses: ['Balanced NPK'],
            ipmSteps: ['Yellow sticky traps'],
            officerAdvice: 'Confirm with RBK officer before pesticide spray.',
            createdAt: '2026-01-04T00:00:00.000Z',
          },
        ],
        insuranceDrafts: [
          {
            id: 'mig_ins_1',
            ownerUserId: 'mig_user_1',
            farmerName: 'Migrated Farmer',
            state: 'Andhra Pradesh',
            district: 'Guntur',
            cropName: 'Chilli',
            season: 'Kharif',
            areaHectares: 1.5,
            sumInsuredRs: 120000,
            farmerPremiumRs: 2400,
            status: 'prepared_not_submitted',
            portalUrl: 'https://pmfby.gov.in/',
            createdAt: '2026-01-05T00:00:00.000Z',
          },
        ],
        securityEvents: [
          {
            id: 'mig_sec_1',
            at: '2026-01-06T00:00:00.000Z',
            category: 'AUTH',
            action: 'LEGACY_MIGRATED_EVENT',
            httpStatus: 200,
            detail: 'Migrated audit trail entry',
          },
        ],
      });
      assert.equal(seedRes.migratedRecords, 6, 'Local file repo migrateLegacySnapshot must include all Phase 2 collections');

      // Seed a legacy procurement-store.json with a custom imported record
      fs.writeFileSync(
        legacyProcPath,
        JSON.stringify({
          version: 1,
          updatedAt: '2026-01-07T00:00:00.000Z',
          seasonalRecords: [
            {
              id: 'mig_proc_seasonal_1',
              district: 'Guntur',
              commodity: 'Redgram',
              season: 'Kharif-Migrated-2026',
              quantityMt: 42.5,
              farmersCount: 19,
              amountRs: 2975000,
              sourceFile: 'legacy_import.csv',
              sourceHash: 'abc123',
              verificationStatus: 'UNVERIFIED_IMPORT',
              importedAt: '2026-01-07T00:00:00.000Z',
              rowHash: 'unique_row_hash_mig_001',
            },
          ],
          rbkRecords: [],
          importHistory: [
            {
              id: 'mig_imp_1',
              fileName: 'legacy_import.csv',
              datasetType: 'seasonal',
              sha256: 'abc123',
              totalRows: 1,
              importedRows: 1,
              duplicateRows: 0,
              rejectedRows: 0,
              verificationStatus: 'UNVERIFIED_IMPORT',
              importedBy: 'District Admin',
              importedAt: '2026-01-07T00:00:00.000Z',
              notes: 'Legacy import history entry',
            },
          ],
        }),
        'utf8'
      );

      // Run idempotent JSON -> Cloud Firestore migration TWICE
      const targetStore = new InMemoryFirestoreDocumentStore();
      const targetPhase1Repo = new FirestorePhase1Repository(targetStore);
      const targetProcAdapter = new FirestoreProcurementStore(targetStore);
      const targetProcService = new ProcurementService(process.cwd(), {
        adapter: targetProcAdapter,
        deferInit: true,
      });
      await targetProcService.ready();

      const firstRun = await migrateLocalJsonToFirestore({
        dataStoreDir: tmpDir,
        phase1Repo: targetPhase1Repo,
        procurementService: targetProcService,
      });
      assert.equal(firstRun.phase1MigratedRecords, 6);
      assert.equal(firstRun.procurementSeasonalAdded, 1);
      assert.equal(firstRun.procurementHistoryAdded, 1);

      const secondRun = await migrateLocalJsonToFirestore({
        dataStoreDir: tmpDir,
        phase1Repo: targetPhase1Repo,
        procurementService: targetProcService,
      });
      assert.equal(secondRun.phase1MigratedRecords, 0, 'Repeat migration must not create Phase 1/2 duplicates');
      assert.equal(secondRun.procurementSeasonalAdded, 0, 'Repeat migration must not create seasonal duplicates');
      assert.equal(secondRun.procurementHistoryAdded, 0, 'Repeat migration must not create history duplicates');

      // Verify migrated data exists in target Firestore repositories
      const verifyRepo = new FirestorePhase1Repository(targetStore);
      assert.equal((await verifyRepo.listFarmerListings('mig_user_1')).length, 1);
      assert.equal((await verifyRepo.listSoilReports('mig_user_1')).length, 1);
      assert.equal((await verifyRepo.listLeafDiagnoses('mig_user_1')).length, 1);
      assert.equal((await verifyRepo.listInsuranceDrafts('mig_user_1')).length, 1);
      assert.equal((await verifyRepo.listSecurityEvents(10)).length, 1);

      const verifyProc = new FirestoreProcurementStore(targetStore);
      const loadedProc = await verifyProc.load();
      assert.ok(loadedProc);
      assert.ok(loadedProc.seasonalRecords.some((r) => r.season === 'Kharif-Migrated-2026'));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
