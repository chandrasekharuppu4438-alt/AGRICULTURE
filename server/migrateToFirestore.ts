import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initAdminFirestore } from './firestoreAdmin.ts';
import { FirestorePhase1Repository, wrapAdminFirestore } from './firestoreRepository.ts';
import { FirestoreProcurementStore } from './firestoreProcurementStore.ts';
import type { PersistedProcurementSnapshot } from './firestoreProcurementStore.ts';
import type { Phase1PersistedSnapshot, Phase1Repository } from './phase1Repository.ts';
import { ProcurementService } from './procurementService.ts';

export interface MigrationSummary {
  phase1SourceFound: boolean;
  phase1MigratedRecords: number;
  procurementSourceFound: boolean;
  procurementSeasonalAdded: number;
  procurementRbkAdded: number;
  procurementHistoryAdded: number;
  procurementDuplicatesSkipped: number;
}

/**
 * Safely and idempotently migrates local JSON stores (phase1-store.json and procurement-store.json)
 * into Cloud Firestore without duplicating records or overwriting existing documents.
 */
export async function migrateLocalJsonToFirestore(options: {
  dataStoreDir: string;
  phase1Repo: Phase1Repository;
  procurementService: ProcurementService;
}): Promise<MigrationSummary> {
  const summary: MigrationSummary = {
    phase1SourceFound: false,
    phase1MigratedRecords: 0,
    procurementSourceFound: false,
    procurementSeasonalAdded: 0,
    procurementRbkAdded: 0,
    procurementHistoryAdded: 0,
    procurementDuplicatesSkipped: 0,
  };

  const phase1Path = path.resolve(options.dataStoreDir, 'phase1-store.json');
  if (fs.existsSync(phase1Path)) {
    summary.phase1SourceFound = true;
    const raw = fs.readFileSync(phase1Path, 'utf8');
    if (raw.trim()) {
      const snapshot = JSON.parse(raw) as Partial<Phase1PersistedSnapshot>;
      const res = await options.phase1Repo.migrateLegacySnapshot(snapshot);
      summary.phase1MigratedRecords = res.migratedRecords;
    }
  }

  const procPath = path.resolve(options.dataStoreDir, 'procurement-store.json');
  if (fs.existsSync(procPath)) {
    summary.procurementSourceFound = true;
    const raw = fs.readFileSync(procPath, 'utf8');
    if (raw.trim()) {
      const legacyProc = JSON.parse(raw) as Partial<PersistedProcurementSnapshot>;
      const res = await options.procurementService.migrateFromLegacySnapshot(legacyProc);
      summary.procurementSeasonalAdded = res.seasonalAdded;
      summary.procurementRbkAdded = res.rbkAdded;
      summary.procurementHistoryAdded = res.historyAdded;
      summary.procurementDuplicatesSkipped = res.duplicatesSkipped;
    }
  }

  return summary;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isEntrypoint =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isEntrypoint) {
  const workspaceRoot = path.resolve(__dirname, '..');
  const dataStoreDir = path.resolve(process.env.DATA_STORE_DIR?.trim() || path.join(workspaceRoot, 'data'));

  (async () => {
    const { db, config } = initAdminFirestore();
    const docStore = wrapAdminFirestore(db);
    const phase1Repo = new FirestorePhase1Repository(docStore);
    const procurementAdapter = new FirestoreProcurementStore(docStore);
    const procurementService = new ProcurementService(workspaceRoot, {
      adapter: procurementAdapter,
      deferInit: true,
    });
    await procurementService.ready();

    const result = await migrateLocalJsonToFirestore({
      dataStoreDir,
      phase1Repo,
      procurementService,
    });

    console.log(
      JSON.stringify(
        {
          status: 'ok',
          targetDriver: 'firestore-admin',
          authMode: config.mode,
          databaseId: config.databaseId || '(default)',
          summary: result,
        },
        null,
        2
      )
    );
  })().catch((err) => {
    console.error('Migration failed:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
