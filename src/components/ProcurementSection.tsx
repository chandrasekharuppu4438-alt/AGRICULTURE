import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowUpDown,
  BarChart3,
  Building2,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Info,
  Landmark,
  Layers,
  MapPin,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  Wheat,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Lang } from '../data/i18n';
import {
  fetchProcurementCommodities,
  fetchProcurementDistricts,
  fetchProcurementMandals,
  fetchProcurementOverview,
  fetchProcurementRbks,
  fetchProcurementSeasonal,
  getProcurementReportDownloadUrl,
} from '../lib/liveApi';
import type {
  ProcurementCommoditiesResponse,
  ProcurementDistrictsResponse,
  ProcurementMandalsResponse,
  ProcurementOverviewResponse,
  ProcurementRbksResponse,
  ProcurementSeasonalResponse,
} from '../lib/procurementTypes';
import type { WorkspaceRole } from './BuyerMarketplacePanel';
import { ProcurementAdminPanel } from './ProcurementAdminPanel';

export type ProcurementSubView =
  | 'overview'
  | 'seasonal'
  | 'districts'
  | 'rbks'
  | 'mandals'
  | 'commodities'
  | 'admin';

interface ProcurementSectionProps {
  lang: Lang;
  workspaceRole: WorkspaceRole;
  onAskAiPrompt: (prompt: string) => void;
}

const CHART_COLORS = [
  '#0F5132',
  '#198754',
  '#2E7D32',
  '#43A047',
  '#0D9488',
  '#B45309',
  '#D97706',
  '#475569',
  '#64748B',
  '#15803D',
  '#047857',
  '#65A30D',
  '#0284C7',
];

function formatInrCrores(amountRs: number): string {
  if (!Number.isFinite(amountRs)) return '₹0';
  if (amountRs >= 1e7) {
    return `₹${(amountRs / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 2 })} Cr`;
  }
  if (amountRs >= 1e5) {
    return `₹${(amountRs / 1e5).toLocaleString('en-IN', { maximumFractionDigits: 2 })} L`;
  }
  return `₹${Math.round(amountRs).toLocaleString('en-IN')}`;
}

function formatQty(qty: number): string {
  return qty.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export const ProcurementSection: React.FC<ProcurementSectionProps> = ({
  lang,
  workspaceRole,
  onAskAiPrompt,
}) => {
  const [subView, setSubView] = useState<ProcurementSubView>('overview');
  const [dataVersion, setDataVersion] = useState(0);

  // View A: Overview
  const [overview, setOverview] = useState<ProcurementOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewErr, setOverviewErr] = useState<string | null>(null);

  // View B: Season-wise
  const [seasonal, setSeasonal] = useState<ProcurementSeasonalResponse | null>(null);
  const [seasonalLoading, setSeasonalLoading] = useState(false);
  const [seasonDistrict, setSeasonDistrict] = useState('');
  const [seasonCommodity, setSeasonCommodity] = useState('');

  // View C: District-wise
  const [districtsData, setDistrictsData] = useState<ProcurementDistrictsResponse | null>(null);
  const [districtsLoading, setDistrictsLoading] = useState(false);
  const [districtSearch, setDistrictSearch] = useState('');
  const [districtSeason, setDistrictSeason] = useState('');
  const [districtCommodity, setDistrictCommodity] = useState('');
  const [expandedDistrict, setExpandedDistrict] = useState<string | null>(null);

  // View D: RBK-wise
  const [rbksData, setRbksData] = useState<ProcurementRbksResponse | null>(null);
  const [rbksLoading, setRbksLoading] = useState(false);
  const [rbkDistrict, setRbkDistrict] = useState('');
  const [rbkMandal, setRbkMandal] = useState('');
  const [rbkSeason, setRbkSeason] = useState('');
  const [rbkSearch, setRbkSearch] = useState('');
  const [rbkSortBy, setRbkSortBy] = useState('qty');
  const [rbkSortDir, setRbkSortDir] = useState<'asc' | 'desc'>('desc');
  const [rbkPage, setRbkPage] = useState(1);
  const [rbkPageSize, setRbkPageSize] = useState(25);
  const [rbkChartMetric, setRbkChartMetric] = useState<'qty' | 'farmers'>('farmers');

  // View E: Mandal-wise
  const [mandalsData, setMandalsData] = useState<ProcurementMandalsResponse | null>(null);
  const [mandalsLoading, setMandalsLoading] = useState(false);
  const [mandalDistrict, setMandalDistrict] = useState('');
  const [mandalSeason, setMandalSeason] = useState('');
  const [mandalSearch, setMandalSearch] = useState('');

  // View F: Commodity-wise
  const [commoditiesData, setCommoditiesData] = useState<ProcurementCommoditiesResponse | null>(null);
  const [commoditiesLoading, setCommoditiesLoading] = useState(false);
  const [commDistrict, setCommDistrict] = useState('');
  const [commSeason, setCommSeason] = useState('');
  const [selectedCommodityDetail, setSelectedCommodityDetail] = useState<string>('');

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewErr(null);
    try {
      const data = await fetchProcurementOverview();
      setOverview(data);
    } catch (err) {
      setOverviewErr(err instanceof Error ? err.message : 'Unable to load APMARKFED overview.');
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, dataVersion]);

  useEffect(() => {
    if (subView !== 'seasonal') return;
    let active = true;
    setSeasonalLoading(true);
    fetchProcurementSeasonal({
      district: seasonDistrict || undefined,
      commodity: seasonCommodity || undefined,
    })
      .then((res) => {
        if (active) setSeasonal(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSeasonalLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subView, seasonDistrict, seasonCommodity, dataVersion]);

  useEffect(() => {
    if (subView !== 'districts') return;
    let active = true;
    setDistrictsLoading(true);
    fetchProcurementDistricts({
      search: districtSearch || undefined,
      season: districtSeason || undefined,
      commodity: districtCommodity || undefined,
    })
      .then((res) => {
        if (active) setDistrictsData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setDistrictsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subView, districtSearch, districtSeason, districtCommodity, dataVersion]);

  useEffect(() => {
    if (subView !== 'rbks') return;
    let active = true;
    setRbksLoading(true);
    fetchProcurementRbks({
      district: rbkDistrict || undefined,
      mandal: rbkMandal || undefined,
      season: rbkSeason || undefined,
      search: rbkSearch || undefined,
      sortBy: rbkSortBy,
      sortDir: rbkSortDir,
      page: rbkPage,
      pageSize: rbkPageSize,
    })
      .then((res) => {
        if (active) setRbksData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setRbksLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subView, rbkDistrict, rbkMandal, rbkSeason, rbkSearch, rbkSortBy, rbkSortDir, rbkPage, rbkPageSize, dataVersion]);

  useEffect(() => {
    if (subView !== 'mandals') return;
    let active = true;
    setMandalsLoading(true);
    fetchProcurementMandals({
      district: mandalDistrict || undefined,
      season: mandalSeason || undefined,
      search: mandalSearch || undefined,
    })
      .then((res) => {
        if (active) setMandalsData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setMandalsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subView, mandalDistrict, mandalSeason, mandalSearch, dataVersion]);

  useEffect(() => {
    if (subView !== 'commodities') return;
    let active = true;
    setCommoditiesLoading(true);
    fetchProcurementCommodities({
      district: commDistrict || undefined,
      season: commSeason || undefined,
    })
      .then((res) => {
        if (active) {
          setCommoditiesData(res);
          if (res.commodities.length > 0 && !res.commodities.some((c) => c.commodity === selectedCommodityDetail)) {
            setSelectedCommodityDetail(res.commodities[0].commodity);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCommoditiesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subView, commDistrict, commSeason, dataVersion, selectedCommodityDetail]);

  const activeCommodityDetailObj = useMemo(() => {
    if (!commoditiesData) return null;
    return (
      commoditiesData.commodities.find((c) => c.commodity === selectedCommodityDetail) ||
      commoditiesData.commodities[0] ||
      null
    );
  }, [commoditiesData, selectedCommodityDetail]);

  const subTabs: { id: ProcurementSubView; labelEn: string; labelTe: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', labelEn: 'Dashboard', labelTe: 'డాష్‌బోర్డ్', icon: Landmark },
    { id: 'seasonal', labelEn: 'Season-wise', labelTe: 'సీజన్ వారీ', icon: CalendarRange },
    { id: 'districts', labelEn: 'District-wise', labelTe: 'జిల్లాల వారీ', icon: MapPin },
    { id: 'rbks', labelEn: 'RBK-wise', labelTe: 'RBK వారీ', icon: Building2 },
    { id: 'mandals', labelEn: 'Mandal-wise', labelTe: 'మండలాల వారీ', icon: Layers },
    { id: 'commodities', labelEn: 'Commodity Analysis', labelTe: 'పంటల విశ్లేషణ', icon: Wheat },
    { id: 'admin', labelEn: 'Data Management (Admin)', labelTe: 'డేటా నిర్వహణ (అడ్మిన్)', icon: Settings2 },
  ];

  const toggleRbkSort = (col: string) => {
    if (rbkSortBy === col) {
      setRbkSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setRbkSortBy(col);
      setRbkSortDir('desc');
    }
    setRbkPage(1);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      {/* Header Bar */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5132]">
            {lang === 'te'
              ? 'ఆంధ్రప్రదేశ్ స్టేట్ కో-ఆపరేటివ్ మార్కెటింగ్ ఫెడరేషన్ (APMARKFED)'
              : 'Andhra Pradesh State Co-operative Marketing Federation (APMARKFED)'}
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-stone-900 mt-0.5">
            {lang === 'te' ? 'APMARKFED సేకరణ & RBK విశ్లేషణ వేదిక' : 'APMARKFED Procurement Intelligence'}
          </h1>
          <p className="text-xs text-stone-500 mt-1 max-w-3xl">
            {lang === 'te'
              ? 'అధికారిక సీజన్-వారీ (2019–20 నుండి 2022) మరియు RBK-వారీ రైతు కొనుగోలు రికార్డుల ఆధారంగా జిల్లా, మండలం, RBK మరియు పంటల విశ్లేషణ.'
              : 'Verified state-wide seasonal (Rabi 2019-20 to Kharif-2022) and village RBK-level procurement records with deduplication, district concentration, and Gemini AI Q&A.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              onAskAiPrompt(
                lang === 'te'
                  ? 'APMARKFED అధికారిక డేటా ప్రకారం అత్యధిక కొనుగోలు జరిగిన జిల్లా ఏది, ఖరీఫ్ vs రబీ పోలిక మరియు టాప్ 5 RBK ల వివరాలు చెప్పండి.'
                  : 'Using the verified APMARKFED procurement datasets, summarize the highest-procurement district, highest-procurement crop, Kharif vs Rabi comparison, and top 5 RBKs by farmer participation.'
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {lang === 'te' ? 'జెమినిని అడగండి' : 'Ask Gemini AI'}
          </button>
          <a
            href={getProcurementReportDownloadUrl({ scope: 'seasonal', format: 'csv' })}
            download
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </a>
          <a
            href={getProcurementReportDownloadUrl({ scope: 'seasonal', format: 'xls' })}
            download
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#0F5132]" />
            Excel
          </a>
        </div>
      </div>

      {/* 7 Sub-View Navigation Strip */}
      <div className="bg-white rounded-2xl border border-stone-200 p-1.5 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {subTabs.map((tab) => {
            const Icon = tab.icon;
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#0F5132] text-white'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'te' ? tab.labelTe : tab.labelEn}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEW A: PROCUREMENT DASHBOARD */}
      {subView === 'overview' && (
        <div className="space-y-6">
          {overviewLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div key={n} className="h-24 rounded-2xl bg-white border border-stone-200 animate-pulse" />
              ))}
            </div>
          ) : overviewErr || !overview ? (
            <div className="bg-white rounded-2xl border border-red-200 p-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-sm text-red-700">
                <AlertCircle className="w-5 h-5" />
                <span>{overviewErr || 'Procurement overview unavailable.'}</span>
              </div>
              <button
                type="button"
                onClick={loadOverview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Retry
              </button>
            </div>
          ) : (
            <>
              {/* State-Wide KPI Strip (Primary Non-Overlapping Scope) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-stone-200 p-5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    {lang === 'te' ? 'మొత్తం రాష్ట్ర కొనుగోలు పరిమాణం' : 'Total State Procurement Qty'}
                  </div>
                  <div className="text-2xl font-bold text-stone-900 font-mono tabular-nums mt-1.5">
                    {formatQty(overview.stateScope.totalQty)}
                  </div>
                  <div className="text-[11px] text-stone-500 mt-1">
                    Source Header: <span className="font-mono text-stone-700">Qty(MTs)</span> · 6 Seasons
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-stone-200 p-5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    {lang === 'te' ? 'మొత్తం కొనుగోలు విలువ (₹)' : 'Total Procurement Amount'}
                  </div>
                  <div className="text-2xl font-bold text-[#0F5132] font-mono tabular-nums mt-1.5">
                    {formatInrCrores(overview.stateScope.totalAmountRs)}
                  </div>
                  <div className="text-[11px] text-stone-500 font-mono tabular-nums mt-1">
                    ₹{Math.round(overview.stateScope.totalAmountRs).toLocaleString('en-IN')}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-stone-200 p-5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    {lang === 'te' ? 'రైతుల భాగస్వామ్యం (సీజన్-వారీ)' : 'Farmer Participations (State)'}
                  </div>
                  <div className="text-2xl font-bold text-stone-900 font-mono tabular-nums mt-1.5">
                    {overview.stateScope.totalFarmerParticipations.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[11px] text-stone-500 mt-1">
                    Cumulative farmer-season entries (not deduplicated IDs)
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-stone-200 p-5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    {lang === 'te' ? 'జిల్లాలు · మండలాలు · RBK లు · పంటలు' : 'Geographic & Crop Coverage'}
                  </div>
                  <div className="text-xl font-bold text-stone-900 font-mono tabular-nums mt-1.5">
                    {overview.stateScope.districtCount} Dist · {overview.rbkScope.mandalCount} Mandals
                  </div>
                  <div className="text-[11px] text-stone-600 font-mono tabular-nums mt-1">
                    {overview.rbkScope.uniqueRbkCount.toLocaleString('en-IN')} Unique RBKs · {overview.stateScope.commodityCount} Commodities
                  </div>
                </div>
              </div>

              {/* Secondary Operational Metadata Strip */}
              <div className="bg-white rounded-2xl border border-stone-200 p-4 grid grid-cols-1 md:grid-cols-4 gap-4 divide-y md:divide-y-0 md:divide-x divide-stone-200 text-xs">
                <div className="pt-2 md:pt-0">
                  <div className="text-stone-500">Dataset Reporting Period</div>
                  <div className="font-semibold text-stone-900 mt-0.5">
                    {overview.stateScope.reportingPeriods[0]} →{' '}
                    {overview.stateScope.reportingPeriods[overview.stateScope.reportingPeriods.length - 1]}
                  </div>
                  <div className="text-[11px] text-stone-500 mt-0.5">
                    RBK Granular Window: {overview.rbkScope.reportingPeriods.join(', ')}
                  </div>
                </div>
                <div className="pt-3 md:pt-0 md:pl-4">
                  <div className="text-stone-500">Top Procuring District &amp; Concentration</div>
                  <div className="font-semibold text-stone-900 mt-0.5">
                    {overview.stateScope.topDistrict?.name} ({overview.stateScope.topDistrict?.sharePct}%)
                  </div>
                  <div className="text-[11px] text-stone-500 font-mono tabular-nums mt-0.5">
                    Top-3 Share: {overview.stateScope.concentrationTop3SharePct}% · HHI: {overview.stateScope.concentrationHhi}
                  </div>
                </div>
                <div className="pt-3 md:pt-0 md:pl-4">
                  <div className="text-stone-500">Top Procured Commodity</div>
                  <div className="font-semibold text-stone-900 mt-0.5">
                    {overview.stateScope.topCommodity?.name} ({overview.stateScope.topCommodity?.sharePct}%)
                  </div>
                  <div className="text-[11px] text-stone-500 font-mono tabular-nums mt-0.5">
                    {overview.stateScope.topCommodity ? formatInrCrores(overview.stateScope.topCommodity.amountRs) : '—'}
                  </div>
                </div>
                <div className="pt-3 md:pt-0 md:pl-4">
                  <div className="text-stone-500">Last Successful Import &amp; Dedup</div>
                  <div className="font-semibold text-stone-900 mt-0.5 truncate">
                    {overview.lastImportAt
                      ? new Date(overview.lastImportAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                      : 'N/A'}
                  </div>
                  <div className="text-[11px] text-emerald-700 font-mono mt-0.5">
                    {overview.stateScope.officialRecordCount + overview.rbkScope.officialRecordCount} Official rows · {overview.totalDuplicatesPrevented} dupes skipped
                  </div>
                </div>
              </div>

              {/* Honest Data Engineering & Source Unit Verification Panel */}
              <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-2 text-xs text-amber-950">
                <div className="font-semibold flex items-center gap-1.5 text-amber-900">
                  <Info className="w-4 h-4 shrink-0" />
                  Aggregation Rules &amp; Source Unit Verification (Strict Data Honesty)
                </div>
                <p className="text-amber-900/90 leading-relaxed">{overview.unitVerificationNote}</p>
                <ul className="list-disc pl-5 space-y-1 text-[11px] text-amber-900/90">
                  {overview.aggregationNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>

              {/* Charts Row 1: District Bar Chart + Season Split */}
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                <div className="xl:col-span-2 bg-white rounded-2xl border border-stone-200 p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="text-sm font-semibold text-stone-900">
                        {lang === 'te' ? 'జిల్లాల వారీ కొనుగోలు పరిమాణం (టాప్ 12)' : 'District-wise Procurement Quantity (Top 12)'}
                      </h2>
                      <p className="text-[11px] text-stone-500">APMARKFED State Season-wise Official Dataset (Source header: Qty MTs)</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubView('districts')}
                      className="text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
                    >
                      Explore All {overview.stateScope.districtCount} →
                    </button>
                  </div>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={overview.districtPreview} margin={{ top: 8, right: 16, left: 8, bottom: 52 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                        <XAxis
                          dataKey="district"
                          angle={-30}
                          textAnchor="end"
                          interval={0}
                          tick={{ fontSize: 11, fill: '#44403C' }}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#57534E' }}
                          tickFormatter={(v: number) => (v >= 100000 ? `${(v / 100000).toFixed(1)}L` : String(v))}
                        />
                        <Tooltip
                          formatter={(val, name) => [
                            String(name) === 'qty'
                              ? `${formatQty(Number(val ?? 0))} (Source MTs)`
                              : Number(val ?? 0).toLocaleString('en-IN'),
                            String(name) === 'qty' ? 'Procurement Qty' : 'Farmers',
                          ]}
                        />
                        <Bar dataKey="qty" name="qty" fill="#0F5132" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Commodity Distribution Pie Chart */}
                <div className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-col">
                  <div className="mb-3">
                    <h2 className="text-sm font-semibold text-stone-900">
                      {lang === 'te' ? 'పంటల వారీ కొనుగోలు వాటా (%)' : 'Commodity Distribution Share'}
                    </h2>
                    <p className="text-[11px] text-stone-500">Top commodities by procurement quantity</p>
                  </div>
                  <div className="h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={overview.commodityShare.slice(0, 7)}
                          dataKey="qty"
                          nameKey="commodity"
                          cx="50%"
                          cy="50%"
                          innerRadius={48}
                          outerRadius={86}
                          paddingAngle={2}
                        >
                          {overview.commodityShare.slice(0, 7).map((entry, idx) => (
                            <Cell key={entry.commodity} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(val) => `${formatQty(Number(val ?? 0))} (Source MTs)`} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-2 space-y-1 text-[11px]">
                    {overview.commodityShare.slice(0, 5).map((c, i) => (
                      <div key={c.commodity} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-stone-700 truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                          />
                          {c.commodity}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-stone-900">{c.sharePct}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Separate RBK Scope Summary Card (explicitly never added to State totals) */}
              <div className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-stone-900">
                    RBK-wise Granular Village Dataset Scope (Tracked Separately — Never Double-Counted)
                  </div>
                  <div className="text-xs text-stone-600">
                    {overview.rbkScope.recordCount.toLocaleString('en-IN')} procurement lot records across{' '}
                    <span className="font-semibold text-stone-900">{overview.rbkScope.districtCount} districts</span>,{' '}
                    <span className="font-semibold text-stone-900">{overview.rbkScope.mandalCount} named mandals</span>{' '}
                    (+{overview.rbkScope.missingMandalRows} unspecified), and{' '}
                    <span className="font-semibold text-stone-900">{overview.rbkScope.uniqueRbkCount.toLocaleString('en-IN')} unique RBKs</span>.
                    Total RBK Qty: <span className="font-mono font-semibold">{formatQty(overview.rbkScope.totalQty)}</span> ·
                    RBK Farmer Participations: <span className="font-mono font-semibold">{overview.rbkScope.totalFarmerParticipations.toLocaleString('en-IN')}</span> ·
                    RBK Amount: <span className="font-mono font-semibold">{formatInrCrores(overview.rbkScope.totalAmountRs)}</span>.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSubView('rbks')}
                  className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0"
                >
                  Open RBK Explorer →
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* VIEW B: SEASON-WISE ANALYSIS */}
      {subView === 'seasonal' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center gap-3">
            <select
              value={seasonDistrict}
              onChange={(e) => setSeasonDistrict(e.target.value)}
              aria-label="Filter season analysis by district"
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-800"
            >
              <option value="">All Districts ({seasonal?.availableDistricts.length ?? 17})</option>
              {seasonal?.availableDistricts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={seasonCommodity}
              onChange={(e) => setSeasonCommodity(e.target.value)}
              aria-label="Filter season analysis by commodity"
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-800"
            >
              <option value="">All Commodities ({seasonal?.availableCommodities.length ?? 13})</option>
              {seasonal?.availableCommodities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            {(seasonDistrict || seasonCommodity) && (
              <button
                type="button"
                onClick={() => {
                  setSeasonDistrict('');
                  setSeasonCommodity('');
                }}
                className="text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>

          {seasonalLoading || !seasonal ? (
            <div className="h-64 rounded-2xl bg-white border border-stone-200 animate-pulse" />
          ) : (
            <>
              {/* Kharif vs Rabi Side-by-Side Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800">Kharif Seasons</span>
                    <span className="text-xs font-mono font-semibold text-emerald-700">{seasonal.kharifSummary.sharePct}% of Qty</span>
                  </div>
                  <div className="text-2xl font-bold text-stone-900 font-mono tabular-nums">
                    {formatQty(seasonal.kharifSummary.qty)} <span className="text-xs font-normal text-stone-500">MTs (header)</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-stone-600 pt-2 border-t border-stone-100">
                    <span>Amount: <strong className="font-mono text-stone-900">{formatInrCrores(seasonal.kharifSummary.amountRs)}</strong></span>
                    <span>Farmers: <strong className="font-mono text-stone-900">{seasonal.kharifSummary.farmers.toLocaleString('en-IN')}</strong></span>
                    <span>Rows: <strong className="font-mono text-stone-900">{seasonal.kharifSummary.records}</strong></span>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-amber-800">Rabi Seasons</span>
                    <span className="text-xs font-mono font-semibold text-amber-700">{seasonal.rabiSummary.sharePct}% of Qty</span>
                  </div>
                  <div className="text-2xl font-bold text-stone-900 font-mono tabular-nums">
                    {formatQty(seasonal.rabiSummary.qty)} <span className="text-xs font-normal text-stone-500">MTs (header)</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-stone-600 pt-2 border-t border-stone-100">
                    <span>Amount: <strong className="font-mono text-stone-900">{formatInrCrores(seasonal.rabiSummary.amountRs)}</strong></span>
                    <span>Farmers: <strong className="font-mono text-stone-900">{seasonal.rabiSummary.farmers.toLocaleString('en-IN')}</strong></span>
                    <span>Rows: <strong className="font-mono text-stone-900">{seasonal.rabiSummary.records}</strong></span>
                  </div>
                </div>
              </div>

              {/* Season-wise Comparison & Farmer Participation Charts */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-stone-200 p-5">
                  <h3 className="text-sm font-semibold text-stone-900 mb-1">Season-wise Procurement Amount (₹ Crores) &amp; Volume</h3>
                  <p className="text-[11px] text-stone-500 mb-4">Chronological progression from Rabi 2019-20 to Kharif-2022</p>
                  <div className="h-[280px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={seasonal.bySeason.map((s) => ({
                          ...s,
                          amountCr: Number((s.amountRs / 1e7).toFixed(2)),
                        }))}
                        margin={{ top: 8, right: 16, left: 8, bottom: 24 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                        <XAxis dataKey="season" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val) => `₹${Number(val ?? 0).toLocaleString('en-IN')} Cr`} />
                        <Legend />
                        <Bar dataKey="amountCr" name="Amount (₹ Cr)" fill="#0F5132" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-stone-200 p-5">
                  <h3 className="text-sm font-semibold text-stone-900 mb-1">Farmer Participation by Season</h3>
                  <p className="text-[11px] text-stone-500 mb-4">Cumulative farmer-season participations per APMARKFED cycle</p>
                  <div className="h-[280px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={seasonal.bySeason} margin={{ top: 8, right: 16, left: 8, bottom: 24 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                        <XAxis dataKey="season" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val) => Number(val ?? 0).toLocaleString('en-IN')} />
                        <Legend />
                        <Bar dataKey="farmers" name="Farmer Participations" fill="#D97706" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Commodity x Season Group Matrix */}
              <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-stone-900">Commodity-wise Kharif vs Rabi Procurement Comparison</h3>
                  <span className="text-xs font-mono text-stone-500">{seasonal.commodityBySeasonGroup.length} commodities</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Commodity</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Kharif Qty</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Rabi Qty</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Total Qty</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Farmers</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Total Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {seasonal.commodityBySeasonGroup.map((row) => (
                        <tr key={row.commodity} className="hover:bg-stone-50/80">
                          <td className="px-4 py-2.5 font-semibold text-stone-900">{row.commodity}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-800">{formatQty(row.kharifQty)}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-amber-800">{formatQty(row.rabiQty)}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-stone-900">{formatQty(row.totalQty)}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.totalFarmers.toLocaleString('en-IN')}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0F5132]">
                            {formatInrCrores(row.totalAmountRs)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* VIEW C: DISTRICT-WISE ANALYSIS */}
      {subView === 'districts' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={districtSearch}
                onChange={(e) => setDistrictSearch(e.target.value)}
                placeholder="Search district or commodity..."
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-stone-300 text-xs text-stone-900"
              />
            </div>
            <select
              value={districtSeason}
              onChange={(e) => setDistrictSeason(e.target.value)}
              aria-label="Filter districts by season"
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-800"
            >
              <option value="">All Seasons</option>
              {districtsData?.availableSeasons.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              value={districtCommodity}
              onChange={(e) => setDistrictCommodity(e.target.value)}
              aria-label="Filter districts by commodity"
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-800"
            >
              <option value="">All Commodities</option>
              {districtsData?.availableCommodities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <a
              href={getProcurementReportDownloadUrl({
                scope: 'districts',
                format: 'csv',
                season: districtSeason || undefined,
                commodity: districtCommodity || undefined,
              })}
              download
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </a>
          </div>

          {districtsLoading || !districtsData ? (
            <div className="h-64 rounded-2xl bg-white border border-stone-200 animate-pulse" />
          ) : districtsData.districts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-xs text-stone-500">
              No districts match the selected filters.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-stone-200 p-5">
                  <h3 className="text-sm font-semibold text-stone-900 mb-4">District Procurement Quantity Ranking</h3>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={districtsData.districts.slice(0, 12)} margin={{ top: 8, right: 16, left: 8, bottom: 52 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                        <XAxis dataKey="district" angle={-32} textAnchor="end" interval={0} tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val) => `${formatQty(Number(val ?? 0))} (Source MTs)`} />
                        <Bar dataKey="qty" name="Procurement Qty" fill="#0F5132" radius={[5, 5, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-stone-200 p-5">
                  <h3 className="text-sm font-semibold text-stone-900 mb-4">District Farmer Participation Ranking</h3>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={[...districtsData.districts].sort((a, b) => b.farmers - a.farmers).slice(0, 12)}
                        margin={{ top: 8, right: 16, left: 8, bottom: 52 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                        <XAxis dataKey="district" angle={-32} textAnchor="end" interval={0} tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val) => Number(val ?? 0).toLocaleString('en-IN')} />
                        <Bar dataKey="farmers" name="Farmer Participations" fill="#0D9488" radius={[5, 5, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-stone-900">
                    District Ranking &amp; Commodity Comparison ({districtsData.totalDistricts} Districts)
                  </h3>
                  <span className="text-xs font-mono text-stone-500">Click a district row to expand crops</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Rank</th>
                        <th className="px-4 py-2.5 font-semibold">District</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Qty (Source MTs)</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Share %</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Farmers</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                        <th className="px-4 py-2.5 font-semibold">Top Commodity</th>
                        <th className="px-4 py-2.5 font-semibold text-right">RBK Centers</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {districtsData.districts.map((d) => {
                        const isOpen = expandedDistrict === d.district;
                        return (
                          <React.Fragment key={d.district}>
                            <tr
                              onClick={() => setExpandedDistrict(isOpen ? null : d.district)}
                              className="hover:bg-stone-50 cursor-pointer"
                            >
                              <td className="px-4 py-2.5 font-mono font-semibold text-stone-500">#{d.rank}</td>
                              <td className="px-4 py-2.5 font-semibold text-stone-900">{d.district}</td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-stone-900">
                                {formatQty(d.qty)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-stone-700">{d.sharePct}%</td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums">{d.farmers.toLocaleString('en-IN')}</td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0F5132]">
                                {formatInrCrores(d.amountRs)}
                              </td>
                              <td className="px-4 py-2.5 text-stone-700">
                                {d.topCommodity}{' '}
                                <span className="text-[11px] text-stone-400">({d.commodityCount} crops)</span>
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-stone-600">
                                {d.rbkCenterCount !== null ? d.rbkCenterCount.toLocaleString('en-IN') : '—'}
                              </td>
                            </tr>
                            {isOpen && (
                              <tr className="bg-stone-50/70">
                                <td colSpan={8} className="px-6 py-3">
                                  <div className="text-[11px] font-semibold text-stone-600 mb-2">
                                    Commodity Breakdown for {d.district}
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                    {d.commodities.map((c) => (
                                      <div
                                        key={c.commodity}
                                        className="p-2.5 rounded-lg bg-white border border-stone-200 flex items-center justify-between gap-2"
                                      >
                                        <div>
                                          <div className="font-semibold text-stone-900">{c.commodity}</div>
                                          <div className="text-[10px] text-stone-500">{c.seasons.join(', ')}</div>
                                        </div>
                                        <div className="text-right font-mono tabular-nums">
                                          <div className="font-semibold text-stone-900">{formatQty(c.qty)}</div>
                                          <div className="text-[10px] text-stone-500">
                                            {c.farmers.toLocaleString('en-IN')} farmers · {formatInrCrores(c.amountRs)}
                                          </div>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* VIEW D: RBK-WISE ANALYSIS */}
      {subView === 'rbks' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative sm:col-span-2">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={rbkSearch}
                onChange={(e) => {
                  setRbkSearch(e.target.value);
                  setRbkPage(1);
                }}
                placeholder="Search RBK name, mandal, or district..."
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-stone-300 text-xs text-stone-900"
              />
            </div>
            <select
              value={rbkDistrict}
              onChange={(e) => {
                setRbkDistrict(e.target.value);
                setRbkMandal('');
                setRbkPage(1);
              }}
              aria-label="Filter RBKs by district"
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-800"
            >
              <option value="">All 12 RBK Districts</option>
              {rbksData?.availableDistricts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={rbkMandal}
              onChange={(e) => {
                setRbkMandal(e.target.value);
                setRbkPage(1);
              }}
              aria-label="Filter RBKs by mandal"
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-800"
            >
              <option value="">All Mandals</option>
              <option value="__MISSING__">Unspecified (Missing in CSV)</option>
              {rbksData?.availableMandals.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={rbkSeason}
              onChange={(e) => {
                setRbkSeason(e.target.value);
                setRbkPage(1);
              }}
              aria-label="Filter RBKs by season"
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-800"
            >
              <option value="">All 3 RBK Seasons</option>
              {rbksData?.availableSeasons.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {rbksLoading || !rbksData ? (
            <div className="h-72 rounded-2xl bg-white border border-stone-200 animate-pulse" />
          ) : (
            <>
              {/* Top-15 RBK Ranking Chart */}
              <div className="bg-white rounded-2xl border border-stone-200 p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-stone-900">Top 15 RBKs Ranking</h3>
                    <p className="text-[11px] text-stone-500">
                      Filtered totals: {rbksData.pagination.totalRows.toLocaleString('en-IN')} rows ·{' '}
                      {formatQty(rbksData.filteredTotals.qty)} Qty ·{' '}
                      {rbksData.filteredTotals.farmers.toLocaleString('en-IN')} farmer-lot participations ·{' '}
                      {formatInrCrores(rbksData.filteredTotals.amountRs)}
                    </p>
                  </div>
                  <div className="inline-flex p-1 rounded-lg bg-stone-100 border border-stone-200 text-xs self-start">
                    <button
                      type="button"
                      onClick={() => setRbkChartMetric('farmers')}
                      className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                        rbkChartMetric === 'farmers' ? 'bg-white text-[#0F5132] shadow-xs' : 'text-stone-600'
                      }`}
                    >
                      By Farmers
                    </button>
                    <button
                      type="button"
                      onClick={() => setRbkChartMetric('qty')}
                      className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                        rbkChartMetric === 'qty' ? 'bg-white text-[#0F5132] shadow-xs' : 'text-stone-600'
                      }`}
                    >
                      By Qty
                    </button>
                  </div>
                </div>
                <div className="h-[320px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={(rbkChartMetric === 'farmers' ? rbksData.topRbksByFarmers : rbksData.topRbksByQty).map((r) => ({
                        ...r,
                        label: `${r.rbk} (${r.district})`,
                      }))}
                      margin={{ top: 4, right: 24, left: 110, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="label" width={170} tick={{ fontSize: 10 }} />
                      <Tooltip
                        formatter={(val) =>
                          rbkChartMetric === 'farmers'
                            ? `${Number(val ?? 0).toLocaleString('en-IN')} farmers`
                            : `${formatQty(Number(val ?? 0))} MTs`
                        }
                      />
                      <Bar
                        dataKey={rbkChartMetric === 'farmers' ? 'totalFarmers' : 'totalQty'}
                        fill={rbkChartMetric === 'farmers' ? '#0D9488' : '#0F5132'}
                        radius={[0, 5, 5, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Paginated Sortable RBK Table */}
              <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm font-semibold text-stone-900">
                    RBK-wise Procurement Records ({rbksData.pagination.totalRows.toLocaleString('en-IN')} rows)
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <label className="text-stone-500">Rows/page:</label>
                    <select
                      value={rbkPageSize}
                      onChange={(e) => {
                        setRbkPageSize(Number(e.target.value));
                        setRbkPage(1);
                      }}
                      className="px-2 py-1 rounded-md border border-stone-300 bg-white text-xs"
                    >
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                    <a
                      href={getProcurementReportDownloadUrl({
                        scope: 'rbk',
                        format: 'csv',
                        district: rbkDistrict || undefined,
                        season: rbkSeason || undefined,
                      })}
                      download
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-stone-300 text-stone-700 hover:bg-stone-50 font-semibold"
                    >
                      <Download className="w-3 h-3" /> CSV
                    </a>
                  </div>
                </div>

                {rbksData.rows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-stone-500">
                    No RBK records match your search and filter criteria.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                        <tr>
                          <th className="px-3 py-2.5 font-semibold">#</th>
                          {[
                            { key: 'rbk', label: 'RBK Name', align: 'left' },
                            { key: 'district', label: 'District', align: 'left' },
                            { key: 'mandal', label: 'Mandal', align: 'left' },
                            { key: 'season', label: 'Season', align: 'left' },
                            { key: 'farmers', label: 'Farmers', align: 'right' },
                            { key: 'qty', label: 'Qty (Source MTs)', align: 'right' },
                            { key: 'amountRs', label: 'Amount (₹)', align: 'right' },
                          ].map((col) => (
                            <th
                              key={col.key}
                              onClick={() => toggleRbkSort(col.key)}
                              className={`px-3 py-2.5 font-semibold cursor-pointer hover:text-stone-900 whitespace-nowrap ${
                                col.align === 'right' ? 'text-right' : 'text-left'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1">
                                {col.label}
                                <ArrowUpDown className="w-3 h-3 text-stone-400" />
                              </span>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {rbksData.rows.map((row) => (
                          <tr key={row.id} className="hover:bg-stone-50/80">
                            <td className="px-3 py-2 font-mono text-stone-400">{row.rank}</td>
                            <td className="px-3 py-2 font-semibold text-stone-900">{row.rbk}</td>
                            <td className="px-3 py-2 text-stone-700">{row.district}</td>
                            <td className="px-3 py-2 text-stone-700">
                              {row.mandal ?? <span className="text-amber-700 italic">Unspecified (CSV blank)</span>}
                            </td>
                            <td className="px-3 py-2 font-mono text-stone-600 whitespace-nowrap">{row.season}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">{row.farmers.toLocaleString('en-IN')}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-stone-900">
                              {formatQty(row.qty)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[#0F5132]">
                              ₹{Math.round(row.amountRs).toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Pagination Bar */}
                <div className="px-5 py-3 border-t border-stone-200 bg-stone-50/60 flex items-center justify-between text-xs">
                  <span className="font-mono text-stone-600">
                    Page {rbksData.pagination.page} of {rbksData.pagination.totalPages} ({rbksData.pagination.totalRows.toLocaleString('en-IN')} total)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={rbksData.pagination.page <= 1}
                      onClick={() => setRbkPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 bg-white disabled:opacity-40 font-semibold text-stone-700 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" /> Prev
                    </button>
                    <button
                      type="button"
                      disabled={rbksData.pagination.page >= rbksData.pagination.totalPages}
                      onClick={() => setRbkPage((p) => Math.min(rbksData.pagination.totalPages, p + 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 bg-white disabled:opacity-40 font-semibold text-stone-700 cursor-pointer"
                    >
                      Next <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* VIEW E: MANDAL-WISE ANALYSIS */}
      {subView === 'mandals' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={mandalSearch}
                onChange={(e) => setMandalSearch(e.target.value)}
                placeholder="Search mandal or district..."
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-stone-300 text-xs text-stone-900"
              />
            </div>
            <select
              value={mandalDistrict}
              onChange={(e) => setMandalDistrict(e.target.value)}
              aria-label="Filter mandals by district"
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-800"
            >
              <option value="">All 12 Districts</option>
              {mandalsData?.availableDistricts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={mandalSeason}
              onChange={(e) => setMandalSeason(e.target.value)}
              aria-label="Filter mandals by season"
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-800"
            >
              <option value="">All 3 Seasons</option>
              {mandalsData?.availableSeasons.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {mandalsLoading || !mandalsData ? (
            <div className="h-64 rounded-2xl bg-white border border-stone-200 animate-pulse" />
          ) : (
            <>
              {mandalsData.missingMandalSummary.rowCount > 0 && (
                <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-900 flex items-center gap-2">
                  <Info className="w-4 h-4 shrink-0" />
                  <span>
                    Source Data Quality Notice: <strong>{mandalsData.missingMandalSummary.rowCount}</strong> RBK rows
                    (Districts: {mandalsData.missingMandalSummary.districts.join(', ')}; Qty:{' '}
                    <span className="font-mono">{formatQty(mandalsData.missingMandalSummary.qty)}</span>) have a blank Mandal
                    in the official CSV and are listed explicitly as <em>Unspecified (Missing in Source CSV)</em>.
                  </span>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-stone-200 p-5">
                <h3 className="text-sm font-semibold text-stone-900 mb-1">Top 15 Mandals by Procurement Volume</h3>
                <p className="text-[11px] text-stone-500 mb-4">
                  Showing {mandalsData.totalMandals} named mandals · {mandalsData.totalRbks.toLocaleString('en-IN')} RBKs ·{' '}
                  {mandalsData.totalFarmers.toLocaleString('en-IN')} farmer participations
                </p>
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={mandalsData.mandals.slice(0, 15)} margin={{ top: 8, right: 16, left: 8, bottom: 56 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                      <XAxis dataKey="mandal" angle={-32} textAnchor="end" interval={0} tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val) => `${formatQty(Number(val ?? 0))} (Source MTs)`} />
                      <Bar dataKey="qty" name="Procurement Qty" fill="#198754" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-stone-900">Mandal-level Procurement &amp; RBK Distribution</h3>
                  <a
                    href={getProcurementReportDownloadUrl({
                      scope: 'mandals',
                      format: 'csv',
                      district: mandalDistrict || undefined,
                      season: mandalSeason || undefined,
                    })}
                    download
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </a>
                </div>
                <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-stone-50 border-b border-stone-200 text-stone-600 sticky top-0">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Rank</th>
                        <th className="px-4 py-2.5 font-semibold">Mandal</th>
                        <th className="px-4 py-2.5 font-semibold">District</th>
                        <th className="px-4 py-2.5 font-semibold text-right">RBKs</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Farmers</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Qty (Source MTs)</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {mandalsData.mandals.map((m) => (
                        <tr key={`${m.district}-${m.mandal}`} className="hover:bg-stone-50/80">
                          <td className="px-4 py-2 font-mono text-stone-400">#{m.rank}</td>
                          <td className={`px-4 py-2 font-semibold ${m.isMissingInSource ? 'text-amber-700 italic' : 'text-stone-900'}`}>
                            {m.mandal}
                          </td>
                          <td className="px-4 py-2 text-stone-700">{m.district}</td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums">{m.rbkCount}</td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums">{m.farmers.toLocaleString('en-IN')}</td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums font-semibold text-stone-900">
                            {formatQty(m.qty)}
                          </td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums text-[#0F5132]">
                            {formatInrCrores(m.amountRs)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* VIEW F: COMMODITY ANALYSIS */}
      {subView === 'commodities' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center gap-3">
            <select
              value={commDistrict}
              onChange={(e) => setCommDistrict(e.target.value)}
              aria-label="Filter commodities by district"
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-800"
            >
              <option value="">All Districts</option>
              {commoditiesData?.availableDistricts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={commSeason}
              onChange={(e) => setCommSeason(e.target.value)}
              aria-label="Filter commodities by season"
              className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-800"
            >
              <option value="">All Seasons</option>
              {commoditiesData?.availableSeasons.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {commoditiesLoading || !commoditiesData ? (
            <div className="h-72 rounded-2xl bg-white border border-stone-200 animate-pulse" />
          ) : (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-stone-200 p-5">
                  <h3 className="text-sm font-semibold text-stone-900 mb-1">Kharif vs Rabi Quantity by Commodity</h3>
                  <p className="text-[11px] text-stone-500 mb-4">Grouped seasonal comparison across top procured crops</p>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={commoditiesData.commodities.slice(0, 10)} margin={{ top: 8, right: 16, left: 8, bottom: 52 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                        <XAxis dataKey="commodity" angle={-30} textAnchor="end" interval={0} tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val) => `${formatQty(Number(val ?? 0))} (Source MTs)`} />
                        <Legend />
                        <Bar dataKey="kharifQty" name="Kharif Qty" fill="#0F5132" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="rabiQty" name="Rabi Qty" fill="#D97706" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* District Breakdown for Selected Commodity */}
                <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-stone-900">District Comparison for Selected Commodity</h3>
                      <p className="text-[11px] text-stone-500">Inspect geographic concentration per crop</p>
                    </div>
                    <select
                      value={selectedCommodityDetail}
                      onChange={(e) => setSelectedCommodityDetail(e.target.value)}
                      aria-label="Select commodity for district breakdown"
                      className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-stone-800"
                    >
                      {commoditiesData.commodities.map((c) => (
                        <option key={c.commodity} value={c.commodity}>
                          {c.commodity}
                        </option>
                      ))}
                    </select>
                  </div>

                  {activeCommodityDetailObj && (
                    <div className="h-[260px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={activeCommodityDetailObj.districts.slice(0, 10)}
                          margin={{ top: 8, right: 16, left: 8, bottom: 48 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                          <XAxis dataKey="district" angle={-28} textAnchor="end" interval={0} tick={{ fontSize: 10 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(val) => `${formatQty(Number(val ?? 0))} (Source MTs)`} />
                          <Bar dataKey="qty" name={`${activeCommodityDetailObj.commodity} Qty`} fill="#0D9488" radius={[5, 5, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>

              {/* Procurement vs Calibrated Reference Mandi Price Comparison */}
              <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-stone-200 space-y-1">
                  <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#0F5132]" />
                    Commodity Summary &amp; Procurement vs. Mandi Reference Price Comparison
                  </h3>
                  <p className="text-[11px] text-stone-500">{commoditiesData.unitComparisonCaveat}</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Commodity</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Qty (Source MTs)</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Share %</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Farmers</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Implied Rate (₹/unit)</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Ref 2021 Mandi (₹/q)</th>
                        <th className="px-4 py-2.5 font-semibold">Top District</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {commoditiesData.commodities.map((c) => (
                        <tr key={c.commodity} className="hover:bg-stone-50/80">
                          <td className="px-4 py-2.5 font-semibold text-stone-900">{c.commodity}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">{formatQty(c.qty)}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{c.sharePct}%</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{c.farmers.toLocaleString('en-IN')}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#0F5132] font-semibold">
                            {formatInrCrores(c.amountRs)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-stone-900">
                            ₹{c.priceComparison.impliedProcurementRatePerUnitRs.toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {c.priceComparison.referenceMandi2021BaselineRsQ !== null ? (
                              <span>
                                ₹{c.priceComparison.referenceMandi2021BaselineRsQ.toLocaleString('en-IN')}{' '}
                                <span
                                  className={`text-[10px] font-semibold ${
                                    (c.priceComparison.deltaPctVsRef2021 ?? 0) >= 0 ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  ({(c.priceComparison.deltaPctVsRef2021 ?? 0) >= 0 ? '+' : ''}
                                  {c.priceComparison.deltaPctVsRef2021}%)
                                </span>
                              </span>
                            ) : (
                              <span className="text-[11px] text-stone-400">No matching mandi series</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-stone-700">{c.topDistrict}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* VIEW G: PROCUREMENT DATA MANAGEMENT (ADMIN) */}
      {subView === 'admin' && (
        <ProcurementAdminPanel
          lang={lang}
          workspaceRole={workspaceRole}
          onDataMutated={() => setDataVersion((v) => v + 1)}
        />
      )}
    </motion.div>
  );
};
