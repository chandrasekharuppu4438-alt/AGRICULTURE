import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type http from 'node:http';
import { createApp } from '../server.ts';
import {
  FirestorePhase1Repository,
  InMemoryFirestoreDocumentStore,
} from '../server/firestoreRepository.ts';
import { FirestoreProcurementStore } from '../server/firestoreProcurementStore.ts';
import { resolveFirebaseAdminConfig } from '../server/firestoreAdmin.ts';
import { ProcurementService } from '../server/procurementService.ts';
import {
  buildReferenceSeries,
  computeShortTermForecast,
  evaluateForecastModelsWalkForward,
} from '../src/lib/analyticsEngine.ts';

async function startServer(opts: Parameters<typeof createApp>[0]) {
  const { app } = await createApp({ skipFrontend: true, ...opts });
  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}

async function apiJson(
  baseUrl: string,
  route: string,
  opts: { method?: string; body?: unknown; token?: string; headers?: Record<string, string> } = {}
) {
  const res = await fetch(`${baseUrl}${route}`, {
    method: opts.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.headers || {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, json };
}

describe('Final Production Readiness — Security, CORS, Firestore Config, Data Integrity & ML Walk-Forward CV', () => {
  it('1. Security headers, X-Powered-By removal, and strict APP_URL CORS policy', async () => {
    const memStore = new InMemoryFirestoreDocumentStore();
    const server = await startServer({
      isProd: true,
      appUrl: 'https://agriculture-bh80.onrender.com',
      authTokenSecret: 'final-prod-secret-key-at-least-32-chars-long-001',
      adminPasscode: 'FinalProdAdmin#2026',
      firestoreStore: memStore,
      phase1Repository: new FirestorePhase1Repository(memStore),
      procurementAdapter: new FirestoreProcurementStore(memStore),
    });

    try {
      const health = await apiJson(server.baseUrl, '/api/health', {
        headers: { Origin: 'https://agriculture-bh80.onrender.com' },
      });
      assert.equal(health.status, 200);
      assert.equal(health.headers.get('x-powered-by'), null, 'X-Powered-By must be disabled');
      assert.equal(
        health.headers.get('access-control-allow-origin'),
        'https://agriculture-bh80.onrender.com',
        'Configured APP_URL origin must be echoed (never wildcard *)'
      );
      assert.ok(health.headers.get('strict-transport-security')?.includes('max-age=31536000'));
      assert.ok(!health.headers.get('content-security-policy')?.includes("'unsafe-eval'"));

      // Untrusted cross-origin preflight must be rejected with 403 and no wildcard header
      const badPreflight = await fetch(`${server.baseUrl}/api/auth/login`, {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil-attacker.example' },
      });
      assert.equal(badPreflight.status, 403);
      assert.equal(badPreflight.headers.get('access-control-allow-origin'), null);

      // Untrusted cross-origin POST must be blocked with 403
      const badPost = await apiJson(server.baseUrl, '/api/auth/login', {
        method: 'POST',
        headers: { Origin: 'https://evil-attacker.example' },
        body: { phone: '9848011122', password: 'Password123' },
      });
      assert.equal(badPost.status, 403);
    } finally {
      await server.close();
    }
  });

  it('2. WAF test & resolve endpoints enforce Admin RBAC and rate limiting', async () => {
    const memStore = new InMemoryFirestoreDocumentStore();
    const server = await startServer({
      isProd: true,
      authTokenSecret: 'final-prod-secret-key-at-least-32-chars-long-002',
      adminPasscode: 'FinalProdAdmin#2026',
      firestoreStore: memStore,
      phase1Repository: new FirestorePhase1Repository(memStore),
      procurementAdapter: new FirestoreProcurementStore(memStore),
      rateLimitOverrides: { windowMs: 60_000, aiMax: 2, securityMax: 25 },
    });

    try {
      // Register a farmer user
      const farmerReg = await apiJson(server.baseUrl, '/api/auth/register', {
        method: 'POST',
        body: {
          name: 'Ravi Kumar',
          phone: '9848022233',
          password: 'FarmerPass#2026',
          role: 'farmer',
          consentAccepted: true,
        },
      });
      assert.equal(farmerReg.status, 201);
      const farmerToken = String(farmerReg.json.token);

      // Sign in as admin
      const adminLogin = await apiJson(server.baseUrl, '/api/auth/admin/login', {
        method: 'POST',
        body: { passcode: 'FinalProdAdmin#2026' },
      });
      assert.equal(adminLogin.status, 200);
      const adminToken = String(adminLogin.json.token);

      // Unauthenticated calls to WAF test and resolve MUST be 401
      const unauthWaf = await apiJson(server.baseUrl, '/api/security/waf-test', {
        method: 'POST',
        body: { resetWindow: true },
      });
      assert.equal(unauthWaf.status, 401);

      const unauthResolve = await apiJson(server.baseUrl, '/api/security/resolve', {
        method: 'POST',
        body: { incidentId: 'INC-123', vector: 'SQL_INJECTION' },
      });
      assert.equal(unauthResolve.status, 401);

      // Farmer calls to WAF test and resolve MUST be 403 Forbidden (not WAF signature match)
      const farmerWaf = await apiJson(server.baseUrl, '/api/security/waf-test', {
        method: 'POST',
        token: farmerToken,
        body: { payload: 'hello' },
      });
      assert.equal(farmerWaf.status, 403);
      assert.equal(farmerWaf.json.blocked, undefined);

      const farmerResolve = await apiJson(server.baseUrl, '/api/security/resolve', {
        method: 'POST',
        token: farmerToken,
        body: { incidentId: 'INC-123', vector: 'SQL_INJECTION' },
      });
      assert.equal(farmerResolve.status, 403);

      // Admin can execute WAF SQLi probe (403 blocked:true), clean probe (200), resetWindow (200), and resolve (200 CLR-*)
      const adminSqli = await apiJson(server.baseUrl, '/api/security/waf-test', {
        method: 'POST',
        token: adminToken,
        body: { payload: "' OR '1'='1' UNION SELECT * FROM users --", probeMode: 'audit' },
      });
      assert.equal(adminSqli.status, 403);
      assert.equal(adminSqli.json.blocked, true);
      assert.equal(adminSqli.json.matchedRule, 'WAF-SQLI-01');

      const adminClean = await apiJson(server.baseUrl, '/api/security/waf-test', {
        method: 'POST',
        token: adminToken,
        body: { payload: 'Guntur Tomato price query', probeMode: 'audit' },
      });
      assert.equal(adminClean.status, 200);
      assert.equal(adminClean.json.blocked, false);

      const adminResolve = await apiJson(server.baseUrl, '/api/security/resolve', {
        method: 'POST',
        token: adminToken,
        body: { incidentId: 'INC-PROD-01', vector: 'SQL_INJECTION', ledgerMerkleRoot: 'abcdef123456' },
      });
      assert.equal(adminResolve.status, 200);
      assert.equal(adminResolve.json.cleared, true);
      assert.ok(String(adminResolve.json.clearanceToken || '').startsWith('CLR-'));

      // Verify Gemini rate limiter applies across distinct /api/gemini/* endpoints (fast validation probes, zero upstream latency)
      const g1 = await apiJson(server.baseUrl, '/api/gemini/leaf-screen', {
        method: 'POST',
        body: { imageBase64: 'JVBERi0xLjQ=', mimeType: 'application/pdf', commodity: 'Tomato', lang: 'en' },
      });
      const g2 = await apiJson(server.baseUrl, '/api/gemini/chat', {
        method: 'POST',
        body: { message: '', lang: 'en' },
      });
      const g3 = await apiJson(server.baseUrl, '/api/gemini/brief', {
        method: 'POST',
        body: { lang: 'en', context: {} },
      });
      assert.notEqual(g1.status, 429);
      assert.notEqual(g2.status, 429);
      assert.equal(g3.status, 429, '3rd request across /api/gemini/* must trigger shared aiRateLimiter');
    } finally {
      await server.close();
    }
  });

  it('3. AGMARKNET proxy validates state and never fabricates records when key is unset', async () => {
    const prevKey = process.env.DATA_GOV_API_KEY;
    delete process.env.DATA_GOV_API_KEY;
    const memStore = new InMemoryFirestoreDocumentStore();
    const server = await startServer({
      isProd: false,
      firestoreStore: memStore,
      phase1Repository: new FirestorePhase1Repository(memStore),
      procurementAdapter: new FirestoreProcurementStore(memStore),
    });

    try {
      const badState = await apiJson(server.baseUrl, '/api/agmarknet?state=Karnataka');
      assert.equal(badState.status, 400);

      const noKey = await apiJson(
        server.baseUrl,
        '/api/agmarknet?state=Andhra%20Pradesh&district=Guntur&commodity=Dry%20Chilli'
      );
      assert.equal(noKey.status, 503);
      assert.equal(noKey.json.configured, false);
      assert.deepEqual(noKey.json.records, []);
      assert.ok(String(noKey.json.sourceAttribution || '').includes('9ef84268-d588-465a-a308-a864a43d0070'));
    } finally {
      if (prevKey !== undefined) process.env.DATA_GOV_API_KEY = prevKey;
      await server.close();
    }
  });

  it('4. Firebase Admin FIREBASE_SERVICE_ACCOUNT_JSON parsing (raw, base64, default vs named DB, malformed)', () => {
    const sampleSa = {
      project_id: 'agrimarket-intelligence-ai',
      client_email: 'agrimarket-backend@agrimarket-intelligence-ai.iam.gserviceaccount.com',
      private_key: '-----BEGIN PRIVATE KEY-----\\nTESTKEY\\n-----END PRIVATE KEY-----\\n',
    };
    const rawJson = JSON.stringify(sampleSa);
    const b64Json = Buffer.from(rawJson, 'utf8').toString('base64');

    const parsedRaw = resolveFirebaseAdminConfig({
      FIREBASE_SERVICE_ACCOUNT_JSON: rawJson,
      FIREBASE_DATABASE_ID: '(default)',
    });
    assert.ok(parsedRaw);
    assert.equal(parsedRaw.mode, 'service-account-json');
    assert.equal(parsedRaw.projectId, 'agrimarket-intelligence-ai');
    assert.equal(parsedRaw.databaseId, undefined, '(default) normalizes to undefined');
    assert.ok(parsedRaw.serviceAccount?.privateKey?.includes('\nTESTKEY\n'));

    const parsedB64 = resolveFirebaseAdminConfig({
      FIREBASE_SERVICE_ACCOUNT_JSON: b64Json,
      FIREBASE_DATABASE_ID: 'ap-prod-db',
    });
    assert.ok(parsedB64);
    assert.equal(parsedB64.databaseId, 'ap-prod-db');

    assert.throws(() =>
      resolveFirebaseAdminConfig({ FIREBASE_SERVICE_ACCOUNT_JSON: 'not-valid-json' })
    );
  });

  it('5. Official APMARKFED CSV datasets are bit-for-bit preserved and pass full data-quality audit', async () => {
    const expectedHashes: Record<string, string> = {
      'public/assets/aistudio/Seasonwiseprocurementdetails2023_4e30798f.csv':
        '4e30798f6ef826f720d3b88389b2dde579d50c27837b0fe07176bfecc70ab430',
      'public/assets/aistudio/RBKWisefarmerdata_a9753fba.csv':
        'a9753fbac22cc63c9aab9cac6d68cbd49bef9cfbae8ecbd955cf1150cdf25d7b',
      'public/assets/aistudio/Seasonwiseprocurementdetails2023_0_3db143d2.csv':
        '3db143d2e1fbb8a100b225f46b2713d24eb711d73d6e7fff125d22077fba3a28',
    };

    for (const [relPath, expectedSha] of Object.entries(expectedHashes)) {
      const absPath = path.resolve(process.cwd(), relPath);
      const buf = fs.readFileSync(absPath);
      const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
      assert.equal(actualSha, expectedSha, `SHA-256 mismatch for official dataset ${relPath}`);
    }

    const memStore = new InMemoryFirestoreDocumentStore();
    const service = new ProcurementService(process.cwd(), {
      adapter: new FirestoreProcurementStore(memStore),
      deferInit: true,
    });
    await service.ready();

    const overview = service.getOverview();
    assert.equal(overview.stateScope.recordCount, 97);
    assert.equal(overview.rbkScope.recordCount, 2170);
    assert.ok(overview.rbkScope.multiLotRbkSeasonGroups > 0, 'Multi-lot RBK procurement groups must be preserved');
    assert.ok(overview.stateScope.districtCount >= 10);
    assert.ok(overview.rbkScope.districtCount >= 10);
    assert.ok(overview.stateScope.totalQty > 0);
    assert.ok(overview.rbkScope.totalAmountRs > 0);

    // Re-importing the duplicate seasonal file must insert 0 new rows
    const dupCsv = fs.readFileSync(
      path.resolve(process.cwd(), 'public/assets/aistudio/Seasonwiseprocurementdetails2023_0_3db143d2.csv'),
      'utf8'
    );
    const dupRes = await service.ingestCsv({
      requestedDatasetType: 'seasonal',
      fileName: 'Seasonwiseprocurementdetails2023_0_3db143d2.csv',
      csvText: dupCsv,
      mode: 'commit',
      actorName: 'audit-test',
    });
    assert.equal(dupRes.validNewCount, 0);
    assert.equal(dupRes.duplicateFileDetected, true);
  });

  it('6. Leakage-free multi-horizon ML walk-forward evaluation across 5 target AP crops (7d, 15d, 30d)', () => {
    const targets: { commodityId: string; district: string; mandi: string }[] = [
      { commodityId: 'tomato', district: 'Annamayya', mandi: 'Madanapalle Tomato Yard' },
      { commodityId: 'onion', district: 'Kurnool', mandi: 'Kurnool Onion Yard' },
      { commodityId: 'dry_chilli', district: 'Guntur', mandi: 'Guntur Mirchi Yard' },
      { commodityId: 'paddy', district: 'Kakinada', mandi: 'Kakinada Grain Yard' },
      { commodityId: 'maize', district: 'East Godavari', mandi: 'Rajahmundry Rural Yard' },
    ];

    for (const target of targets) {
      const rows = buildReferenceSeries('Andhra Pradesh', target.district, target.mandi, target.commodityId);
      assert.ok(rows.length >= 1800, `Expected 5Y daily series for ${target.commodityId}`);

      const f15 = computeShortTermForecast(rows, 15);
      assert.equal(f15.horizonDays, 15);
      assert.ok(f15.benchmarks.length >= 5, 'Should evaluate 5 candidate models');
      assert.ok(f15.selectedModel, 'Must select active model by out-of-sample RMSE');
      assert.ok(f15.benchmarks.some((b) => b.model.includes('(Active)')), 'One forecast model must be marked Active');
      assert.ok(f15.benchmarks[0].rmse <= f15.benchmarks[f15.benchmarks.length - 1].rmse);

      const multi = evaluateForecastModelsWalkForward(rows, [7, 15, 30]);
      assert.equal(multi.length, 3);
      for (const hEval of multi) {
        assert.ok(hEval.originsEvaluated >= 8, `Expected >=8 walk-forward origins for ${target.commodityId} ${hEval.horizonDays}d`);
        assert.ok(hEval.models.length === 5);
        for (const m of hEval.models) {
          assert.ok(Number.isFinite(m.mae) && m.mae >= 0);
          assert.ok(Number.isFinite(m.rmse) && m.rmse >= m.mae);
          assert.ok(Number.isFinite(m.mape) && m.mape >= 0);
          assert.ok(Number.isFinite(m.smape) && m.smape >= 0);
          assert.ok(Number.isFinite(m.rSquared));
        }
      }
    }
  });
});
