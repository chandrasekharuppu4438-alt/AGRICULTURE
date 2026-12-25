import { DISTRICTS } from '../src/data/masterData.ts';
import type { DistrictInfo, StateName } from '../src/data/masterData.ts';
import type { FirestoreDocumentStore } from './firestoreRepository.ts';
import { formatUtcToIst } from './mandiIngestionService.ts';

export const WEATHER_COLLECTIONS = {
  snapshots: 'server_weather_snapshots',
} as const;

export const OPEN_METEO_LIVE_ATTRIBUTION =
  'Open-Meteo Weather Forecast API (https://api.open-meteo.com/v1/forecast · Timezone Asia/Kolkata)';
export const OPEN_METEO_ARCHIVE_ATTRIBUTION =
  'Open-Meteo Historical Weather Archive API (https://archive-api.open-meteo.com/v1/archive · Timezone Asia/Kolkata)';

export interface AgriWeatherAdvisory {
  heatStressLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'SEVERE';
  coldStressFlag: boolean;
  humidityFungalRisk: 'LOW' | 'MODERATE' | 'HIGH';
  rainfall7dTotalMm: number;
  rainfallTrend: 'DRY' | 'LIGHT_SHOWERS' | 'MODERATE_RAIN' | 'HEAVY_RAIN';
  harvestWindowSuitability: 'FAVORABLE' | 'CAUTION' | 'UNFAVORABLE';
  windDirectionCompass: string | null;
  cropAlerts: string[];
  summary: string;
  disclaimer: string;
}

export interface NormalizedLiveWeather {
  district: string;
  state: StateName;
  coordinates: { lat: number; lon: number };
  timezone: 'Asia/Kolkata';
  source: 'OPEN_METEO_LIVE';
  sourceAttribution: string;
  fetchedAtUtc: string;
  displayTimeIst: string;
  current: {
    time: string;
    tempC: number;
    humidityPct: number;
    precipitationMm: number;
    windKmh: number;
    windDirectionDeg: number | null;
    windDirectionCompass: string | null;
    cloudCoverPct: number | null;
    soilMoisture0to1: number | null;
    soilMoisture1to3: number | null;
    weatherCode: number;
  };
  daily: Array<{
    date: string;
    weatherCode: number;
    tempMaxC: number;
    tempMinC: number;
    rainfallMm: number;
    rainProbPct: number;
    windMaxKmh: number | null;
    windDirectionDominantDeg: number | null;
  }>;
  agriAdvisory: AgriWeatherAdvisory;
}

export interface NormalizedArchiveWeatherPoint {
  date: string;
  tempMeanC: number;
  tempMaxC?: number;
  tempMinC?: number;
  rainfallMm: number;
  windMaxKmh?: number;
  humidityMeanPct?: number;
}

export interface NormalizedArchiveWeather {
  district: string;
  state: StateName;
  coordinates: { lat: number; lon: number };
  timezone: 'Asia/Kolkata';
  source: 'OPEN_METEO_ARCHIVE';
  sourceAttribution: string;
  fetchedAtUtc: string;
  displayTimeIst: string;
  startDate: string;
  endDate: string;
  count: number;
  missingDaysExcluded: number;
  duplicateDatesRemoved: number;
  points: NormalizedArchiveWeatherPoint[];
}

export function resolveSupportedDistrict(districtName: string): DistrictInfo | null {
  const cleaned = districtName.trim().toLowerCase();
  if (!cleaned) return null;
  return (
    DISTRICTS.find((d) => d.name.toLowerCase() === cleaned) ||
    DISTRICTS.find((d) => d.agmarknetAliases.some((a) => a.toLowerCase() === cleaned)) ||
    null
  );
}

export function validateCoordinates(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

export function degreesToCompass(deg: number | null | undefined): string | null {
  if (deg === null || deg === undefined || !Number.isFinite(deg)) return null;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

function finiteOrNull(val: unknown, decimals = 1): number | null {
  if (val === null || val === undefined || typeof val !== 'number' || !Number.isFinite(val)) {
    return null;
  }
  return Number(val.toFixed(decimals));
}

function isIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

export function computeAgriWeatherAdvisory(
  current: NormalizedLiveWeather['current'],
  daily: NormalizedLiveWeather['daily']
): AgriWeatherAdvisory {
  const max7dTemp = daily.reduce((m, d) => Math.max(m, d.tempMaxC), current.tempC);
  const min7dTemp = daily.reduce((m, d) => Math.min(m, d.tempMinC), current.tempC);
  const rainfall7dTotalMm = Number(daily.reduce((sum, d) => sum + d.rainfallMm, 0).toFixed(1));
  const next3Days = daily.slice(0, 3);
  const next3dRainMm = next3Days.reduce((s, d) => s + d.rainfallMm, 0);
  const next3dMaxProb = next3Days.reduce((m, d) => Math.max(m, d.rainProbPct), 0);
  const next3dMaxWind = next3Days.reduce((m, d) => Math.max(m, d.windMaxKmh ?? current.windKmh), current.windKmh);

  const heatStressLevel: AgriWeatherAdvisory['heatStressLevel'] =
    max7dTemp >= 40 ? 'SEVERE' : max7dTemp >= 36 ? 'HIGH' : max7dTemp >= 32 ? 'MODERATE' : 'LOW';

  const coldStressFlag = min7dTemp <= 12;

  const humidityFungalRisk: AgriWeatherAdvisory['humidityFungalRisk'] =
    current.humidityPct >= 82 || (current.humidityPct >= 75 && next3dRainMm >= 10)
      ? 'HIGH'
      : current.humidityPct >= 68
      ? 'MODERATE'
      : 'LOW';

  const rainfallTrend: AgriWeatherAdvisory['rainfallTrend'] =
    rainfall7dTotalMm >= 50
      ? 'HEAVY_RAIN'
      : rainfall7dTotalMm >= 15
      ? 'MODERATE_RAIN'
      : rainfall7dTotalMm > 0
      ? 'LIGHT_SHOWERS'
      : 'DRY';

  const harvestWindowSuitability: AgriWeatherAdvisory['harvestWindowSuitability'] =
    next3dRainMm >= 15 || next3dMaxProb >= 70 || next3dMaxWind >= 40
      ? 'UNFAVORABLE'
      : next3dRainMm >= 3 || next3dMaxProb >= 40 || next3dMaxWind >= 28 || heatStressLevel === 'SEVERE'
      ? 'CAUTION'
      : 'FAVORABLE';

  const cropAlerts: string[] = [];
  if (heatStressLevel === 'HIGH' || heatStressLevel === 'SEVERE') {
    cropAlerts.push(`Heat stress watch (peak ${max7dTemp}°C): schedule Tomato & Onion irrigation during early morning/evening.`);
  }
  if (coldStressFlag) {
    cropAlerts.push(`Cool night watch (min ${min7dTemp}°C): monitor sensitive horticultural nurseries.`);
  }
  if (humidityFungalRisk === 'HIGH') {
    cropAlerts.push(`High humidity (${current.humidityPct}%): monitor Tomato/Onion/Dry Chilli for blight or fungal spotting.`);
  }
  if (rainfallTrend === 'HEAVY_RAIN' || rainfallTrend === 'MODERATE_RAIN') {
    cropAlerts.push(`Forecast 7-day rainfall (${rainfall7dTotalMm} mm): ensure field drainage and protect harvested Dry Chilli, Paddy & Maize lots from moisture.`);
  }
  if (harvestWindowSuitability === 'FAVORABLE') {
    cropAlerts.push('Dry 3-day outlook supports harvesting, sun-drying (Chilli/Paddy/Maize), and mandi dispatch.');
  }

  const summary = `Harvest window: ${harvestWindowSuitability}. Heat stress: ${heatStressLevel}. Fungal humidity risk: ${humidityFungalRisk}. 7-day cumulative forecast rainfall: ${rainfall7dTotalMm} mm (${rainfallTrend.replace('_', ' ').toLowerCase()}).`;

  return {
    heatStressLevel,
    coldStressFlag,
    humidityFungalRisk,
    rainfall7dTotalMm,
    rainfallTrend,
    harvestWindowSuitability,
    windDirectionCompass: current.windDirectionCompass,
    cropAlerts,
    summary,
    disclaimer:
      'Weather advisories summarize observed/forecast Open-Meteo conditions and do not imply guaranteed causal price movement.',
  };
}

export function parseOpenMeteoLivePayload(
  payload: Record<string, unknown>,
  district: DistrictInfo,
  fetchedAt: Date = new Date()
): NormalizedLiveWeather | null {
  const currentRaw = (payload.current ?? null) as Record<string, unknown> | null;
  const dailyRaw = (payload.daily ?? null) as Record<string, unknown> | null;
  const hourlyRaw = (payload.hourly ?? null) as Record<string, unknown> | null;

  if (!currentRaw || !dailyRaw) return null;

  const tempC = finiteOrNull(currentRaw.temperature_2m, 1);
  const humidityPct = finiteOrNull(currentRaw.relative_humidity_2m, 0);
  const precipitationMm = finiteOrNull(currentRaw.precipitation, 1);
  const windKmh = finiteOrNull(currentRaw.wind_speed_10m, 1);
  const weatherCode = finiteOrNull(currentRaw.weather_code, 0);

  if (tempC === null || humidityPct === null || precipitationMm === null || windKmh === null || weatherCode === null) {
    return null;
  }

  const windDirectionDeg = finiteOrNull(currentRaw.wind_direction_10m, 0);
  const cloudCoverPct = finiteOrNull(currentRaw.cloud_cover, 0);

  // Extract latest non-null soil moisture aligned to current hour (never fabricated!)
  let soilMoisture0to1: number | null = null;
  let soilMoisture1to3: number | null = null;
  if (hourlyRaw && Array.isArray(hourlyRaw.time)) {
    const hTimes = hourlyRaw.time as string[];
    const sm0 = Array.isArray(hourlyRaw.soil_moisture_0_to_1cm)
      ? (hourlyRaw.soil_moisture_0_to_1cm as (number | null)[])
      : [];
    const sm1 = Array.isArray(hourlyRaw.soil_moisture_1_to_3cm)
      ? (hourlyRaw.soil_moisture_1_to_3cm as (number | null)[])
      : [];
    const currentPrefix = typeof currentRaw.time === 'string' ? currentRaw.time.slice(0, 13) : '';
    let idx = currentPrefix ? hTimes.findIndex((t) => typeof t === 'string' && t.startsWith(currentPrefix)) : -1;
    if (idx < 0) idx = 0;
    soilMoisture0to1 = finiteOrNull(sm0[idx], 3);
    soilMoisture1to3 = finiteOrNull(sm1[idx], 3);
  }

  const times = Array.isArray(dailyRaw.time) ? (dailyRaw.time as unknown[]) : [];
  const codes = Array.isArray(dailyRaw.weather_code) ? (dailyRaw.weather_code as unknown[]) : [];
  const tMax = Array.isArray(dailyRaw.temperature_2m_max) ? (dailyRaw.temperature_2m_max as unknown[]) : [];
  const tMin = Array.isArray(dailyRaw.temperature_2m_min) ? (dailyRaw.temperature_2m_min as unknown[]) : [];
  const rain = Array.isArray(dailyRaw.precipitation_sum) ? (dailyRaw.precipitation_sum as unknown[]) : [];
  const rainProb = Array.isArray(dailyRaw.precipitation_probability_max)
    ? (dailyRaw.precipitation_probability_max as unknown[])
    : [];
  const windMax = Array.isArray(dailyRaw.wind_speed_10m_max) ? (dailyRaw.wind_speed_10m_max as unknown[]) : [];
  const windDom = Array.isArray(dailyRaw.wind_direction_10m_dominant)
    ? (dailyRaw.wind_direction_10m_dominant as unknown[])
    : [];

  const seenDates = new Set<string>();
  const daily: NormalizedLiveWeather['daily'] = [];

  for (let i = 0; i < times.length; i++) {
    const date = times[i];
    if (!isIsoDate(date) || seenDates.has(date)) continue;
    const maxC = finiteOrNull(tMax[i], 1);
    const minC = finiteOrNull(tMin[i], 1);
    if (maxC === null || minC === null) continue;
    seenDates.add(date);
    daily.push({
      date,
      weatherCode: finiteOrNull(codes[i], 0) ?? 0,
      tempMaxC: maxC,
      tempMinC: minC,
      rainfallMm: finiteOrNull(rain[i], 1) ?? 0,
      rainProbPct: finiteOrNull(rainProb[i], 0) ?? 0,
      windMaxKmh: finiteOrNull(windMax[i], 1),
      windDirectionDominantDeg: finiteOrNull(windDom[i], 0),
    });
  }

  daily.sort((a, b) => a.date.localeCompare(b.date));

  const current: NormalizedLiveWeather['current'] = {
    time: typeof currentRaw.time === 'string' ? currentRaw.time : fetchedAt.toISOString(),
    tempC,
    humidityPct,
    precipitationMm,
    windKmh,
    windDirectionDeg,
    windDirectionCompass: degreesToCompass(windDirectionDeg),
    cloudCoverPct,
    soilMoisture0to1,
    soilMoisture1to3,
    weatherCode,
  };

  return {
    district: district.name,
    state: district.state,
    coordinates: { lat: district.lat, lon: district.lon },
    timezone: 'Asia/Kolkata',
    source: 'OPEN_METEO_LIVE',
    sourceAttribution: OPEN_METEO_LIVE_ATTRIBUTION,
    fetchedAtUtc: fetchedAt.toISOString(),
    displayTimeIst: formatUtcToIst(fetchedAt),
    current,
    daily,
    agriAdvisory: computeAgriWeatherAdvisory(current, daily),
  };
}

export function parseOpenMeteoArchivePayload(
  payload: Record<string, unknown>,
  district: DistrictInfo,
  startDate: string,
  endDate: string,
  fetchedAt: Date = new Date()
): NormalizedArchiveWeather | null {
  const dailyRaw = (payload.daily ?? null) as Record<string, unknown> | null;
  if (!dailyRaw || !Array.isArray(dailyRaw.time)) return null;

  const times = dailyRaw.time as unknown[];
  const tMean = Array.isArray(dailyRaw.temperature_2m_mean) ? (dailyRaw.temperature_2m_mean as unknown[]) : [];
  const tMax = Array.isArray(dailyRaw.temperature_2m_max) ? (dailyRaw.temperature_2m_max as unknown[]) : [];
  const tMin = Array.isArray(dailyRaw.temperature_2m_min) ? (dailyRaw.temperature_2m_min as unknown[]) : [];
  const rains = Array.isArray(dailyRaw.precipitation_sum) ? (dailyRaw.precipitation_sum as unknown[]) : [];
  const windMax = Array.isArray(dailyRaw.wind_speed_10m_max) ? (dailyRaw.wind_speed_10m_max as unknown[]) : [];
  const humMean = Array.isArray(dailyRaw.relative_humidity_2m_mean)
    ? (dailyRaw.relative_humidity_2m_mean as unknown[])
    : [];

  const seenDates = new Set<string>();
  let missingDaysExcluded = 0;
  let duplicateDatesRemoved = 0;
  const points: NormalizedArchiveWeatherPoint[] = [];

  for (let i = 0; i < times.length; i++) {
    const date = times[i];
    if (!isIsoDate(date)) {
      missingDaysExcluded += 1;
      continue;
    }
    if (seenDates.has(date)) {
      duplicateDatesRemoved += 1;
      continue;
    }
    const meanC = finiteOrNull(tMean[i], 1);
    const rainMm = finiteOrNull(rains[i], 1);
    if (meanC === null || rainMm === null) {
      missingDaysExcluded += 1;
      continue;
    }
    seenDates.add(date);
    const maxC = finiteOrNull(tMax[i], 1);
    const minC = finiteOrNull(tMin[i], 1);
    const wMax = finiteOrNull(windMax[i], 1);
    const hum = finiteOrNull(humMean[i], 0);

    points.push({
      date,
      tempMeanC: meanC,
      ...(maxC !== null ? { tempMaxC: maxC } : {}),
      ...(minC !== null ? { tempMinC: minC } : {}),
      rainfallMm: rainMm,
      ...(wMax !== null ? { windMaxKmh: wMax } : {}),
      ...(hum !== null ? { humidityMeanPct: hum } : {}),
    });
  }

  points.sort((a, b) => a.date.localeCompare(b.date));

  return {
    district: district.name,
    state: district.state,
    coordinates: { lat: district.lat, lon: district.lon },
    timezone: 'Asia/Kolkata',
    source: 'OPEN_METEO_ARCHIVE',
    sourceAttribution: OPEN_METEO_ARCHIVE_ATTRIBUTION,
    fetchedAtUtc: fetchedAt.toISOString(),
    displayTimeIst: formatUtcToIst(fetchedAt),
    startDate,
    endDate,
    count: points.length,
    missingDaysExcluded,
    duplicateDatesRemoved,
    points,
  };
}

export async function fetchOpenMeteoWithRetry(
  url: string,
  timeoutMs = 12000,
  maxAttempts = 2
): Promise<{ ok: boolean; status: number; data: unknown; attempts: number }> {
  let lastStatus = 0;
  let lastData: unknown = null;
  let lastErr: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      const text = await res.text();
      let json: unknown = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = { raw: text.slice(0, 300) };
      }
      lastStatus = res.status;
      lastData = json;
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
        return { ok: res.ok, status: res.status, data: json, attempts: attempt };
      }
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }

    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 250 * attempt));
    }
  }

  if (lastErr && lastStatus === 0) {
    throw lastErr;
  }
  return { ok: false, status: lastStatus || 502, data: lastData, attempts: maxAttempts };
}

export class WeatherSnapshotStore {
  private readonly store: FirestoreDocumentStore | null;

  constructor(store: FirestoreDocumentStore | null) {
    this.store = store;
  }

  private docKey(kind: 'live' | 'archive', district: string): string {
    return `${kind}_${district.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
  }

  public async saveLiveSnapshot(data: NormalizedLiveWeather): Promise<boolean> {
    if (!this.store) return false;
    try {
      await this.store.setDoc(
        WEATHER_COLLECTIONS.snapshots,
        this.docKey('live', data.district),
        data as unknown as Record<string, unknown>
      );
      return true;
    } catch {
      return false;
    }
  }

  public async loadLiveSnapshot(district: string): Promise<NormalizedLiveWeather | null> {
    if (!this.store) return null;
    try {
      const doc = await this.store.getDoc<NormalizedLiveWeather & Record<string, unknown>>(
        WEATHER_COLLECTIONS.snapshots,
        this.docKey('live', district)
      );
      return doc ?? null;
    } catch {
      return null;
    }
  }

  public async saveArchiveMetadata(data: NormalizedArchiveWeather): Promise<boolean> {
    if (!this.store) return false;
    try {
      // Persist compact audit metadata + last 30 verified archive days (stays well under 1 MiB)
      await this.store.setDoc(WEATHER_COLLECTIONS.snapshots, this.docKey('archive', data.district), {
        district: data.district,
        state: data.state,
        coordinates: data.coordinates,
        source: data.source,
        startDate: data.startDate,
        endDate: data.endDate,
        count: data.count,
        missingDaysExcluded: data.missingDaysExcluded,
        duplicateDatesRemoved: data.duplicateDatesRemoved,
        fetchedAtUtc: data.fetchedAtUtc,
        displayTimeIst: data.displayTimeIst,
        recentPoints30d: data.points.slice(-30),
      });
      return true;
    } catch {
      return false;
    }
  }
}
