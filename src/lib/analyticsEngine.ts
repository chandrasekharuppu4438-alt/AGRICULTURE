import {
  COMMODITIES,
  CommodityInfo,
  DISTRICTS,
  DistrictInfo,
  MONTH_LABELS_EN,
  SeasonType,
  StateName,
  getCommodityInfo,
  getDistrictInfo,
} from '../data/masterData';

export type PriceSource = 'REFERENCE_5Y_SERIES' | 'DATA_GOV_AGMARKNET' | 'MANUAL_USER';
export type WeatherSource = 'REFERENCE_CLIMATE' | 'OPEN_METEO_ARCHIVE' | 'OPEN_METEO_LIVE';

export interface DailyMarketRow {
  date: string; // YYYY-MM-DD
  year: number;
  month: number; // 1..12
  day: number;
  state: StateName;
  district: string;
  mandi: string;
  commodityId: string;
  commodityName: string;
  category: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  arrivalsTonnes: number;
  rainfallMm: number;
  tempC: number;
  priceSource: PriceSource;
  weatherSource: WeatherSource;
}

export interface WeatherArchivePoint {
  date: string;
  tempMeanC: number;
  rainfallMm: number;
}

export interface AgmarknetOverlayRow {
  date: string; // YYYY-MM-DD
  state: string;
  district: string;
  market: string;
  commodity: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  arrivalsTonnes?: number;
}

export interface ManualObservationInput {
  id?: string;
  date: string;
  state: StateName;
  district: string;
  mandi: string;
  commodityId: string;
  modalPrice: number;
  minPrice: number;
  maxPrice: number;
  arrivalsTonnes: number;
  notes: string;
}

export interface YearlyStat {
  year: number;
  avgPrice: number;
  minPrice: number;
  maxPrice: number;
  avgArrivals: number;
  totalArrivals: number;
  totalRainMm: number;
  avgTempC: number;
  daysCount: number;
}

export interface HoldoutMetrics {
  trainYearsLabel: string;
  testYear: number;
  mae: number;
  rmse: number;
  smape: number;
  sampleDays: number;
}

export interface MonthlyOutlookPoint {
  month: number;
  monthLabel: string;
  projected: number;
  low80: number;
  high80: number;
  histAvg: number;
}

export interface FiveYearAnalysis {
  yearlyStats: YearlyStat[];
  cagr5yPct: number;
  fiveYearAvgPrice: number;
  latestPrice: number;
  bestSellingMonth: { month: number; label: string; avgPrice: number };
  lowestSellingMonth: { month: number; label: string; avgPrice: number };
  holdout: HoldoutMetrics;
  nextYearMonthlyBand: MonthlyOutlookPoint[];
  yoySeries: {
    monthLabel: string;
    month: number;
    [yearKey: string]: number | string | undefined;
  }[];
  cvPct: number;
}

export interface ForecastPoint {
  date: string;
  actual?: number;
  forecast?: number;
  low80?: number;
  high80?: number;
  ma7?: number;
  isFuture: boolean;
}

export interface BenchmarkRow {
  model: string;
  mae: number;
  rmse: number;
  smape: number;
}

export interface ShortTermForecastResult {
  horizonDays: number;
  series: ForecastPoint[];
  endForecastPrice: number;
  pctChange: number;
  benchmarks: BenchmarkRow[];
  alpha: number;
  beta: number;
  phi: number;
}

export interface RegressionResult {
  slope: number;
  intercept: number;
  r: number;
  rSquared: number;
  points: { x: number; y: number; regY: number; date: string }[];
}

export interface PriceShockAnomaly {
  date: string;
  modalPrice: number;
  zScore: number;
  method: 'Z-Score & IQR' | 'Z-Score' | 'IQR';
  direction: 'Spike' | 'Crash';
  arrivalsTonnes: number;
  rainfallMm: number;
}

export interface SupplyDemandSignal {
  quadrant: 'TIGHT_SUPPLY_RALLY' | 'GLUT_PRESSURE' | 'STRONG_DEMAND' | 'QUIET_CONSOLIDATION';
  labelEn: string;
  labelTe: string;
  summaryEn: string;
  summaryTe: string;
  priceDelta30dPct: number;
  arrivalsDelta30dPct: number;
}

export interface DataScienceLabStats {
  count: number;
  mean: number;
  median: number;
  stdDev: number;
  cvPct: number;
  q1: number;
  q3: number;
  iqr: number;
  skewness: number;
  corrPriceArrivals: RegressionResult;
  corrPriceRainfall: RegressionResult;
  corrPriceTemp: RegressionResult;
  anomalies: PriceShockAnomaly[];
  supplyDemand: SupplyDemandSignal;
}

export interface CropRankScore {
  commodity: CommodityInfo;
  totalScore: number;
  cagrPct: number;
  cagrScore: number;
  upsidePct: number;
  upsideScore: number;
  cvPct: number;
  stabilityScore: number;
  holdoutSmape: number;
  predictabilityScore: number;
  latestPrice: number;
  projectedNextYearAvg: number;
  bestMonthLabel: string;
}

// --- Deterministic Hash & PRNG ---
function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatDateISO(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Cached date calendar from 2021-01-01 to today (UTC)
let cachedDateList: { date: string; year: number; month: number; day: number; dayOfYear: number }[] | null = null;

export function getReferenceDateRange() {
  if (cachedDateList) return cachedDateList;
  const start = new Date(Date.UTC(2021, 0, 1));
  const now = new Date();
  // Cap at current calendar day
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const list: { date: string; year: number; month: number; day: number; dayOfYear: number }[] = [];
  const cur = new Date(start.getTime());
  while (cur <= end) {
    const year = cur.getUTCFullYear();
    const month = cur.getUTCMonth() + 1;
    const day = cur.getUTCDate();
    const startOfYear = Date.UTC(year, 0, 1);
    const dayOfYear = Math.floor((cur.getTime() - startOfYear) / 86400000) + 1;
    list.push({ date: formatDateISO(cur), year, month, day, dayOfYear });
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  cachedDateList = list;
  return list;
}

// Memo cache for pure deterministic baseline (without overlays)
const baselineCache = new Map<string, DailyMarketRow[]>();

export function buildReferenceSeries(
  state: StateName,
  district: string,
  mandi: string,
  commodityId: string
): DailyMarketRow[] {
  const cacheKey = `${state}|${district}|${mandi}|${commodityId}`;
  const cached = baselineCache.get(cacheKey);
  if (cached) return cached;

  const commodity = getCommodityInfo(commodityId);
  const districtInfo = getDistrictInfo(district);
  const dates = getReferenceDateRange();
  const seed = hashString(cacheKey);
  const rand = mulberry32(seed);

  // Subtle mandi-level basis spread (-6% to +8%) so yards within a state differ realistically
  const mandiBasis = 0.94 + (hashString(`${mandi}|${commodityId}`) % 150) / 1000;
  // Subtle commodity-district specialization bonus (e.g. Guntur Mirchi, Madanapalle Tomato, Nizamabad Turmeric)
  let specialtyBoost = 1.0;
  if (mandi.toLowerCase().includes('mirchi') && commodityId === 'dry_chilli') specialtyBoost = 1.07;
  if (mandi.toLowerCase().includes('chilli') && commodityId === 'dry_chilli') specialtyBoost = 1.05;
  if (mandi.toLowerCase().includes('tomato') && commodityId === 'tomato') specialtyBoost = 1.06;
  if (mandi.toLowerCase().includes('turmeric') && commodityId === 'turmeric') specialtyBoost = 1.07;
  if (mandi.toLowerCase().includes('cotton') && commodityId === 'cotton') specialtyBoost = 1.05;
  if (mandi.toLowerCase().includes('mango') && commodityId === 'mango') specialtyBoost = 1.06;
  if (mandi.toLowerCase().includes('pulse') && (commodityId === 'red_gram' || commodityId === 'black_gram')) specialtyBoost = 1.05;
  if (mandi.toLowerCase().includes('grain') && commodityId === 'paddy') specialtyBoost = 1.04;

  // Compute seasonal curve over 12 months
  const peakAngle = ((commodity.peakMonths[0] - 1) / 12) * Math.PI * 2;
  const troughAngle = ((commodity.troughMonths[0] - 1) / 12) * Math.PI * 2;

  // Mean-reverting stochastic component (Ornstein-Uhlenbeck) for realistic multi-week rallies & dips
  let ouShock = 0;
  let arrivalShock = 0;

  const rows: DailyMarketRow[] = new Array(dates.length);
  const totalDays = dates.length;

  for (let i = 0; i < totalDays; i++) {
    const d = dates[i];
    const yearsElapsed = i / 365.25;
    const angle = ((d.dayOfYear - 1) / 365.25) * Math.PI * 2;

    // Deccan / Coastal AP-TS baseline climate (replaced when real Open-Meteo archive arrives)
    const latOffset = (districtInfo.lat - 16.0) * 0.35;
    const seasonalTemp = 28.5 - latOffset + 6.5 * Math.sin(angle - Math.PI * 0.18);
    const tempNoise = (rand() - 0.5) * 2.4;
    const tempC = Number((seasonalTemp + tempNoise).toFixed(1));

    // SW Monsoon (Jun-Sep) & NE Monsoon (Oct-Nov for coastal AP)
    const isMonsoon = d.month >= 6 && d.month <= 10;
    const rainProb = isMonsoon ? 0.38 : d.month === 11 && state === 'Andhra Pradesh' ? 0.24 : 0.06;
    const rainRoll = rand();
    const rainfallMm =
      rainRoll < rainProb
        ? Number((Math.pow(rand(), 2.1) * (isMonsoon ? 48 : 16)).toFixed(1))
        : 0;

    // Seasonal price factor
    const peakWave = 0.14 * Math.cos(angle - peakAngle);
    const troughWave = -0.11 * Math.cos(angle - troughAngle);
    const seasonalFactor = 1 + peakWave + troughWave;

    // Secular CAGR growth + subtle multi-year commodity cycle
    const trendFactor = Math.pow(1 + commodity.annualTrendRate, yearsElapsed);
    const multiYearCycle = 1 + 0.06 * Math.sin(yearsElapsed * 1.45 + (seed % 7));

    // Mean-reverting OU shock + occasional authentic weather/supply shock
    const z = (rand() + rand() + rand() - 1.5) * 1.15;
    ouShock = 0.935 * ouShock + commodity.volatility * z;
    // Heavy rain spikes perishable vegetable prices slightly
    const rainImpact =
      (commodity.category === 'Vegetable' || commodity.category === 'Fruit') && rainfallMm > 22
        ? 0.035
        : 0;

    // Occasional sharp market shock (for anomaly detection realism)
    let rareShock = 0;
    const shockRoll = rand();
    if (shockRoll > 0.9965) {
      rareShock = 0.16 + rand() * 0.12;
    } else if (shockRoll < 0.0025) {
      rareShock = -(0.14 + rand() * 0.08);
    }

    const rawModal =
      commodity.basePrice2021 *
      mandiBasis *
      specialtyBoost *
      trendFactor *
      seasonalFactor *
      multiYearCycle *
      (1 + ouShock + rainImpact + rareShock);

    const modalPrice = Math.max(250, Math.round(rawModal / 5) * 5);
    const spreadPct = 0.055 + rand() * 0.045;
    const minPrice = Math.max(200, Math.round((modalPrice * (1 - spreadPct)) / 5) * 5);
    const maxPrice = Math.round((modalPrice * (1 + spreadPct)) / 5) * 5;

    // Arrivals inversely correlated with price wave (higher in trough/harvest months)
    arrivalShock = 0.85 * arrivalShock + 0.14 * (rand() - 0.5);
    const arrivalSeason = 1 - (peakWave + troughWave) * 1.85;
    const arrivalsTonnes = Math.max(
      12,
      Number((commodity.baseArrivalsTonnes * Math.max(0.28, arrivalSeason) * (1 + arrivalShock) * (specialtyBoost > 1 ? 1.35 : 0.95)).toFixed(1))
    );

    rows[i] = {
      date: d.date,
      year: d.year,
      month: d.month,
      day: d.day,
      state,
      district,
      mandi,
      commodityId: commodity.id,
      commodityName: commodity.name,
      category: commodity.category,
      minPrice,
      maxPrice,
      modalPrice,
      arrivalsTonnes,
      rainfallMm,
      tempC,
      priceSource: 'REFERENCE_5Y_SERIES',
      weatherSource: 'REFERENCE_CLIMATE',
    };
  }

  baselineCache.set(cacheKey, rows);
  return rows;
}

export function mergeOverlays(
  baseline: DailyMarketRow[],
  weatherArchive: WeatherArchivePoint[] | null,
  liveWeatherToday: { date: string; tempC: number; rainfallMm: number } | null,
  agmarknetRows: AgmarknetOverlayRow[],
  manualObservations: ManualObservationInput[]
): DailyMarketRow[] {
  const weatherMap = new Map<string, WeatherArchivePoint>();
  if (weatherArchive) {
    for (const w of weatherArchive) {
      weatherMap.set(w.date, w);
    }
  }

  const agMap = new Map<string, AgmarknetOverlayRow>();
  for (const ag of agmarknetRows) {
    if (ag.date && ag.modalPrice > 0) {
      agMap.set(ag.date, ag);
    }
  }

  const manualMap = new Map<string, ManualObservationInput>();
  for (const m of manualObservations) {
    manualMap.set(m.date, m);
  }

  return baseline.map((row) => {
    let updated = row;

    // 1. Weather Archive overlay (real Open-Meteo historical weather)
    const archW = weatherMap.get(row.date);
    if (archW) {
      updated = {
        ...updated,
        tempC: Number(archW.tempMeanC.toFixed(1)),
        rainfallMm: Number(archW.rainfallMm.toFixed(1)),
        weatherSource: 'OPEN_METEO_ARCHIVE',
      };
    }

    // 2. Live Open-Meteo weather for today
    if (liveWeatherToday && liveWeatherToday.date === row.date) {
      updated = {
        ...updated,
        tempC: Number(liveWeatherToday.tempC.toFixed(1)),
        rainfallMm: Number(liveWeatherToday.rainfallMm.toFixed(1)),
        weatherSource: 'OPEN_METEO_LIVE',
      };
    }

    // 3. Live data.gov.in AGMARKNET overlay
    const ag = agMap.get(row.date);
    if (ag) {
      updated = {
        ...updated,
        modalPrice: Math.round(ag.modalPrice),
        minPrice: Math.round(ag.minPrice || ag.modalPrice * 0.94),
        maxPrice: Math.round(ag.maxPrice || ag.modalPrice * 1.06),
        arrivalsTonnes: ag.arrivalsTonnes ?? updated.arrivalsTonnes,
        priceSource: 'DATA_GOV_AGMARKNET',
      };
    }

    // 4. Highest Priority: Manual User Firestore Observation
    const manual = manualMap.get(row.date);
    if (manual) {
      updated = {
        ...updated,
        modalPrice: Math.round(manual.modalPrice),
        minPrice: Math.round(manual.minPrice),
        maxPrice: Math.round(manual.maxPrice),
        arrivalsTonnes: manual.arrivalsTonnes,
        priceSource: 'MANUAL_USER',
      };
    }

    return updated;
  });
}

// --- 5-Year Analysis & Strict Year-5 Holdout Validation ---
export function computeFiveYearAnalysis(rows: DailyMarketRow[]): FiveYearAnalysis {
  const byYear = new Map<number, DailyMarketRow[]>();
  const byMonth = new Map<number, number[]>();

  for (const r of rows) {
    if (!byYear.has(r.year)) byYear.set(r.year, []);
    byYear.get(r.year)!.push(r);
    if (!byMonth.has(r.month)) byMonth.set(r.month, []);
    byMonth.get(r.month)!.push(r.modalPrice);
  }

  const years = Array.from(byYear.keys()).sort((a, b) => a - b);
  const yearlyStats: YearlyStat[] = years.map((yr) => {
    const list = byYear.get(yr)!;
    const sumPrice = list.reduce((s, x) => s + x.modalPrice, 0);
    const minPrice = list.reduce((m, x) => Math.min(m, x.minPrice), Infinity);
    const maxPrice = list.reduce((m, x) => Math.max(m, x.maxPrice), -Infinity);
    const totalArrivals = list.reduce((s, x) => s + x.arrivalsTonnes, 0);
    const totalRainMm = list.reduce((s, x) => s + x.rainfallMm, 0);
    const avgTempC = list.reduce((s, x) => s + x.tempC, 0) / list.length;
    return {
      year: yr,
      avgPrice: Math.round(sumPrice / list.length),
      minPrice: Math.round(minPrice),
      maxPrice: Math.round(maxPrice),
      avgArrivals: Number((totalArrivals / list.length).toFixed(1)),
      totalArrivals: Math.round(totalArrivals),
      totalRainMm: Math.round(totalRainMm),
      avgTempC: Number(avgTempC.toFixed(1)),
      daysCount: list.length,
    };
  });

  // 5Y CAGR from first year avg to latest year avg
  const firstYearStat = yearlyStats[0];
  const lastYearStat = yearlyStats[yearlyStats.length - 1];
  const spanYears = Math.max(1, lastYearStat.year - firstYearStat.year);
  const cagr5yPct = Number(
    ((Math.pow(lastYearStat.avgPrice / Math.max(1, firstYearStat.avgPrice), 1 / spanYears) - 1) * 100).toFixed(2)
  );

  const allPrices = rows.map((r) => r.modalPrice);
  const fiveYearAvgPrice = Math.round(allPrices.reduce((s, v) => s + v, 0) / Math.max(1, allPrices.length));
  const variance = allPrices.reduce((s, v) => s + Math.pow(v - fiveYearAvgPrice, 2), 0) / Math.max(1, allPrices.length);
  const cvPct = Number(((Math.sqrt(variance) / Math.max(1, fiveYearAvgPrice)) * 100).toFixed(2));
  const latestPrice = rows[rows.length - 1]?.modalPrice ?? fiveYearAvgPrice;

  // Best & Lowest selling month
  let bestMonth = { month: 1, label: 'Jan', avgPrice: -Infinity };
  let lowestMonth = { month: 1, label: 'Jan', avgPrice: Infinity };
  const monthAvgMap = new Map<number, number>();

  for (let m = 1; m <= 12; m++) {
    const vals = byMonth.get(m) || [fiveYearAvgPrice];
    const avg = Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
    monthAvgMap.set(m, avg);
    if (avg > bestMonth.avgPrice) bestMonth = { month: m, label: MONTH_LABELS_EN[m - 1], avgPrice: avg };
    if (avg < lowestMonth.avgPrice) lowestMonth = { month: m, label: MONTH_LABELS_EN[m - 1], avgPrice: avg };
  }

  // Strict Year-5 Holdout Validation (Train ONLY on first 4 years, evaluate strictly on Year 5)
  const trainYears = years.slice(0, Math.min(4, Math.max(1, years.length - 1)));
  const testYear = years.length >= 5 ? years[4] : years[years.length - 1];
  const trainRows = rows.filter((r) => trainYears.includes(r.year));
  const testRows = rows.filter((r) => r.year === testYear);

  // Train seasonal index + linear annual drift strictly on trainRows
  const trainByYr = new Map<number, number[]>();
  const trainByMonth = new Map<number, number[]>();
  for (const r of trainRows) {
    if (!trainByYr.has(r.year)) trainByYr.set(r.year, []);
    trainByYr.get(r.year)!.push(r.modalPrice);
    if (!trainByMonth.has(r.month)) trainByMonth.set(r.month, []);
    trainByMonth.get(r.month)!.push(r.modalPrice);
  }
  const trainMean = trainRows.reduce((s, r) => s + r.modalPrice, 0) / Math.max(1, trainRows.length);
  const seasonalIdx = new Map<number, number>();
  for (let m = 1; m <= 12; m++) {
    const arr = trainByMonth.get(m);
    const mAvg = arr && arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : trainMean;
    seasonalIdx.set(m, mAvg / Math.max(1, trainMean));
  }

  // Fit annual level slope on trainYears
  const yrPairs = trainYears.map((y) => {
    const arr = trainByYr.get(y) || [trainMean];
    return { x: y, y: arr.reduce((s, v) => s + v, 0) / arr.length };
  });
  const meanX = yrPairs.reduce((s, p) => s + p.x, 0) / yrPairs.length;
  const meanY = yrPairs.reduce((s, p) => s + p.y, 0) / yrPairs.length;
  let num = 0;
  let den = 0;
  for (const p of yrPairs) {
    num += (p.x - meanX) * (p.y - meanY);
    den += (p.x - meanX) * (p.x - meanX);
  }
  const annualSlope = den > 0 ? num / den : 0;
  const testYearBaseLevel = meanY + annualSlope * (testYear - meanX);

  // Evaluate out-of-sample on testRows
  let absErrSum = 0;
  let sqErrSum = 0;
  let smapeSum = 0;
  const holdoutResiduals: number[] = [];

  for (const r of testRows) {
    const pred = Math.max(100, testYearBaseLevel * (seasonalIdx.get(r.month) ?? 1));
    const err = r.modalPrice - pred;
    holdoutResiduals.push(Math.abs(err));
    absErrSum += Math.abs(err);
    sqErrSum += err * err;
    smapeSum += (2 * Math.abs(err)) / (Math.abs(r.modalPrice) + Math.abs(pred) + 1e-6);
  }
  const nTest = Math.max(1, testRows.length);
  const mae = Math.round(absErrSum / nTest);
  const rmse = Math.round(Math.sqrt(sqErrSum / nTest));
  const smape = Number(((smapeSum / nTest) * 100).toFixed(2));

  // Build 12-Month Next-Year Outlook Band using full data trend + holdout residual uncertainty
  const nextYear = lastYearStat.year + 1;
  const fullSeasonalIdx = new Map<number, number>();
  for (let m = 1; m <= 12; m++) {
    fullSeasonalIdx.set(m, (monthAvgMap.get(m) ?? fiveYearAvgPrice) / Math.max(1, fiveYearAvgPrice));
  }
  const dampedGrowth = Math.max(-0.12, Math.min(0.18, cagr5yPct / 100));
  const nextYearLevel = lastYearStat.avgPrice * (1 + dampedGrowth * 0.78);
  const bandHalfWidthRatio = Math.max(0.06, Math.min(0.24, (rmse / Math.max(1, lastYearStat.avgPrice)) * 1.28));

  const nextYearMonthlyBand: MonthlyOutlookPoint[] = [];
  for (let m = 1; m <= 12; m++) {
    const sIdx = fullSeasonalIdx.get(m) ?? 1;
    const projected = Math.round(nextYearLevel * sIdx);
    const low80 = Math.max(200, Math.round(projected * (1 - bandHalfWidthRatio)));
    const high80 = Math.round(projected * (1 + bandHalfWidthRatio));
    nextYearMonthlyBand.push({
      month: m,
      monthLabel: MONTH_LABELS_EN[m - 1],
      projected,
      low80,
      high80,
      histAvg: monthAvgMap.get(m) ?? fiveYearAvgPrice,
    });
  }

  // Build YoY Seasonality Overlay Chart data (past 5 years + dashed next-year projection)
  const displayYears = years.slice(-5);
  const yoySeries = MONTH_LABELS_EN.map((monthLabel, idx) => {
    const m = idx + 1;
    const entry: { monthLabel: string; month: number; [k: string]: number | string | undefined } = {
      monthLabel,
      month: m,
      [`${nextYear} Proj`]: nextYearMonthlyBand[idx].projected,
    };
    for (const yr of displayYears) {
      const mRows = (byYear.get(yr) || []).filter((r) => r.month === m);
      if (mRows.length > 0) {
        entry[String(yr)] = Math.round(mRows.reduce((s, x) => s + x.modalPrice, 0) / mRows.length);
      }
    }
    return entry;
  });

  return {
    yearlyStats,
    cagr5yPct,
    fiveYearAvgPrice,
    latestPrice,
    bestSellingMonth: bestMonth,
    lowestSellingMonth: lowestMonth,
    holdout: {
      trainYearsLabel: `${trainYears[0]}–${trainYears[trainYears.length - 1]}`,
      testYear,
      mae,
      rmse,
      smape,
      sampleDays: testRows.length,
    },
    nextYearMonthlyBand,
    yoySeries,
    cvPct,
  };
}

// --- Short-Term Forecast: Damped Holt Exponential Smoothing + Walk-Forward Benchmark ---
export function computeShortTermForecast(
  rows: DailyMarketRow[],
  horizonDays: 7 | 15 | 30 = 15
): ShortTermForecastResult {
  const recent = rows.slice(-150);
  const prices = recent.map((r) => r.modalPrice);
  const n = prices.length;

  const alpha = 0.42;
  const beta = 0.14;
  const phi = 0.88; // damping factor

  // Helper to run Damped Holt one-step & h-step ahead
  function dampedHoltForecast(series: number[], steps: number) {
    let level = series[0];
    let trend = series.length > 1 ? (series[Math.min(6, series.length - 1)] - series[0]) / Math.min(6, series.length - 1) : 0;
    const oneStepResiduals: number[] = [];

    for (let t = 1; t < series.length; t++) {
      const fitted = level + phi * trend;
      oneStepResiduals.push(series[t] - fitted);
      const prevLevel = level;
      level = alpha * series[t] + (1 - alpha) * (level + phi * trend);
      trend = beta * (level - prevLevel) + (1 - beta) * phi * trend;
    }

    const preds: number[] = [];
    let phiSum = 0;
    for (let h = 1; h <= steps; h++) {
      phiSum += Math.pow(phi, h);
      preds.push(Math.max(200, level + phiSum * trend));
    }

    // Empirical residual std for 80% interval
    const lastRes = oneStepResiduals.slice(-60);
    const meanR = lastRes.reduce((s, v) => s + v, 0) / Math.max(1, lastRes.length);
    const varR = lastRes.reduce((s, v) => s + Math.pow(v - meanR, 2), 0) / Math.max(1, lastRes.length);
    const sigma = Math.max(15, Math.sqrt(varR));

    return { preds, sigma };
  }

  // Walk-forward benchmark over last 60 days (1-step ahead comparison)
  const evalWindow = Math.min(60, Math.max(10, n - 20));
  const startIdx = n - evalWindow;

  let holtAbs = 0, holtSq = 0, holtSmape = 0;
  let maAbs = 0, maSq = 0, maSmape = 0;
  let naiveAbs = 0, naiveSq = 0, naiveSmape = 0;

  // Incremental Holt state up to startIdx
  let hLevel = prices[0];
  let hTrend = prices.length > 1 ? (prices[Math.min(6, prices.length - 1)] - prices[0]) / Math.min(6, prices.length - 1) : 0;
  for (let t = 1; t < startIdx; t++) {
    const prevL = hLevel;
    hLevel = alpha * prices[t] + (1 - alpha) * (hLevel + phi * hTrend);
    hTrend = beta * (hLevel - prevL) + (1 - beta) * phi * hTrend;
  }

  for (let t = startIdx; t < n; t++) {
    const actual = prices[t];
    const holtPred = hLevel + phi * hTrend;
    const maSlice = prices.slice(Math.max(0, t - 7), t);
    const maPred = maSlice.reduce((s, v) => s + v, 0) / maSlice.length;
    const naivePred = prices[t - 1];

    const addErr = (pred: number, kind: 'holt' | 'ma' | 'naive') => {
      const e = Math.abs(actual - pred);
      const sm = (2 * e) / (Math.abs(actual) + Math.abs(pred) + 1e-6);
      if (kind === 'holt') { holtAbs += e; holtSq += e * e; holtSmape += sm; }
      if (kind === 'ma') { maAbs += e; maSq += e * e; maSmape += sm; }
      if (kind === 'naive') { naiveAbs += e; naiveSq += e * e; naiveSmape += sm; }
    };

    addErr(holtPred, 'holt');
    addErr(maPred, 'ma');
    addErr(naivePred, 'naive');

    const prevL = hLevel;
    hLevel = alpha * actual + (1 - alpha) * (hLevel + phi * hTrend);
    hTrend = beta * (hLevel - prevL) + (1 - beta) * phi * hTrend;
  }

  const benchmarks: BenchmarkRow[] = [
    {
      model: 'Damped Holt Trend (Active)',
      mae: Math.round(holtAbs / evalWindow),
      rmse: Math.round(Math.sqrt(holtSq / evalWindow)),
      smape: Number(((holtSmape / evalWindow) * 100).toFixed(2)),
    },
    {
      model: '7-Day Moving Average',
      mae: Math.round(maAbs / evalWindow),
      rmse: Math.round(Math.sqrt(maSq / evalWindow)),
      smape: Number(((maSmape / evalWindow) * 100).toFixed(2)),
    },
    {
      model: 'Naive (Last Price)',
      mae: Math.round(naiveAbs / evalWindow),
      rmse: Math.round(Math.sqrt(naiveSq / evalWindow)),
      smape: Number(((naiveSmape / evalWindow) * 100).toFixed(2)),
    },
  ];

  // Build chart series: last 35 historical days + future horizonDays
  const { preds, sigma } = dampedHoltForecast(prices, horizonDays);
  const histSlice = recent.slice(-35);
  const series: ForecastPoint[] = histSlice.map((r, idx) => {
    const globalIdx = recent.length - histSlice.length + idx;
    const maWindow = prices.slice(Math.max(0, globalIdx - 6), globalIdx + 1);
    const ma7 = Math.round(maWindow.reduce((s, v) => s + v, 0) / maWindow.length);
    return {
      date: r.date,
      actual: r.modalPrice,
      ma7,
      forecast: idx === histSlice.length - 1 ? r.modalPrice : undefined,
      low80: idx === histSlice.length - 1 ? r.modalPrice : undefined,
      high80: idx === histSlice.length - 1 ? r.modalPrice : undefined,
      isFuture: false,
    };
  });

  const lastDateStr = recent[recent.length - 1].date;
  const lastDate = new Date(`${lastDateStr}T00:00:00Z`);
  for (let h = 1; h <= horizonDays; h++) {
    const fDate = new Date(lastDate.getTime() + h * 86400000);
    const fVal = Math.round(preds[h - 1]);
    // 80% empirical band grows with sqrt(h)
    const halfBand = Math.round(1.2816 * sigma * Math.sqrt(h) * 0.72);
    series.push({
      date: formatDateISO(fDate),
      forecast: fVal,
      low80: Math.max(200, fVal - halfBand),
      high80: fVal + halfBand,
      isFuture: true,
    });
  }

  const latestActual = prices[prices.length - 1];
  const endForecastPrice = Math.round(preds[preds.length - 1]);
  const pctChange = Number((((endForecastPrice - latestActual) / Math.max(1, latestActual)) * 100).toFixed(2));

  return {
    horizonDays,
    series,
    endForecastPrice,
    pctChange,
    benchmarks,
    alpha,
    beta,
    phi,
  };
}

// --- Data Science Lab: Descriptive Stats, Pearson r, OLS, Z/IQR Anomalies, Supply-Demand ---
function computeOLS(xs: number[], ys: number[], dates: string[]): RegressionResult {
  const n = xs.length;
  const meanX = xs.reduce((s, v) => s + v, 0) / Math.max(1, n);
  const meanY = ys.reduce((s, v) => s + v, 0) / Math.max(1, n);
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const slope = denX > 0 ? num / denX : 0;
  const intercept = meanY - slope * meanX;
  const r = denX > 0 && denY > 0 ? num / Math.sqrt(denX * denY) : 0;

  // Subsample cleanly to ~160 points for smooth scatter visualization
  const step = Math.max(1, Math.floor(n / 160));
  const points: { x: number; y: number; regY: number; date: string }[] = [];
  for (let i = 0; i < n; i += step) {
    points.push({
      x: Number(xs[i].toFixed(1)),
      y: Math.round(ys[i]),
      regY: Math.round(slope * xs[i] + intercept),
      date: dates[i],
    });
  }
  points.sort((a, b) => a.x - b.x);

  return {
    slope: Number(slope.toFixed(4)),
    intercept: Number(intercept.toFixed(2)),
    r: Number(r.toFixed(3)),
    rSquared: Number((r * r).toFixed(3)),
    points,
  };
}

export function computeDataScienceLab(rows: DailyMarketRow[]): DataScienceLabStats {
  const prices = rows.map((r) => r.modalPrice);
  const n = prices.length;
  const sorted = [...prices].sort((a, b) => a - b);
  const mean = prices.reduce((s, v) => s + v, 0) / Math.max(1, n);
  const median = sorted[Math.floor(n / 2)] ?? mean;
  const q1 = sorted[Math.floor(n * 0.25)] ?? mean;
  const q3 = sorted[Math.floor(n * 0.75)] ?? mean;
  const iqr = q3 - q1;

  const variance = prices.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / Math.max(1, n);
  const stdDev = Math.sqrt(variance);
  const cvPct = (stdDev / Math.max(1, mean)) * 100;

  const m3 = prices.reduce((s, v) => s + Math.pow((v - mean) / Math.max(1e-6, stdDev), 3), 0) / Math.max(1, n);

  // Recent 365 days for crisp regression & correlations
  const recent = rows.slice(-365);
  const rDates = recent.map((r) => r.date);
  const rPrices = recent.map((r) => r.modalPrice);
  const corrPriceArrivals = computeOLS(recent.map((r) => r.arrivalsTonnes), rPrices, rDates);
  const corrPriceRainfall = computeOLS(recent.map((r) => r.rainfallMm), rPrices, rDates);
  const corrPriceTemp = computeOLS(recent.map((r) => r.tempC), rPrices, rDates);

  // Anomaly detection (Z-score >= 2.2 or IQR fence) over rolling recent 365 days
  const rMean = rPrices.reduce((s, v) => s + v, 0) / Math.max(1, rPrices.length);
  const rStd = Math.sqrt(rPrices.reduce((s, v) => s + Math.pow(v - rMean, 2), 0) / Math.max(1, rPrices.length));
  const rSorted = [...rPrices].sort((a, b) => a - b);
  const rQ1 = rSorted[Math.floor(rSorted.length * 0.25)] ?? rMean;
  const rQ3 = rSorted[Math.floor(rSorted.length * 0.75)] ?? rMean;
  const rIqr = rQ3 - rQ1;
  const lowFence = rQ1 - 1.5 * rIqr;
  const highFence = rQ3 + 1.5 * rIqr;

  const anomalies: PriceShockAnomaly[] = [];
  for (const r of recent) {
    const z = (r.modalPrice - rMean) / Math.max(1, rStd);
    const isZ = Math.abs(z) >= 2.15;
    const isIqr = r.modalPrice < lowFence || r.modalPrice > highFence;
    if (isZ || isIqr) {
      anomalies.push({
        date: r.date,
        modalPrice: r.modalPrice,
        zScore: Number(z.toFixed(2)),
        method: isZ && isIqr ? 'Z-Score & IQR' : isZ ? 'Z-Score' : 'IQR',
        direction: z >= 0 ? 'Spike' : 'Crash',
        arrivalsTonnes: r.arrivalsTonnes,
        rainfallMm: r.rainfallMm,
      });
    }
  }
  anomalies.sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore));

  // Supply-Demand 4-Quadrant Signal (last 30d vs previous 30d)
  const last30 = rows.slice(-30);
  const prev30 = rows.slice(-60, -30);
  const avgP1 = last30.reduce((s, r) => s + r.modalPrice, 0) / Math.max(1, last30.length);
  const avgP0 = prev30.reduce((s, r) => s + r.modalPrice, 0) / Math.max(1, prev30.length);
  const avgA1 = last30.reduce((s, r) => s + r.arrivalsTonnes, 0) / Math.max(1, last30.length);
  const avgA0 = prev30.reduce((s, r) => s + r.arrivalsTonnes, 0) / Math.max(1, prev30.length);

  const priceDelta30dPct = Number((((avgP1 - avgP0) / Math.max(1, avgP0)) * 100).toFixed(1));
  const arrivalsDelta30dPct = Number((((avgA1 - avgA0) / Math.max(1, avgA0)) * 100).toFixed(1));

  let supplyDemand: SupplyDemandSignal;
  if (priceDelta30dPct >= 0 && arrivalsDelta30dPct < 0) {
    supplyDemand = {
      quadrant: 'TIGHT_SUPPLY_RALLY',
      labelEn: 'Tight Supply · Price Rally',
      labelTe: 'తగ్గిన సరఫరా · ధర పెరుగుదల',
      summaryEn: 'Yard arrivals contracted while modal prices firmed—sellers hold pricing power.',
      summaryTe: 'మార్కెట్ రాబడి తగ్గి ధరలు బలపడ్డాయి — రైతులకు అనుకూల విక్రయ వాతావరణం.',
      priceDelta30dPct,
      arrivalsDelta30dPct,
    };
  } else if (priceDelta30dPct >= 0 && arrivalsDelta30dPct >= 0) {
    supplyDemand = {
      quadrant: 'STRONG_DEMAND',
      labelEn: 'Strong Demand · Absorbing Supply',
      labelTe: 'బలమైన డిమాండ్ · పెరిగిన రాబడి',
      summaryEn: 'Prices climbed even as yard arrivals rose, signalling brisk buyer/trader procurement.',
      summaryTe: 'రాబడి పెరిగినా ధరలు పెరగడం బలమైన వ్యాపార డిమాండ్‌ను సూచిస్తుంది.',
      priceDelta30dPct,
      arrivalsDelta30dPct,
    };
  } else if (priceDelta30dPct < 0 && arrivalsDelta30dPct >= 0) {
    supplyDemand = {
      quadrant: 'GLUT_PRESSURE',
      labelEn: 'Arrival Glut · Price Pressure',
      labelTe: 'అధిక రాబడి · ధర ఒత్తిడి',
      summaryEn: 'Peak harvest inflows are softening yard quotes; evaluate cold storage or staggered lots.',
      summaryTe: 'పంట రాబడి పెరగడంతో ధరపై ఒత్తిడి ఉంది; నిల్వ లేదా దశలవారీ అమ్మకాన్ని పరిశీలించండి.',
      priceDelta30dPct,
      arrivalsDelta30dPct,
    };
  } else {
    supplyDemand = {
      quadrant: 'QUIET_CONSOLIDATION',
      labelEn: 'Quiet Trade · Consolidation',
      labelTe: 'నిలకడైన వ్యాపారం · సమతౌల్యం',
      summaryEn: 'Both arrivals and prices eased modestly—watch upcoming weather and regional yard quotes.',
      summaryTe: 'రాబడి మరియు ధరలు రెండూ స్వల్పంగా తగ్గాయి — రాబోయే వాతావరణాన్ని గమనించండి.',
      priceDelta30dPct,
      arrivalsDelta30dPct,
    };
  }

  return {
    count: n,
    mean: Math.round(mean),
    median: Math.round(median),
    stdDev: Math.round(stdDev),
    cvPct: Number(cvPct.toFixed(2)),
    q1: Math.round(q1),
    q3: Math.round(q3),
    iqr: Math.round(iqr),
    skewness: Number(m3.toFixed(3)),
    corrPriceArrivals,
    corrPriceRainfall,
    corrPriceTemp,
    anomalies: anomalies.slice(0, 12),
    supplyDemand,
  };
}

// --- Next-Year Crop Predictor (35% CAGR, 30% Upside vs 5Y avg, 20% Stability, 15% Predictability) ---
export function rankNextYearCrops(
  state: StateName,
  district: string,
  mandi: string,
  seasonFilter: 'ALL' | SeasonType = 'ALL'
): CropRankScore[] {
  const raw = COMMODITIES.map((commodity) => {
    const series = buildReferenceSeries(state, district, mandi, commodity.id);
    const analysis = computeFiveYearAnalysis(series);
    const projectedNextYearAvg = Math.round(
      analysis.nextYearMonthlyBand.reduce((s, m) => s + m.projected, 0) / 12
    );
    const upsidePct = Number(
      (((projectedNextYearAvg - analysis.fiveYearAvgPrice) / Math.max(1, analysis.fiveYearAvgPrice)) * 100).toFixed(1)
    );
    return {
      commodity,
      cagrPct: analysis.cagr5yPct,
      upsidePct,
      cvPct: analysis.cvPct,
      holdoutSmape: analysis.holdout.smape,
      latestPrice: analysis.latestPrice,
      projectedNextYearAvg,
      bestMonthLabel: analysis.bestSellingMonth.label,
    };
  });

  // Min-max normalize across all 14 commodities for fair transparent scoring
  const minMax = (vals: number[]) => ({ min: Math.min(...vals), max: Math.max(...vals) });
  const cagrMM = minMax(raw.map((r) => r.cagrPct));
  const upMM = minMax(raw.map((r) => r.upsidePct));
  const cvMM = minMax(raw.map((r) => r.cvPct));
  const smapeMM = minMax(raw.map((r) => r.holdoutSmape));

  const normHigh = (v: number, mm: { min: number; max: number }) =>
    mm.max === mm.min ? 75 : Math.round(20 + ((v - mm.min) / (mm.max - mm.min)) * 80);
  const normLow = (v: number, mm: { min: number; max: number }) =>
    mm.max === mm.min ? 75 : Math.round(20 + ((mm.max - v) / (mm.max - mm.min)) * 80);

  const scored: CropRankScore[] = raw.map((r) => {
    const cagrScore = normHigh(r.cagrPct, cagrMM);
    const upsideScore = normHigh(r.upsidePct, upMM);
    const stabilityScore = normLow(r.cvPct, cvMM);
    const predictabilityScore = normLow(r.holdoutSmape, smapeMM);
    const totalScore = Number(
      (0.35 * cagrScore + 0.30 * upsideScore + 0.20 * stabilityScore + 0.15 * predictabilityScore).toFixed(1)
    );
    return {
      ...r,
      cagrScore,
      upsideScore,
      stabilityScore,
      predictabilityScore,
      totalScore,
    };
  });

  const filtered = seasonFilter === 'ALL' ? scored : scored.filter((s) => s.commodity.season === seasonFilter);
  return filtered.sort((a, b) => b.totalScore - a.totalScore);
}

// --- State-wide District/Mandi Comparison ---
export interface StateMandiQuote {
  district: string;
  teluguDistrict: string;
  mandi: string;
  modalPrice: number;
  arrivalsTonnes: number;
  change7dPct: number;
}

export function computeStateMandiComparison(state: StateName, commodityId: string): StateMandiQuote[] {
  const districts = DISTRICTS.filter((d) => d.state === state);
  const results: StateMandiQuote[] = [];
  for (const d of districts) {
    for (const mandi of d.mandis) {
      const series = buildReferenceSeries(state, d.name, mandi, commodityId);
      const last = series[series.length - 1];
      const prev7 = series[Math.max(0, series.length - 8)];
      const change7dPct = Number((((last.modalPrice - prev7.modalPrice) / Math.max(1, prev7.modalPrice)) * 100).toFixed(1));
      results.push({
        district: d.name,
        teluguDistrict: d.teluguName,
        mandi,
        modalPrice: last.modalPrice,
        arrivalsTonnes: last.arrivalsTonnes,
        change7dPct,
      });
    }
  }
  return results.sort((a, b) => b.modalPrice - a.modalPrice);
}

// --- CSV Generator (3 scopes, exact required 17 columns) ---
export type CsvExportScope = 'selected' | 'all_crops_mandi' | 'all_state_mandis';

export function buildCsvContent(
  scope: CsvExportScope,
  state: StateName,
  district: string,
  mandi: string,
  commodityId: string,
  activeMergedRows: DailyMarketRow[]
): { filename: string; csv: string; rowCount: number } {
  const header =
    'date,year,month,day,state,district,mandi,commodity,category,min_price_rs_q,max_price_rs_q,modal_price_rs_q,arrivals_tonnes,rainfall_mm,temp_c,price_source,weather_source';

  let rows: DailyMarketRow[] = [];
  if (scope === 'selected') {
    rows = activeMergedRows;
  } else if (scope === 'all_crops_mandi') {
    for (const c of COMMODITIES) {
      if (c.id === commodityId) {
        rows.push(...activeMergedRows);
      } else {
        rows.push(...buildReferenceSeries(state, district, mandi, c.id));
      }
    }
  } else {
    const stateDistricts = DISTRICTS.filter((d) => d.state === state);
    for (const d of stateDistricts) {
      for (const m of d.mandis) {
        if (d.name === district && m === mandi) {
          rows.push(...activeMergedRows);
        } else {
          rows.push(...buildReferenceSeries(state, d.name, m, commodityId));
        }
      }
    }
  }

  const escapeCsv = (val: string | number) => {
    const s = String(val);
    return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const lines = new Array<string>(rows.length + 1);
  lines[0] = header;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    lines[i + 1] = [
      r.date,
      r.year,
      r.month,
      r.day,
      escapeCsv(r.state),
      escapeCsv(r.district),
      escapeCsv(r.mandi),
      escapeCsv(r.commodityName),
      escapeCsv(r.category),
      r.minPrice,
      r.maxPrice,
      r.modalPrice,
      r.arrivalsTonnes,
      r.rainfallMm,
      r.tempC,
      r.priceSource,
      r.weatherSource,
    ].join(',');
  }

  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const filename =
    scope === 'selected'
      ? `agrimarket_2021_2026_${slug(mandi)}_${slug(commodityId)}.csv`
      : scope === 'all_crops_mandi'
      ? `agrimarket_2021_2026_${slug(mandi)}_all_14_crops.csv`
      : `agrimarket_2021_2026_${slug(state)}_${slug(commodityId)}_all_mandis.csv`;

  return { filename, csv: lines.join('\n'), rowCount: rows.length };
}
