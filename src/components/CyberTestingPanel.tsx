import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Fingerprint,
  Flame,
  Lock,
  Play,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import { Lang } from '../data/i18n';
import { DailyMarketRow } from '../lib/analyticsEngine';
import { AiSocTriageReport, requestAiSocAnalysis } from '../lib/liveApi';
import {
  ATTACK_PRESETS,
  AttackPreset,
  BootAuditReport,
  PenTestProbeResult,
  ThreatIncident,
  WafTestResponse,
  createThreatIncident,
  resetWafRateWindow,
  runFullOwaspPenTestSuite,
  testPayloadAgainstWaf,
} from '../lib/cyberDefense';

interface CyberTestingPanelProps {
  lang: Lang;
  mandi: string;
  commodityName: string;
  mergedRows: DailyMarketRow[];
  autoLockEnabled: boolean;
  onToggleAutoLock: (enabled: boolean) => void;
  bootAudit: BootAuditReport | null;
  bootScanning: boolean;
  onRunBootScan: () => Promise<void>;
  onTriggerLockdown: (incident: ThreatIncident) => void;
  incidentHistory: ThreatIncident[];
}

export const CyberTestingPanel: React.FC<CyberTestingPanelProps> = ({
  lang,
  mandi,
  commodityName,
  mergedRows,
  autoLockEnabled,
  onToggleAutoLock,
  bootAudit,
  bootScanning,
  onRunBootScan,
  onTriggerLockdown,
  incidentHistory,
}) => {
  const [penTestRunning, setPenTestRunning] = useState(false);
  const [penTestResults, setPenTestResults] = useState<PenTestProbeResult[]>([]);
  const [launchingPresetId, setLaunchingPresetId] = useState<string | null>(null);

  const [customPayload, setCustomPayload] = useState<string>(
    "' OR '1'='1' UNION SELECT * FROM mandi_prices --"
  );
  const [customTesting, setCustomTesting] = useState(false);
  const [customResult, setCustomResult] = useState<WafTestResponse | null>(null);
  const [socLoading, setSocLoading] = useState(false);
  const [socError, setSocError] = useState<string | null>(null);
  const [socReport, setSocReport] = useState<AiSocTriageReport | null>(null);

  const handleRunAiSoc = async (payloadText: string, vector: string, matchedRule: string) => {
    setSocLoading(true);
    setSocError(null);
    try {
      const res = await requestAiSocAnalysis({
        payload: payloadText,
        vector,
        matchedRule,
        lang,
      });
      setSocReport(res.triage);
    } catch (err) {
      setSocError(err instanceof Error ? err.message : 'AI SOC threat triage failed.');
    } finally {
      setSocLoading(false);
    }
  };

  const handleRunFullPenTest = async () => {
    setPenTestRunning(true);
    setPenTestResults([]);
    try {
      const finalResults = await runFullOwaspPenTestSuite(mergedRows, (partial) => {
        setPenTestResults(partial);
      });
      setPenTestResults(finalResults);
    } finally {
      setPenTestRunning(false);
    }
  };

  const handleLaunchAttackPreset = async (preset: AttackPreset) => {
    setLaunchingPresetId(preset.id);
    try {
      let matchedRule = `WAF-${preset.id.toUpperCase()}`;
      let sourceChannel = 'Live Red-Team Simulator → Express WAF';

      if (preset.vector === 'DDOS_FLOOD') {
        await resetWafRateWindow();
        for (let i = 0; i < 8; i++) {
          const hit = await testPayloadAgainstWaf(`flood-burst-${i}`, 'flood');
          if (hit.rateLimited || hit.statusCode === 429) {
            matchedRule = hit.matchedRule;
            break;
          }
        }
        sourceChannel = 'Background Rate-Limit Guard (HTTP 429)';
      } else if (preset.vector === 'LEDGER_TAMPER') {
        matchedRule = 'MERKLE-ROOT-MISMATCH';
        sourceChannel = `Mandi Ledger Integrity Monitor (${mandi} · ${commodityName})`;
      } else {
        const wafRes = await testPayloadAgainstWaf(preset.payload, 'audit');
        matchedRule = wafRes.matchedRule || matchedRule;
      }

      const incident = await createThreatIncident({
        vector: preset.vector,
        titleEn: preset.titleEn,
        titleTe: preset.titleTe,
        severity: preset.cvss >= 9 ? 'CRITICAL' : 'HIGH',
        owasp: preset.owasp,
        cvss: preset.cvss,
        sourceChannel,
        capturedPayload: preset.payload,
        explanationEn: preset.summaryEn,
        explanationTe: preset.summaryTe,
        matchedRule,
      });

      onTriggerLockdown(incident);
    } finally {
      setLaunchingPresetId(null);
    }
  };

  const handleCustomProbe = async (triggerLockIfBlocked: boolean) => {
    if (!customPayload.trim()) return;
    setCustomTesting(true);
    try {
      const res = await testPayloadAgainstWaf(customPayload, 'audit');
      setCustomResult(res);

      if (triggerLockIfBlocked && res.blocked) {
        const incident = await createThreatIncident({
          vector:
            res.vector === 'SQL_INJECTION' ||
            res.vector === 'XSS_INJECTION' ||
            res.vector === 'PATH_TRAVERSAL' ||
            res.vector === 'COMMAND_INJECTION' ||
            res.vector === 'PROTOTYPE_POLLUTION' ||
            res.vector === 'JWT_FORGERY'
              ? res.vector
              : 'CUSTOM_PROBE',
          titleEn: `Custom Attack Vector Blocked (${res.matchedRule})`,
          titleTe: `కస్టమ్ సైబర్ దాడి అడ్డుకోబడింది (${res.matchedRule})`,
          severity: res.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
          owasp: res.owasp || 'OWASP Custom Injection Probe',
          cvss: res.severity === 'CRITICAL' ? 9.4 : 8.1,
          sourceChannel: 'Custom Payload Fuzzer → Live WAF',
          capturedPayload: customPayload.slice(0, 260),
          explanationEn: res.description || 'Server WAF blocked malicious custom payload.',
          explanationTe: 'సర్వర్ WAF మీ కస్టమ్ పేలోడ్‌లో ప్రమాదకరమైన దాడి నమూనాను గుర్తించి యాప్‌ను లాక్ చేసింది.',
          matchedRule: res.matchedRule,
        });
        onTriggerLockdown(incident);
      }
    } finally {
      setCustomTesting(false);
    }
  };

  const passedCount = penTestResults.filter((r) => r.passed).length;
  const avgLatency =
    penTestResults.length > 0
      ? (penTestResults.reduce((acc, r) => acc + r.latencyMs, 0) / penTestResults.length).toFixed(1)
      : '—';

  return (
    <div className="space-y-6">
      {/* 1. Background Runtime Shield & Boot Integrity Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0F5132]" />
                {lang === 'te'
                  ? 'బ్యాక్‌గ్రౌండ్ సైబర్ గార్డ్ & బూట్ తనిఖీ'
                  : 'Background Runtime Cyber Shield (Active on App Open)'}
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                {lang === 'te'
                  ? 'యాప్ తెరిచిన వెంటనే బ్యాక్‌గ్రౌండ్‌లో సైబర్ దాడులను గమనిస్తూ, దాడి జరిగితే యాప్‌ను లాక్ చేస్తుంది.'
                  : 'Starts automatically when the app renders, monitors URL params, live inputs, and ledger integrity, and locks the app until threats are resolved.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleAutoLock(!autoLockEnabled)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
                autoLockEnabled
                  ? 'bg-[#0F5132] text-white border-[#0F5132]'
                  : 'bg-stone-100 text-stone-700 border-stone-300'
              }`}
            >
              {autoLockEnabled
                ? lang === 'te'
                  ? 'ఆటో-లాక్: ఆన్'
                  : 'Auto-Lock Shield: ON'
                : lang === 'te'
                  ? 'ఆటో-లాక్: మానిటర్'
                  : 'Auto-Lock Shield: OFF'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-[#F6F8F6] border border-stone-200 p-3">
              <div className="text-[11px] text-stone-500">Server WAF</div>
              <div className="font-mono font-bold text-stone-900 mt-1">
                {bootAudit?.serverAuditOk ? 'VERIFIED' : 'LOCAL IDS'}
              </div>
              <div className="text-[10px] text-[#0F5132] font-mono">
                {bootAudit?.wafRulesCount ?? 8} active rules
              </div>
            </div>
            <div className="rounded-xl bg-[#F6F8F6] border border-stone-200 p-3">
              <div className="text-[11px] text-stone-500">Web Crypto</div>
              <div className="font-mono font-bold text-stone-900 mt-1">
                {bootAudit?.webCryptoAvailable ? 'READY' : 'UNAVAIL'}
              </div>
              <div className="text-[10px] text-stone-500 font-mono">AES · RSA · SHA</div>
            </div>
            <div className="rounded-xl bg-[#F6F8F6] border border-stone-200 p-3">
              <div className="text-[11px] text-stone-500">Headers Sealed</div>
              <div className="font-mono font-bold text-stone-900 mt-1 tabular-nums">
                {bootAudit?.headersVerified.length ?? 0}
              </div>
              <div className="text-[10px] text-stone-500 font-mono">nosniff · referrer</div>
            </div>
            <div className="rounded-xl bg-[#F6F8F6] border border-stone-200 p-3">
              <div className="text-[11px] text-stone-500">Attacks Resolved</div>
              <div className="font-mono font-bold text-[#0F5132] mt-1 tabular-nums">
                {incidentHistory.length}
              </div>
              <div className="text-[10px] text-stone-500 font-mono">this session</div>
            </div>
          </div>

          <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
            <div className="font-mono text-stone-600 truncate">
              <span className="font-semibold text-stone-800">Ledger Merkle Seal:</span>{' '}
              {bootAudit?.ledgerMerkleRoot ? `${bootAudit.ledgerMerkleRoot.slice(0, 32)}…` : 'Computing…'}
            </div>
            <button
              type="button"
              disabled={bootScanning}
              onClick={onRunBootScan}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 font-semibold shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${bootScanning ? 'animate-spin' : ''}`} />
              {lang === 'te' ? 'మళ్లీ తనిఖీ చేయి' : 'Re-Run Boot Audit'}
            </button>
          </div>
        </div>

        {/* Custom Payload Fuzzer */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-stone-200 p-5 space-y-3.5 flex flex-col justify-between">
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#B45309]" />
              {lang === 'te' ? 'కస్టమ్ పేలోడ్ ఫజర్ (WAF టెస్టర్)' : 'Custom Payload Fuzzer & Lock Trigger'}
            </h3>
            <p className="text-xs text-stone-500">
              {lang === 'te'
                ? 'ఏదైనా SQLi, XSS, కమాండ్ లేదా పాత్ పేలోడ్‌ను పరీక్షించండి. (యాప్ ఇన్‌పుట్‌లలో నేరుగా టైప్ చేసినా బ్యాక్‌గ్రౌండ్ గార్డ్ లాక్ చేస్తుంది.)'
                : 'Test any payload against the live Express WAF, or fire it live to verify instant app lockdown and recovery.'}
            </p>
            <textarea
              data-cyber-sandbox="true"
              rows={2}
              value={customPayload}
              onChange={(e) => setCustomPayload(e.target.value)}
              placeholder="Enter SQLi, XSS, path traversal, or normal text..."
              className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 font-mono text-xs text-stone-900 focus:outline-none focus:border-[#0F5132]"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={customTesting}
                onClick={() => handleCustomProbe(false)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-semibold text-stone-800 cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5 text-[#0F5132]" />
                {lang === 'te' ? 'సేఫ్ WAF టెస్ట్' : 'Probe WAF (Safe)'}
              </button>
              <button
                type="button"
                disabled={customTesting}
                onClick={() => handleCustomProbe(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                {lang === 'te' ? 'లైవ్ దాడి → లాక్ టెస్ట్' : 'Launch Attack → Lock App'}
              </button>
              <button
                type="button"
                disabled={socLoading || !customPayload.trim()}
                onClick={() =>
                  handleRunAiSoc(
                    customPayload,
                    customResult?.vector || 'CUSTOM_PROBE',
                    customResult?.matchedRule || 'LIVE_PAYLOAD'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D25] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                {socLoading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {lang === 'te' ? 'AI SOC విశ్లేషణ' : 'AI SOC Triage'}
              </button>
            </div>
          </div>

          {customResult && (
            <div
              className={`rounded-xl border p-3 text-xs font-mono ${
                customResult.blocked
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-bold">
                <span>
                  HTTP {customResult.statusCode} · {customResult.blocked ? 'BLOCKED' : 'CLEAN'} ({customResult.matchedRule})
                </span>
                <span>{customResult.latencyMs} ms</span>
              </div>
              <div className="text-[11px] font-sans mt-1 text-stone-700">
                {customResult.description}
              </div>
            </div>
          )}

          {socError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              {socError}
            </div>
          )}

          {socReport && (
            <div className="rounded-xl bg-[#F6F8F6] border border-emerald-200 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#0F5132] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Gemini AI SOC Playbook · {socReport.attackStage}
                </span>
                <span className="font-mono font-bold text-rose-700 tabular-nums">
                  Risk {socReport.riskScore}/100
                </span>
              </div>
              <p className="text-stone-800">{socReport.threatSummary}</p>
              <p className="text-stone-600 text-[11px]">
                <span className="font-semibold text-stone-800">Impact:</span> {socReport.businessImpact}
              </p>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-stone-700">
                {socReport.immediateActions.map((act, idx) => (
                  <li key={idx}>{act}</li>
                ))}
              </ul>
              <div className="rounded-lg bg-stone-900 text-emerald-200 p-2 font-mono text-[10px] break-words">
                {socReport.hardeningRuleHint}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2. Live Attack Simulator Grid (Instant App Lockdown Test) */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              <Flame className="w-4 h-4 text-rose-700" />
              {lang === 'te'
                ? 'లైవ్ సైబర్ దాడి సిమ్యులేటర్ (యాప్ లాక్ & రికవరీ పరీక్ష)'
                : 'Live Attack Simulator — Trigger Real App Lockdown & Resolution'}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              {lang === 'te'
                ? 'ఏదైనా దాడిని ప్రారంభించండి: బ్యాక్‌గ్రౌండ్ గార్డ్ దాడిని పట్టుకుని యాప్‌ను వెంటనే లాక్ చేస్తుంది, ఆపై 3 దశల్లో పరిష్కరించి యాప్‌ను తిరిగి తెరవవచ్చు.'
                : 'Launch any attack vector below to see the background shield intercept it, lock the entire application, and walk through cryptographic resolution to reopen the app.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {ATTACK_PRESETS.map((preset) => (
            <div
              key={preset.id}
              className="rounded-xl border border-stone-200 bg-[#FAFBF9] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-semibold text-rose-700">
                    {preset.owasp}
                  </span>
                  <span className="text-[11px] font-mono text-stone-500 tabular-nums">
                    CVSS {preset.cvss.toFixed(1)}
                  </span>
                </div>
                <div className="text-sm font-bold text-stone-900">
                  {lang === 'te' ? preset.titleTe : preset.titleEn}
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {lang === 'te' ? preset.summaryTe : preset.summaryEn}
                </p>
                <div className="rounded-lg bg-stone-900 text-amber-200 p-2 font-mono text-[10px] truncate">
                  {preset.payload}
                </div>
              </div>
              <button
                type="button"
                disabled={launchingPresetId !== null}
                onClick={() => handleLaunchAttackPreset(preset)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-stone-900 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {launchingPresetId === preset.id ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5" />
                )}
                {lang === 'te' ? 'దాడి ప్రారంభించు → యాప్ లాక్' : 'Simulate Attack → Lock App'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Full Automated 8-Vector OWASP Red-Team PenTest Battery */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#0F5132]" />
              {lang === 'te'
                ? 'ఆటోమేటెడ్ OWASP 8-వెక్టర్ పెనెట్రేషన్ టెస్ట్ సూట్ (సేఫ్ ఆడిట్)'
                : 'Automated OWASP Top 10 Red-Team PenTest Battery (Safe Report Mode)'}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              {lang === 'te'
                ? 'యాప్‌ను లాక్ చేయకుండా 8 నిజమైన సర్వర్ WAF, రేట్-లిమిటర్, JWT మరియు మెర్కిల్ పరీక్షలను నడుపుతుంది.'
                : 'Runs 8 real live probes against Express WAF, sliding-window rate limiter (429), Web Crypto HMAC-SHA256 JWT verifier, and SHA-256 Merkle tamper detector.'}
            </p>
          </div>
          <button
            type="button"
            disabled={penTestRunning}
            onClick={handleRunFullPenTest}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F5132] hover:bg-[#0B3D25] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {penTestRunning ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {penTestRunning
              ? 'Running 8 Live Probes…'
              : lang === 'te'
                ? 'మొత్తం 8 సైబర్ టెస్టులు నడుపు'
                : 'Run Full 8-Vector PenTest Suite'}
          </button>
        </div>

        {penTestResults.length > 0 && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                <div className="text-[11px] text-emerald-800">Defense Pass Rate</div>
                <div className="text-lg font-mono font-bold text-[#0F5132] tabular-nums">
                  {passedCount}/{penTestResults.length} ({Math.round((passedCount / penTestResults.length) * 100)}%)
                </div>
              </div>
              <div className="rounded-xl bg-stone-50 border border-stone-200 p-3">
                <div className="text-[11px] text-stone-500">Avg Detection Latency</div>
                <div className="text-lg font-mono font-bold text-stone-900 tabular-nums">
                  {avgLatency} ms
                </div>
              </div>
              <div className="rounded-xl bg-stone-50 border border-stone-200 p-3">
                <div className="text-[11px] text-stone-500">Highest CVSS Blocked</div>
                <div className="text-lg font-mono font-bold text-rose-700 tabular-nums">
                  {Math.max(...penTestResults.map((r) => r.cvss)).toFixed(1)}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-stone-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-stone-50 text-[11px] text-stone-500 uppercase border-b border-stone-200">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Attack Vector</th>
                    <th className="py-2.5 px-3 font-semibold">OWASP / CVSS</th>
                    <th className="py-2.5 px-3 font-semibold">Defense Layer</th>
                    <th className="py-2.5 px-3 font-semibold">Rule / HTTP</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Latency</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {penTestResults.map((row) => (
                    <tr key={row.id} className="hover:bg-stone-50/70">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-stone-900">{row.name}</div>
                        <div className="font-mono text-[10px] text-stone-500 truncate max-w-[260px]">
                          {row.payload}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-stone-700">
                        <div>{row.owasp}</div>
                        <div className="text-rose-700">CVSS {row.cvss.toFixed(1)}</div>
                      </td>
                      <td className="py-2.5 px-3 text-stone-700">{row.defenseMechanism}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-stone-800">
                        {row.matchedRule} · {row.statusCode}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-right tabular-nums text-stone-600">
                        {row.latencyMs} ms
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[11px] font-bold ${
                            row.passed ? 'text-[#0F5132]' : 'text-rose-700'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {row.passed ? 'BLOCKED' : 'ALERT'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* 4. Incident & Containment Forensics Log */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
        <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#0F5132]" />
          {lang === 'te'
            ? 'పరిష్కరించబడిన సైబర్ దాడుల ఫోరెన్సిక్ లాగ్'
            : 'Intercepted & Resolved Attack Forensics Log'}
        </h3>
        {incidentHistory.length === 0 ? (
          <div className="rounded-xl bg-stone-50 border border-stone-200 p-4 text-xs text-stone-500">
            {lang === 'te'
              ? 'ఇప్పటివరకు ఈ సెషన్‌లో ఎలాంటి దాడి లాక్‌లు జరగలేదు. పైన ఉన్న సిమ్యులేటర్ ద్వారా దాడిని పరీక్షించండి.'
              : 'No attacks intercepted yet in this session. Launch any simulator vector above—or type a malicious payload like <script>alert(1)</script> into any normal app input—to test automatic lockdown and resolution.'}
          </div>
        ) : (
          <div className="overflow-x-auto border border-stone-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-stone-50 text-[11px] text-stone-500 uppercase border-b border-stone-200">
                <tr>
                  <th className="py-2 px-3 font-semibold">Incident</th>
                  <th className="py-2 px-3 font-semibold">Vector & Source</th>
                  <th className="py-2 px-3 font-semibold">SHA-256 Fingerprint</th>
                  <th className="py-2 px-3 font-semibold">Clearance Token</th>
                  <th className="py-2 px-3 font-semibold text-right">Resolved In</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {incidentHistory.map((inc) => (
                  <tr key={inc.id}>
                    <td className="py-2.5 px-3 font-mono text-[11px] font-semibold text-stone-900">
                      <div>{inc.id}</div>
                      <div className="text-[10px] text-stone-500">
                        {new Date(inc.detectedAt).toLocaleTimeString()}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-stone-900">
                        {lang === 'te' ? inc.titleTe : inc.titleEn}
                      </div>
                      <div className="text-[11px] text-stone-500">{inc.sourceChannel}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-stone-600">
                      <span className="inline-flex items-center gap-1">
                        <Fingerprint className="w-3.5 h-3.5 text-stone-400" />
                        {inc.fingerprintSha256.slice(0, 18)}…
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#0F5132] font-semibold">
                      {inc.clearanceToken || 'CLR-VERIFIED'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-right tabular-nums text-stone-700">
                      {inc.resolutionDurationSec ?? 1}s
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
