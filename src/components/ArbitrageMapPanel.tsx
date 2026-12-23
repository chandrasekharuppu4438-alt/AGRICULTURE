import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  MapPin,
  Navigation,
  Truck,
} from 'lucide-react';
import {
  CommodityInfo,
  DISTRICTS,
  DistrictInfo,
  StateName,
} from '../data/masterData';
import { Lang } from '../data/i18n';
import { computeStateMandiComparison } from '../lib/analyticsEngine';

interface ArbitrageMapPanelProps {
  lang: Lang;
  originState: StateName;
  originDistrict: DistrictInfo;
  originMandi: string;
  commodity: CommodityInfo;
  onSwitchYard: (state: StateName, district: string, mandi: string) => void;
}

interface VehicleProfile {
  id: 'ace' | 'dcm' | 'lorry';
  label: string;
  capacityQ: number;
  ratePerKm: number;
  baseLoadingRs: number;
}

const VEHICLES: VehicleProfile[] = [
  { id: 'ace', label: 'Tata Ace / Auto (up to 15q)', capacityQ: 15, ratePerKm: 24, baseLoadingRs: 650 },
  { id: 'dcm', label: 'DCM / Mini Truck (up to 60q)', capacityQ: 60, ratePerKm: 42, baseLoadingRs: 1600 },
  { id: 'lorry', label: '10-Tyre Lorry (up to 160q)', capacityQ: 160, ratePerKm: 68, baseLoadingRs: 3200 },
];

function haversineRoadKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  if (Math.abs(lat1 - lat2) < 1e-4 && Math.abs(lon1 - lon2) < 1e-4) return 0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // 1.24x AP/Telangana national & state highway winding factor
  return Math.round(R * c * 1.24);
}

interface ArbitrageRow {
  state: StateName;
  district: string;
  districtTe: string;
  mandi: string;
  lat: number;
  lon: number;
  modalPrice: number;
  arrivalsTonnes: number;
  roadKm: number;
  driveHours: number;
  freightPerQ: number;
  commissionPerQ: number;
  netPricePerQ: number;
  extraNetPerQ: number;
  extraTotalProfitRs: number;
  isOrigin: boolean;
}

// Geographic bounding box strictly for Andhra Pradesh & Telangana
const MIN_LON = 76.7;
const MAX_LON = 84.5;
const MIN_LAT = 13.0;
const MAX_LAT = 20.1;

function projectToSvg(lat: number, lon: number, width = 540, height = 430) {
  const pad = 38;
  const x = pad + ((lon - MIN_LON) / (MAX_LON - MIN_LON)) * (width - pad * 2);
  const y = height - pad - ((lat - MIN_LAT) / (MAX_LAT - MIN_LAT)) * (height - pad * 2);
  return { x, y };
}

export const ArbitrageMapPanel: React.FC<ArbitrageMapPanelProps> = ({
  lang,
  originState,
  originDistrict,
  originMandi,
  commodity,
  onSwitchYard,
}) => {
  const [lotQuintals, setLotQuintals] = useState<number>(45);
  const [vehicleId, setVehicleId] = useState<'ace' | 'dcm' | 'lorry'>('dcm');
  const [commissionPct, setCommissionPct] = useState<number>(2.5);
  const [stateFilter, setStateFilter] = useState<'BOTH' | StateName>('BOTH');
  const [selectedDistrictName, setSelectedDistrictName] = useState<string>(originDistrict.name);

  const vehicle = useMemo(
    () => VEHICLES.find((v) => v.id === vehicleId) || VEHICLES[1],
    [vehicleId]
  );

  const arbitrageRows = useMemo<ArbitrageRow[]>(() => {
    const apQuotes = computeStateMandiComparison('Andhra Pradesh', commodity.id);
    const tsQuotes = computeStateMandiComparison('Telangana', commodity.id);
    const allQuotes = [
      ...apQuotes.map((q) => ({ ...q, state: 'Andhra Pradesh' as StateName })),
      ...tsQuotes.map((q) => ({ ...q, state: 'Telangana' as StateName })),
    ];

    const distLookup = new Map<string, DistrictInfo>();
    for (const d of DISTRICTS) distLookup.set(d.name, d);

    const originQuote =
      allQuotes.find((q) => q.mandi === originMandi && q.district === originDistrict.name) ||
      allQuotes[0];
    const originCommissionPerQ = (originQuote.modalPrice * commissionPct) / 100;
    const originLocalNetPerQ = originQuote.modalPrice - originCommissionPerQ - 35; // local hamali

    const tripsNeeded = Math.max(1, Math.ceil(lotQuintals / vehicle.capacityQ));

    return allQuotes
      .filter((q) => (stateFilter === 'BOTH' ? true : q.state === stateFilter))
      .map((q) => {
        const dInfo = distLookup.get(q.district) || originDistrict;
        const isOrigin = q.mandi === originMandi && q.district === originDistrict.name;
        const roadKm = isOrigin
          ? 0
          : Math.max(
              q.district === originDistrict.name ? 28 : 0,
              haversineRoadKm(originDistrict.lat, originDistrict.lon, dInfo.lat, dInfo.lon)
            );
        const driveHours = Number((roadKm / 46).toFixed(1));
        const totalFreight = isOrigin
          ? lotQuintals * 35
          : tripsNeeded * (roadKm * vehicle.ratePerKm + vehicle.baseLoadingRs) + lotQuintals * 35;
        const freightPerQ = Math.round(totalFreight / Math.max(1, lotQuintals));
        const commissionPerQ = Math.round((q.modalPrice * commissionPct) / 100);
        const netPricePerQ = Math.round(q.modalPrice - freightPerQ - commissionPerQ);
        const extraNetPerQ = Math.round(netPricePerQ - originLocalNetPerQ);
        const extraTotalProfitRs = Math.round(extraNetPerQ * lotQuintals);

        return {
          state: q.state,
          district: q.district,
          districtTe: dInfo.teluguName,
          mandi: q.mandi,
          lat: dInfo.lat,
          lon: dInfo.lon,
          modalPrice: q.modalPrice,
          arrivalsTonnes: q.arrivalsTonnes,
          roadKm,
          driveHours,
          freightPerQ,
          commissionPerQ,
          netPricePerQ,
          extraNetPerQ,
          extraTotalProfitRs,
          isOrigin,
        };
      })
      .sort((a, b) => b.netPricePerQ - a.netPricePerQ);
  }, [commodity.id, originDistrict, originMandi, lotQuintals, vehicle, commissionPct, stateFilter]);

  const bestYard = arbitrageRows[0];
  const originRow = arbitrageRows.find((r) => r.isOrigin) || arbitrageRows[0];

  // Aggregate best yard per district for the 22-district interactive SVG spatial map
  const districtBubbles = useMemo(() => {
    const byDist = new Map<string, ArbitrageRow>();
    for (const r of arbitrageRows) {
      const existing = byDist.get(r.district);
      if (!existing || r.netPricePerQ > existing.netPricePerQ) {
        byDist.set(r.district, r);
      }
    }
    return Array.from(byDist.values());
  }, [arbitrageRows]);

  const selectedDistrictYards = useMemo(
    () => arbitrageRows.filter((r) => r.district === selectedDistrictName),
    [arbitrageRows, selectedDistrictName]
  );

  const originSvg = projectToSvg(originDistrict.lat, originDistrict.lon);
  const bestSvg = bestYard ? projectToSvg(bestYard.lat, bestYard.lon) : originSvg;

  return (
    <div className="space-y-6">
      {/* Header & Transport Cost Configurator */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#0F5132] flex items-center gap-1.5">
              <Compass className="w-4 h-4" />
              All 22 Districts · 49 Yards · Real Haversine Highway Distance &amp; Freight Math
            </div>
            <h2 className="text-lg font-bold font-display text-stone-900 mt-0.5">
              {lang === 'te'
                ? 'ఆంధ్రప్రదేశ్ & తెలంగాణ మండీ ఆర్బిట్రేజ్ మ్యాప్ & రవాణా లాభ గణన'
                : 'AP & Telangana Mandi Arbitrage Map & Smart Transport Optimizer'}
            </h2>
            <p className="text-xs text-stone-500">
              Compares net realized price after lorry freight, loading, and commission from <span className="font-semibold text-stone-800">{originMandi}</span> to every AP &amp; Telangana mandi yard for <span className="font-semibold text-stone-800">{commodity.name}</span>.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-lg bg-stone-100 border border-stone-200 text-xs">
            {(['BOTH', 'Andhra Pradesh', 'Telangana'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStateFilter(st)}
                className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                  stateFilter === st ? 'bg-white text-[#0F5132] shadow-xs' : 'text-stone-600'
                }`}
              >
                {st === 'BOTH' ? 'AP + TS' : st === 'Andhra Pradesh' ? 'AP Only' : 'TS Only'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#FAFBF9] border border-stone-200 rounded-xl p-4 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-stone-600">
              {lang === 'te' ? 'రవాణా పరిమాణం (క్వింటాళ్లు)' : 'Harvest Lot Size (Quintals)'}
            </span>
            <input
              type="number"
              min={5}
              max={600}
              value={lotQuintals}
              onChange={(e) => setLotQuintals(Math.max(5, Math.min(600, Number(e.target.value) || 5)))}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono font-semibold text-stone-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-stone-600">
              {lang === 'te' ? 'వాహనం రకం' : 'Transport Vehicle Type'}
            </span>
            <select
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value as 'ace' | 'dcm' | 'lorry')}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-semibold text-stone-900"
            >
              {VEHICLES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} · ₹{v.ratePerKm}/km
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-stone-600">
              {lang === 'te' ? 'మండీ కమిషన్ / సెస్ (%)' : 'Mandi Commission & Cess (%)'}
            </span>
            <input
              type="number"
              min={0}
              max={8}
              step={0.5}
              value={commissionPct}
              onChange={(e) => setCommissionPct(Math.max(0, Math.min(8, Number(e.target.value) || 0)))}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono font-semibold text-stone-900"
            />
          </label>
        </div>

        {/* Best Arbitrage Winner Banner */}
        {bestYard && originRow && (
          <div className="rounded-xl bg-[#0F5132] text-white p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-200 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5" />
                Top Net-Profit Destination After Freight ({lotQuintals}q · {vehicle.label.split('(')[0].trim()})
              </div>
              <div className="text-base sm:text-lg font-display font-bold">
                {bestYard.mandi} ({bestYard.district}, {bestYard.state})
              </div>
              <div className="text-xs text-emerald-100 font-mono tabular-nums">
                Gross ₹{bestYard.modalPrice.toLocaleString('en-IN')}/q − Freight ₹{bestYard.freightPerQ}/q ({bestYard.roadKm} km · ~{bestYard.driveHours}h) = Net ₹{bestYard.netPricePerQ.toLocaleString('en-IN')}/q
              </div>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <div className="text-right">
                <div className="text-[11px] text-emerald-200">Extra Net vs Local</div>
                <div className="text-xl font-mono font-bold tabular-nums">
                  {bestYard.extraTotalProfitRs >= 0 ? '+' : ''}₹{bestYard.extraTotalProfitRs.toLocaleString('en-IN')}
                </div>
                <div className="text-[11px] font-mono text-emerald-100">
                  ({bestYard.extraNetPerQ >= 0 ? '+' : ''}₹{bestYard.extraNetPerQ}/q)
                </div>
              </div>
              {!bestYard.isOrigin && (
                <button
                  type="button"
                  onClick={() => onSwitchYard(bestYard.state, bestYard.district, bestYard.mandi)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white text-[#0F5132] hover:bg-emerald-50 text-xs font-bold cursor-pointer"
                >
                  Switch Yard
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Interactive Spatial SVG Map + District Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold font-display text-stone-900 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#0F5132]" />
                Interactive AP &amp; Telangana District Net-Price Geo-Map
              </h3>
              <p className="text-[11px] text-stone-500">
                Plotted by true latitude/longitude · Click any district node to inspect yards · Dashed route marks #1 Net Arbitrage corridor
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#F4F7F5] border border-stone-200 p-2 overflow-hidden">
            <svg viewBox="0 0 540 430" className="w-full h-auto max-h-[380px]">
              {/* Subtle lat/lon graticule */}
              {[100, 200, 300, 400].map((x) => (
                <line key={`gx-${x}`} x1={x} y1={20} x2={x} y2={410} stroke="#DDE5E0" strokeDasharray="3 4" />
              ))}
              {[90, 180, 270, 360].map((y) => (
                <line key={`gy-${y}`} x1={20} y1={y} x2={520} y2={y} stroke="#DDE5E0" strokeDasharray="3 4" />
              ))}

              {/* State region labels */}
              <text x="155" y="130" fill="#94A3B8" fontSize="11" fontWeight="700" letterSpacing="2">
                TELANGANA
              </text>
              <text x="270" y="295" fill="#94A3B8" fontSize="11" fontWeight="700" letterSpacing="2">
                ANDHRA PRADESH
              </text>

              {/* Highlighted Route Line from Origin to #1 Best Arbitrage Yard */}
              {bestYard && !bestYard.isOrigin && (
                <line
                  x1={originSvg.x}
                  y1={originSvg.y}
                  x2={bestSvg.x}
                  y2={bestSvg.y}
                  stroke="#B45309"
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                />
              )}

              {/* District Nodes */}
              {districtBubbles.map((b) => {
                const pos = projectToSvg(b.lat, b.lon);
                const isSelected = b.district === selectedDistrictName;
                const isBest = bestYard && b.district === bestYard.district;
                const isOriginNode = b.district === originDistrict.name;
                const fill = isOriginNode
                  ? '#1C1917'
                  : b.extraNetPerQ > 80
                    ? '#0F5132'
                    : b.extraNetPerQ >= 0
                      ? '#10B981'
                      : '#D97706';

                return (
                  <g
                    key={b.district}
                    onClick={() => setSelectedDistrictName(b.district)}
                    className="cursor-pointer"
                  >
                    {(isSelected || isBest) && (
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={isBest ? 16 : 14}
                        fill="none"
                        stroke={isBest ? '#B45309' : '#0F5132'}
                        strokeWidth="2"
                      />
                    )}
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={isOriginNode || isBest ? 9 : 7}
                      fill={fill}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text
                      x={pos.x}
                      y={pos.y - 12}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight={isSelected || isOriginNode || isBest ? '700' : '500'}
                      fill="#1C1917"
                    >
                      {b.district}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-stone-900" /> Origin ({originDistrict.name})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0F5132]" /> High Net Gain (&gt;+₹80/q)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Positive Arbitrage
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600" /> Lower Net After Freight
            </span>
          </div>
        </div>

        {/* Selected District Yard Inspector */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div>
            <div className="text-[11px] font-mono uppercase text-stone-500">Selected District Inspector</div>
            <h3 className="text-base font-bold font-display text-stone-900">
              {selectedDistrictName} · {selectedDistrictYards[0]?.state || originState}
            </h3>
            <p className="text-xs text-stone-500">
              {selectedDistrictYards.length} active mandi yard(s) compared against {originMandi}
            </p>
          </div>

          <div className="space-y-3">
            {selectedDistrictYards.map((y) => (
              <div
                key={y.mandi}
                className="rounded-xl border border-stone-200 bg-[#FAFBF9] p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-stone-900">{y.mandi}</div>
                    <div className="text-[11px] text-stone-500 font-mono">
                      {y.roadKm} km (~{y.driveHours}h) · Arrivals {y.arrivalsTonnes} t
                    </div>
                  </div>
                  <div
                    className={`font-mono font-bold tabular-nums text-right ${
                      y.extraNetPerQ > 0 ? 'text-[#0F5132]' : y.isOrigin ? 'text-stone-700' : 'text-amber-700'
                    }`}
                  >
                    {y.isOrigin
                      ? 'ORIGIN'
                      : `${y.extraNetPerQ >= 0 ? '+' : ''}₹${y.extraNetPerQ}/q`}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-[11px] pt-1 border-t border-stone-200">
                  <div>
                    <div className="text-stone-400">Gross</div>
                    <div className="font-semibold text-stone-900">₹{y.modalPrice}</div>
                  </div>
                  <div>
                    <div className="text-stone-400">Freight</div>
                    <div className="font-semibold text-rose-700">-₹{y.freightPerQ}</div>
                  </div>
                  <div>
                    <div className="text-stone-400">Net/q</div>
                    <div className="font-bold text-[#0F5132]">₹{y.netPricePerQ}</div>
                  </div>
                </div>
                {!y.isOrigin && (
                  <button
                    type="button"
                    onClick={() => onSwitchYard(y.state, y.district, y.mandi)}
                    className="w-full py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-[#0F5132] hover:text-white hover:border-[#0F5132] text-stone-800 font-semibold transition-colors cursor-pointer"
                  >
                    Open {y.mandi} Dashboard
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top 12 Ranked Arbitrage Corridors Table */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold font-display text-stone-900 flex items-center gap-2">
          <Navigation className="w-4 h-4 text-[#0F5132]" />
          Top Ranked Net-Profit Mandi Corridors ({lotQuintals} Quintals · {commodity.name})
        </h3>
        <div className="overflow-x-auto border border-stone-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-stone-50 text-[11px] text-stone-500 uppercase border-b border-stone-200">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Rank &amp; Mandi Yard</th>
                <th className="py-2.5 px-3 font-semibold">State</th>
                <th className="py-2.5 px-3 font-semibold text-right">Distance</th>
                <th className="py-2.5 px-3 font-semibold text-right">Gross (₹/q)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Freight (₹/q)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Net Realized</th>
                <th className="py-2.5 px-3 font-semibold text-right">Extra Lot Profit</th>
                <th className="py-2.5 px-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {arbitrageRows.slice(0, 12).map((row, idx) => (
                <tr key={`${row.district}-${row.mandi}`} className={idx === 0 ? 'bg-emerald-50/50' : 'hover:bg-stone-50/70'}>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-stone-900">
                      #{idx + 1} {row.mandi}
                    </div>
                    <div className="text-[10px] text-stone-500">{row.district}</div>
                  </td>
                  <td className="py-2.5 px-3 text-stone-600">{row.state === 'Andhra Pradesh' ? 'AP' : 'TS'}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-700">
                    {row.roadKm} km
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-800">
                    ₹{row.modalPrice.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-700">
                    -₹{row.freightPerQ}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-stone-900">
                    ₹{row.netPricePerQ.toLocaleString('en-IN')}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                      row.extraTotalProfitRs > 0 ? 'text-[#0F5132]' : 'text-stone-500'
                    }`}
                  >
                    {row.isOrigin
                      ? 'Baseline'
                      : `${row.extraTotalProfitRs >= 0 ? '+' : ''}₹${row.extraTotalProfitRs.toLocaleString('en-IN')}`}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {row.isOrigin ? (
                      <span className="text-[11px] font-mono text-stone-400">Active</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSwitchYard(row.state, row.district, row.mandi)}
                        className="text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
                      >
                        Switch
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
