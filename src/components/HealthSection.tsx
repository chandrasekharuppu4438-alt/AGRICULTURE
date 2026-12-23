import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FlaskConical,
  Save,
  Snowflake,
  Trash2,
} from 'lucide-react';
import { CommodityInfo, DistrictInfo, StateName } from '../data/masterData';
import { Lang, t } from '../data/i18n';
import { SoilReportDoc } from '../lib/firestoreRepo';
import { requestLeafScreening } from '../lib/liveApi';

interface HealthSectionProps {
  lang: Lang;
  stateName: StateName;
  district: DistrictInfo;
  commodity: CommodityInfo;
  soilReports: SoilReportDoc[];
  isSignedIn: boolean;
  onSignIn: () => void;
  onSaveSoilReport: (report: Omit<SoilReportDoc, 'id' | 'ownerId'>) => Promise<void>;
  onDeleteSoilReport: (id: string) => Promise<void>;
}

function evaluateRange(val: number, min: number, max: number): { status: 'Low' | 'Optimal' | 'High'; cls: string } {
  if (val < min) return { status: 'Low', cls: 'text-amber-800 font-semibold' };
  if (val > max) return { status: 'High', cls: 'text-rose-700 font-semibold' };
  return { status: 'Optimal', cls: 'text-emerald-700 font-semibold' };
}

export const HealthSection: React.FC<HealthSectionProps> = ({
  lang,
  stateName,
  district,
  commodity,
  soilReports,
  isSignedIn,
  onSignIn,
  onSaveSoilReport,
  onDeleteSoilReport,
}) => {
  const [heroFallback, setHeroFallback] = useState(false);

  // Leaf Photo Screening State
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string>('image/jpeg');
  const [screeningLoading, setScreeningLoading] = useState(false);
  const [screeningResult, setScreeningResult] = useState<string>('');
  const [screeningError, setScreeningError] = useState<string | null>(null);

  // Soil Health Card Rule Checker State
  const latestSoil = soilReports[0] || null;
  const [testDate, setTestDate] = useState<string>(
    latestSoil?.testDate || new Date().toISOString().slice(0, 10)
  );
  const [nitrogen, setNitrogen] = useState<number>(latestSoil?.nitrogen ?? 235);
  const [phosphorus, setPhosphorus] = useState<number>(latestSoil?.phosphorus ?? 28);
  const [potassium, setPotassium] = useState<number>(latestSoil?.potassium ?? 240);
  const [ph, setPh] = useState<number>(latestSoil?.ph ?? 6.8);
  const [ec, setEc] = useState<number>(latestSoil?.ec ?? 0.7);
  const [moisture, setMoisture] = useState<number>(latestSoil?.moisture ?? 62);
  const [soilSaving, setSoilSaving] = useState(false);

  const isSoilOver2YearsOld = useMemo(() => {
    const parsed = new Date(`${testDate}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return false;
    const diffDays = (Date.now() - parsed.getTime()) / 86400000;
    return diffDays > 730;
  }, [testDate]);

  const soilChecks = useMemo(() => {
    const st = commodity.soilTargets;
    return [
      {
        label: 'Nitrogen (N)',
        unit: 'kg/ha',
        value: nitrogen,
        target: `${st.nMin}–${st.nMax}`,
        ...evaluateRange(nitrogen, st.nMin, st.nMax),
      },
      {
        label: 'Phosphorus (P)',
        unit: 'kg/ha',
        value: phosphorus,
        target: `${st.pMin}–${st.pMax}`,
        ...evaluateRange(phosphorus, st.pMin, st.pMax),
      },
      {
        label: 'Potassium (K)',
        unit: 'kg/ha',
        value: potassium,
        target: `${st.kMin}–${st.kMax}`,
        ...evaluateRange(potassium, st.kMin, st.kMax),
      },
      {
        label: 'Soil pH',
        unit: 'pH',
        value: ph,
        target: `${st.phMin}–${st.phMax}`,
        ...evaluateRange(ph, st.phMin, st.phMax),
      },
      {
        label: 'Electrical Cond. (EC)',
        unit: 'dS/m',
        value: ec,
        target: `≤ ${st.ecMax}`,
        status: ec > st.ecMax ? ('High' as const) : ('Optimal' as const),
        cls: ec > st.ecMax ? 'text-rose-700 font-semibold' : 'text-emerald-700 font-semibold',
      },
      {
        label: 'Moisture',
        unit: '%',
        value: moisture,
        target: `${st.moistureMin}–${st.moistureMax}%`,
        ...evaluateRange(moisture, st.moistureMin, st.moistureMax),
      },
    ];
  }, [commodity.soilTargets, nitrogen, phosphorus, potassium, ph, ec, moisture]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setScreeningError('Please select a JPEG, PNG, or WebP leaf photo.');
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      setScreeningError('Image size must be under 4.5 MB.');
      return;
    }
    setScreeningError(null);
    setImageMime(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      setImageBase64(b64);
    };
    reader.readAsDataURL(file);
  };

  const handleRunScreening = async () => {
    if (!imageBase64) return;
    setScreeningLoading(true);
    setScreeningError(null);
    try {
      const soilContext = {
        testDate,
        nitrogenKgHa: nitrogen,
        phosphorusKgHa: phosphorus,
        potassiumKgHa: potassium,
        ph,
        ecDsM: ec,
        moisturePct: moisture,
        retestOverdueWarning: isSoilOver2YearsOld,
        ruleFlags: soilChecks.map((c) => `${c.label}: ${c.value} (${c.status})`),
      };
      const result = await requestLeafScreening({
        imageBase64,
        mimeType: imageMime,
        cropName: `${commodity.name} (${commodity.teluguName})`,
        district: district.name,
        state: stateName,
        lang,
        soilReport: soilContext,
      });
      setScreeningResult(result);
    } catch (err) {
      setScreeningError(err instanceof Error ? err.message : 'Leaf screening failed.');
    } finally {
      setScreeningLoading(false);
    }
  };

  const handleSaveSoil = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    setSoilSaving(true);
    try {
      const flagged = soilChecks.filter((c) => c.status !== 'Optimal').map((c) => `${c.label} ${c.status}`);
      const summaryNote =
        flagged.length > 0
          ? `Flags: ${flagged.join(', ')}${isSoilOver2YearsOld ? ' · Retest >2 yrs overdue' : ''}`
          : 'All soil card metrics within target band.';
      await onSaveSoilReport({
        district: district.name,
        commodityId: commodity.id,
        testDate,
        nitrogen,
        phosphorus,
        potassium,
        ph,
        ec,
        moisture,
        summaryNote,
      });
    } finally {
      setSoilSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Leaf Screening + Visual Reference */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold font-display text-stone-900">
                {t(lang, 'leafScreening')}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Upload a leaf photo for {commodity.name}; Gemini combines visual symptoms with your Soil Health Card values below.
              </p>
            </div>
            <Camera className="w-5 h-5 text-[#0F5132] shrink-0" />
          </div>

          <div className="flex flex-col sm:flex-row items-stretch gap-4">
            <label className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-stone-300 hover:border-[#0F5132] rounded-xl p-5 text-center cursor-pointer transition-colors bg-[#F6F8F6] min-h-[170px]">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Uploaded leaf sample"
                  className="max-h-40 rounded-lg object-contain"
                />
              ) : (
                <div className="space-y-1.5">
                  <Camera className="w-6 h-6 mx-auto text-stone-400" />
                  <div className="text-xs font-semibold text-stone-800">
                    {lang === 'te' ? 'ఆకు ఫోటోను అప్‌లోడ్ చేయండి (JPEG/PNG)' : 'Upload Leaf Photo (JPEG, PNG, WebP)'}
                  </div>
                  <div className="text-[11px] text-stone-500">Daylight close-up of affected foliage · Max 4.5 MB</div>
                </div>
              )}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <div className="sm:w-52 flex flex-col justify-between gap-3">
              <div className="rounded-xl overflow-hidden border border-stone-200 h-28 bg-emerald-950/5">
                {!heroFallback ? (
                  <img
                    src="/src/assets/images/crop_leaf_agronomy_1798051121315.jpg"
                    alt="Healthy crop foliage and black cotton soil reference"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroFallback(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-emerald-800 to-amber-700" />
                )}
              </div>
              <button
                type="button"
                disabled={!imageBase64 || screeningLoading}
                onClick={handleRunScreening}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-45 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {screeningLoading
                  ? lang === 'te'
                    ? 'విశ్లేషిస్తోంది...'
                    : 'Analyzing Leaf + Soil...'
                  : lang === 'te'
                  ? 'జెమినితో ఆకు పరీక్షించండి'
                  : 'Run Gemini Vision Screening'}
              </button>
            </div>
          </div>

          {screeningError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {screeningError}
            </div>
          )}

          {screeningResult && (
            <div className="p-4 rounded-xl bg-[#F6F8F6] border border-stone-200 text-sm text-stone-800 whitespace-pre-wrap leading-relaxed">
              {screeningResult}
            </div>
          )}

          <p className="text-[11px] text-stone-500 border-t border-stone-100 pt-3">
            Advisory Notice: Multimodal leaf screening is preliminary decision support and NOT a formal pathology lab diagnosis. Confirm before purchasing pesticides at your Rythu Bharosa Kendra (RBK) or KVK.
          </p>
        </div>

        {/* Harvest & Cold Storage Guide */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold font-display text-stone-900">
                  {t(lang, 'harvestGuide')}
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  {commodity.name} · {commodity.teluguName} ({commodity.season})
                </p>
              </div>
              <Snowflake className="w-5 h-5 text-sky-700 shrink-0" />
            </div>

            <div className="space-y-3 text-xs leading-relaxed">
              <div className="p-3.5 rounded-lg bg-[#F6F8F6] border border-stone-200/80 space-y-1">
                <div className="font-semibold text-stone-900">
                  {lang === 'te' ? 'కోతకు సరైన లక్షణాలు' : 'Optimal Harvest Signs'}
                </div>
                <p className="text-stone-700">
                  {lang === 'te' ? commodity.harvestSignsTe : commodity.harvestSignsEn}
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-[#F6F8F6] border border-stone-200/80 space-y-1">
                <div className="font-semibold text-stone-900">
                  {lang === 'te' ? 'నిల్వ & కోల్డ్ స్టోరేజ్ సూచనలు' : 'Post-Harvest & Cold Storage Protocol'}
                </div>
                <p className="text-stone-700">
                  {lang === 'te' ? commodity.storageAdviceTe : commodity.storageAdviceEn}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-stone-100 text-xs font-mono tabular-nums">
            <div>
              <div className="font-sans text-[11px] text-stone-500">Cold Storage Temp</div>
              <div className="font-bold text-stone-900 mt-0.5">{commodity.coldStorageTempC}</div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-stone-500">Relative Humidity</div>
              <div className="font-bold text-stone-900 mt-0.5">{commodity.coldStorageRhPct}</div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-stone-500">Typical Shelf Life</div>
              <div className="font-bold text-stone-900 mt-0.5">{commodity.shelfLifeDays} days</div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-stone-500">Est. Storage Rent</div>
              <div className="font-bold text-emerald-900 mt-0.5">₹{commodity.storageCostPerQPerMonth}/q/mo</div>
            </div>
          </div>
        </div>
      </div>

      {/* Soil Health Card Rule Checker (Firestore persisted) */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold font-display text-stone-900">
              {t(lang, 'soilHealthCard')} · {commodity.name} Target Ranges
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Enter your Soil Health Card metrics (N/P/K kg/ha, pH, EC dS/m, Moisture %) for instant rule validation
            </p>
          </div>
          <FlaskConical className="w-5 h-5 text-amber-700 shrink-0" />
        </div>

        {isSoilOver2YearsOld && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>Soil Retest Overdue (&gt;2 Years Old):</strong> Your Soil Health Card test date ({testDate}) is more than 2 years old. Collect a fresh composite soil sample and submit at your nearest AP/TS Mandal Soil Testing Lab or RBK before heavy fertilizer application.
            </div>
          </div>
        )}

        <form onSubmit={handleSaveSoil} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-stone-500">Test Date</span>
            <input
              type="date"
              required
              value={testDate}
              onChange={(e) => setTestDate(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono text-stone-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-stone-500">N (kg/ha)</span>
            <input
              type="number"
              min={0}
              max={2000}
              value={nitrogen}
              onChange={(e) => setNitrogen(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-stone-500">P (kg/ha)</span>
            <input
              type="number"
              min={0}
              max={1000}
              value={phosphorus}
              onChange={(e) => setPhosphorus(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-stone-500">K (kg/ha)</span>
            <input
              type="number"
              min={0}
              max={2000}
              value={potassium}
              onChange={(e) => setPotassium(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-stone-500">pH (3–11)</span>
            <input
              type="number"
              step="0.1"
              min={3}
              max={11}
              value={ph}
              onChange={(e) => setPh(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-stone-500">EC (dS/m)</span>
            <input
              type="number"
              step="0.1"
              min={0}
              max={20}
              value={ec}
              onChange={(e) => setEc(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-stone-500">Moisture (%)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={moisture}
              onChange={(e) => setMoisture(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
            />
          </label>

          <div className="col-span-2 sm:col-span-4 lg:col-span-7 flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="submit"
              disabled={soilSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {isSignedIn ? (soilSaving ? 'Saving...' : 'Save Soil Report to Firestore') : t(lang, 'signIn')}
            </button>
            <span className="text-[11px] text-stone-500">
              Soil rule hints are general reference bounds—follow soil laboratory prescription slips for exact fertilizer dosage.
            </span>
          </div>
        </form>

        {/* Live Rule Evaluation Table */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-stone-100">
          {soilChecks.map((chk) => (
            <div key={chk.label} className="rounded-lg bg-[#F6F8F6] border border-stone-200/80 p-3 space-y-1">
              <div className="text-[11px] text-stone-500">{chk.label}</div>
              <div className="text-base font-bold font-mono tabular-nums text-stone-900">
                {chk.value} <span className="text-[10px] font-normal text-stone-500">{chk.unit}</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-stone-500 font-mono">Target {chk.target}</span>
                <span className={chk.cls}>{chk.status}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Saved Soil Reports History */}
        {soilReports.length > 0 && (
          <div className="pt-3 border-t border-stone-100 space-y-2">
            <div className="text-xs font-semibold text-stone-700">Saved Soil Health Reports</div>
            <div className="divide-y divide-stone-100">
              {soilReports.map((sr) => (
                <div key={sr.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-stone-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="font-mono">{sr.testDate}</span>
                    <span>· {sr.district} · N:{sr.nitrogen} P:{sr.phosphorus} K:{sr.potassium} pH:{sr.ph}</span>
                    <span className="text-stone-500">— {sr.summaryNote}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteSoilReport(sr.id)}
                    className="text-stone-400 hover:text-rose-700 p-1 cursor-pointer"
                    aria-label="Delete soil report"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
};
