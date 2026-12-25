import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  ArrowDownUp,
  Download,
  FileJson,
  Filter,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  CommodityCategory,
  MONTH_LABELS_EN,
  MONTH_LABELS_TE,
  SeasonType,
  StateName,
} from '../data/masterData';
import { Lang } from '../data/i18n';
import {
  BiExecutiveSummary,
  BiSlicerFilters,
  BiYardFactRow,
  buildBiSnapshotCsv,
  buildLiveVarianceRows,
  buildPowerBiStarSchemaJson,
  computeArbitrageWaterfall,
  computeBiExecutiveSummary,
} from '../lib/biAnalytics';
import {
  AgmarknetSyncResponse,
  fetchAgmarknetSync,
  fetchProcurementCommodities,
  fetchProcurementDistricts,
} from '../lib/liveApi';
import type {
  CommodityProcurementSummary,
  DistrictProcurementSummary,
} from '../lib/procurementTypes';

interface BiStudioSectionProps {
  lang: Lang;
  onAskCopilot: (prompt: string, biSummary: BiExecutiveSummary) => void;
  onDrillToMandi: (state: StateName, district: string, mandi: string, commodityId: string) => void;
}

const CATEGORIES: ('ALL' | CommodityCategory)[] = [
  'ALL',
  'Spice',
  'Vegetable',
  'Cereal',
  'Pulse',
  'Fiber',
  'Oilseed',
  'Fruit',
  'Sweetener',
];

const YEARS: ('ALL' | number)[] = ['ALL', 2021, 2022, 2023, 2024, 2025, 2026];

type SortKey = 'turnoverLakhs' | 'modalPrice' | 'arrivalsTonnes' | 'change7dPct' | 'yoyPct' | 'cagr5yPct';

// Mini crisp inline SVG sparkline for PowerBI drill-down table
const MiniSparkline: React.FC<{ data: number[]; positive: boolean }> = ({ data, positive }) => {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = Math.max(1, max - min);
  const width = 68;
  const height = 22;
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - ((v - min) / range) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={width} height={height} className="inline-block overflow-visible">
      <polyline
        fill="none"
        stroke={positive ? '#0F5132' : '#BE123C'}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
};

// Custom PowerBI Treemap Tile Renderer
interface TreemapTileProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  name?: string;
  size?: number;
  momentum7dPct?: number;
  state?: StateName;
  selectedDistrict: string | null;
  onSelectDistrict: (name: string) => void;
}

const DistrictTreemapTile: React.FC<TreemapTileProps> = ({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  name = '',
  size = 0,
  momentum7dPct = 0,
  state,
  selectedDistrict,
  onSelectDistrict,
}) => {
  if (width < 4 || height < 4) return null;
  const isSelected = selectedDistrict === name;
  const fill =
    momentum7dPct >= 1.2
      ? '#0F5132'
      : momentum7dPct >= 0
      ? '#1F6F4A'
      : momentum7dPct > -1.2
      ? '#B45309'
      : '#9F1239';

  return (
    <g
      onClick={() => name && onSelectDistrict(name)}
      style={{ cursor: 'pointer' }}
    >
      <rect
        x={x + 1}
        y={y + 1}
        width={Math.max(0, width - 2)}
        height={Math.max(0, height - 2)}
        rx={6}
        fill={fill}
        fillOpacity={isSelected ? 1 : 0.88}
        stroke={isSelected ? '#FDE047' : '#FFFFFF'}
        strokeWidth={isSelected ? 2.5 : 1.5}
      />
      {width > 62 && height > 34 && (
        <>
          <text
            x={x + 8}
            y={y + 18}
            fill="#FFFFFF"
            fontSize={11}
            fontWeight={600}
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            {name.length > 13 && width < 105 ? `${name.slice(0, 11)}…` : name}
          </text>
          <text
            x={x + 8}
            y={y + 33}
            fill="#E7E5E4"
            fontSize={10}
            fontFamily="JetBrains Mono, monospace"
          >
            ₹{(size / 100).toFixed(1)}Cr · {momentum7dPct >= 0 ? '+' : ''}
            {momentum7dPct}%
          </text>
          {height > 50 && state && (
            <text
              x={x + 8}
              y={y + 47}
              fill="#D6D3D1"
              fontSize={9}
              fontFamily="DM Sans, sans-serif"
            >
              {state === 'Andhra Pradesh' ? 'AP' : 'TS'}
            </text>
          )}
        </>
      )}
    </g>
  );
};

function heatmapCellClass(idxVal: number): string {
  if (idxVal >= 112) return 'bg-[#0F5132] text-white font-semibold';
  if (idxVal >= 105) return 'bg-emerald-700/80 text-white';
  if (idxVal >= 101) return 'bg-emerald-100 text-emerald-950';
  if (idxVal >= 96) return 'bg-stone-100 text-stone-700';
  if (idxVal >= 90) return 'bg-amber-100 text-amber-950';
  return 'bg-amber-300/80 text-stone-950 font-semibold';
}

export const BiStudioSection: React.FC<BiStudioSectionProps> = ({
  lang,
  onAskCopilot,
  onDrillToMandi,
}) => {
  const [filters, setFilters] = useState<BiSlicerFilters>({
    state: 'ALL',
    season: 'ALL',
    category: 'ALL',
    year: 'ALL',
    selectedCommodityId: null,
    selectedDistrict: null,
  });

  const [tableSearch, setTableSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('turnoverLakhs');
  const [sortDesc, setSortDesc] = useState(true);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [procurementDistricts, setProcurementDistricts] = useState<DistrictProcurementSummary[]>([]);
  const [procurementCommodities, setProcurementCommodities] = useState<CommodityProcurementSummary[]>([]);
  const [agmarknetSync, setAgmarknetSync] = useState<AgmarknetSyncResponse | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);

  const summary = useMemo(() => computeBiExecutiveSummary(filters), [filters]);
  const waterfall = useMemo(
    () => computeArbitrageWaterfall(summary.factRows, filters.selectedCommodityId),
    [summary.factRows, filters.selectedCommodityId]
  );
  const liveVarianceRows = useMemo(
    () =>
      buildLiveVarianceRows(
        summary.factRows,
        agmarknetSync?.stateSampleRecords || agmarknetSync?.matchedRecords || [],
        Boolean(agmarknetSync?.stale || agmarknetSync?.fallbackUsed)
      ),
    [summary.factRows, agmarknetSync]
  );

  useEffect(() => {
    let active = true;
    setLiveLoading(true);
    const targetState: StateName =
      filters.state === 'Telangana' ? 'Telangana' : 'Andhra Pradesh';

    Promise.allSettled([
      fetchProcurementDistricts(),
      fetchProcurementCommodities(),
      fetchAgmarknetSync(targetState, '', ''),
    ])
      .then(([distRes, commRes, agmRes]) => {
        if (!active) return;
        if (distRes.status === 'fulfilled') setProcurementDistricts(distRes.value.districts || []);
        if (commRes.status === 'fulfilled') setProcurementCommodities(commRes.value.commodities || []);
        if (agmRes.status === 'fulfilled') setAgmarknetSync(agmRes.value);
      })
      .finally(() => {
        if (active) setLiveLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters.state]);

  const hasActiveFilter =
    filters.state !== 'ALL' ||
    filters.season !== 'ALL' ||
    filters.category !== 'ALL' ||
    filters.year !== 'ALL' ||
    filters.selectedCommodityId !== null ||
    filters.selectedDistrict !== null;

  const resetFilters = () =>
    setFilters({
      state: 'ALL',
      season: 'ALL',
      category: 'ALL',
      year: 'ALL',
      selectedCommodityId: null,
      selectedDistrict: null,
    });

  const toggleCommodityFilter = (cid: string) => {
    setFilters((prev) => ({
      ...prev,
      selectedCommodityId: prev.selectedCommodityId === cid ? null : cid,
    }));
  };

  const toggleDistrictFilter = (dName: string) => {
    setFilters((prev) => ({
      ...prev,
      selectedDistrict: prev.selectedDistrict === dName ? null : dName,
    }));
  };

  const sortedFactRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const list = q
      ? summary.factRows.filter((r) =>
          `${r.state} ${r.district} ${r.mandi} ${r.commodityName} ${r.teluguCommodity} ${r.category}`
            .toLowerCase()
            .includes(q)
        )
      : summary.factRows;

    return [...list].sort((a: BiYardFactRow, b: BiYardFactRow) => {
      const diff = a[sortBy] - b[sortBy];
      return sortDesc ? -diff : diff;
    });
  }, [summary.factRows, tableSearch, sortBy, sortDesc]);

  const handleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDesc((d) => !d);
    } else {
      setSortBy(key);
      setSortDesc(true);
    }
  };

  const handleExportBiCsv = () => {
    const csv = buildBiSnapshotCsv(sortedFactRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agrimarket_powerbi_snapshot_${filters.state.toLowerCase().replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportMsg(`Exported ${sortedFactRows.length} BI fact rows to CSV.`);
    setTimeout(() => setExportMsg(null), 4000);
  };

  const handleExportStarSchema = () => {
    const json = buildPowerBiStarSchemaJson(summary, procurementDistricts, procurementCommodities);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agrimarket_powerbi_star_schema_${filters.state.toLowerCase().replace(/\s+/g, '_')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportMsg('Exported Power BI Star-Schema JSON (DimDistrict, DimCommodity, FactMarketPrices, FactProcurement).');
    setTimeout(() => setExportMsg(null), 4000);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const monthLabels = lang === 'te' ? MONTH_LABELS_TE : MONTH_LABELS_EN;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* PowerBI Studio Header + Action Bar */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-amber-800">
              {lang === 'te'
                ? 'ఆంధ్రప్రదేశ్ & తెలంగాణ క్రాస్-ఫిల్టర్ అనలిటిక్స్ క్యూబ్ · 49 యార్డులు × 14 పంటలు'
                : 'Cross-Filtering OLAP Cube · 22 Districts · 49 Yards · 14 Commodities'}
            </div>
            <h1 className="text-xl md:text-2xl font-bold font-display text-stone-900">
              {lang === 'te' ? 'అల్ట్రా PowerBI అగ్రిమార్కెట్ అనలిటిక్స్ స్టూడియో' : 'Ultra PowerBI Market Intelligence Studio'}
            </h1>
            <p className="text-xs text-stone-500 max-w-2xl">
              {lang === 'te'
                ? 'ఏదైనా పంట బార్ లేదా జిల్లా ట్రీమ్యాప్‌పై క్లిక్ చేసి మొత్తం డాష్‌బోర్డ్‌ను తక్షణమే క్రాస్-ఫిల్టర్ చేయండి (REF 5Y బేస్‌లైన్ ఆధారితం).'
                : 'Click any state slicer, arbitrage bar, heatmap row, or district treemap tile to cross-filter every visual instantaneously. Derived from deterministic REF 5Y baseline series.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onAskCopilot(
                  lang === 'te'
                    ? `ప్రస్తుత PowerBI ఫిల్టర్ (${filters.state}, సీజన్ ${filters.season}, వర్గం ${filters.category}) కోసం మొత్తం టర్నోవర్ ₹${summary.totalTurnoverCrores} కోట్లు, సగటు 5Y CAGR ${summary.avgCagrPct}% మరియు అత్యధిక ఆర్బిట్రేజ్ (${summary.topArbitrage?.commodityName || 'N/A'} ₹${summary.topArbitrage?.spreadRsQ || 0}/q) ఆధారంగా కీలక వ్యాపార వ్యూహాన్ని వివరించండి.`
                    : `Give an executive PowerBI briefing on my current filtered AP/TS view (State: ${filters.state}, Season: ${filters.season}, Category: ${filters.category}, District: ${filters.selectedDistrict || 'All'}, Commodity: ${filters.selectedCommodityId || 'All'}). Daily turnover is ₹${summary.totalTurnoverCrores} Cr across ${summary.totalFilteredYards} yards, avg 5Y CAGR ${summary.avgCagrPct}%, top arbitrage is ${summary.topArbitrage?.commodityName || 'N/A'} at ₹${summary.topArbitrage?.spreadRsQ || 0}/q spread between ${summary.topArbitrage?.highMandi || 'high yard'} and ${summary.topArbitrage?.lowMandi || 'low yard'}. Highlight top 3 actionable insights.`,
                  summary
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {lang === 'te' ? 'AI కోపైలట్‌తో విశ్లేషించు' : 'Explain View with AI Copilot'}
            </button>
            <button
              type="button"
              onClick={handleExportBiCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export BI CSV
            </button>
            <button
              type="button"
              onClick={handleExportStarSchema}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5" />
              Star-Schema JSON
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer print:hidden"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
          </div>
        </div>

        {/* Multi-Dimensional PowerBI Slicer Ribbon */}
        <div className="pt-4 border-t border-stone-100 grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs">
          <div className="md:col-span-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-500">
              <Filter className="w-3 h-3" />
              <span>State Slicer</span>
            </div>
            <div className="grid grid-cols-3 p-1 rounded-lg bg-stone-100 border border-stone-200">
              {(['ALL', 'Andhra Pradesh', 'Telangana'] as ('ALL' | StateName)[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, state: st, selectedDistrict: null }))}
                  className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    filters.state === st ? 'bg-white text-[#0F5132] shadow-xs' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {st === 'ALL' ? 'AP + TS' : st === 'Andhra Pradesh' ? 'Andhra' : 'Telangana'}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <span className="text-[11px] font-medium text-stone-500 block">Season Slicer</span>
            <div className="grid grid-cols-4 p-1 rounded-lg bg-stone-100 border border-stone-200">
              {(['ALL', 'Kharif', 'Rabi', 'Horticultural'] as ('ALL' | SeasonType)[]).map((sn) => (
                <button
                  key={sn}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, season: sn, selectedCommodityId: null }))}
                  className={`py-1.5 px-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    filters.season === sn ? 'bg-white text-[#0F5132] shadow-xs' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {sn === 'Horticultural' ? 'Horti' : sn}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <span className="text-[11px] font-medium text-stone-500 block">Category</span>
            <select
              value={filters.category}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  category: e.target.value as 'ALL' | CommodityCategory,
                  selectedCommodityId: null,
                }))
              }
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs font-medium text-stone-800"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'ALL' ? 'All Categories' : cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <span className="text-[11px] font-medium text-stone-500 block">Year Slice</span>
            <select
              value={String(filters.year)}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  year: e.target.value === 'ALL' ? 'ALL' : Number(e.target.value),
                }))
              }
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs font-mono font-medium text-stone-800"
            >
              {YEARS.map((y) => (
                <option key={String(y)} value={String(y)}>
                  {y === 'ALL' ? 'Latest / 5Y' : y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Active Cross-Filter Indicator Bar */}
        {hasActiveFilter && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-stone-600">
              <span className="font-semibold text-stone-800">Active Cross-Filters:</span>
              {filters.state !== 'ALL' && <span>State = {filters.state}</span>}
              {filters.season !== 'ALL' && <span>· Season = {filters.season}</span>}
              {filters.category !== 'ALL' && <span>· Category = {filters.category}</span>}
              {filters.year !== 'ALL' && <span>· Year = {filters.year}</span>}
              {filters.selectedDistrict && (
                <span className="text-emerald-800 font-semibold">· District = {filters.selectedDistrict}</span>
              )}
              {filters.selectedCommodityId && (
                <span className="text-amber-800 font-semibold">
                  · Commodity = {filters.selectedCommodityId.replace('_', ' ')}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset All Slicers
            </button>
          </div>
        )}

        {exportMsg && (
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            {exportMsg}
          </div>
        )}
      </div>

      {/* 6-Measure DAX Executive KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-1">
          <div className="text-[11px] text-stone-500">Est. Daily Turnover</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#0F5132]">
            ₹{summary.totalTurnoverCrores.toLocaleString('en-IN')} Cr
          </div>
          <div className="text-[11px] text-stone-500">{summary.totalFilteredYards} active yards</div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-1">
          <div className="text-[11px] text-stone-500">Volume-Weighted Index</div>
          <div className="text-xl font-bold font-mono tabular-nums text-stone-900">
            ₹{summary.weightedIndexPrice.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-stone-500">₹/quintal composite</div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-1">
          <div className="text-[11px] text-stone-500">Total Daily Arrivals</div>
          <div className="text-xl font-bold font-mono tabular-nums text-stone-900">
            {summary.totalArrivalsTonnes.toLocaleString('en-IN')} t
          </div>
          <div className="text-[11px] text-stone-500">{summary.factRows.length} yard-crop quotes</div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-1">
          <div className="text-[11px] text-stone-500">Top Arbitrage Spread</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-800">
            ₹{(summary.topArbitrage?.spreadRsQ || 0).toLocaleString('en-IN')}/q
          </div>
          <div className="text-[11px] text-stone-500 truncate" title={summary.topArbitrage?.commodityName}>
            {summary.topArbitrage
              ? `${summary.topArbitrage.commodityName} (+${summary.topArbitrage.spreadPct}%)`
              : 'Select ≥2 yards'}
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-1">
          <div className="text-[11px] text-stone-500">Portfolio 5Y CAGR</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-800">
            +{summary.avgCagrPct}%
          </div>
          <div className="text-[11px] text-stone-500">Annualized drift</div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-1">
          <div className="text-[11px] text-stone-500">Portfolio Volatility</div>
          <div className="text-xl font-bold font-mono tabular-nums text-stone-900">
            {summary.avgCvPct}%
          </div>
          <div className="text-[11px] text-stone-500">Avg coefficient of var.</div>
        </div>
      </div>

      {/* Visual Row 1: AP vs Telangana Cross-State Arbitrage + District Turnover Treemap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold font-display text-stone-900">
                Andhra Pradesh vs Telangana Price Arbitrage (₹/q)
              </h2>
              <p className="text-xs text-stone-500">
                Sorted by highest inter-state spread · Click any commodity bar to cross-filter
              </p>
            </div>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summary.crossStateArbitrage.slice(0, 9)}
                margin={{ top: 8, right: 12, left: 4, bottom: 26 }}
                onClick={(state) => {
                  const idx = typeof state?.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1;
                  const clicked = idx >= 0 ? summary.crossStateArbitrage[idx] : null;
                  if (clicked) toggleCommodityFilter(clicked.commodityId);
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: '#57534E' }}
                  angle={-22}
                  textAnchor="end"
                  interval={0}
                />
                <YAxis tick={{ fontSize: 10, fill: '#57534E' }} tickFormatter={(v) => `₹${v}`} width={58} />
                <Tooltip
                  contentStyle={{ borderRadius: '10px', fontSize: '12px' }}
                  formatter={(v, name) => [`₹${Number(v ?? 0).toLocaleString('en-IN')}/q`, String(name ?? '')]}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="apAvgPrice" name="Andhra Pradesh Avg" fill="#0F5132" radius={[4, 4, 0, 0]} cursor="pointer" />
                <Bar dataKey="tsAvgPrice" name="Telangana Avg" fill="#D97706" radius={[4, 4, 0, 0]} cursor="pointer" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold font-display text-stone-900">
                District Daily Turnover &amp; 7D Momentum Treemap
              </h2>
              <p className="text-xs text-stone-500">
                Tile area = Est. Daily Turnover (₹ Cr) · Shade = 7D price momentum · Click a district to cross-filter
              </p>
            </div>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <Treemap
                data={summary.districtTreemap}
                dataKey="size"
                nameKey="name"
                stroke="#FFFFFF"
                isAnimationActive={false}
                content={
                  <DistrictTreemapTile
                    selectedDistrict={filters.selectedDistrict}
                    onSelectDistrict={toggleDistrictFilter}
                  />
                }
              >
                <Tooltip
                  contentStyle={{ borderRadius: '10px', fontSize: '12px' }}
                  formatter={(val) => [`₹${(Number(val ?? 0) / 100).toFixed(2)} Cr daily turnover`, 'District Volume']}
                />
              </Treemap>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Visual Row 2: Risk vs Return Portfolio Quadrant + Multi-Factor Radar Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-5 space-y-3">
          <div>
            <h2 className="text-sm font-bold font-display text-stone-900">
              Risk vs Return Commodity Quadrant (Volatility CV% vs 5Y CAGR%)
            </h2>
            <p className="text-xs text-stone-500">
              Top-left quadrant = High multi-year growth with lower volatility · Bubble size = Daily Arrivals
            </p>
          </div>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 14, right: 20, bottom: 16, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                <XAxis
                  type="number"
                  dataKey="cvPct"
                  name="Volatility (CV%)"
                  unit="%"
                  tick={{ fontSize: 10, fill: '#57534E' }}
                  label={{ value: 'Volatility CV% (Lower is Steadier)', position: 'insideBottom', offset: -8, fontSize: 10, fill: '#78716C' }}
                />
                <YAxis
                  type="number"
                  dataKey="cagrPct"
                  name="5Y CAGR"
                  unit="%"
                  tick={{ fontSize: 10, fill: '#57534E' }}
                  width={48}
                />
                <ZAxis type="number" dataKey="arrivalsTonnes" range={[80, 520]} name="Daily Arrivals (t)" />
                <ReferenceLine x={summary.avgCvPct} stroke="#A8A29E" strokeDasharray="4 4" />
                <ReferenceLine y={summary.avgCagrPct} stroke="#A8A29E" strokeDasharray="4 4" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const p = payload[0].payload as (typeof summary.riskReturnScatter)[number];
                    return (
                      <div className="bg-white border border-stone-200 rounded-lg p-2.5 text-xs shadow-sm space-y-0.5">
                        <div className="font-bold text-stone-900">
                          {p.name} ({p.teluguName})
                        </div>
                        <div className="font-mono text-emerald-800">5Y CAGR: +{p.cagrPct}%</div>
                        <div className="font-mono text-amber-800">Volatility CV: {p.cvPct}%</div>
                        <div className="font-mono text-stone-600">
                          Avg ₹{p.avgPrice.toLocaleString('en-IN')}/q · {p.arrivalsTonnes.toLocaleString('en-IN')}t/day
                        </div>
                      </div>
                    );
                  }}
                />
                <Scatter
                  data={summary.riskReturnScatter}
                  fill="#0F5132"
                  fillOpacity={0.78}
                  onClick={(pt) => {
                    const cid = (pt as { commodityId?: string })?.commodityId;
                    if (cid) toggleCommodityFilter(cid);
                  }}
                  cursor="pointer"
                />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-5 space-y-3">
          <div>
            <h2 className="text-sm font-bold font-display text-stone-900">
              Top-3 Crop Multi-Factor Radar Benchmark
            </h2>
            <p className="text-xs text-stone-500">
              Normalized 0–100 score across Growth, Upside, Stability, Predictability &amp; Liquidity
            </p>
          </div>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={summary.radarData} outerRadius="72%">
                <PolarGrid stroke="#E7E5E4" />
                <PolarAngleAxis dataKey="metric" tick={{ fontSize: 10, fill: '#44403C' }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 9, fill: '#A8A29E' }} />
                <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '11px' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                {summary.radarCommodities.map((rc) => (
                  <Radar
                    key={rc.id}
                    name={rc.name}
                    dataKey={rc.id}
                    stroke={rc.color}
                    fill={rc.color}
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                ))}
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Visual Row 3: 12-Month × 14-Commodity Seasonality Heatmap Matrix */}
      <div className="bg-white border border-stone-200 rounded-xl p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold font-display text-stone-900">
              12-Month Seasonal Price Index Heatmap Matrix (100 = 5Y Average)
            </h2>
            <p className="text-xs text-stone-500">
              Deep emerald cells (≥108) highlight optimal peak selling windows; warm amber (&lt;94) marks harvest arrival troughs · Click any crop row to cross-filter
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-stone-600">
            <span className="px-2 py-0.5 rounded bg-amber-300/80 text-stone-950">&lt;90 Trough</span>
            <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700">100 Avg</span>
            <span className="px-2 py-0.5 rounded bg-[#0F5132] text-white">≥112 Peak</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[11px] border-separate border-spacing-1">
            <thead>
              <tr className="text-stone-500">
                <th className="text-left py-1.5 px-2 font-semibold min-w-[140px]">Commodity</th>
                {monthLabels.map((ml) => (
                  <th key={ml} className="text-center py-1.5 px-1 font-mono font-medium">
                    {ml}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {summary.seasonalityHeatmap.map((row) => {
                const isSelected = filters.selectedCommodityId === row.commodityId;
                return (
                  <tr
                    key={row.commodityId}
                    onClick={() => toggleCommodityFilter(row.commodityId)}
                    className={`cursor-pointer transition-opacity ${
                      filters.selectedCommodityId && !isSelected ? 'opacity-50 hover:opacity-100' : ''
                    }`}
                  >
                    <td
                      className={`py-1.5 px-2 rounded font-medium whitespace-nowrap ${
                        isSelected ? 'bg-emerald-900 text-white' : 'text-stone-900 hover:bg-stone-100'
                      }`}
                    >
                      {lang === 'te' ? `${row.teluguName} (${row.name})` : row.name}
                    </td>
                    {row.months.map((val, mIdx) => (
                      <td
                        key={mIdx}
                        className={`text-center py-1.5 px-1 rounded font-mono tabular-nums ${heatmapCellClass(val)}`}
                      >
                        {val}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Visual Row 3B: Arbitrage Waterfall + Live AGMARKNET Variance + APMARKFED Procurement Overlay */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Feature 3: Arbitrage Margin Waterfall */}
        <div className="bg-white border border-stone-200 rounded-xl p-5 md:p-6 space-y-3">
          <div>
            <h2 className="text-sm font-bold font-display text-stone-900">
              Arbitrage Profit Waterfall ({waterfall?.commodityName || 'N/A'})
            </h2>
            <p className="text-xs text-stone-500">
              {waterfall
                ? `${waterfall.sourceMandi} → ${waterfall.targetMandi} · Est. Net Margin ₹${waterfall.netMarginRsQ}/q`
                : 'Select a commodity with multiple yards to inspect spread & logistics waterfall'}
            </p>
          </div>
          <div className="h-[240px]">
            {waterfall ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={waterfall.steps} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                  <XAxis dataKey="step" tick={{ fontSize: 11, fill: '#57534E' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#78716C' }} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip
                    formatter={(val, name) =>
                      name === 'base'
                        ? [null, '']
                        : [`₹${Number(val ?? 0).toLocaleString('en-IN')}/q`, 'Step Value']
                    }
                  />
                  <Bar dataKey="base" stackId="wf" fill="transparent" isAnimationActive={false} />
                  <Bar dataKey="delta" stackId="wf" radius={[4, 4, 0, 0]}>
                    {waterfall.steps.map((s) => (
                      <Cell key={s.step} fill={s.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-stone-400">
                No multi-yard arbitrage spread in current filter.
              </div>
            )}
          </div>
        </div>

        {/* Feature 2: Live AGMARKNET vs REF 5Y Baseline Variance */}
        <div className="bg-white border border-stone-200 rounded-xl p-5 md:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold font-display text-stone-900">
                Live AGMARKNET vs. REF 5Y Variance
              </h2>
              <p className="text-xs text-stone-500">
                Compares official AGMARKNET modal prices against REF 5Y baseline by district &amp; crop
              </p>
            </div>
            {agmarknetSync && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                  agmarknetSync.stale || agmarknetSync.fallbackUsed
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                }`}
              >
                {agmarknetSync.stale || agmarknetSync.fallbackUsed
                  ? 'CACHED FIRESTORE FALLBACK · NOT LIVE'
                  : 'LIVE DATA_GOV_AGMARKNET'}
              </span>
            )}
          </div>
          <div className="h-[240px]">
            {liveLoading ? (
              <div className="h-full flex items-center justify-center text-xs text-stone-500">
                Loading live AGMARKNET comparison…
              </div>
            ) : liveVarianceRows.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={liveVarianceRows.slice(0, 6)} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                  <XAxis dataKey="commodity" tick={{ fontSize: 10, fill: '#57534E' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#78716C' }} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="liveModalPrice" name="AGMARKNET ₹/q" fill="#0F5132" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="ref5yModalPrice" name="REF 5Y ₹/q" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-stone-500 text-center px-4">
                Live AGMARKNET records did not match the current slicer subset (or upstream feed is unavailable).
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Feature 1: APMARKFED Official Procurement vs Mandi Price Overlay */}
      <div className="bg-white border border-stone-200 rounded-xl p-5 md:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold font-display text-stone-900">
              APMARKFED Procurement Implied Rate vs. Mandi Modal Price (Top Districts)
            </h2>
            <p className="text-xs text-stone-500">
              Official Season-wise APMARKFED dataset (97 records, 17 districts) compared against REF 5Y district average modal prices
            </p>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[10px] font-mono">
            OFFICIAL APMARKFED + REF 5Y
          </span>
        </div>
        <div className="h-[240px]">
          {procurementDistricts.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={procurementDistricts.slice(0, 8).map((d) => {
                  const mandiMatch = summary.factRows.filter(
                    (f) => f.district.toLowerCase() === d.district.toLowerCase()
                  );
                  const mandiAvg = mandiMatch.length
                    ? Math.round(mandiMatch.reduce((s, x) => s + x.modalPrice, 0) / mandiMatch.length)
                    : 0;
                  const impliedRate = d.qty > 0 ? Math.round(d.amountRs / d.qty) : 0;
                  return {
                    district: d.district,
                    apmarkfedImpliedRs: impliedRate,
                    mandiRefAvgRsQ: mandiAvg,
                  };
                })}
                margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                <XAxis dataKey="district" tick={{ fontSize: 10, fill: '#57534E' }} />
                <YAxis tick={{ fontSize: 10, fill: '#78716C' }} tickFormatter={(v) => `₹${v}`} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="apmarkfedImpliedRs" name="APMARKFED Implied ₹/unit" fill="#B45309" radius={[4, 4, 0, 0]} />
                <Bar dataKey="mandiRefAvgRsQ" name="Mandi REF 5Y Avg ₹/q" fill="#0F5132" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-stone-500">
              Loading APMARKFED district procurement overlay…
            </div>
          )}
        </div>
      </div>

      {/* Visual Row 4: Interactive Yard Drill-Down Table with Sparklines */}
      <div className="bg-white border border-stone-200 rounded-xl p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold font-display text-stone-900">
              Interactive Yard &amp; Commodity Drill-Down Matrix ({sortedFactRows.length} rows)
            </h2>
            <p className="text-xs text-stone-500">
              Click column headers to sort · Click &ldquo;Inspect Yard&rdquo; to load that exact yard into the Forecasting Desk
            </p>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="Search yard, district, crop..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 text-xs w-56"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-white border-b border-stone-200 text-stone-500 z-10">
              <tr>
                <th className="py-2.5 text-left font-medium">Mandi Yard / District</th>
                <th className="py-2.5 text-left font-medium">Commodity</th>
                <th className="py-2.5 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort('modalPrice')}
                    className="inline-flex items-center gap-1 hover:text-stone-900 cursor-pointer"
                  >
                    Modal ₹/q <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort('arrivalsTonnes')}
                    className="inline-flex items-center gap-1 hover:text-stone-900 cursor-pointer"
                  >
                    Arrivals (t) <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort('turnoverLakhs')}
                    className="inline-flex items-center gap-1 hover:text-stone-900 cursor-pointer"
                  >
                    Turnover (₹L) <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort('change7dPct')}
                    className="inline-flex items-center gap-1 hover:text-stone-900 cursor-pointer"
                  >
                    7D Δ <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort('yoyPct')}
                    className="inline-flex items-center gap-1 hover:text-stone-900 cursor-pointer"
                  >
                    YoY Δ <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort('cagr5yPct')}
                    className="inline-flex items-center gap-1 hover:text-stone-900 cursor-pointer"
                  >
                    5Y CAGR <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-center font-medium">10D Trend</th>
                <th className="py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {sortedFactRows.slice(0, 60).map((r) => (
                <tr key={`${r.district}-${r.mandi}-${r.commodityId}`} className="hover:bg-stone-50">
                  <td className="py-2.5">
                    <div className="font-semibold text-stone-900">{r.mandi}</div>
                    <div className="text-[11px] text-stone-500">
                      {lang === 'te' ? r.teluguDistrict : r.district} · {r.state === 'Andhra Pradesh' ? 'AP' : 'TS'}
                    </div>
                  </td>
                  <td className="py-2.5">
                    <div className="font-medium text-stone-800">{r.commodityName}</div>
                    <div className="text-[11px] text-stone-500">{r.season} · {r.category}</div>
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-stone-900">
                    ₹{r.modalPrice.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-stone-700">{r.arrivalsTonnes}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-900">
                    ₹{r.turnoverLakhs.toLocaleString('en-IN')}
                  </td>
                  <td
                    className={`py-2.5 text-right font-mono tabular-nums font-semibold ${
                      r.change7dPct >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {r.change7dPct >= 0 ? '+' : ''}
                    {r.change7dPct}%
                  </td>
                  <td
                    className={`py-2.5 text-right font-mono tabular-nums font-semibold ${
                      r.yoyPct >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {r.yoyPct >= 0 ? '+' : ''}
                    {r.yoyPct}%
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-stone-800">+{r.cagr5yPct}%</td>
                  <td className="py-2.5 text-center">
                    <MiniSparkline data={r.sparkline} positive={r.change7dPct >= 0} />
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onDrillToMandi(r.state, r.district, r.mandi, r.commodityId)}
                      className="px-2.5 py-1 rounded-md border border-stone-300 hover:border-[#0F5132] hover:text-[#0F5132] text-[11px] font-semibold text-stone-700 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Inspect Yard
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
};
