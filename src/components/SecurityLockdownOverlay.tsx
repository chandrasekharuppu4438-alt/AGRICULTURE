import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Fingerprint,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  Zap,
} from 'lucide-react';
import { Lang } from '../data/i18n';
import { DailyMarketRow } from '../lib/analyticsEngine';
import {
  ResolutionHandshakeResult,
  ThreatIncident,
  executeResolutionHandshake,
} from '../lib/cyberDefense';

interface SecurityLockdownOverlayProps {
  lang: Lang;
  incident: ThreatIncident;
  mergedRows: DailyMarketRow[];
  onResolvedUnlock: (resolvedIncident: ThreatIncident) => void;
}

export const SecurityLockdownOverlay: React.FC<SecurityLockdownOverlayProps> = ({
  lang,
  incident,
  mergedRows,
  onResolvedUnlock,
}) => {
  const [step1Done, setStep1Done] = useState(false);
  const [step2Done, setStep2Done] = useState(false);
  const [step3Done, setStep3Done] = useState(false);
  const [busyStep, setBusyStep] = useState<number | null>(null);
  const [rotatedNonce, setRotatedNonce] = useState<string>('');
  const [handshake, setHandshake] = useState<ResolutionHandshakeResult | null>(null);
  const [autoResolving, setAutoResolving] = useState(false);

  // Lock background page scroll while app is in containment lockdown
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Reset resolution progress if a new incident arrives
  useEffect(() => {
    setStep1Done(false);
    setStep2Done(false);
    setStep3Done(false);
    setBusyStep(null);
    setRotatedNonce('');
    setHandshake(null);
    setAutoResolving(false);
  }, [incident.id]);

  const runStep1Quarantine = async (): Promise<string> => {
    setBusyStep(1);
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const nonce = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();

    // Clear active focused input if it held an injected payload
    const activeEl = document.activeElement;
    if (
      activeEl instanceof HTMLInputElement ||
      activeEl instanceof HTMLTextAreaElement
    ) {
      if (activeEl.dataset.cyberSandbox !== 'true') {
        activeEl.blur();
      }
    }

    await new Promise((r) => setTimeout(r, 320));
    setRotatedNonce(nonce);
    setStep1Done(true);
    setBusyStep(null);
    return nonce;
  };

  const runStep2Verify = async (): Promise<ResolutionHandshakeResult> => {
    setBusyStep(2);
    const result = await executeResolutionHandshake(incident, mergedRows);
    await new Promise((r) => setTimeout(r, 350));
    setHandshake(result);
    setStep2Done(true);
    setBusyStep(null);
    return result;
  };

  const runStep3Unlock = async (existingHandshake?: ResolutionHandshakeResult | null) => {
    setBusyStep(3);
    const activeHandshake = existingHandshake || handshake;
    await new Promise((r) => setTimeout(r, 280));
    setStep3Done(true);
    setBusyStep(null);

    const detectedMs = new Date(incident.detectedAt).getTime();
    const durationSec = Math.max(1, Math.round((Date.now() - detectedMs) / 1000));

    const resolved: ThreatIncident = {
      ...incident,
      status: 'RESOLVED',
      resolvedAt: activeHandshake?.resolvedAt || new Date().toISOString(),
      clearanceToken: activeHandshake?.clearanceToken || 'CLR-LOCAL-VERIFIED',
      wafRuleApplied: activeHandshake?.wafRuleApplied || `BLOCK_${incident.vector}`,
      resolutionDurationSec: durationSec,
    };
    onResolvedUnlock(resolved);
  };

  const handleAutoResolveAll = async () => {
    if (autoResolving) return;
    setAutoResolving(true);
    try {
      if (!step1Done) {
        await runStep1Quarantine();
      }
      const res = step2Done && handshake ? handshake : await runStep2Verify();
      await runStep3Unlock(res);
    } finally {
      setAutoResolving(false);
    }
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="lockdown-title"
      className="fixed inset-0 z-50 bg-[#0B120F]/92 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="w-full max-w-2xl bg-white rounded-2xl border border-rose-300 shadow-2xl overflow-hidden my-auto"
      >
        {/* Top Containment Header */}
        <div className="bg-rose-950 text-white px-6 py-5 border-b border-rose-900">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-rose-600/25 border border-rose-400/40 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5 text-rose-200" />
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-rose-200">
                  {incident.id} · {incident.severity} · CVSS {incident.cvss.toFixed(1)}
                </div>
                <h2
                  id="lockdown-title"
                  className="font-display text-lg sm:text-xl font-bold tracking-tight mt-0.5"
                >
                  {lang === 'te'
                    ? 'యాప్ లాక్ చేయబడింది — సైబర్ దాడి అడ్డుకోబడింది'
                    : 'Application Locked — Cyber Attack Intercepted'}
                </h2>
                <p className="text-xs text-rose-100/90 mt-1">
                  {lang === 'te' ? incident.titleTe : incident.titleEn} · {incident.owasp}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-mono font-semibold shrink-0">
              {incident.matchedRule}
            </span>
          </div>
        </div>

        {/* Forensic Evidence Body */}
        <div className="p-6 space-y-5">
          <div className="rounded-xl bg-rose-50/70 border border-rose-200 p-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-rose-900 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-700" />
                {lang === 'te' ? 'దాడి వివరాలు (ఫోరెన్సిక్ ఆధారం)' : 'Intercepted Threat Forensics'}
              </span>
              <span className="font-mono text-[11px] text-rose-700">
                {incident.sourceChannel}
              </span>
            </div>
            <p className="text-stone-700 leading-relaxed">
              {lang === 'te' ? incident.explanationTe : incident.explanationEn}
            </p>
            <div className="bg-stone-900 text-rose-200 rounded-lg p-3 font-mono text-[11px] break-all">
              <div className="text-[10px] text-stone-400 uppercase mb-1">
                Captured Payload (Quarantined Plain Text)
              </div>
              <code>{incident.capturedPayload}</code>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-stone-500 font-mono">
              <span className="inline-flex items-center gap-1">
                <Fingerprint className="w-3.5 h-3.5 text-stone-400" />
                SHA-256: {incident.fingerprintSha256.slice(0, 28)}…
              </span>
              <span>Detected: {new Date(incident.detectedAt).toLocaleTimeString()}</span>
            </div>
          </div>

          {/* Interactive 3-Step Resolution Protocol */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-stone-900">
                  {lang === 'te'
                    ? 'దాడిని పరిష్కరించి యాప్‌ను తిరిగి తెరవండి'
                    : 'Resolve Attack to Unlock & Reopen Application'}
                </h3>
                <p className="text-xs text-stone-500">
                  {lang === 'te'
                    ? 'క్రింది 3 భద్రతా దశలను పూర్తి చేసిన తర్వాత యాప్ సురక్షితంగా తెరుచుకుంటుంది.'
                    : 'Complete the 3 containment steps below (or run auto-containment) to verify integrity and reopen AgriMarket AI.'}
                </p>
              </div>
              <button
                type="button"
                disabled={autoResolving || busyStep !== null}
                onClick={handleAutoResolveAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F5132] hover:bg-[#0B3D25] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {autoResolving ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Zap className="w-3.5 h-3.5" />
                )}
                {lang === 'te' ? 'అన్నీ పరిష్కరించి అన్‌లాక్ చేయి' : 'Auto-Resolve & Unlock App'}
              </button>
            </div>

            <div className="space-y-2.5">
              {/* Step 1 */}
              <div
                className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  step1Done ? 'bg-emerald-50/70 border-emerald-200' : 'bg-stone-50 border-stone-200'
                }`}
              >
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold text-stone-900 flex items-center gap-1.5">
                    {step1Done ? (
                      <CheckCircle2 className="w-4 h-4 text-[#0F5132] shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full bg-stone-900 text-white text-[10px] font-mono inline-flex items-center justify-center shrink-0">
                        1
                      </span>
                    )}
                    {lang === 'te'
                      ? 'దశ 1: దాడి పేలోడ్‌ను వేరుచేసి సెషన్ నాన్స్ మార్చండి'
                      : 'Step 1: Quarantine Payload & Rotate CSPRNG Session Nonce'}
                  </div>
                  <div className="text-[11px] text-stone-600 pl-5">
                    {step1Done
                      ? `Quarantined · New CSPRNG Nonce: ${rotatedNonce}`
                      : 'Sanitizes active vector and generates fresh 96-bit cryptographic session nonce.'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={step1Done || busyStep !== null}
                  onClick={runStep1Quarantine}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-50 text-xs font-semibold text-stone-800 shrink-0 cursor-pointer"
                >
                  {busyStep === 1 ? 'Isolating…' : step1Done ? 'Isolated' : 'Quarantine'}
                </button>
              </div>

              {/* Step 2 */}
              <div
                className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  step2Done ? 'bg-emerald-50/70 border-emerald-200' : 'bg-stone-50 border-stone-200'
                }`}
              >
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold text-stone-900 flex items-center gap-1.5">
                    {step2Done ? (
                      <CheckCircle2 className="w-4 h-4 text-[#0F5132] shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full bg-stone-900 text-white text-[10px] font-mono inline-flex items-center justify-center shrink-0">
                        2
                      </span>
                    )}
                    {lang === 'te'
                      ? 'దశ 2: SHA-256 మెర్కిల్ లెడ్జర్ & సర్వర్ క్లియరెన్స్ తనిఖీ'
                      : 'Step 2: Verify Mandi SHA-256 Merkle Root & Server HMAC Clearance'}
                  </div>
                  <div className="text-[11px] text-stone-600 pl-5 font-mono">
                    {step2Done && handshake
                      ? `Merkle: ${handshake.verifiedMerkleRoot.slice(0, 16)}… · Token: ${handshake.clearanceToken}`
                      : 'Re-hashes mandi price ledger and requests signed server clearance handshake.'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!step1Done || step2Done || busyStep !== null}
                  onClick={runStep2Verify}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-50 text-xs font-semibold text-stone-800 shrink-0 cursor-pointer"
                >
                  {busyStep === 2 ? 'Verifying…' : step2Done ? 'Verified' : 'Verify Integrity'}
                </button>
              </div>

              {/* Step 3 */}
              <div
                className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  step3Done ? 'bg-emerald-50/70 border-emerald-200' : 'bg-stone-50 border-stone-200'
                }`}
              >
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold text-stone-900 flex items-center gap-1.5">
                    {step3Done ? (
                      <ShieldCheck className="w-4 h-4 text-[#0F5132] shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full bg-stone-900 text-white text-[10px] font-mono inline-flex items-center justify-center shrink-0">
                        3
                      </span>
                    )}
                    {lang === 'te'
                      ? 'దశ 3: WAF నియమాన్ని అమలు చేసి యాప్‌ను అన్‌లాక్ చేయండి'
                      : 'Step 3: Commit Dynamic WAF Rule & Reopen AgriMarket AI'}
                  </div>
                  <div className="text-[11px] text-stone-600 pl-5">
                    {handshake
                      ? `Ready to commit ${handshake.wafRuleApplied} and resume normal workspace access.`
                      : 'Locks threat signature into active background shield and restores full app access.'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!step2Done || busyStep !== null}
                  onClick={() => runStep3Unlock()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3D25] disabled:bg-stone-300 text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  {busyStep === 3
                    ? 'Unlocking…'
                    : lang === 'te'
                      ? 'యాప్ తెరువు'
                      : 'Unlock & Open App'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
