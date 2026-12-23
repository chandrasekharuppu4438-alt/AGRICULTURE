import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Mic,
  MicOff,
  RefreshCw,
  Search,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CommodityInfo, DistrictInfo, StateName } from '../data/masterData';
import { Lang, t } from '../data/i18n';
import {
  CropRankScore,
  DailyMarketRow,
  DataScienceLabStats,
  FiveYearAnalysis,
  RegressionResult,
} from '../lib/analyticsEngine';
import {
  KccResponse,
  LiveWeatherResponse,
  fetchKccLogs,
  requestGeminiChat,
} from '../lib/liveApi';
import { AiSuperSuitePanel } from './AiSuperSuitePanel';
import { MlDeepLabPanel } from './MlDeepLabPanel';

export type AiLabSubMode = 'ml' | 'suite' | 'chat' | 'datalab' | 'kcc';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface AiLabSectionProps {
  lang: Lang;
  mode: AiLabSubMode;
  onModeChange: (m: AiLabSubMode) => void;
  stateName: StateName;
  district: DistrictInfo;
  mandi: string;
  commodity: CommodityInfo;
  mergedRows: DailyMarketRow[];
  fiveYear: FiveYearAnalysis;
  dataLab: DataScienceLabStats;
  topCrops: CropRankScore[];
  liveWeather: LiveWeatherResponse | null;
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
}

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const RegressionChartCard: React.FC<{
  title: string;
  xLabel: string;
  reg: RegressionResult;
  color: string;
}> = ({ title, xLabel, reg, color }) => (
  <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-3">
    <div className="flex items-start justify-between gap-2">
      <div>
        <h3 className="text-sm font-bold font-display text-stone-900">{title}</h3>
        <p className="text-[11px] font-mono tabular-nums text-stone-500 mt-0.5">
          Pearson r = {reg.r} · R² = {reg.rSquared} · slope = {reg.slope}
        </p>
      </div>
    </div>
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={reg.points} margin={{ top: 8, right: 12, left: 0, bottom: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
          <XAxis
            dataKey="x"
            type="number"
            domain={['auto', 'auto']}
            tick={{ fontSize: 10, fill: '#57534E' }}
            label={{ value: xLabel, position: 'insideBottom', offset: -6, fontSize: 10, fill: '#78716C' }}
          />
          <YAxis
            dataKey="y"
            type="number"
            domain={['auto', 'auto']}
            tick={{ fontSize: 10, fill: '#57534E' }}
            tickFormatter={(v) => `₹${v}`}
            width={54}
          />
          <Tooltip
            contentStyle={{ borderRadius: '8px', fontSize: '11px' }}
            formatter={(val, name) => [
              name === 'OLS Fit' || name === 'Modal Price' ? `₹${Number(val ?? 0).toLocaleString('en-IN')}/q` : String(val ?? ''),
              String(name ?? ''),
            ]}
          />
          <Scatter dataKey="y" name="Modal Price" fill={color} fillOpacity={0.55} />
          <Line type="linear" dataKey="regY" name="OLS Fit" stroke="#1C1917" strokeWidth={2} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  </div>
);

export const AiLabSection: React.FC<AiLabSectionProps> = ({
  lang,
  mode,
  onModeChange,
  stateName,
  district,
  mandi,
  commodity,
  mergedRows,
  fiveYear,
  dataLab,
  topCrops,
  liveWeather,
  pendingPrompt,
  onClearPendingPrompt,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecLike | null>(null);

  // KCC Live state
  const [kccYear, setKccYear] = useState<string>('');
  const [kccMonth, setKccMonth] = useState<string>('');
  const [kccQuery, setKccQuery] = useState<string>('');
  const [kccLoading, setKccLoading] = useState(false);
  const [kccData, setKccData] = useState<KccResponse | null>(null);

  const marketContext = {
    state: stateName,
    district: district.name,
    mandi,
    activeCommodity: `${commodity.name} (${commodity.teluguName})`,
    latestPriceRsQ: fiveYear.latestPrice,
    fiveYearAvgRsQ: fiveYear.fiveYearAvgPrice,
    cagr5yPct: fiveYear.cagr5yPct,
    cvPct: fiveYear.cvPct,
    bestSellingMonth: fiveYear.bestSellingMonth,
    lowestSellingMonth: fiveYear.lowestSellingMonth,
    holdoutValidation: fiveYear.holdout,
    supplyDemand: dataLab.supplyDemand,
    correlations: {
      priceVsArrivalsR: dataLab.corrPriceArrivals.r,
      priceVsRainfallR: dataLab.corrPriceRainfall.r,
      priceVsTempR: dataLab.corrPriceTemp.r,
    },
    top3NextYearCrops: topCrops.slice(0, 3).map((c) => ({
      name: c.commodity.name,
      score: c.totalScore,
      cagrPct: c.cagrPct,
      upsidePct: c.upsidePct,
      projectedNextYrAvg: c.projectedNextYearAvg,
    })),
    liveWeather: liveWeather?.current || 'Unavailable',
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || chatLoading) return;
    setChatError(null);
    const userMsg: ChatMessage = { id: `u_${Date.now()}`, role: 'user', text: trimmed };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setChatLoading(true);

    try {
      const reply = await requestGeminiChat({
        message: trimmed,
        history: messages.map((m) => ({ role: m.role, text: m.text })),
        lang,
        marketContext,
      });
      setMessages([...nextHistory, { id: `a_${Date.now()}`, role: 'assistant', text: reply }]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Chat failed');
    } finally {
      setChatLoading(false);
    }
  };

  // Auto-execute "Ask Gemini Why" prompt from Next-Year Predictor
  useEffect(() => {
    if (pendingPrompt && mode === 'chat') {
      const p = pendingPrompt;
      onClearPendingPrompt();
      void sendMessage(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt, mode]);

  const toggleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setChatError('Web Speech voice input is not supported in this browser.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = lang === 'te' ? 'te-IN' : 'en-IN';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const toggleSpeakMsg = (msg: ChatMessage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(msg.text.replace(/[*#_`]/g, ''));
    utter.lang = lang === 'te' ? 'te-IN' : 'en-IN';
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const handleLoadKcc = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setKccLoading(true);
    try {
      const res = await fetchKccLogs({
        state: stateName,
        year: kccYear,
        month: kccMonth,
        q: kccQuery,
      });
      setKccData(res);
    } catch (err) {
      setKccData({
        configured: true,
        source: 'DATA_GOV_KCC',
        records: [],
        error: err instanceof Error ? err.message : 'Failed to fetch KCC logs',
      });
    } finally {
      setKccLoading(false);
    }
  };

  const quickPrompts =
    lang === 'te'
      ? [
          `${mandi}లో ${commodity.teluguName} ఇప్పుడు అమ్మాలా లేక కోల్డ్ స్టోరేజ్‌లో ఉంచాలా?`,
          `${district.name} జిల్లాలో వచ్చే ఏడాదికి అత్యుత్తమ 3 పంటలు ఏవి?`,
          `ప్రస్తుత వాతావరణం ${commodity.teluguName} పంటపై ఎలాంటి ప్రభావం చూపుతుంది?`,
        ]
      : [
          `Should I sell ${commodity.name} at ${mandi} today or store until ${fiveYear.bestSellingMonth.label}?`,
          `Compare the top 3 next-year crops for ${district.name} by stability and upside.`,
          `How does the current Open-Meteo 7-day forecast affect ${commodity.name} arrivals?`,
        ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-stone-200/75 border border-stone-200">
          {(
            [
              ['ml', lang === 'te' ? 'ML & డీప్ లెర్నింగ్' : 'ML & Deep Learning'],
              ['suite', lang === 'te' ? 'AI సూపర్ స్టూడియో' : 'AI Super-Suite'],
              ['chat', t(lang, 'aiChat')],
              ['datalab', t(lang, 'aiDataLab')],
              ['kcc', t(lang, 'aiKcc')],
            ] as [AiLabSubMode, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onModeChange(id)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                mode === id ? 'bg-white text-[#0F5132] shadow-xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="text-xs text-stone-500">
          Grounded context: {mandi} · {commodity.name} · {stateName}
        </div>
      </div>

      {/* MODE -1: ML & DEEP LEARNING ENGINE (6 MODELS + STACKED SUPER-ENSEMBLE) */}
      {mode === 'ml' && (
        <MlDeepLabPanel
          lang={lang}
          stateName={stateName}
          district={district}
          mandi={mandi}
          commodity={commodity}
          mergedRows={mergedRows}
        />
      )}

      {/* MODE 0: AI SUPER-SUITE (WEB SEARCH GROUNDING, STRUCTURED STRATEGY, VOICE RADIO) */}
      {mode === 'suite' && (
        <AiSuperSuitePanel
          lang={lang}
          stateName={stateName}
          district={district}
          mandi={mandi}
          commodity={commodity}
          fiveYear={fiveYear}
          liveWeather={liveWeather}
          marketContext={marketContext}
        />
      )}

      {/* MODE 1: GEMINI CHAT */}
      {mode === 'chat' && (
        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col min-h-[540px]">
          <div className="px-6 py-4 border-b border-stone-200 bg-[#F6F8F6] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold font-display text-stone-900">
                {lang === 'te' ? 'జెమిని ద్విభాషా మార్కెట్ సలహాదారు' : 'Gemini Bilingual Market & Agronomy Advisor'}
              </h2>
              <p className="text-xs text-stone-500">
                Grounded in 5Y stats (CAGR {fiveYear.cagr5yPct}%), live Open-Meteo weather & top next-year crops · Voice ({lang === 'te' ? 'te-IN' : 'en-IN'})
              </p>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="text-xs text-stone-500 hover:text-stone-900 cursor-pointer"
              >
                Clear chat
              </button>
            )}
          </div>

          <div className="flex-1 p-6 space-y-4 overflow-y-auto max-h-[460px]">
            {messages.length === 0 ? (
              <div className="space-y-4 py-6">
                <p className="text-sm text-stone-600 max-w-xl">
                  {lang === 'te'
                    ? `మీరు తెలుగులో లేదా ఇంగ్లీష్‌లో టైప్ చేయవచ్చు లేదా మైక్ బటన్‌తో మాట్లాడవచ్చు. ప్రస్తుతం ${mandi} (${commodity.teluguName}) డేటా అనుసంధానించబడింది.`
                    : `Ask questions in English or Telugu via text or microphone. Answers are grounded in your active 5-year analytics for ${commodity.name} at ${mandi}.`}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {quickPrompts.map((qp) => (
                    <button
                      key={qp}
                      type="button"
                      onClick={() => void sendMessage(qp)}
                      className="text-left p-3.5 rounded-xl border border-stone-200 bg-[#F6F8F6] hover:border-[#0F5132] text-xs text-stone-800 leading-relaxed transition-colors cursor-pointer"
                    >
                      {qp}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-[#0F5132] text-white'
                        : 'bg-[#F6F8F6] border border-stone-200 text-stone-800'
                    }`}
                  >
                    {m.text}
                    {m.role === 'assistant' && (
                      <div className="mt-2 pt-2 border-t border-stone-200/70 flex justify-end">
                        <button
                          type="button"
                          onClick={() => toggleSpeakMsg(m)}
                          className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-[#0F5132] cursor-pointer"
                        >
                          {speakingId === m.id ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                          {speakingId === m.id ? t(lang, 'stopReading') : t(lang, 'readAloud')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {chatLoading && (
              <div className="text-xs text-stone-500">
                {lang === 'te' ? 'జెమిని విశ్లేషిస్తోంది...' : 'Gemini is analyzing active market data...'}
              </div>
            )}
            {chatError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {chatError}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-4 border-t border-stone-200 bg-white flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label="Voice input"
              className={`p-2.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                listening
                  ? 'bg-rose-600 border-rose-600 text-white'
                  : 'border-stone-300 text-stone-700 hover:bg-stone-50'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                lang === 'te'
                  ? 'మార్కెట్ ధరలు, నిల్వ లేదా పంట ప్రణాళిక గురించి అడగండి...'
                  : 'Ask about mandi prices, storage timing, weather risk, or next-year crops...'
              }
              className="flex-1 rounded-lg border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 focus:outline-none focus:border-[#0F5132]"
            />
            <button
              type="submit"
              disabled={chatLoading || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-40 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Send
            </button>
          </form>
        </div>
      )}

      {/* MODE 2: DATA SCIENCE LAB */}
      {mode === 'datalab' && (
        <div className="space-y-6">
          {/* Descriptive Statistics Grid */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold font-display text-stone-900">
                Descriptive Distribution Statistics · {commodity.name} ({dataLab.count.toLocaleString('en-IN')} daily records)
              </h2>
              <p className="text-xs text-stone-500">
                Computed over full 2021–2026 merged series at {mandi}
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-4 font-mono tabular-nums pt-2 border-t border-stone-100">
              {[
                ['Mean', `₹${dataLab.mean.toLocaleString('en-IN')}`],
                ['Median', `₹${dataLab.median.toLocaleString('en-IN')}`],
                ['Std Dev', `₹${dataLab.stdDev.toLocaleString('en-IN')}`],
                ['CV %', `${dataLab.cvPct}%`],
                ['Q1 (25%)', `₹${dataLab.q1.toLocaleString('en-IN')}`],
                ['Q3 (75%)', `₹${dataLab.q3.toLocaleString('en-IN')}`],
                ['IQR', `₹${dataLab.iqr.toLocaleString('en-IN')}`],
                ['Skewness', String(dataLab.skewness)],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="text-[11px] font-sans text-stone-500">{label}</div>
                  <div className="text-sm font-bold text-stone-900 mt-0.5">{value}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 3 Scatter Plots with OLS Regression Lines */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <RegressionChartCard
              title="Price vs Arrivals (Tonnes)"
              xLabel="Daily Arrivals (tonnes)"
              reg={dataLab.corrPriceArrivals}
              color="#0F5132"
            />
            <RegressionChartCard
              title="Price vs Rainfall (mm)"
              xLabel="Daily Rainfall (mm)"
              reg={dataLab.corrPriceRainfall}
              color="#0284C7"
            />
            <RegressionChartCard
              title="Price vs Temperature (°C)"
              xLabel="Daily Mean Temp (°C)"
              reg={dataLab.corrPriceTemp}
              color="#B45309"
            />
          </div>

          {/* Anomaly Detection Table + Supply-Demand 4-Quadrant Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold font-display text-stone-900">
                    Z-Score (|z| ≥ 2.15) &amp; IQR Price-Shock Anomalies (Last 365 Days)
                  </h3>
                  <p className="text-xs text-stone-500">
                    Statistical outlier detection for sudden rallies or arrival-glut crashes
                  </p>
                </div>
                <AlertTriangle className="w-4 h-4 text-amber-700" />
              </div>

              {dataLab.anomalies.length === 0 ? (
                <div className="text-xs text-stone-500 py-4">
                  No extreme Z-score or IQR price shocks detected in the last 365 days.
                </div>
              ) : (
                <div className="overflow-x-auto max-h-60 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="border-b border-stone-200 text-stone-500">
                      <tr>
                        <th className="py-2 text-left font-medium">Date</th>
                        <th className="py-2 text-right font-medium">Modal (₹/q)</th>
                        <th className="py-2 text-right font-medium">Z-Score</th>
                        <th className="py-2 text-left font-medium pl-3">Signal</th>
                        <th className="py-2 text-right font-medium">Rain / Arrivals</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 font-mono tabular-nums">
                      {dataLab.anomalies.map((a) => (
                        <tr key={a.date}>
                          <td className="py-2 text-stone-800">{a.date}</td>
                          <td className="py-2 text-right font-semibold text-stone-900">
                            ₹{a.modalPrice.toLocaleString('en-IN')}
                          </td>
                          <td
                            className={`py-2 text-right font-semibold ${
                              a.zScore > 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {a.zScore > 0 ? '+' : ''}
                            {a.zScore}σ
                          </td>
                          <td className="py-2 pl-3 font-sans text-stone-700">
                            {a.direction} · {a.method}
                          </td>
                          <td className="py-2 text-right text-stone-500">
                            {a.rainfallMm}mm / {a.arrivalsTonnes}t
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 4-Quadrant Supply-Demand Visual */}
            <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div>
                <h3 className="text-sm font-bold font-display text-stone-900">
                  Supply–Demand 4-Quadrant Regime
                </h3>
                <p className="text-xs text-stone-500">
                  30D Arrivals Δ ({dataLab.supplyDemand.arrivalsDelta30dPct}%) vs 30D Price Δ ({dataLab.supplyDemand.priceDelta30dPct}%)
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  {
                    id: 'TIGHT_SUPPLY_RALLY',
                    title: 'Tight Supply Rally',
                    sub: 'Price ↑ · Arrivals ↓',
                  },
                  {
                    id: 'STRONG_DEMAND',
                    title: 'Strong Demand',
                    sub: 'Price ↑ · Arrivals ↑',
                  },
                  {
                    id: 'QUIET_CONSOLIDATION',
                    title: 'Quiet Consolidation',
                    sub: 'Price ↓ · Arrivals ↓',
                  },
                  {
                    id: 'GLUT_PRESSURE',
                    title: 'Arrival Glut Pressure',
                    sub: 'Price ↓ · Arrivals ↑',
                  },
                ].map((q) => {
                  const active = dataLab.supplyDemand.quadrant === q.id;
                  return (
                    <div
                      key={q.id}
                      className={`p-3.5 rounded-xl border transition-colors ${
                        active
                          ? 'bg-[#0F5132] text-white border-[#0F5132]'
                          : 'bg-[#F6F8F6] text-stone-600 border-stone-200'
                      }`}
                    >
                      <div className="font-semibold">{q.title}</div>
                      <div className={`text-[11px] mt-1 font-mono ${active ? 'text-emerald-200' : 'text-stone-400'}`}>
                        {q.sub}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="h-[110px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={[
                      {
                        x: dataLab.supplyDemand.arrivalsDelta30dPct,
                        y: dataLab.supplyDemand.priceDelta30dPct,
                      },
                    ]}
                    margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                    <XAxis dataKey="x" type="number" domain={[-25, 25]} tick={{ fontSize: 10 }} />
                    <YAxis dataKey="y" type="number" domain={[-25, 25]} tick={{ fontSize: 10 }} width={34} />
                    <ReferenceLine x={0} stroke="#78716C" />
                    <ReferenceLine y={0} stroke="#78716C" />
                    <Scatter dataKey="y" fill="#B45309" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: KCC LIVE Q&A */}
      {mode === 'kcc' && (
        <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-bold font-display text-stone-900">
                Kisan Call Centre (KCC) Live Farmer Q&amp;A Logs · {stateName}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Server proxy · Resource cef25fe2 · Automatic StateName casing fallback (UPPER → Title → lower) · Single exact year/month or omit
              </p>
            </div>
          </div>

          <form onSubmit={handleLoadKcc} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
            <div className="sm:col-span-5 relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={kccQuery}
                onChange={(e) => setKccQuery(e.target.value)}
                placeholder="Search crop, pest, district, or answer..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-stone-300 text-stone-900"
              />
            </div>
            <select
              value={kccYear}
              onChange={(e) => setKccYear(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-stone-800"
            >
              <option value="">Any Year</option>
              <option value="2025">2025</option>
              <option value="2024">2024</option>
              <option value="2023">2023</option>
              <option value="2022">2022</option>
            </select>
            <select
              value={kccMonth}
              onChange={(e) => setKccMonth(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-stone-800"
            >
              <option value="">Any Month</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={String(m)}>
                  Month {m}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={kccLoading}
              className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${kccLoading ? 'animate-spin' : ''}`} />
              {kccLoading ? 'Querying KCC...' : 'Fetch Live KCC Logs'}
            </button>
          </form>

          {kccData?.error && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
              {kccData.error}
            </div>
          )}

          {kccData && !kccData.error && (
            <div className="space-y-3">
              <div className="text-xs text-stone-500">
                Matched StateName casing: <span className="font-mono font-semibold text-stone-800">{kccData.matchedCasing}</span> · Showing {kccData.records.length} of {kccData.totalFetched || 0} records
              </div>
              {kccData.records.length === 0 ? (
                <div className="p-6 text-center text-xs text-stone-500 border border-dashed border-stone-200 rounded-xl">
                  No KCC logs matched those filters. Try clearing Year/Month or search terms.
                </div>
              ) : (
                <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
                  {kccData.records.map((rec) => (
                    <div key={rec.id} className="p-4 bg-white hover:bg-stone-50 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500">
                        <span>
                          <strong className="text-stone-800">{rec.crop}</strong> · {rec.district} · {rec.queryType}
                        </span>
                        <span className="font-mono">{rec.createdOn}</span>
                      </div>
                      <div className="text-xs font-semibold text-stone-900">Q: {rec.queryText}</div>
                      <div className="text-xs text-emerald-950 bg-emerald-50/60 rounded-lg p-2.5 leading-relaxed">
                        KCC Advice: {rec.kccAns}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
};
