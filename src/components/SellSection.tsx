import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Calculator,
  Check,
  ExternalLink,
  Package,
  ShieldCheck,
  Store,
  Trash2,
  Volume2,
} from 'lucide-react';
import { CommodityInfo, DistrictInfo, SeasonType, StateName } from '../data/masterData';
import { Lang, t } from '../data/i18n';
import { FiveYearAnalysis } from '../lib/analyticsEngine';
import { InsuranceDraftDoc, ProduceListingDoc } from '../lib/firestoreRepo';
import { speakBilingual } from '../lib/liveApi';
import { FarmFinancePanel } from './FarmFinancePanel';
import { BuyerMarketplacePanel, WorkspaceRole } from './BuyerMarketplacePanel';

interface SellSectionProps {
  lang: Lang;
  role: WorkspaceRole;
  onRoleChange: (role: WorkspaceRole) => void;
  stateName: StateName;
  district: DistrictInfo;
  mandi: string;
  commodity: CommodityInfo;
  latestPrice: number;
  fiveYear: FiveYearAnalysis;
  listings: ProduceListingDoc[];
  insuranceDrafts: InsuranceDraftDoc[];
  isSignedIn: boolean;
  onSignIn: () => void;
  onCreateListing: (input: Omit<ProduceListingDoc, 'id' | 'ownerId' | 'status'>) => Promise<void>;
  onCloseListing: (id: string, status: 'sold' | 'closed') => Promise<void>;
  onDeleteListing: (id: string) => Promise<void>;
  onCreateInsuranceDraft: (input: Omit<InsuranceDraftDoc, 'id' | 'ownerId' | 'status'>) => Promise<void>;
  onDeleteInsuranceDraft: (id: string) => Promise<void>;
}

export const SellSection: React.FC<SellSectionProps> = ({
  lang,
  role,
  onRoleChange,
  stateName,
  district,
  mandi,
  commodity,
  latestPrice,
  fiveYear,
  listings,
  insuranceDrafts,
  isSignedIn,
  onSignIn,
  onCreateListing,
  onCloseListing,
  onDeleteListing,
  onCreateInsuranceDraft,
  onDeleteInsuranceDraft,
}) => {
  // 1. Direct-Sell Listing Form
  const [qtyQ, setQtyQ] = useState('25');
  const [askPrice, setAskPrice] = useState(String(Math.round(latestPrice * 1.04)));
  const [grade, setGrade] = useState<'FAQ' | 'Grade A' | 'Superfine' | 'Organic'>('Grade A');
  const [phone, setPhone] = useState('');
  const [listNotes, setListNotes] = useState('');
  const [listSaving, setListSaving] = useState(false);

  // 2. Intermediary vs Direct-to-Industry Net Profit Calculator (Module 7 Complete)
  const [calcQty, setCalcQty] = useState(20);
  const [mandiPriceInput, setMandiPriceInput] = useState(latestPrice);
  const [directBuyerPrice, setDirectBuyerPrice] = useState(Math.round(latestPrice * 1.05));
  const [commissionPct, setCommissionPct] = useState(6.0);
  const [loadingPerQ, setLoadingPerQ] = useState(30);
  const [mandiTransportRs, setMandiTransportRs] = useState(1000);
  const [directTransportRs, setDirectTransportRs] = useState(2500);
  const [packagingRs, setPackagingRs] = useState(600);
  const [storageFeeRs, setStorageFeeRs] = useState(0);
  const [otherExpenseRs, setOtherExpenseRs] = useState(0);
  const [cultivationCostRs, setCultivationCostRs] = useState(30000);

  const profitComparison = useMemo(() => {
    const grossMandi = Math.round(calcQty * mandiPriceInput);
    const commissionRs = Math.round(grossMandi * (commissionPct / 100));
    const loadingRs = Math.round(calcQty * loadingPerQ);
    const totalMandiExpenses = commissionRs + loadingRs + mandiTransportRs + packagingRs + storageFeeRs + otherExpenseRs;
    const netMandi = Math.round(grossMandi - totalMandiExpenses);
    const finalMandiProfit = Math.round(netMandi - cultivationCostRs);

    const grossDirect = Math.round(calcQty * directBuyerPrice);
    const totalDirectExpenses = loadingRs + directTransportRs + packagingRs + storageFeeRs + otherExpenseRs;
    const netDirect = Math.round(grossDirect - totalDirectExpenses);
    const finalDirectProfit = Math.round(netDirect - cultivationCostRs);

    const extraProfit = netDirect - netMandi;
    const recommendedChannel =
      extraProfit > 0 ? 'Direct-to-Industry Selling' : extraProfit < 0 ? 'Mandi / Intermediary Channel' : 'Equal Net Income';

    return {
      grossMandi,
      commissionRs,
      totalMandiExpenses,
      netMandi,
      finalMandiProfit,
      grossDirect,
      totalDirectExpenses,
      netDirect,
      finalDirectProfit,
      extraProfit,
      recommendedChannel,
    };
  }, [
    calcQty,
    mandiPriceInput,
    directBuyerPrice,
    commissionPct,
    loadingPerQ,
    mandiTransportRs,
    directTransportRs,
    packagingRs,
    storageFeeRs,
    otherExpenseRs,
    cultivationCostRs,
  ]);

  // 3. Store Now vs Sell Today Calculator
  const [storeQty, setStoreQty] = useState(40);
  const [holdMonths, setHoldMonths] = useState(3);
  const [storageRate, setStorageRate] = useState(commodity.storageCostPerQPerMonth);
  const [shrinkagePct, setShrinkagePct] = useState(commodity.category === 'Vegetable' || commodity.category === 'Fruit' ? 8 : 2.5);
  const [interestAnnualPct, setInterestAnnualPct] = useState(9.0);
  const [expectedFuturePrice, setExpectedFuturePrice] = useState(
    Math.max(latestPrice, fiveYear.bestSellingMonth.avgPrice)
  );

  const storeComparison = useMemo(() => {
    const sellTodayNet = Math.round(storeQty * latestPrice);
    const survivingQty = storeQty * (1 - shrinkagePct / 100);
    const futureGross = survivingQty * expectedFuturePrice;
    const storageCost = storeQty * storageRate * holdMonths;
    const financeCost = sellTodayNet * (interestAnnualPct / 100) * (holdMonths / 12);
    const storeNet = Math.round(futureGross - storageCost - financeCost);
    const advantage = storeNet - sellTodayNet;
    return {
      sellTodayNet,
      storageCost: Math.round(storageCost),
      financeCost: Math.round(financeCost),
      storeNet,
      advantage,
    };
  }, [storeQty, latestPrice, shrinkagePct, expectedFuturePrice, storageRate, holdMonths, interestAnnualPct]);

  // 4. PMFBY Crop Insurance Summary Builder
  const [farmerName, setFarmerName] = useState('');
  const [insSeason, setInsSeason] = useState<SeasonType>(commodity.season);
  const [areaAcres, setAreaAcres] = useState(3.5);
  const [insSaving, setInsSaving] = useState(false);

  const pmfbyRatePct = insSeason === 'Kharif' ? 2.0 : insSeason === 'Rabi' ? 1.5 : 5.0;
  const sumInsuredRs = Math.round(areaAcres * commodity.pmfbySumInsuredPerAcre);
  const farmerPremiumRs = Math.round(sumInsuredRs * (pmfbyRatePct / 100));

  const handleListingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    setListSaving(true);
    try {
      await onCreateListing({
        state: stateName,
        district: district.name,
        mandi,
        commodityId: commodity.id,
        quantityQuintals: Number(qtyQ),
        askingPriceRsQ: Number(askPrice),
        grade,
        contactPhone: phone.trim() || '9848000000',
        notes: listNotes,
      });
      setListNotes('');
    } finally {
      setListSaving(false);
    }
  };

  const handleInsuranceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    if (!farmerName.trim()) return;
    setInsSaving(true);
    try {
      await onCreateInsuranceDraft({
        farmerName: farmerName.trim(),
        state: stateName,
        district: district.name,
        commodityId: commodity.id,
        season: insSeason,
        areaAcres,
        sumInsuredRs,
        farmerPremiumRs,
      });
      setFarmerName('');
    } finally {
      setInsSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Calculators Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Intermediary vs Direct-to-Industry */}
        <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold font-display text-stone-900">
                {t(lang, 'profitCalc')}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Compare APMC commission-agent sale vs direct mill/FPO/exporter contract
              </p>
            </div>
            <Calculator className="w-5 h-5 text-[#0F5132] shrink-0" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-stone-500">Quantity (q)</span>
              <input
                type="number"
                min={1}
                value={calcQty}
                onChange={(e) => setCalcQty(Math.max(1, Number(e.target.value)))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Mandi Price (₹/q)</span>
              <input
                type="number"
                min={100}
                value={mandiPriceInput}
                onChange={(e) => setMandiPriceInput(Math.max(0, Number(e.target.value)))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Buyer Price (₹/q)</span>
              <input
                type="number"
                min={100}
                value={directBuyerPrice}
                onChange={(e) => setDirectBuyerPrice(Math.max(0, Number(e.target.value)))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Commission (%)</span>
              <input
                type="number"
                step="0.5"
                min={0}
                max={15}
                value={commissionPct}
                onChange={(e) => setCommissionPct(Math.max(0, Number(e.target.value)))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Loading/Unloading (₹/q)</span>
              <input
                type="number"
                min={0}
                value={loadingPerQ}
                onChange={(e) => setLoadingPerQ(Math.max(0, Number(e.target.value)))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Mandi Transport (₹)</span>
              <input
                type="number"
                min={0}
                value={mandiTransportRs}
                onChange={(e) => setMandiTransportRs(Math.max(0, Number(e.target.value)))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Direct Transport (₹)</span>
              <input
                type="number"
                min={0}
                value={directTransportRs}
                onChange={(e) => setDirectTransportRs(Math.max(0, Number(e.target.value)))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Packaging &amp; Storage (₹)</span>
              <input
                type="number"
                min={0}
                value={packagingRs + storageFeeRs}
                onChange={(e) => {
                  setPackagingRs(Math.max(0, Number(e.target.value)));
                  setStorageFeeRs(0);
                }}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Other + Cultivation (₹)</span>
              <input
                type="number"
                min={0}
                value={cultivationCostRs + otherExpenseRs}
                onChange={(e) => {
                  setCultivationCostRs(Math.max(0, Number(e.target.value)));
                  setOtherExpenseRs(0);
                }}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-stone-100 font-mono tabular-nums text-xs">
            <div className="p-3 rounded-lg bg-[#F6F8F6] space-y-0.5">
              <div className="font-sans text-[11px] text-stone-500">Intermediary Net</div>
              <div className="text-base font-bold text-stone-900">
                ₹{profitComparison.netMandi.toLocaleString('en-IN')}
              </div>
              <div className="font-sans text-[10px] text-stone-500">
                Gross ₹{profitComparison.grossMandi.toLocaleString('en-IN')} · Exp ₹{profitComparison.totalMandiExpenses.toLocaleString('en-IN')}
              </div>
              <div className="font-sans text-[10px] font-semibold text-stone-700">
                Final Profit: ₹{profitComparison.finalMandiProfit.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-emerald-50 space-y-0.5">
              <div className="font-sans text-[11px] text-emerald-800">Direct-to-Industry</div>
              <div className="text-base font-bold text-emerald-950">
                ₹{profitComparison.netDirect.toLocaleString('en-IN')}
              </div>
              <div className="font-sans text-[10px] text-emerald-700">
                Gross ₹{profitComparison.grossDirect.toLocaleString('en-IN')} · Exp ₹{profitComparison.totalDirectExpenses.toLocaleString('en-IN')}
              </div>
              <div className="font-sans text-[10px] font-semibold text-emerald-900">
                Final Profit: ₹{profitComparison.finalDirectProfit.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-amber-50 space-y-0.5">
              <div className="font-sans text-[11px] text-amber-900">Difference</div>
              <div
                className={`text-base font-bold ${
                  profitComparison.extraProfit >= 0 ? 'text-emerald-800' : 'text-rose-700'
                }`}
              >
                {profitComparison.extraProfit >= 0 ? '+' : ''}₹{profitComparison.extraProfit.toLocaleString('en-IN')}
              </div>
              <div className="font-sans text-[10px] font-semibold text-amber-950">
                Recommended: {profitComparison.recommendedChannel}
              </div>
            </div>
          </div>
        </div>

        {/* Store Now vs Sell Today */}
        <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold font-display text-stone-900">
                {t(lang, 'storeVsSell')}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Seasonal peak ({fiveYear.bestSellingMonth.label}: ₹{fiveYear.bestSellingMonth.avgPrice}/q) vs holding cost &amp; shrinkage
              </p>
            </div>
            <Store className="w-5 h-5 text-amber-700 shrink-0" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-stone-500">Quantity (q)</span>
              <input
                type="number"
                min={1}
                value={storeQty}
                onChange={(e) => setStoreQty(Math.max(1, Number(e.target.value)))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Hold (Months)</span>
              <input
                type="number"
                min={1}
                max={12}
                value={holdMonths}
                onChange={(e) => setHoldMonths(Math.max(1, Number(e.target.value)))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Storage ₹/q/mo</span>
              <input
                type="number"
                min={0}
                value={storageRate}
                onChange={(e) => setStorageRate(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Shrinkage (%)</span>
              <input
                type="number"
                step="0.5"
                min={0}
                max={40}
                value={shrinkagePct}
                onChange={(e) => setShrinkagePct(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Interest (% p.a.)</span>
              <input
                type="number"
                step="0.5"
                min={0}
                max={24}
                value={interestAnnualPct}
                onChange={(e) => setInterestAnnualPct(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Target Price ₹/q</span>
              <input
                type="number"
                min={100}
                value={expectedFuturePrice}
                onChange={(e) => setExpectedFuturePrice(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-stone-100 font-mono tabular-nums">
            <div className="p-3 rounded-lg bg-[#F6F8F6]">
              <div className="font-sans text-[11px] text-stone-500">Sell Today</div>
              <div className="text-base font-bold text-stone-900 mt-0.5">
                ₹{storeComparison.sellTodayNet.toLocaleString('en-IN')}
              </div>
              <div className="font-sans text-[10px] text-stone-500">@ ₹{latestPrice.toLocaleString('en-IN')}/q</div>
            </div>
            <div className="p-3 rounded-lg bg-[#F6F8F6]">
              <div className="font-sans text-[11px] text-stone-500">Store Net</div>
              <div className="text-base font-bold text-stone-900 mt-0.5">
                ₹{storeComparison.storeNet.toLocaleString('en-IN')}
              </div>
              <div className="font-sans text-[10px] text-stone-500">
                Cost ₹{(storeComparison.storageCost + storeComparison.financeCost).toLocaleString('en-IN')}
              </div>
            </div>
            <div
              className={`p-3 rounded-lg ${
                storeComparison.advantage >= 0 ? 'bg-emerald-50' : 'bg-rose-50'
              }`}
            >
              <div className="font-sans text-[11px] text-stone-600">Verdict</div>
              <div
                className={`text-base font-bold mt-0.5 ${
                  storeComparison.advantage >= 0 ? 'text-emerald-900' : 'text-rose-800'
                }`}
              >
                {storeComparison.advantage >= 0 ? '+' : ''}₹{storeComparison.advantage.toLocaleString('en-IN')}
              </div>
              <div className="font-sans text-[10px] font-semibold">
                {storeComparison.advantage >= 0 ? 'Favour Storing' : 'Favour Selling Today'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Direct-Sell Produce Listings + PMFBY Insurance Summary Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold font-display text-stone-900">
                {t(lang, 'directListings')}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Publish your lot details for {commodity.name} at {mandi} (stored in your private Firestore workspace)
              </p>
            </div>
            <Package className="w-5 h-5 text-[#0F5132] shrink-0" />
          </div>

          <form onSubmit={handleListingSubmit} className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-stone-500">Quantity (q)</span>
              <input
                type="number"
                required
                min={1}
                value={qtyQ}
                onChange={(e) => setQtyQ(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Asking ₹/q</span>
              <input
                type="number"
                required
                min={100}
                value={askPrice}
                onChange={(e) => setAskPrice(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Grade</span>
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value as 'FAQ' | 'Grade A' | 'Superfine' | 'Organic')}
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
              >
                <option value="FAQ">FAQ</option>
                <option value="Grade A">Grade A</option>
                <option value="Superfine">Superfine</option>
                <option value="Organic">Organic</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Contact Phone</span>
              <input
                type="tel"
                required
                minLength={6}
                maxLength={20}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98480XXXXX"
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono"
              />
            </label>
            <input
              type="text"
              maxLength={380}
              value={listNotes}
              onChange={(e) => setListNotes(e.target.value)}
              placeholder="Moisture %, variety (e.g., Teja / BPT 5204 / Desi), pickup window..."
              className="col-span-2 sm:col-span-3 rounded-lg border border-stone-300 px-3 py-2"
            />
            <button
              type="submit"
              disabled={listSaving}
              className="col-span-2 sm:col-span-1 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white font-semibold py-2 px-3 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSignedIn ? (listSaving ? '...' : 'Publish Lot') : t(lang, 'signIn')}
            </button>
          </form>

          {listings.length === 0 ? (
            <div className="text-xs text-stone-500 pt-2 border-t border-stone-100">
              {isSignedIn
                ? 'No direct-sell lots posted yet. Create your first produce listing above.'
                : 'Sign in with Google to save and track your direct-sell lots.'}
            </div>
          ) : (
            <div className="divide-y divide-stone-100 border-t border-stone-100 max-h-56 overflow-y-auto">
              {listings.map((item) => (
                <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-stone-900">
                      {item.commodityId.replace('_', ' ')} · {item.quantityQuintals} q ·{' '}
                      <span className="font-mono text-emerald-900">₹{item.askingPriceRsQ.toLocaleString('en-IN')}/q</span>
                    </div>
                    <div className="text-[11px] text-stone-500">
                      {item.mandi} ({item.district}) · {item.grade} · Status: <strong>{item.status.toUpperCase()}</strong>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {item.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => onCloseListing(item.id, 'sold')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-300 text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        Mark Sold
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteListing(item.id)}
                      className="p-1 text-stone-400 hover:text-rose-700 cursor-pointer"
                      aria-label="Delete listing"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* PMFBY Crop Insurance Summary Builder */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold font-display text-stone-900">
                {t(lang, 'pmfbyBuilder')}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Estimate farmer premium &amp; prepare enrollment summary
              </p>
            </div>
            <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0" />
          </div>

          <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-950 leading-relaxed flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <strong>Status: Prepared, NOT submitted</strong>
              <button
                type="button"
                onClick={() =>
                  speakBilingual(
                    lang === 'te'
                      ? `${commodity.teluguName} పంట బీమా అంచనా సిద్ధమైంది. ${areaAcres} ఎకరాలకు బీమా మొత్తం ₹${sumInsuredRs}, రైతు వాటా ప్రీమియం ₹${farmerPremiumRs}. ఇది ఇంకా సమర్పించబడలేదు; అధికారిక PMFBY పోర్టల్‌లో పూర్తి చేయండి.`
                      : `Your PMFBY details for ${commodity.name} over ${areaAcres} acres are prepared. Estimated sum insured is ₹${sumInsuredRs}, farmer premium share is ₹${farmerPremiumRs} at ${pmfbyRatePct} percent. Your application is NOT yet submitted; please proceed to the official pmfby.gov.in portal.`,
                    lang
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-amber-300 text-amber-950 font-semibold cursor-pointer"
              >
                <Volume2 className="w-3 h-3 text-[#0F5132]" />
                {lang === 'te' ? 'తెలుగులో వినండి' : 'Read Aloud'}
              </button>
            </div>
            <span>{t(lang, 'pmfbyNotice')}</span>
            <a
              href="https://pmfby.gov.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#0F5132] hover:underline w-fit"
            >
              Proceed to Official PMFBY Portal (pmfby.gov.in)
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <form onSubmit={handleInsuranceSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="col-span-2 space-y-1">
                <span className="text-stone-500">Farmer Full Name</span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={farmerName}
                  onChange={(e) => setFarmerName(e.target.value)}
                  placeholder="As on Pattadar Passbook / Aadhaar"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-stone-500">Season</span>
                <select
                  value={insSeason}
                  onChange={(e) => setInsSeason(e.target.value as SeasonType)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
                >
                  <option value="Kharif">Kharif (2%)</option>
                  <option value="Rabi">Rabi (1.5%)</option>
                  <option value="Horticultural">Horticultural (5%)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-stone-500">Insured Area (Acres)</span>
                <input
                  type="number"
                  step="0.25"
                  min={0.25}
                  max={500}
                  value={areaAcres}
                  onChange={(e) => setAreaAcres(Math.max(0.25, Number(e.target.value)))}
                  className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-[#F6F8F6] font-mono tabular-nums">
              <div>
                <div className="font-sans text-[11px] text-stone-500">Est. Sum Insured</div>
                <div className="text-sm font-bold text-stone-900">₹{sumInsuredRs.toLocaleString('en-IN')}</div>
              </div>
              <div>
                <div className="font-sans text-[11px] text-stone-500">Farmer Share ({pmfbyRatePct}%)</div>
                <div className="text-sm font-bold text-emerald-900">₹{farmerPremiumRs.toLocaleString('en-IN')}</div>
              </div>
            </div>

            <button
              type="submit"
              disabled={insSaving}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSignedIn ? (insSaving ? 'Saving...' : 'Save Preparation Draft (NOT Submitted)') : t(lang, 'signIn')}
            </button>
          </form>

          {insuranceDrafts.length > 0 && (
            <div className="divide-y divide-stone-100 border-t border-stone-100 max-h-40 overflow-y-auto">
              {insuranceDrafts.map((dr) => (
                <div key={dr.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-stone-900 truncate">
                      {dr.farmerName} · {dr.areaAcres} ac ({dr.season})
                    </div>
                    <div className="text-[11px] text-stone-500 font-mono">
                      Prem ₹{dr.farmerPremiumRs.toLocaleString('en-IN')} · Prepared, NOT submitted
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteInsuranceDraft(dr.id)}
                    className="p-1 text-stone-400 hover:text-rose-700 cursor-pointer shrink-0"
                    aria-label="Delete draft"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Eligibility, Document Checklist & 4-Step Claim Guidance (Module 13) */}
          <div className="rounded-lg bg-[#F6F8F6] border border-stone-200 p-3 space-y-2 text-[11px] text-stone-700">
            <div>
              <strong className="text-stone-900">Eligibility:</strong> Loanee &amp; non-loanee farmers (owners, tenant farmers, sharecroppers) growing state-notified crops before the seasonal cut-off date.
            </div>
            <div>
              <strong className="text-stone-900">Required Documents:</strong> Land record / Pattadar Passbook (or lease agreement), Aadhaar card, Bank passbook, and Sowing certificate (kept off this app for DPDP privacy; submit only on official portal).
            </div>
            <div>
              <strong className="text-stone-900">4-Step Claim Procedure:</strong> (1) Report localized crop loss within <strong>72 hours</strong> via Krishi Rakshak Helpline <strong>14447</strong> or pmfby.gov.in; (2) Joint field survey by insurer &amp; local agriculture officer; (3) Yield/loss assessment; (4) Direct Benefit Transfer (DBT) to Aadhaar-seeded bank account.
            </div>
          </div>
        </div>
      </div>

      {/* Verified Farmer-to-Industry Buyer Marketplace & Admin Verification Hub (FR4 & FR5) */}
      <BuyerMarketplacePanel
        lang={lang}
        role={role}
        onRoleChange={onRoleChange}
        stateName={stateName}
        district={district}
        commodity={commodity}
        latestPrice={latestPrice}
        farmerListings={listings}
      />

      {/* Per-Acre Cultivation ROI & KCC 3% Interest Subvention Calculator */}
      <FarmFinancePanel lang={lang} commodity={commodity} latestPrice={latestPrice} />
    </motion.div>
  );
};
