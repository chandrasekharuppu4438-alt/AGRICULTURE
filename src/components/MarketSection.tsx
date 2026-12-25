import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  Download,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CommodityInfo, DistrictInfo, SeasonType, StateName } from '../data/masterData';
import { Lang, t } from '../data/i18n';
import {
  CsvExportScope,
  DailyMarketRow,
  FiveYearAnalysis,
  buildCsvContent,
  computeShortTermForecast,
  rankNextYearCrops,
  StateMandiQuote,
} from '../lib/analyticsEngine';
import { AgmarknetSyncResponse, ArchiveWeatherResponse } from '../lib/liveApi';
import { MarketObservationDoc } from '../lib/firestoreRepo';
import { ArbitrageMapPanel } from './ArbitrageMapPanel';

export type MarketSubMode = 'forecast' | 'arbitrage' | '5y' | 'nextyear';

interface MarketSectionProps {
  lang: Lang;
  mode: MarketSubMode;
  onModeChange: (m: MarketSubMode) => void;
  stateName: StateName;
  district: DistrictInfo;
  mandi: string;
  commodity: CommodityInfo;
  mergedRows: DailyMarketRow[];
  fiveYear: FiveYearAnalysis;
  stateQuotes: StateMandiQuote[];
  archiveWeather: ArchiveWeatherResponse | null;
  archiveWeatherLoading: boolean;
  agmarknetSync: AgmarknetSyncResponse | null;
  agmarknetLoading: boolean;
  onSyncAgmarknet: () => Promise<void>;
  observations: MarketObservationDoc[];
  isSignedIn: boolean;
  onSignIn: () => void;
  onLogObservation: (payload: {
    date: string;
    modalPrice: number;
    minPrice: number;
    maxPrice: number;
    arrivalsTonnes: number;
    notes: string;
  }) => Promise<void>;
  onDeleteObservation: (id: string) => Promise<void>;
  onAskGeminiWhy: (prompt: string) => void;
  onSwitchYard: (state: StateName, district: string, mandi: string) => void;
}

const YOY_COLORS = ['#94A3B8', '#64748B', '#D97706', '#0284C7', '#0F5132'];

export const MarketSection: React.FC<MarketSectionProps> = ({
  lang,
  mode,
  onModeChange,
  stateName,
  district,
  mandi,
  commodity,
  mergedRows,
  fiveYear,
  stateQuotes,
  archiveWeather,
  archiveWeatherLoading,
  agmarknetSync,
  agmarknetLoading,
  onSyncAgmarknet,
  observations,
  isSignedIn,
  onSignIn,
  onLogObservation,
  onDeleteObservation,
  onAskGeminiWhy,
  onSwitchYard,
}) => {
  const [horizon, setHorizon] = useState<7 | 15 | 30>(15);
  const [seasonFilter, setSeasonFilter] = useState<'ALL' | SeasonType>('ALL');

  // Manual observation form state
  const latest = mergedRows[mergedRows.length - 1];
  const [obsDate, setObsDate] = useState(latest?.date || new Date().toISOString().slice(0, 10));
  const [obsModal, setObsModal] = useState(String(latest?.modalPrice || 4500));
  const [obsMin, setObsMin] = useState(String(latest?.minPrice || 4200));
  const [obsMax, setObsMax] = useState(String(latest?.maxPrice || 4800));
  const [obsArrivals, setObsArrivals] = useState(String(latest?.arrivalsTonnes || 180));
  const [obsNotes, setObsNotes] = useState('');
  const [obsSaving, setObsSaving] = useState(false);

  // 5Y Daily Ledger filter state
  const [ledgerYear, setLedgerYear] = useState<string>('ALL');
  const [ledgerMonth, setLedgerMonth] = useState<string>('ALL');
  const [ledgerSource, setLedgerSource] = useState<string>('ALL');
  const [ledgerQuery, setLedgerQuery] = useState<string>('');
  const [ledgerPage, setLedgerPage] = useState<number>(1);
  const [csvScope, setCsvScope] = useState<CsvExportScope>('selected');
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);
  const [agmCropFilter, setAgmCropFilter] = useState<string>('ALL');
  const [agmSearch, setAgmSearch] = useState<string>('');

  const forecast = useMemo(() => computeShortTermForecast(mergedRows, horizon), [mergedRows, horizon]);
  const arrivals14d = useMemo(() => mergedRows.slice(-14), [mergedRows]);
  const nextYearRankings = useMemo(
    () => rankNextYearCrops(stateName, district.name, mandi, seasonFilter),
    [stateName, district.name, mandi, seasonFilter]
  );

  const filteredLedger = useMemo(() => {
    const q = ledgerQuery.trim().toLowerCase();
    const list = mergedRows.filter((r) => {
      if (ledgerYear !== 'ALL' && String(r.year) !== ledgerYear) return false;
      if (ledgerMonth !== 'ALL' && String(r.month) !== ledgerMonth) return false;
      if (ledgerSource !== 'ALL' && r.priceSource !== ledgerSource) return false;
      if (q) {
        const hay = `${r.date} ${r.modalPrice} ${r.minPrice} ${r.maxPrice} ${r.priceSource}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return list.slice().reverse(); // Newest first
  }, [mergedRows, ledgerYear, ledgerMonth, ledgerSource, ledgerQuery]);

  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil(filteredLedger.length / pageSize));
  const safePage = Math.min(ledgerPage, totalPages);
  const pageRows = filteredLedger.slice((safePage - 1) * pageSize, safePage * pageSize);

  const yoyYearKeys = useMemo(() => {
    const years = fiveYear.yearlyStats.map((y) => String(y.year)).slice(-5);
    const nextYr = (fiveYear.yearlyStats[fiveYear.yearlyStats.length - 1]?.year || 2026) + 1;
    return { years, nextProjKey: `${nextYr} Proj` };
  }, [fiveYear.yearlyStats]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    setObsSaving(true);
    try {
      await onLogObservation({
        date: obsDate,
        modalPrice: Number(obsModal),
        minPrice: Number(obsMin),
        maxPrice: Number(obsMax),
        arrivalsTonnes: Number(obsArrivals),
        notes: obsNotes,
      });
      setObsNotes('');
    } finally {
      setObsSaving(false);
    }
  };

  const handleDownloadCsv = () => {
    const { filename, csv, rowCount } = buildCsvContent(
      csvScope,
      stateName,
      district.name,
      mandi,
      commodity.id,
      mergedRows
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setCsvFeedback(`Exported ${rowCount.toLocaleString('en-IN')} rows → ${filename}`);
    setTimeout(() => setCsvFeedback(null), 5000);
  };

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
              ['forecast', t(lang, 'marketForecast')],
              ['arbitrage', lang === 'te' ? 'ఆర్బిట్రేజ్ & రవాణా మ్యాప్' : 'Arbitrage & Transport Map'],
              ['5y', t(lang, 'market5y')],
              ['nextyear', t(lang, 'marketNextYear')],
            ] as [MarketSubMode, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onModeChange(id)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                mode === id
                  ? 'bg-white text-[#0F5132] shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="text-xs text-stone-500">
          {stateName} · {district.name} · <span className="font-semibold text-stone-800">{mandi}</span> · {commodity.name}
        </div>
      </div>

      {/* MODE 1B: AP/TS ARBITRAGE GEO-MAP & TRANSPORT OPTIMIZER */}
      {mode === 'arbitrage' && (
        <ArbitrageMapPanel
          lang={lang}
          originState={stateName}
          originDistrict={district}
          originMandi={mandi}
          commodity={commodity}
          onSwitchYard={onSwitchYard}
        />
      )}

      {/* MODE 1: FORECAST & LIVE SYNC */}
      {mode === 'forecast' && (
        <div className="space-y-6">
          {/* Forecast Chart Card */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold font-display text-stone-900">
                  {lang === 'te'
                    ? `${commodity.teluguName} స్వల్పకాలిక ధర అంచనా (${forecast.selectedModel || 'Damped Holt'} + 80% బ్యాండ్)`
                    : `${commodity.name} Short-Term Forecast (${forecast.selectedModel || 'Damped Holt'} + 80% Empirical Band)`}
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  {forecast.weatherAware ? 'Weather & seasonal ARX active · ' : ''}α={forecast.alpha} · β={forecast.beta} · φ={forecast.phi} · {horizon}-day target: ₹{forecast.endForecastPrice.toLocaleString('en-IN')}/q ({forecast.pctChange >= 0 ? '+' : ''}{forecast.pctChange}%)
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-stone-100 border border-stone-200">
                {([7, 15, 30] as (7 | 15 | 30)[]).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHorizon(h)}
                    className={`px-3 py-1.5 rounded-md text-xs font-mono font-semibold transition-colors cursor-pointer ${
                      horizon === h ? 'bg-[#0F5132] text-white' : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {h}D
                  </button>
                ))}
              </div>
            </div>

            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={forecast.series} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#57534E' }}
                    tickFormatter={(v) => String(v).slice(5)}
                    minTickGap={22}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#57534E' }}
                    tickFormatter={(v) => `₹${v}`}
                    domain={['auto', 'auto']}
                    width={64}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #D6D3D1',
                      fontSize: '12px',
                    }}
                    formatter={(value, name) => [
                      value !== undefined ? `₹${Number(value).toLocaleString('en-IN')}/q` : '—',
                      String(name ?? ''),
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="high80"
                    name="80% Upper Band"
                    stroke="none"
                    fill="#F59E0B"
                    fillOpacity={0.16}
                    connectNulls
                  />
                  <Area
                    type="monotone"
                    dataKey="low80"
                    name="80% Lower Band"
                    stroke="none"
                    fill="#FFFFFF"
                    fillOpacity={1}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="actual"
                    name="Modal Price (Actual)"
                    stroke="#0F5132"
                    strokeWidth={2.2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="ma7"
                    name="7D Moving Avg"
                    stroke="#78716C"
                    strokeWidth={1.4}
                    strokeDasharray="4 4"
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="forecast"
                    name="Damped Holt Forecast"
                    stroke="#B45309"
                    strokeWidth={2.4}
                    strokeDasharray="6 3"
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Walk-Forward Benchmark + 14D Arrivals */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div>
                <h3 className="text-sm font-bold font-display text-stone-900">
                  Walk-Forward Model Benchmark (Last 60 Days)
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Rolling 1-step-ahead out-of-sample error comparison
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 text-stone-500">
                      <th className="py-2 text-left font-medium">Model</th>
                      <th className="py-2 text-right font-medium">MAE (₹/q)</th>
                      <th className="py-2 text-right font-medium">RMSE (₹/q)</th>
                      <th className="py-2 text-right font-medium">sMAPE (%)</th>
                      <th className="py-2 text-right font-medium">R²</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 font-mono tabular-nums">
                    {forecast.benchmarks.map((b, idx) => (
                      <tr key={b.model} className={idx === 0 ? 'bg-emerald-50/50 font-semibold text-emerald-950' : 'text-stone-700'}>
                        <td className="py-2.5 font-sans text-left">{b.model}</td>
                        <td className="py-2.5 text-right">₹{b.mae.toLocaleString('en-IN')}</td>
                        <td className="py-2.5 text-right">₹{b.rmse.toLocaleString('en-IN')}</td>
                        <td className="py-2.5 text-right">{b.smape.toFixed(2)}%</td>
                        <td className="py-2.5 text-right">{b.rSquared !== undefined ? b.rSquared.toFixed(2) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div>
                <h3 className="text-sm font-bold font-display text-stone-900">
                  14-Day Yard Arrivals (Tonnes)
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Daily supply inflow volume at {mandi}
                </p>
              </div>
              <div className="h-[195px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={arrivals14d} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#57534E' }} tickFormatter={(v) => String(v).slice(8)} />
                    <YAxis tick={{ fontSize: 10, fill: '#57534E' }} width={40} />
                    <Tooltip
                      contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                      formatter={(val: unknown) => [`${val} tonnes`, 'Arrivals']}
                    />
                    <Bar dataKey="arrivalsTonnes" fill="#0F5132" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* State District/Mandi Comparison */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold font-display text-stone-900">
                  {stateName} Yard Price Comparison · {commodity.name}
                </h3>
                <p className="text-xs text-stone-500">
                  All {stateQuotes.length} active mandi yards ranked by latest modal quote
                </p>
              </div>
            </div>
            <div className="overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-white border-b border-stone-200 text-stone-500">
                  <tr>
                    <th className="py-2 text-left font-medium">Mandi Yard</th>
                    <th className="py-2 text-left font-medium">District</th>
                    <th className="py-2 text-right font-medium">Modal (₹/q)</th>
                    <th className="py-2 text-right font-medium">Arrivals (t)</th>
                    <th className="py-2 text-right font-medium">7D Δ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {stateQuotes.map((q) => (
                    <tr
                      key={`${q.district}-${q.mandi}`}
                      className={q.mandi === mandi ? 'bg-emerald-50/60 font-semibold' : 'hover:bg-stone-50'}
                    >
                      <td className="py-2 text-stone-900">{q.mandi}</td>
                      <td className="py-2 text-stone-600">
                        {lang === 'te' ? `${q.teluguDistrict} (${q.district})` : q.district}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-stone-900">
                        ₹{q.modalPrice.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-stone-600">{q.arrivalsTonnes}</td>
                      <td
                        className={`py-2 text-right font-mono tabular-nums ${
                          q.change7dPct >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {q.change7dPct >= 0 ? '+' : ''}
                        {q.change7dPct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* AGMARKNET Live Sync + Manual Mandi Observation Form */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold font-display text-stone-900">
                    data.gov.in AGMARKNET Live Sync
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Server-side proxy · Resource 9ef84268 · Merges matched rows as DATA_GOV_AGMARKNET
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSyncAgmarknet}
                  disabled={agmarknetLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${agmarknetLoading ? 'animate-spin' : ''}`} />
                  {t(lang, 'syncAgmarknet')}
                </button>
              </div>

              {agmarknetSync ? (
                <div className="space-y-3 text-xs">
                  {agmarknetSync.error ? (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 leading-relaxed">
                      {agmarknetSync.error}
                    </div>
                  ) : (
                    <div
                      className={`p-3 rounded-lg border space-y-1.5 ${
                        agmarknetSync.stale || agmarknetSync.fallbackUsed
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      }`}
                    >
                      {(agmarknetSync.stale || agmarknetSync.fallbackUsed) && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-amber-900">
                          <span className="font-mono uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950">
                            {agmarknetSync.fallbackSource === 'FIRESTORE_VERIFIED_SNAPSHOT'
                              ? 'CACHED FIRESTORE FALLBACK · NOT LIVE'
                              : 'STALE CACHE FALLBACK · NOT LIVE'}
                          </span>
                          <span>
                            Snapshot timestamp:{' '}
                            <span className="font-mono">
                              {agmarknetSync.snapshotTimestampIst || agmarknetSync.lastUpdatedIst || agmarknetSync.syncedAt}
                            </span>
                          </span>
                        </div>
                      )}
                      <div>
                        {agmarknetSync.stale || agmarknetSync.fallbackUsed ? 'Loaded' : 'Synced'}{' '}
                        {agmarknetSync.totalStateRecords || 0} {stateName} rows via{' '}
                        <span className="font-mono">{agmarknetSync.filterUsed}</span> ·{' '}
                        <strong>{agmarknetSync.matchedCount || 0} matched</strong> for {district.name} / {commodity.name}.
                      </div>
                      <div
                        className={`text-[11px] font-mono ${
                          agmarknetSync.stale || agmarknetSync.fallbackUsed
                            ? 'text-amber-900/90'
                            : 'text-emerald-800/90'
                        }`}
                      >
                        {agmarknetSync.latestRecordDate ? `Latest record: ${agmarknetSync.latestRecordDate} · ` : ''}
                        {agmarknetSync.snapshotTimestampIst || agmarknetSync.lastUpdatedIst
                          ? `${agmarknetSync.snapshotTimestampIst || agmarknetSync.lastUpdatedIst} · `
                          : ''}
                        {agmarknetSync.stale || agmarknetSync.fallbackUsed
                          ? `Verified cached snapshot (${agmarknetSync.freshnessMinutes ?? 0}m old)`
                          : agmarknetSync.cached
                          ? `Cache (${agmarknetSync.freshnessMinutes ?? 0}m old)`
                          : 'Live fetch'}
                      </div>
                      {agmarknetSync.targetCropCoverage && (
                        <div
                          className={`text-[11px] flex flex-wrap gap-x-3 gap-y-0.5 font-mono ${
                            agmarknetSync.stale || agmarknetSync.fallbackUsed
                              ? 'text-amber-950/90'
                              : 'text-emerald-900/90'
                          }`}
                        >
                          <span>Tomato: {agmarknetSync.targetCropCoverage.tomato}</span>
                          <span>Onion: {agmarknetSync.targetCropCoverage.onion}</span>
                          <span>Dry Chilli: {agmarknetSync.targetCropCoverage.dryChilli}</span>
                          <span>Paddy: {agmarknetSync.targetCropCoverage.paddy}</span>
                          <span>Maize: {agmarknetSync.targetCropCoverage.maize}</span>
                        </div>
                      )}
                      {(agmarknetSync.staleNotice || agmarknetSync.warning) && (
                        <div className="text-[11px] text-amber-900 font-sans leading-relaxed">
                          {agmarknetSync.staleNotice || agmarknetSync.warning}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Official Market Arrival Analytics Status (never fabricated) */}
                  {agmarknetSync.arrivalAnalytics && (
                    <div
                      className={`p-2.5 rounded-lg border text-[11px] leading-relaxed ${
                        agmarknetSync.arrivalAnalytics.arrivalsAvailable
                          ? 'bg-sky-50 border-sky-200 text-sky-950'
                          : 'bg-stone-50 border-stone-200 text-stone-700'
                      }`}
                    >
                      <span className="font-semibold">Official Arrivals: </span>
                      {agmarknetSync.arrivalAnalytics.arrivalsAvailable ? (
                        <span>
                          {agmarknetSync.arrivalAnalytics.totalArrivalsTonnes?.toLocaleString('en-IN')} tonnes across{' '}
                          {agmarknetSync.arrivalAnalytics.recordsWithArrivals} verified records.
                        </span>
                      ) : (
                        <span>{agmarknetSync.arrivalAnalytics.message}</span>
                      )}
                    </div>
                  )}

                  {agmarknetSync.stateSampleRecords && agmarknetSync.stateSampleRecords.length > 0 && (() => {
                    const pool =
                      agmarknetSync.matchedRecords && agmarknetSync.matchedRecords.length > 0 && agmCropFilter === 'ALL' && !agmSearch.trim()
                        ? agmarknetSync.matchedRecords
                        : agmarknetSync.stateSampleRecords;
                    const q = agmSearch.trim().toLowerCase();
                    const filteredOfficial = pool.filter((r) => {
                      const cropOk =
                        agmCropFilter === 'ALL' ||
                        (r.canonicalCommodity || r.commodity).toLowerCase() === agmCropFilter.toLowerCase();
                      const qOk =
                        !q ||
                        `${r.district} ${r.market} ${r.commodity} ${r.variety || ''} ${r.grade || ''}`
                          .toLowerCase()
                          .includes(q);
                      return cropOk && qOk;
                    });

                    return (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={agmCropFilter}
                            onChange={(e) => setAgmCropFilter(e.target.value)}
                            aria-label="Filter official mandi crop"
                            className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-[11px] text-stone-800"
                          >
                            <option value="ALL">All Official Crops</option>
                            <option value="Tomato">Tomato</option>
                            <option value="Onion">Onion</option>
                            <option value="Dry Chilli">Dry Chilli</option>
                            <option value="Paddy">Paddy</option>
                            <option value="Maize">Maize</option>
                          </select>
                          <input
                            type="text"
                            value={agmSearch}
                            onChange={(e) => setAgmSearch(e.target.value)}
                            placeholder="Filter district / mandi / variety..."
                            className="flex-1 min-w-[140px] rounded-lg border border-stone-300 px-2.5 py-1 text-[11px] text-stone-800"
                          />
                        </div>
                        <div className="max-h-52 overflow-y-auto border border-stone-200 rounded-lg">
                          <table className="w-full text-[11px]">
                            <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 sticky top-0">
                              <tr>
                                <th className="p-2 text-left">Date</th>
                                <th className="p-2 text-left">District / Market</th>
                                <th className="p-2 text-left">Crop / Grade</th>
                                <th className="p-2 text-right">Min–Max / Modal (₹/q)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-100">
                              {filteredOfficial.length === 0 ? (
                                <tr>
                                  <td colSpan={4} className="p-3 text-center text-stone-500">
                                    No verified AGMARKNET rows match the current filter.
                                  </td>
                                </tr>
                              ) : (
                                filteredOfficial.slice(0, 20).map((r, i) => (
                                  <tr key={r.sourceRecordId || i}>
                                    <td className="p-2 font-mono whitespace-nowrap">{r.arrivalDate || r.date}</td>
                                    <td className="p-2 text-stone-700">
                                      <div className="font-medium text-stone-900">{r.market}</div>
                                      <div className="text-[10px] text-stone-500">{r.district}</div>
                                    </td>
                                    <td className="p-2 text-stone-700">
                                      <div>{r.commodity}</div>
                                      <div className="text-[10px] text-stone-500">
                                        {r.variety || 'Other'} · {r.grade || 'Not Specified'}
                                      </div>
                                    </td>
                                    <td className="p-2 text-right font-mono tabular-nums whitespace-nowrap">
                                      <div className="font-semibold text-stone-900">
                                        ₹{r.modalPrice.toLocaleString('en-IN')}
                                      </div>
                                      <div className="text-[10px] text-stone-500">
                                        ₹{r.minPrice.toLocaleString('en-IN')}–₹{r.maxPrice.toLocaleString('en-IN')}
                                      </div>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                        {agmarknetSync.sourceAttribution && (
                          <div className="text-[10px] text-stone-500">
                            Source: {agmarknetSync.sourceAttribution}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <p className="text-xs text-stone-500 leading-relaxed">
                  Click Sync AGMARKNET Live to pull official daily mandi quotes from data.gov.in through the secure server proxy and overlay matching rows directly onto the price series.
                </p>
              )}
            </div>

            {/* Manual Yard Observation Form */}
            <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div>
                <h3 className="text-sm font-bold font-display text-stone-900">
                  {t(lang, 'logManualPrice')} (MANUAL_USER Priority)
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Overrides baseline & AGMARKNET for this date/yard · Synced via Firestore
                </p>
              </div>
              <form onSubmit={handleManualSubmit} className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-stone-500">Date</span>
                  <input
                    type="date"
                    required
                    value={obsDate}
                    onChange={(e) => setObsDate(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono text-stone-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-500">Modal ₹/q</span>
                  <input
                    type="number"
                    required
                    min={100}
                    max={500000}
                    value={obsModal}
                    onChange={(e) => setObsModal(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums text-stone-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-500">Arrivals (t)</span>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100000}
                    step="0.5"
                    value={obsArrivals}
                    onChange={(e) => setObsArrivals(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums text-stone-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-500">Min ₹/q</span>
                  <input
                    type="number"
                    required
                    min={100}
                    value={obsMin}
                    onChange={(e) => setObsMin(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums text-stone-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-500">Max ₹/q</span>
                  <input
                    type="number"
                    required
                    min={100}
                    value={obsMax}
                    onChange={(e) => setObsMax(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums text-stone-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-500">Note</span>
                  <input
                    type="text"
                    maxLength={280}
                    value={obsNotes}
                    onChange={(e) => setObsNotes(e.target.value)}
                    placeholder="Lot quality / grade"
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-stone-900"
                  />
                </label>
                <div className="col-span-2 sm:col-span-3 pt-1">
                  <button
                    type="submit"
                    disabled={obsSaving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {isSignedIn ? (obsSaving ? 'Saving...' : 'Save Yard Observation') : t(lang, 'signIn')}
                  </button>
                </div>
              </form>

              {observations.length > 0 && (
                <div className="border-t border-stone-100 pt-3 space-y-1.5 max-h-32 overflow-y-auto">
                  {observations.map((o) => (
                    <div key={o.id} className="flex items-center justify-between text-xs py-1">
                      <span className="text-stone-700 truncate">
                        <span className="font-mono">{o.date}</span> · {o.mandi} ·{' '}
                        <strong className="font-mono">₹{o.modalPrice}/q</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteObservation(o.id)}
                        className="text-stone-400 hover:text-rose-700 p-1 cursor-pointer"
                        aria-label="Delete observation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: 5Y DAILY & CSV */}
      {mode === '5y' && (
        <div className="space-y-6">
          {/* Archive Weather Status & Strict Holdout Validation */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold font-display text-stone-900">
                  Open-Meteo 5-Year Real Archive Weather Overlay
                </h2>
                <span className="font-mono text-xs text-emerald-800 font-semibold">
                  {archiveWeatherLoading
                    ? 'Loading...'
                    : archiveWeather
                    ? `${archiveWeather.count.toLocaleString('en-IN')} days synced`
                    : 'Reference climate fallback'}
                </span>
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">
                Real daily mean temperature (°C) and rainfall (mm) for <strong>{district.name}</strong> ({district.lat}°N, {district.lon}°E) from 2021-01-01 to yesterday via Open-Meteo Archive API (in-memory district cache: {archiveWeather?.cached ? 'HIT' : 'LIVE FETCH'}).
              </p>
              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-stone-100 text-xs">
                <div>
                  <span className="text-stone-500">5Y CAGR</span>
                  <div className="font-mono tabular-nums text-base font-bold text-emerald-800">
                    {fiveYear.cagr5yPct >= 0 ? '+' : ''}
                    {fiveYear.cagr5yPct}%
                  </div>
                </div>
                <div>
                  <span className="text-stone-500">Best Selling Month</span>
                  <div className="font-display text-base font-bold text-stone-900">
                    {fiveYear.bestSellingMonth.label} (₹{fiveYear.bestSellingMonth.avgPrice.toLocaleString('en-IN')})
                  </div>
                </div>
                <div>
                  <span className="text-stone-500">Volatility (CV%)</span>
                  <div className="font-mono tabular-nums text-base font-bold text-amber-800">
                    {fiveYear.cvPct}%
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-3">
              <h2 className="text-base font-bold font-display text-stone-900">
                Strict Year-{fiveYear.holdout.testYear} Holdout Validation
              </h2>
              <p className="text-xs text-stone-500">
                Trained strictly on Years {fiveYear.holdout.trainYearsLabel}; evaluated out-of-sample on {fiveYear.holdout.sampleDays} days of {fiveYear.holdout.testYear}.
              </p>
              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-stone-100 font-mono tabular-nums">
                <div>
                  <div className="text-[11px] font-sans text-stone-500">MAE</div>
                  <div className="text-lg font-bold text-stone-900">₹{fiveYear.holdout.mae}</div>
                </div>
                <div>
                  <div className="text-[11px] font-sans text-stone-500">RMSE</div>
                  <div className="text-lg font-bold text-stone-900">₹{fiveYear.holdout.rmse}</div>
                </div>
                <div>
                  <div className="text-[11px] font-sans text-stone-500">sMAPE</div>
                  <div className="text-lg font-bold text-emerald-800">{fiveYear.holdout.smape}%</div>
                </div>
              </div>
            </div>
          </div>

          {/* Multi-Year YoY Seasonality Overlay Chart */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold font-display text-stone-900">
                Multi-Year YoY Seasonality Overlay + Dashed Next-Year Projection
              </h3>
              <p className="text-xs text-stone-500">
                Monthly average modal price (₹/q) across the last 5 years overlaid with next-year outlook curve
              </p>
            </div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={fiveYear.yoySeries} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 11, fill: '#57534E' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#57534E' }} tickFormatter={(v) => `₹${v}`} width={64} />
                  <Tooltip
                    contentStyle={{ borderRadius: '10px', fontSize: '12px' }}
                    formatter={(v, name) => [`₹${Number(v ?? 0).toLocaleString('en-IN')}/q`, String(name ?? '')]}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  {yoyYearKeys.years.map((yr, idx) => (
                    <Line
                      key={yr}
                      type="monotone"
                      dataKey={yr}
                      name={yr}
                      stroke={YOY_COLORS[idx % YOY_COLORS.length]}
                      strokeWidth={idx === yoyYearKeys.years.length - 1 ? 2.2 : 1.4}
                      dot={false}
                    />
                  ))}
                  <Line
                    type="monotone"
                    dataKey={yoyYearKeys.nextProjKey}
                    name={yoyYearKeys.nextProjKey}
                    stroke="#B45309"
                    strokeWidth={2.6}
                    strokeDasharray="6 4"
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Yearly Summary Table + 2021-2026 CSV Export */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold font-display text-stone-900">
                  Yearly Statistics (2021–2026) &amp; CSV Export
                </h3>
                <p className="text-xs text-stone-500">
                  Includes exact 17 columns with price_source &amp; weather_source provenance
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={csvScope}
                  onChange={(e) => setCsvScope(e.target.value as CsvExportScope)}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800"
                >
                  <option value="selected">Selected Crop &amp; Mandi</option>
                  <option value="all_crops_mandi">All 14 Crops at {mandi}</option>
                  <option value="all_state_mandis">All {stateName} Mandis for {commodity.name}</option>
                </select>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t(lang, 'downloadCsv')}
                </button>
              </div>
            </div>

            {csvFeedback && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                {csvFeedback}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500">
                    <th className="py-2 text-left font-medium">Year</th>
                    <th className="py-2 text-right font-medium">Avg Modal (₹/q)</th>
                    <th className="py-2 text-right font-medium">Min (₹/q)</th>
                    <th className="py-2 text-right font-medium">Max (₹/q)</th>
                    <th className="py-2 text-right font-medium">Avg Arrivals (t/d)</th>
                    <th className="py-2 text-right font-medium">Total Rain (mm)</th>
                    <th className="py-2 text-right font-medium">Avg Temp (°C)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 font-mono tabular-nums">
                  {fiveYear.yearlyStats.map((ys) => (
                    <tr key={ys.year} className="hover:bg-stone-50">
                      <td className="py-2.5 font-semibold text-stone-900">{ys.year}</td>
                      <td className="py-2.5 text-right text-emerald-900 font-semibold">₹{ys.avgPrice.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 text-right text-stone-600">₹{ys.minPrice.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 text-right text-stone-600">₹{ys.maxPrice.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 text-right text-stone-700">{ys.avgArrivals}</td>
                      <td className="py-2.5 text-right text-sky-800">{ys.totalRainMm.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 text-right text-amber-800">{ys.avgTempC}°</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Searchable Daily Ledger */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold font-display text-stone-900">
                  Dynamic Everyday Market Ledger ({filteredLedger.length.toLocaleString('en-IN')} rows)
                </h3>
                <p className="text-xs text-stone-500">
                  Filter by year, month, provenance source, or date/price text
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={ledgerQuery}
                    onChange={(e) => {
                      setLedgerQuery(e.target.value);
                      setLedgerPage(1);
                    }}
                    placeholder="Date or ₹ price..."
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 text-xs w-40"
                  />
                </div>
                <select
                  value={ledgerYear}
                  onChange={(e) => {
                    setLedgerYear(e.target.value);
                    setLedgerPage(1);
                  }}
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5"
                >
                  <option value="ALL">All Years</option>
                  {fiveYear.yearlyStats.map((y) => (
                    <option key={y.year} value={String(y.year)}>
                      {y.year}
                    </option>
                  ))}
                </select>
                <select
                  value={ledgerMonth}
                  onChange={(e) => {
                    setLedgerMonth(e.target.value);
                    setLedgerPage(1);
                  }}
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5"
                >
                  <option value="ALL">All Months</option>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={String(m)}>
                      Month {m}
                    </option>
                  ))}
                </select>
                <select
                  value={ledgerSource}
                  onChange={(e) => {
                    setLedgerSource(e.target.value);
                    setLedgerPage(1);
                  }}
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5"
                >
                  <option value="ALL">All Sources</option>
                  <option value="REFERENCE_5Y_SERIES">REF 5Y</option>
                  <option value="DATA_GOV_AGMARKNET">AGMARKNET LIVE</option>
                  <option value="MANUAL_USER">USER</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500">
                    <th className="py-2 text-left font-medium">Date</th>
                    <th className="py-2 text-right font-medium">Modal (₹/q)</th>
                    <th className="py-2 text-right font-medium">Min / Max (₹/q)</th>
                    <th className="py-2 text-right font-medium">Arrivals (t)</th>
                    <th className="py-2 text-right font-medium">Rain (mm)</th>
                    <th className="py-2 text-right font-medium">Temp (°C)</th>
                    <th className="py-2 text-right font-medium">Provenance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 font-mono tabular-nums">
                  {pageRows.map((row) => {
                    const pTag =
                      row.priceSource === 'MANUAL_USER'
                        ? { text: 'USER', cls: 'bg-amber-100 text-amber-900 border-amber-300' }
                        : row.priceSource === 'DATA_GOV_AGMARKNET'
                        ? { text: 'AGMARKNET LIVE', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' }
                        : { text: 'REF 5Y', cls: 'bg-stone-100 text-stone-700 border-stone-200' };
                    return (
                      <tr key={row.date} className="hover:bg-stone-50">
                        <td className="py-2 text-stone-900">{row.date}</td>
                        <td className="py-2 text-right font-semibold text-stone-900">
                          ₹{row.modalPrice.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2 text-right text-stone-500">
                          ₹{row.minPrice.toLocaleString('en-IN')} / ₹{row.maxPrice.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2 text-right text-stone-700">{row.arrivalsTonnes}</td>
                        <td className="py-2 text-right text-sky-800">{row.rainfallMm}</td>
                        <td className="py-2 text-right text-amber-800">{row.tempC}°</td>
                        <td className="py-2 text-right font-sans">
                          <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold ${pTag.cls}`}>
                            {pTag.text}
                          </span>
                          {row.weatherSource !== 'REFERENCE_CLIMATE' && (
                            <span className="ml-1.5 text-[10px] text-sky-700 font-mono">LIVE WX</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-stone-100 text-xs text-stone-600">
              <span>
                Page {safePage} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setLedgerPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 disabled:opacity-40 hover:bg-stone-50 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setLedgerPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 disabled:opacity-40 hover:bg-stone-50 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: NEXT-YEAR CROP PREDICTOR */}
      {mode === 'nextyear' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold font-display text-stone-900">
                {lang === 'te'
                  ? 'వచ్చే ఏడాది అత్యుత్తమ పంట ర్యాంకింగ్ (14 పంటలు)'
                  : 'Next-Year Crop Predictor · Multi-Factor Scoring (All 14 Commodities)'}
              </h2>
              <p className="text-xs text-stone-500">
                Weights: 35% 5Y CAGR Trend · 30% Upside vs 5Y Avg · 20% Stability (Low CV%) · 15% Predictability (Low Holdout sMAPE)
              </p>
            </div>
            <div className="inline-flex items-center p-1 rounded-lg bg-stone-200/75 border border-stone-200">
              {(['ALL', 'Kharif', 'Rabi', 'Horticultural'] as ('ALL' | SeasonType)[]).map((sf) => (
                <button
                  key={sf}
                  type="button"
                  onClick={() => setSeasonFilter(sf)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    seasonFilter === sf ? 'bg-white text-[#0F5132] shadow-xs' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {sf.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* #1 Recommendation Hero Card */}
          {nextYearRankings[0] && (
            <div className="bg-[#0F5132] text-white rounded-2xl p-6 md:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2.5 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs text-amber-300 font-semibold">
                  <Award className="w-4 h-4" />
                  <span>
                    #1 Ranked Crop for {mandi} ({seasonFilter === 'ALL' ? 'All Seasons' : seasonFilter})
                  </span>
                </div>
                <h3 className="text-2xl md:text-3xl font-bold font-display">
                  {nextYearRankings[0].commodity.name} · {nextYearRankings[0].commodity.teluguName}
                </h3>
                <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-emerald-100">
                  <span>Composite Score: {nextYearRankings[0].totalScore}/100</span>
                  <span>·</span>
                  <span>5Y CAGR: +{nextYearRankings[0].cagrPct}%</span>
                  <span>·</span>
                  <span>Upside vs 5Y Avg: +{nextYearRankings[0].upsidePct}%</span>
                  <span>·</span>
                  <span>Peak Month: {nextYearRankings[0].bestMonthLabel}</span>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 shrink-0">
                <div className="text-left sm:text-right">
                  <div className="text-xs text-emerald-200">Next-Year Projected Avg</div>
                  <div className="text-2xl font-bold font-mono tabular-nums">
                    ₹{nextYearRankings[0].projectedNextYearAvg.toLocaleString('en-IN')}/q
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onAskGeminiWhy(
                      lang === 'te'
                        ? `${mandi} (${district.name}, ${stateName}) లో వచ్చే ఏడాదికి ${nextYearRankings[0].commodity.teluguName} (${nextYearRankings[0].commodity.name}) #1 ర్యాంక్ (స్కోర్ ${nextYearRankings[0].totalScore}/100, 5Y CAGR +${nextYearRankings[0].cagrPct}%, అప్‌సైడ్ +${nextYearRankings[0].upsidePct}%, Holdout sMAPE ${nextYearRankings[0].holdoutSmape}%) ఎందుకు వచ్చిందో వివరించండి మరియు సాగు రిస్క్‌లు చెప్పండి.`
                        : `Explain why ${nextYearRankings[0].commodity.name} ranked #1 for ${mandi} (${district.name}, ${stateName}) next year with Composite Score ${nextYearRankings[0].totalScore}/100 (5Y CAGR +${nextYearRankings[0].cagrPct}%, Upside vs 5Y avg +${nextYearRankings[0].upsidePct}%, CV ${nextYearRankings[0].cvPct}%, Holdout sMAPE ${nextYearRankings[0].holdoutSmape}%). Include key agronomic & market risks.`
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  {t(lang, 'askGeminiWhy')}
                </button>
              </div>
            </div>
          )}

          {/* Ranked Crop Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {nextYearRankings.map((item, idx) => (
              <div
                key={item.commodity.id}
                className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-emerald-700/40 transition-colors"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <span>
                      #{idx + 1} · {item.commodity.season} · {item.commodity.category}
                    </span>
                    <span className="font-mono font-bold text-[#0F5132] tabular-nums">
                      {item.totalScore} / 100
                    </span>
                  </div>
                  <div className="text-base font-bold font-display text-stone-900">
                    {item.commodity.name}{' '}
                    <span className="text-sm font-normal text-stone-500">· {item.commodity.teluguName}</span>
                  </div>
                  <div className="flex items-baseline justify-between text-xs pt-1 font-mono tabular-nums">
                    <span className="text-stone-600">Now: ₹{item.latestPrice.toLocaleString('en-IN')}</span>
                    <span className="text-emerald-900 font-semibold">
                      Next Yr: ₹{item.projectedNextYearAvg.toLocaleString('en-IN')}/q
                    </span>
                  </div>
                </div>

                {/* Transparent 4-Factor Breakdown */}
                <div className="space-y-1.5 text-[11px] border-t border-stone-100 pt-3">
                  <div className="flex justify-between">
                    <span className="text-stone-500">CAGR Trend (35%)</span>
                    <span className="font-mono tabular-nums text-stone-800">+{item.cagrPct}% ({item.cagrScore})</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Upside vs 5Y Avg (30%)</span>
                    <span className="font-mono tabular-nums text-stone-800">
                      {item.upsidePct >= 0 ? '+' : ''}
                      {item.upsidePct}% ({item.upsideScore})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Stability / CV% (20%)</span>
                    <span className="font-mono tabular-nums text-stone-800">{item.cvPct}% ({item.stabilityScore})</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Predictability sMAPE (15%)</span>
                    <span className="font-mono tabular-nums text-stone-800">
                      {item.holdoutSmape}% ({item.predictabilityScore})
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
};
