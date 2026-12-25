import { AgmarknetOverlayRow, WeatherArchivePoint } from './analyticsEngine';
import { StateName } from '../data/masterData';
import type {
  ProcurementCommoditiesResponse,
  ProcurementDatasetType,
  ProcurementDistrictsResponse,
  ProcurementImportHistoryItem,
  ProcurementImportResult,
  ProcurementMandalsResponse,
  ProcurementOverviewResponse,
  ProcurementRbksResponse,
  ProcurementSeasonalResponse,
} from './procurementTypes';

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

export interface LiveWeatherResponse {
  district: string;
  state: StateName;
  coordinates?: { lat: number; lon: number };
  timezone?: string;
  source: 'OPEN_METEO_LIVE';
  sourceAttribution?: string;
  fetchedAtUtc?: string;
  displayTimeIst?: string;
  cached?: boolean;
  stale?: boolean;
  warning?: string;
  current: {
    time: string;
    tempC: number;
    humidityPct: number;
    precipitationMm: number;
    windKmh: number;
    windDirectionDeg?: number | null;
    windDirectionCompass?: string | null;
    cloudCoverPct?: number | null;
    soilMoisture0to1?: number | null;
    soilMoisture1to3?: number | null;
    weatherCode: number;
  };
  daily: {
    date: string;
    weatherCode: number;
    tempMaxC: number;
    tempMinC: number;
    rainfallMm: number;
    rainProbPct: number;
    windMaxKmh?: number | null;
    windDirectionDominantDeg?: number | null;
  }[];
  agriAdvisory?: AgriWeatherAdvisory;
}

export interface ArchiveWeatherResponse {
  district: string;
  state: StateName;
  coordinates?: { lat: number; lon: number };
  source: 'OPEN_METEO_ARCHIVE';
  sourceAttribution?: string;
  fetchedAtUtc?: string;
  displayTimeIst?: string;
  cached?: boolean;
  stale?: boolean;
  warning?: string;
  startDate: string;
  endDate: string;
  count: number;
  missingDaysExcluded?: number;
  duplicateDatesRemoved?: number;
  points: WeatherArchivePoint[];
}

export interface ArrivalAnalyticsSummary {
  arrivalsAvailable: boolean;
  message: string;
  recordsWithArrivals: number;
  totalRecordsEvaluated: number;
  totalArrivalsTonnes: number | null;
  dailyArrivals: { date: string; totalTonnes: number; marketCount: number }[];
  cropWiseArrivals: { commodity: string; totalTonnes: number; avgModalPrice: number; recordCount: number }[];
  districtWiseArrivals: { district: string; totalTonnes: number; avgModalPrice: number; recordCount: number }[];
  marketWiseArrivals: { market: string; district: string; totalTonnes: number; avgModalPrice: number; recordCount: number }[];
  priceArrivalCorrelation: { pearsonR: number; sampleSize: number; note: string } | null;
}

export interface VerifiedAgmarknetRow extends AgmarknetOverlayRow {
  sourceRecordId?: string;
  canonicalDistrict?: string;
  canonicalCommodity?: string;
  variety?: string;
  grade?: string;
  arrivalDate?: string;
  arrivalQty?: number | null;
  arrivalUnit?: 'Tonnes' | 'Quintals' | null;
  unit?: string;
  lastUpdatedUtc?: string;
  lastUpdatedIst?: string;
}

export interface AgmarknetSyncResponse {
  configured: boolean;
  source: 'DATA_GOV_AGMARKNET';
  sourceAttribution?: string;
  filterUsed?: string;
  cached?: boolean;
  isLiveFetch?: boolean;
  stale?: boolean;
  fallbackUsed?: boolean;
  fallbackSource?: 'MEMORY_CACHE' | 'FIRESTORE_VERIFIED_SNAPSHOT';
  snapshotTimestampUtc?: string;
  snapshotTimestampIst?: string;
  staleNotice?: string;
  upstreamErrorCode?: string;
  snapshotAvailable?: boolean;
  warning?: string;
  errorCode?: string;
  freshnessMinutes?: number;
  latestRecordDate?: string | null;
  totalStateRecords?: number;
  matchedCount?: number;
  matchedRecords?: VerifiedAgmarknetRow[];
  targetCropCoverage?: {
    tomato: number;
    onion: number;
    dryChilli: number;
    paddy: number;
    maize: number;
  };
  arrivalAnalytics?: ArrivalAnalyticsSummary;
  ingestionSummary?: {
    batchId: string;
    persistedToFirestore: boolean;
    rawCount: number;
    validCount: number;
    rejectedCount: number;
    insertedCount: number;
    duplicateCount: number;
    ingestedAtUtc: string;
    ingestedAtIst: string;
  };
  stateSampleRecords?: VerifiedAgmarknetRow[];
  syncedAt?: string;
  lastUpdatedUtc?: string;
  lastUpdatedIst?: string;
  error?: string;
}

export interface KccRecord {
  id: string;
  state: string;
  district: string;
  crop: string;
  queryType: string;
  queryText: string;
  kccAns: string;
  createdOn: string;
  sector: string;
}

export interface KccResponse {
  configured: boolean;
  source: 'DATA_GOV_KCC';
  matchedCasing?: string;
  totalFetched?: number;
  records: KccRecord[];
  error?: string;
}

export async function fetchArchiveWeather(district: string): Promise<ArchiveWeatherResponse> {
  const res = await fetch(`/api/weather/archive?district=${encodeURIComponent(district)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Archive weather request failed');
  return data;
}

export async function fetchLiveWeather(district: string): Promise<LiveWeatherResponse> {
  const res = await fetch(`/api/weather/live?district=${encodeURIComponent(district)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Live weather request failed');
  return data;
}

export async function fetchAgmarknetSync(
  state: StateName,
  district: string,
  commodity: string
): Promise<AgmarknetSyncResponse> {
  const params = new URLSearchParams({ state, district, commodity });
  const res = await fetch(`/api/agmarknet?${params.toString()}`);
  const data = await res.json();
  return data;
}

export async function fetchKccLogs(params: {
  state: StateName;
  year?: string;
  month?: string;
  q?: string;
}): Promise<KccResponse> {
  const sp = new URLSearchParams({ state: params.state });
  if (params.year) sp.set('year', params.year);
  if (params.month) sp.set('month', params.month);
  if (params.q) sp.set('q', params.q);
  const res = await fetch(`/api/kcc?${sp.toString()}`);
  const data = await res.json();
  return data;
}

export async function requestExecutiveBrief(lang: 'en' | 'te', context: Record<string, unknown>): Promise<string> {
  const res = await fetch('/api/gemini/brief', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lang, context }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Brief generation failed');
  return data.text;
}

export async function requestGeminiChat(payload: {
  message: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  lang: 'en' | 'te';
  marketContext: Record<string, unknown>;
}): Promise<string> {
  const res = await fetch('/api/gemini/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Chat request failed');
  return data.reply;
}

export async function streamGeminiChat(
  payload: {
    message: string;
    history: { role: 'user' | 'assistant'; text: string }[];
    lang: 'en' | 'te';
    marketContext: Record<string, unknown>;
  },
  onDelta: (chunk: string) => void
): Promise<void> {
  const res = await fetch('/api/gemini/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok || !res.body) {
    let errText = 'Streaming chat failed';
    try {
      const data = await res.json();
      if (data?.error) errText = data.error;
    } catch {
      // ignore parse failure
    }
    throw new Error(errText);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';
    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;
      const evt = JSON.parse(jsonStr) as { type: string; text?: string; error?: string };
      if (evt.type === 'delta' && evt.text) {
        onDelta(evt.text);
      } else if (evt.type === 'error') {
        throw new Error(evt.error || 'Stream interrupted');
      }
    }
  }
}

export interface LeafScreeningResult {
  isSupportedLeaf: boolean;
  category: 'HEALTHY' | 'DISEASE' | 'NUTRIENT_DEFICIENCY' | 'PEST_STRESS' | 'UNCERTAIN' | 'NOT_A_SUPPORTED_LEAF';
  primaryLabel: string;
  confidencePct: number;
  uncertainGateTriggered: boolean;
  visualObservations: string;
  soilLinkageCauses: string[];
  ipmSteps: string[];
  officerAdvice: string;
  screenedAt: string;
}

export interface SoilOcrExtracted {
  nitrogen: number | null;
  phosphorus: number | null;
  potassium: number | null;
  ph: number | null;
  ec: number | null;
  moisture: number | null;
  organicCarbonPct: number | null;
  zincPpm: number | null;
  ironPpm: number | null;
  sulphurPpm: number | null;
  testDate: string | null;
  confidencePct: number;
  extractionNotes: string;
}

export interface IotDeviceCredentials {
  deviceId: string;
  deviceKey: string;
  label: string;
  district: string;
  createdAt: string;
}

export interface IotReading {
  id: string;
  deviceId: string;
  district: string;
  moisture: number;
  temp: number;
  humidity: number;
  ph?: number;
  at: string;
}

export async function requestLeafScreening(payload: {
  imageBase64: string;
  mimeType: string;
  cropName: string;
  district: string;
  state: string;
  lang: 'en' | 'te';
  soilReport: Record<string, unknown> | null;
  iotReading?: Record<string, unknown> | null;
}): Promise<LeafScreeningResult> {
  const res = await fetch('/api/gemini/leaf-screen', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Leaf screening failed');
  return data.result;
}

export async function requestSoilCardOcr(payload: {
  imageBase64: string;
  mimeType: string;
  lang: 'en' | 'te';
}): Promise<{ extracted: SoilOcrExtracted; extractedAt: string }> {
  const res = await fetch('/api/gemini/soil-ocr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Soil Health Card OCR failed');
  return data;
}

export interface IotDeviceSummary {
  deviceId: string;
  ownerUserId: string;
  ownerName?: string;
  ownerRole?: ApiUserRole;
  label: string;
  district: string;
  revoked: boolean;
  revokedAt: string | null;
  createdAt: string;
}

export async function registerIotDevice(label: string, district: string): Promise<IotDeviceCredentials> {
  const res = await fetch('/api/iot/devices', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ label, district }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Failed to register ESP32 device');
  }
  return data;
}

export async function fetchIotDevices(): Promise<IotDeviceSummary[]> {
  const res = await fetch('/api/iot/devices', { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Failed to load IoT devices');
  }
  return Array.isArray(data.devices) ? data.devices : [];
}

export async function revokeIotDevice(deviceId: string): Promise<IotDeviceSummary> {
  const res = await fetch(`/api/iot/devices/${encodeURIComponent(deviceId)}/revoke`, {
    method: 'PATCH',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Failed to revoke ESP32 device');
  }
  return data.device;
}

export async function postIotReading(
  deviceId: string,
  deviceKey: string,
  values: { moisture: number; temp: number; humidity: number; ph?: number }
): Promise<{ status: number; reading?: IotReading; error?: string }> {
  const res = await fetch('/api/iot/readings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-device-id': deviceId,
      'x-device-key': deviceKey,
    },
    body: JSON.stringify(values),
  });
  const data = await res.json();
  return { status: res.status, reading: data.reading, error: data.error || data.message };
}

export async function fetchIotReadings(deviceId?: string): Promise<IotReading[]> {
  const q = deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : '';
  const res = await fetch(`/api/iot/readings${q}`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Failed to load IoT sensor readings');
  }
  return Array.isArray(data.readings) ? data.readings : [];
}

export function speakBilingual(text: string, lang: 'en' | 'te'): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    const u = new SpeechSynthesisUtterance(text.slice(0, 700));
    u.lang = lang === 'te' ? 'te-IN' : 'en-IN';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}

export interface WebIntelResponse {
  summary: string;
  sources: { title: string; url: string }[];
  queriedAt: string;
}

export interface StructuredTradePlan {
  verdict: 'SELL_NOW' | 'STAGGER_SELL' | 'HOLD_STORE';
  confidencePct: number;
  headline: string;
  sellNowPct: number;
  staggerPct: number;
  targetExitPriceRsQ: number;
  stopLossFloorRsQ: number;
  estimatedRevenueRs: number;
  risks: { category: string; level: 'Low' | 'Medium' | 'High'; mitigation: string }[];
  weeklyPlan: { week: string; action: string; rationale: string }[];
  negotiationScript: string;
}

export interface NeuralTtsResponse {
  audioBase64: string;
  mimeType: string;
  voice: string;
  language: string;
}

export interface VoiceAskResponse {
  transcript: string;
  reply: string;
}

export interface AiSocTriageReport {
  riskScore: number;
  attackStage: string;
  threatSummary: string;
  businessImpact: string;
  immediateActions: string[];
  hardeningRuleHint: string;
}

export async function requestWebIntel(payload: {
  query: string;
  state: string;
  district: string;
  mandi: string;
  commodity: string;
  lang: 'en' | 'te';
}): Promise<WebIntelResponse> {
  const res = await fetch('/api/gemini/web-intel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Web intelligence request failed');
  return data;
}

export async function requestStructuredTradePlan(payload: {
  lang: 'en' | 'te';
  quantityQuintals: number;
  hasColdStorage: boolean;
  context: Record<string, unknown>;
}): Promise<{ plan: StructuredTradePlan; generatedAt: string }> {
  const res = await fetch('/api/gemini/trade-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Trade plan generation failed');
  return data;
}

export async function requestNeuralTts(payload: {
  text: string;
  lang: 'en' | 'te';
  voice: 'Kore' | 'Puck' | 'Fenrir' | 'Zephyr' | 'Charon';
  style?: string;
}): Promise<NeuralTtsResponse> {
  const res = await fetch('/api/gemini/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Neural voice synthesis failed');
  return data;
}

export async function requestVoiceAsk(payload: {
  audioBase64: string;
  mimeType: string;
  lang: 'en' | 'te';
  marketContext: Record<string, unknown>;
}): Promise<VoiceAskResponse> {
  const res = await fetch('/api/gemini/voice-ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Voice transcription request failed');
  return data;
}

export async function requestAiSocAnalysis(payload: {
  payload: string;
  vector: string;
  matchedRule: string;
  lang: 'en' | 'te';
}): Promise<{ triage: AiSocTriageReport; analyzedAt: string }> {
  const res = await fetch('/api/gemini/security-analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'AI SOC analysis failed');
  return data;
}

export function weatherCodeToLabel(code: number, lang: 'en' | 'te'): string {
  if (code === 0) return lang === 'te' ? 'నిర్మల ఆకాశం' : 'Clear Sky';
  if (code <= 3) return lang === 'te' ? 'పాక్షిక మేఘాలు' : 'Partly Cloudy';
  if (code <= 48) return lang === 'te' ? 'పొగమంచు' : 'Mist / Fog';
  if (code <= 57) return lang === 'te' ? 'చిరుజల్లులు' : 'Drizzle';
  if (code <= 67) return lang === 'te' ? 'వర్షం' : 'Rain';
  if (code <= 82) return lang === 'te' ? 'భారీ వర్షపు జల్లులు' : 'Rain Showers';
  return lang === 'te' ? 'ఉరుములతో వర్షం' : 'Thunderstorm';
}

// =========================================================================
// Server-Side Role Auth (In-Memory Bearer Token — NEVER stored in localStorage)
// & Verified Farmer-to-Industry Marketplace API Client
// =========================================================================
export type ApiUserRole = 'farmer' | 'buyer' | 'admin';

export interface ApiAuthUser {
  id: string;
  name: string;
  phone: string;
  role: ApiUserRole;
}

export interface ServerBuyerAccount {
  id: string;
  ownerUserId: string;
  companyName: string;
  licenceOrGst: string;
  state: StateName;
  district: string;
  contactLabel: string;
  verified: boolean;
  verifiedAt: string | null;
  reliabilityScore: number;
  createdAt: string;
}

export interface ServerBuyerRequirement {
  id: string;
  buyerId: string;
  commodityId: string;
  neededQtyQuintals: number;
  offeredPriceRsQ: number;
  grade: string;
  validTill: string;
  district: string;
  createdAt: string;
}

export interface ServerMarketplaceOffer {
  id: string;
  listingLabel: string;
  buyerId: string;
  buyerCompany: string;
  offeredPriceRsQ: number;
  quantityQuintals: number;
  status: 'pending' | 'accepted' | 'declined';
  deliveryStatus: string;
  paymentStatus: string;
  createdAt: string;
}

export interface MarketplaceStateResponse {
  buyers: ServerBuyerAccount[];
  requirements: ServerBuyerRequirement[];
  offers: ServerMarketplaceOffer[];
  auditLogs: string[];
}

export interface LiveServerSecurityEvent {
  id: string;
  at: string;
  category: 'AUTH' | 'RBAC' | 'MARKETPLACE' | 'IOT' | 'UPLOAD' | 'RATE_LIMIT';
  action: string;
  httpStatus: number;
  detail: string;
}

let inMemoryAuthToken: string | null = null;
let inMemoryRoleUser: ApiAuthUser | null = null;
const roleSessionListeners = new Set<(user: ApiAuthUser | null) => void>();

function notifyRoleSession(): void {
  for (const listener of roleSessionListeners) {
    listener(inMemoryRoleUser);
  }
}

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
  if (!token && inMemoryRoleUser !== null) {
    inMemoryRoleUser = null;
    notifyRoleSession();
  }
}
export function getInMemoryAuthToken(): string | null {
  return inMemoryAuthToken;
}
export function getRoleSessionUser(): ApiAuthUser | null {
  return inMemoryRoleUser;
}
export function setRoleSession(user: ApiAuthUser | null, token: string | null): void {
  inMemoryAuthToken = token;
  inMemoryRoleUser = user;
  notifyRoleSession();
}
export function subscribeRoleSession(listener: (user: ApiAuthUser | null) => void): () => void {
  roleSessionListeners.add(listener);
  return () => {
    roleSessionListeners.delete(listener);
  };
}

export function getAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...(inMemoryAuthToken ? { Authorization: `Bearer ${inMemoryAuthToken}` } : {}),
    ...extra,
  };
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return getAuthHeaders(extra);
}

export async function apiRegisterRoleUser(payload: {
  name: string;
  phone: string;
  password: string;
  role: 'farmer' | 'buyer';
  consentAccepted: boolean;
}): Promise<{ user: ApiAuthUser; token: string }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Registration failed');
  setRoleSession(data.user, data.token);
  return data;
}

export async function apiLoginRoleUser(payload: {
  phone: string;
  password: string;
}): Promise<{ user: ApiAuthUser; token: string }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Login failed');
  setRoleSession(data.user, data.token);
  return data;
}

export async function apiGetAdminStatus(): Promise<{ adminConfigured: boolean; viaEnv: boolean }> {
  const res = await fetch('/api/auth/admin/status');
  return res.json();
}

export async function apiClaimAdmin(payload: {
  name: string;
  passcode: string;
}): Promise<{ user: ApiAuthUser; token: string }> {
  const res = await fetch('/api/auth/admin/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Admin claim failed');
  setRoleSession(data.user, data.token);
  return data;
}

export async function apiLoginAdmin(passcode: string): Promise<{ user: ApiAuthUser; token: string }> {
  const res = await fetch('/api/auth/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Admin login failed');
  setRoleSession(data.user, data.token);
  return data;
}

export async function apiLogoutRoleUser(): Promise<void> {
  if (inMemoryAuthToken) {
    await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() }).catch(() => {});
  }
  setRoleSession(null, null);
}

export async function apiRefreshRoleSession(): Promise<{ user: ApiAuthUser; token: string }> {
  const res = await fetch('/api/auth/refresh', {
    method: 'POST',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401) {
      setRoleSession(null, null);
    }
    throw new Error(data.message || 'Session refresh failed');
  }
  setRoleSession(data.user, data.token);
  return data;
}

export async function fetchMarketplaceState(): Promise<MarketplaceStateResponse> {
  const res = await fetch('/api/marketplace/state', { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load marketplace');
  return data;
}

export async function apiRegisterBuyerCompany(payload: {
  companyName: string;
  licenceOrGst: string;
  state: StateName;
  district: string;
  contactLabel: string;
}): Promise<ServerBuyerAccount> {
  const res = await fetch('/api/marketplace/buyers', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Buyer company registration failed');
  return data.buyer;
}

export async function apiAdminVerifyBuyer(buyerId: string, approve: boolean): Promise<void> {
  const res = await fetch(`/api/marketplace/admin/buyers/${encodeURIComponent(buyerId)}/verify`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ approve }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Admin verification failed');
}

export async function apiPostBuyerRequirement(payload: {
  buyerId: string;
  commodityId: string;
  neededQtyQuintals: number;
  offeredPriceRsQ: number;
  grade: string;
  validTill: string;
}): Promise<ServerBuyerRequirement> {
  const res = await fetch('/api/marketplace/requirements', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to post requirement');
  return data.requirement;
}

export async function apiCreateMarketplaceOffer(payload: {
  buyerId: string;
  listingLabel: string;
  offeredPriceRsQ: number;
  quantityQuintals: number;
}): Promise<ServerMarketplaceOffer> {
  const res = await fetch('/api/marketplace/offers', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to create offer');
  return data.offer;
}

export async function apiUpdateMarketplaceOffer(
  offerId: string,
  payload: { status?: 'accepted' | 'declined'; deliveryStatus?: string; paymentStatus?: string }
): Promise<{ offer: ServerMarketplaceOffer; unlockedContact: string | null }> {
  const res = await fetch(`/api/marketplace/offers/${encodeURIComponent(offerId)}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update offer');
  return data;
}

export async function fetchLiveServerSecurityEvents(): Promise<LiveServerSecurityEvent[]> {
  const res = await fetch('/api/security/events', { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Admin session required to view security events');
  }
  return Array.isArray(data.events) ? data.events : [];
}

// =========================================================================
// Phase 2/3 Persistent Farmer Domain API Clients (Backend Cloud Firestore)
// =========================================================================
export interface ServerFarmerListing {
  id: string;
  ownerUserId: string;
  farmerName: string;
  commodityId: string;
  variety: string;
  district: string;
  mandi: string;
  quantityQuintals: number;
  expectedPriceRsQ: number;
  status: 'open' | 'reserved' | 'sold' | 'closed';
  createdAt: string;
  updatedAt: string;
}

export interface ServerSoilReport {
  id: string;
  ownerUserId: string;
  district: string;
  commodityId: string;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  ph: number;
  ec: number;
  moisture: number;
  organicCarbonPct?: number;
  zincPpm?: number;
  ironPpm?: number;
  sulphurPpm?: number;
  testDate: string;
  retestRecommended: boolean;
  lastFertilizerNote?: string;
  irrigationPattern?: string;
  summaryNote: string;
  createdAt: string;
}

export interface ServerLeafDiagnosis {
  id: string;
  ownerUserId: string;
  cropName: string;
  district: string;
  category: string;
  primaryLabel: string;
  confidencePct: number;
  uncertainGateTriggered: boolean;
  visualObservations: string;
  soilLinkageCauses: string[];
  ipmSteps: string[];
  officerAdvice: string;
  createdAt: string;
}

export interface ServerInsuranceDraft {
  id: string;
  ownerUserId: string;
  farmerName: string;
  state: string;
  district: string;
  cropName: string;
  season: 'Kharif' | 'Rabi' | 'Commercial/Horticultural';
  areaHectares: number;
  sumInsuredRs: number;
  farmerPremiumRs: number;
  status: 'prepared_not_submitted';
  portalUrl: string;
  createdAt: string;
}

export async function fetchFarmerListings(mineOnly = true): Promise<ServerFarmerListing[]> {
  const q = mineOnly ? '?mine=true' : '';
  const res = await fetch(`/api/listings${q}`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load produce listings');
  return Array.isArray(data.listings) ? data.listings : [];
}

export async function apiCreateFarmerListing(payload: {
  commodityId: string;
  variety: string;
  district: string;
  mandi: string;
  quantityQuintals: number;
  expectedPriceRsQ: number;
}): Promise<ServerFarmerListing> {
  const res = await fetch('/api/listings', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to create produce listing');
  return data.listing;
}

export async function apiUpdateFarmerListing(
  id: string,
  patch: { quantityQuintals?: number; expectedPriceRsQ?: number; status?: 'open' | 'reserved' | 'sold' | 'closed' }
): Promise<ServerFarmerListing> {
  const res = await fetch(`/api/listings/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to update produce listing');
  return data.listing;
}

export async function fetchSoilReports(): Promise<ServerSoilReport[]> {
  const res = await fetch('/api/health/soil', { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load soil reports');
  return Array.isArray(data.reports) ? data.reports : [];
}

export async function apiCreateSoilReport(payload: {
  district: string;
  commodityId: string;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  ph: number;
  ec: number;
  moisture: number;
  organicCarbonPct?: number;
  zincPpm?: number;
  ironPpm?: number;
  sulphurPpm?: number;
  testDate: string;
  lastFertilizerNote?: string;
  irrigationPattern?: string;
  summaryNote?: string;
}): Promise<ServerSoilReport> {
  const res = await fetch('/api/health/soil', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to save soil report');
  return data.report;
}

export async function fetchLeafDiagnoses(): Promise<ServerLeafDiagnosis[]> {
  const res = await fetch('/api/health/diagnoses', { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load leaf diagnoses');
  return Array.isArray(data.diagnoses) ? data.diagnoses : [];
}

export async function apiCreateLeafDiagnosis(payload: {
  cropName: string;
  district: string;
  category: string;
  primaryLabel: string;
  confidencePct: number;
  uncertainGateTriggered: boolean;
  visualObservations: string;
  soilLinkageCauses: string[];
  ipmSteps: string[];
  officerAdvice: string;
}): Promise<ServerLeafDiagnosis> {
  const res = await fetch('/api/health/diagnoses', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to save leaf diagnosis');
  return data.diagnosis;
}

export async function fetchInsuranceDrafts(): Promise<ServerInsuranceDraft[]> {
  const res = await fetch('/api/insurance/drafts', { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load PMFBY insurance drafts');
  return Array.isArray(data.drafts) ? data.drafts : [];
}

export async function apiCreateInsuranceDraft(payload: {
  farmerName: string;
  state: string;
  district: string;
  cropName: string;
  season: 'Kharif' | 'Rabi' | 'Commercial/Horticultural';
  areaHectares: number;
  sumInsuredPerHa?: number;
}): Promise<{ draft: ServerInsuranceDraft; notice: string }> {
  const res = await fetch('/api/insurance/drafts', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to save PMFBY draft');
  return data;
}

// =========================================================================
// APMARKFED Procurement Intelligence API Client
// =========================================================================

export async function fetchProcurementOverview(): Promise<ProcurementOverviewResponse> {
  const res = await fetch('/api/procurement/overview');
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load procurement overview');
  return data;
}

export async function fetchProcurementSeasonal(params?: {
  district?: string;
  commodity?: string;
  seasonGroup?: string;
}): Promise<ProcurementSeasonalResponse> {
  const sp = new URLSearchParams();
  if (params?.district) sp.set('district', params.district);
  if (params?.commodity) sp.set('commodity', params.commodity);
  if (params?.seasonGroup) sp.set('seasonGroup', params.seasonGroup);
  const qs = sp.toString() ? `?${sp.toString()}` : '';
  const res = await fetch(`/api/procurement/seasonal${qs}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load season-wise procurement');
  return data;
}

export async function fetchProcurementDistricts(params?: {
  search?: string;
  season?: string;
  commodity?: string;
}): Promise<ProcurementDistrictsResponse> {
  const sp = new URLSearchParams();
  if (params?.search) sp.set('search', params.search);
  if (params?.season) sp.set('season', params.season);
  if (params?.commodity) sp.set('commodity', params.commodity);
  const qs = sp.toString() ? `?${sp.toString()}` : '';
  const res = await fetch(`/api/procurement/districts${qs}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load district-wise procurement');
  return data;
}

export async function fetchProcurementRbks(params?: {
  district?: string;
  mandal?: string;
  season?: string;
  search?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}): Promise<ProcurementRbksResponse> {
  const sp = new URLSearchParams();
  if (params?.district) sp.set('district', params.district);
  if (params?.mandal) sp.set('mandal', params.mandal);
  if (params?.season) sp.set('season', params.season);
  if (params?.search) sp.set('search', params.search);
  if (params?.sortBy) sp.set('sortBy', params.sortBy);
  if (params?.sortDir) sp.set('sortDir', params.sortDir);
  if (params?.page) sp.set('page', String(params.page));
  if (params?.pageSize) sp.set('pageSize', String(params.pageSize));
  const qs = sp.toString() ? `?${sp.toString()}` : '';
  const res = await fetch(`/api/procurement/rbks${qs}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load RBK-wise procurement');
  return data;
}

export async function fetchProcurementMandals(params?: {
  district?: string;
  season?: string;
  search?: string;
}): Promise<ProcurementMandalsResponse> {
  const sp = new URLSearchParams();
  if (params?.district) sp.set('district', params.district);
  if (params?.season) sp.set('season', params.season);
  if (params?.search) sp.set('search', params.search);
  const qs = sp.toString() ? `?${sp.toString()}` : '';
  const res = await fetch(`/api/procurement/mandals${qs}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load mandal-wise procurement');
  return data;
}

export async function fetchProcurementCommodities(params?: {
  district?: string;
  season?: string;
}): Promise<ProcurementCommoditiesResponse> {
  const sp = new URLSearchParams();
  if (params?.district) sp.set('district', params.district);
  if (params?.season) sp.set('season', params.season);
  const qs = sp.toString() ? `?${sp.toString()}` : '';
  const res = await fetch(`/api/procurement/commodities${qs}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load commodity procurement');
  return data;
}

export async function fetchProcurementImportHistory(): Promise<ProcurementImportHistoryItem[]> {
  const res = await fetch('/api/procurement/import-history');
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load import history');
  return Array.isArray(data.history) ? data.history : [];
}

export async function apiImportProcurementCsv(payload: {
  fileName: string;
  csvText: string;
  datasetType?: ProcurementDatasetType | 'auto';
  mode: 'preview' | 'commit';
}): Promise<{ status: number; data: ProcurementImportResult & { message?: string } }> {
  const res = await fetch('/api/procurement/import', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  return { status: res.status, data };
}

export function getProcurementReportDownloadUrl(params: {
  scope: 'seasonal' | 'rbk' | 'districts' | 'mandals' | 'commodities';
  format: 'csv' | 'xls' | 'json';
  district?: string;
  season?: string;
  commodity?: string;
}): string {
  const sp = new URLSearchParams({ scope: params.scope, format: params.format });
  if (params.district) sp.set('district', params.district);
  if (params.season) sp.set('season', params.season);
  if (params.commodity) sp.set('commodity', params.commodity);
  return `/api/procurement/reports?${sp.toString()}`;
}


