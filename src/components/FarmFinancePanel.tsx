import React, { useEffect, useMemo, useState } from 'react';
import { Landmark, Sprout } from 'lucide-react';
import { CommodityInfo } from '../data/masterData';
import { Lang } from '../data/i18n';

interface FarmFinancePanelProps {
  lang: Lang;
  commodity: CommodityInfo;
  latestPrice: number;
}

interface CropEconPreset {
  yieldQPerAcre: number;
  seedAndInputsRs: number;
  fertilizerPestRs: number;
  labourAndIrrigationRs: number;
  harvestTransportRs: number;
}

const CROP_ECON_PRESETS: Record<string, CropEconPreset> = {
  dry_chilli: { yieldQPerAcre: 20, seedAndInputsRs: 18000, fertilizerPestRs: 42000, labourAndIrrigationRs: 45000, harvestTransportRs: 24000 },
  paddy: { yieldQPerAcre: 24, seedAndInputsRs: 3500, fertilizerPestRs: 9500, labourAndIrrigationRs: 14000, harvestTransportRs: 7500 },
  cotton: { yieldQPerAcre: 10, seedAndInputsRs: 4800, fertilizerPestRs: 14500, labourAndIrrigationRs: 16000, harvestTransportRs: 9000 },
  turmeric: { yieldQPerAcre: 22, seedAndInputsRs: 22000, fertilizerPestRs: 26000, labourAndIrrigationRs: 32000, harvestTransportRs: 19000 },
  tomato: { yieldQPerAcre: 110, seedAndInputsRs: 14000, fertilizerPestRs: 24000, labourAndIrrigationRs: 28000, harvestTransportRs: 18000 },
  onion: { yieldQPerAcre: 80, seedAndInputsRs: 12000, fertilizerPestRs: 18000, labourAndIrrigationRs: 22000, harvestTransportRs: 14000 },
  maize: { yieldQPerAcre: 22, seedAndInputsRs: 4500, fertilizerPestRs: 9000, labourAndIrrigationRs: 11000, harvestTransportRs: 6500 },
  groundnut: { yieldQPerAcre: 9, seedAndInputsRs: 7500, fertilizerPestRs: 8500, labourAndIrrigationRs: 11500, harvestTransportRs: 5500 },
  red_gram: { yieldQPerAcre: 7, seedAndInputsRs: 2800, fertilizerPestRs: 6500, labourAndIrrigationRs: 9000, harvestTransportRs: 4500 },
  bengal_gram: { yieldQPerAcre: 8, seedAndInputsRs: 4200, fertilizerPestRs: 6800, labourAndIrrigationRs: 8500, harvestTransportRs: 4500 },
  black_gram: { yieldQPerAcre: 6, seedAndInputsRs: 2600, fertilizerPestRs: 5200, labourAndIrrigationRs: 7500, harvestTransportRs: 4000 },
  green_gram: { yieldQPerAcre: 5.5, seedAndInputsRs: 2400, fertilizerPestRs: 4800, labourAndIrrigationRs: 7000, harvestTransportRs: 3800 },
  jaggery: { yieldQPerAcre: 38, seedAndInputsRs: 15000, fertilizerPestRs: 19000, labourAndIrrigationRs: 32000, harvestTransportRs: 22000 },
  mango: { yieldQPerAcre: 42, seedAndInputsRs: 8000, fertilizerPestRs: 22000, labourAndIrrigationRs: 24000, harvestTransportRs: 18000 },
};

export const FarmFinancePanel: React.FC<FarmFinancePanelProps> = ({
  lang,
  commodity,
  latestPrice,
}) => {
  const preset = CROP_ECON_PRESETS[commodity.id] || CROP_ECON_PRESETS.paddy;

  // 1. Per-Acre Crop ROI State
  const [acres, setAcres] = useState<number>(4);
  const [yieldPerAcre, setYieldPerAcre] = useState<number>(preset.yieldQPerAcre);
  const [seedCost, setSeedCost] = useState<number>(preset.seedAndInputsRs);
  const [fertCost, setFertCost] = useState<number>(preset.fertilizerPestRs);
  const [labourCost, setLabourCost] = useState<number>(preset.labourAndIrrigationRs);
  const [harvestCost, setHarvestCost] = useState<number>(preset.harvestTransportRs);

  useEffect(() => {
    const p = CROP_ECON_PRESETS[commodity.id] || CROP_ECON_PRESETS.paddy;
    setYieldPerAcre(p.yieldQPerAcre);
    setSeedCost(p.seedAndInputsRs);
    setFertCost(p.fertilizerPestRs);
    setLabourCost(p.labourAndIrrigationRs);
    setHarvestCost(p.harvestTransportRs);
  }, [commodity.id]);

  const roiCalc = useMemo(() => {
    const costPerAcre = seedCost + fertCost + labourCost + harvestCost;
    const totalCost = Math.round(costPerAcre * acres);
    const totalQuintals = Number((yieldPerAcre * acres).toFixed(1));
    const breakEvenPrice = Math.round(costPerAcre / Math.max(0.5, yieldPerAcre));
    const grossRevenue = Math.round(totalQuintals * latestPrice);
    const netProfit = grossRevenue - totalCost;
    const netProfitPerAcre = Math.round(netProfit / Math.max(0.5, acres));
    const roiPct = totalCost > 0 ? Number(((netProfit / totalCost) * 100).toFixed(1)) : 0;
    const marginCushionPct =
      latestPrice > 0 ? Number((((latestPrice - breakEvenPrice) / latestPrice) * 100).toFixed(1)) : 0;

    return {
      costPerAcre,
      totalCost,
      totalQuintals,
      breakEvenPrice,
      grossRevenue,
      netProfit,
      netProfitPerAcre,
      roiPct,
      marginCushionPct,
    };
  }, [acres, yieldPerAcre, seedCost, fertCost, labourCost, harvestCost, latestPrice]);

  // 2. KCC & Agri-Loan Subvention EMI Calculator
  const [loanPrincipal, setLoanPrincipal] = useState<number>(200000);
  const [tenureMonths, setTenureMonths] = useState<number>(12);
  const [baseRatePct, setBaseRatePct] = useState<number>(7.0);
  const [promptRepayment, setPromptRepayment] = useState<boolean>(true);

  const loanCalc = useMemo(() => {
    const subventionEligibleAmt = Math.min(loanPrincipal, 300000);
    const excessAmt = Math.max(0, loanPrincipal - 300000);
    const effectiveSubventionRate = promptRepayment ? Math.max(0, baseRatePct - 3.0) : baseRatePct;

    const calcEmi = (p: number, annualRate: number, months: number) => {
      if (p <= 0 || months <= 0) return { emi: 0, totalPayable: 0, totalInterest: 0 };
      const r = annualRate / 12 / 100;
      if (r === 0) return { emi: p / months, totalPayable: p, totalInterest: 0 };
      const pow = Math.pow(1 + r, months);
      const emi = (p * r * pow) / (pow - 1);
      const totalPayable = emi * months;
      return { emi, totalPayable, totalInterest: totalPayable - p };
    };

    const standardLoan = calcEmi(loanPrincipal, baseRatePct, tenureMonths);
    const subventedPart = calcEmi(subventionEligibleAmt, effectiveSubventionRate, tenureMonths);
    const excessPart = calcEmi(excessAmt, baseRatePct, tenureMonths);

    const effectiveEmi = Math.round(subventedPart.emi + excessPart.emi);
    const effectiveInterest = Math.round(subventedPart.totalInterest + excessPart.totalInterest);
    const effectiveTotal = Math.round(subventedPart.totalPayable + excessPart.totalPayable);
    const subventionSavings = Math.max(0, Math.round(standardLoan.totalInterest - effectiveInterest));
    const blendedRate =
      loanPrincipal > 0
        ? Number(
            (
              (subventionEligibleAmt * effectiveSubventionRate + excessAmt * baseRatePct) /
              loanPrincipal
            ).toFixed(2)
          )
        : baseRatePct;

    return {
      effectiveEmi,
      effectiveInterest,
      effectiveTotal,
      subventionSavings,
      blendedRate,
    };
  }, [loanPrincipal, tenureMonths, baseRatePct, promptRepayment]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* 1. Per-Acre Crop ROI & Break-Even Planner */}
      <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-5 md:p-6 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold font-display text-stone-900 flex items-center gap-2">
              <Sprout className="w-4 h-4 text-[#0F5132]" />
              {lang === 'te'
                ? `${commodity.teluguName} ఎకరా సాగు ఖర్చు, బ్రేక్-ఈవెన్ & ROI గణన`
                : `${commodity.name} Per-Acre Cultivation ROI & Break-Even Planner`}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Benchmarked at live modal price ₹{latestPrice.toLocaleString('en-IN')}/q · Edit any cost line to match your farm
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] text-stone-600 font-medium">Farm Area (Acres)</span>
            <input
              type="number"
              min={0.5}
              max={100}
              step={0.5}
              value={acres}
              onChange={(e) => setAcres(Math.max(0.5, Number(e.target.value) || 0.5))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono font-semibold text-stone-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-stone-600 font-medium">Expected Yield (q/acre)</span>
            <input
              type="number"
              min={1}
              max={250}
              step={0.5}
              value={yieldPerAcre}
              onChange={(e) => setYieldPerAcre(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono font-semibold text-stone-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-stone-600 font-medium">Seeds &amp; Prep (₹/ac)</span>
            <input
              type="number"
              min={0}
              step={500}
              value={seedCost}
              onChange={(e) => setSeedCost(Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono font-semibold text-stone-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-stone-600 font-medium">Fert &amp; Crop Care (₹/ac)</span>
            <input
              type="number"
              min={0}
              step={500}
              value={fertCost}
              onChange={(e) => setFertCost(Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono font-semibold text-stone-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-stone-600 font-medium">Labour &amp; Water (₹/ac)</span>
            <input
              type="number"
              min={0}
              step={500}
              value={labourCost}
              onChange={(e) => setLabourCost(Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono font-semibold text-stone-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-stone-600 font-medium">Harvest &amp; Mandi (₹/ac)</span>
            <input
              type="number"
              min={0}
              step={500}
              value={harvestCost}
              onChange={(e) => setHarvestCost(Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono font-semibold text-stone-900"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="rounded-xl bg-[#F6F8F6] border border-stone-200 p-3">
            <div className="text-[11px] text-stone-500">Break-Even Price</div>
            <div className="text-base font-mono font-bold text-stone-900 tabular-nums mt-0.5">
              ₹{roiCalc.breakEvenPrice.toLocaleString('en-IN')}/q
            </div>
            <div className="text-[10px] font-mono text-stone-500">
              Cushion {roiCalc.marginCushionPct >= 0 ? '+' : ''}
              {roiCalc.marginCushionPct}%
            </div>
          </div>
          <div className="rounded-xl bg-[#F6F8F6] border border-stone-200 p-3">
            <div className="text-[11px] text-stone-500">Total Cost ({acres} ac)</div>
            <div className="text-base font-mono font-bold text-stone-900 tabular-nums mt-0.5">
              ₹{roiCalc.totalCost.toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] font-mono text-stone-500">
              ₹{roiCalc.costPerAcre.toLocaleString('en-IN')}/ac
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
            <div className="text-[11px] text-emerald-800">Net Profit ({acres} ac)</div>
            <div
              className={`text-base font-mono font-bold tabular-nums mt-0.5 ${
                roiCalc.netProfit >= 0 ? 'text-[#0F5132]' : 'text-rose-700'
              }`}
            >
              {roiCalc.netProfit >= 0 ? '+' : ''}₹{roiCalc.netProfit.toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] font-mono text-emerald-800">
              ₹{roiCalc.netProfitPerAcre.toLocaleString('en-IN')}/ac
            </div>
          </div>
          <div className="rounded-xl bg-[#0F5132] text-white p-3">
            <div className="text-[11px] text-emerald-200">Farm Return (ROI)</div>
            <div className="text-lg font-mono font-bold tabular-nums mt-0.5">
              {roiCalc.roiPct >= 0 ? '+' : ''}
              {roiCalc.roiPct}%
            </div>
            <div className="text-[10px] font-mono text-emerald-100">
              {roiCalc.totalQuintals} q total yield
            </div>
          </div>
        </div>
      </div>

      {/* 2. KCC & Agri-Loan Interest Subvention EMI Calculator */}
      <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 md:p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold font-display text-stone-900 flex items-center gap-2">
            <Landmark className="w-4 h-4 text-[#B45309]" />
            {lang === 'te' ? 'KCC పంట రుణం & 3% వడ్డీ రాయితీ గణన' : 'KCC Crop Loan & 3% Subvention Calculator'}
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Models prompt-repayment interest subvention (effective 4% p.a. on KCC loans up to ₹3,00,000)
          </p>
        </div>

        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] text-stone-600 font-medium">Loan Amount (₹)</span>
              <input
                type="number"
                min={10000}
                max={2000000}
                step={10000}
                value={loanPrincipal}
                onChange={(e) => setLoanPrincipal(Math.max(10000, Number(e.target.value) || 10000))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono font-semibold text-stone-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-stone-600 font-medium">Tenure (Months)</span>
              <select
                value={tenureMonths}
                onChange={(e) => setTenureMonths(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono font-semibold text-stone-900"
              >
                <option value={6}>6 Months (1 Season)</option>
                <option value={12}>12 Months (1 Year)</option>
                <option value={24}>24 Months (2 Years)</option>
                <option value={36}>36 Months (3 Years)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <label className="space-y-1">
              <span className="text-[11px] text-stone-600 font-medium">Base Interest (% p.a.)</span>
              <input
                type="number"
                min={4}
                max={16}
                step={0.5}
                value={baseRatePct}
                onChange={(e) => setBaseRatePct(Math.max(4, Math.min(16, Number(e.target.value) || 7)))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono font-semibold text-stone-900"
              />
            </label>
            <button
              type="button"
              onClick={() => setPromptRepayment(!promptRepayment)}
              className={`py-2 px-3 rounded-lg border font-semibold transition-colors cursor-pointer ${
                promptRepayment
                  ? 'bg-[#0F5132] text-white border-[#0F5132]'
                  : 'bg-stone-100 text-stone-700 border-stone-300'
              }`}
            >
              {promptRepayment ? 'KCC 3% Subvention: ON' : 'Standard Rate (No Subv.)'}
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-[#FAFBF9] border border-stone-200 p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-stone-600">Effective Blended Rate</span>
            <span className="font-mono font-bold text-[#0F5132]">{loanCalc.blendedRate}% p.a.</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-stone-600">Estimated Monthly EMI</span>
            <span className="font-mono text-base font-bold text-stone-900 tabular-nums">
              ₹{loanCalc.effectiveEmi.toLocaleString('en-IN')}/mo
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-stone-600">Total Interest Payable</span>
            <span className="font-mono font-semibold text-stone-800 tabular-nums">
              ₹{loanCalc.effectiveInterest.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-stone-200">
            <span className="font-semibold text-emerald-900">Govt 3% Subvention Saved</span>
            <span className="font-mono font-bold text-[#0F5132] tabular-nums">
              ₹{loanCalc.subventionSavings.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
