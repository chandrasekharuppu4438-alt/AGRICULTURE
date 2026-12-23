import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Download,
  ExternalLink,
  Globe,
  Mic,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import { CommodityInfo, DistrictInfo, StateName } from '../data/masterData';
import { Lang } from '../data/i18n';
import { FiveYearAnalysis } from '../lib/analyticsEngine';
import {
  LiveWeatherResponse,
  StructuredTradePlan,
  VoiceAskResponse,
  WebIntelResponse,
  requestNeuralTts,
  requestStructuredTradePlan,
  requestVoiceAsk,
  requestWebIntel,
} from '../lib/liveApi';

interface AiSuperSuitePanelProps {
  lang: Lang;
  stateName: StateName;
  district: DistrictInfo;
  mandi: string;
  commodity: CommodityInfo;
  fiveYear: FiveYearAnalysis;
  liveWeather: LiveWeatherResponse | null;
  marketContext: Record<string, unknown>;
}

const VOICES: { id: 'Kore' | 'Puck' | 'Fenrir' | 'Zephyr' | 'Charon'; tone: string }[] = [
  { id: 'Kore', tone: 'Clear Anchor' },
  { id: 'Puck', tone: 'Warm Guide' },
  { id: 'Fenrir', tone: 'Deep Executive' },
  { id: 'Zephyr', tone: 'Calm Radio' },
  { id: 'Charon', tone: 'Formal News' },
];

export const AiSuperSuitePanel: React.FC<AiSuperSuitePanelProps> = ({
  lang,
  stateName,
  district,
  mandi,
  commodity,
  fiveYear,
  liveWeather,
  marketContext,
}) => {
  // 1. Live Google Search Grounded Web Intel
  const [webQuery, setWebQuery] = useState(
    `${commodity.name} mandi price trend and farmer news in ${district.name}, ${stateName}`
  );
  const [webLoading, setWebLoading] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);
  const [webResult, setWebResult] = useState<WebIntelResponse | null>(null);

  // 2. Structured Sell-Hold-Stagger Trade Planner
  const [qtyQuintals, setQtyQuintals] = useState<number>(40);
  const [hasColdStorage, setHasColdStorage] = useState<boolean>(true);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [tradePlan, setTradePlan] = useState<StructuredTradePlan | null>(null);

  // 3. Gemini Neural Voice Broadcast (TTS)
  const defaultBroadcastScript =
    lang === 'te'
      ? `నమస్కారం రైతు సోదరులారా! నేటి ${mandi} మార్కెట్ సమాచారం: ${commodity.teluguName} మోడల్ ధర క్వింటాల్‌కు ₹${fiveYear.latestPrice.toLocaleString('en-IN')}. గత 5 ఏళ్ల సగటు వృద్ధి ${fiveYear.cagr5yPct}% కాగా, ఉత్తమ అమ్మకపు నెల ${fiveYear.bestSellingMonth.label}. ${liveWeather ? `నేటి ఉష్ణోగ్రత ${liveWeather.current.tempC}°C.` : ''}`
      : `Good day from AgriMarket AI. At ${mandi} in ${district.name}, ${stateName}, ${commodity.name} is trading around ₹${fiveYear.latestPrice.toLocaleString('en-IN')} per quintal, with a 5-year CAGR of ${fiveYear.cagr5yPct}% and historical peak selling window in ${fiveYear.bestSellingMonth.label}. ${liveWeather ? `Current district temperature is ${liveWeather.current.tempC}°C with ${liveWeather.current.humidityPct}% humidity.` : ''}`;

  const [ttsText, setTtsText] = useState(defaultBroadcastScript);
  const [ttsVoice, setTtsVoice] = useState<'Kore' | 'Puck' | 'Fenrir' | 'Zephyr' | 'Charon'>('Kore');
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);

  // 4. Gemini Voice Ask (MediaRecorder + Audio Upload -> gemini-3.5-transcribe -> gemini-helium)
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceResult, setVoiceResult] = useState<VoiceAskResponse | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // Keep default query & broadcast script synced when active mandi/crop/lang changes
  useEffect(() => {
    setWebQuery(`${commodity.name} mandi price trend and farmer news in ${district.name}, ${stateName}`);
    setTtsText(defaultBroadcastScript);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mandi, commodity.id, stateName, lang]);

  // Clean up object URL on unmount/update
  useEffect(() => {
    return () => {
      if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl);
    };
  }, [ttsAudioUrl]);

  const runWebIntel = async (overrideQuery?: string) => {
    const q = (overrideQuery || webQuery).trim();
    if (!q) return;
    if (overrideQuery) setWebQuery(overrideQuery);
    setWebLoading(true);
    setWebError(null);
    try {
      const res = await requestWebIntel({
        query: q,
        state: stateName,
        district: district.name,
        mandi,
        commodity: commodity.name,
        lang,
      });
      setWebResult(res);
    } catch (err) {
      setWebError(err instanceof Error ? err.message : 'Live web search failed.');
    } finally {
      setWebLoading(false);
    }
  };

  const runTradePlan = async () => {
    setPlanLoading(true);
    setPlanError(null);
    try {
      const res = await requestStructuredTradePlan({
        lang,
        quantityQuintals: qtyQuintals,
        hasColdStorage,
        context: marketContext,
      });
      setTradePlan(res.plan);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Structured trade plan failed.');
    } finally {
      setPlanLoading(false);
    }
  };

  const runNeuralTts = async (overrideText?: string) => {
    const textToSpeak = (overrideText || ttsText).trim();
    if (!textToSpeak) return;
    if (overrideText) setTtsText(overrideText);
    setTtsLoading(true);
    setTtsError(null);
    try {
      const res = await requestNeuralTts({
        text: textToSpeak,
        lang,
        voice: ttsVoice,
      });
      const binary = atob(res.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: res.mimeType || 'audio/wav' });
      const url = URL.createObjectURL(blob);
      setTtsAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (err) {
      setTtsError(err instanceof Error ? err.message : 'Neural voice generation failed.');
    } finally {
      setTtsLoading(false);
    }
  };

  const submitAudioBlobToGemini = async (blob: Blob, mimeType: string) => {
    setVoiceLoading(true);
    setVoiceError(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          const commaIdx = dataUrl.indexOf(',');
          resolve(commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl);
        };
        reader.onerror = () => reject(new Error('Failed to read audio recording.'));
        reader.readAsDataURL(blob);
      });

      const res = await requestVoiceAsk({
        audioBase64: base64,
        mimeType: mimeType || 'audio/webm',
        lang,
        marketContext,
      });
      setVoiceResult(res);
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Voice transcription failed.');
    } finally {
      setVoiceLoading(false);
    }
  };

  const startRecording = async () => {
    setVoiceError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Live microphone recording is unavailable in this browser. Upload an audio clip below instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/ogg')
          ? 'audio/ogg'
          : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const blob = new Blob(audioChunksRef.current, { type: mime });
        if (blob.size > 0) {
          submitAudioBlobToGemini(blob, mime);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setVoiceError(
        err instanceof Error
          ? `Microphone access denied: ${err.message}. You can still upload a recorded clip below.`
          : 'Microphone access denied.'
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    submitAudioBlobToGemini(file, file.type || 'audio/mp3');
    e.target.value = '';
  };

  const webPresets = [
    {
      label: lang === 'te' ? 'నేటి మండీ వార్తలు' : `${commodity.name} Live Market News`,
      q: `Latest ${commodity.name} mandi prices, arrivals, and trader news in ${district.name}, ${stateName}`,
    },
    {
      label: lang === 'te' ? 'MSP & ప్రభుత్వ పథకాలు' : 'MSP & Govt Procurement',
      q: `Latest MSP, Rythu Bharosa / Rythu Bandhu, and government procurement updates for ${commodity.name} in ${stateName}`,
    },
    {
      label: lang === 'te' ? 'IMD వర్షం / తుఫాన్ అలర్ట్' : 'IMD Weather & Crop Alert',
      q: `IMD weather forecast, rainfall or heatwave advisory for farmers in ${district.name}, ${stateName}`,
    },
    {
      label: lang === 'te' ? 'ఎగుమతి & కోల్డ్ స్టోరేజ్' : 'Export & Storage Demand',
      q: `India ${commodity.name} export demand, cold storage stock and price outlook for ${stateName}`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* STUDIO 1: LIVE WEB MARKET RADAR (GOOGLE SEARCH GROUNDING) */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#0F5132] flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              Gemini Live Google Search Grounding · Verified Citations
            </div>
            <h2 className="text-base md:text-lg font-bold font-display text-stone-900 mt-0.5">
              {lang === 'te'
                ? 'లైవ్ వెబ్ మార్కెట్ & ప్రభుత్వ వార్తల రాడార్'
                : 'Live Web Market Intelligence & Policy Radar'}
            </h2>
            <p className="text-xs text-stone-500">
              {lang === 'te'
                ? 'ఆంధ్రప్రదేశ్ & తెలంగాణ మండీ వార్తలు, MSP ప్రకటనలు, IMD వాతావరణ హెచ్చరికలను లైవ్ వెబ్ నుండి ఆధారాలతో తెస్తుంది.'
                : 'Searches live web sources for real-time AP & Telangana mandi news, MSP updates, IMD weather warnings, and export trends with clickable citations.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {webPresets.map((p) => (
            <button
              key={p.label}
              type="button"
              disabled={webLoading}
              onClick={() => runWebIntel(p.q)}
              className="px-3 py-1.5 rounded-lg border border-stone-200 bg-[#F6F8F6] hover:bg-emerald-50 hover:border-emerald-300 text-xs font-medium text-stone-800 transition-colors cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runWebIntel();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={webQuery}
            onChange={(e) => setWebQuery(e.target.value)}
            placeholder="Ask for live AP/TS mandi news, MSP updates, IMD alerts..."
            className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2.5 text-xs text-stone-900 focus:outline-none focus:border-[#0F5132]"
          />
          <button
            type="submit"
            disabled={webLoading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F5132] hover:bg-[#0B3D25] disabled:opacity-60 text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            {webLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            {webLoading
              ? 'Searching Live Web…'
              : lang === 'te'
                ? 'లైవ్ వెబ్ శోధించు'
                : 'Search Live Web'}
          </button>
        </form>

        {webError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
            {webError}
          </div>
        )}

        {webResult && (
          <div className="rounded-xl bg-[#F6F8F6] border border-stone-200 p-4 space-y-4">
            <div className="text-xs sm:text-sm text-stone-800 whitespace-pre-wrap leading-relaxed">
              {webResult.summary}
            </div>
            {webResult.sources.length > 0 && (
              <div className="pt-3 border-t border-stone-200 space-y-2">
                <div className="text-[11px] font-semibold text-stone-600 uppercase tracking-wide">
                  Verified Web Sources ({webResult.sources.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {webResult.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-stone-200 hover:border-[#0F5132] text-xs text-stone-800 transition-colors"
                    >
                      <span className="truncate font-medium">{src.title}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#0F5132] shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* STUDIO 2: STRUCTURED AI SELL-HOLD-STAGGER TRADE STRATEGIST */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[#B45309] flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5" />
              Structured JSON Strategy Engine · Deep Reasoning
            </div>
            <h2 className="text-base md:text-lg font-bold font-display text-stone-900 mt-0.5">
              {lang === 'te'
                ? 'AI అమ్మకం / నిల్వ వ్యూహకర్త (Sell-Hold-Stagger Plan)'
                : 'AI Sell-Hold-Stagger Trade Strategist & Negotiation Playbook'}
            </h2>
            <p className="text-xs text-stone-500">
              Generates a structured execution split, target exit &amp; stop-loss price levels, risk radar, 4-week plan, and mandi negotiation script for your harvest lot.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end bg-[#FAFBF9] border border-stone-200 rounded-xl p-4 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-stone-600">
              {lang === 'te' ? 'పంట పరిమాణం (క్వింటాళ్లు)' : 'Harvest Lot Size (Quintals)'}
            </span>
            <input
              type="number"
              min={1}
              max={5000}
              value={qtyQuintals}
              onChange={(e) => setQtyQuintals(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono font-semibold text-stone-900"
            />
          </label>
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-stone-600 block">
              {lang === 'te' ? 'కోల్డ్ స్టోరేజ్ / గోడౌన్ వసతి' : 'Storage / Cold-Room Access'}
            </span>
            <div className="grid grid-cols-2 p-0.5 rounded-lg bg-stone-200/80 border border-stone-200">
              <button
                type="button"
                onClick={() => setHasColdStorage(true)}
                className={`py-1.5 rounded-md font-semibold cursor-pointer ${
                  hasColdStorage ? 'bg-white text-[#0F5132]' : 'text-stone-600'
                }`}
              >
                {lang === 'te' ? 'ఉంది' : 'Available'}
              </button>
              <button
                type="button"
                onClick={() => setHasColdStorage(false)}
                className={`py-1.5 rounded-md font-semibold cursor-pointer ${
                  !hasColdStorage ? 'bg-white text-stone-900' : 'text-stone-600'
                }`}
              >
                {lang === 'te' ? 'లేదు' : 'No Storage'}
              </button>
            </div>
          </div>
          <button
            type="button"
            disabled={planLoading}
            onClick={runTradePlan}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0F5132] hover:bg-[#0B3D25] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            {planLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {planLoading
              ? 'Generating Trade Plan…'
              : lang === 'te'
                ? 'AI ట్రేడ్ ప్లాన్ రూపొందించు'
                : 'Generate Structured Trade Plan'}
          </button>
        </div>

        {planError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
            {planError}
          </div>
        )}

        {tradePlan && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#0F5132] text-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs uppercase tracking-wider text-emerald-200">
                  Verdict: {tradePlan.verdict.replace('_', ' ')} · Confidence {tradePlan.confidencePct}%
                </span>
                <button
                  type="button"
                  onClick={() => runNeuralTts(`${tradePlan.headline}. ${tradePlan.negotiationScript}`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Speak Plan in Neural Voice
                </button>
              </div>
              <div className="text-base sm:text-lg font-display font-bold">{tradePlan.headline}</div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1 text-xs">
                <div className="rounded-lg bg-white/10 p-3">
                  <div className="text-emerald-200 text-[11px]">Sell / Stagger Split</div>
                  <div className="font-mono font-bold text-base tabular-nums mt-0.5">
                    {tradePlan.sellNowPct}% / {tradePlan.staggerPct}%
                  </div>
                </div>
                <div className="rounded-lg bg-white/10 p-3">
                  <div className="text-emerald-200 text-[11px]">Target Exit Price</div>
                  <div className="font-mono font-bold text-base tabular-nums mt-0.5">
                    ₹{Math.round(tradePlan.targetExitPriceRsQ).toLocaleString('en-IN')}/q
                  </div>
                </div>
                <div className="rounded-lg bg-white/10 p-3">
                  <div className="text-emerald-200 text-[11px]">Stop-Loss Floor</div>
                  <div className="font-mono font-bold text-base tabular-nums mt-0.5">
                    ₹{Math.round(tradePlan.stopLossFloorRsQ).toLocaleString('en-IN')}/q
                  </div>
                </div>
                <div className="rounded-lg bg-white/10 p-3">
                  <div className="text-emerald-200 text-[11px]">Est. Lot Revenue ({qtyQuintals}q)</div>
                  <div className="font-mono font-bold text-base tabular-nums mt-0.5">
                    ₹{Math.round(tradePlan.estimatedRevenueRs).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Risks */}
              <div className="lg:col-span-5 rounded-xl border border-stone-200 p-4 space-y-2.5">
                <div className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-[#B45309]" />
                  Risk Radar &amp; Mitigations
                </div>
                <div className="space-y-2">
                  {tradePlan.risks.map((r, i) => (
                    <div key={i} className="rounded-lg bg-stone-50 border border-stone-200 p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-stone-900">{r.category}</span>
                        <span
                          className={`font-mono text-[11px] font-bold ${
                            r.level === 'High'
                              ? 'text-rose-700'
                              : r.level === 'Medium'
                                ? 'text-amber-700'
                                : 'text-[#0F5132]'
                          }`}
                        >
                          {r.level}
                        </span>
                      </div>
                      <p className="text-stone-600">{r.mitigation}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4-Week Execution Timeline & Negotiation Script */}
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-xl border border-stone-200 p-4 space-y-2.5">
                  <div className="text-xs font-bold text-stone-900">4-Week Execution Timeline</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {tradePlan.weeklyPlan.map((w, i) => (
                      <div key={i} className="rounded-lg bg-[#FAFBF9] border border-stone-200 p-3 text-xs space-y-1">
                        <div className="font-mono text-[11px] font-bold text-[#0F5132]">{w.week}</div>
                        <div className="font-semibold text-stone-900">{w.action}</div>
                        <div className="text-stone-600 text-[11px]">{w.rationale}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 space-y-1.5 text-xs">
                  <div className="font-bold text-amber-950">Mandi Buyer / FPO Negotiation Script</div>
                  <p className="text-stone-800 leading-relaxed">{tradePlan.negotiationScript}</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* STUDIO 3: GEMINI NEURAL VOICE RADIO & SPEAK-TO-ASK STUDIO */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Speak-to-Ask Farmer Voice Assistant */}
        <div className="lg:col-span-6 bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div>
            <div className="text-xs font-medium text-[#0F5132] flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5" />
              Gemini 3.5 Transcribe → Grounded Advisor
            </div>
            <h3 className="text-base font-bold font-display text-stone-900 mt-0.5">
              {lang === 'te' ? 'మాట్లాడి అడగండి (తెలుగు / ఇంగ్లీష్ వాయిస్)' : 'Speak-to-Ask Farmer Voice Assistant'}
            </h3>
            <p className="text-xs text-stone-500">
              Record your question in Telugu or English (or upload a voice note) for accurate Gemini speech transcription + mandi advice.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!recording ? (
              <button
                type="button"
                disabled={voiceLoading}
                onClick={startRecording}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F5132] hover:bg-[#0B3D25] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                <Mic className="w-4 h-4" />
                {lang === 'te' ? 'వాయిస్ రికార్డ్ ప్రారంభించు' : 'Record Voice Question'}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop &amp; Ask ({recordSeconds}s)
              </button>
            )}

            <label className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {lang === 'te' ? 'ఆడియో ఫైల్ అప్‌లోడ్' : 'Upload Audio Clip'}
              <input
                type="file"
                accept="audio/webm,audio/wav,audio/mp3,audio/mpeg,audio/ogg,audio/mp4"
                onChange={handleAudioUpload}
                className="hidden"
              />
            </label>
          </div>

          {voiceLoading && (
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 text-xs text-stone-600 flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#0F5132]" />
              Transcribing speech with Gemini 3.5 Transcribe &amp; preparing mandi advice…
            </div>
          )}

          {voiceError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              {voiceError}
            </div>
          )}

          {voiceResult && (
            <div className="rounded-xl bg-[#F6F8F6] border border-stone-200 p-4 space-y-3 text-xs">
              <div>
                <div className="text-[10px] font-mono uppercase text-stone-500">Transcribed Speech</div>
                <div className="font-semibold text-stone-900 mt-0.5">“{voiceResult.transcript}”</div>
              </div>
              <div className="pt-2 border-t border-stone-200 space-y-2">
                <div className="text-[10px] font-mono uppercase text-[#0F5132]">AgriMarket AI Answer</div>
                <p className="text-stone-800 leading-relaxed whitespace-pre-wrap">{voiceResult.reply}</p>
                <button
                  type="button"
                  onClick={() => runNeuralTts(voiceResult.reply)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-stone-300 hover:border-[#0F5132] text-xs font-semibold text-stone-800 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#0F5132]" />
                  Synthesize Spoken Answer (.wav)
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Gemini Neural Voice Market Radio Studio */}
        <div className="lg:col-span-6 bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div>
            <div className="text-xs font-medium text-[#B45309] flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5" />
              Gemini 3.8 Neural TTS · 24 kHz Studio WAV
            </div>
            <h3 className="text-base font-bold font-display text-stone-900 mt-0.5">
              {lang === 'te' ? 'న్యూరల్ వాయిస్ మార్కెట్ బ్రాడ్‌కాస్ట్ స్టూడియో' : 'Neural Voice Mandi Broadcast Studio'}
            </h3>
            <p className="text-xs text-stone-500">
              Generate natural studio-grade Telugu or English audio bulletins to listen or download (.wav) for farmer WhatsApp groups.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {VOICES.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setTtsVoice(v.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  ttsVoice === v.id
                    ? 'bg-[#0F5132] text-white border-[#0F5132]'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {v.id} · {v.tone}
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            value={ttsText}
            onChange={(e) => setTtsText(e.target.value)}
            className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs text-stone-900 focus:outline-none focus:border-[#0F5132]"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={ttsLoading}
              onClick={() => runNeuralTts()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
            >
              {ttsLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-4 h-4" />}
              {ttsLoading
                ? 'Synthesizing Neural Audio…'
                : lang === 'te'
                  ? 'న్యూరల్ వాయిస్ తయారు చేయి'
                  : 'Generate Neural Voice (.wav)'}
            </button>

            {ttsAudioUrl && (
              <a
                href={ttsAudioUrl}
                download={`agrimarket_${commodity.id}_${ttsVoice.toLowerCase()}.wav`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800"
              >
                <Download className="w-3.5 h-3.5 text-[#0F5132]" />
                Download .WAV
              </a>
            )}
          </div>

          {ttsError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              {ttsError}
            </div>
          )}

          {ttsAudioUrl && (
            <div className="rounded-xl bg-[#F6F8F6] border border-stone-200 p-3">
              <audio controls src={ttsAudioUrl} className="w-full h-10" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
