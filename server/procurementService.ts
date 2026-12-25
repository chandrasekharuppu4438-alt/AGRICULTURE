import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { COMMODITIES } from '../src/data/masterData.ts';
import type {
  CommodityProcurementSummary,
  DistrictProcurementSummary,
  MandalProcurementSummary,
  ProcurementCommoditiesResponse,
  ProcurementDataSource,
  ProcurementDatasetType,
  ProcurementDistrictsResponse,
  ProcurementImportHistoryItem,
  ProcurementImportResult,
  ProcurementMandalsResponse,
  ProcurementOverviewResponse,
  ProcurementRbksResponse,
  ProcurementSeasonalResponse,
  RbkAggregateRankRow,
  RbkProcurementRecord,
  RejectedCsvRow,
  SeasonGroup,
  SeasonProcurementRecord,
} from '../src/lib/procurementTypes.ts';
import { FileProcurementStore } from './firestoreProcurementStore.ts';
import type {
  PersistedProcurementSnapshot,
  ProcurementPersistenceAdapter,
} from './firestoreProcurementStore.ts';
import { PersistenceUnavailableError } from './phase1Repository.ts';

type PersistedProcurementStore = PersistedProcurementSnapshot;

const MAX_IMPORT_ROWS = 10_000;
const MAX_IMPORT_BYTES = 2_500_000;

// Official uploaded CSVs under public/assets/aistudio (verified SHA-256)
const OFFICIAL_SEED_FILES: {
  relativePath: string;
  displayName: string;
  datasetType: ProcurementDatasetType;
  expectedSha256: string;
  note: string;
}[] = [
  {
    relativePath: 'public/assets/aistudio/Seasonwiseprocurementdetails2023_0_3db143d2.csv',
    displayName: 'Seasonwiseprocurementdetails2023_0.csv',
    datasetType: 'seasonal',
    expectedSha256: '3db143d2e1fbb8a100b225f46b2713d24eb711d73d6e7fff125d22077fba3a28',
    note: 'Primary clean 6-column APMARKFED Season-wise procurement official CSV (Qty(MTs), No of Farmers, Amount(Rs)).',
  },
  {
    relativePath: 'public/assets/aistudio/Seasonwiseprocurementdetails2023_4e30798f.csv',
    displayName: 'Seasonwiseprocurementdetails2023.csv',
    datasetType: 'seasonal',
    expectedSha256: '4e30798f6ef826f720d3b88389b2dde579d50c27837b0fe07176bfecc70ab430',
    note: 'Audited against primary 6-column season CSV: all 97 records matched identically after stripping 6 trailing empty columns; 97 duplicate rows prevented.',
  },
  {
    relativePath: 'public/assets/aistudio/RBKWisefarmerdata_a9753fba.csv',
    displayName: 'RBKWisefarmerdata.csv',
    datasetType: 'rbk',
    expectedSha256: 'a9753fbac22cc63c9aab9cac6d68cbd49bef9cfbae8ecbd955cf1150cdf25d7b',
    note: 'Official APMARKFED RBK-wise farmer procurement dataset (2,170 rows across 12 districts, 287 named mandals, 3 rows missing Mandal preserved as null).',
  },
];

// Honest commodity mapping between APMARKFED CSV commodity labels and AgriMarket masterData.ts reference series
const APMARKFED_TO_MASTER_ID: Record<string, { masterId: string; note: string }> = {
  maize: {
    masterId: 'maize',
    note: 'Matched to Andhra Pradesh Maize REF 5Y 2021 baseline (₹/quintal). Implied APMARKFED Amount÷Qty closely tracks MSP per quintal.',
  },
  'bengal gram': {
    masterId: 'bengal_gram',
    note: 'Matched to Andhra Pradesh Bengal Gram REF 5Y 2021 baseline (₹/quintal). Implied APMARKFED Amount÷Qty matches ₹5,100–₹5,230/q MSP.',
  },
  redgram: {
    masterId: 'red_gram',
    note: 'Matched to Andhra Pradesh Red Gram (Tur) REF 5Y 2021 baseline (₹/quintal).',
  },
  'groundnut in shell': {
    masterId: 'groundnut',
    note: 'Matched to Andhra Pradesh Groundnut REF 5Y 2021 baseline (₹/quintal).',
  },
  'turmeric finger': {
    masterId: 'turmeric',
    note: 'Matched to Andhra Pradesh Turmeric REF 5Y 2021 baseline (₹/quintal); APMARKFED separates Finger and Bulb grades.',
  },
  'turmeric bulb': {
    masterId: 'turmeric',
    note: 'Matched to Andhra Pradesh Turmeric REF 5Y 2021 baseline (₹/quintal); bulb grade typically trades below finger grade.',
  },
  'green gram': {
    masterId: 'green_gram',
    note: 'Matched to Andhra Pradesh Green Gram REF 5Y 2021 baseline (₹/quintal).',
  },
};

function sha256(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function normalizeKeyPart(val: string | null | undefined): string {
  return String(val ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function normalizeDisplayText(val: string): string {
  return val.trim().replace(/\s+/g, ' ');
}

function classifySeasonGroup(season: string): SeasonGroup {
  const lower = season.toLowerCase();
  if (lower.includes('kharif')) return 'Kharif';
  if (lower.includes('rabi')) return 'Rabi';
  return 'Other';
}

function extractYearLabel(season: string): string {
  const m = season.match(/(20\d{2}(?:-\d{2})?)/);
  return m ? m[1] : season;
}

function parseStrictNonNegativeNumber(raw: string): { ok: true; value: number } | { ok: false; reason: string } {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!cleaned) {
    return { ok: false, reason: 'Missing required numeric value (blank cells are never coerced to 0)' };
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num)) {
    return { ok: false, reason: `Non-numeric value "${raw.trim().slice(0, 30)}"` };
  }
  if (num < 0) {
    return { ok: false, reason: `Negative value (${num}) is not allowed` };
  }
  return { ok: true, value: num };
}

function parseStrictNonNegativeInteger(raw: string): { ok: true; value: number } | { ok: false; reason: string } {
  const parsed = parseStrictNonNegativeNumber(raw);
  if (!parsed.ok) return parsed;
  if (!Number.isInteger(parsed.value)) {
    return { ok: false, reason: `Farmer count must be a whole number (got ${parsed.value})` };
  }
  return parsed;
}

/**
 * RFC-4180 compliant CSV parser supporting BOM, quoted commas, escaped quotes, and CRLF/LF.
 */
export function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  // Drop completely empty trailing lines
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function normalizeHeaderName(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\(mts\)|\(rs\)/g, '')
    .trim();
}

interface DetectedCsvSchema {
  datasetType: ProcurementDatasetType | null;
  headerValid: boolean;
  detectedHeaders: string[];
  expectedHeaders: string[];
  headerError: string | null;
  columnIndex: Record<string, number>;
}

function detectAndValidateHeaders(
  rawHeaderRow: string[],
  requestedType?: ProcurementDatasetType | 'auto'
): DetectedCsvSchema {
  // Trim trailing empty columns (as present in Seasonwiseprocurementdetails2023.csv)
  const trimmedHeaders = [...rawHeaderRow];
  while (trimmedHeaders.length > 0 && trimmedHeaders[trimmedHeaders.length - 1].trim() === '') {
    trimmedHeaders.pop();
  }
  const cleanHeaders = trimmedHeaders.map((h) => h.trim());
  const normalized = cleanHeaders.map(normalizeHeaderName);

  const findCol = (candidates: string[]) =>
    normalized.findIndex((h) => candidates.includes(h));

  const districtIdx = findCol(['district']);
  const seasonIdx = findCol(['season']);
  const qtyIdx = findCol(['qty', 'quantity']);
  const farmersIdx = findCol(['no of farmers', 'no. of farmers', 'farmers', 'farmer count']);
  const amountIdx = findCol(['amount', 'procurement amount']);
  const commodityIdx = findCol(['commodity', 'crop']);
  const mandalIdx = findCol(['mandal']);
  const rbkIdx = findCol(['rbk', 'rbk name']);

  const looksRbk = rbkIdx !== -1 || mandalIdx !== -1;
  const looksSeasonal = commodityIdx !== -1 && rbkIdx === -1;

  let resolvedType: ProcurementDatasetType | null = null;
  if (requestedType === 'seasonal' || requestedType === 'rbk') {
    resolvedType = requestedType;
  } else if (looksRbk) {
    resolvedType = 'rbk';
  } else if (looksSeasonal) {
    resolvedType = 'seasonal';
  }

  if (resolvedType === 'seasonal') {
    const expectedHeaders = ['District', 'Commodity', 'Season', 'Qty(MTs)', 'No of Farmers', 'Amount(Rs)'];
    const missing: string[] = [];
    if (districtIdx === -1) missing.push('District');
    if (commodityIdx === -1) missing.push('Commodity');
    if (seasonIdx === -1) missing.push('Season');
    if (qtyIdx === -1) missing.push('Qty(MTs)');
    if (farmersIdx === -1) missing.push('No of Farmers');
    if (amountIdx === -1) missing.push('Amount(Rs)');
    return {
      datasetType: 'seasonal',
      headerValid: missing.length === 0,
      detectedHeaders: cleanHeaders,
      expectedHeaders,
      headerError: missing.length > 0 ? `Missing required Season-wise columns: ${missing.join(', ')}` : null,
      columnIndex: {
        district: districtIdx,
        commodity: commodityIdx,
        season: seasonIdx,
        qty: qtyIdx,
        farmers: farmersIdx,
        amount: amountIdx,
      },
    };
  }

  if (resolvedType === 'rbk') {
    const expectedHeaders = ['District', 'Mandal', 'RBK', 'QTY(MTs)', 'No Of Farmers', 'Amount(Rs)', 'Season'];
    const missing: string[] = [];
    if (districtIdx === -1) missing.push('District');
    if (mandalIdx === -1) missing.push('Mandal');
    if (rbkIdx === -1) missing.push('RBK');
    if (qtyIdx === -1) missing.push('QTY(MTs)');
    if (farmersIdx === -1) missing.push('No Of Farmers');
    if (amountIdx === -1) missing.push('Amount(Rs)');
    if (seasonIdx === -1) missing.push('Season');
    return {
      datasetType: 'rbk',
      headerValid: missing.length === 0,
      detectedHeaders: cleanHeaders,
      expectedHeaders,
      headerError: missing.length > 0 ? `Missing required RBK-wise columns: ${missing.join(', ')}` : null,
      columnIndex: {
        district: districtIdx,
        mandal: mandalIdx,
        rbk: rbkIdx,
        qty: qtyIdx,
        farmers: farmersIdx,
        amount: amountIdx,
        season: seasonIdx,
      },
    };
  }

  return {
    datasetType: null,
    headerValid: false,
    detectedHeaders: cleanHeaders,
    expectedHeaders: [
      'Season-wise: District, Commodity, Season, Qty(MTs), No of Farmers, Amount(Rs)',
      'RBK-wise: District, Mandal, RBK, QTY(MTs), No Of Farmers, Amount(Rs), Season',
    ],
    headerError: 'Unrecognized CSV schema. Upload either APMARKFED Season-wise or RBK-wise procurement CSV headers.',
    columnIndex: {},
  };
}

function buildSeasonalFingerprint(r: {
  district: string;
  commodity: string;
  season: string;
  qty: number;
  farmers: number;
  amountRs: number;
}): string {
  // Primary identity is District|Commodity|Season + normalized values so exact duplicates across the two 2023 CSVs are guaranteed to match
  return sha256(
    [
      'seasonal',
      normalizeKeyPart(r.district),
      normalizeKeyPart(r.commodity),
      normalizeKeyPart(r.season),
      r.qty.toFixed(4),
      String(r.farmers),
      r.amountRs.toFixed(2),
    ].join('|')
  );
}

function buildSeasonalLogicalKey(district: string, commodity: string, season: string): string {
  return [normalizeKeyPart(district), normalizeKeyPart(commodity), normalizeKeyPart(season)].join('|');
}

function buildRbkFingerprint(r: {
  district: string;
  mandal: string | null;
  rbk: string;
  season: string;
  qty: number;
  farmers: number;
  amountRs: number;
}): string {
  // Note: 56 RBK-season tuples legitimately contain multiple crop lots (distinct qty/farmers/amount) because Commodity is omitted in RBKWisefarmerdata.csv.
  // Using full normalized tuple prevents false duplicate drops while blocking exact re-imports.
  return sha256(
    [
      'rbk',
      normalizeKeyPart(r.district),
      normalizeKeyPart(r.mandal),
      normalizeKeyPart(r.rbk),
      normalizeKeyPart(r.season),
      r.qty.toFixed(4),
      String(r.farmers),
      r.amountRs.toFixed(2),
    ].join('|')
  );
}

/**
 * Neutralize spreadsheet formula injection (=, +, -, @, \t, \r) before writing CSV or XML Excel cells.
 */
function sanitizeSpreadsheetCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const safe = sanitizeSpreadsheetCell(value);
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function seasonSortOrder(season: string): number {
  const yr = season.match(/20(\d{2})/);
  const baseYear = yr ? Number(yr[1]) * 10 : 0;
  const isRabi = season.toLowerCase().includes('rabi') ? 1 : 0;
  // Chronological order: Rabi 2019-20 (191), Kharif-2020 (200), Rabi 2020-21 (201), Kharif-2021 (210), Rabi 2021-22 (211), Kharif-2022 (220)
  return baseYear + isRabi;
}

export class ProcurementService {
  private readonly workspaceRoot: string;
  private readonly adapter: ProcurementPersistenceAdapter;
  private seasonalRecords: SeasonProcurementRecord[] = [];
  private rbkRecords: RbkProcurementRecord[] = [];
  private importHistory: ProcurementImportHistoryItem[] = [];
  private seasonalHashes = new Set<string>();
  private seasonalLogicalKeys = new Set<string>();
  private rbkHashes = new Set<string>();
  private importedFileHashes = new Map<string, string>(); // fileHash -> batchId

  private lastPersistError: string | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  constructor(
    workspaceRoot: string,
    options?: {
      dataStoreDir?: string;
      adapter?: ProcurementPersistenceAdapter;
      deferInit?: boolean;
    }
  ) {
    this.workspaceRoot = path.resolve(workspaceRoot);
    if (options?.adapter) {
      this.adapter = options.adapter;
    } else {
      const configuredDir = options?.dataStoreDir?.trim() || process.env.DATA_STORE_DIR?.trim();
      const baseDir = configuredDir
        ? path.resolve(configuredDir)
        : path.resolve(this.workspaceRoot, 'data');
      this.adapter = new FileProcurementStore(path.resolve(baseDir, 'procurement-store.json'));
    }

    if (!options?.deferInit) {
      this.initPromise = this.ready();
    }
  }

  public async ready(): Promise<void> {
    if (this.initialized) return;
    if (!this.initPromise) {
      this.initPromise = this.initializeAsync();
    }
    await this.initPromise;
  }

  public getStorageHealth(): {
    healthy: boolean;
    driver: string;
    seasonalRecords: number;
    rbkRecords: number;
    importBatches: number;
    lastError?: string;
  } {
    return {
      healthy: this.lastPersistError === null && this.seasonalRecords.length > 0 && this.rbkRecords.length > 0,
      driver: this.adapter.driver,
      seasonalRecords: this.seasonalRecords.length,
      rbkRecords: this.rbkRecords.length,
      importBatches: this.importHistory.length,
      ...(this.lastPersistError ? { lastError: this.lastPersistError } : {}),
    };
  }

  public async checkStorageHealth(): Promise<{
    healthy: boolean;
    driver: string;
    seasonalRecords: number;
    rbkRecords: number;
    importBatches: number;
    lastError?: string;
  }> {
    const adapterHealth = await this.adapter.healthCheck();
    const base = this.getStorageHealth();
    return {
      ...base,
      healthy: base.healthy && adapterHealth.healthy,
      ...(adapterHealth.detail && !base.lastError ? { lastError: adapterHealth.detail } : {}),
    };
  }

  private rebuildIndexes(): void {
    this.seasonalHashes.clear();
    this.seasonalLogicalKeys.clear();
    this.rbkHashes.clear();
    this.importedFileHashes.clear();

    for (const r of this.seasonalRecords) {
      this.seasonalHashes.add(r.recordHash);
      this.seasonalLogicalKeys.add(buildSeasonalLogicalKey(r.district, r.commodity, r.season));
    }
    for (const r of this.rbkRecords) {
      this.rbkHashes.add(r.recordHash);
    }
    for (const h of this.importHistory) {
      if (!this.importedFileHashes.has(h.fileHash)) {
        this.importedFileHashes.set(h.fileHash, h.id);
      }
    }
  }

  private async persistStore(): Promise<void> {
    const payload: PersistedProcurementStore = {
      version: 1,
      bootstrappedAt: new Date().toISOString(),
      seasonalRecords: this.seasonalRecords,
      rbkRecords: this.rbkRecords,
      importHistory: this.importHistory,
    };
    try {
      await this.adapter.save(payload);
      this.lastPersistError = null;
    } catch (err) {
      this.lastPersistError = err instanceof Error ? err.message : 'Failed to persist procurement store';
      if (err instanceof PersistenceUnavailableError) {
        throw err;
      }
      throw new PersistenceUnavailableError(this.lastPersistError, err);
    }
  }

  private async initializeAsync(): Promise<void> {
    try {
      const existing = await this.adapter.load();
      if (
        existing &&
        existing.version === 1 &&
        Array.isArray(existing.seasonalRecords) &&
        Array.isArray(existing.rbkRecords) &&
        Array.isArray(existing.importHistory) &&
        existing.seasonalRecords.length > 0 &&
        existing.rbkRecords.length > 0
      ) {
        this.seasonalRecords = existing.seasonalRecords;
        this.rbkRecords = existing.rbkRecords;
        this.importHistory = existing.importHistory;
        this.rebuildIndexes();
        this.lastPersistError = null;
        this.initialized = true;
        return;
      }
    } catch (err) {
      // In Cloud Firestore mode, surface real persistence failure cleanly rather than hiding it
      if (this.adapter.driver === 'firestore-admin') {
        this.lastPersistError = err instanceof Error ? err.message : 'Failed to load procurement store';
        throw err;
      }
      console.warn('Rebuilding local procurement store from official CSVs due to unreadable cache:', err);
    }

    await this.bootstrapFromOfficialCsvs();
    this.initialized = true;
  }

  public async bootstrapFromOfficialCsvs(): Promise<void> {
    this.seasonalRecords = [];
    this.rbkRecords = [];
    this.importHistory = [];
    this.rebuildIndexes();

    for (const seed of OFFICIAL_SEED_FILES) {
      const resolvedPath = path.resolve(this.workspaceRoot, seed.relativePath);
      if (!resolvedPath.startsWith(this.workspaceRoot + path.sep)) {
        continue;
      }
      if (!fs.existsSync(resolvedPath)) {
        console.warn(`Official APMARKFED CSV not found at ${seed.relativePath}`);
        continue;
      }
      const buf = fs.readFileSync(resolvedPath);
      const actualHash = sha256(buf);
      const verifiedOfficial: ProcurementDataSource =
        actualHash === seed.expectedSha256 ? 'OFFICIAL_CSV' : 'ADMIN_UPLOADED_UNVERIFIED';

      await this.ingestCsv({
        fileName: seed.displayName,
        csvText: buf.toString('utf8'),
        requestedDatasetType: seed.datasetType,
        mode: 'commit',
        actorName: 'System Official Bootstrap',
        forcedDataSource: verifiedOfficial,
        customNote: seed.note,
        skipPersist: true,
      });
    }

    await this.persistStore();
  }

  /**
   * Idempotently merges records and import history from a legacy local procurement-store.json
   * into the active persistence adapter (e.g. Cloud Firestore) with zero duplicates.
   */
  public async migrateFromLegacySnapshot(partial: Partial<PersistedProcurementStore>): Promise<{
    seasonalAdded: number;
    rbkAdded: number;
    historyAdded: number;
    duplicatesSkipped: number;
  }> {
    await this.ready();
    let seasonalAdded = 0;
    let rbkAdded = 0;
    let historyAdded = 0;
    let duplicatesSkipped = 0;

    for (const rec of partial.seasonalRecords || []) {
      const logicalKey = buildSeasonalLogicalKey(rec.district, rec.commodity, rec.season);
      if (this.seasonalHashes.has(rec.recordHash) || this.seasonalLogicalKeys.has(logicalKey)) {
        duplicatesSkipped += 1;
        continue;
      }
      this.seasonalRecords.push({ ...rec });
      this.seasonalHashes.add(rec.recordHash);
      this.seasonalLogicalKeys.add(logicalKey);
      seasonalAdded += 1;
    }

    for (const rec of partial.rbkRecords || []) {
      if (this.rbkHashes.has(rec.recordHash)) {
        duplicatesSkipped += 1;
        continue;
      }
      this.rbkRecords.push({ ...rec });
      this.rbkHashes.add(rec.recordHash);
      rbkAdded += 1;
    }

    const existingBatchIds = new Set(this.importHistory.map((h) => h.id));
    for (const item of partial.importHistory || []) {
      if (existingBatchIds.has(item.id) || this.importedFileHashes.has(item.fileHash)) {
        duplicatesSkipped += 1;
        continue;
      }
      this.importHistory.push({ ...item });
      existingBatchIds.add(item.id);
      this.importedFileHashes.set(item.fileHash, item.id);
      historyAdded += 1;
    }

    if (seasonalAdded > 0 || rbkAdded > 0 || historyAdded > 0) {
      await this.persistStore();
    }

    return { seasonalAdded, rbkAdded, historyAdded, duplicatesSkipped };
  }

  public async ingestCsv(params: {
    fileName: string;
    csvText: string;
    requestedDatasetType?: ProcurementDatasetType | 'auto';
    mode: 'preview' | 'commit';
    actorName: string;
    forcedDataSource?: ProcurementDataSource;
    customNote?: string;
    skipPersist?: boolean;
  }): Promise<ProcurementImportResult> {
    const cleanFileName = String(params.fileName || 'upload.csv')
      .replace(/[^a-zA-Z0-9._ -]/g, '_')
      .slice(0, 120);
    const rawCsv = String(params.csvText || '');
    const byteLen = Buffer.byteLength(rawCsv, 'utf8');
    const fileHash = sha256(Buffer.from(rawCsv, 'utf8'));
    const dataSource: ProcurementDataSource = params.forcedDataSource || 'ADMIN_UPLOADED_UNVERIFIED';

    if (byteLen === 0 || byteLen > MAX_IMPORT_BYTES) {
      return {
        mode: params.mode,
        detectedDatasetType: null,
        fileName: cleanFileName,
        fileHash,
        headerValid: false,
        detectedHeaders: [],
        expectedHeaders: [],
        headerError:
          byteLen === 0
            ? 'CSV content is empty.'
            : `CSV exceeds maximum allowed upload size (${(MAX_IMPORT_BYTES / 1_000_000).toFixed(1)} MB).`,
        duplicateFileDetected: false,
        existingBatchId: null,
        totalRowsInFile: 0,
        validNewCount: 0,
        duplicateRecordCount: 0,
        rejectedCount: 0,
        committed: false,
        dataSource,
        previewRows: [],
        rejectedRows: [],
        batchRecord: null,
      };
    }

    const existingBatchId = this.importedFileHashes.get(fileHash) || null;
    const rows = parseCsvRows(rawCsv);
    if (rows.length < 2) {
      return {
        mode: params.mode,
        detectedDatasetType: null,
        fileName: cleanFileName,
        fileHash,
        headerValid: false,
        detectedHeaders: rows[0] || [],
        expectedHeaders: [],
        headerError: 'CSV must include a header row and at least one data row.',
        duplicateFileDetected: Boolean(existingBatchId),
        existingBatchId,
        totalRowsInFile: Math.max(0, rows.length - 1),
        validNewCount: 0,
        duplicateRecordCount: 0,
        rejectedCount: 0,
        committed: false,
        dataSource,
        previewRows: [],
        rejectedRows: [],
        batchRecord: null,
      };
    }

    const schema = detectAndValidateHeaders(rows[0], params.requestedDatasetType || 'auto');
    if (!schema.headerValid || !schema.datasetType) {
      return {
        mode: params.mode,
        detectedDatasetType: schema.datasetType,
        fileName: cleanFileName,
        fileHash,
        headerValid: false,
        detectedHeaders: schema.detectedHeaders,
        expectedHeaders: schema.expectedHeaders,
        headerError: schema.headerError,
        duplicateFileDetected: Boolean(existingBatchId),
        existingBatchId,
        totalRowsInFile: rows.length - 1,
        validNewCount: 0,
        duplicateRecordCount: 0,
        rejectedCount: 0,
        committed: false,
        dataSource,
        previewRows: [],
        rejectedRows: [],
        batchRecord: null,
      };
    }

    const dataRows = rows.slice(1);
    if (dataRows.length > MAX_IMPORT_ROWS) {
      return {
        mode: params.mode,
        detectedDatasetType: schema.datasetType,
        fileName: cleanFileName,
        fileHash,
        headerValid: false,
        detectedHeaders: schema.detectedHeaders,
        expectedHeaders: schema.expectedHeaders,
        headerError: `CSV has ${dataRows.length} rows, exceeding the maximum ${MAX_IMPORT_ROWS} rows per upload.`,
        duplicateFileDetected: Boolean(existingBatchId),
        existingBatchId,
        totalRowsInFile: dataRows.length,
        validNewCount: 0,
        duplicateRecordCount: 0,
        rejectedCount: 0,
        committed: false,
        dataSource,
        previewRows: [],
        rejectedRows: [],
        batchRecord: null,
      };
    }

    if (existingBatchId) {
      return {
        mode: params.mode,
        detectedDatasetType: schema.datasetType,
        fileName: cleanFileName,
        fileHash,
        headerValid: true,
        detectedHeaders: schema.detectedHeaders,
        expectedHeaders: schema.expectedHeaders,
        headerError: null,
        duplicateFileDetected: true,
        existingBatchId,
        totalRowsInFile: dataRows.length,
        validNewCount: 0,
        duplicateRecordCount: dataRows.length,
        rejectedCount: 0,
        committed: false,
        dataSource,
        previewRows: [],
        rejectedRows: [],
        batchRecord: null,
      };
    }

    const batchId = `batch_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const rejectedRows: RejectedCsvRow[] = [];
    const previewRows: Record<string, string | number | null>[] = [];
    const newSeasonal: SeasonProcurementRecord[] = [];
    const newRbk: RbkProcurementRecord[] = [];
    const batchSeasonalHashes = new Set<string>();
    const batchSeasonalLogicalKeys = new Set<string>();
    const batchRbkHashes = new Set<string>();
    let duplicateRecordCount = 0;

    if (schema.datasetType === 'seasonal') {
      const idx = schema.columnIndex;
      for (let i = 0; i < dataRows.length; i++) {
        const lineNo = i + 2;
        const r = dataRows[i];
        const rawPreview = r.slice(0, 6).join(', ').slice(0, 140);
        const district = normalizeDisplayText(r[idx.district] || '');
        const commodity = normalizeDisplayText(r[idx.commodity] || '');
        const season = normalizeDisplayText(r[idx.season] || '');

        if (!district || !commodity || !season) {
          rejectedRows.push({
            rowNumber: lineNo,
            rawPreview,
            reason: 'Missing required text field (District, Commodity, or Season).',
          });
          continue;
        }

        const qtyParsed = parseStrictNonNegativeNumber(r[idx.qty] ?? '');
        if (!qtyParsed.ok) {
          rejectedRows.push({ rowNumber: lineNo, rawPreview, reason: `Qty(MTs): ${qtyParsed.reason}` });
          continue;
        }
        const farmersParsed = parseStrictNonNegativeInteger(r[idx.farmers] ?? '');
        if (!farmersParsed.ok) {
          rejectedRows.push({ rowNumber: lineNo, rawPreview, reason: `No of Farmers: ${farmersParsed.reason}` });
          continue;
        }
        const amountParsed = parseStrictNonNegativeNumber(r[idx.amount] ?? '');
        if (!amountParsed.ok) {
          rejectedRows.push({ rowNumber: lineNo, rawPreview, reason: `Amount(Rs): ${amountParsed.reason}` });
          continue;
        }

        const recordHash = buildSeasonalFingerprint({
          district,
          commodity,
          season,
          qty: qtyParsed.value,
          farmers: farmersParsed.value,
          amountRs: amountParsed.value,
        });
        const logicalKey = buildSeasonalLogicalKey(district, commodity, season);

        if (
          this.seasonalHashes.has(recordHash) ||
          this.seasonalLogicalKeys.has(logicalKey) ||
          batchSeasonalHashes.has(recordHash) ||
          batchSeasonalLogicalKeys.has(logicalKey)
        ) {
          duplicateRecordCount++;
          continue;
        }

        batchSeasonalHashes.add(recordHash);
        batchSeasonalLogicalKeys.add(logicalKey);

        const rec: SeasonProcurementRecord = {
          id: `sp_${batchId}_${i}`,
          district,
          commodity,
          season,
          seasonGroup: classifySeasonGroup(season),
          yearLabel: extractYearLabel(season),
          qty: qtyParsed.value,
          farmers: farmersParsed.value,
          amountRs: amountParsed.value,
          dataSource,
          importBatchId: batchId,
          sourceFile: cleanFileName,
          recordHash,
          importedAt: nowIso,
        };
        newSeasonal.push(rec);

        if (previewRows.length < 12) {
          previewRows.push({
            District: rec.district,
            Commodity: rec.commodity,
            Season: rec.season,
            'Qty(MTs)': rec.qty,
            'No of Farmers': rec.farmers,
            'Amount(Rs)': rec.amountRs,
          });
        }
      }
    } else {
      const idx = schema.columnIndex;
      for (let i = 0; i < dataRows.length; i++) {
        const lineNo = i + 2;
        const r = dataRows[i];
        const rawPreview = r.slice(0, 7).join(', ').slice(0, 140);
        const district = normalizeDisplayText(r[idx.district] || '');
        const mandalRaw = normalizeDisplayText(r[idx.mandal] || '');
        const mandal: string | null = mandalRaw.length > 0 ? mandalRaw : null;
        const rbk = normalizeDisplayText(r[idx.rbk] || '');
        const season = normalizeDisplayText(r[idx.season] || '');

        if (!district || !rbk || !season) {
          rejectedRows.push({
            rowNumber: lineNo,
            rawPreview,
            reason: 'Missing required text field (District, RBK, or Season).',
          });
          continue;
        }

        const qtyParsed = parseStrictNonNegativeNumber(r[idx.qty] ?? '');
        if (!qtyParsed.ok) {
          rejectedRows.push({ rowNumber: lineNo, rawPreview, reason: `QTY(MTs): ${qtyParsed.reason}` });
          continue;
        }
        const farmersParsed = parseStrictNonNegativeInteger(r[idx.farmers] ?? '');
        if (!farmersParsed.ok) {
          rejectedRows.push({ rowNumber: lineNo, rawPreview, reason: `No Of Farmers: ${farmersParsed.reason}` });
          continue;
        }
        const amountParsed = parseStrictNonNegativeNumber(r[idx.amount] ?? '');
        if (!amountParsed.ok) {
          rejectedRows.push({ rowNumber: lineNo, rawPreview, reason: `Amount(Rs): ${amountParsed.reason}` });
          continue;
        }

        const recordHash = buildRbkFingerprint({
          district,
          mandal,
          rbk,
          season,
          qty: qtyParsed.value,
          farmers: farmersParsed.value,
          amountRs: amountParsed.value,
        });

        if (this.rbkHashes.has(recordHash) || batchRbkHashes.has(recordHash)) {
          duplicateRecordCount++;
          continue;
        }

        batchRbkHashes.add(recordHash);

        const rec: RbkProcurementRecord = {
          id: `rbk_${batchId}_${i}`,
          district,
          mandal,
          rbk,
          season,
          seasonGroup: classifySeasonGroup(season),
          qty: qtyParsed.value,
          farmers: farmersParsed.value,
          amountRs: amountParsed.value,
          dataSource,
          importBatchId: batchId,
          sourceFile: cleanFileName,
          recordHash,
          importedAt: nowIso,
        };
        newRbk.push(rec);

        if (previewRows.length < 12) {
          previewRows.push({
            District: rec.district,
            Mandal: rec.mandal ?? '(Missing in source CSV)',
            RBK: rec.rbk,
            'QTY(MTs)': rec.qty,
            'No Of Farmers': rec.farmers,
            'Amount(Rs)': rec.amountRs,
            Season: rec.season,
          });
        }
      }
    }

    const validNewCount = schema.datasetType === 'seasonal' ? newSeasonal.length : newRbk.length;
    let batchRecord: ProcurementImportHistoryItem | null = null;
    let committed = false;

    if (params.mode === 'commit') {
      const prevSeasonalLen = this.seasonalRecords.length;
      const prevRbkLen = this.rbkRecords.length;

      if (schema.datasetType === 'seasonal' && newSeasonal.length > 0) {
        this.seasonalRecords.push(...newSeasonal);
      } else if (schema.datasetType === 'rbk' && newRbk.length > 0) {
        this.rbkRecords.push(...newRbk);
      }

      batchRecord = {
        id: batchId,
        fileName: cleanFileName,
        fileHash,
        datasetType: schema.datasetType,
        dataSource,
        importedBy: params.actorName,
        importedAt: nowIso,
        totalRowsInFile: dataRows.length,
        insertedCount: validNewCount,
        duplicateCount: duplicateRecordCount,
        rejectedCount: rejectedRows.length,
        duplicateFileSkipped: validNewCount === 0 && duplicateRecordCount === dataRows.length,
        notes:
          params.customNote ||
          (validNewCount === 0 && duplicateRecordCount > 0
            ? `All ${duplicateRecordCount} records matched existing records; 0 inserted.`
            : `Imported ${validNewCount} new ${schema.datasetType} records (${duplicateRecordCount} duplicates skipped, ${rejectedRows.length} rejected).`),
        sampleRejections: rejectedRows.slice(0, 20),
      };

      this.importHistory.unshift(batchRecord);
      this.rebuildIndexes();

      if (!params.skipPersist) {
        try {
          await this.persistStore();
        } catch (err) {
          // Roll back in-memory mutations so failed persistence never appears committed
          this.seasonalRecords.length = prevSeasonalLen;
          this.rbkRecords.length = prevRbkLen;
          this.importHistory.shift();
          this.rebuildIndexes();
          throw err;
        }
      }
      committed = true;
    }

    return {
      mode: params.mode,
      detectedDatasetType: schema.datasetType,
      fileName: cleanFileName,
      fileHash,
      headerValid: true,
      detectedHeaders: schema.detectedHeaders,
      expectedHeaders: schema.expectedHeaders,
      headerError: null,
      duplicateFileDetected: false,
      existingBatchId: null,
      totalRowsInFile: dataRows.length,
      validNewCount,
      duplicateRecordCount,
      rejectedCount: rejectedRows.length,
      committed,
      dataSource,
      previewRows,
      rejectedRows: rejectedRows.slice(0, 50),
      batchRecord,
    };
  }

  public getImportHistory(): ProcurementImportHistoryItem[] {
    return this.importHistory;
  }

  public getOverview(): ProcurementOverviewResponse {
    let sQty = 0;
    let sFarmers = 0;
    let sAmount = 0;
    let sOfficial = 0;
    let sUnverified = 0;

    const districtMap = new Map<string, { qty: number; farmers: number; amountRs: number }>();
    const commodityMap = new Map<string, { qty: number; farmers: number; amountRs: number }>();
    const seasonSet = new Set<string>();
    const groupMap = new Map<SeasonGroup, { qty: number; farmers: number; amountRs: number; records: number }>();

    for (const r of this.seasonalRecords) {
      sQty += r.qty;
      sFarmers += r.farmers;
      sAmount += r.amountRs;
      if (r.dataSource === 'OFFICIAL_CSV') sOfficial++;
      else sUnverified++;
      seasonSet.add(r.season);

      const d = districtMap.get(r.district) || { qty: 0, farmers: 0, amountRs: 0 };
      d.qty += r.qty;
      d.farmers += r.farmers;
      d.amountRs += r.amountRs;
      districtMap.set(r.district, d);

      const c = commodityMap.get(r.commodity) || { qty: 0, farmers: 0, amountRs: 0 };
      c.qty += r.qty;
      c.farmers += r.farmers;
      c.amountRs += r.amountRs;
      commodityMap.set(r.commodity, c);

      const g = groupMap.get(r.seasonGroup) || { qty: 0, farmers: 0, amountRs: 0, records: 0 };
      g.qty += r.qty;
      g.farmers += r.farmers;
      g.amountRs += r.amountRs;
      g.records += 1;
      groupMap.set(r.seasonGroup, g);
    }

    const districtSorted = Array.from(districtMap.entries())
      .map(([district, stats]) => ({
        district,
        qty: Number(stats.qty.toFixed(2)),
        farmers: stats.farmers,
        amountRs: Number(stats.amountRs.toFixed(2)),
        sharePct: sQty > 0 ? Number(((stats.qty / sQty) * 100).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.qty - a.qty);

    const commoditySorted = Array.from(commodityMap.entries())
      .map(([commodity, stats]) => ({
        commodity,
        qty: Number(stats.qty.toFixed(2)),
        farmers: stats.farmers,
        amountRs: Number(stats.amountRs.toFixed(2)),
        sharePct: sQty > 0 ? Number(((stats.qty / sQty) * 100).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.qty - a.qty);

    const top3Share = districtSorted.slice(0, 3).reduce((acc, d) => acc + d.sharePct, 0);
    const hhi = districtSorted.reduce((acc, d) => acc + d.sharePct * d.sharePct, 0);

    // RBK Scope (strictly separated — never added to Season-wise totals!)
    let rQty = 0;
    let rFarmers = 0;
    let rAmount = 0;
    let rOfficial = 0;
    let rUnverified = 0;
    let missingMandalRows = 0;
    const rDistricts = new Set<string>();
    const rMandals = new Set<string>();
    const rRbks = new Set<string>();
    const rSeasons = new Set<string>();
    const rbkSeasonCounts = new Map<string, number>();

    for (const r of this.rbkRecords) {
      rQty += r.qty;
      rFarmers += r.farmers;
      rAmount += r.amountRs;
      if (r.dataSource === 'OFFICIAL_CSV') rOfficial++;
      else rUnverified++;
      rDistricts.add(r.district);
      if (r.mandal) {
        rMandals.add(`${normalizeKeyPart(r.district)}|${normalizeKeyPart(r.mandal)}`);
      } else {
        missingMandalRows++;
      }
      rRbks.add(`${normalizeKeyPart(r.district)}|${normalizeKeyPart(r.mandal)}|${normalizeKeyPart(r.rbk)}`);
      rSeasons.add(r.season);
      const grpKey = `${normalizeKeyPart(r.district)}|${normalizeKeyPart(r.mandal)}|${normalizeKeyPart(r.rbk)}|${normalizeKeyPart(r.season)}`;
      rbkSeasonCounts.set(grpKey, (rbkSeasonCounts.get(grpKey) || 0) + 1);
    }

    const multiLotRbkSeasonGroups = Array.from(rbkSeasonCounts.values()).filter((c) => c > 1).length;
    const totalDuplicatesPrevented = this.importHistory.reduce((acc, h) => acc + h.duplicateCount, 0);
    const latestImport = this.importHistory[0] || null;

    return {
      stateScope: {
        datasetLabel: 'APMARKFED Season-wise State Procurement (6 Seasons: Rabi 2019-20 – Kharif-2022)',
        totalQty: Number(sQty.toFixed(2)),
        qtyHeaderUnit: 'MTs (Source CSV Header)',
        totalFarmerParticipations: sFarmers,
        totalAmountRs: Number(sAmount.toFixed(2)),
        districtCount: districtMap.size,
        commodityCount: commodityMap.size,
        seasonCount: seasonSet.size,
        recordCount: this.seasonalRecords.length,
        reportingPeriods: Array.from(seasonSet).sort((a, b) => seasonSortOrder(a) - seasonSortOrder(b)),
        topDistrict: districtSorted[0]
          ? {
              name: districtSorted[0].district,
              qty: districtSorted[0].qty,
              sharePct: districtSorted[0].sharePct,
              amountRs: districtSorted[0].amountRs,
              farmers: districtSorted[0].farmers,
            }
          : null,
        topCommodity: commoditySorted[0]
          ? {
              name: commoditySorted[0].commodity,
              qty: commoditySorted[0].qty,
              sharePct: commoditySorted[0].sharePct,
              amountRs: commoditySorted[0].amountRs,
              farmers: commoditySorted[0].farmers,
            }
          : null,
        concentrationTop3SharePct: Number(top3Share.toFixed(2)),
        concentrationHhi: Math.round(hhi),
        officialRecordCount: sOfficial,
        unverifiedRecordCount: sUnverified,
      },
      rbkScope: {
        datasetLabel: 'APMARKFED RBK-wise Village Granular Procurement (3 Seasons: Rabi 2019-20 – Rabi 2020-21)',
        totalQty: Number(rQty.toFixed(2)),
        totalFarmerParticipations: rFarmers,
        totalAmountRs: Number(rAmount.toFixed(2)),
        districtCount: rDistricts.size,
        mandalCount: rMandals.size,
        missingMandalRows,
        uniqueRbkCount: rRbks.size,
        recordCount: this.rbkRecords.length,
        multiLotRbkSeasonGroups,
        reportingPeriods: Array.from(rSeasons).sort((a, b) => seasonSortOrder(a) - seasonSortOrder(b)),
        officialRecordCount: rOfficial,
        unverifiedRecordCount: rUnverified,
      },
      lastImportAt: latestImport?.importedAt || null,
      lastImportFile: latestImport?.fileName || null,
      importBatchCount: this.importHistory.length,
      totalDuplicatesPrevented,
      aggregationNotes: [
        'Non-Double-Counting Rule: State Season-wise totals (17 districts, 6 seasons) and RBK-wise totals (12 districts, 3 seasons) are overlapping hierarchical views of APMARKFED procurement and are NEVER added together.',
        'Farmer Count Rule: Source CSVs report farmer counts per crop-season or RBK-lot row without unique farmer IDs. Totals represent cumulative farmer participations across seasons/lots, not deduplicated unique individuals.',
        'Duplicate Prevention: Seasonwiseprocurementdetails2023.csv (12 cols with 6 blank trailing cols) matched all 97 records of Seasonwiseprocurementdetails2023_0.csv (6 cols); all 97 duplicates were skipped automatically.',
        `RBK Data Integrity: ${missingMandalRows} RBK rows have blank Mandal in source CSV (preserved as Unspecified rather than fabricated); ${multiLotRbkSeasonGroups} RBK-season tuples represent multiple distinct crop lots (different implied rates) and are preserved intact.`,
      ],
      unitVerificationNote:
        'Source Unit Audit: Official APMARKFED CSV headers label quantity as Qty(MTs), and exact raw numbers are preserved unmodified. However, Amount(Rs) ÷ Qty equals official MSP per quintal (e.g., Maize ₹1,850/unit, Bengal gram ₹5,230/unit, Turmeric ₹6,850/unit), indicating numeric values align with quintals rather than metric tonnes. Always compare prices on ₹/unit (quintal-equivalent) basis.',
      districtPreview: districtSorted.slice(0, 12),
      seasonGroupSplit: (['Kharif', 'Rabi', 'Other'] as SeasonGroup[])
        .filter((sg) => groupMap.has(sg))
        .map((sg) => {
          const v = groupMap.get(sg)!;
          return {
            seasonGroup: sg,
            qty: Number(v.qty.toFixed(2)),
            farmers: v.farmers,
            amountRs: Number(v.amountRs.toFixed(2)),
            records: v.records,
          };
        }),
      commodityShare: commoditySorted,
    };
  }

  public getSeasonal(filters: {
    district?: string;
    commodity?: string;
    seasonGroup?: string;
  }): ProcurementSeasonalResponse {
    const districtFilter = filters.district?.trim() || null;
    const commodityFilter = filters.commodity?.trim() || null;
    const groupFilter = filters.seasonGroup?.trim() || null;

    const availableDistricts = Array.from(new Set(this.seasonalRecords.map((r) => r.district))).sort();
    const availableCommodities = Array.from(new Set(this.seasonalRecords.map((r) => r.commodity))).sort();

    const filtered = this.seasonalRecords.filter((r) => {
      if (districtFilter && normalizeKeyPart(r.district) !== normalizeKeyPart(districtFilter)) return false;
      if (commodityFilter && normalizeKeyPart(r.commodity) !== normalizeKeyPart(commodityFilter)) return false;
      if (groupFilter && r.seasonGroup.toLowerCase() !== groupFilter.toLowerCase()) return false;
      return true;
    });

    const kharif = { qty: 0, farmers: 0, amountRs: 0, records: 0, sharePct: 0 };
    const rabi = { qty: 0, farmers: 0, amountRs: 0, records: 0, sharePct: 0 };
    const seasonMap = new Map<
      string,
      {
        season: string;
        seasonGroup: SeasonGroup;
        qty: number;
        farmers: number;
        amountRs: number;
        districts: Set<string>;
        commodities: Set<string>;
        records: number;
      }
    >();
    const commMap = new Map<
      string,
      {
        commodity: string;
        kharifQty: number;
        rabiQty: number;
        totalQty: number;
        kharifFarmers: number;
        rabiFarmers: number;
        totalFarmers: number;
        kharifAmountRs: number;
        rabiAmountRs: number;
        totalAmountRs: number;
      }
    >();

    for (const r of filtered) {
      if (r.seasonGroup === 'Kharif') {
        kharif.qty += r.qty;
        kharif.farmers += r.farmers;
        kharif.amountRs += r.amountRs;
        kharif.records += 1;
      } else if (r.seasonGroup === 'Rabi') {
        rabi.qty += r.qty;
        rabi.farmers += r.farmers;
        rabi.amountRs += r.amountRs;
        rabi.records += 1;
      }

      const sm = seasonMap.get(r.season) || {
        season: r.season,
        seasonGroup: r.seasonGroup,
        qty: 0,
        farmers: 0,
        amountRs: 0,
        districts: new Set<string>(),
        commodities: new Set<string>(),
        records: 0,
      };
      sm.qty += r.qty;
      sm.farmers += r.farmers;
      sm.amountRs += r.amountRs;
      sm.districts.add(r.district);
      sm.commodities.add(r.commodity);
      sm.records += 1;
      seasonMap.set(r.season, sm);

      const cm = commMap.get(r.commodity) || {
        commodity: r.commodity,
        kharifQty: 0,
        rabiQty: 0,
        totalQty: 0,
        kharifFarmers: 0,
        rabiFarmers: 0,
        totalFarmers: 0,
        kharifAmountRs: 0,
        rabiAmountRs: 0,
        totalAmountRs: 0,
      };
      if (r.seasonGroup === 'Kharif') {
        cm.kharifQty += r.qty;
        cm.kharifFarmers += r.farmers;
        cm.kharifAmountRs += r.amountRs;
      } else if (r.seasonGroup === 'Rabi') {
        cm.rabiQty += r.qty;
        cm.rabiFarmers += r.farmers;
        cm.rabiAmountRs += r.amountRs;
      }
      cm.totalQty += r.qty;
      cm.totalFarmers += r.farmers;
      cm.totalAmountRs += r.amountRs;
      commMap.set(r.commodity, cm);
    }

    const combinedQty = kharif.qty + rabi.qty;
    kharif.qty = Number(kharif.qty.toFixed(2));
    kharif.amountRs = Number(kharif.amountRs.toFixed(2));
    kharif.sharePct = combinedQty > 0 ? Number(((kharif.qty / combinedQty) * 100).toFixed(2)) : 0;

    rabi.qty = Number(rabi.qty.toFixed(2));
    rabi.amountRs = Number(rabi.amountRs.toFixed(2));
    rabi.sharePct = combinedQty > 0 ? Number(((rabi.qty / combinedQty) * 100).toFixed(2)) : 0;

    const bySeason = Array.from(seasonMap.values())
      .map((s) => ({
        season: s.season,
        seasonGroup: s.seasonGroup,
        qty: Number(s.qty.toFixed(2)),
        farmers: s.farmers,
        amountRs: Number(s.amountRs.toFixed(2)),
        districtCount: s.districts.size,
        commodityCount: s.commodities.size,
        records: s.records,
      }))
      .sort((a, b) => seasonSortOrder(a.season) - seasonSortOrder(b.season));

    const commodityBySeasonGroup = Array.from(commMap.values())
      .map((c) => ({
        ...c,
        kharifQty: Number(c.kharifQty.toFixed(2)),
        rabiQty: Number(c.rabiQty.toFixed(2)),
        totalQty: Number(c.totalQty.toFixed(2)),
        kharifAmountRs: Number(c.kharifAmountRs.toFixed(2)),
        rabiAmountRs: Number(c.rabiAmountRs.toFixed(2)),
        totalAmountRs: Number(c.totalAmountRs.toFixed(2)),
      }))
      .sort((a, b) => b.totalQty - a.totalQty);

    return {
      filters: {
        district: districtFilter,
        commodity: commodityFilter,
        seasonGroup: groupFilter,
      },
      availableDistricts,
      availableCommodities,
      kharifSummary: kharif,
      rabiSummary: rabi,
      bySeason,
      commodityBySeasonGroup,
      records: [...filtered].sort((a, b) => b.qty - a.qty),
    };
  }

  public getDistricts(filters: {
    search?: string;
    season?: string;
    commodity?: string;
  }): ProcurementDistrictsResponse {
    const search = (filters.search || '').trim();
    const seasonFilter = filters.season?.trim() || null;
    const commodityFilter = filters.commodity?.trim() || null;

    const availableSeasons = Array.from(new Set(this.seasonalRecords.map((r) => r.season))).sort(
      (a, b) => seasonSortOrder(a) - seasonSortOrder(b)
    );
    const availableCommodities = Array.from(new Set(this.seasonalRecords.map((r) => r.commodity))).sort();

    // Compute RBK and mandal coverage per district (case-insensitive match)
    const rbkCoverage = new Map<string, { rbks: Set<string>; mandals: Set<string> }>();
    for (const r of this.rbkRecords) {
      const key = normalizeKeyPart(r.district);
      const entry = rbkCoverage.get(key) || { rbks: new Set<string>(), mandals: new Set<string>() };
      entry.rbks.add(`${normalizeKeyPart(r.mandal)}|${normalizeKeyPart(r.rbk)}`);
      if (r.mandal) entry.mandals.add(normalizeKeyPart(r.mandal));
      rbkCoverage.set(key, entry);
    }

    const filtered = this.seasonalRecords.filter((r) => {
      if (seasonFilter && normalizeKeyPart(r.season) !== normalizeKeyPart(seasonFilter)) return false;
      if (commodityFilter && normalizeKeyPart(r.commodity) !== normalizeKeyPart(commodityFilter)) return false;
      return true;
    });

    const dMap = new Map<
      string,
      {
        district: string;
        qty: number;
        farmers: number;
        amountRs: number;
        seasons: Set<string>;
        commodities: Map<string, { qty: number; farmers: number; amountRs: number; seasons: Set<string> }>;
      }
    >();

    for (const r of filtered) {
      const entry = dMap.get(r.district) || {
        district: r.district,
        qty: 0,
        farmers: 0,
        amountRs: 0,
        seasons: new Set<string>(),
        commodities: new Map(),
      };
      entry.qty += r.qty;
      entry.farmers += r.farmers;
      entry.amountRs += r.amountRs;
      entry.seasons.add(r.season);

      const c = entry.commodities.get(r.commodity) || {
        qty: 0,
        farmers: 0,
        amountRs: 0,
        seasons: new Set<string>(),
      };
      c.qty += r.qty;
      c.farmers += r.farmers;
      c.amountRs += r.amountRs;
      c.seasons.add(r.season);
      entry.commodities.set(r.commodity, c);
      dMap.set(r.district, entry);
    }

    const totalQty = Array.from(dMap.values()).reduce((acc, d) => acc + d.qty, 0);
    const totalFarmers = Array.from(dMap.values()).reduce((acc, d) => acc + d.farmers, 0);
    const totalAmountRs = Array.from(dMap.values()).reduce((acc, d) => acc + d.amountRs, 0);

    let districts: DistrictProcurementSummary[] = Array.from(dMap.values())
      .sort((a, b) => b.qty - a.qty)
      .map((d, index) => {
        const commList = Array.from(d.commodities.entries())
          .map(([commodity, c]) => ({
            commodity,
            qty: Number(c.qty.toFixed(2)),
            farmers: c.farmers,
            amountRs: Number(c.amountRs.toFixed(2)),
            seasons: Array.from(c.seasons).sort((a, b) => seasonSortOrder(a) - seasonSortOrder(b)),
          }))
          .sort((a, b) => b.qty - a.qty);

        // Fuzzy lookup for district naming differences (e.g. "Ananthapuramu" vs "ANANTHAPUR", "YSR Kadapa" vs "KADAPA")
        const normD = normalizeKeyPart(d.district);
        const cov =
          rbkCoverage.get(normD) ||
          (normD.includes('ananth') ? rbkCoverage.get('ananthapur') : undefined) ||
          (normD.includes('kadapa') ? rbkCoverage.get('kadapa') : undefined) ||
          (normD.includes('nellore') ? rbkCoverage.get('nellore') : undefined) ||
          (normD.includes('visakha') ? rbkCoverage.get('visakhapatnam') : undefined);

        return {
          rank: index + 1,
          district: d.district,
          qty: Number(d.qty.toFixed(2)),
          sharePct: totalQty > 0 ? Number(((d.qty / totalQty) * 100).toFixed(2)) : 0,
          farmers: d.farmers,
          amountRs: Number(d.amountRs.toFixed(2)),
          avgImpliedRatePerUnit: d.qty > 0 ? Math.round(d.amountRs / d.qty) : 0,
          commodityCount: commList.length,
          seasonCount: d.seasons.size,
          rbkCenterCount: cov ? cov.rbks.size : null,
          mandalCount: cov ? cov.mandals.size : null,
          topCommodity: commList[0]?.commodity || '-',
          commodities: commList,
        };
      });

    if (search) {
      const q = search.toLowerCase();
      districts = districts.filter(
        (d) =>
          d.district.toLowerCase().includes(q) ||
          d.commodities.some((c) => c.commodity.toLowerCase().includes(q))
      );
    }

    return {
      filters: { search, season: seasonFilter, commodity: commodityFilter },
      availableSeasons,
      availableCommodities,
      totalDistricts: districts.length,
      totalQty: Number(totalQty.toFixed(2)),
      totalFarmers,
      totalAmountRs: Number(totalAmountRs.toFixed(2)),
      districts,
    };
  }

  public getRbks(params: {
    district?: string;
    mandal?: string;
    season?: string;
    search?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    pageSize?: number;
  }): ProcurementRbksResponse {
    const districtFilter = params.district?.trim() || null;
    const mandalFilter = params.mandal?.trim() || null;
    const seasonFilter = params.season?.trim() || null;
    const search = (params.search || '').trim();
    const allowedSort = new Set(['qty', 'farmers', 'amountRs', 'rbk', 'district', 'mandal', 'season']);
    const sortBy = allowedSort.has(params.sortBy || '') ? String(params.sortBy) : 'qty';
    const sortDir: 'asc' | 'desc' = params.sortDir === 'asc' ? 'asc' : 'desc';
    const pageSize = Math.min(100, Math.max(10, Number(params.pageSize) || 25));

    const availableDistricts = Array.from(new Set(this.rbkRecords.map((r) => r.district))).sort();
    const availableSeasons = Array.from(new Set(this.rbkRecords.map((r) => r.season))).sort(
      (a, b) => seasonSortOrder(a) - seasonSortOrder(b)
    );

    const mandalPool = districtFilter
      ? this.rbkRecords.filter((r) => normalizeKeyPart(r.district) === normalizeKeyPart(districtFilter))
      : this.rbkRecords;
    const availableMandals = Array.from(
      new Set(mandalPool.map((r) => r.mandal).filter((m): m is string => Boolean(m)))
    ).sort();

    const filtered = this.rbkRecords.filter((r) => {
      if (districtFilter && normalizeKeyPart(r.district) !== normalizeKeyPart(districtFilter)) return false;
      if (mandalFilter) {
        if (mandalFilter === '__MISSING__') {
          if (r.mandal !== null) return false;
        } else if (normalizeKeyPart(r.mandal) !== normalizeKeyPart(mandalFilter)) {
          return false;
        }
      }
      if (seasonFilter && normalizeKeyPart(r.season) !== normalizeKeyPart(seasonFilter)) return false;
      if (search) {
        const q = search.toLowerCase();
        const hay = `${r.rbk} ${r.mandal || ''} ${r.district} ${r.season}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    let totalQty = 0;
    let totalFarmers = 0;
    let totalAmountRs = 0;
    let missingMandalRows = 0;

    // Aggregate per unique RBK for ranking charts
    const rbkAggMap = new Map<
      string,
      {
        rbk: string;
        district: string;
        mandal: string | null;
        totalQty: number;
        totalFarmers: number;
        totalAmountRs: number;
        lotCount: number;
        seasons: Set<string>;
      }
    >();

    for (const r of filtered) {
      totalQty += r.qty;
      totalFarmers += r.farmers;
      totalAmountRs += r.amountRs;
      if (r.mandal === null) missingMandalRows++;

      const key = `${normalizeKeyPart(r.district)}|${normalizeKeyPart(r.mandal)}|${normalizeKeyPart(r.rbk)}`;
      const agg = rbkAggMap.get(key) || {
        rbk: r.rbk,
        district: r.district,
        mandal: r.mandal,
        totalQty: 0,
        totalFarmers: 0,
        totalAmountRs: 0,
        lotCount: 0,
        seasons: new Set<string>(),
      };
      agg.totalQty += r.qty;
      agg.totalFarmers += r.farmers;
      agg.totalAmountRs += r.amountRs;
      agg.lotCount += 1;
      agg.seasons.add(r.season);
      rbkAggMap.set(key, agg);
    }

    const rbkAggList = Array.from(rbkAggMap.values());
    const topRbksByQty: RbkAggregateRankRow[] = [...rbkAggList]
      .sort((a, b) => b.totalQty - a.totalQty)
      .slice(0, 15)
      .map((item, idx) => ({
        rank: idx + 1,
        rbk: item.rbk,
        district: item.district,
        mandal: item.mandal,
        totalQty: Number(item.totalQty.toFixed(2)),
        totalFarmers: item.totalFarmers,
        totalAmountRs: Number(item.totalAmountRs.toFixed(2)),
        lotCount: item.lotCount,
        seasons: Array.from(item.seasons).sort((a, b) => seasonSortOrder(a) - seasonSortOrder(b)),
      }));

    const topRbksByFarmers: RbkAggregateRankRow[] = [...rbkAggList]
      .sort((a, b) => b.totalFarmers - a.totalFarmers)
      .slice(0, 15)
      .map((item, idx) => ({
        rank: idx + 1,
        rbk: item.rbk,
        district: item.district,
        mandal: item.mandal,
        totalQty: Number(item.totalQty.toFixed(2)),
        totalFarmers: item.totalFarmers,
        totalAmountRs: Number(item.totalAmountRs.toFixed(2)),
        lotCount: item.lotCount,
        seasons: Array.from(item.seasons).sort((a, b) => seasonSortOrder(a) - seasonSortOrder(b)),
      }));

    const sorted = [...filtered].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      switch (sortBy) {
        case 'farmers':
          return (a.farmers - b.farmers) * mul;
        case 'amountRs':
          return (a.amountRs - b.amountRs) * mul;
        case 'rbk':
          return a.rbk.localeCompare(b.rbk) * mul;
        case 'district':
          return a.district.localeCompare(b.district) * mul;
        case 'mandal':
          return (a.mandal || '').localeCompare(b.mandal || '') * mul;
        case 'season':
          return (seasonSortOrder(a.season) - seasonSortOrder(b.season)) * mul;
        case 'qty':
        default:
          return (a.qty - b.qty) * mul;
      }
    });

    const totalRows = sorted.length;
    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(params.page) || 1));
    const startIdx = (page - 1) * pageSize;

    const rows = sorted.slice(startIdx, startIdx + pageSize).map((r, i) => ({
      rank: startIdx + i + 1,
      id: r.id,
      district: r.district,
      mandal: r.mandal,
      rbk: r.rbk,
      season: r.season,
      seasonGroup: r.seasonGroup,
      qty: Number(r.qty.toFixed(2)),
      farmers: r.farmers,
      amountRs: Number(r.amountRs.toFixed(2)),
      impliedRatePerUnit: r.qty > 0 ? Math.round(r.amountRs / r.qty) : 0,
      dataSource: r.dataSource,
    }));

    return {
      filters: {
        district: districtFilter,
        mandal: mandalFilter,
        season: seasonFilter,
        search,
        sortBy,
        sortDir,
      },
      availableDistricts,
      availableMandals,
      availableSeasons,
      pagination: { page, pageSize, totalRows, totalPages },
      filteredTotals: {
        qty: Number(totalQty.toFixed(2)),
        farmers: totalFarmers,
        amountRs: Number(totalAmountRs.toFixed(2)),
        missingMandalRows,
      },
      rows,
      topRbksByQty,
      topRbksByFarmers,
    };
  }

  public getMandals(params: {
    district?: string;
    season?: string;
    search?: string;
  }): ProcurementMandalsResponse {
    const districtFilter = params.district?.trim() || null;
    const seasonFilter = params.season?.trim() || null;
    const search = (params.search || '').trim();

    const availableDistricts = Array.from(new Set(this.rbkRecords.map((r) => r.district))).sort();
    const availableSeasons = Array.from(new Set(this.rbkRecords.map((r) => r.season))).sort(
      (a, b) => seasonSortOrder(a) - seasonSortOrder(b)
    );

    const filtered = this.rbkRecords.filter((r) => {
      if (districtFilter && normalizeKeyPart(r.district) !== normalizeKeyPart(districtFilter)) return false;
      if (seasonFilter && normalizeKeyPart(r.season) !== normalizeKeyPart(seasonFilter)) return false;
      return true;
    });

    const mMap = new Map<
      string,
      {
        district: string;
        mandal: string;
        isMissingInSource: boolean;
        rbks: Set<string>;
        lotCount: number;
        qty: number;
        farmers: number;
        amountRs: number;
        seasons: Set<string>;
      }
    >();

    const missingSummary = {
      rowCount: 0,
      qty: 0,
      farmers: 0,
      amountRs: 0,
      districts: new Set<string>(),
    };

    for (const r of filtered) {
      const isMissing = r.mandal === null;
      const mandalLabel = r.mandal || 'Unspecified (Missing in Source CSV)';
      if (isMissing) {
        missingSummary.rowCount++;
        missingSummary.qty += r.qty;
        missingSummary.farmers += r.farmers;
        missingSummary.amountRs += r.amountRs;
        missingSummary.districts.add(r.district);
      }
      const key = `${normalizeKeyPart(r.district)}|${isMissing ? '__MISSING__' : normalizeKeyPart(r.mandal)}`;
      const entry = mMap.get(key) || {
        district: r.district,
        mandal: mandalLabel,
        isMissingInSource: isMissing,
        rbks: new Set<string>(),
        lotCount: 0,
        qty: 0,
        farmers: 0,
        amountRs: 0,
        seasons: new Set<string>(),
      };
      entry.rbks.add(normalizeKeyPart(r.rbk));
      entry.lotCount += 1;
      entry.qty += r.qty;
      entry.farmers += r.farmers;
      entry.amountRs += r.amountRs;
      entry.seasons.add(r.season);
      mMap.set(key, entry);
    }

    let mandals: MandalProcurementSummary[] = Array.from(mMap.values())
      .sort((a, b) => b.qty - a.qty)
      .map((m, idx) => ({
        rank: idx + 1,
        district: m.district,
        mandal: m.mandal,
        isMissingInSource: m.isMissingInSource,
        rbkCount: m.rbks.size,
        lotCount: m.lotCount,
        qty: Number(m.qty.toFixed(2)),
        farmers: m.farmers,
        amountRs: Number(m.amountRs.toFixed(2)),
        avgQtyPerRbk: m.rbks.size > 0 ? Number((m.qty / m.rbks.size).toFixed(2)) : 0,
        seasons: Array.from(m.seasons).sort((a, b) => seasonSortOrder(a) - seasonSortOrder(b)),
      }));

    if (search) {
      const q = search.toLowerCase();
      mandals = mandals.filter(
        (m) => m.mandal.toLowerCase().includes(q) || m.district.toLowerCase().includes(q)
      );
    }

    const totalQty = mandals.reduce((acc, m) => acc + m.qty, 0);
    const totalFarmers = mandals.reduce((acc, m) => acc + m.farmers, 0);
    const totalAmountRs = mandals.reduce((acc, m) => acc + m.amountRs, 0);
    const totalRbks = mandals.reduce((acc, m) => acc + m.rbkCount, 0);

    return {
      filters: { district: districtFilter, season: seasonFilter, search },
      availableDistricts,
      availableSeasons,
      totalMandals: mandals.filter((m) => !m.isMissingInSource).length,
      totalRbks,
      totalQty: Number(totalQty.toFixed(2)),
      totalFarmers,
      totalAmountRs: Number(totalAmountRs.toFixed(2)),
      missingMandalSummary: {
        rowCount: missingSummary.rowCount,
        qty: Number(missingSummary.qty.toFixed(2)),
        farmers: missingSummary.farmers,
        amountRs: Number(missingSummary.amountRs.toFixed(2)),
        districts: Array.from(missingSummary.districts).sort(),
      },
      mandals,
    };
  }

  public getCommodities(params: {
    district?: string;
    season?: string;
  }): ProcurementCommoditiesResponse {
    const districtFilter = params.district?.trim() || null;
    const seasonFilter = params.season?.trim() || null;

    const availableDistricts = Array.from(new Set(this.seasonalRecords.map((r) => r.district))).sort();
    const availableSeasons = Array.from(new Set(this.seasonalRecords.map((r) => r.season))).sort(
      (a, b) => seasonSortOrder(a) - seasonSortOrder(b)
    );

    const filtered = this.seasonalRecords.filter((r) => {
      if (districtFilter && normalizeKeyPart(r.district) !== normalizeKeyPart(districtFilter)) return false;
      if (seasonFilter && normalizeKeyPart(r.season) !== normalizeKeyPart(seasonFilter)) return false;
      return true;
    });

    const cMap = new Map<
      string,
      {
        commodity: string;
        qty: number;
        farmers: number;
        amountRs: number;
        kharifQty: number;
        rabiQty: number;
        districts: Map<string, { qty: number; farmers: number; amountRs: number }>;
        seasons: Map<string, { seasonGroup: SeasonGroup; qty: number; farmers: number; amountRs: number }>;
      }
    >();

    for (const r of filtered) {
      const entry = cMap.get(r.commodity) || {
        commodity: r.commodity,
        qty: 0,
        farmers: 0,
        amountRs: 0,
        kharifQty: 0,
        rabiQty: 0,
        districts: new Map(),
        seasons: new Map(),
      };
      entry.qty += r.qty;
      entry.farmers += r.farmers;
      entry.amountRs += r.amountRs;
      if (r.seasonGroup === 'Kharif') entry.kharifQty += r.qty;
      else if (r.seasonGroup === 'Rabi') entry.rabiQty += r.qty;

      const d = entry.districts.get(r.district) || { qty: 0, farmers: 0, amountRs: 0 };
      d.qty += r.qty;
      d.farmers += r.farmers;
      d.amountRs += r.amountRs;
      entry.districts.set(r.district, d);

      const s = entry.seasons.get(r.season) || {
        seasonGroup: r.seasonGroup,
        qty: 0,
        farmers: 0,
        amountRs: 0,
      };
      s.qty += r.qty;
      s.farmers += r.farmers;
      s.amountRs += r.amountRs;
      entry.seasons.set(r.season, s);

      cMap.set(r.commodity, entry);
    }

    const totalQty = Array.from(cMap.values()).reduce((acc, c) => acc + c.qty, 0);
    const totalFarmers = Array.from(cMap.values()).reduce((acc, c) => acc + c.farmers, 0);
    const totalAmountRs = Array.from(cMap.values()).reduce((acc, c) => acc + c.amountRs, 0);

    const commodities: CommodityProcurementSummary[] = Array.from(cMap.values())
      .sort((a, b) => b.qty - a.qty)
      .map((c, idx) => {
        const impliedRate = c.qty > 0 ? Math.round(c.amountRs / c.qty) : 0;
        const mapSpec = APMARKFED_TO_MASTER_ID[normalizeKeyPart(c.commodity)];
        const masterCrop = mapSpec ? COMMODITIES.find((m) => m.id === mapSpec.masterId) : undefined;
        const refPrice = masterCrop ? masterCrop.basePrice2021 : null;
        const deltaPct =
          refPrice && refPrice > 0 ? Number((((impliedRate - refPrice) / refPrice) * 100).toFixed(1)) : null;

        const districtRows = Array.from(c.districts.entries())
          .map(([district, stats]) => ({
            district,
            qty: Number(stats.qty.toFixed(2)),
            farmers: stats.farmers,
            amountRs: Number(stats.amountRs.toFixed(2)),
          }))
          .sort((a, b) => b.qty - a.qty);

        const seasonRows = Array.from(c.seasons.entries())
          .map(([season, stats]) => ({
            season,
            seasonGroup: stats.seasonGroup,
            qty: Number(stats.qty.toFixed(2)),
            farmers: stats.farmers,
            amountRs: Number(stats.amountRs.toFixed(2)),
          }))
          .sort((a, b) => seasonSortOrder(a.season) - seasonSortOrder(b.season));

        return {
          rank: idx + 1,
          commodity: c.commodity,
          qty: Number(c.qty.toFixed(2)),
          sharePct: totalQty > 0 ? Number(((c.qty / totalQty) * 100).toFixed(2)) : 0,
          farmers: c.farmers,
          amountRs: Number(c.amountRs.toFixed(2)),
          kharifQty: Number(c.kharifQty.toFixed(2)),
          rabiQty: Number(c.rabiQty.toFixed(2)),
          districtCount: districtRows.length,
          seasonCount: seasonRows.length,
          topDistrict: districtRows[0]?.district || '-',
          districts: districtRows,
          seasons: seasonRows,
          priceComparison: {
            matchedMasterCommodity: masterCrop ? masterCrop.name : null,
            masterCommodityId: masterCrop ? masterCrop.id : null,
            impliedProcurementRatePerUnitRs: impliedRate,
            referenceMandi2021BaselineRsQ: refPrice,
            deltaPctVsRef2021: deltaPct,
            comparisonStatus: masterCrop ? 'MATCHED_2021_REF' : 'NO_MATCHING_MANDI_SERIES',
            comparisonNote: masterCrop && mapSpec
              ? mapSpec.note
              : 'No matching commodity series in the 14-crop AgriMarket REF 5Y mandi module; displayed with APMARKFED procurement records only.',
          },
        };
      });

    return {
      filters: { district: districtFilter, season: seasonFilter },
      availableDistricts,
      availableSeasons,
      totalQty: Number(totalQty.toFixed(2)),
      totalFarmers,
      totalAmountRs: Number(totalAmountRs.toFixed(2)),
      unitComparisonCaveat:
        'Procurement quantities are APMARKFED government purchases and are strictly separate from daily mandi arrivals. Price comparisons pair APMARKFED implied rate (Amount ÷ Qty, which matches MSP ₹/quintal) against the 2021 AP Reference Mandi baseline ONLY for matched crops (2019-20 to 2022 reporting window).',
      commodities,
    };
  }

  public buildReportExport(params: {
    scope: 'seasonal' | 'rbk' | 'districts' | 'mandals' | 'commodities';
    format: 'json' | 'csv' | 'xls';
    district?: string;
    season?: string;
    commodity?: string;
  }): {
    contentType: string;
    fileName: string;
    body: string | Record<string, unknown>;
  } {
    let headers: string[] = [];
    let matrix: (string | number | null)[][] = [];
    const stamp = new Date().toISOString().slice(0, 10);

    if (params.scope === 'rbk') {
      const data = this.getRbks({
        district: params.district,
        season: params.season,
        page: 1,
        pageSize: 100,
      });
      // Export ALL matching RBK rows (not just page 1)
      const filtered = this.rbkRecords.filter((r) => {
        if (params.district && normalizeKeyPart(r.district) !== normalizeKeyPart(params.district)) return false;
        if (params.season && normalizeKeyPart(r.season) !== normalizeKeyPart(params.season)) return false;
        return true;
      });
      headers = ['District', 'Mandal', 'RBK', 'Season', 'QTY(MTs)', 'No Of Farmers', 'Amount(Rs)', 'DataSource'];
      matrix = filtered.map((r) => [
        r.district,
        r.mandal ?? 'Unspecified (Missing in Source CSV)',
        r.rbk,
        r.season,
        r.qty,
        r.farmers,
        r.amountRs,
        r.dataSource,
      ]);
      if (params.format === 'json') {
        return {
          contentType: 'application/json; charset=utf-8',
          fileName: `apmarkfed_rbk_report_${stamp}.json`,
          body: {
            exportedAt: new Date().toISOString(),
            scope: 'rbk',
            totalRows: filtered.length,
            totals: data.filteredTotals,
            rows: filtered,
          },
        };
      }
    } else if (params.scope === 'districts') {
      const data = this.getDistricts({ season: params.season, commodity: params.commodity });
      headers = ['Rank', 'District', 'Qty(MTs)', 'Share(%)', 'Farmer Participations', 'Amount(Rs)', 'Commodities', 'Seasons', 'Top Commodity'];
      matrix = data.districts.map((d) => [
        d.rank,
        d.district,
        d.qty,
        d.sharePct,
        d.farmers,
        d.amountRs,
        d.commodityCount,
        d.seasonCount,
        d.topCommodity,
      ]);
      if (params.format === 'json') {
        return {
          contentType: 'application/json; charset=utf-8',
          fileName: `apmarkfed_districts_report_${stamp}.json`,
          body: data as unknown as Record<string, unknown>,
        };
      }
    } else if (params.scope === 'mandals') {
      const data = this.getMandals({ district: params.district, season: params.season });
      headers = ['Rank', 'District', 'Mandal', 'RBK Count', 'Procurement Lots', 'Qty(MTs)', 'Farmer Participations', 'Amount(Rs)'];
      matrix = data.mandals.map((m) => [
        m.rank,
        m.district,
        m.mandal,
        m.rbkCount,
        m.lotCount,
        m.qty,
        m.farmers,
        m.amountRs,
      ]);
      if (params.format === 'json') {
        return {
          contentType: 'application/json; charset=utf-8',
          fileName: `apmarkfed_mandals_report_${stamp}.json`,
          body: data as unknown as Record<string, unknown>,
        };
      }
    } else if (params.scope === 'commodities') {
      const data = this.getCommodities({ district: params.district, season: params.season });
      headers = [
        'Rank',
        'Commodity',
        'Qty(MTs)',
        'Share(%)',
        'Kharif Qty',
        'Rabi Qty',
        'Farmer Participations',
        'Amount(Rs)',
        'Implied Rate (Rs/unit)',
        'Top District',
      ];
      matrix = data.commodities.map((c) => [
        c.rank,
        c.commodity,
        c.qty,
        c.sharePct,
        c.kharifQty,
        c.rabiQty,
        c.farmers,
        c.amountRs,
        c.priceComparison.impliedProcurementRatePerUnitRs,
        c.topDistrict,
      ]);
      if (params.format === 'json') {
        return {
          contentType: 'application/json; charset=utf-8',
          fileName: `apmarkfed_commodities_report_${stamp}.json`,
          body: data as unknown as Record<string, unknown>,
        };
      }
    } else {
      const data = this.getSeasonal({
        district: params.district,
        commodity: params.commodity,
      });
      headers = ['District', 'Commodity', 'Season', 'Season Group', 'Qty(MTs)', 'No of Farmers', 'Amount(Rs)', 'DataSource'];
      matrix = data.records.map((r) => [
        r.district,
        r.commodity,
        r.season,
        r.seasonGroup,
        r.qty,
        r.farmers,
        r.amountRs,
        r.dataSource,
      ]);
      if (params.format === 'json') {
        return {
          contentType: 'application/json; charset=utf-8',
          fileName: `apmarkfed_seasonal_report_${stamp}.json`,
          body: data as unknown as Record<string, unknown>,
        };
      }
    }

    if (params.format === 'csv') {
      const csvLines = [
        headers.map(escapeCsvCell).join(','),
        ...matrix.map((row) => row.map(escapeCsvCell).join(',')),
      ];
      return {
        contentType: 'text/csv; charset=utf-8',
        fileName: `apmarkfed_${params.scope}_${stamp}.csv`,
        body: '\uFEFF' + csvLines.join('\r\n'),
      };
    }

    // SpreadsheetML 2003 XML (.xls) — opens natively in Microsoft Excel & LibreOffice Calc with zero extra dependencies
    const xmlRows = [
      `<Row>${headers
        .map((h) => `<Cell><Data ss:Type="String">${escapeXml(sanitizeSpreadsheetCell(h))}</Data></Cell>`)
        .join('')}</Row>`,
      ...matrix.map(
        (row) =>
          `<Row>${row
            .map((cell) => {
              if (typeof cell === 'number' && Number.isFinite(cell)) {
                return `<Cell><Data ss:Type="Number">${cell}</Data></Cell>`;
              }
              return `<Cell><Data ss:Type="String">${escapeXml(sanitizeSpreadsheetCell(cell))}</Data></Cell>`;
            })
            .join('')}</Row>`
      ),
    ].join('\n');

    const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="APMARKFED_${escapeXml(params.scope.toUpperCase())}">
    <Table>
      ${xmlRows}
    </Table>
  </Worksheet>
</Workbook>`;

    return {
      contentType: 'application/vnd.ms-excel; charset=utf-8',
      fileName: `apmarkfed_${params.scope}_${stamp}.xls`,
      body: workbookXml,
    };
  }

  /**
   * Compact, verified factual summary injected into Gemini AI prompts so the assistant answers
   * APMARKFED procurement questions with 100% real computed figures and strict unit/aggregation honesty.
   */
  public buildGeminiProcurementBrief(): Record<string, unknown> {
    const overview = this.getOverview();
    const seasonal = this.getSeasonal({});
    const rbks = this.getRbks({ page: 1, pageSize: 10 });
    const districts = this.getDistricts({});
    const commodities = this.getCommodities({});

    return {
      source: 'APMARKFED Official CSV Datasets (Deduplicated & Verified)',
      reportingPeriodsState: overview.stateScope.reportingPeriods,
      reportingPeriodsRbk: overview.rbkScope.reportingPeriods,
      importantRules: [
        'Never add State Season-wise totals and RBK-wise totals together (overlapping views).',
        'Farmer counts represent farmer-season or farmer-lot participations (not deduplicated unique individuals).',
        'Source CSV headers label Qty as Qty(MTs), while Amount÷Qty aligns with MSP per quintal (e.g., Maize ₹1,850, Bengal gram ₹5,230). Always state exact source figures and clarify this unit nuance if discussing prices.',
        'Procurement quantity is government APMARKFED purchase volume, NOT mandi arrivals.',
      ],
      stateWideTotals: {
        totalQtySourceHeaderMTs: overview.stateScope.totalQty,
        totalFarmerParticipations: overview.stateScope.totalFarmerParticipations,
        totalAmountRs: overview.stateScope.totalAmountRs,
        totalAmountCrores: Number((overview.stateScope.totalAmountRs / 1e7).toFixed(2)),
        districtCount: overview.stateScope.districtCount,
        commodityCount: overview.stateScope.commodityCount,
        recordCount: overview.stateScope.recordCount,
      },
      kharifVsRabi: {
        kharif: seasonal.kharifSummary,
        rabi: seasonal.rabiSummary,
        bySeason: seasonal.bySeason,
      },
      top5DistrictsByQty: districts.districts.slice(0, 5).map((d) => ({
        rank: d.rank,
        district: d.district,
        qty: d.qty,
        sharePct: d.sharePct,
        farmers: d.farmers,
        amountCrores: Number((d.amountRs / 1e7).toFixed(2)),
        topCommodity: d.topCommodity,
      })),
      top5CommoditiesByQty: commodities.commodities.slice(0, 5).map((c) => ({
        rank: c.rank,
        commodity: c.commodity,
        qty: c.qty,
        sharePct: c.sharePct,
        farmers: c.farmers,
        amountCrores: Number((c.amountRs / 1e7).toFixed(2)),
        topDistrict: c.topDistrict,
      })),
      rbkScopeSummary: {
        districtCount: overview.rbkScope.districtCount,
        mandalCount: overview.rbkScope.mandalCount,
        missingMandalRows: overview.rbkScope.missingMandalRows,
        uniqueRbkCount: overview.rbkScope.uniqueRbkCount,
        recordCount: overview.rbkScope.recordCount,
        totalQty: overview.rbkScope.totalQty,
        totalFarmerParticipations: overview.rbkScope.totalFarmerParticipations,
        totalAmountCrores: Number((overview.rbkScope.totalAmountRs / 1e7).toFixed(2)),
      },
      top5RbksByFarmerParticipation: rbks.topRbksByFarmers.slice(0, 5).map((r) => ({
        rank: r.rank,
        rbk: r.rbk,
        mandal: r.mandal ?? 'Unspecified (Missing in Source CSV)',
        district: r.district,
        farmers: r.totalFarmers,
        qty: r.totalQty,
        amountLakhs: Number((r.totalAmountRs / 1e5).toFixed(2)),
      })),
      top5RbksByQty: rbks.topRbksByQty.slice(0, 5).map((r) => ({
        rank: r.rank,
        rbk: r.rbk,
        mandal: r.mandal ?? 'Unspecified (Missing in Source CSV)',
        district: r.district,
        qty: r.totalQty,
        farmers: r.totalFarmers,
      })),
    };
  }
}
