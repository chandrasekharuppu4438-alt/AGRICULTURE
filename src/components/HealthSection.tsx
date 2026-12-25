import React, { useMemo, useState } from 'react';
import cropLeafAgronomyImg from '../assets/images/crop_leaf_agronomy_1798051121315.jpg';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileScan,
  FlaskConical,
  Save,
  ShieldAlert,
  Snowflake,
  Trash2,
  Volume2,
} from 'lucide-react';
import { CommodityInfo, DistrictInfo, StateName } from '../data/masterData';
import { Lang, t } from '../data/i18n';
import { SoilReportDoc } from '../lib/firestoreRepo';
import {
  IotReading,
  LeafScreeningResult,
  ServerLeafDiagnosis,
  SoilOcrExtracted,
  requestLeafScreening,
  requestSoilCardOcr,
  speakBilingual,
} from '../lib/liveApi';
import { IotSensorPanel } from './IotSensorPanel';
import { StorageAndTechPanel } from './StorageAndTechPanel';

export interface SoilReportSaveInput extends Omit<SoilReportDoc, 'id' | 'ownerId'> {
  organicCarbonPct?: number;
  zincPpm?: number;
  ironPpm?: number;
  sulphurPpm?: number;
  lastFertilizerNote?: string;
  irrigationPattern?: string;
}

interface HealthSectionProps {
  lang: Lang;
  stateName: StateName;
  district: DistrictInfo;
  commodity: CommodityInfo;
  soilReports: SoilReportDoc[];
  leafDiagnoses?: ServerLeafDiagnosis[];
  isSignedIn: boolean;
  onSignIn: () => void;
  onSaveSoilReport: (report: SoilReportSaveInput) => Promise<void>;
  onDeleteSoilReport: (id: string) => Promise<void>;
  onSaveLeafDiagnosis?: (
    diag: Omit<ServerLeafDiagnosis, 'id' | 'ownerUserId' | 'createdAt'>
  ) => Promise<void>;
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
  leafDiagnoses = [],
  isSignedIn,
  onSignIn,
  onSaveSoilReport,
  onDeleteSoilReport,
  onSaveLeafDiagnosis,
}) => {
  const [heroFallback, setHeroFallback] = useState(false);

  // Leaf Photo Screening State (Ch 11.3: 0.70 Confidence Safety Gate + Not-a-Leaf Rejection)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string>('image/jpeg');
  const [screeningLoading, setScreeningLoading] = useState(false);
  const [screeningResult, setScreeningResult] = useState<LeafScreeningResult | null>(null);
  const [screeningError, setScreeningError] = useState<string | null>(null);

  // Soil Health Card Rule Checker + OCR State (Ch 12.2–12.3)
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
  const [organicCarbonPct, setOrganicCarbonPct] = useState<number>(0.62);
  const [zincPpm, setZincPpm] = useState<number>(0.78);
  const [ironPpm, setIronPpm] = useState<number>(5.4);
  const [sulphurPpm, setSulphurPpm] = useState<number>(12.5);
  const [lastFertilizerDays, setLastFertilizerDays] = useState<string>('21 days ago (Urea + DAP)');
  const [irrigationFreq, setIrrigationFreq] = useState<string>('Every 4 days (Drip)');
  const [soilSaving, setSoilSaving] = useState(false);

  // Soil Health Card Photo OCR state
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrBanner, setOcrBanner] = useState<SoilOcrExtracted | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);

  // Optional ESP32 Live Field IoT Reading
  const [latestIotReading, setLatestIotReading] = useState<IotReading | null>(null);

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
      {
        label: 'Organic Carbon (OC)',
        unit: '%',
        value: organicCarbonPct,
        target: '0.50–0.85%',
        ...evaluateRange(organicCarbonPct, 0.5, 0.85),
      },
      {
        label: 'Zinc (Zn)',
        unit: 'ppm',
        value: zincPpm,
        target: '≥ 0.60 ppm',
        status: zincPpm < 0.6 ? ('Low' as const) : ('Optimal' as const),
        cls: zincPpm < 0.6 ? 'text-amber-800 font-semibold' : 'text-emerald-700 font-semibold',
      },
      {
        label: 'Iron (Fe)',
        unit: 'ppm',
        value: ironPpm,
        target: '≥ 4.50 ppm',
        status: ironPpm < 4.5 ? ('Low' as const) : ('Optimal' as const),
        cls: ironPpm < 4.5 ? 'text-amber-800 font-semibold' : 'text-emerald-700 font-semibold',
      },
      {
        label: 'Sulphur (S)',
        unit: 'ppm',
        value: sulphurPpm,
        target: '≥ 10.0 ppm',
        status: sulphurPpm < 10 ? ('Low' as const) : ('Optimal' as const),
        cls: sulphurPpm < 10 ? 'text-amber-800 font-semibold' : 'text-emerald-700 font-semibold',
      },
    ];
  }, [commodity.soilTargets, nitrogen, phosphorus, potassium, ph, ec, moisture, organicCarbonPct, zincPpm, ironPpm, sulphurPpm]);

  const soilCondition = useMemo(() => {
    const outOfRange = soilChecks.filter((c) => c.status !== 'Optimal');
    const recommendations: string[] = [];
    for (const item of outOfRange) {
      if (item.label.startsWith('Nitrogen')) {
        recommendations.push(
          item.status === 'Low'
            ? `Low Nitrogen (${item.value} kg/ha): split-dose urea or neem-coated nitrogen / green manuring suited for ${commodity.name}.`
            : `High Nitrogen (${item.value} kg/ha): hold extra urea top-dressing to prevent lush vegetative pest pressure.`
        );
      } else if (item.label.startsWith('Phosphorus')) {
        recommendations.push(`Phosphorus is ${item.status} (${item.value} kg/ha): adjust basal DAP / SSP dose with RBK guidance.`);
      } else if (item.label.startsWith('Potassium')) {
        recommendations.push(`Potassium is ${item.status} (${item.value} kg/ha): review MOP / SOP application for fruit/grain weight.`);
      } else if (item.label.startsWith('Soil pH')) {
        recommendations.push(
          item.status === 'Low'
            ? `Acidic soil pH (${item.value}): agricultural lime incorporation may improve nutrient uptake.`
            : `Alkaline soil pH (${item.value}): gypsum + organic compost helps unlock P, Zn, and Fe availability.`
        );
      } else if (item.label.startsWith('Organic Carbon')) {
        recommendations.push(`Organic Carbon ${item.status} (${item.value}%): apply FYM, vermicompost, or Dhaincha green manure.`);
      } else if (item.label.startsWith('Zinc') || item.label.startsWith('Iron') || item.label.startsWith('Sulphur')) {
        recommendations.push(`${item.label} below critical threshold (${item.value} ppm): confirm foliar/basal micronutrient mix with Mandal Soil Lab.`);
      } else {
        recommendations.push(`${item.label} is ${item.status} (${item.value} ${item.unit}): review drainage/irrigation scheduling.`);
      }
    }
    if (recommendations.length === 0) {
      recommendations.push(`Measured lab parameters sit within ICAR/SAU reference bands for ${commodity.name}. Maintain balanced FYM and periodic re-testing.`);
    }
    const level: 'Healthy' | 'Moderate Stress' | 'Action Needed' =
      outOfRange.length === 0 ? 'Healthy' : outOfRange.length <= 2 ? 'Moderate Stress' : 'Action Needed';
    return { level, outOfRangeCount: outOfRange.length, recommendations };
  }, [soilChecks, commodity.name]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setScreeningError('Rejected (Test Case T4): Only JPEG, PNG, or WebP leaf photos are accepted — PDFs/documents are blocked.');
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

  const handleSoilCardOcrUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setOcrError('Please upload a JPEG, PNG, or WebP photo of your Soil Health Card.');
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      setOcrError('Soil report image must be under 4.5 MB.');
      return;
    }
    setOcrError(null);
    setOcrLoading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = String(reader.result || '');
        const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        const { extracted } = await requestSoilCardOcr({
          imageBase64: b64,
          mimeType: file.type,
          lang,
        });
        if (extracted.nitrogen !== null) setNitrogen(extracted.nitrogen);
        if (extracted.phosphorus !== null) setPhosphorus(extracted.phosphorus);
        if (extracted.potassium !== null) setPotassium(extracted.potassium);
        if (extracted.ph !== null) setPh(extracted.ph);
        if (extracted.ec !== null) setEc(extracted.ec);
        if (extracted.moisture !== null) setMoisture(extracted.moisture);
        if (extracted.organicCarbonPct !== null) setOrganicCarbonPct(extracted.organicCarbonPct);
        if (extracted.zincPpm !== null) setZincPpm(extracted.zincPpm);
        if (extracted.ironPpm !== null) setIronPpm(extracted.ironPpm);
        if (extracted.sulphurPpm !== null) setSulphurPpm(extracted.sulphurPpm);
        if (extracted.testDate && /^\d{4}-\d{2}-\d{2}$/.test(extracted.testDate)) {
          setTestDate(extracted.testDate);
        }
        setOcrBanner(extracted);
      } catch (err) {
        setOcrError(err instanceof Error ? err.message : 'Soil Health Card OCR failed.');
      } finally {
        setOcrLoading(false);
      }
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
        lastFertilizerDays,
        irrigationFreq,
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
        iotReading: latestIotReading ? { ...latestIotReading } : null,
      });
      setScreeningResult(result);
      if (onSaveLeafDiagnosis) {
        onSaveLeafDiagnosis({
          cropName: commodity.name,
          district: district.name,
          category: result.category,
          primaryLabel: result.primaryLabel,
          confidencePct: result.confidencePct,
          uncertainGateTriggered: result.uncertainGateTriggered,
          visualObservations: result.visualObservations,
          soilLinkageCauses: result.soilLinkageCauses,
          ipmSteps: result.ipmSteps,
          officerAdvice: result.officerAdvice,
        }).catch(() => {
          // Non-blocking: screening result remains displayed even if user is not signed in to backend session
        });
      }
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
      const microSummary = `OC:${organicCarbonPct}% Zn:${zincPpm} Fe:${ironPpm} S:${sulphurPpm}ppm | Condition:${soilCondition.level}`;
      const summaryNote = (
        flagged.length > 0
          ? `${microSummary} · Flags: ${flagged.join(', ')}${isSoilOver2YearsOld ? ' · Retest >2 yrs' : ''}`
          : `${microSummary} · All metrics in target band.`
      ).slice(0, 480);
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
        organicCarbonPct,
        zincPpm,
        ironPpm,
        sulphurPpm,
        lastFertilizerNote: lastFertilizerDays,
        irrigationPattern: irrigationFreq,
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
      {/* Leaf Screening (with 0.70 Confidence Safety Gate & Non-Leaf Rejection) + Harvest Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold font-display text-stone-900">
                {t(lang, 'leafScreening')}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Screens {commodity.name} leaf images with a 70% confidence safety gate, non-leaf rejection, Soil Health Card correlation, and optional ESP32 IoT data.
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
                    src={cropLeafAgronomyImg}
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
                  : 'Run Leaf + Soil Screening'}
              </button>
            </div>
          </div>

          {screeningError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {screeningError}
            </div>
          )}

          {screeningResult && (
            <div className="rounded-xl bg-[#F6F8F6] border border-stone-200 p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="font-mono text-[10px] text-stone-500">
                    Screened {new Date(screeningResult.screenedAt).toLocaleString()} · Class: {screeningResult.category}
                  </div>
                  <div className="text-sm font-bold text-stone-900">{screeningResult.primaryLabel}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded font-mono font-bold tabular-nums ${
                      screeningResult.uncertainGateTriggered
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : 'bg-emerald-100 text-[#0F5132] border border-emerald-200'
                    }`}
                  >
                    Confidence {screeningResult.confidencePct}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      speakBilingual(
                        `${screeningResult.primaryLabel}. ${screeningResult.visualObservations} ${screeningResult.officerAdvice}`,
                        lang
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-stone-300 text-stone-700 hover:bg-stone-50 font-semibold cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#0F5132]" />
                    {lang === 'te' ? 'వినండి' : 'Listen'}
                  </button>
                </div>
              </div>

              {screeningResult.uncertainGateTriggered && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <strong>
                      {!screeningResult.isSupportedLeaf
                        ? 'Not a Supported Leaf Photo:'
                        : 'Below 70% Safety Threshold — Uncertain:'}
                    </strong>{' '}
                    {lang === 'te'
                      ? 'ఖచ్చితంగా నిర్ధారించలేకపోయాము. దయచేసి పగటి వెలుతురులో స్పష్టమైన ఆకు ఫోటోను మళ్ళీ తీయండి లేదా మీ రైతు భరోసా కేంద్రం (RBK) అధికారిని సంప్రదించండి.'
                      : 'Not sure: retake a sharp daylight close-up of the leaf or contact your local Rythu Bharosa Kendra (RBK) / Agriculture Officer.'}
                  </div>
                </div>
              )}

              <p className="text-stone-700 leading-relaxed">{screeningResult.visualObservations}</p>

              {screeningResult.soilLinkageCauses.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-stone-900">
                    Combined Leaf + Soil {latestIotReading ? '+ IoT ' : ''}Evidence:
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                    {screeningResult.soilLinkageCauses.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              {screeningResult.ipmSteps.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-stone-900">Practical Field &amp; IPM Precautions:</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                    {screeningResult.ipmSteps.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="text-[11px] text-stone-600 border-t border-stone-200 pt-2">
                <strong>RBK / Officer Step:</strong> {screeningResult.officerAdvice}
              </div>
            </div>
          )}

          <p className="text-[11px] text-stone-500 border-t border-stone-100 pt-3">
            Advisory Notice: Leaf &amp; soil screening narrows probable causes with confidence scores and is NOT a formal pathology lab diagnosis. Confirm before purchasing pesticides at your Rythu Bharosa Kendra (RBK) or KVK.
          </p>

          {leafDiagnoses.length > 0 && (
            <div className="pt-3 border-t border-stone-100 space-y-2">
              <div className="text-xs font-semibold text-stone-700">
                Saved Leaf Screening History ({leafDiagnoses.length})
              </div>
              <div className="divide-y divide-stone-100">
                {leafDiagnoses.slice(0, 5).map((diag) => (
                  <div key={diag.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-stone-900">{diag.primaryLabel}</span>{' '}
                      <span className="text-stone-500">
                        · {diag.cropName} · {diag.district} · {new Date(diag.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold ${
                        diag.uncertainGateTriggered
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-100 text-[#0F5132]'
                      }`}
                    >
                      {diag.confidencePct}% · {diag.category}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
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

      {/* Soil Health Card OCR + Rule Checker (Ch 12.2–12.3, Firestore persisted) */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold font-display text-stone-900">
              {t(lang, 'soilHealthCard')} · {commodity.name} Target Ranges
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Upload a Soil Health Card photo for instant English/Telugu OCR extraction, or enter N/P/K/pH/EC/Moisture manually and confirm every value.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-[#F6F8F6] hover:bg-stone-100 text-xs font-semibold text-stone-800 cursor-pointer">
              <FileScan className="w-3.5 h-3.5 text-[#0F5132]" />
              {ocrLoading
                ? 'Extracting OCR…'
                : lang === 'te'
                  ? 'సాయిల్ కార్డ్ OCR స్కాన్'
                  : 'Scan Soil Card Photo (OCR)'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleSoilCardOcrUpload}
                className="sr-only"
              />
            </label>
            <FlaskConical className="w-5 h-5 text-amber-700 shrink-0" />
          </div>
        </div>

        {ocrError && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
            {ocrError}
          </div>
        )}

        {ocrBanner && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
            <div className="font-semibold flex items-center justify-between">
              <span>OCR Values Extracted (Confidence {ocrBanner.confidencePct}%) — Please Confirm Before Saving</span>
            </div>
            <p className="text-emerald-900">{ocrBanner.extractionNotes}</p>
          </div>
        )}

        {isSoilOver2YearsOld && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>Soil Retest Overdue (&gt;2 Years Old):</strong> Your Soil Health Card test date ({testDate}) is more than 2 years old. Soil nutrients change after fertilizer, heavy rain, and crop uptake — collect a fresh sample at your Mandal Soil Testing Lab or RBK.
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
          <label className="space-y-1">
            <span className="text-stone-500">Organic Carbon (%)</span>
            <input
              type="number"
              step="0.05"
              min={0}
              max={5}
              value={organicCarbonPct}
              onChange={(e) => setOrganicCarbonPct(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-stone-500">Zinc (ppm)</span>
            <input
              type="number"
              step="0.05"
              min={0}
              max={50}
              value={zincPpm}
              onChange={(e) => setZincPpm(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-stone-500">Iron (ppm)</span>
            <input
              type="number"
              step="0.1"
              min={0}
              max={100}
              value={ironPpm}
              onChange={(e) => setIronPpm(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-stone-500">Sulphur (ppm)</span>
            <input
              type="number"
              step="0.5"
              min={0}
              max={150}
              value={sulphurPpm}
              onChange={(e) => setSulphurPpm(Number(e.target.value))}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
            />
          </label>

          {/* Ch 12.2: Changing Soil Context (Last Fertilizer & Irrigation Frequency) */}
          <label className="col-span-2 sm:col-span-2 lg:col-span-3 space-y-1">
            <span className="text-stone-500">Last Fertilizer Applied (Soil Changes Over Time)</span>
            <input
              type="text"
              maxLength={120}
              value={lastFertilizerDays}
              onChange={(e) => setLastFertilizerDays(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900"
            />
          </label>
          <label className="col-span-2 sm:col-span-2 lg:col-span-7 space-y-1">
            <span className="text-stone-500">Irrigation Frequency &amp; Method</span>
            <input
              type="text"
              maxLength={120}
              value={irrigationFreq}
              onChange={(e) => setIrrigationFreq(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900"
            />
          </label>

          <div className="col-span-2 sm:col-span-4 lg:col-span-7 flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="submit"
              disabled={soilSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {isSignedIn ? (soilSaving ? 'Saving...' : 'Confirm & Save Soil Report to Firestore') : t(lang, 'signIn')}
            </button>
            <span className="text-[11px] text-stone-500">
              Soil Health Card values are measured lab references—combine with live ESP32 sensors below when available.
            </span>
          </div>
        </form>

        {/* Clearly Separated: Measured Lab Values vs Inferred Agronomic Recommendations */}
        <div className="pt-3 border-t border-stone-100 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-stone-900">
              1. Measured Laboratory Values (From Soil Health Card · Tested {testDate})
            </div>
            <span
              className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold ${
                soilCondition.level === 'Healthy'
                  ? 'bg-emerald-100 text-[#0F5132]'
                  : soilCondition.level === 'Moderate Stress'
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-rose-100 text-rose-800'
              }`}
            >
              Soil Condition: {soilCondition.level} ({soilCondition.outOfRangeCount} flag{soilCondition.outOfRangeCount === 1 ? '' : 's'})
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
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

          <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 space-y-2 text-xs">
            <div className="font-bold text-amber-950">
              2. Inferred Crop-Specific Recommendations for {commodity.name} (Rule-Based Guidance — Not a Lab Prescription)
            </div>
            <ul className="list-disc pl-4 space-y-1 text-amber-950/90">
              {soilCondition.recommendations.map((rec, idx) => (
                <li key={idx}>{rec}</li>
              ))}
            </ul>
          </div>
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

      {/* Optional ESP32 Field IoT Telemetry Node (Ch 12.4) */}
      <IotSensorPanel
        lang={lang}
        district={district}
        commodity={commodity}
        latestReading={latestIotReading}
        onNewReading={setLatestIotReading}
      />

      {/* Nearby AP & Telangana Cold Storage / WDRA Warehouses + Global Agri-Tech (Ch 13 & 14.3) */}
      <StorageAndTechPanel lang={lang} district={district} commodity={commodity} />
    </motion.div>
  );
};
