import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  ProcurementImportHistoryItem,
  RbkProcurementRecord,
  SeasonProcurementRecord,
} from '../src/lib/procurementTypes.ts';
import { PersistenceUnavailableError } from './phase1Repository.ts';
import type { FirestoreDocumentStore } from './firestoreRepository.ts';

export interface PersistedProcurementSnapshot {
  version: 1;
  bootstrappedAt: string;
  seasonalRecords: SeasonProcurementRecord[];
  rbkRecords: RbkProcurementRecord[];
  importHistory: ProcurementImportHistoryItem[];
}

export interface ProcurementPersistenceAdapter {
  readonly driver: string;
  load(): Promise<PersistedProcurementSnapshot | null>;
  save(snapshot: PersistedProcurementSnapshot): Promise<void>;
  healthCheck(): Promise<{ healthy: boolean; driver: string; detail?: string }>;
}

const PROCUREMENT_COLLECTION = 'server_procurement_store';
const SEASONAL_CHUNK_SIZE = 250;
const RBK_CHUNK_SIZE = 350;

interface ProcurementMetaDoc extends Record<string, unknown> {
  version: 1;
  bootstrappedAt: string;
  seasonalChunkCount: number;
  rbkChunkCount: number;
  seasonalCount: number;
  rbkCount: number;
  importHistoryCount: number;
}

function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (items.length === 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

/**
 * Cloud Firestore persistence adapter for APMARKFED Procurement datasets & import history.
 * Shards seasonal and RBK records into chunked documents so total dataset size stays
 * far below Firestore's 1 MiB per-document ceiling as admins upload new batches.
 */
export class FirestoreProcurementStore implements ProcurementPersistenceAdapter {
  public readonly driver = 'firestore-admin';
  private readonly store: FirestoreDocumentStore;

  constructor(store: FirestoreDocumentStore) {
    this.store = store;
  }

  public async load(): Promise<PersistedProcurementSnapshot | null> {
    try {
      const meta = await this.store.getDoc<ProcurementMetaDoc>(PROCUREMENT_COLLECTION, 'meta');
      if (!meta || meta.version !== 1) return null;

      const seasonalCount = Number(meta.seasonalChunkCount || 0);
      const rbkCount = Number(meta.rbkChunkCount || 0);

      const [seasonalDocs, rbkDocs, historyDoc] = await Promise.all([
        Promise.all(
          Array.from({ length: seasonalCount }, (_, i) =>
            this.store.getDoc<{ items: SeasonProcurementRecord[] }>(
              PROCUREMENT_COLLECTION,
              `seasonal_chunk_${i}`
            )
          )
        ),
        Promise.all(
          Array.from({ length: rbkCount }, (_, i) =>
            this.store.getDoc<{ items: RbkProcurementRecord[] }>(
              PROCUREMENT_COLLECTION,
              `rbk_chunk_${i}`
            )
          )
        ),
        this.store.getDoc<{ items: ProcurementImportHistoryItem[] }>(
          PROCUREMENT_COLLECTION,
          'import_history'
        ),
      ]);

      const seasonalRecords = seasonalDocs.flatMap((d) => (Array.isArray(d?.items) ? d.items : []));
      const rbkRecords = rbkDocs.flatMap((d) => (Array.isArray(d?.items) ? d.items : []));
      const importHistory = Array.isArray(historyDoc?.items) ? historyDoc.items : [];

      if (seasonalRecords.length === 0 || rbkRecords.length === 0) {
        return null;
      }

      return {
        version: 1,
        bootstrappedAt: String(meta.bootstrappedAt || new Date().toISOString()),
        seasonalRecords,
        rbkRecords,
        importHistory,
      };
    } catch (err) {
      const detail =
        err instanceof Error
          ? `${(err as { code?: string | number }).code ? `[${String((err as { code?: string | number }).code)}] ` : ''}${err.message}`
          : String(err);
      const safeDetail = detail.includes('PRIVATE KEY') ? 'Firestore credential error' : detail.slice(0, 240);
      throw new PersistenceUnavailableError(
        `Failed to load APMARKFED procurement state from Cloud Firestore (${safeDetail}).`,
        err
      );
    }
  }

  public async save(snapshot: PersistedProcurementSnapshot): Promise<void> {
    try {
      const prevMeta = await this.store
        .getDoc<ProcurementMetaDoc>(PROCUREMENT_COLLECTION, 'meta')
        .catch(() => null);

      const seasonalChunks = chunkArray(snapshot.seasonalRecords, SEASONAL_CHUNK_SIZE);
      const rbkChunks = chunkArray(snapshot.rbkRecords, RBK_CHUNK_SIZE);

      for (let i = 0; i < seasonalChunks.length; i++) {
        await this.store.setDoc(PROCUREMENT_COLLECTION, `seasonal_chunk_${i}`, {
          index: i,
          items: seasonalChunks[i],
        });
      }

      for (let i = 0; i < rbkChunks.length; i++) {
        await this.store.setDoc(PROCUREMENT_COLLECTION, `rbk_chunk_${i}`, {
          index: i,
          items: rbkChunks[i],
        });
      }

      await this.store.setDoc(PROCUREMENT_COLLECTION, 'import_history', {
        items: snapshot.importHistory,
      });

      const meta: ProcurementMetaDoc = {
        version: 1,
        bootstrappedAt: snapshot.bootstrappedAt,
        seasonalChunkCount: seasonalChunks.length,
        rbkChunkCount: rbkChunks.length,
        seasonalCount: snapshot.seasonalRecords.length,
        rbkCount: snapshot.rbkRecords.length,
        importHistoryCount: snapshot.importHistory.length,
      };
      await this.store.setDoc(PROCUREMENT_COLLECTION, 'meta', meta);

      // Clean up any trailing chunks if dataset shrank
      const prevSeasonalChunks = Number(prevMeta?.seasonalChunkCount || 0);
      for (let i = seasonalChunks.length; i < prevSeasonalChunks; i++) {
        await this.store.deleteDoc(PROCUREMENT_COLLECTION, `seasonal_chunk_${i}`).catch(() => undefined);
      }
      const prevRbkChunks = Number(prevMeta?.rbkChunkCount || 0);
      for (let i = rbkChunks.length; i < prevRbkChunks; i++) {
        await this.store.deleteDoc(PROCUREMENT_COLLECTION, `rbk_chunk_${i}`).catch(() => undefined);
      }
    } catch (err) {
      throw new PersistenceUnavailableError(
        'Failed to persist APMARKFED procurement state to Cloud Firestore.',
        err
      );
    }
  }

  public async healthCheck(): Promise<{ healthy: boolean; driver: string; detail?: string }> {
    try {
      await this.store.ping();
      return { healthy: true, driver: this.driver };
    } catch (err) {
      return {
        healthy: false,
        driver: this.driver,
        detail: err instanceof Error ? err.message : 'Cloud Firestore procurement health check failed',
      };
    }
  }
}

/**
 * Atomic local JSON file persistence adapter — strictly for non-production local development & tests.
 * Always throws PersistenceUnavailableError on write failures (never silently swallows errors).
 */
export class FileProcurementStore implements ProcurementPersistenceAdapter {
  public readonly driver = 'persistent-file';
  private readonly storePath: string;

  constructor(storePath: string) {
    this.storePath = storePath;
  }

  public async load(): Promise<PersistedProcurementSnapshot | null> {
    if (!fs.existsSync(this.storePath)) return null;
    try {
      const raw = fs.readFileSync(this.storePath, 'utf8');
      const parsed = JSON.parse(raw) as PersistedProcurementSnapshot;
      if (
        parsed &&
        parsed.version === 1 &&
        Array.isArray(parsed.seasonalRecords) &&
        Array.isArray(parsed.rbkRecords) &&
        Array.isArray(parsed.importHistory) &&
        parsed.seasonalRecords.length > 0 &&
        parsed.rbkRecords.length > 0
      ) {
        return parsed;
      }
      return null;
    } catch (err) {
      throw new PersistenceUnavailableError('Failed to read local procurement store.', err);
    }
  }

  public async save(snapshot: PersistedProcurementSnapshot): Promise<void> {
    const tmpPath = `${this.storePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
      const dir = path.dirname(this.storePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(tmpPath, JSON.stringify(snapshot), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmpPath, this.storePath);
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup failure
      }
      throw new PersistenceUnavailableError('Failed to persist procurement store to disk.', err);
    }
  }

  public async healthCheck(): Promise<{ healthy: boolean; driver: string; detail?: string }> {
    try {
      const dir = path.dirname(this.storePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      return { healthy: true, driver: this.driver };
    } catch (err) {
      return {
        healthy: false,
        driver: this.driver,
        detail: err instanceof Error ? err.message : 'Procurement file store check failed',
      };
    }
  }
}
