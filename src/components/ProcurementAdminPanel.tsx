import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  Lock,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { Lang } from '../data/i18n';
import {
  apiClaimAdmin,
  apiGetAdminStatus,
  apiImportProcurementCsv,
  apiLoginAdmin,
  apiLogoutRoleUser,
  fetchProcurementImportHistory,
  getInMemoryAuthToken,
  getProcurementReportDownloadUrl,
} from '../lib/liveApi';
import type {
  ProcurementDatasetType,
  ProcurementImportHistoryItem,
  ProcurementImportResult,
} from '../lib/procurementTypes';
import type { WorkspaceRole } from './BuyerMarketplacePanel';

interface ProcurementAdminPanelProps {
  lang: Lang;
  workspaceRole: WorkspaceRole;
  onDataMutated: () => void;
}

export const ProcurementAdminPanel: React.FC<ProcurementAdminPanelProps> = ({
  lang,
  workspaceRole,
  onDataMutated,
}) => {
  const [adminConfigured, setAdminConfigured] = useState<boolean>(false);
  const [adminSessionActive, setAdminSessionActive] = useState<boolean>(Boolean(getInMemoryAuthToken()));
  const [adminNameInput, setAdminNameInput] = useState('APMARKFED Nodal Officer');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authErr, setAuthErr] = useState<string | null>(null);

  const [datasetType, setDatasetType] = useState<ProcurementDatasetType | 'auto'>('auto');
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [csvText, setCsvText] = useState<string>('');
  const [previewResult, setPreviewResult] = useState<ProcurementImportResult | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importErr, setImportErr] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const [history, setHistory] = useState<ProcurementImportHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadStatusAndHistory = async () => {
    setHistoryLoading(true);
    try {
      const [status, items] = await Promise.all([apiGetAdminStatus(), fetchProcurementImportHistory()]);
      setAdminConfigured(Boolean(status.adminConfigured));
      setHistory(items);
    } catch {
      // ignore transient error
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    loadStatusAndHistory();
  }, []);

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr(null);
    setAuthMsg(null);
    setAuthBusy(true);
    try {
      if (!adminConfigured) {
        const res = await apiClaimAdmin({ name: adminNameInput.trim(), passcode: adminPasscode });
        setAdminConfigured(true);
        setAdminSessionActive(true);
        setAuthMsg(`Admin session active: ${res.user.name}`);
      } else {
        const res = await apiLoginAdmin(adminPasscode);
        setAdminSessionActive(true);
        setAuthMsg(`Admin session active: ${res.user.name}`);
      }
      setAdminPasscode('');
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminLogout = async () => {
    await apiLogoutRoleUser();
    setAdminSessionActive(false);
    setAuthMsg(null);
  };

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setImportErr(null);
    setImportSuccess(null);
    setPreviewResult(null);
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setImportErr('Please select a valid .csv file.');
      return;
    }
    if (file.size > 2_500_000) {
      setImportErr('File exceeds the 2.5 MB limit.');
      return;
    }
    const text = await file.text();
    setSelectedFileName(file.name);
    setCsvText(text);
  };

  const runImport = async (mode: 'preview' | 'commit') => {
    if (!selectedFileName || !csvText.trim()) {
      setImportErr('Select a CSV file before validating or importing.');
      return;
    }
    setImportBusy(true);
    setImportErr(null);
    setImportSuccess(null);
    try {
      const { status, data } = await apiImportProcurementCsv({
        fileName: selectedFileName,
        csvText,
        datasetType,
        mode,
      });

      if (status === 401 || status === 403) {
        setImportErr(
          data.message ||
            'Admin authentication is required on the server before previewing or importing procurement CSV datasets.'
        );
        return;
      }

      setPreviewResult(data);

      if (status === 409 && data.duplicateFileDetected) {
        setImportErr(
          `Duplicate file blocked (SHA-256 ${data.fileHash.slice(0, 12)}... matches batch ${data.existingBatchId}). No records were duplicated.`
        );
        return;
      }

      if (status === 400 && !data.headerValid) {
        setImportErr(data.headerError || 'CSV header validation failed.');
        return;
      }

      if (mode === 'commit' && data.committed) {
        setImportSuccess(
          `Committed ${data.validNewCount} new ${data.detectedDatasetType} record(s) from ${data.fileName} (${data.duplicateRecordCount} duplicates skipped, ${data.rejectedCount} rejected).`
        );
        await loadStatusAndHistory();
        onDataMutated();
      }
    } catch (err) {
      setImportErr(err instanceof Error ? err.message : 'Import request failed.');
    } finally {
      setImportBusy(false);
    }
  };

  const exportScopes: { scope: 'seasonal' | 'rbk' | 'districts' | 'mandals' | 'commodities'; labelEn: string; labelTe: string }[] = [
    { scope: 'seasonal', labelEn: 'Season-wise Full Records', labelTe: 'సీజన్ వారీ పూర్తి రికార్డులు' },
    { scope: 'rbk', labelEn: 'RBK-wise Full Records (2,170+)', labelTe: 'RBK వారీ పూర్తి రికార్డులు' },
    { scope: 'districts', labelEn: 'District Summary & Ranking', labelTe: 'జిల్లాల సారాంశం & ర్యాంకింగ్' },
    { scope: 'mandals', labelEn: 'Mandal Distribution Summary', labelTe: 'మండలాల పంపిణీ సారాంశం' },
    { scope: 'commodities', labelEn: 'Commodity & Price Comparison', labelTe: 'పంటల వారీ & ధర పోలిక' },
  ];

  return (
    <div className="space-y-6">
      {/* Admin Access Control Gate */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0F5132]" />
              {lang === 'te'
                ? 'అడ్మిన్ CSV డేటా నిర్వహణ & RBAC రక్షణ'
                : 'Admin CSV Data Management & Server RBAC Verification'}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              {lang === 'te'
                ? 'POST /api/procurement/import ఎండ్‌పాయింట్ సర్వర్-సైడ్ Admin టోకెన్‌తో మాత్రమే పనిచేస్తుంది. Farmer/Buyer లేదా అతిథులకు 401/403 నిరాకరణ.'
                : 'POST /api/procurement/import enforces server-side Admin RBAC. Public, Farmer, and Buyer sessions cannot mutate procurement tables.'}
            </p>
          </div>
          {adminSessionActive ? (
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-emerald-700">Admin Session Active</span>
              <button
                type="button"
                onClick={handleAdminLogout}
                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <span className="text-xs font-medium text-amber-700 inline-flex items-center gap-1.5 shrink-0">
              <Lock className="w-3.5 h-3.5" />
              {workspaceRole !== 'admin'
                ? 'Switch Workspace Role to Admin or Sign In Below'
                : 'Admin Server Token Required'}
            </span>
          )}
        </div>

        {!adminSessionActive && (
          <form onSubmit={handleAdminAuth} className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-stone-100">
            {!adminConfigured && (
              <input
                type="text"
                value={adminNameInput}
                onChange={(e) => setAdminNameInput(e.target.value)}
                placeholder="Admin display name"
                required
                minLength={2}
                className="px-3 py-2 rounded-lg border border-stone-300 text-xs text-stone-900 bg-white"
              />
            )}
            <input
              type="password"
              value={adminPasscode}
              onChange={(e) => setAdminPasscode(e.target.value)}
              placeholder={adminConfigured ? 'Enter Admin Passcode' : 'Create Admin Passcode (min 10 chars)'}
              required
              minLength={8}
              className="px-3 py-2 rounded-lg border border-stone-300 text-xs text-stone-900 bg-white md:col-span-2"
            />
            <button
              type="submit"
              disabled={authBusy}
              className="px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {authBusy ? 'Verifying...' : adminConfigured ? 'Unlock Admin Import' : 'Claim Initial Admin'}
            </button>
          </form>
        )}

        {authMsg && <div className="text-xs text-emerald-700 font-medium">{authMsg}</div>}
        {authErr && <div className="text-xs text-red-700 font-medium">{authErr}</div>}
      </section>

      {/* CSV Upload, Header Validation, Preview & Commit */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <Upload className="w-4 h-4 text-[#0F5132]" />
              {lang === 'te' ? 'కొత్త APMARKFED CSV అప్‌లోడ్ & ప్రివ్యూ' : 'Upload, Validate & Deduplicate APMARKFED CSV'}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Computes SHA-256 file hash and record fingerprints. Blank numeric fields or invalid values are rejected with exact row numbers—never coerced to 0.
            </p>
          </div>
          <select
            value={datasetType}
            onChange={(e) => setDatasetType(e.target.value as ProcurementDatasetType | 'auto')}
            aria-label="Dataset schema type"
            className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-medium text-stone-800"
          >
            <option value="auto">Auto-Detect Schema (Season-wise / RBK-wise)</option>
            <option value="seasonal">Force Season-wise Schema (6 cols)</option>
            <option value="rbk">Force RBK-wise Schema (7 cols)</option>
          </select>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 p-4 rounded-xl border border-dashed border-stone-300 bg-stone-50/70">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-semibold text-stone-800 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-[#0F5132]" />
            {selectedFileName ? `Selected: ${selectedFileName}` : 'Choose CSV File'}
          </button>

          <button
            type="button"
            disabled={!csvText || importBusy || !adminSessionActive}
            onClick={() => runImport('preview')}
            className="px-4 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            {importBusy ? 'Checking...' : '1. Validate & Preview'}
          </button>

          <button
            type="button"
            disabled={
              !previewResult ||
              !previewResult.headerValid ||
              previewResult.duplicateFileDetected ||
              previewResult.validNewCount === 0 ||
              importBusy ||
              !adminSessionActive
            }
            onClick={() => runImport('commit')}
            className="px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            2. Commit Valid Records ({previewResult?.validNewCount ?? 0})
          </button>
        </div>

        {importErr && (
          <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800 flex items-start gap-2">
            <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{importErr}</span>
          </div>
        )}

        {importSuccess && (
          <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{importSuccess}</span>
          </div>
        )}

        {previewResult && (
          <div className="space-y-4 pt-2 border-t border-stone-100">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-3 rounded-xl border border-stone-200 bg-stone-50/70">
                <div className="text-[11px] text-stone-500">Detected Schema</div>
                <div className="text-sm font-semibold text-stone-900 mt-0.5 uppercase">
                  {previewResult.detectedDatasetType || 'Invalid'}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-stone-200 bg-stone-50/70">
                <div className="text-[11px] text-stone-500">Rows Scanned</div>
                <div className="text-sm font-semibold text-stone-900 font-mono tabular-nums mt-0.5">
                  {previewResult.totalRowsInFile.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/60">
                <div className="text-[11px] text-emerald-800">Valid New Rows</div>
                <div className="text-sm font-semibold text-emerald-900 font-mono tabular-nums mt-0.5">
                  {previewResult.validNewCount.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/60">
                <div className="text-[11px] text-amber-800">Duplicates Skipped</div>
                <div className="text-sm font-semibold text-amber-900 font-mono tabular-nums mt-0.5">
                  {previewResult.duplicateRecordCount.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-red-200 bg-red-50/60">
                <div className="text-[11px] text-red-800">Rejected Rows</div>
                <div className="text-sm font-semibold text-red-900 font-mono tabular-nums mt-0.5">
                  {previewResult.rejectedCount.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <div className="text-[11px] text-stone-500 font-mono">
              SHA-256: {previewResult.fileHash} · Provenance Tag: {previewResult.dataSource}
            </div>

            {previewResult.previewRows.length > 0 && (
              <div className="overflow-x-auto border border-stone-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                    <tr>
                      {Object.keys(previewResult.previewRows[0]).map((col) => (
                        <th key={col} className="px-3 py-2 font-semibold whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {previewResult.previewRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-stone-50/80">
                        {Object.values(row).map((val, cIdx) => (
                          <td key={cIdx} className="px-3 py-2 font-mono tabular-nums whitespace-nowrap text-stone-800">
                            {val === null ? '—' : String(val)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {previewResult.rejectedRows.length > 0 && (
              <div className="border border-red-200 rounded-xl overflow-hidden">
                <div className="px-3 py-2 bg-red-50 text-xs font-semibold text-red-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Rejected Rows &amp; Validation Reasons ({previewResult.rejectedCount} total)
                </div>
                <div className="max-h-52 overflow-y-auto divide-y divide-red-100 bg-white">
                  {previewResult.rejectedRows.map((rej) => (
                    <div key={`${rej.rowNumber}-${rej.reason}`} className="px-3 py-2 text-xs">
                      <span className="font-mono font-semibold text-red-700 mr-2">Line {rej.rowNumber}:</span>
                      <span className="text-stone-900 font-medium">{rej.reason}</span>
                      <div className="text-[11px] text-stone-500 font-mono truncate mt-0.5">{rej.rawPreview}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Export Center (CSV + Excel .xls) */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#0F5132]" />
            {lang === 'te' ? 'CSV & ఎక్సెల్ (.xls) రిపోర్ట్ ఎగుమతి' : 'Export Clean Procurement Reports (CSV & Excel .xls)'}
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            All exports are generated directly from verified backend records with spreadsheet formula neutralization applied to every cell.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {exportScopes.map((item) => (
            <div
              key={item.scope}
              className="p-3.5 rounded-xl border border-stone-200 flex flex-col justify-between gap-3 bg-stone-50/40"
            >
              <div className="text-xs font-semibold text-stone-900">
                {lang === 'te' ? item.labelTe : item.labelEn}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={getProcurementReportDownloadUrl({ scope: item.scope, format: 'csv' })}
                  download
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-semibold text-stone-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </a>
                <a
                  href={getProcurementReportDownloadUrl({ scope: item.scope, format: 'xls' })}
                  download
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Excel (.xls)
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Import Audit History */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
            <History className="w-4 h-4 text-[#0F5132]" />
            {lang === 'te' ? 'CSV దిగుమతి చరిత్ర & డూప్లికేట్ ఆడిట్ లాగ్' : 'Import History & Deduplication Audit Log'}
          </h3>
          <span className="text-xs font-mono text-stone-500">{history.length} batch(es)</span>
        </div>

        {historyLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-10 rounded-lg bg-stone-100 animate-pulse" />
            ))}
          </div>
        ) : history.length === 0 ? (
          <div className="text-xs text-stone-500 py-6 text-center">No import batches recorded yet.</div>
        ) : (
          <div className="overflow-x-auto border border-stone-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">File Name</th>
                  <th className="px-3 py-2.5 font-semibold">Type</th>
                  <th className="px-3 py-2.5 font-semibold">Source Provenance</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Rows</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Inserted</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Duplicates Skipped</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Rejected</th>
                  <th className="px-3 py-2.5 font-semibold">SHA-256</th>
                  <th className="px-3 py-2.5 font-semibold">Imported At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-stone-50/80 align-top">
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-stone-900">{item.fileName}</div>
                      <div className="text-[11px] text-stone-500 max-w-sm mt-0.5">{item.notes}</div>
                    </td>
                    <td className="px-3 py-2.5 uppercase font-mono text-stone-700">{item.datasetType}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`text-[11px] font-semibold ${
                          item.dataSource === 'OFFICIAL_CSV' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {item.dataSource === 'OFFICIAL_CSV' ? 'Verified Official CSV' : 'Admin Uploaded (Unverified)'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{item.totalRowsInFile.toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {item.insertedCount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-700">
                      {item.duplicateCount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-red-700">
                      {item.rejectedCount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-stone-500">{item.fileHash.slice(0, 12)}...</td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-stone-600 whitespace-nowrap">
                      {new Date(item.importedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
