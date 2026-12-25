import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  CloudRain,
  Compass,
  Droplets,
  Sparkles,
  Trash2,
  TrendingUp,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { CommodityInfo, DistrictInfo, StateName } from '../data/masterData';
import { Lang, t } from '../data/i18n';
import {
  DailyMarketRow,
  DataScienceLabStats,
  FiveYearAnalysis,
  ShortTermForecastResult,
  StateMandiQuote,
} from '../lib/analyticsEngine';
import { LiveWeatherResponse, requestExecutiveBrief, weatherCodeToLabel } from '../lib/liveApi';
import { PriceAlertDoc } from '../lib/firestoreRepo';
import heroAgricultureImg from '../assets/images/hero_ap_ts_agriculture_1798051120907.jpg';
import { getCommodityImage } from '../data/commodityImages';

interface OverviewSectionProps {
  lang: Lang;
  stateName: StateName;
  district: DistrictInfo;
  mandi: string;
  commodity: CommodityInfo;
  mergedRows: DailyMarketRow[];
  fiveYear: FiveYearAnalysis;
  forecast15d: ShortTermForecastResult;
  dataLab: DataScienceLabStats;
  stateQuotes: StateMandiQuote[];
  liveWeather: LiveWeatherResponse | null;
  weatherLoading: boolean;
  alerts: PriceAlertDoc[];
  isSignedIn: boolean;
  onSignIn: () => void;
  onAddAlert: (direction: 'above' | 'below', targetPriceRsQ: number) => Promise<void>;
  onDismissAlert: (id: string) => Promise<void>;
  onDeleteAlert: (id: string) => Promise<void>;
  onNavigateTab: (tab: 'market' | 'ailab', mode?: string) => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  lang,
  stateName,
  district,
  mandi,
  commodity,
  mergedRows,
  fiveYear,
  forecast15d,
  dataLab,
  stateQuotes,
  liveWeather,
  weatherLoading,
  alerts,
  isSignedIn,
  onSignIn,
  onAddAlert,
  onDismissAlert,
  onDeleteAlert,
  onNavigateTab,
}) => {
  const [briefText, setBriefText] = useState<string>('');
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const latestRow = mergedRows[mergedRows.length - 1];
  const prevRow = mergedRows[Math.max(0, mergedRows.length - 2)];
  const dailyDelta = latestRow && prevRow ? latestRow.modalPrice - prevRow.modalPrice : 0;
  const highestYard = stateQuotes[0];

  const [alertDirection, setAlertDirection] = useState<'above' | 'below'>('above');
  const [alertPrice, setAlertPrice] = useState<string>(String(Math.round((latestRow?.modalPrice || 5000) * 1.06)));
  const [alertSaving, setAlertSaving] = useState(false);

  const sourceShortLabel =
    latestRow?.priceSource === 'MANUAL_USER'
      ? 'USER'
      : latestRow?.priceSource === 'DATA_GOV_AGMARKNET'
      ? 'AGMARKNET LIVE'
      : 'REF 5Y';

  const arrivalsSourceLabel = latestRow?.priceSource === 'MANUAL_USER' ? 'USER' : 'REF 5Y';

  const handleGenerateBrief = async () => {
    setBriefLoading(true);
    setBriefError(null);
    try {
      const ctx = {
        state: stateName,
        district: district.name,
        mandi,
        commodity: commodity.name,
        teluguCommodity: commodity.teluguName,
        latestModalPriceRsQ: latestRow?.modalPrice,
        latestPriceSource: latestRow?.priceSource,
        forecast15dPriceRsQ: forecast15d.endForecastPrice,
        forecast15dChangePct: forecast15d.pctChange,
        fiveYearCagrPct: fiveYear.cagr5yPct,
        bestSellingMonth: fiveYear.bestSellingMonth.label,
        lowestSellingMonth: fiveYear.lowestSellingMonth.label,
        holdoutSmapePct: fiveYear.holdout.smape,
        supplyDemandSignal: dataLab.supplyDemand.labelEn,
        priceDelta30dPct: dataLab.supplyDemand.priceDelta30dPct,
        arrivalsDelta30dPct: dataLab.supplyDemand.arrivalsDelta30dPct,
        highestStateYard: highestYard ? `${highestYard.mandi} (${highestYard.district}) ₹${highestYard.modalPrice}/q` : 'N/A',
        liveWeather: liveWeather
          ? {
              tempC: liveWeather.current.tempC,
              humidityPct: liveWeather.current.humidityPct,
              rainNext7dMm: Number(liveWeather.daily.reduce((s, d) => s + d.rainfallMm, 0).toFixed(1)),
            }
          : 'Unavailable',
      };
      const text = await requestExecutiveBrief(lang, ctx);
      setBriefText(text);
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : 'Unable to generate brief.');
    } finally {
      setBriefLoading(false);
    }
  };

  const handleToggleSpeak = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    if (!briefText) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(briefText.replace(/[*#_`]/g, ''));
    utter.lang = lang === 'te' ? 'te-IN' : 'en-IN';
    utter.rate = 0.98;
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const handleAlertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    const priceNum = Number(alertPrice);
    if (!Number.isFinite(priceNum) || priceNum <= 0) return;
    setAlertSaving(true);
    try {
      await onAddAlert(alertDirection, Math.round(priceNum));
    } finally {
      setAlertSaving(false);
    }
  };

  const nextYearAvg = Math.round(
    fiveYear.nextYearMonthlyBand.reduce((s, p) => s + p.projected, 0) / 12
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Editorial Regional Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-stone-200 bg-[#0F3824] min-h-[176px]">
        {!heroImgFailed ? (
          <img
            src={heroAgricultureImg}
            alt="Andhra Pradesh and Telangana agricultural harvest fields"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0F5132] via-[#14432B] to-[#5C3A12]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#092416]/95 via-[#092416]/80 to-[#092416]/40" />
        <div className="relative z-10 p-6 md:p-7 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="flex items-start gap-4 max-w-2xl">
            <img
              src={getCommodityImage(commodity.id)}
              alt={`${commodity.name} (${commodity.teluguName})`}
              className="w-16 h-16 md:w-20 md:h-20 rounded-xl object-cover border-2 border-white/30 shadow-md shrink-0 bg-emerald-950"
            />
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-amber-200/95 font-medium tracking-wide">
                <span>{stateName}</span>
                <span aria-hidden="true">·</span>
                <span>{lang === 'te' ? district.teluguName : district.name}</span>
                <span aria-hidden="true">·</span>
                <span>{mandi}</span>
              </div>
              <h1 className="text-2xl md:text-3xl font-bold text-white font-display tracking-tight">
                {lang === 'te'
                  ? `${commodity.teluguName} (${commodity.name}) మార్కెట్ ఇంటెలిజెన్స్`
                  : `${commodity.name} · ${commodity.teluguName} Market Desk`}
              </h1>
              <p className="text-xs md:text-sm text-emerald-100/90 leading-relaxed max-w-xl">
                {t(lang, 'provenanceBody')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('market', 'forecast')}
              className="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'te' ? '15 రోజుల ఫోర్‌కాస్ట్ చూడండి' : 'Open Forecast Lab'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('market', '5y')}
              className="px-4 py-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t(lang, 'downloadCsv')}
            </button>
          </div>
        </div>
      </div>

      {/* 4-Column KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>{t(lang, 'modalPrice')}</span>
            <span className="font-mono text-[11px] font-semibold text-emerald-800">{sourceShortLabel}</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-stone-900">
              ₹{(latestRow?.modalPrice ?? 0).toLocaleString('en-IN')}
            </span>
            <span className="text-xs text-stone-500">{t(lang, 'rsPerQuintal')}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs tabular-nums">
            {dailyDelta >= 0 ? (
              <span className="inline-flex items-center text-emerald-700 font-medium">
                <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />+₹{dailyDelta}
              </span>
            ) : (
              <span className="inline-flex items-center text-rose-700 font-medium">
                <ArrowDownRight className="w-3.5 h-3.5 mr-0.5" />-₹{Math.abs(dailyDelta)}
              </span>
            )}
            <span className="text-stone-400">·</span>
            <span className="text-stone-500">
              ₹{latestRow?.minPrice.toLocaleString('en-IN')}–₹{latestRow?.maxPrice.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>{t(lang, 'forecast15d')}</span>
            <span className="font-mono text-[11px] text-amber-800 font-medium">Damped Holt</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-stone-900">
              ₹{forecast15d.endForecastPrice.toLocaleString('en-IN')}
            </span>
            <span className="text-xs text-stone-500">{t(lang, 'rsPerQuintal')}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs tabular-nums">
            <span className={forecast15d.pctChange >= 0 ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
              {forecast15d.pctChange >= 0 ? '+' : ''}
              {forecast15d.pctChange}% (15D)
            </span>
            <span className="text-stone-400">·</span>
            <span className="text-stone-500">
              sMAPE {forecast15d.benchmarks[0]?.smape}%
            </span>
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
            <div className="flex items-center gap-1.5 min-w-0">
              <span>{t(lang, 'arrivalsToday')}</span>
              <span className="font-mono text-[11px] font-semibold text-emerald-800">{arrivalsSourceLabel}</span>
            </div>
            <span className="font-mono text-[11px] text-stone-500 shrink-0">{latestRow?.date}</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-stone-900">
              {(latestRow?.arrivalsTonnes ?? 0).toLocaleString('en-IN')}
            </span>
            <span className="text-xs text-stone-500">{t(lang, 'tonnes')}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-stone-500 tabular-nums">
            <span>30D trend:</span>
            <span className={dataLab.supplyDemand.arrivalsDelta30dPct <= 0 ? 'text-emerald-700 font-medium' : 'text-amber-800 font-medium'}>
              {dataLab.supplyDemand.arrivalsDelta30dPct >= 0 ? '+' : ''}
              {dataLab.supplyDemand.arrivalsDelta30dPct}%
            </span>
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>{t(lang, 'highestStateYard')}</span>
            <span className="text-[11px] text-stone-500">{stateName}</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-emerald-900">
              ₹{(highestYard?.modalPrice ?? 0).toLocaleString('en-IN')}
            </span>
            <span className="text-xs text-stone-500">{t(lang, 'rsPerQuintal')}</span>
          </div>
          <div className="text-xs text-stone-600 truncate" title={`${highestYard?.mandi} (${highestYard?.district})`}>
            {highestYard?.mandi} · {lang === 'te' ? highestYard?.teluguDistrict : highestYard?.district}
          </div>
        </div>
      </div>

      {/* 5-Year & Next-Year Highlight + Supply-Demand Quadrant */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-4 border-b border-stone-100 pb-3">
            <div>
              <h2 className="text-base font-bold font-display text-stone-900">
                {t(lang, 'fiveYearHighlight')}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                {lang === 'te'
                  ? `2021–2026 చారిత్రక విశ్లేషణ · Holdout శిక్షణ: ${fiveYear.holdout.trainYearsLabel}`
                  : `2021–2026 baseline & archive overlay · Holdout trained on ${fiveYear.holdout.trainYearsLabel}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('market', 'nextyear')}
              className="text-xs font-semibold text-[#0F5132] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'te' ? '14 పంటల ర్యాంకింగ్ →' : 'All 14 Crops Ranking →'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
            <div>
              <div className="text-xs text-stone-500">5Y CAGR</div>
              <div className="text-xl font-bold font-mono tabular-nums text-emerald-800 mt-1">
                {fiveYear.cagr5yPct >= 0 ? '+' : ''}
                {fiveYear.cagr5yPct}%
              </div>
              <div className="text-[11px] text-stone-500 mt-0.5">Avg ₹{fiveYear.fiveYearAvgPrice.toLocaleString('en-IN')}</div>
            </div>
            <div>
              <div className="text-xs text-stone-500">{lang === 'te' ? 'వచ్చే ఏడాది అంచనా' : 'Next-Yr Avg'}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-stone-900 mt-1">
                ₹{nextYearAvg.toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-stone-500 mt-0.5">
                {lang === 'te' ? 'అత్యుత్తమ నెల:' : 'Best:'} {fiveYear.bestSellingMonth.label}
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-500">{lang === 'te' ? 'తక్కువ ధర నెల' : 'Lowest Month'}</div>
              <div className="text-xl font-bold font-display text-amber-800 mt-1">
                {fiveYear.lowestSellingMonth.label}
              </div>
              <div className="text-[11px] text-stone-500 font-mono tabular-nums mt-0.5">
                ₹{fiveYear.lowestSellingMonth.avgPrice.toLocaleString('en-IN')}/q
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-500">Yr-{fiveYear.holdout.testYear} Holdout</div>
              <div className="text-xl font-bold font-mono tabular-nums text-stone-900 mt-1">
                {fiveYear.holdout.smape}%
              </div>
              <div className="text-[11px] text-stone-500 font-mono tabular-nums mt-0.5">
                sMAPE · MAE ₹{fiveYear.holdout.mae}
              </div>
            </div>
          </div>
        </div>

        {/* Supply-Demand 4-Quadrant Signal */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs text-stone-500">{t(lang, 'supplyDemand')}</div>
              <h2 className="text-base font-bold font-display text-stone-900 mt-1">
                {lang === 'te' ? dataLab.supplyDemand.labelTe : dataLab.supplyDemand.labelEn}
              </h2>
            </div>
            <Compass className="w-5 h-5 text-[#0F5132] shrink-0" />
          </div>
          <p className="text-sm text-stone-600 leading-relaxed">
            {lang === 'te' ? dataLab.supplyDemand.summaryTe : dataLab.supplyDemand.summaryEn}
          </p>
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-stone-100 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-stone-500">30D Price Δ</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  dataLab.supplyDemand.priceDelta30dPct >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {dataLab.supplyDemand.priceDelta30dPct >= 0 ? '+' : ''}
                {dataLab.supplyDemand.priceDelta30dPct}%
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-stone-500">30D Arrivals Δ</span>
              <span className="font-mono font-semibold tabular-nums text-stone-800">
                {dataLab.supplyDemand.arrivalsDelta30dPct >= 0 ? '+' : ''}
                {dataLab.supplyDemand.arrivalsDelta30dPct}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Live Open-Meteo Weather Strip */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold font-display text-stone-900">
              {t(lang, 'weatherStrip')}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              {district.name}, {stateName} ({district.lat.toFixed(2)}°N, {district.lon.toFixed(2)}°E) · Source: OPEN_METEO_LIVE
              {liveWeather?.displayTimeIst ? ` · Updated ${liveWeather.displayTimeIst}` : ''}
              {liveWeather?.stale ? ' · Cached Fallback' : ''}
            </p>
          </div>
          {liveWeather && (
            <div className="flex flex-wrap items-center gap-3.5 text-xs font-mono tabular-nums text-stone-700">
              <span className="font-semibold text-base text-stone-900">{liveWeather.current.tempC}°C</span>
              <span className="inline-flex items-center gap-1" title="Relative Humidity">
                <Droplets className="w-3.5 h-3.5 text-sky-700" />
                {liveWeather.current.humidityPct}%
              </span>
              <span className="inline-flex items-center gap-1" title="Wind Speed & Direction">
                <Wind className="w-3.5 h-3.5 text-stone-500" />
                {liveWeather.current.windKmh} km/h
                {liveWeather.current.windDirectionCompass ? ` ${liveWeather.current.windDirectionCompass}` : ''}
              </span>
              <span className="inline-flex items-center gap-1" title="Current Precipitation">
                <CloudRain className="w-3.5 h-3.5 text-emerald-700" />
                {liveWeather.current.precipitationMm} mm
              </span>
              {liveWeather.current.cloudCoverPct !== null && liveWeather.current.cloudCoverPct !== undefined && (
                <span className="text-stone-600" title="Cloud Cover">
                  Cloud {liveWeather.current.cloudCoverPct}%
                </span>
              )}
              {liveWeather.current.soilMoisture0to1 !== null && liveWeather.current.soilMoisture0to1 !== undefined && (
                <span className="text-emerald-800" title="Topsoil Moisture 0-1 cm">
                  Soil {liveWeather.current.soilMoisture0to1} m³/m³
                </span>
              )}
            </div>
          )}
        </div>

        {liveWeather?.warning && (
          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
            {liveWeather.warning}
          </div>
        )}

        {weatherLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="h-24 rounded-lg bg-stone-100 animate-pulse" />
            ))}
          </div>
        ) : liveWeather ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {liveWeather.daily.map((day) => (
                <div
                  key={day.date}
                  className="rounded-lg bg-[#F6F8F6] border border-stone-200/80 p-3 flex flex-col justify-between gap-1.5"
                >
                  <div className="text-[11px] font-mono text-stone-500">{day.date.slice(5)}</div>
                  <div className="text-xs font-medium text-stone-800 truncate">
                    {weatherCodeToLabel(day.weatherCode, lang)}
                  </div>
                  <div className="text-xs font-mono tabular-nums font-semibold text-stone-900">
                    {day.tempMaxC}° / <span className="text-stone-500">{day.tempMinC}°</span>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-emerald-800">
                    {day.rainfallMm} mm · {day.rainProbPct}%
                  </div>
                </div>
              ))}
            </div>

            {liveWeather.agriAdvisory && (
              <div className="rounded-lg bg-stone-50 border border-stone-200/90 p-3.5 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-stone-900">
                    {lang === 'te' ? 'వ్యవసాయ వాతావరణ సూచన' : 'Agricultural Weather Risk & Harvest Outlook'}
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                    <span className="text-emerald-800 font-semibold">
                      Harvest: {liveWeather.agriAdvisory.harvestWindowSuitability}
                    </span>
                    <span className="text-amber-800">
                      Heat: {liveWeather.agriAdvisory.heatStressLevel}
                    </span>
                    <span className="text-sky-800">
                      Fungal: {liveWeather.agriAdvisory.humidityFungalRisk}
                    </span>
                    <span className="text-stone-700">
                      7D Rain: {liveWeather.agriAdvisory.rainfall7dTotalMm} mm
                    </span>
                  </div>
                </div>
                <p className="text-stone-700 leading-relaxed">
                  {liveWeather.agriAdvisory.cropAlerts[0] || liveWeather.agriAdvisory.summary}
                </p>
                <p className="text-[10px] text-stone-500">
                  {liveWeather.agriAdvisory.disclaimer}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="text-xs text-stone-500 py-3">
            Live Open-Meteo weather temporarily unavailable.
          </div>
        )}
      </div>

      {/* Gemini Executive Market Brief + Price Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold font-display text-stone-900">
                {t(lang, 'executiveBrief')}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                {lang === 'te'
                  ? 'ప్రస్తుత 5 ఏళ్ల డేటా, ఫోర్‌కాస్ట్ & ఓపెన్-మెటియో వాతావరణం ఆధారంగా'
                  : 'Grounded in active 5-year analytics, Damped Holt forecast & live weather'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {briefText && (
                <button
                  type="button"
                  onClick={handleToggleSpeak}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  {isSpeaking ? t(lang, 'stopReading') : t(lang, 'readAloud')}
                </button>
              )}
              <button
                type="button"
                onClick={handleGenerateBrief}
                disabled={briefLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {briefLoading
                  ? lang === 'te'
                    ? 'రూపొందిస్తోంది...'
                    : 'Generating...'
                  : t(lang, 'generateBrief')}
              </button>
            </div>
          </div>

          {briefError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {briefError}
            </div>
          )}

          {briefText ? (
            <div className="text-sm text-stone-700 leading-relaxed whitespace-pre-wrap bg-[#F6F8F6] rounded-lg p-4 border border-stone-200/80">
              {briefText}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-stone-300 p-5 text-sm text-stone-500 flex items-center justify-between gap-4">
              <span>
                {lang === 'te'
                  ? `${mandi}లో ${commodity.teluguName} కోసం తెలుగులో జెమిని మార్కెట్ నివేదికను పొందండి.`
                  : `Generate a bilingual executive summary for ${commodity.name} at ${mandi} with actionable sell/store insights.`}
              </span>
              <TrendingUp className="w-5 h-5 text-emerald-700 shrink-0" />
            </div>
          )}
        </div>

        {/* Price Alerts (Firestore persisted) */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold font-display text-stone-900">
                {t(lang, 'priceAlerts')}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                {lang === 'te' ? 'ఫైర్‌స్టోర్‌లో సేవ్ చేయబడిన ధర అలర్ట్‌లు' : 'Saved to your account · evaluated against live price'}
              </p>
            </div>
            <Bell className="w-4 h-4 text-amber-700" />
          </div>

          <form onSubmit={handleAlertSubmit} className="grid grid-cols-12 gap-2">
            <select
              value={alertDirection}
              onChange={(e) => setAlertDirection(e.target.value as 'above' | 'below')}
              className="col-span-4 rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-800 focus:outline-none focus:border-[#0F5132]"
            >
              <option value="above">{lang === 'te' ? 'కంటే ఎక్కువ' : 'Above ≥'}</option>
              <option value="below">{lang === 'te' ? 'కంటే తక్కువ' : 'Below ≤'}</option>
            </select>
            <input
              type="number"
              min={100}
              max={500000}
              value={alertPrice}
              onChange={(e) => setAlertPrice(e.target.value)}
              placeholder="₹/q"
              className="col-span-4 rounded-lg border border-stone-300 px-2.5 py-2 text-xs font-mono tabular-nums text-stone-900 focus:outline-none focus:border-[#0F5132]"
            />
            <button
              type="submit"
              disabled={alertSaving}
              className="col-span-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold px-3 py-2 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {isSignedIn ? (alertSaving ? '...' : t(lang, 'addAlert')) : t(lang, 'signIn')}
            </button>
          </form>

          {!isSignedIn ? (
            <div className="text-xs text-stone-500 py-3 border-t border-stone-100">
              {lang === 'te'
                ? 'ధర హెచ్చరికలను సేవ్ చేయడానికి గూగుల్‌తో లాగిన్ అవ్వండి.'
                : 'Sign in with Google to save price alerts across sessions.'}
            </div>
          ) : alerts.length === 0 ? (
            <div className="text-xs text-stone-500 py-3 border-t border-stone-100">
              {lang === 'te' ? 'ఇంకా ధర హెచ్చరికలు లేవు.' : 'No price alerts configured yet.'}
            </div>
          ) : (
            <div className="divide-y divide-stone-100 max-h-48 overflow-y-auto">
              {alerts.map((al) => {
                const isActiveHere = al.mandi === mandi && al.commodityId === commodity.id;
                const hit =
                  isActiveHere &&
                  latestRow &&
                  ((al.direction === 'above' && latestRow.modalPrice >= al.targetPriceRsQ) ||
                    (al.direction === 'below' && latestRow.modalPrice <= al.targetPriceRsQ));

                return (
                  <div key={al.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-stone-900 truncate">
                        {al.mandi} · <span className="font-mono tabular-nums">
                          {al.direction === 'above' ? '≥' : '≤'} ₹{al.targetPriceRsQ.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-500">
                        {al.commodityId.replace('_', ' ')} · {al.status === 'dismissed' ? 'Dismissed' : hit ? 'Target Reached' : 'Watching'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {al.status !== 'dismissed' && (
                        <button
                          type="button"
                          onClick={() => onDismissAlert(al.id)}
                          className="px-2 py-1 rounded border border-stone-200 text-[11px] text-stone-600 hover:bg-stone-50 cursor-pointer"
                        >
                          Dismiss
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteAlert(al.id)}
                        aria-label="Delete alert"
                        className="p-1 text-stone-400 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
