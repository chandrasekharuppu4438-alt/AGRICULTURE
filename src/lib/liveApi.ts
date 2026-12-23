import { AgmarknetOverlayRow, WeatherArchivePoint } from './analyticsEngine';
import { StateName } from '../data/masterData';

export interface LiveWeatherResponse {
  district: string;
  state: StateName;
  source: 'OPEN_METEO_LIVE';
  cached?: boolean;
  current: {
    time: string;
    tempC: number;
    humidityPct: number;
    precipitationMm: number;
    windKmh: number;
    weatherCode: number;
  };
  daily: {
    date: string;
    weatherCode: number;
    tempMaxC: number;
    tempMinC: number;
    rainfallMm: number;
    rainProbPct: number;
  }[];
}

export interface ArchiveWeatherResponse {
  district: string;
  state: StateName;
  source: 'OPEN_METEO_ARCHIVE';
  cached?: boolean;
  startDate: string;
  endDate: string;
  count: number;
  points: WeatherArchivePoint[];
}

export interface AgmarknetSyncResponse {
  configured: boolean;
  source: 'DATA_GOV_AGMARKNET';
  filterUsed?: string;
  totalStateRecords?: number;
  matchedCount?: number;
  matchedRecords?: AgmarknetOverlayRow[];
  stateSampleRecords?: (AgmarknetOverlayRow & { variety?: string })[];
  syncedAt?: string;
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

export async function requestLeafScreening(payload: {
  imageBase64: string;
  mimeType: string;
  cropName: string;
  district: string;
  state: string;
  lang: 'en' | 'te';
  soilReport: Record<string, unknown> | null;
}): Promise<string> {
  const res = await fetch('/api/gemini/leaf-screen', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Leaf screening failed');
  return data.analysis;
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
