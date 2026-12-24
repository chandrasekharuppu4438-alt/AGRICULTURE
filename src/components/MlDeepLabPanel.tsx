import React, { useEffect, useMemo, useState } from 'react';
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
  Brain,
  Cpu,
  Layers,
  RefreshCw,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { CommodityInfo, DistrictInfo, StateName } from '../data/masterData';
import { Lang } from '../data/i18n';
import { DailyMarketRow } from '../lib/analyticsEngine';
import {
  MlDeepSuiteResult,
  MlHyperparams,
  trainMlAndDeepLearningSuite,
} from '../lib/mlDeepEngine';

interface MlDeepLabPanelProps {
  lang: Lang;
  stateName: StateName;
  district: DistrictInfo;
  mandi: string;
  commodity: CommodityInfo;
  mergedRows: DailyMarketRow[];
}

export const MlDeepLabPanel: React.FC<MlDeepLabPanelProps> = ({
  lang,
  stateName,
  district,
  mandi,
  commodity,
  mergedRows,
}) => {
  const [hyperparams, setHyperparams] = useState<MlHyperparams>({
    horizonDays: 15,
    epochs: 80,
    learningRate: 0.01,
    testSplitPct: 20,
  });
  const [training, setTraining] = useState(false);
  const [result, setResult] = useState<MlDeepSuiteResult | null>(null);

  // Live What-If inference sliders
  const [arrivalsDeltaPct, setArrivalsDeltaPct] = useState<number>(0);
  const [rainfallAddMm, setRainfallAddMm] = useState<number>(0);
  const [tempDeltaC, setTempDeltaC] = useState<number>(0);

  const runTraining = (params: MlHyperparams) => {
    setTraining(true);
    // Defer 1 frame so React renders the training indicator cleanly before compute
    window.setTimeout(() => {
      try {
        const trained = trainMlAndDeepLearningSuite(mergedRows, params);
        setResult(trained);
      } finally {
        setTraining(false);
      }
    }, 20);
  };

  useEffect(() => {
    runTraining(hyperparams);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mandi, commodity.id, mergedRows.length]);

  const whatIfOutput = useMemo(() => {
    if (!result) return null;
    return result.runWhatIfInference(arrivalsDeltaPct, rainfallAddMm, tempDeltaC);
  }, [result, arrivalsDeltaPct, rainfallAddMm, tempDeltaC]);

  const ensembleMetrics = useMemo(
    () => result?.leaderboard.find((m) => m.id === 'ensemble') || result?.championModel || null,
    [result]
  );

  return (
    <div className="space-y-6">
      {/* Header + Hyperparameter Tuning Controls */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-[#0F5132] flex items-center gap-1.5">
              <Brain className="w-4 h-4" />
              Live In-Browser ML &amp; Deep Learning Training · Zero Leakage Chronological Split
            </div>
            <h2 className="text-lg md:text-xl font-bold font-display text-stone-900">
              {lang === 'te'
                ? 'డీప్ లెర్నింగ్ & మెషిన్ లెర్నింగ్ ఫోర్‌కాస్ట్ ల్యాబ్ (6 మోడల్స్ + సూపర్-ఎన్సెంబుల్)'
                : 'Deep Learning & Machine Learning Forecasting Engine (6 Models + Stacked Ensemble)'}
            </h2>
            <p className="text-xs text-stone-500 max-w-3xl">
              Trains Deep Residual MLP (Adam), GRU 14-Day Sequence Network, 1D Dilated TCN, XGBoost-style Histogram GBDT, Random Forest, and L2 Ridge directly on {mandi} ({district.name}, {stateName}) · {commodity.name} 5-year price, arrival, and Open-Meteo weather features.
            </p>
          </div>
          <button
            type="button"
            disabled={training}
            onClick={() => runTraining(hyperparams)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F5132] hover:bg-[#0B3D25] disabled:opacity-60 text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${training ? 'animate-spin' : ''}`} />
            {training
              ? 'Training 6 Models…'
              : lang === 'te'
                ? 'అన్ని 6 మోడల్స్ రీట్రెయిన్ చేయి'
                : 'Retrain All 6 Models'}
          </button>
        </div>

        {/* Hyperparameter Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-[#FAFBF9] border border-stone-200 rounded-xl p-3.5 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-stone-600">Forecast Horizon</span>
            <select
              value={hyperparams.horizonDays}
              onChange={(e) => {
                const next = { ...hyperparams, horizonDays: Number(e.target.value) as 7 | 15 | 30 };
                setHyperparams(next);
                runTraining(next);
              }}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono font-semibold text-stone-900"
            >
              <option value={7}>7 Days Ahead</option>
              <option value={15}>15 Days Ahead</option>
              <option value={30}>30 Days Ahead</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-stone-600">Neural Epochs (MLP &amp; GRU)</span>
            <select
              value={hyperparams.epochs}
              onChange={(e) => {
                const next = { ...hyperparams, epochs: Number(e.target.value) as 40 | 80 | 120 };
                setHyperparams(next);
                runTraining(next);
              }}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono font-semibold text-stone-900"
            >
              <option value={40}>40 Epochs (Fast)</option>
              <option value={80}>80 Epochs (Balanced)</option>
              <option value={120}>120 Epochs (Deep)</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-stone-600">Adam Learning Rate</span>
            <select
              value={hyperparams.learningRate}
              onChange={(e) => {
                const next = { ...hyperparams, learningRate: Number(e.target.value) as 0.005 | 0.01 | 0.02 };
                setHyperparams(next);
                runTraining(next);
              }}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono font-semibold text-stone-900"
            >
              <option value={0.005}>0.005 (Conservative)</option>
              <option value={0.01}>0.010 (Standard)</option>
              <option value={0.02}>0.020 (Aggressive)</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-stone-600">Chronological Holdout Split</span>
            <select
              value={hyperparams.testSplitPct}
              onChange={(e) => {
                const next = { ...hyperparams, testSplitPct: Number(e.target.value) as 15 | 20 | 25 };
                setHyperparams(next);
                runTraining(next);
              }}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono font-semibold text-stone-900"
            >
              <option value={15}>85% Train / 15% Test</option>
              <option value={20}>80% Train / 20% Test</option>
              <option value={25}>75% Train / 25% Test</option>
            </select>
          </label>
        </div>
      </div>

      {result && ensembleMetrics && (
        <>
          {/* Champion KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div className="bg-[#0F5132] text-white rounded-2xl p-4 space-y-1">
              <div className="text-[11px] text-emerald-200 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                Champion Accuracy (1 − sMAPE)
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums">
                {result.championModel.accuracyPct.toFixed(2)}%
              </div>
              <div className="text-[11px] text-emerald-100 truncate">
                {result.championModel.name}
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-4 space-y-1">
              <div className="text-[11px] text-stone-500">Out-of-Sample R²</div>
              <div className="text-2xl font-mono font-bold text-stone-900 tabular-nums">
                {ensembleMetrics.r2.toFixed(4)}
              </div>
              <div className="text-[11px] text-stone-500 font-mono">
                {result.trainSamples} train · {result.testSamples} test
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-4 space-y-1">
              <div className="text-[11px] text-stone-500">Holdout MAE / RMSE</div>
              <div className="text-xl font-mono font-bold text-stone-900 tabular-nums">
                ₹{ensembleMetrics.mae} / ₹{ensembleMetrics.rmse}
              </div>
              <div className="text-[11px] text-stone-500 font-mono">
                sMAPE {ensembleMetrics.smape}%
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-4 space-y-1">
              <div className="text-[11px] text-stone-500">Directional Hit Rate</div>
              <div className="text-2xl font-mono font-bold text-[#0F5132] tabular-nums">
                {ensembleMetrics.directionalAccuracyPct.toFixed(1)}%
              </div>
              <div className="text-[11px] text-stone-500 font-mono">
                {result.featureCount} features · {result.totalTrainTimeMs} ms
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-4 space-y-1 col-span-2 lg:col-span-1">
              <div className="text-[11px] text-stone-500">
                {hyperparams.horizonDays}D Super-Ensemble Target
              </div>
              <div className="text-xl font-mono font-bold text-stone-900 tabular-nums">
                ₹{ensembleMetrics.nextHorizonPrice.toLocaleString('en-IN')}/q
              </div>
              <div
                className={`text-[11px] font-mono font-semibold ${
                  ensembleMetrics.horizonChangePct >= 0 ? 'text-[#0F5132]' : 'text-rose-700'
                }`}
              >
                {ensembleMetrics.horizonChangePct >= 0 ? '+' : ''}
                {ensembleMetrics.horizonChangePct}% · ±₹{result.conformalHalfWidthRsQ} (90% band)
              </div>
            </div>
          </div>

          {/* 7-Model Benchmark Leaderboard */}
          <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold font-display text-stone-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0F5132]" />
                {lang === 'te'
                  ? 'ML & డీప్ లెర్నింగ్ మోడల్ బెంచ్‌మార్క్ లీడర్‌బోర్డ్ (అవుట్-ఆఫ్-శాంపిల్)'
                  : 'Out-of-Sample Holdout Benchmark Leaderboard (Ranked by Lowest RMSE)'}
              </h3>
              <span className="text-[11px] font-mono text-stone-500">
                Conformal Calibration ±₹{result.conformalHalfWidthRsQ}/q
              </span>
            </div>

            <div className="overflow-x-auto border border-stone-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-stone-50 text-[11px] text-stone-500 uppercase border-b border-stone-200">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Model &amp; Architecture</th>
                    <th className="py-2.5 px-3 font-semibold">Family</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Accuracy</th>
                    <th className="py-2.5 px-3 font-semibold text-right">R²</th>
                    <th className="py-2.5 px-3 font-semibold text-right">MAE (₹/q)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">RMSE (₹/q)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Dir. Hit</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Meta Wt</th>
                    <th className="py-2.5 px-3 font-semibold text-right">{hyperparams.horizonDays}D Target</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {result.leaderboard.map((m, idx) => (
                    <tr
                      key={m.id}
                      className={idx === 0 ? 'bg-emerald-50/60 font-medium' : 'hover:bg-stone-50/70'}
                    >
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-stone-900 flex items-center gap-1.5">
                          <span>#{idx + 1}</span>
                          <span>{m.name}</span>
                        </div>
                        <div className="text-[10px] text-stone-500">{m.architecture}</div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] font-mono text-stone-700">{m.family}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#0F5132] tabular-nums">
                        {m.accuracyPct.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-800">
                        {m.r2.toFixed(4)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-800">
                        ₹{m.mae}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-800">
                        ₹{m.rmse}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-700">
                        {m.directionalAccuracyPct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-600">
                        {m.id === 'ensemble' ? 'META' : `${m.ensembleWeightPct}%`}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-stone-900">
                        ₹{m.nextHorizonPrice.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-500">
                        {m.trainTimeMs} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2x2 Visual Model Diagnostics Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Chart 1: Out-of-Sample Holdout Backtest */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold font-display text-stone-900">
                  Out-of-Sample Holdout Backtest (Last 75 Test Days)
                </h3>
                <p className="text-[11px] text-stone-500">
                  Strict unseen validation window comparing Actual Price vs Stacked Super-Ensemble, Deep Residual MLP, and XGBoost GBDT
                </p>
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={result.backtestPoints} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10, fill: '#57534E' }}
                      tickFormatter={(v) => String(v).slice(5)}
                      minTickGap={24}
                    />
                    <YAxis
                      domain={['auto', 'auto']}
                      tick={{ fontSize: 10, fill: '#57534E' }}
                      tickFormatter={(v) => `₹${v}`}
                      width={56}
                    />
                    <Tooltip
                      contentStyle={{ borderRadius: '10px', fontSize: '11px' }}
                      formatter={(val, name) => [
                        `₹${Number(val ?? 0).toLocaleString('en-IN')}/q`,
                        String(name ?? ''),
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line type="monotone" dataKey="actual" name="Actual Price" stroke="#1C1917" strokeWidth={2.2} dot={false} />
                    <Line type="monotone" dataKey="ensemble" name="Stacked Ensemble" stroke="#0F5132" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="resMlp" name="Deep ResMLP" stroke="#B45309" strokeWidth={1.4} strokeDasharray="4 3" dot={false} />
                    <Line type="monotone" dataKey="gbdt" name="XGBoost GBDT" stroke="#2563EB" strokeWidth={1.3} strokeDasharray="2 2" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Multi-Horizon Forecast + 90% Conformal Uncertainty Band */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold font-display text-stone-900">
                  {hyperparams.horizonDays}-Day Deep Forecast &amp; 90% Conformal Band
                </h3>
                <p className="text-[11px] text-stone-500">
                  Autoregressive multi-step rollout across Stacked Ensemble, Deep Residual MLP, GRU Sequence Net, and GBDT
                </p>
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={result.forecastPoints} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10, fill: '#57534E' }}
                      tickFormatter={(v) => String(v).slice(5)}
                      minTickGap={16}
                    />
                    <YAxis
                      domain={['auto', 'auto']}
                      tick={{ fontSize: 10, fill: '#57534E' }}
                      tickFormatter={(v) => `₹${v}`}
                      width={56}
                    />
                    <Tooltip
                      contentStyle={{ borderRadius: '10px', fontSize: '11px' }}
                      formatter={(val, name) => [
                        `₹${Number(val ?? 0).toLocaleString('en-IN')}/q`,
                        String(name ?? ''),
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Area type="monotone" dataKey="upper90" name="90% Upper Band" stroke="none" fill="#0F5132" fillOpacity={0.1} />
                    <Area type="monotone" dataKey="lower90" name="90% Lower Band" stroke="none" fill="#FFFFFF" fillOpacity={1} />
                    <Line type="monotone" dataKey="ensemble" name="Stacked Ensemble" stroke="#0F5132" strokeWidth={2.4} dot={false} />
                    <Line type="monotone" dataKey="resMlp" name="Deep ResMLP" stroke="#B45309" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
                    <Line type="monotone" dataKey="gru" name="GRU Sequence" stroke="#7C3AED" strokeWidth={1.4} strokeDasharray="3 3" dot={false} />
                    <Line type="monotone" dataKey="gbdt" name="XGBoost GBDT" stroke="#2563EB" strokeWidth={1.3} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 3: Deep Learning Epoch Loss Convergence */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold font-display text-stone-900 flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-[#B45309]" />
                  Deep Learning Training vs Validation Convergence (RMSE ₹/q)
                </h3>
                <p className="text-[11px] text-stone-500">
                  Real Adam optimizer cosine-decay learning curve over {hyperparams.epochs} epochs for Deep Residual MLP and GRU Sequence Network
                </p>
              </div>
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={result.epochLossCurve} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                    <XAxis
                      dataKey="epoch"
                      tick={{ fontSize: 10, fill: '#57534E' }}
                      tickFormatter={(v) => `Ep ${v}`}
                    />
                    <YAxis
                      domain={['auto', 'auto']}
                      tick={{ fontSize: 10, fill: '#57534E' }}
                      tickFormatter={(v) => `₹${v}`}
                      width={52}
                    />
                    <Tooltip
                      contentStyle={{ borderRadius: '10px', fontSize: '11px' }}
                      formatter={(val, name) => [`₹${Number(val ?? 0)}/q RMSE`, String(name ?? '')]}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line type="monotone" dataKey="mlpTrainRmse" name="ResMLP Train" stroke="#0F5132" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="mlpValRmse" name="ResMLP Val" stroke="#10B981" strokeWidth={1.6} strokeDasharray="4 3" dot={false} />
                    <Line type="monotone" dataKey="gruTrainRmse" name="GRU Train" stroke="#B45309" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="gruValRmse" name="GRU Val" stroke="#F59E0B" strokeWidth={1.6} strokeDasharray="4 3" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 4: GBDT Feature Attribution */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold font-display text-stone-900 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-[#0F5132]" />
                  XGBoost-Style GBDT Split-Gain Feature Attribution (%)
                </h3>
                <p className="text-[11px] text-stone-500">
                  Measured exact squared-error split gain across all 12 temporal, supply, weather, and seasonal features
                </p>
              </div>
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={result.featureImportances.slice(0, 8)}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 10, fill: '#57534E' }}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <YAxis
                      type="category"
                      dataKey="feature"
                      tick={{ fontSize: 10, fill: '#1C1917' }}
                      width={136}
                    />
                    <Tooltip
                      contentStyle={{ borderRadius: '10px', fontSize: '11px' }}
                      formatter={(val) => [`${Number(val ?? 0)}% split gain`, 'Importance']}
                    />
                    <Bar dataKey="importancePct" fill="#0F5132" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Isolation Forest Price-Shock Alerts + Local SHAP Explanation (Ch 10.5) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 bg-white border border-stone-200 rounded-2xl p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold font-display text-stone-900">
                    {lang === 'te'
                      ? 'ఐసోలేషన్ ఫారెస్ట్ ధర-షాక్ గుర్తింపు (48 చెట్లు)'
                      : 'Isolation Forest Price-Shock & Early Warning (48 Trees)'}
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    Unsupervised anomaly scoring across price, 7D arrivals, 7D rainfall, and 1D/7D returns (3% contamination)
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold shrink-0 ${
                    result.isolationForest.earlyWarningTriggered
                      ? 'bg-rose-50 text-rose-800 border border-rose-200'
                      : 'bg-emerald-50 text-[#0F5132] border border-emerald-200'
                  }`}
                >
                  Score {result.isolationForest.latestAnomalyScore}
                </span>
              </div>

              <div
                className={`p-3 rounded-xl border text-xs leading-relaxed ${
                  result.isolationForest.earlyWarningTriggered
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-[#F6F8F6] border-stone-200 text-stone-700'
                }`}
              >
                {result.isolationForest.earlyWarningMessage}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
                <div className="p-2.5 rounded-lg bg-[#F6F8F6] border border-stone-200/80">
                  <div className="font-sans text-[10px] text-stone-500">Q10–Q90 Interval Coverage</div>
                  <div className="text-base font-bold text-[#0F5132]">{result.quantile80CoveragePct}%</div>
                  <div className="font-sans text-[10px] text-stone-500">Target ≈ 80% empirical</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F6F8F6] border border-stone-200/80">
                  <div className="font-sans text-[10px] text-stone-500">90% Conformal Coverage</div>
                  <div className="text-base font-bold text-stone-900">{result.conformal90CoveragePct}%</div>
                  <div className="font-sans text-[10px] text-stone-500">±₹{result.conformalHalfWidthRsQ}/q half-width</div>
                </div>
              </div>

              {result.isolationForest.recentShocks.length > 0 && (
                <div className="overflow-x-auto border border-stone-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-stone-50 text-stone-500 border-b border-stone-200">
                      <tr>
                        <th className="py-1.5 px-2.5">Date</th>
                        <th className="py-1.5 px-2.5 text-right">Price</th>
                        <th className="py-1.5 px-2.5 text-right">7D Move</th>
                        <th className="py-1.5 px-2.5 text-right">Iso Score</th>
                        <th className="py-1.5 px-2.5 text-right">Type</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 font-mono tabular-nums">
                      {result.isolationForest.recentShocks.slice(0, 5).map((ev) => (
                        <tr key={ev.date}>
                          <td className="py-1.5 px-2.5 text-stone-700">{ev.date}</td>
                          <td className="py-1.5 px-2.5 text-right font-semibold">₹{ev.modalPrice.toLocaleString('en-IN')}</td>
                          <td
                            className={`py-1.5 px-2.5 text-right font-semibold ${
                              ev.ret7dPct >= 0 ? 'text-emerald-800' : 'text-rose-700'
                            }`}
                          >
                            {ev.ret7dPct >= 0 ? '+' : ''}
                            {ev.ret7dPct}%
                          </td>
                          <td className="py-1.5 px-2.5 text-right text-stone-700">{ev.anomalyScore}</td>
                          <td className="py-1.5 px-2.5 text-right font-bold text-amber-800">{ev.direction}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Per-Sample SHAP Feature Contribution Waterfall */}
            <div className="lg:col-span-6 bg-white border border-stone-200 rounded-2xl p-5 space-y-3.5">
              <div>
                <h3 className="text-sm font-bold font-display text-stone-900">
                  {lang === 'te'
                    ? 'SHAP ఫీచర్ వివరణ (నేటి అంచనాపై ₹/క్వింటాల్ ప్రభావం)'
                    : 'Local SHAP Explainability — Top Inputs Driving Today’s Forecast'}
                </h3>
                <p className="text-[11px] text-stone-500">
                  Shows how each input pushed the Stacked Ensemble forecast above (+) or below (−) the training baseline. SHAP explains model inputs, not causal proof.
                </p>
              </div>

              <div className="space-y-2">
                {result.shapLocalExplain.slice(0, 7).map((item) => {
                  const maxAbs = Math.max(
                    1,
                    ...result.shapLocalExplain.slice(0, 7).map((x) => Math.abs(x.shapRsQ))
                  );
                  const widthPct = Math.min(100, Math.round((Math.abs(item.shapRsQ) / maxAbs) * 100));
                  const positive = item.shapRsQ >= 0;
                  return (
                    <div key={item.feature} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-stone-800 font-medium truncate">
                          {item.feature}{' '}
                          <span className="font-mono text-[10px] text-stone-500">({item.featureValueLabel})</span>
                        </span>
                        <span
                          className={`font-mono font-bold tabular-nums shrink-0 ${
                            positive ? 'text-[#0F5132]' : 'text-rose-700'
                          }`}
                        >
                          {positive ? '+' : ''}₹{item.shapRsQ}/q
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${positive ? 'bg-[#0F5132]' : 'bg-rose-600'}`}
                          style={{ width: `${Math.max(4, widthPct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-stone-100 text-[11px] text-stone-500">
                Top 3 drivers:{' '}
                <strong className="text-stone-800">
                  {result.shapLocalExplain
                    .slice(0, 3)
                    .map((s) => `${s.feature} (${s.shapRsQ >= 0 ? '+' : ''}₹${s.shapRsQ})`)
                    .join(' · ')}
                </strong>
              </div>
            </div>
          </div>

          {/* Interactive Real-Time "What-If" Deep Inference Simulator */}
          {whatIfOutput && (
            <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold font-display text-stone-900 flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-[#B45309]" />
                    {lang === 'te'
                      ? 'లైవ్ "వాట్-ఇఫ్" డీప్ ఇన్ఫరెన్స్ సిమ్యులేటర్'
                      : 'Live "What-If" Shock Inference Simulator (Instant Forward Pass)'}
                  </h3>
                  <p className="text-xs text-stone-500">
                    Perturb mandi arrivals, rainfall, and temperature to run an instant real-time forward pass across all 6 trained ML &amp; Deep Learning models.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setArrivalsDeltaPct(0);
                    setRainfallAddMm(0);
                    setTempDeltaC(0);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Reset Shocks
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                <div className="lg:col-span-7 space-y-3.5 text-xs">
                  <label className="block space-y-1">
                    <div className="flex justify-between font-medium text-stone-700">
                      <span>Daily Mandi Arrivals Shock</span>
                      <span className="font-mono font-bold text-stone-900 tabular-nums">
                        {arrivalsDeltaPct >= 0 ? '+' : ''}
                        {arrivalsDeltaPct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-40}
                      max={60}
                      step={5}
                      value={arrivalsDeltaPct}
                      onChange={(e) => setArrivalsDeltaPct(Number(e.target.value))}
                      className="w-full accent-[#0F5132]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between font-medium text-stone-700">
                      <span>Open-Meteo Rainfall Shock (3-Day Avg)</span>
                      <span className="font-mono font-bold text-stone-900 tabular-nums">
                        +{rainfallAddMm} mm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={80}
                      step={5}
                      value={rainfallAddMm}
                      onChange={(e) => setRainfallAddMm(Number(e.target.value))}
                      className="w-full accent-[#0F5132]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between font-medium text-stone-700">
                      <span>Temperature Deviation</span>
                      <span className="font-mono font-bold text-stone-900 tabular-nums">
                        {tempDeltaC >= 0 ? '+' : ''}
                        {tempDeltaC}°C
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-5}
                      max={6}
                      step={1}
                      value={tempDeltaC}
                      onChange={(e) => setTempDeltaC(Number(e.target.value))}
                      className="w-full accent-[#B45309]"
                    />
                  </label>
                </div>

                <div className="lg:col-span-5 rounded-xl bg-[#F6F8F6] border border-stone-200 p-4 space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-stone-500">Projected Ensemble Price</div>
                      <div className="text-2xl font-mono font-bold text-stone-900 tabular-nums">
                        ₹{whatIfOutput.projectedPrice.toLocaleString('en-IN')}/q
                      </div>
                    </div>
                    <div
                      className={`text-right font-mono text-sm font-bold tabular-nums ${
                        whatIfOutput.deltaRsQ >= 0 ? 'text-[#0F5132]' : 'text-rose-700'
                      }`}
                    >
                      {whatIfOutput.deltaRsQ >= 0 ? '+' : ''}₹{whatIfOutput.deltaRsQ}/q (
                      {whatIfOutput.deltaPct >= 0 ? '+' : ''}
                      {whatIfOutput.deltaPct}%)
                    </div>
                  </div>
                  <div className="space-y-1.5 pt-2 border-t border-stone-200 text-[11px]">
                    {whatIfOutput.modelBreakdown.map((item) => (
                      <div key={item.name} className="flex justify-between font-mono text-stone-700">
                        <span>{item.name}</span>
                        <span className="font-semibold text-stone-900 tabular-nums">
                          ₹{item.price.toLocaleString('en-IN')}/q
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
