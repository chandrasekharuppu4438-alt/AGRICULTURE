import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileKey2,
  Fingerprint,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { CommodityInfo, DistrictInfo, StateName } from '../data/masterData';
import { Lang } from '../data/i18n';
import { DailyMarketRow } from '../lib/analyticsEngine';
import {
  ALGORITHM_COMPARISON_MATRIX,
  EcdhDemoResult,
  EcdsaSession,
  MerkleTreeResult,
  RsaSession,
  SymmetricCipherOutput,
  analyzePasswordStrength,
  buildPlayfairMatrix,
  buildSha256MerkleTree,
  caesarTransform,
  computeBitDiffPct,
  computeDigest,
  computeHmacSha256,
  decryptSymmetric,
  derivePbkdf2Hash,
  ecdsaSign,
  ecdsaVerify,
  encryptSymmetric,
  generateEcdsaKeypair,
  generateRsaOaepKeypair,
  playfairTransform,
  railFenceDecrypt,
  railFenceEncrypt,
  rsaDecrypt,
  rsaEncrypt,
  runEcdhKeyExchange,
  signHs256Jwt,
  verifyHs256Jwt,
  vigenereTransform,
} from '../lib/cryptoLab';
import { BootAuditReport, ThreatIncident } from '../lib/cyberDefense';
import { CyberTestingPanel } from './CyberTestingPanel';

type SecuritySubTab = 'testing' | 'symmetric' | 'asymmetric' | 'hashing' | 'classical' | 'diagnostics';

interface SecurityLabSectionProps {
  lang: Lang;
  stateName: StateName;
  district: DistrictInfo;
  mandi: string;
  commodity: CommodityInfo;
  mergedRows: DailyMarketRow[];
  autoLockEnabled: boolean;
  onToggleAutoLock: (enabled: boolean) => void;
  bootAudit: BootAuditReport | null;
  bootScanning: boolean;
  onRunBootScan: () => Promise<void>;
  onTriggerLockdown: (incident: ThreatIncident) => void;
  incidentHistory: ThreatIncident[];
}

export const SecurityLabSection: React.FC<SecurityLabSectionProps> = ({
  lang,
  stateName,
  district,
  mandi,
  commodity,
  mergedRows,
  autoLockEnabled,
  onToggleAutoLock,
  bootAudit,
  bootScanning,
  onRunBootScan,
  onTriggerLockdown,
  incidentHistory,
}) => {
  const [subTab, setSubTab] = useState<SecuritySubTab>('testing');

  const latestRow = mergedRows[mergedRows.length - 1];
  const defaultContract = `LOT RECEIPT | ${mandi} (${district.name}, ${stateName}) | ${commodity.name} | Modal: ₹${latestRow?.modalPrice || 5000}/q | Qty: 40q | Date: ${latestRow?.date || '2026-12-23'}`;

  // --- 1. Symmetric State (AES-256-GCM & AES-256-CBC) ---
  const [symAlg, setSymAlg] = useState<'AES-256-GCM' | 'AES-256-CBC'>('AES-256-GCM');
  const [symPlaintext, setSymPlaintext] = useState(defaultContract);
  const [symPassphrase, setSymPassphrase] = useState('AgriMarket#APTS2026!');
  const [symOutput, setSymOutput] = useState<SymmetricCipherOutput | null>(null);
  const [symDecrypted, setSymDecrypted] = useState<string>('');
  const [symError, setSymError] = useState<string | null>(null);
  const [symBusy, setSymBusy] = useState(false);

  // --- 2. Asymmetric State (RSA-OAEP, ECDSA P-256, ECDH P-256) ---
  const [rsaSession, setRsaSession] = useState<RsaSession | null>(null);
  const [rsaPlain, setRsaPlain] = useState(defaultContract.slice(0, 140));
  const [rsaCipher, setRsaCipher] = useState('');
  const [rsaDecrypted, setRsaDecrypted] = useState('');
  const [rsaBusy, setRsaBusy] = useState(false);

  const [ecdsaSession, setEcdsaSession] = useState<EcdsaSession | null>(null);
  const [ecdsaDoc, setEcdsaDoc] = useState(defaultContract);
  const [ecdsaSig, setEcdsaSig] = useState('');
  const [ecdsaValid, setEcdsaValid] = useState<boolean | null>(null);

  const [ecdhResult, setEcdhResult] = useState<EcdhDemoResult | null>(null);

  // --- 3. Hashing, HMAC, PBKDF2, Merkle Tree State ---
  const [hashInput, setHashInput] = useState(defaultContract);
  const [hashSecret, setHashSecret] = useState('mandi-webhook-signing-secret-2026');
  const [sha256, setSha256] = useState('');
  const [sha384, setSha384] = useState('');
  const [sha512, setSha512] = useState('');
  const [hmac256, setHmac256] = useState('');
  const [avalancheSha256, setAvalancheSha256] = useState('');
  const [avalanchePct, setAvalanchePct] = useState(0);

  const [pbkdf2Iter, setPbkdf2Iter] = useState(100000);
  const [pbkdf2Out, setPbkdf2Out] = useState<{ saltHex: string; derivedKeyHex: string; elapsedMs: number } | null>(null);
  const [pbkdf2Busy, setPbkdf2Busy] = useState(false);

  const [merkleTree, setMerkleTree] = useState<MerkleTreeResult | null>(null);
  const [merkleTamperIdx, setMerkleTamperIdx] = useState<number | null>(null);
  const [merkleTamperedRoot, setMerkleTamperedRoot] = useState<string | null>(null);

  // --- 4. Classical Ciphers State ---
  const [classicInput, setClassicInput] = useState('GUNTUR MIRCHI YARD MODAL PRICE');
  const [caesarShift, setCaesarShift] = useState(7);
  const [vigKey, setVigKey] = useState('TELANGANA');
  const [playfairKey, setPlayfairKey] = useState('ANDHRA');
  const [railCount, setRailCount] = useState(3);

  // --- 5. Security Diagnostics (Password Entropy + HS256 JWT) ---
  const [pwdTest, setPwdTest] = useState('Guntur#Mirchi2026!');
  const [jwtSecret, setJwtSecret] = useState('agrimarket-hs256-session-key');
  const [jwtToken, setJwtToken] = useState('');
  const [jwtValid, setJwtValid] = useState<boolean | null>(null);

  const pwdReport = useMemo(() => analyzePasswordStrength(pwdTest), [pwdTest]);

  // Live SHA / HMAC / Avalanche updates
  useEffect(() => {
    let active = true;
    (async () => {
      const [h256, h384, h512, hm] = await Promise.all([
        computeDigest('SHA-256', hashInput),
        computeDigest('SHA-384', hashInput),
        computeDigest('SHA-512', hashInput),
        computeHmacSha256(hashInput, hashSecret),
      ]);
      const flipped = hashInput.length > 0 ? `${hashInput.slice(0, -1)}${hashInput.endsWith('!') ? '?' : '!'}` : '!';
      const h256Flipped = await computeDigest('SHA-256', flipped);
      if (!active) return;
      setSha256(h256);
      setSha384(h384);
      setSha512(h512);
      setHmac256(hm);
      setAvalancheSha256(h256Flipped);
      setAvalanchePct(computeBitDiffPct(h256, h256Flipped));
    })();
    return () => {
      active = false;
    };
  }, [hashInput, hashSecret]);

  // Live Mandi Ledger Merkle Tree (last 8 days)
  const latest8LedgerStrings = useMemo(
    () =>
      mergedRows.slice(-8).map(
        (r) => `${r.date}|${r.mandi}|${r.commodityName}|₹${r.modalPrice}|${r.arrivalsTonnes}t`
      ),
    [mergedRows]
  );

  useEffect(() => {
    let active = true;
    buildSha256MerkleTree(latest8LedgerStrings).then((tree) => {
      if (!active) return;
      setMerkleTree(tree);
      setMerkleTamperIdx(null);
      setMerkleTamperedRoot(null);
    });
    return () => {
      active = false;
    };
  }, [latest8LedgerStrings]);

  // Handlers
  const handleSymEncrypt = async () => {
    setSymBusy(true);
    setSymError(null);
    setSymDecrypted('');
    try {
      const out = await encryptSymmetric(symPlaintext, symPassphrase, symAlg);
      setSymOutput(out);
    } catch (err) {
      setSymError(err instanceof Error ? err.message : 'Encryption failed.');
    } finally {
      setSymBusy(false);
    }
  };

  const handleSymDecrypt = async (tamper = false) => {
    if (!symOutput) return;
    setSymBusy(true);
    setSymError(null);
    try {
      let ct = symOutput.ciphertextB64;
      if (tamper && ct.length > 4) {
        const flippedChar = ct[2] === 'A' ? 'B' : 'A';
        ct = `${ct.slice(0, 2)}${flippedChar}${ct.slice(3)}`;
      }
      const plain = await decryptSymmetric(
        ct,
        symPassphrase,
        symOutput.saltHex,
        symOutput.ivHex,
        symOutput.algorithm
      );
      setSymDecrypted(plain);
    } catch {
      setSymDecrypted('');
      setSymError(
        tamper
          ? `${symOutput.algorithm} Authentication Failed: Ciphertext tampering detected! Decryption aborted safely.`
          : 'Decryption failed (wrong passphrase or corrupted ciphertext).'
      );
    } finally {
      setSymBusy(false);
    }
  };

  const handleRsaGenerate = async () => {
    setRsaBusy(true);
    try {
      const sess = await generateRsaOaepKeypair();
      setRsaSession(sess);
      setRsaCipher('');
      setRsaDecrypted('');
    } finally {
      setRsaBusy(false);
    }
  };

  const handleRsaEncrypt = async () => {
    if (!rsaSession) return;
    const ct = await rsaEncrypt(rsaSession.publicKey, rsaPlain);
    setRsaCipher(ct);
    setRsaDecrypted('');
  };

  const handleRsaDecrypt = async () => {
    if (!rsaSession || !rsaCipher) return;
    const pt = await rsaDecrypt(rsaSession.privateKey, rsaCipher);
    setRsaDecrypted(pt);
  };

  const handleEcdsaInitAndSign = async () => {
    const sess = ecdsaSession || (await generateEcdsaKeypair());
    if (!ecdsaSession) setEcdsaSession(sess);
    const sig = await ecdsaSign(sess.privateKey, ecdsaDoc);
    setEcdsaSig(sig);
    setEcdsaValid(await ecdsaVerify(sess.publicKey, ecdsaDoc, sig));
  };

  const handleEcdsaVerify = async (docToCheck: string) => {
    if (!ecdsaSession || !ecdsaSig) return;
    setEcdsaValid(await ecdsaVerify(ecdsaSession.publicKey, docToCheck, ecdsaSig));
  };

  const handleRunEcdh = async () => {
    setEcdhResult(await runEcdhKeyExchange());
  };

  const handlePbkdf2Run = async () => {
    setPbkdf2Busy(true);
    try {
      setPbkdf2Out(await derivePbkdf2Hash(symPassphrase, pbkdf2Iter));
    } finally {
      setPbkdf2Busy(false);
    }
  };

  const handleMerkleTamper = async (idx: number) => {
    setMerkleTamperIdx(idx);
    const tampered = latest8LedgerStrings.map((s, i) => (i === idx ? `${s} [MODIFIED +₹500]` : s));
    const tree = await buildSha256MerkleTree(tampered);
    setMerkleTamperedRoot(tree.root);
  };

  const handleGenerateJwt = async () => {
    const token = await signHs256Jwt(
      {
        sub: 'farmer_ap_ts',
        state: stateName,
        district: district.name,
        mandi,
        commodity: commodity.id,
        modalPriceRsQ: latestRow?.modalPrice || 5000,
        iat: Math.floor(Date.now() / 1000),
      },
      jwtSecret
    );
    setJwtToken(token);
    setJwtValid(true);
  };

  const handleVerifyJwt = async (tok: string) => {
    setJwtToken(tok);
    setJwtValid(await verifyHs256Jwt(tok, jwtSecret));
  };

  // Classical outputs
  const caesarOut = useMemo(() => caesarTransform(classicInput, caesarShift), [classicInput, caesarShift]);
  const vigOut = useMemo(() => vigenereTransform(classicInput, vigKey, false), [classicInput, vigKey]);
  const playfairGrid = useMemo(() => buildPlayfairMatrix(playfairKey), [playfairKey]);
  const playfairOut = useMemo(() => playfairTransform(classicInput, playfairKey, false), [classicInput, playfairKey]);
  const railOut = useMemo(() => railFenceEncrypt(classicInput, railCount), [classicInput, railCount]);
  const railBack = useMemo(() => railFenceDecrypt(railOut, railCount), [railOut, railCount]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Header & Algorithm Family Switcher */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-emerald-800">
              Web Crypto API (hardware-backed subtle crypto) · Real Encryption, Signatures, Key Exchange &amp; Hashing
            </div>
            <h1 className="text-xl md:text-2xl font-bold font-display text-stone-900">
              {lang === 'te'
                ? 'సైబర్ సెక్యూరిటీ & క్రిప్టోగ్రఫీ అల్గారిథమ్స్ ల్యాబ్'
                : 'Cybersecurity & Cryptographic Algorithms Workbench'}
            </h1>
            <p className="text-xs text-stone-500 max-w-2xl">
              Test AES-256-GCM/CBC, RSA-OAEP-2048, ECDSA P-256, ECDH P-256, SHA-256/384/512, HMAC-SHA256, PBKDF2, Merkle-tree mandi ledger verification, HS256 JWTs, and classical ciphers directly in your browser.
            </p>
          </div>
          <ShieldCheck className="w-7 h-7 text-[#0F5132] shrink-0" />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-stone-100 border border-stone-200 w-fit">
          {(
            [
              ['testing', 'Cyber Testing & Shield'],
              ['symmetric', 'AES-256 Symmetric'],
              ['asymmetric', 'RSA · ECDSA · ECDH'],
              ['hashing', 'SHA · HMAC · Merkle'],
              ['classical', 'Classical Ciphers'],
              ['diagnostics', 'Entropy · JWT · Matrix'],
            ] as [SecuritySubTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === id ? 'bg-white text-[#0F5132] shadow-xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 0: CYBER TESTING, LIVE ATTACK SIMULATOR & BACKGROUND SHIELD */}
      {subTab === 'testing' && (
        <CyberTestingPanel
          lang={lang}
          mandi={mandi}
          commodityName={commodity.name}
          mergedRows={mergedRows}
          autoLockEnabled={autoLockEnabled}
          onToggleAutoLock={onToggleAutoLock}
          bootAudit={bootAudit}
          bootScanning={bootScanning}
          onRunBootScan={onRunBootScan}
          onTriggerLockdown={onTriggerLockdown}
          incidentHistory={incidentHistory}
        />
      )}

      {/* TAB 1: SYMMETRIC ENCRYPTION (AES-256-GCM & AES-256-CBC) */}
      {subTab === 'symmetric' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold font-display text-stone-900">
                  Symmetric Encryption (PBKDF2-SHA256 → AES-256)
                </h2>
                <p className="text-xs text-stone-500">
                  100,000 PBKDF2 iterations + random 128-bit salt + fresh IV per encryption
                </p>
              </div>
              <Lock className="w-5 h-5 text-[#0F5132]" />
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-stone-100 border border-stone-200 text-xs">
              {(['AES-256-GCM', 'AES-256-CBC'] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => {
                    setSymAlg(a);
                    setSymOutput(null);
                    setSymDecrypted('');
                    setSymError(null);
                  }}
                  className={`py-2 rounded-md font-mono font-semibold transition-colors cursor-pointer ${
                    symAlg === a ? 'bg-white text-[#0F5132] shadow-xs' : 'text-stone-600'
                  }`}
                >
                  {a} {a === 'AES-256-GCM' ? '(AEAD)' : '(Block)'}
                </button>
              ))}
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-stone-500 font-medium">Mandi Trade Record / Plaintext Payload</span>
              <textarea
                rows={3}
                value={symPlaintext}
                onChange={(e) => setSymPlaintext(e.target.value)}
                className="w-full rounded-lg border border-stone-300 p-3 font-mono text-xs text-stone-900 focus:outline-none focus:border-[#0F5132]"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-stone-500 font-medium">Secret Passphrase (used with PBKDF2-SHA256)</span>
              <input
                type="text"
                value={symPassphrase}
                onChange={(e) => setSymPassphrase(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs text-stone-900 focus:outline-none focus:border-[#0F5132]"
              />
            </label>

            <button
              type="button"
              onClick={handleSymEncrypt}
              disabled={symBusy || !symPlaintext}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" />
              {symBusy ? 'Encrypting...' : `Encrypt with ${symAlg}`}
            </button>
          </div>

          <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold font-display text-stone-900">
                  Ciphertext Output &amp; Tamper Integrity Check
                </h2>
                <p className="text-xs text-stone-500">
                  Verify legitimate decryption vs simulated 1-character ciphertext tampering
                </p>
              </div>
              <Unlock className="w-5 h-5 text-amber-700" />
            </div>

            {symOutput ? (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5 font-mono">
                  <div className="p-2.5 rounded-lg bg-[#F6F8F6] border border-stone-200">
                    <div className="text-[10px] font-sans text-stone-500">128-bit Salt (Hex)</div>
                    <div className="text-[11px] text-stone-800 break-all mt-0.5">{symOutput.saltHex}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F6F8F6] border border-stone-200">
                    <div className="text-[10px] font-sans text-stone-500">
                      {symOutput.algorithm === 'AES-256-GCM' ? '96-bit IV / Nonce' : '128-bit IV'} · {symOutput.elapsedMs}ms
                    </div>
                    <div className="text-[11px] text-stone-800 break-all mt-0.5">{symOutput.ivHex}</div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[#F6F8F6] border border-stone-200 font-mono">
                  <div className="text-[10px] font-sans text-stone-500 mb-1">Base64 Ciphertext (+ GCM Auth Tag)</div>
                  <div className="text-[11px] text-emerald-950 break-all max-h-24 overflow-y-auto">
                    {symOutput.ciphertextB64}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSymDecrypt(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    Decrypt &amp; Verify
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSymDecrypt(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Simulate 1-Bit Tamper Attack
                  </button>
                </div>

                {symDecrypted && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 font-mono text-[11px]">
                    <div className="font-sans font-semibold text-emerald-800 mb-1">Verified Plaintext Output:</div>
                    {symDecrypted}
                  </div>
                )}

                {symError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{symError}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 rounded-xl border border-dashed border-stone-300 text-xs text-stone-500">
                Click Encrypt on the left to generate a real Web Crypto {symAlg} ciphertext with fresh random salt and IV.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ASYMMETRIC CRYPTOGRAPHY (RSA-OAEP-2048, ECDSA P-256, ECDH P-256) */}
      {subTab === 'asymmetric' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* RSA-OAEP-2048 */}
            <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold font-display text-stone-900">
                    RSA-OAEP (2048-bit, SHA-256)
                  </h2>
                  <p className="text-xs text-stone-500">
                    Public-key asymmetric encryption · Encrypt with Public Key, decrypt only with Private Key
                  </p>
                </div>
                <KeyRound className="w-5 h-5 text-[#0F5132] shrink-0" />
              </div>

              <button
                type="button"
                onClick={handleRsaGenerate}
                disabled={rsaBusy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rsaBusy ? 'animate-spin' : ''}`} />
                {rsaBusy ? 'Generating 2048-bit Primes...' : 'Generate RSA-2048 Keypair'}
              </button>

              {rsaSession && (
                <div className="space-y-3 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#F6F8F6] border border-stone-200 font-mono text-[10px] text-stone-700 whitespace-pre-wrap break-all">
                    {rsaSession.publicKeyPemPreview}
                    {'\n'}Generated in {rsaSession.keygenMs} ms
                  </div>
                  <input
                    type="text"
                    maxLength={170}
                    value={rsaPlain}
                    onChange={(e) => setRsaPlain(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRsaEncrypt}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                    >
                      Encrypt (Public Key)
                    </button>
                    <button
                      type="button"
                      disabled={!rsaCipher}
                      onClick={handleRsaDecrypt}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-50 disabled:opacity-40 font-semibold text-stone-800 cursor-pointer"
                    >
                      Decrypt (Private Key)
                    </button>
                  </div>
                  {rsaCipher && (
                    <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 font-mono text-[10px] break-all max-h-20 overflow-y-auto">
                      RSA Ciphertext: {rsaCipher}
                    </div>
                  )}
                  {rsaDecrypted && (
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 font-mono text-[11px] text-emerald-950">
                      Decrypted: {rsaDecrypted}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ECDSA P-256 Digital Signatures */}
            <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold font-display text-stone-900">
                    ECDSA P-256 Digital Contract Signature
                  </h2>
                  <p className="text-xs text-stone-500">
                    Cryptographically sign a mandi lot receipt and test non-repudiation against tampering
                  </p>
                </div>
                <FileKey2 className="w-5 h-5 text-amber-700 shrink-0" />
              </div>

              <textarea
                rows={2}
                value={ecdsaDoc}
                onChange={(e) => {
                  setEcdsaDoc(e.target.value);
                  if (ecdsaSig) void handleEcdsaVerify(e.target.value);
                }}
                className="w-full rounded-lg border border-stone-300 p-2.5 font-mono text-xs"
              />

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={handleEcdsaInitAndSign}
                  className="px-3.5 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white font-semibold cursor-pointer"
                >
                  Generate P-256 Key &amp; Sign Receipt
                </button>
                {ecdsaSig && (
                  <button
                    type="button"
                    onClick={() => {
                      const tampered = `${ecdsaDoc} +₹900`;
                      setEcdsaDoc(tampered);
                      void handleEcdsaVerify(tampered);
                    }}
                    className="px-3 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold cursor-pointer"
                  >
                    Tamper Price (+₹900)
                  </button>
                )}
              </div>

              {ecdsaSig && (
                <div className="space-y-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#F6F8F6] border border-stone-200 font-mono text-[10px] break-all">
                    Signature (Base64): {ecdsaSig}
                  </div>
                  <div
                    className={`p-3 rounded-lg border flex items-center gap-2 font-semibold ${
                      ecdsaValid
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    {ecdsaValid ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        <span>SIGNATURE VALID — Document matches P-256 public key with zero alteration</span>
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="w-4 h-4 text-rose-700" />
                        <span>INVALID SIGNATURE — Tampering detected after signing!</span>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ECDH P-256 Diffie-Hellman Live Handshake */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold font-display text-stone-900">
                  ECDH P-256 Diffie–Hellman Key Exchange Simulation
                </h2>
                <p className="text-xs text-stone-500">
                  Farmer (Alice) &amp; Mandi Buyer (Bob) exchange only public keys and independently derive an identical 256-bit shared secret
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunEcdh}
                className="px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold cursor-pointer"
              >
                Run Live ECDH Handshake
              </button>
            </div>

            {ecdhResult && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                <div className="p-3.5 rounded-xl bg-[#F6F8F6] border border-stone-200 space-y-2">
                  <div className="font-sans font-bold text-stone-900">Party A: Farmer (Alice)</div>
                  <div className="text-[10px] text-stone-500 break-all">
                    Public Key: {ecdhResult.alicePublicHex.slice(0, 64)}…
                  </div>
                  <div className="p-2 rounded bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-950 break-all">
                    Derived Shared Secret: {ecdhResult.aliceDerivedSecretHex}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F6F8F6] border border-stone-200 space-y-2">
                  <div className="font-sans font-bold text-stone-900">Party B: Mandi Buyer (Bob)</div>
                  <div className="text-[10px] text-stone-500 break-all">
                    Public Key: {ecdhResult.bobPublicHex.slice(0, 64)}…
                  </div>
                  <div className="p-2 rounded bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-950 break-all">
                    Derived Shared Secret: {ecdhResult.bobDerivedSecretHex}
                  </div>
                </div>
                <div className="md:col-span-2 text-xs font-sans font-semibold text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Shared secrets match identically ({ecdhResult.secretsMatch ? 'VERIFIED' : 'MISMATCH'}) in {ecdhResult.elapsedMs} ms without transmitting the secret over the network.
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: HASHING (SHA-256/384/512), HMAC-SHA256, PBKDF2 & MERKLE TREE */}
      {subTab === 'hashing' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold font-display text-stone-900">
                    SHA-2 Family Digests, HMAC-SHA256 &amp; Avalanche Effect
                  </h2>
                  <p className="text-xs text-stone-500">
                    Real-time digest computation showing how a 1-character change flips ~50% of output bits
                  </p>
                </div>
                <Fingerprint className="w-5 h-5 text-[#0F5132]" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-stone-500">Input Message</span>
                  <input
                    type="text"
                    value={hashInput}
                    onChange={(e) => setHashInput(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-500">HMAC Secret Key</span>
                  <input
                    type="text"
                    value={hashSecret}
                    onChange={(e) => setHashSecret(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs"
                  />
                </label>
              </div>

              <div className="space-y-2 font-mono text-[11px]">
                {[
                  ['SHA-256 (256-bit)', sha256],
                  ['SHA-384 (384-bit)', sha384],
                  ['SHA-512 (512-bit)', sha512],
                  ['HMAC-SHA256 (Keyed MAC)', hmac256],
                ].map(([lbl, val]) => (
                  <div key={lbl} className="p-2.5 rounded-lg bg-[#F6F8F6] border border-stone-200">
                    <div className="font-sans text-[10px] font-semibold text-stone-500">{lbl}</div>
                    <div className="text-stone-900 break-all mt-0.5">{val}</div>
                  </div>
                ))}
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <div className="font-sans text-xs font-semibold text-amber-950">
                    Avalanche Effect Test (1-Character Mutation): {avalanchePct}% of 256 bits flipped
                  </div>
                  <div className="text-[10px] text-amber-900 break-all mt-1">{avalancheSha256}</div>
                </div>
              </div>
            </div>

            {/* PBKDF2 Key Stretching Benchmark */}
            <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold font-display text-stone-900">
                    PBKDF2-SHA256 Key Stretching
                  </h2>
                  <p className="text-xs text-stone-500">
                    Measure computational defense against offline brute-force attacks
                  </p>
                </div>
                <Cpu className="w-5 h-5 text-amber-700" />
              </div>

              <label className="block space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-stone-500">Iterations</span>
                  <span className="font-mono font-bold text-stone-900">{pbkdf2Iter.toLocaleString('en-IN')}</span>
                </div>
                <input
                  type="range"
                  min={10000}
                  max={300000}
                  step={10000}
                  value={pbkdf2Iter}
                  onChange={(e) => setPbkdf2Iter(Number(e.target.value))}
                  className="w-full accent-[#0F5132]"
                />
              </label>

              <button
                type="button"
                onClick={handlePbkdf2Run}
                disabled={pbkdf2Busy}
                className="w-full py-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {pbkdf2Busy ? 'Running PBKDF2...' : 'Derive 256-bit Key & Benchmark'}
              </button>

              {pbkdf2Out && (
                <div className="space-y-2 font-mono text-[11px]">
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 font-sans text-xs text-emerald-950">
                    Completed <strong>{pbkdf2Iter.toLocaleString('en-IN')}</strong> rounds in{' '}
                    <strong className="font-mono">{pbkdf2Out.elapsedMs} ms</strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F6F8F6] border border-stone-200 break-all">
                    <span className="font-sans text-[10px] text-stone-500 block">Random 128-bit Salt:</span>
                    {pbkdf2Out.saltHex}
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F6F8F6] border border-stone-200 break-all">
                    <span className="font-sans text-[10px] text-stone-500 block">Derived 256-bit Key:</span>
                    {pbkdf2Out.derivedKeyHex}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Mandi Daily Ledger SHA-256 Merkle Tree Integrity */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold font-display text-stone-900">
                  Mandi Price Ledger SHA-256 Merkle Tree (Tamper-Evident Audit Log)
                </h2>
                <p className="text-xs text-stone-500">
                  Hashes the latest 8 daily rows for {mandi} ({commodity.name}) into one cryptographic Merkle Root. Click &ldquo;Tamper Row&rdquo; on any day to see the root invalidate immediately.
                </p>
              </div>
              {merkleTamperIdx !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setMerkleTamperIdx(null);
                    setMerkleTamperedRoot(null);
                  }}
                  className="text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
                >
                  Restore Clean Ledger
                </button>
              )}
            </div>

            {merkleTree && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-[11px]">
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                    <div className="font-sans text-[11px] font-semibold text-emerald-900">Trusted Merkle Root (SHA-256)</div>
                    <div className="break-all text-emerald-950 mt-1">{merkleTree.root}</div>
                  </div>
                  {merkleTamperedRoot && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200">
                      <div className="font-sans text-[11px] font-semibold text-rose-900">
                        Tampered Root (Row #{merkleTamperIdx! + 1} altered — MISMATCH!)
                      </div>
                      <div className="break-all text-rose-950 mt-1">{merkleTamperedRoot}</div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
                  {merkleTree.leaves.map((leaf, idx) => (
                    <div
                      key={leaf.label}
                      className={`p-3 rounded-lg border space-y-1.5 ${
                        merkleTamperIdx === idx ? 'bg-rose-50 border-rose-300' : 'bg-[#F6F8F6] border-stone-200'
                      }`}
                    >
                      <div className="font-mono text-[10px] text-stone-800 truncate" title={leaf.label}>
                        {leaf.label}
                      </div>
                      <div className="font-mono text-[10px] text-stone-500 truncate">{leaf.hash.slice(0, 24)}…</div>
                      <button
                        type="button"
                        onClick={() => void handleMerkleTamper(idx)}
                        className="text-[10px] font-semibold text-rose-700 hover:underline cursor-pointer"
                      >
                        Tamper Row #{idx + 1}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CLASSICAL & EDUCATIONAL CIPHERS */}
      {subTab === 'classical' && (
        <div className="space-y-5">
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Educational Ciphers Only:</strong> Caesar, Vigenère, Playfair, and Rail Fence are historical ciphers designed for learning cryptanalysis and must NEVER be used to protect real production data (use AES-256-GCM instead).
            </span>
          </div>

          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <label className="block space-y-1 text-xs">
              <span className="text-stone-500 font-semibold">Shared Input Message</span>
              <input
                type="text"
                value={classicInput}
                onChange={(e) => setClassicInput(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs text-stone-900"
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* Caesar */}
              <div className="p-4 rounded-xl bg-[#F6F8F6] border border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-900">1. Caesar Substitution Cipher</span>
                  <span className="font-mono text-emerald-900">Shift = +{caesarShift}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={25}
                  value={caesarShift}
                  onChange={(e) => setCaesarShift(Number(e.target.value))}
                  className="w-full accent-[#0F5132]"
                />
                <div className="p-2.5 rounded bg-white border border-stone-200 font-mono break-all">{caesarOut}</div>
              </div>

              {/* Vigenere */}
              <div className="p-4 rounded-xl bg-[#F6F8F6] border border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-stone-900">2. Vigenère Polyalphabetic Cipher</span>
                  <input
                    type="text"
                    value={vigKey}
                    onChange={(e) => setVigKey(e.target.value)}
                    placeholder="Key"
                    className="w-28 rounded border border-stone-300 bg-white px-2 py-1 font-mono text-[11px]"
                  />
                </div>
                <div className="p-2.5 rounded bg-white border border-stone-200 font-mono break-all">{vigOut}</div>
                <div className="text-[11px] text-stone-500 font-mono">
                  Decrypted check: {vigenereTransform(vigOut, vigKey, true)}
                </div>
              </div>

              {/* Playfair 5x5 */}
              <div className="p-4 rounded-xl bg-[#F6F8F6] border border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-stone-900">3. Playfair 5×5 Digraph Cipher</span>
                  <input
                    type="text"
                    value={playfairKey}
                    onChange={(e) => setPlayfairKey(e.target.value)}
                    placeholder="Key"
                    className="w-28 rounded border border-stone-300 bg-white px-2 py-1 font-mono text-[11px]"
                  />
                </div>
                <div className="grid grid-cols-5 gap-1 max-w-[180px] font-mono text-[11px]">
                  {playfairGrid.flat().map((cell, i) => (
                    <div
                      key={i}
                      className="py-1 text-center rounded bg-white border border-stone-200 font-semibold text-stone-800"
                    >
                      {cell}
                    </div>
                  ))}
                </div>
                <div className="p-2.5 rounded bg-white border border-stone-200 font-mono break-all">{playfairOut}</div>
              </div>

              {/* Rail Fence */}
              <div className="p-4 rounded-xl bg-[#F6F8F6] border border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-900">4. Rail Fence Transposition</span>
                  <span className="font-mono text-emerald-900">Rails = {railCount}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={6}
                  value={railCount}
                  onChange={(e) => setRailCount(Number(e.target.value))}
                  className="w-full accent-[#0F5132]"
                />
                <div className="p-2.5 rounded bg-white border border-stone-200 font-mono break-all">{railOut}</div>
                <div className="text-[11px] text-stone-500 font-mono">Decrypted check: {railBack}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PASSWORD ENTROPY, JWT HS256 INSPECTOR & ALGORITHM COMPARISON MATRIX */}
      {subTab === 'diagnostics' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Password Entropy & Brute-Force Analyzer */}
            <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-bold font-display text-stone-900">
                Password Entropy &amp; Offline Crack-Time Analyzer
              </h2>
              <input
                type="text"
                value={pwdTest}
                onChange={(e) => setPwdTest(e.target.value)}
                placeholder="Type a password to analyze entropy..."
                className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs"
              />
              <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                <div className="p-3 rounded-lg bg-[#F6F8F6]">
                  <div className="font-sans text-[10px] text-stone-500">Entropy</div>
                  <div className="text-lg font-bold text-stone-900">{pwdReport.entropyBits} bits</div>
                </div>
                <div className="p-3 rounded-lg bg-[#F6F8F6]">
                  <div className="font-sans text-[10px] text-stone-500">Strength</div>
                  <div
                    className={`text-sm font-bold font-sans mt-1 ${
                      pwdReport.strength === 'Very Strong' || pwdReport.strength === 'Strong'
                        ? 'text-emerald-800'
                        : pwdReport.strength === 'Moderate'
                        ? 'text-amber-800'
                        : 'text-rose-700'
                    }`}
                  >
                    {pwdReport.strength}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#F6F8F6]">
                  <div className="font-sans text-[10px] text-stone-500">100B/s GPU Rig</div>
                  <div className="text-sm font-bold text-stone-900 mt-1">{pwdReport.crackTimeLabel}</div>
                </div>
              </div>
              {pwdReport.warnings.length > 0 && (
                <ul className="text-xs text-amber-900 space-y-1 list-disc list-inside">
                  {pwdReport.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* HS256 JWT Signer & Verifier */}
            <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold font-display text-stone-900">
                  JWT (HS256) Live Signer &amp; Tamper Verifier
                </h2>
                <button
                  type="button"
                  onClick={handleGenerateJwt}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold cursor-pointer"
                >
                  Sign Session JWT
                </button>
              </div>
              <input
                type="text"
                value={jwtSecret}
                onChange={(e) => setJwtSecret(e.target.value)}
                placeholder="HMAC Signing Secret"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs"
              />
              <textarea
                rows={3}
                value={jwtToken}
                onChange={(e) => void handleVerifyJwt(e.target.value)}
                placeholder="Click 'Sign Session JWT' to mint a signed HS256 token, then edit any character to test signature rejection..."
                className="w-full rounded-lg border border-stone-300 p-2.5 font-mono text-[11px] break-all"
              />
              {jwtValid !== null && (
                <div
                  className={`p-2.5 rounded-lg text-xs font-semibold border ${
                    jwtValid
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {jwtValid ? 'HS256 Signature Verified — Token Intact' : 'INVALID JWT SIGNATURE — Payload or header modified!'}
                </div>
              )}
            </div>
          </div>

          {/* Complete Cybersecurity Algorithms Reference & Post-Quantum Comparison Matrix */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold font-display text-stone-900">
                Complete Cryptographic Algorithms Reference Matrix (Classical → Modern → NIST Post-Quantum)
              </h2>
              <p className="text-xs text-stone-500">
                Side-by-side comparison of security standards, key sizes, quantum resistance, and agricultural platform use cases
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500">
                    <th className="py-2 text-left font-medium">Algorithm</th>
                    <th className="py-2 text-left font-medium">Family</th>
                    <th className="py-2 text-left font-medium">Key / Digest Spec</th>
                    <th className="py-2 text-left font-medium">Status</th>
                    <th className="py-2 text-left font-medium">Quantum Impact</th>
                    <th className="py-2 text-left font-medium">AgriMarket Use Case</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {ALGORITHM_COMPARISON_MATRIX.map((row) => (
                    <tr key={row.name} className="hover:bg-stone-50">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-stone-900 whitespace-nowrap">{row.name}</td>
                      <td className="py-2.5 pr-3 text-stone-600 whitespace-nowrap">{row.family}</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-stone-600">{row.keyOrDigest}</td>
                      <td
                        className={`py-2.5 pr-3 font-semibold whitespace-nowrap ${
                          row.status === 'Recommended' || row.status === 'NIST PQC Standard'
                            ? 'text-emerald-800'
                            : row.status === 'Educational Only'
                            ? 'text-rose-700'
                            : 'text-amber-800'
                        }`}
                      >
                        {row.status}
                      </td>
                      <td className="py-2.5 pr-3 text-stone-600">{row.quantumImpact}</td>
                      <td className="py-2.5 text-stone-700">{row.agriUseCase}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};
