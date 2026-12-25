import crypto from 'crypto';
import { DISTRICTS } from '../src/data/masterData.ts';
import type { StateName } from '../src/data/masterData.ts';
import type { FirestoreDocumentStore } from './firestoreRepository.ts';

export const MANDI_COLLECTIONS = {
  rawBatches: 'server_mandi_raw_batches',
  normalizedRecords: 'server_mandi_records',
  legacyVerifiedAlias: 'mandi_prices_verified',
  ingestionLogs: 'server_mandi_ingestion_logs',
} as const;

export const AGMARKNET_RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
export const AGMARKNET_SOURCE_ATTRIBUTION =
  'data.gov.in AGMARKNET (Ministry of Agriculture & Farmers Welfare, Resource 9ef84268-d588-465a-a308-a864a43d0070)';

export const ARRIVAL_UNAVAILABLE_MESSAGE =
  'Arrival data currently unavailable from the verified source.';

export type TargetPriorityCrop = 'Tomato' | 'Onion' | 'Dry Chilli' | 'Paddy' | 'Maize';

export interface VerifiedMandiRecord {
  sourceRecordId: string;
  state: string;
  district: string;
  canonicalDistrict: string;
  market: string;
  commodity: string;
  canonicalCommodity: string;
  variety: string;
  grade: string;
  arrivalDate: string; // YYYY-MM-DD
  date: string; // Alias for backward compatibility with existing frontend
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  arrivalQty: number | null; // Strict: null when official source omits arrivals
  arrivalUnit: 'Tonnes' | 'Quintals' | null;
  arrivalsTonnes?: number; // Present ONLY when verified arrivalQty exists
  unit: 'Rs/Quintal';
  source: 'DATA_GOV_AGMARKNET';
  priceSource: 'DATA_GOV_AGMARKNET';
  lastUpdatedUtc: string;
  lastUpdatedIst: string;
}

export interface ArrivalAnalyticsSummary {
  arrivalsAvailable: boolean;
  message: string;
  recordsWithArrivals: number;
  totalRecordsEvaluated: number;
  totalArrivalsTonnes: number | null;
  dailyArrivals: Array<{ date: string; totalTonnes: number; marketCount: number }>;
  cropWiseArrivals: Array<{ commodity: string; totalTonnes: number; avgModalPrice: number; recordCount: number }>;
  districtWiseArrivals: Array<{ district: string; totalTonnes: number; avgModalPrice: number; recordCount: number }>;
  marketWiseArrivals: Array<{ market: string; district: string; totalTonnes: number; avgModalPrice: number; recordCount: number }>;
  priceArrivalCorrelation: {
    pearsonR: number;
    sampleSize: number;
    note: string;
  } | null;
}

export interface IngestionSummary {
  batchId: string;
  persistedToFirestore: boolean;
  rawCount: number;
  validCount: number;
  rejectedCount: number;
  insertedCount: number;
  duplicateCount: number;
  ingestedAtUtc: string;
  ingestedAtIst: string;
}

export interface MandiIngestionLogRecord {
  id: string;
  batchId: string;
  state: string;
  filterUsed: string;
  httpStatus: number;
  status: 'SUCCESS' | 'EMPTY' | 'RATE_LIMITED' | 'ERROR';
  rawCount: number;
  validCount: number;
  rejectedCount: number;
  insertedCount: number;
  duplicateCount: number;
  payloadSha256: string;
  fetchedAtUtc: string;
  fetchedAtIst: string;
  errorDetail: string | null;
}

export interface RawMandiBatchRecord {
  batchId: string;
  state: string;
  resourceId: string;
  filterUsed: string;
  httpStatus: number;
  rawRecordCount: number;
  payloadSha256: string;
  fetchedAtUtc: string;
  fetchedAtIst: string;
  sampleRawRecords: Record<string, unknown>[];
}

export interface AgmarknetHttpErrorClassification {
  httpStatus: number;
  code:
    | 'BAD_REQUEST'
    | 'UNAUTHORIZED'
    | 'FORBIDDEN'
    | 'NOT_FOUND'
    | 'RATE_LIMITED'
    | 'UPSTREAM_SERVER_ERROR'
    | 'TIMEOUT'
    | 'MALFORMED_RESPONSE'
    | 'UPSTREAM_UNREACHABLE';
  retryable: boolean;
  message: string;
}

export function formatUtcToIst(dateInput: Date | string | number): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${pick('year')}-${pick('month')}-${pick('day')} ${pick('hour')}:${pick('minute')}:${pick('second')} IST`;
}

/**
 * Validates and converts DD/MM/YYYY, DD-MM-YYYY, or YYYY-MM-DD into strict ISO YYYY-MM-DD.
 * Rejects impossible calendar dates (e.g., 2026-02-31 or 32/13/2026).
 */
export function normalizeAgmarknetDate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let yyyy = 0;
  let mm = 0;
  let dd = 0;

  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    dd = Number(dmy[1]);
    mm = Number(dmy[2]);
    yyyy = Number(dmy[3]);
  } else {
    const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!ymd) return null;
    yyyy = Number(ymd[1]);
    mm = Number(ymd[2]);
    dd = Number(ymd[3]);
  }

  if (yyyy < 2000 || yyyy > 2100 || mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  const check = new Date(Date.UTC(yyyy, mm - 1, dd));
  if (
    check.getUTCFullYear() !== yyyy ||
    check.getUTCMonth() + 1 !== mm ||
    check.getUTCDate() !== dd
  ) {
    return null;
  }
  return `${String(yyyy).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

/**
 * Strict crop normalization for the 5 Andhra Pradesh target crops.
 * Preserves unrelated commodities intact — NEVER merges Green Chilli into Dry Chilli
 * or Onion Green into Onion.
 */
export function normalizeCanonicalCommodity(rawCommodity: string): string {
  const cleaned = rawCommodity.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();

  // 1. Tomato (exact or tomato varieties, excluding unrelated sauces/processed)
  if (lower === 'tomato' || lower === 'tomatoes' || /^tomato\b/.test(lower)) {
    return 'Tomato';
  }

  // 2. Onion (exclude green/spring onion so unrelated crops never merge)
  if (
    (lower === 'onion' || lower === 'onions' || /^onion\s*\(/.test(lower)) &&
    !lower.includes('green') &&
    !lower.includes('spring')
  ) {
    return 'Onion';
  }

  // 3. Dry Chilli (strictly exclude Green Chilli / Capsicum)
  if (
    !lower.includes('green') &&
    !lower.includes('capsicum') &&
    (lower === 'dry chilli' ||
      lower === 'dry chillies' ||
      lower === 'chillies' ||
      lower === 'chilli red' ||
      lower === 'red chilli' ||
      lower === 'red chillies' ||
      lower === 'mirchi' ||
      lower === 'dry mirchi' ||
      lower === 'chillies(red)' ||
      /^dry\s+chill/.test(lower) ||
      /^chill(i|ies)\s*\(?(red|dry)/.test(lower))
  ) {
    return 'Dry Chilli';
  }

  // 4. Paddy (Dhan / Common / Basmati / Fine — keep Paddy distinct from milled Rice if needed,
  // while matching AGMARKNET labels like Paddy(Dhan)(Common), Paddy(Common), Paddy(Dhan)(Basmati))
  if (
    lower === 'paddy' ||
    lower === 'dhan' ||
    /^paddy\b/.test(lower) ||
    lower.includes('paddy(dhan)') ||
    lower.includes('paddy (dhan)') ||
    lower.includes('paddy(common)')
  ) {
    return 'Paddy';
  }

  // 5. Maize (exclude baby corn / sweet corn unless explicitly maize)
  if (
    lower === 'maize' ||
    lower === 'corn' ||
    /^maize\b/.test(lower)
  ) {
    return 'Maize';
  }

  return cleaned;
}

export function matchesAgmarknetCommodity(recordCommodity: string, requestedCommodity: string): boolean {
  const req = requestedCommodity.trim();
  if (!req) return true;

  const canonicalReq = normalizeCanonicalCommodity(req).toLowerCase();
  const canonicalRec = normalizeCanonicalCommodity(recordCommodity).toLowerCase();

  if (canonicalRec === canonicalReq) return true;

  // Fallback for non-priority commodities (e.g. Cotton, Groundnut, Turmeric, Bengal Gram)
  const prioritySet = new Set(['tomato', 'onion', 'dry chilli', 'paddy', 'maize']);
  if (prioritySet.has(canonicalReq)) {
    return false;
  }

  const reqLower = req.toLowerCase();
  const recLower = recordCommodity.trim().toLowerCase();
  return recLower === reqLower || recLower.includes(reqLower) || reqLower.includes(recLower);
}

export function resolveCanonicalDistrict(rawDistrict: string, state?: string): string {
  const cleaned = rawDistrict.trim();
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();

  for (const d of DISTRICTS) {
    if (state && d.state.toLowerCase() !== state.toLowerCase()) continue;
    if (d.name.toLowerCase() === lower) return d.name;
    if (
      d.agmarknetAliases.some(
        (alias) => alias.toLowerCase() === lower || lower.includes(alias.toLowerCase())
      )
    ) {
      return d.name;
    }
  }
  return cleaned;
}

export function matchesDistrictFilter(record: { district: string; canonicalDistrict?: string }, requestedDistrict: string): boolean {
  const req = requestedDistrict.trim();
  if (!req) return true;
  const reqLower = req.toLowerCase();
  const districtObj = DISTRICTS.find((d) => d.name.toLowerCase() === reqLower);
  const aliases = districtObj
    ? [districtObj.name.toLowerCase(), ...districtObj.agmarknetAliases.map((a) => a.toLowerCase())]
    : [reqLower];

  const recLower = record.district.trim().toLowerCase();
  const canonicalLower = (record.canonicalDistrict || '').trim().toLowerCase();
  return aliases.some(
    (alias) =>
      recLower === alias ||
      canonicalLower === alias ||
      recLower.includes(alias) ||
      alias.includes(recLower)
  );
}

export function buildSourceRecordId(fields: {
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string;
  grade: string;
  arrivalDate: string;
}): string {
  const key = [
    'DATA_GOV_AGMARKNET',
    fields.state.trim().toLowerCase(),
    fields.district.trim().toLowerCase(),
    fields.market.trim().toLowerCase(),
    fields.commodity.trim().toLowerCase(),
    fields.variety.trim().toLowerCase(),
    fields.grade.trim().toLowerCase(),
    fields.arrivalDate.trim(),
  ].join('|');
  return `agm_${crypto.createHash('sha256').update(key).digest('hex').slice(0, 20)}`;
}

function parseFiniteNonNegative(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(String(raw).replace(/,/g, '').trim());
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

/**
 * Normalizes a raw data.gov.in AGMARKNET JSON record into VerifiedMandiRecord.
 * Never fabricates modal price, min/max spread, or arrival quantity.
 */
export function normalizeRawAgmarknetRecord(
  raw: Record<string, unknown>,
  fallbackState: StateName,
  fetchedAt: Date = new Date()
): VerifiedMandiRecord | null {
  const arrivalDate = normalizeAgmarknetDate(
    raw.arrival_date ?? raw.Arrival_Date ?? raw.date ?? ''
  );
  const modalPrice = parseFiniteNonNegative(raw.modal_price ?? raw.Modal_Price);
  if (!arrivalDate || modalPrice === null || modalPrice <= 0) {
    return null;
  }

  const rawMin = parseFiniteNonNegative(raw.min_price ?? raw.Min_Price);
  const rawMax = parseFiniteNonNegative(raw.max_price ?? raw.Max_Price);
  const minPrice = rawMin !== null && rawMin > 0 ? rawMin : modalPrice;
  const maxPrice = rawMax !== null && rawMax > 0 ? Math.max(rawMax, minPrice) : Math.max(modalPrice, minPrice);

  const state = String(raw.state ?? raw.State ?? fallbackState).trim() || fallbackState;
  const district = String(raw.district ?? raw.District ?? '').trim();
  const market = String(raw.market ?? raw.Market ?? '').trim();
  const commodity = String(raw.commodity ?? raw.Commodity ?? '').trim();
  const variety = String(raw.variety ?? raw.Variety ?? '').trim() || 'Other';
  const grade = String(raw.grade ?? raw.Grade ?? '').trim() || 'Not Specified';

  if (!district || !market || !commodity) {
    return null;
  }

  // Strictly check verified arrival quantity columns only — NEVER derive from price!
  const qtlVal = parseFiniteNonNegative(
    raw.arrivals_in_qtl ?? raw.Arrivals_in_Qtl ?? raw.arrival_qty_qtl
  );
  const tonnesVal = parseFiniteNonNegative(
    raw.arrivals_in_tonnes ?? raw.Arrivals_in_Tonnes ?? raw.arrivals_tonnes ?? raw.arrivals ?? raw.Arrivals
  );

  let arrivalQty: number | null = null;
  let arrivalUnit: 'Tonnes' | 'Quintals' | null = null;
  let arrivalsTonnes: number | undefined;

  if (tonnesVal !== null) {
    arrivalQty = Number(tonnesVal.toFixed(2));
    arrivalUnit = 'Tonnes';
    arrivalsTonnes = arrivalQty;
  } else if (qtlVal !== null) {
    arrivalQty = Number(qtlVal.toFixed(2));
    arrivalUnit = 'Quintals';
    arrivalsTonnes = Number((qtlVal / 10).toFixed(2));
  }

  const canonicalDistrict = resolveCanonicalDistrict(district, state);
  const canonicalCommodity = normalizeCanonicalCommodity(commodity);
  const lastUpdatedUtc = fetchedAt.toISOString();
  const lastUpdatedIst = formatUtcToIst(fetchedAt);

  const sourceRecordId = buildSourceRecordId({
    state,
    district,
    market,
    commodity,
    variety,
    grade,
    arrivalDate,
  });

  return {
    sourceRecordId,
    state,
    district,
    canonicalDistrict,
    market,
    commodity,
    canonicalCommodity,
    variety,
    grade,
    arrivalDate,
    date: arrivalDate,
    minPrice,
    maxPrice,
    modalPrice,
    arrivalQty,
    arrivalUnit,
    ...(arrivalsTonnes !== undefined ? { arrivalsTonnes } : {}),
    unit: 'Rs/Quintal',
    source: 'DATA_GOV_AGMARKNET',
    priceSource: 'DATA_GOV_AGMARKNET',
    lastUpdatedUtc,
    lastUpdatedIst,
  };
}

export function classifyAgmarknetHttpFailure(
  status: number,
  err?: unknown
): AgmarknetHttpErrorClassification {
  if (err && typeof err === 'object' && 'name' in err && (err as { name?: string }).name === 'AbortError') {
    return {
      httpStatus: 504,
      code: 'TIMEOUT',
      retryable: true,
      message: 'data.gov.in AGMARKNET request timed out. Please retry shortly.',
    };
  }
  if (status === 400) {
    return {
      httpStatus: 502,
      code: 'BAD_REQUEST',
      retryable: false,
      message: 'data.gov.in AGMARKNET rejected the query parameters (HTTP 400).',
    };
  }
  if (status === 401) {
    return {
      httpStatus: 502,
      code: 'UNAUTHORIZED',
      retryable: false,
      message: 'data.gov.in AGMARKNET rejected the API key (HTTP 401). Verify DATA_GOV_API_KEY in server secrets.',
    };
  }
  if (status === 403) {
    return {
      httpStatus: 502,
      code: 'FORBIDDEN',
      retryable: false,
      message: 'data.gov.in AGMARKNET denied access (HTTP 403). Check API key permissions.',
    };
  }
  if (status === 404) {
    return {
      httpStatus: 502,
      code: 'NOT_FOUND',
      retryable: false,
      message: 'data.gov.in AGMARKNET resource endpoint was not found (HTTP 404).',
    };
  }
  if (status === 429) {
    return {
      httpStatus: 429,
      code: 'RATE_LIMITED',
      retryable: true,
      message: 'data.gov.in AGMARKNET rate limit reached (HTTP 429). Please retry after 60 seconds.',
    };
  }
  if (status === 504) {
    return {
      httpStatus: 504,
      code: 'TIMEOUT',
      retryable: true,
      message: 'data.gov.in AGMARKNET upstream gateway timed out (HTTP 504). Please retry shortly.',
    };
  }
  if (status >= 500) {
    return {
      httpStatus: 502,
      code: 'UPSTREAM_SERVER_ERROR',
      retryable: true,
      message: `data.gov.in AGMARKNET upstream server error (HTTP ${status}). Please retry later.`,
    };
  }
  return {
    httpStatus: 502,
    code: 'UPSTREAM_UNREACHABLE',
    retryable: true,
    message: 'Failed to reach data.gov.in AGMARKNET endpoint.',
  };
}

/**
 * Computes official Market Arrival Analytics ONLY when verified arrival quantities exist.
 * When official arrivals are absent, returns arrivalsAvailable: false with the explicit required notice.
 */
export function computeArrivalAnalytics(records: VerifiedMandiRecord[]): ArrivalAnalyticsSummary {
  const withArrivals = records.filter(
    (r) =>
      r.arrivalQty !== null &&
      typeof r.arrivalsTonnes === 'number' &&
      Number.isFinite(r.arrivalsTonnes) &&
      r.arrivalsTonnes >= 0
  );

  if (withArrivals.length === 0) {
    return {
      arrivalsAvailable: false,
      message: ARRIVAL_UNAVAILABLE_MESSAGE,
      recordsWithArrivals: 0,
      totalRecordsEvaluated: records.length,
      totalArrivalsTonnes: null,
      dailyArrivals: [],
      cropWiseArrivals: [],
      districtWiseArrivals: [],
      marketWiseArrivals: [],
      priceArrivalCorrelation: null,
    };
  }

  const dailyMap = new Map<string, { tonnes: number; markets: Set<string> }>();
  const cropMap = new Map<string, { tonnes: number; priceSum: number; count: number }>();
  const distMap = new Map<string, { tonnes: number; priceSum: number; count: number }>();
  const mktMap = new Map<string, { market: string; district: string; tonnes: number; priceSum: number; count: number }>();

  let totalTonnes = 0;

  for (const r of withArrivals) {
    const qtyT = r.arrivalsTonnes!;
    totalTonnes += qtyT;

    const dEntry = dailyMap.get(r.arrivalDate) || { tonnes: 0, markets: new Set<string>() };
    dEntry.tonnes += qtyT;
    dEntry.markets.add(r.market);
    dailyMap.set(r.arrivalDate, dEntry);

    const cKey = r.canonicalCommodity || r.commodity;
    const cEntry = cropMap.get(cKey) || { tonnes: 0, priceSum: 0, count: 0 };
    cEntry.tonnes += qtyT;
    cEntry.priceSum += r.modalPrice;
    cEntry.count += 1;
    cropMap.set(cKey, cEntry);

    const distKey = r.canonicalDistrict || r.district;
    const distEntry = distMap.get(distKey) || { tonnes: 0, priceSum: 0, count: 0 };
    distEntry.tonnes += qtyT;
    distEntry.priceSum += r.modalPrice;
    distEntry.count += 1;
    distMap.set(distKey, distEntry);

    const mKey = `${r.market}|${distKey}`;
    const mEntry = mktMap.get(mKey) || { market: r.market, district: distKey, tonnes: 0, priceSum: 0, count: 0 };
    mEntry.tonnes += qtyT;
    mEntry.priceSum += r.modalPrice;
    mEntry.count += 1;
    mktMap.set(mKey, mEntry);
  }

  // Pearson correlation between verified arrivals (tonnes) and modal price (Rs/qtl)
  let priceArrivalCorrelation: ArrivalAnalyticsSummary['priceArrivalCorrelation'] = null;
  if (withArrivals.length >= 3) {
    const xs = withArrivals.map((r) => r.arrivalsTonnes!);
    const ys = withArrivals.map((r) => r.modalPrice);
    const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
    const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
    let num = 0;
    let denX = 0;
    let denY = 0;
    for (let i = 0; i < xs.length; i++) {
      const dx = xs[i] - meanX;
      const dy = ys[i] - meanY;
      num += dx * dy;
      denX += dx * dx;
      denY += dy * dy;
    }
    if (denX > 0 && denY > 0) {
      const r = Number((num / Math.sqrt(denX * denY)).toFixed(3));
      priceArrivalCorrelation = {
        pearsonR: r,
        sampleSize: withArrivals.length,
        note: 'Observed statistical association across verified records only; correlation does not imply causation.',
      };
    }
  }

  return {
    arrivalsAvailable: true,
    message: `Verified arrival quantities available for ${withArrivals.length} of ${records.length} official AGMARKNET records.`,
    recordsWithArrivals: withArrivals.length,
    totalRecordsEvaluated: records.length,
    totalArrivalsTonnes: Number(totalTonnes.toFixed(2)),
    dailyArrivals: Array.from(dailyMap.entries())
      .map(([date, v]) => ({
        date,
        totalTonnes: Number(v.tonnes.toFixed(2)),
        marketCount: v.markets.size,
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    cropWiseArrivals: Array.from(cropMap.entries())
      .map(([commodity, v]) => ({
        commodity,
        totalTonnes: Number(v.tonnes.toFixed(2)),
        avgModalPrice: Math.round(v.priceSum / v.count),
        recordCount: v.count,
      }))
      .sort((a, b) => b.totalTonnes - a.totalTonnes),
    districtWiseArrivals: Array.from(distMap.entries())
      .map(([district, v]) => ({
        district,
        totalTonnes: Number(v.tonnes.toFixed(2)),
        avgModalPrice: Math.round(v.priceSum / v.count),
        recordCount: v.count,
      }))
      .sort((a, b) => b.totalTonnes - a.totalTonnes),
    marketWiseArrivals: Array.from(mktMap.values())
      .map((v) => ({
        market: v.market,
        district: v.district,
        totalTonnes: Number(v.tonnes.toFixed(2)),
        avgModalPrice: Math.round(v.priceSum / v.count),
        recordCount: v.count,
      }))
      .sort((a, b) => b.totalTonnes - a.totalTonnes),
    priceArrivalCorrelation,
  };
}

export function computeTargetCropCoverage(records: VerifiedMandiRecord[]) {
  return {
    tomato: records.filter((r) => r.canonicalCommodity === 'Tomato').length,
    onion: records.filter((r) => r.canonicalCommodity === 'Onion').length,
    dryChilli: records.filter((r) => r.canonicalCommodity === 'Dry Chilli').length,
    paddy: records.filter((r) => r.canonicalCommodity === 'Paddy').length,
    maize: records.filter((r) => r.canonicalCommodity === 'Maize').length,
  };
}

export function computeVerifiedComparisons(records: VerifiedMandiRecord[]) {
  const districtAgg = new Map<string, { min: number; max: number; sum: number; count: number; markets: Set<string> }>();
  const marketAgg = new Map<string, { market: string; district: string; min: number; max: number; sum: number; count: number; latestDate: string }>();

  for (const r of records) {
    const distKey = r.canonicalDistrict || r.district;
    const d = districtAgg.get(distKey) || { min: r.minPrice, max: r.maxPrice, sum: 0, count: 0, markets: new Set<string>() };
    d.min = Math.min(d.min, r.minPrice);
    d.max = Math.max(d.max, r.maxPrice);
    d.sum += r.modalPrice;
    d.count += 1;
    d.markets.add(r.market);
    districtAgg.set(distKey, d);

    const mKey = `${r.market}|${distKey}`;
    const m = marketAgg.get(mKey) || {
      market: r.market,
      district: distKey,
      min: r.minPrice,
      max: r.maxPrice,
      sum: 0,
      count: 0,
      latestDate: r.arrivalDate,
    };
    m.min = Math.min(m.min, r.minPrice);
    m.max = Math.max(m.max, r.maxPrice);
    m.sum += r.modalPrice;
    m.count += 1;
    if (r.arrivalDate > m.latestDate) m.latestDate = r.arrivalDate;
    marketAgg.set(mKey, m);
  }

  // Daily modal price trend across available official dates
  const byDate = new Map<string, { sum: number; count: number }>();
  for (const r of records) {
    const entry = byDate.get(r.arrivalDate) || { sum: 0, count: 0 };
    entry.sum += r.modalPrice;
    entry.count += 1;
    byDate.set(r.arrivalDate, entry);
  }
  const dailyTrend = Array.from(byDate.entries())
    .map(([date, v]) => ({ date, avgModalPrice: Math.round(v.sum / v.count), recordCount: v.count }))
    .sort((a, b) => a.date.localeCompare(b.date));

  let priceMovement: {
    earliestDate: string;
    latestDate: string;
    earliestAvgModalPrice: number;
    latestAvgModalPrice: number;
    changeRsQ: number;
    changePct: number;
  } | null = null;

  if (dailyTrend.length >= 2) {
    const first = dailyTrend[0];
    const last = dailyTrend[dailyTrend.length - 1];
    const delta = last.avgModalPrice - first.avgModalPrice;
    priceMovement = {
      earliestDate: first.date,
      latestDate: last.date,
      earliestAvgModalPrice: first.avgModalPrice,
      latestAvgModalPrice: last.avgModalPrice,
      changeRsQ: delta,
      changePct: first.avgModalPrice > 0 ? Number(((delta / first.avgModalPrice) * 100).toFixed(2)) : 0,
    };
  }

  return {
    districtComparison: Array.from(districtAgg.entries())
      .map(([district, v]) => ({
        district,
        avgModalPrice: Math.round(v.sum / v.count),
        minPrice: v.min,
        maxPrice: v.max,
        marketCount: v.markets.size,
        recordCount: v.count,
      }))
      .sort((a, b) => b.avgModalPrice - a.avgModalPrice),
    marketComparison: Array.from(marketAgg.values())
      .map((v) => ({
        market: v.market,
        district: v.district,
        avgModalPrice: Math.round(v.sum / v.count),
        minPrice: v.min,
        maxPrice: v.max,
        latestDate: v.latestDate,
        recordCount: v.count,
      }))
      .sort((a, b) => b.avgModalPrice - a.avgModalPrice),
    dailyTrend,
    priceMovement,
  };
}

/**
 * Immutable Raw + Normalized Mandi Ingestion Repository.
 * Persists to Cloud Firestore via FirestoreDocumentStore when available, with
 * non-production memory mirror for dev/unit testing.
 */
export class MandiIngestionService {
  private readonly store: FirestoreDocumentStore | null;
  private readonly memoryRecords = new Map<string, VerifiedMandiRecord>();
  private readonly memoryRawBatches = new Map<string, RawMandiBatchRecord>();
  private readonly memoryLogs: MandiIngestionLogRecord[] = [];

  constructor(store: FirestoreDocumentStore | null) {
    this.store = store;
  }

  public async ingestRawBatch(params: {
    state: StateName;
    filterUsed: string;
    httpStatus: number;
    rawRecords: Record<string, unknown>[];
    fetchedAt?: Date;
  }): Promise<{ records: VerifiedMandiRecord[]; summary: IngestionSummary }> {
    const fetchedAt = params.fetchedAt ?? new Date();
    const fetchedAtUtc = fetchedAt.toISOString();
    const fetchedAtIst = formatUtcToIst(fetchedAt);

    const payloadSha256 = crypto
      .createHash('sha256')
      .update(JSON.stringify(params.rawRecords))
      .digest('hex');
    const batchId = `batch_${params.state.toLowerCase().replace(/\s+/g, '_')}_${payloadSha256.slice(0, 14)}`;

    // Deduplicate within batch by deterministic sourceRecordId
    const dedupMap = new Map<string, VerifiedMandiRecord>();
    let rejectedCount = 0;

    for (const raw of params.rawRecords) {
      const normalized = normalizeRawAgmarknetRecord(raw, params.state, fetchedAt);
      if (!normalized) {
        rejectedCount += 1;
        continue;
      }
      if (!dedupMap.has(normalized.sourceRecordId)) {
        dedupMap.set(normalized.sourceRecordId, normalized);
      }
    }

    const validRecords = Array.from(dedupMap.values());
    let insertedCount = 0;
    let duplicateCount = 0;
    let persistedToFirestore = false;

    const rawBatchDoc: RawMandiBatchRecord = {
      batchId,
      state: params.state,
      resourceId: AGMARKNET_RESOURCE_ID,
      filterUsed: params.filterUsed,
      httpStatus: params.httpStatus,
      rawRecordCount: params.rawRecords.length,
      payloadSha256,
      fetchedAtUtc,
      fetchedAtIst,
      sampleRawRecords: params.rawRecords.slice(0, 25),
    };

    if (this.store) {
      try {
        // 1. Store immutable raw batch metadata (idempotent via createDocIfAbsent)
        await this.store.createDocIfAbsent(
          MANDI_COLLECTIONS.rawBatches,
          batchId,
          rawBatchDoc as unknown as Record<string, unknown>
        );

        // 2. Store normalized records with duplicate prevention
        for (const rec of validRecords) {
          const inserted = await this.store.createDocIfAbsent(
            MANDI_COLLECTIONS.normalizedRecords,
            rec.sourceRecordId,
            rec as unknown as Record<string, unknown>
          );
          if (inserted) {
            insertedCount += 1;
          } else {
            duplicateCount += 1;
          }
          this.memoryRecords.set(rec.sourceRecordId, rec);
        }

        // 3. Append immutable ingestion audit log
        const logEntry: MandiIngestionLogRecord = {
          id: `log_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          batchId,
          state: params.state,
          filterUsed: params.filterUsed,
          httpStatus: params.httpStatus,
          status: validRecords.length > 0 ? 'SUCCESS' : 'EMPTY',
          rawCount: params.rawRecords.length,
          validCount: validRecords.length,
          rejectedCount,
          insertedCount,
          duplicateCount,
          payloadSha256,
          fetchedAtUtc,
          fetchedAtIst,
          errorDetail: null,
        };
        await this.store.setDoc(
          MANDI_COLLECTIONS.ingestionLogs,
          logEntry.id,
          logEntry as unknown as Record<string, unknown>
        );
        this.memoryLogs.unshift(logEntry);
        if (this.memoryLogs.length > 50) this.memoryLogs.pop();
        persistedToFirestore = true;
      } catch (err) {
        console.warn(
          `[MANDI INGESTION] Firestore persistence failed for batch ${batchId}: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    if (!persistedToFirestore) {
      if (!this.memoryRawBatches.has(batchId)) {
        this.memoryRawBatches.set(batchId, rawBatchDoc);
      }
      for (const rec of validRecords) {
        if (this.memoryRecords.has(rec.sourceRecordId)) {
          duplicateCount += 1;
        } else {
          this.memoryRecords.set(rec.sourceRecordId, rec);
          insertedCount += 1;
        }
      }
      const logEntry: MandiIngestionLogRecord = {
        id: `log_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        batchId,
        state: params.state,
        filterUsed: params.filterUsed,
        httpStatus: params.httpStatus,
        status: validRecords.length > 0 ? 'SUCCESS' : 'EMPTY',
        rawCount: params.rawRecords.length,
        validCount: validRecords.length,
        rejectedCount,
        insertedCount,
        duplicateCount,
        payloadSha256,
        fetchedAtUtc,
        fetchedAtIst,
        errorDetail: null,
      };
      this.memoryLogs.unshift(logEntry);
      if (this.memoryLogs.length > 50) this.memoryLogs.pop();
    }

    return {
      records: validRecords,
      summary: {
        batchId,
        persistedToFirestore,
        rawCount: params.rawRecords.length,
        validCount: validRecords.length,
        rejectedCount,
        insertedCount,
        duplicateCount,
        ingestedAtUtc: fetchedAtUtc,
        ingestedAtIst: fetchedAtIst,
      },
    };
  }

  public async recordIngestionFailure(params: {
    state: string;
    filterUsed: string;
    httpStatus: number;
    status: 'RATE_LIMITED' | 'ERROR';
    errorDetail: string;
  }): Promise<void> {
    const now = new Date();
    const logEntry: MandiIngestionLogRecord = {
      id: `log_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      batchId: `err_${Date.now()}`,
      state: params.state,
      filterUsed: params.filterUsed,
      httpStatus: params.httpStatus,
      status: params.status,
      rawCount: 0,
      validCount: 0,
      rejectedCount: 0,
      insertedCount: 0,
      duplicateCount: 0,
      payloadSha256: '',
      fetchedAtUtc: now.toISOString(),
      fetchedAtIst: formatUtcToIst(now),
      errorDetail: params.errorDetail.slice(0, 240),
    };
    this.memoryLogs.unshift(logEntry);
    if (this.memoryLogs.length > 50) this.memoryLogs.pop();
    if (this.store) {
      await this.store
        .setDoc(
          MANDI_COLLECTIONS.ingestionLogs,
          logEntry.id,
          logEntry as unknown as Record<string, unknown>
        )
        .catch(() => undefined);
    }
  }

  public async queryVerifiedRecords(filters: {
    state?: string;
    district?: string;
    market?: string;
    commodity?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<VerifiedMandiRecord[]> {
    let all: VerifiedMandiRecord[] = [];
    if (this.store) {
      try {
        const docs = filters.state
          ? await this.store.queryEqual<VerifiedMandiRecord & Record<string, unknown>>(
              MANDI_COLLECTIONS.normalizedRecords,
              'state',
              filters.state
            )
          : await this.store.listDocs<VerifiedMandiRecord & Record<string, unknown>>(
              MANDI_COLLECTIONS.normalizedRecords
            );
        all = docs.map((d) => d.data);
      } catch {
        all = Array.from(this.memoryRecords.values());
      }
    } else {
      all = Array.from(this.memoryRecords.values());
    }

    const marketFilter = (filters.market || '').trim().toLowerCase();
    return all
      .filter((r) => {
        if (filters.state && r.state.toLowerCase() !== filters.state.toLowerCase()) return false;
        if (filters.district && !matchesDistrictFilter(r, filters.district)) return false;
        if (marketFilter && !r.market.toLowerCase().includes(marketFilter)) return false;
        if (filters.commodity && !matchesAgmarknetCommodity(r.commodity, filters.commodity)) return false;
        if (filters.fromDate && r.arrivalDate < filters.fromDate) return false;
        if (filters.toDate && r.arrivalDate > filters.toDate) return false;
        return true;
      })
      .sort((a, b) => b.arrivalDate.localeCompare(a.arrivalDate) || b.modalPrice - a.modalPrice);
  }

  public async getLatestVerifiedSnapshot(
    state: StateName,
    options?: { includeAllDates?: boolean }
  ): Promise<{
    records: VerifiedMandiRecord[];
    snapshotTimestampUtc: string;
    snapshotTimestampIst: string;
    latestRecordDate: string | null;
    sourceCollection: string;
  } | null> {
    let sourceCollection: string = MANDI_COLLECTIONS.normalizedRecords;
    let persisted = await this.queryVerifiedRecords({ state });

    // Also check legacy/alias collection 'mandi_prices_verified' if primary collection is empty
    if (persisted.length === 0 && this.store) {
      try {
        const legacyDocs = await this.store.queryEqual<VerifiedMandiRecord & Record<string, unknown>>(
          MANDI_COLLECTIONS.legacyVerifiedAlias,
          'state',
          state
        );
        if (legacyDocs.length > 0) {
          sourceCollection = MANDI_COLLECTIONS.legacyVerifiedAlias;
          persisted = legacyDocs
            .map((d) => d.data)
            .sort((a, b) => String(b.arrivalDate || '').localeCompare(String(a.arrivalDate || '')) || (b.modalPrice || 0) - (a.modalPrice || 0));
        }
      } catch {
        // Ignore if alias collection is absent
      }
    }

    // Strict validation: never return malformed or fabricated entries
    const valid = persisted.filter(
      (r) =>
        Boolean(r) &&
        typeof r.arrivalDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(r.arrivalDate) &&
        typeof r.modalPrice === 'number' &&
        Number.isFinite(r.modalPrice) &&
        r.modalPrice > 0 &&
        typeof r.district === 'string' &&
        r.district.trim().length > 0 &&
        typeof r.market === 'string' &&
        r.market.trim().length > 0 &&
        typeof r.commodity === 'string' &&
        r.commodity.trim().length > 0
    );

    if (valid.length === 0) {
      return null;
    }

    const latestRecordDate = valid[0].arrivalDate;
    const snapshotRecords = options?.includeAllDates
      ? valid
      : valid.filter((r) => r.arrivalDate === latestRecordDate);

    // Derive exact snapshot timestamp from the persisted verified records (never Date.now())
    let latestTimestampMs = 0;
    let snapshotTimestampUtc = '';
    for (const rec of snapshotRecords) {
      const candidate = rec.lastUpdatedUtc || `${rec.arrivalDate}T00:00:00.000Z`;
      const parsedMs = Date.parse(candidate);
      if (Number.isFinite(parsedMs) && parsedMs > latestTimestampMs) {
        latestTimestampMs = parsedMs;
        snapshotTimestampUtc = new Date(parsedMs).toISOString();
      }
    }
    if (!snapshotTimestampUtc) {
      snapshotTimestampUtc = `${latestRecordDate}T00:00:00.000Z`;
    }

    return {
      records: snapshotRecords,
      snapshotTimestampUtc,
      snapshotTimestampIst: formatUtcToIst(snapshotTimestampUtc),
      latestRecordDate,
      sourceCollection,
    };
  }

  public async listIngestionLogs(limit = 25): Promise<MandiIngestionLogRecord[]> {
    if (this.store) {
      try {
        const docs = await this.store.listDocs<MandiIngestionLogRecord & Record<string, unknown>>(
          MANDI_COLLECTIONS.ingestionLogs
        );
        return docs
          .map((d) => d.data)
          .sort((a, b) => String(b.fetchedAtUtc || '').localeCompare(String(a.fetchedAtUtc || '')))
          .slice(0, limit);
      } catch {
        return this.memoryLogs.slice(0, limit);
      }
    }
    return this.memoryLogs.slice(0, limit);
  }
}
