import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server.ts';
import { InMemoryFirestoreDocumentStore } from '../server/firestoreRepository.ts';
import {
  ARRIVAL_UNAVAILABLE_MESSAGE,
  MANDI_COLLECTIONS,
  MandiIngestionService,
  classifyAgmarknetHttpFailure,
  computeArrivalAnalytics,
  computeTargetCropCoverage,
  matchesAgmarknetCommodity,
  normalizeAgmarknetDate,
  normalizeCanonicalCommodity,
  normalizeRawAgmarknetRecord,
} from '../server/mandiIngestionService.ts';
import {
  WEATHER_COLLECTIONS,
  WeatherSnapshotStore,
  computeAgriWeatherAdvisory,
  degreesToCompass,
  parseOpenMeteoArchivePayload,
  parseOpenMeteoLivePayload,
  resolveSupportedDistrict,
  validateCoordinates,
} from '../server/weatherService.ts';
import {
  buildReferenceSeries,
  computeShortTermForecast,
  mergeOverlays,
} from '../src/lib/analyticsEngine.ts';
import { DISTRICTS } from '../src/data/masterData.ts';

const TEST_SECRET = 'four_module_sprint_secret_0123456789abcdef_verified';

async function startTempServer() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agrimarket-sprint-'));
  const firestoreStore = new InMemoryFirestoreDocumentStore();
  const { app } = await createApp({
    isProd: false,
    authTokenSecret: TEST_SECRET,
    adminPasscode: 'SprintAdmin#2026!',
    firestoreStore,
    dataStoreDir: tmpDir,
    skipFrontend: true,
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    firestoreStore,
    close: async () => {
      await new Promise<void>((resolve, reject) =>
        server.close((e?: Error) => (e ? reject(e) : resolve()))
      );
      await fs.rm(tmpDir, { recursive: true, force: true });
    },
  };
}

// =========================================================================
// MODULE 1: LIVE MANDI PRICES, CROP NORMALIZATION, ARRIVALS & FIRESTORE
// =========================================================================

test('Module 1.1: Strict crop normalization for 5 AP priority crops never merges unrelated crops', () => {
  assert.equal(normalizeCanonicalCommodity('Tomato'), 'Tomato');
  assert.equal(normalizeCanonicalCommodity('Onion'), 'Onion');
  assert.equal(normalizeCanonicalCommodity('Dry Chillies'), 'Dry Chilli');
  assert.equal(normalizeCanonicalCommodity('Red Chillies'), 'Dry Chilli');
  assert.equal(normalizeCanonicalCommodity('Chillies(Red)'), 'Dry Chilli');
  assert.equal(normalizeCanonicalCommodity('Paddy(Dhan)(Common)'), 'Paddy');
  assert.equal(normalizeCanonicalCommodity('Paddy(Common)'), 'Paddy');
  assert.equal(normalizeCanonicalCommodity('Maize'), 'Maize');

  // Must NEVER falsely merge unrelated commodities
  assert.notEqual(normalizeCanonicalCommodity('Green Chilli'), 'Dry Chilli');
  assert.notEqual(normalizeCanonicalCommodity('Onion Green'), 'Onion');
  assert.notEqual(normalizeCanonicalCommodity('Bengal Gram'), 'Paddy');

  assert.equal(matchesAgmarknetCommodity('Dry Chillies', 'Dry Chilli'), true);
  assert.equal(matchesAgmarknetCommodity('Green Chilli', 'Dry Chilli'), false);
  assert.equal(matchesAgmarknetCommodity('Onion Green', 'Onion'), false);
  assert.equal(matchesAgmarknetCommodity('Paddy(Common)', 'Paddy'), true);
});

test('Module 1.2: Date validation, record schema normalization, and zero fabricated arrival/price spread', () => {
  assert.equal(normalizeAgmarknetDate('25/12/2026'), '2026-12-25');
  assert.equal(normalizeAgmarknetDate('2026-12-25'), '2026-12-25');
  assert.equal(normalizeAgmarknetDate('31/02/2026'), null); // impossible date rejected
  assert.equal(normalizeAgmarknetDate('invalid-date'), null);

  // Record from official resource 9ef84268 (which omits arrival quantity column)
  const recordNoArrival = normalizeRawAgmarknetRecord(
    {
      state: 'Andhra Pradesh',
      district: 'Annamayya',
      market: 'Madanapalli APMC',
      commodity: 'Tomato',
      variety: 'Local',
      grade: 'FAQ',
      arrival_date: '25/12/2026',
      min_price: '1200',
      max_price: '1400',
      modal_price: '1300',
    },
    'Andhra Pradesh',
    new Date('2026-12-25T13:30:00Z')
  );

  assert.ok(recordNoArrival);
  assert.equal(recordNoArrival.arrivalDate, '2026-12-25');
  assert.equal(recordNoArrival.canonicalCommodity, 'Tomato');
  assert.equal(recordNoArrival.canonicalDistrict, 'Annamayya');
  assert.equal(recordNoArrival.grade, 'FAQ');
  assert.equal(recordNoArrival.unit, 'Rs/Quintal');
  assert.equal(recordNoArrival.arrivalQty, null); // Strictly null when omitted!
  assert.equal(recordNoArrival.arrivalUnit, null);
  assert.equal(recordNoArrival.arrivalsTonnes, undefined);
  assert.match(recordNoArrival.sourceRecordId, /^agm_[a-f0-9]{20}$/);
  assert.match(recordNoArrival.lastUpdatedIst, /IST$/);

  // Record with missing min/max must NOT fabricate +/-6% spread
  const recordOnlyModal = normalizeRawAgmarknetRecord(
    {
      state: 'Andhra Pradesh',
      district: 'Nandyal',
      market: 'Atmakur (Nandyal District) APMC',
      commodity: 'Paddy(Common)',
      variety: 'Sona Masuri (OLD)',
      arrival_date: '25/12/2026',
      modal_price: '2410',
    },
    'Andhra Pradesh'
  );
  assert.ok(recordOnlyModal);
  assert.equal(recordOnlyModal.canonicalDistrict, 'Kurnool');
  assert.equal(recordOnlyModal.canonicalCommodity, 'Paddy');
  assert.equal(recordOnlyModal.minPrice, 2410);
  assert.equal(recordOnlyModal.maxPrice, 2410);
});

test('Module 1.3: Arrival analytics explicitly reports unavailable when omitted and computes real metrics when present', () => {
  const withoutArrivals = [
    normalizeRawAgmarknetRecord(
      {
        state: 'Andhra Pradesh',
        district: 'Annamayya',
        market: 'Madanapalli APMC',
        commodity: 'Tomato',
        variety: 'Local',
        arrival_date: '25/12/2026',
        min_price: '1200',
        max_price: '1400',
        modal_price: '1300',
      },
      'Andhra Pradesh'
    )!,
  ];

  const emptyAnalytics = computeArrivalAnalytics(withoutArrivals);
  assert.equal(emptyAnalytics.arrivalsAvailable, false);
  assert.equal(emptyAnalytics.message, ARRIVAL_UNAVAILABLE_MESSAGE);
  assert.equal(emptyAnalytics.totalArrivalsTonnes, null);
  assert.equal(emptyAnalytics.priceArrivalCorrelation, null);

  // Now with verified arrival quantities
  const withArrivals = [
    normalizeRawAgmarknetRecord(
      {
        state: 'Andhra Pradesh',
        district: 'Guntur',
        market: 'Guntur Mirchi Yard',
        commodity: 'Dry Chillies',
        variety: 'Teja',
        arrival_date: '23/12/2026',
        min_price: '16000',
        max_price: '18500',
        modal_price: '17500',
        arrivals_in_qtl: '2500',
      },
      'Andhra Pradesh'
    )!,
    normalizeRawAgmarknetRecord(
      {
        state: 'Andhra Pradesh',
        district: 'Annamayya',
        market: 'Madanapalli APMC',
        commodity: 'Tomato',
        variety: 'Local',
        arrival_date: '24/12/2026',
        min_price: '1100',
        max_price: '1400',
        modal_price: '1300',
        arrivals_in_qtl: '6000',
      },
      'Andhra Pradesh'
    )!,
    normalizeRawAgmarknetRecord(
      {
        state: 'Andhra Pradesh',
        district: 'Kurnool',
        market: 'Kurnool Mandi Yard',
        commodity: 'Onion',
        variety: 'Red',
        arrival_date: '25/12/2026',
        min_price: '1800',
        max_price: '2400',
        modal_price: '2100',
        arrivals_in_qtl: '4200',
      },
      'Andhra Pradesh'
    )!,
  ];

  const realAnalytics = computeArrivalAnalytics(withArrivals);
  assert.equal(realAnalytics.arrivalsAvailable, true);
  assert.equal(realAnalytics.recordsWithArrivals, 3);
  assert.equal(realAnalytics.totalArrivalsTonnes, 1270); // (2500+6000+4200)/10
  assert.equal(realAnalytics.cropWiseArrivals.length, 3);
  assert.ok(realAnalytics.priceArrivalCorrelation !== null);
  assert.equal(realAnalytics.priceArrivalCorrelation!.sampleSize, 3);
});

test('Module 1.4: HTTP error classification covers 400, 401, 403, 404, 429, 500, and timeout cleanly', () => {
  assert.equal(classifyAgmarknetHttpFailure(400).code, 'BAD_REQUEST');
  assert.equal(classifyAgmarknetHttpFailure(401).code, 'UNAUTHORIZED');
  assert.equal(classifyAgmarknetHttpFailure(403).code, 'FORBIDDEN');
  assert.equal(classifyAgmarknetHttpFailure(404).code, 'NOT_FOUND');
  assert.equal(classifyAgmarknetHttpFailure(429).code, 'RATE_LIMITED');
  assert.equal(classifyAgmarknetHttpFailure(429).httpStatus, 429);
  assert.equal(classifyAgmarknetHttpFailure(500).code, 'UPSTREAM_SERVER_ERROR');

  const abortErr = Object.assign(new Error('Request aborted'), { name: 'AbortError' });
  assert.equal(classifyAgmarknetHttpFailure(0, abortErr).code, 'TIMEOUT');
  assert.equal(classifyAgmarknetHttpFailure(0, abortErr).httpStatus, 504);
});

test('Module 1.5: Immutable raw batch + deduplicated normalized Firestore ingestion & /api/mandi/verified query', async () => {
  const store = new InMemoryFirestoreDocumentStore();
  const service = new MandiIngestionService(store);

  const rawBatch = [
    {
      state: 'Andhra Pradesh',
      district: 'Annamayya',
      market: 'Madanapalli APMC',
      commodity: 'Tomato',
      variety: 'Local',
      grade: 'FAQ',
      arrival_date: '25/12/2026',
      min_price: '1200',
      max_price: '1400',
      modal_price: '1300',
    },
    {
      state: 'Andhra Pradesh',
      district: 'Nandyal',
      market: 'Atmakur (Nandyal District) APMC',
      commodity: 'Paddy(Common)',
      variety: 'Sona Masuri (OLD)',
      arrival_date: '25/12/2026',
      min_price: '2380',
      max_price: '2440',
      modal_price: '2410',
    },
    // Malformed row (modal_price = 0) should be rejected cleanly
    {
      state: 'Andhra Pradesh',
      district: 'Guntur',
      market: 'Guntur Yard',
      commodity: 'Maize',
      arrival_date: '25/12/2026',
      modal_price: '0',
    },
  ];

  // First ingest
  const first = await service.ingestRawBatch({
    state: 'Andhra Pradesh',
    filterUsed: 'filters[state.keyword]',
    httpStatus: 200,
    rawRecords: rawBatch,
  });
  assert.equal(first.summary.persistedToFirestore, true);
  assert.equal(first.summary.rawCount, 3);
  assert.equal(first.summary.validCount, 2);
  assert.equal(first.summary.rejectedCount, 1);
  assert.equal(first.summary.insertedCount, 2);
  assert.equal(first.summary.duplicateCount, 0);

  // Re-ingest exact same batch -> duplicates skipped!
  const second = await service.ingestRawBatch({
    state: 'Andhra Pradesh',
    filterUsed: 'filters[state.keyword]',
    httpStatus: 200,
    rawRecords: rawBatch,
  });
  assert.equal(second.summary.insertedCount, 0);
  assert.equal(second.summary.duplicateCount, 2);

  // Verify Firestore collections populated cleanly
  const persistedNorm = await store.listDocs(MANDI_COLLECTIONS.normalizedRecords);
  const persistedRaw = await store.listDocs(MANDI_COLLECTIONS.rawBatches);
  const persistedLogs = await store.listDocs(MANDI_COLLECTIONS.ingestionLogs);
  assert.equal(persistedNorm.length, 2);
  assert.equal(persistedRaw.length, 1);
  assert.equal(persistedLogs.length, 2);

  // Query filtering by crop & canonical district
  const tomatoRows = await service.queryVerifiedRecords({
    state: 'Andhra Pradesh',
    commodity: 'Tomato',
    district: 'Annamayya',
  });
  assert.equal(tomatoRows.length, 1);
  assert.equal(tomatoRows[0].market, 'Madanapalli APMC');

  const coverage = computeTargetCropCoverage(first.records);
  assert.equal(coverage.tomato, 1);
  assert.equal(coverage.paddy, 1);
  assert.equal(coverage.maize, 0);
});

// =========================================================================
// MODULE 4: WEATHER API INTEGRATION, AGRICULTURAL INTELLIGENCE & FORECASTING
// =========================================================================

test('Module 4.1: All 8 required Andhra Pradesh districts have verified coordinates', () => {
  const requiredApDistricts = [
    'Anantapur',
    'Annamayya',
    'East Godavari',
    'Guntur',
    'Krishna',
    'Kurnool',
    'Nellore',
    'Visakhapatnam',
  ];
  for (const name of requiredApDistricts) {
    const info = resolveSupportedDistrict(name);
    assert.ok(info, `District ${name} must be configured`);
    assert.equal(info.state, 'Andhra Pradesh');
    assert.equal(validateCoordinates(info.lat, info.lon), true);
    // Rough Andhra Pradesh bounding box check (12.5..19.2 N, 76.7..84.8 E)
    assert.ok(info.lat >= 12.5 && info.lat <= 19.2, `${name} latitude out of AP bounds`);
    assert.ok(info.lon >= 76.7 && info.lon <= 84.8, `${name} longitude out of AP bounds`);
  }
  assert.equal(validateCoordinates(999, 80), false);
  assert.equal(validateCoordinates(16, -200), false);
  assert.equal(degreesToCompass(0), 'N');
  assert.equal(degreesToCompass(90), 'E');
  assert.equal(degreesToCompass(225), 'SW');
});

test('Module 4.2: Open-Meteo live parser extracts extended variables, handles nulls, deduplicates dates, and computes agricultural advisory', async () => {
  const guntur = DISTRICTS.find((d) => d.name === 'Guntur')!;
  const mockOpenMeteoLive = {
    current: {
      time: '2026-12-25T19:00',
      temperature_2m: 37.4,
      relative_humidity_2m: 84,
      precipitation: 0.2,
      wind_speed_10m: 14.2,
      wind_direction_10m: 135,
      cloud_cover: 62,
      weather_code: 3,
    },
    hourly: {
      time: ['2026-12-25T18:00', '2026-12-25T19:00'],
      soil_moisture_0_to_1cm: [0.21, 0.245],
      soil_moisture_1_to_3cm: [0.23, 0.262],
    },
    daily: {
      time: ['2026-12-25', '2026-12-25', '2026-12-26', '2026-12-27'], // includes duplicate date!
      weather_code: [3, 3, 61, 80],
      temperature_2m_max: [38.2, 99.9, 36.1, 34.0],
      temperature_2m_min: [24.5, 10.0, 23.8, 22.9],
      precipitation_sum: [0.5, 0.5, 18.4, 22.0],
      precipitation_probability_max: [20, 20, 82, 75],
      wind_speed_10m_max: [18.0, 18.0, 24.5, 19.2],
      wind_direction_10m_dominant: [140, 140, 155, 160],
    },
  };

  const parsed = parseOpenMeteoLivePayload(mockOpenMeteoLive, guntur, new Date('2026-12-25T13:30:00Z'));
  assert.ok(parsed);
  assert.equal(parsed.district, 'Guntur');
  assert.equal(parsed.current.windDirectionDeg, 135);
  assert.equal(parsed.current.windDirectionCompass, 'SE');
  assert.equal(parsed.current.cloudCoverPct, 62);
  assert.equal(parsed.current.soilMoisture0to1, 0.245);
  assert.equal(parsed.current.soilMoisture1to3, 0.262);
  assert.equal(parsed.daily.length, 3); // duplicate 2026-12-25 deduplicated!
  assert.equal(parsed.daily[0].tempMaxC, 38.2);
  assert.match(parsed.fetchedAtUtc, /Z$/);
  assert.match(parsed.displayTimeIst, /IST$/);

  // Agricultural risk advisory check
  assert.equal(parsed.agriAdvisory.heatStressLevel, 'HIGH');
  assert.equal(parsed.agriAdvisory.humidityFungalRisk, 'HIGH');
  assert.equal(parsed.agriAdvisory.harvestWindowSuitability, 'UNFAVORABLE');
  assert.equal(parsed.agriAdvisory.rainfall7dTotalMm, 40.9);
  assert.match(parsed.agriAdvisory.disclaimer, /do not imply guaranteed causal price movement/i);

  // Verify Firestore snapshot persistence & reload
  const store = new InMemoryFirestoreDocumentStore();
  const snapStore = new WeatherSnapshotStore(store);
  const saved = await snapStore.saveLiveSnapshot(parsed);
  assert.equal(saved, true);
  const reloaded = await snapStore.loadLiveSnapshot('Guntur');
  assert.ok(reloaded);
  assert.equal(reloaded.current.tempC, 37.4);
  const docs = await store.listDocs(WEATHER_COLLECTIONS.snapshots);
  assert.equal(docs.length, 1);

  // Missing essential live fields must return null (never fabricate!)
  assert.equal(parseOpenMeteoLivePayload({ current: {}, daily: {} }, guntur), null);
});

test('Module 4.3: Open-Meteo archive parser removes missing values and duplicates without fabrication', () => {
  const guntur = DISTRICTS.find((d) => d.name === 'Guntur')!;
  const mockArchive = {
    daily: {
      time: ['2025-10-01', '2025-10-01', '2025-10-02', '2025-10-03'],
      temperature_2m_mean: [28.0, 28.0, null, 29.5],
      temperature_2m_max: [31.0, 31.0, 32.0, 33.8],
      temperature_2m_min: [24.3, 24.3, 25.0, 26.1],
      precipitation_sum: [5.5, 5.5, 1.0, 0.2],
      wind_speed_10m_max: [17.8, 17.8, 15.0, 16.0],
      relative_humidity_2m_mean: [74, 74, 71, 68],
    },
  };

  const parsed = parseOpenMeteoArchivePayload(mockArchive, guntur, '2025-10-01', '2025-10-03');
  assert.ok(parsed);
  assert.equal(parsed.count, 2);
  assert.equal(parsed.duplicateDatesRemoved, 1);
  assert.equal(parsed.missingDaysExcluded, 1);
  assert.equal(parsed.points[0].date, '2025-10-01');
  assert.equal(parsed.points[0].humidityMeanPct, 74);
  assert.equal(parsed.points[1].date, '2025-10-03');
});

test('Module 4.4 + Cross-Module: Real Open-Meteo archive + AGMARKNET verified overlay align into reproducible forecasting', () => {
  const baseline = buildReferenceSeries('Andhra Pradesh', 'Annamayya', 'Madanapalle Tomato Yard', 'tomato');
  const recentDates = baseline.slice(-120).map((r) => r.date);

  // Simulate real Open-Meteo archive weather aligned to last 120 days
  const archivePoints = recentDates.map((date, idx) => ({
    date,
    tempMeanC: Number((26.5 + (idx % 7) * 0.6).toFixed(1)),
    rainfallMm: idx % 5 === 0 ? 12.4 : 0.0,
  }));

  // Simulate real official AGMARKNET Tomato record on latest date
  const latestDate = baseline[baseline.length - 1].date;
  const officialAgmarknet = [
    {
      date: latestDate,
      state: 'Andhra Pradesh',
      district: 'Annamayya',
      market: 'Madanapalli APMC',
      commodity: 'Tomato',
      minPrice: 1200,
      maxPrice: 1400,
      modalPrice: 1300,
    },
  ];

  const mergedWithWeather = mergeOverlays(baseline, archivePoints, null, officialAgmarknet, []);
  const latestRow = mergedWithWeather[mergedWithWeather.length - 1];
  assert.equal(latestRow.priceSource, 'DATA_GOV_AGMARKNET');
  assert.equal(latestRow.modalPrice, 1300);
  assert.equal(latestRow.weatherSource, 'OPEN_METEO_ARCHIVE');
  assert.equal(latestRow.tempC, archivePoints[archivePoints.length - 1].tempMeanC);

  // Forecast reproducibility: identical inputs -> identical forecast output
  const fc1 = computeShortTermForecast(mergedWithWeather, 15);
  const fc2 = computeShortTermForecast(mergedWithWeather, 15);
  assert.equal(fc1.endForecastPrice, fc2.endForecastPrice);
  assert.equal(fc1.selectedModel, fc2.selectedModel);
  assert.ok(fc1.benchmarks.length >= 2);
  assert.ok(Number.isFinite(fc1.endForecastPrice) && fc1.endForecastPrice > 0);

  // Missing-weather resilience: forecast still completes cleanly when archive is null
  const mergedWithoutWeather = mergeOverlays(baseline, null, null, officialAgmarknet, []);
  const fcFallback = computeShortTermForecast(mergedWithoutWeather, 15);
  assert.ok(Number.isFinite(fcFallback.endForecastPrice) && fcFallback.endForecastPrice > 0);
});

test('Cross-Module HTTP Integration: /api/mandi/verified, /api/mandi/ingestion-logs RBAC, and /api/weather/* input validation', async () => {
  const srv = await startTempServer();
  try {
    // 1. Invalid state rejected with 400
    const badState = await fetch(`${srv.baseUrl}/api/mandi/verified?state=InvalidState`);
    assert.equal(badState.status, 400);

    // 2. Invalid date format rejected with 400
    const badDate = await fetch(`${srv.baseUrl}/api/mandi/verified?fromDate=25-12-2026`);
    assert.equal(badDate.status, 400);

    // 3. Valid empty query returns explicit arrival unavailable message
    const emptyVerified = await fetch(`${srv.baseUrl}/api/mandi/verified?state=Andhra%20Pradesh`);
    assert.equal(emptyVerified.status, 200);
    const emptyJson = (await emptyVerified.json()) as {
      count: number;
      arrivalAnalytics: { arrivalsAvailable: boolean; message: string };
    };
    assert.equal(emptyJson.count, 0);
    assert.equal(emptyJson.arrivalAnalytics.arrivalsAvailable, false);
    assert.equal(emptyJson.arrivalAnalytics.message, ARRIVAL_UNAVAILABLE_MESSAGE);

    // 4. /api/mandi/ingestion-logs is admin-protected (401 anonymously)
    const anonLogs = await fetch(`${srv.baseUrl}/api/mandi/ingestion-logs`);
    assert.equal(anonLogs.status, 401);

    // 5. Weather endpoints reject invalid districts cleanly with 400
    const badLiveWx = await fetch(`${srv.baseUrl}/api/weather/live?district=Atlantis`);
    assert.equal(badLiveWx.status, 400);
    const badArchiveWx = await fetch(`${srv.baseUrl}/api/weather/archive?district=Atlantis`);
    assert.equal(badArchiveWx.status, 400);
    const badIntelWx = await fetch(`${srv.baseUrl}/api/weather/intelligence?district=Atlantis`);
    assert.equal(badIntelWx.status, 400);

    // 6. Verify agricultural advisory helper directly for favorable dry conditions
    const dryAdv = computeAgriWeatherAdvisory(
      {
        time: '2026-12-25T12:00',
        tempC: 27.5,
        humidityPct: 52,
        precipitationMm: 0,
        windKmh: 9.2,
        windDirectionDeg: 80,
        windDirectionCompass: 'E',
        cloudCoverPct: 12,
        soilMoisture0to1: 0.18,
        soilMoisture1to3: 0.21,
        weatherCode: 0,
      },
      [
        {
          date: '2026-12-25',
          weatherCode: 0,
          tempMaxC: 29.8,
          tempMinC: 19.2,
          rainfallMm: 0,
          rainProbPct: 5,
          windMaxKmh: 12.1,
          windDirectionDominantDeg: 85,
        },
      ]
    );
    assert.equal(dryAdv.harvestWindowSuitability, 'FAVORABLE');
    assert.equal(dryAdv.heatStressLevel, 'LOW');
    assert.equal(dryAdv.rainfallTrend, 'DRY');
  } finally {
    await srv.close();
  }
});

// =========================================================================
// DEF-02: AGMARKNET UPSTREAM HTTP 504 / TIMEOUT FIRESTORE SNAPSHOT FALLBACK
// =========================================================================

test('DEF-02.1: AGMARKNET HTTP 504 falls back to verified Firestore snapshot with stale notice, timestamp & preserved filters', async () => {
  const prevKey = process.env.DATA_GOV_API_KEY;
  process.env.DATA_GOV_API_KEY = 'test_simulated_datagov_key';
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agrimarket-def02-'));
  const firestoreStore = new InMemoryFirestoreDocumentStore();

  // Pre-seed persisted Firestore verified records from an earlier successful sync (cold memory cache)
  const snapshotTime = new Date('2026-12-25T10:15:00.000Z');
  const seedingSvc = new MandiIngestionService(firestoreStore);
  await seedingSvc.ingestRawBatch({
    state: 'Andhra Pradesh',
    filterUsed: 'filters[state.keyword]',
    httpStatus: 200,
    fetchedAt: snapshotTime,
    rawRecords: [
      {
        state: 'Andhra Pradesh',
        district: 'Annamayya',
        market: 'Madanapalli APMC',
        commodity: 'Tomato',
        variety: 'Local',
        grade: 'FAQ',
        arrival_date: '25/12/2026',
        min_price: '1200',
        max_price: '1400',
        modal_price: '1300',
      },
      {
        state: 'Andhra Pradesh',
        district: 'Guntur',
        market: 'Tenali APMC',
        commodity: 'Maize',
        variety: 'Hybrid',
        grade: 'FAQ',
        arrival_date: '25/12/2026',
        min_price: '2400',
        max_price: '2580',
        modal_price: '2500',
      },
      {
        state: 'Andhra Pradesh',
        district: 'East Godavari',
        market: 'Rajahmundry APMC',
        commodity: 'Paddy(Dhan)(Common)',
        variety: 'Common',
        grade: 'FAQ',
        arrival_date: '25/12/2026',
        min_price: '2200',
        max_price: '2360',
        modal_price: '2300',
      },
    ],
  });

  // Simulate upstream data.gov.in returning HTTP 504 Gateway Timeout
  const { app } = await createApp({
    isProd: false,
    authTokenSecret: TEST_SECRET,
    adminPasscode: 'SprintAdmin#2026!',
    firestoreStore,
    dataStoreDir: tmpDir,
    skipFrontend: true,
    agmarknetFetcher: async () => ({ ok: false, status: 504, data: {} }),
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const res = await fetch(
      `${baseUrl}/api/agmarknet?state=Andhra%20Pradesh&district=Annamayya&commodity=Tomato`
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      cached: boolean;
      stale: boolean;
      isLiveFetch: boolean;
      fallbackUsed: boolean;
      fallbackSource: string;
      snapshotTimestampUtc: string;
      snapshotTimestampIst: string;
      lastUpdatedUtc: string;
      staleNotice: string;
      upstreamErrorCode: string;
      totalStateRecords: number;
      matchedCount: number;
      matchedRecords: Array<{ market: string; modalPrice: number; arrivalQty: number | null }>;
      arrivalAnalytics: { arrivalsAvailable: boolean; message: string };
    };

    assert.equal(body.cached, true);
    assert.equal(body.stale, true);
    assert.equal(body.isLiveFetch, false);
    assert.equal(body.fallbackUsed, true);
    assert.equal(body.fallbackSource, 'FIRESTORE_VERIFIED_SNAPSHOT');
    assert.equal(body.upstreamErrorCode, 'TIMEOUT');
    assert.equal(body.snapshotTimestampUtc, '2026-12-25T10:15:00.000Z');
    assert.equal(body.lastUpdatedUtc, '2026-12-25T10:15:00.000Z');
    assert.match(body.snapshotTimestampIst, /IST$/);
    assert.match(body.staleNotice, /not a fresh live fetch/i);

    // State/district/crop filtering preserved
    assert.equal(body.totalStateRecords, 3);
    assert.equal(body.matchedCount, 1);
    assert.equal(body.matchedRecords[0].market, 'Madanapalli APMC');
    assert.equal(body.matchedRecords[0].modalPrice, 1300);
    assert.equal(body.matchedRecords[0].arrivalQty, null);

    // Arrival unavailability still transparently disclosed (never fabricated)
    assert.equal(body.arrivalAnalytics.arrivalsAvailable, false);
    assert.equal(body.arrivalAnalytics.message, ARRIVAL_UNAVAILABLE_MESSAGE);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((e?: Error) => (e ? reject(e) : resolve()))
    );
    await fs.rm(tmpDir, { recursive: true, force: true });
    if (prevKey === undefined) delete process.env.DATA_GOV_API_KEY;
    else process.env.DATA_GOV_API_KEY = prevKey;
  }
});

test('DEF-02.2: AGMARKNET AbortError timeout with empty Firestore returns transparent 504 unavailable response (no fabrication)', async () => {
  const prevKey = process.env.DATA_GOV_API_KEY;
  process.env.DATA_GOV_API_KEY = 'test_simulated_datagov_key';
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agrimarket-def02-empty-'));
  const firestoreStore = new InMemoryFirestoreDocumentStore();

  const { app } = await createApp({
    isProd: false,
    authTokenSecret: TEST_SECRET,
    adminPasscode: 'SprintAdmin#2026!',
    firestoreStore,
    dataStoreDir: tmpDir,
    skipFrontend: true,
    agmarknetFetcher: async () => {
      const err = new Error('Simulated fetch abort timeout');
      err.name = 'AbortError';
      throw err;
    },
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const res = await fetch(`${baseUrl}/api/agmarknet?state=Andhra%20Pradesh&commodity=Onion`);
    assert.equal(res.status, 504);
    const body = (await res.json()) as {
      cached: boolean;
      stale: boolean;
      isLiveFetch: boolean;
      fallbackUsed: boolean;
      snapshotAvailable: boolean;
      errorCode: string;
      error: string;
      records: unknown[];
      matchedRecords: unknown[];
      arrivalAnalytics: { arrivalsAvailable: boolean; message: string };
    };

    assert.equal(body.cached, false);
    assert.equal(body.stale, false);
    assert.equal(body.isLiveFetch, false);
    assert.equal(body.fallbackUsed, false);
    assert.equal(body.snapshotAvailable, false);
    assert.equal(body.errorCode, 'TIMEOUT');
    assert.match(body.error, /No verified Firestore mandi snapshot/i);
    assert.deepEqual(body.records, []);
    assert.deepEqual(body.matchedRecords, []);
    assert.equal(body.arrivalAnalytics.arrivalsAvailable, false);
    assert.equal(body.arrivalAnalytics.message, ARRIVAL_UNAVAILABLE_MESSAGE);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((e?: Error) => (e ? reject(e) : resolve()))
    );
    await fs.rm(tmpDir, { recursive: true, force: true });
    if (prevKey === undefined) delete process.env.DATA_GOV_API_KEY;
    else process.env.DATA_GOV_API_KEY = prevKey;
  }
});

test('DEF-02.3: AGMARKNET fallback also reads mandi_prices_verified alias collection when primary collection is empty', async () => {
  const store = new InMemoryFirestoreDocumentStore();
  await store.setDoc(MANDI_COLLECTIONS.legacyVerifiedAlias, 'agm_legacy_test_1', {
    sourceRecordId: 'agm_legacy_test_1',
    state: 'Andhra Pradesh',
    district: 'Kurnool',
    canonicalDistrict: 'Kurnool',
    market: 'Kurnool APMC',
    commodity: 'Onion',
    canonicalCommodity: 'Onion',
    variety: 'Red',
    grade: 'FAQ',
    arrivalDate: '2026-12-24',
    date: '2026-12-24',
    minPrice: 1800,
    maxPrice: 2200,
    modalPrice: 2050,
    arrivalQty: null,
    arrivalUnit: null,
    unit: 'Rs/Quintal',
    source: 'DATA_GOV_AGMARKNET',
    priceSource: 'DATA_GOV_AGMARKNET',
    lastUpdatedUtc: '2026-12-24T09:00:00.000Z',
    lastUpdatedIst: '2026-12-24 14:30:00 IST',
  });

  const svc = new MandiIngestionService(store);
  const snap = await svc.getLatestVerifiedSnapshot('Andhra Pradesh');
  assert.ok(snap);
  assert.equal(snap.sourceCollection, 'mandi_prices_verified');
  assert.equal(snap.records.length, 1);
  assert.equal(snap.snapshotTimestampUtc, '2026-12-24T09:00:00.000Z');
  assert.equal(snap.latestRecordDate, '2026-12-24');
});

