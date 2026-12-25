import type { Firestore } from 'firebase-admin/firestore';
import { PersistenceUnavailableError } from './phase1Repository.ts';
import type {
  AuthUserRecord,
  ClaimedAdminRecord,
  FarmerInsuranceDraftRecord,
  FarmerLeafDiagnosisRecord,
  FarmerListingRecord,
  FarmerSoilReportRecord,
  IotDeviceRecord,
  IotReadingRecord,
  MarketplaceAuditLogRecord,
  PersistedSecurityEventRecord,
  Phase1PersistedSnapshot,
  Phase1Repository,
  RevokedTokenRecord,
  ServerBuyerAccount,
  ServerBuyerRequirement,
  ServerMarketplaceOffer,
} from './phase1Repository.ts';

/**
 * Minimal Firestore document/collection adapter satisfied by Firebase Admin Firestore
 * and testable offline with deterministic in-memory or fault-injecting fakes.
 */
export interface FirestoreDocumentStore {
  getDoc<T extends Record<string, unknown>>(collection: string, docId: string): Promise<T | null>;
  setDoc<T extends Record<string, unknown>>(collection: string, docId: string, data: T): Promise<void>;
  createDocIfAbsent<T extends Record<string, unknown>>(collection: string, docId: string, data: T): Promise<boolean>;
  deleteDoc(collection: string, docId: string): Promise<void>;
  listDocs<T extends Record<string, unknown>>(collection: string): Promise<Array<{ id: string; data: T }>>;
  queryEqual<T extends Record<string, unknown>>(
    collection: string,
    field: string,
    value: string | number | boolean
  ): Promise<Array<{ id: string; data: T }>>;
  ping(): Promise<void>;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Wraps a real firebase-admin/firestore Firestore instance into FirestoreDocumentStore.
 */
export function wrapAdminFirestore(db: Firestore): FirestoreDocumentStore {
  return {
    async getDoc<T extends Record<string, unknown>>(collection: string, docId: string): Promise<T | null> {
      const snap = await db.collection(collection).doc(docId).get();
      if (!snap.exists) return null;
      return snap.data() as T;
    },
    async setDoc<T extends Record<string, unknown>>(collection: string, docId: string, data: T): Promise<void> {
      await db.collection(collection).doc(docId).set(stripUndefinedDeep(data));
    },
    async createDocIfAbsent<T extends Record<string, unknown>>(
      collection: string,
      docId: string,
      data: T
    ): Promise<boolean> {
      try {
        await db.collection(collection).doc(docId).create(stripUndefinedDeep(data));
        return true;
      } catch (err) {
        const code = (err as { code?: number | string })?.code;
        if (code === 6 || code === 'already-exists' || code === 'ALREADY_EXISTS') {
          return false;
        }
        throw err;
      }
    },
    async deleteDoc(collection: string, docId: string): Promise<void> {
      await db.collection(collection).doc(docId).delete();
    },
    async listDocs<T extends Record<string, unknown>>(collection: string): Promise<Array<{ id: string; data: T }>> {
      const snap = await db.collection(collection).get();
      return snap.docs.map((doc) => ({ id: doc.id, data: doc.data() as T }));
    },
    async queryEqual<T extends Record<string, unknown>>(
      collection: string,
      field: string,
      value: string | number | boolean
    ): Promise<Array<{ id: string; data: T }>> {
      const snap = await db.collection(collection).where(field, '==', value).get();
      return snap.docs.map((doc) => ({ id: doc.id, data: doc.data() as T }));
    },
    async ping(): Promise<void> {
      await db.collection(COLLECTIONS.config).doc('_health').get();
    },
  };
}

/**
 * Deterministic in-memory FirestoreDocumentStore for automated unit/integration tests
 * (also supports fault injection to test explicit HTTP 503 persistence error handling).
 */
export class InMemoryFirestoreDocumentStore implements FirestoreDocumentStore {
  private readonly collections = new Map<string, Map<string, Record<string, unknown>>>();
  public failAllOps = false;
  public failWrites = false;
  public failMessage = 'Simulated Firestore outage';

  private assertReadable(): void {
    if (this.failAllOps) {
      throw new Error(this.failMessage);
    }
  }

  private assertWritable(): void {
    if (this.failAllOps || this.failWrites) {
      throw new Error(this.failMessage);
    }
  }

  private getCol(name: string): Map<string, Record<string, unknown>> {
    let col = this.collections.get(name);
    if (!col) {
      col = new Map();
      this.collections.set(name, col);
    }
    return col;
  }

  public async getDoc<T extends Record<string, unknown>>(collection: string, docId: string): Promise<T | null> {
    this.assertReadable();
    const raw = this.getCol(collection).get(docId);
    return raw ? (structuredClone(raw) as T) : null;
  }

  public async setDoc<T extends Record<string, unknown>>(collection: string, docId: string, data: T): Promise<void> {
    this.assertWritable();
    this.getCol(collection).set(docId, structuredClone(stripUndefinedDeep(data)));
  }

  public async createDocIfAbsent<T extends Record<string, unknown>>(
    collection: string,
    docId: string,
    data: T
  ): Promise<boolean> {
    this.assertWritable();
    const col = this.getCol(collection);
    if (col.has(docId)) return false;
    col.set(docId, structuredClone(stripUndefinedDeep(data)));
    return true;
  }

  public async deleteDoc(collection: string, docId: string): Promise<void> {
    this.assertWritable();
    this.getCol(collection).delete(docId);
  }

  public async listDocs<T extends Record<string, unknown>>(collection: string): Promise<Array<{ id: string; data: T }>> {
    this.assertReadable();
    return Array.from(this.getCol(collection).entries()).map(([id, data]) => ({
      id,
      data: structuredClone(data) as T,
    }));
  }

  public async queryEqual<T extends Record<string, unknown>>(
    collection: string,
    field: string,
    value: string | number | boolean
  ): Promise<Array<{ id: string; data: T }>> {
    this.assertReadable();
    const result: Array<{ id: string; data: T }> = [];
    for (const [id, data] of this.getCol(collection).entries()) {
      if (data[field] === value) {
        result.push({ id, data: structuredClone(data) as T });
      }
    }
    return result;
  }

  public async ping(): Promise<void> {
    this.assertReadable();
  }

  public dump(): Record<string, Record<string, Record<string, unknown>>> {
    const out: Record<string, Record<string, Record<string, unknown>>> = {};
    for (const [colName, docs] of this.collections.entries()) {
      out[colName] = {};
      for (const [docId, val] of docs.entries()) {
        out[colName][docId] = structuredClone(val);
      }
    }
    return out;
  }
}

export const COLLECTIONS = {
  users: 'server_auth_users',
  phoneIndex: 'server_auth_phone_index',
  revokedTokens: 'server_revoked_tokens',
  config: 'server_config',
  buyers: 'server_marketplace_buyers',
  requirements: 'server_marketplace_requirements',
  offers: 'server_marketplace_offers',
  auditLogs: 'server_marketplace_audit_logs',
  iotDevices: 'server_iot_devices',
  iotReadings: 'server_iot_readings',
  farmerListings: 'server_farmer_listings',
  soilReports: 'server_soil_reports',
  leafDiagnoses: 'server_leaf_diagnoses',
  insuranceDrafts: 'server_insurance_drafts',
  securityEvents: 'server_security_events',
} as const;

function sortDescByTimestamp<T>(items: T[], getTs: (item: T) => string | undefined): T[] {
  return [...items].sort((a, b) => String(getTs(b) || '').localeCompare(String(getTs(a) || '')));
}

/**
 * Production Cloud Firestore implementation of Phase1Repository using Firebase Admin SDK.
 * Preserves the exact repository contract while eliminating local-file dependence on Render Free.
 */
export class FirestorePhase1Repository implements Phase1Repository {
  public readonly driver = 'firestore-admin';
  private readonly store: FirestoreDocumentStore;

  constructor(store: FirestoreDocumentStore) {
    this.store = store;
  }

  private async runFirestore<T>(label: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof PersistenceUnavailableError) throw err;
      const code = (err as { code?: string })?.code;
      if (code === 'DUPLICATE_PHONE' || code === 'ADMIN_ALREADY_CLAIMED') {
        throw err;
      }
      throw new PersistenceUnavailableError(`Cloud Firestore ${label} failed.`, err);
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
        detail: err instanceof Error ? err.message : 'Cloud Firestore health check failed',
      };
    }
  }

  // --- Authentication & Token Revocation ---
  public async getUserByPhone(phone: string): Promise<AuthUserRecord | null> {
    return this.runFirestore('getUserByPhone', async () => {
      const matches = await this.store.queryEqual<AuthUserRecord & Record<string, unknown>>(
        COLLECTIONS.users,
        'phone',
        phone
      );
      return matches[0] ? { ...matches[0].data } : null;
    });
  }

  public async getUserById(id: string): Promise<AuthUserRecord | null> {
    return this.runFirestore('getUserById', async () => {
      const doc = await this.store.getDoc<AuthUserRecord & Record<string, unknown>>(COLLECTIONS.users, id);
      return doc ? { ...doc } : null;
    });
  }

  public async createUser(user: AuthUserRecord): Promise<AuthUserRecord> {
    return this.runFirestore('createUser', async () => {
      // Atomic phone reservation prevents race-condition duplicate registrations
      const reserved = await this.store.createDocIfAbsent(COLLECTIONS.phoneIndex, user.phone, {
        userId: user.id,
        createdAt: user.createdAt,
      });
      if (!reserved) {
        const err = new Error('Already registered') as Error & { code?: string };
        err.code = 'DUPLICATE_PHONE';
        throw err;
      }
      try {
        await this.store.setDoc(COLLECTIONS.users, user.id, { ...user });
        return { ...user };
      } catch (err) {
        await this.store.deleteDoc(COLLECTIONS.phoneIndex, user.phone).catch(() => undefined);
        throw err;
      }
    });
  }

  public async isTokenRevoked(jti: string): Promise<boolean> {
    return this.runFirestore('isTokenRevoked', async () => {
      const rec = await this.store.getDoc<RevokedTokenRecord & Record<string, unknown>>(
        COLLECTIONS.revokedTokens,
        jti
      );
      if (!rec) return false;
      if (typeof rec.exp === 'number' && rec.exp <= Date.now()) {
        // Opportunistic cleanup of expired revocation entries
        void this.store.deleteDoc(COLLECTIONS.revokedTokens, jti).catch(() => undefined);
        return false;
      }
      return true;
    });
  }

  public async revokeToken(record: RevokedTokenRecord): Promise<void> {
    await this.runFirestore('revokeToken', async () => {
      await this.store.setDoc(COLLECTIONS.revokedTokens, record.jti, { ...record });
    });
  }

  public async getClaimedAdmin(): Promise<ClaimedAdminRecord | null> {
    return this.runFirestore('getClaimedAdmin', async () => {
      const doc = await this.store.getDoc<ClaimedAdminRecord & Record<string, unknown>>(
        COLLECTIONS.config,
        'admin_claim'
      );
      return doc ? { ...doc } : null;
    });
  }

  public async claimAdmin(admin: ClaimedAdminRecord): Promise<ClaimedAdminRecord> {
    return this.runFirestore('claimAdmin', async () => {
      const created = await this.store.createDocIfAbsent(COLLECTIONS.config, 'admin_claim', { ...admin });
      if (!created) {
        const err = new Error('Admin already claimed') as Error & { code?: string };
        err.code = 'ADMIN_ALREADY_CLAIMED';
        throw err;
      }
      return { ...admin };
    });
  }

  // --- Marketplace ---
  public async listBuyers(): Promise<ServerBuyerAccount[]> {
    return this.runFirestore('listBuyers', async () => {
      const docs = await this.store.listDocs<ServerBuyerAccount & Record<string, unknown>>(COLLECTIONS.buyers);
      return sortDescByTimestamp(docs.map((d) => ({ ...d.data })), (b) => b.createdAt);
    });
  }

  public async getBuyerById(id: string): Promise<ServerBuyerAccount | null> {
    return this.runFirestore('getBuyerById', async () => {
      const doc = await this.store.getDoc<ServerBuyerAccount & Record<string, unknown>>(COLLECTIONS.buyers, id);
      return doc ? { ...doc } : null;
    });
  }

  public async createBuyer(buyer: ServerBuyerAccount): Promise<ServerBuyerAccount> {
    return this.runFirestore('createBuyer', async () => {
      await this.store.setDoc(COLLECTIONS.buyers, buyer.id, { ...buyer });
      return { ...buyer };
    });
  }

  public async updateBuyerVerification(
    id: string,
    verified: boolean,
    verifiedAt: string | null
  ): Promise<ServerBuyerAccount | null> {
    return this.runFirestore('updateBuyerVerification', async () => {
      const existing = await this.store.getDoc<ServerBuyerAccount & Record<string, unknown>>(COLLECTIONS.buyers, id);
      if (!existing) return null;
      const updated: ServerBuyerAccount = { ...existing, verified, verifiedAt };
      await this.store.setDoc(COLLECTIONS.buyers, id, { ...updated });
      return updated;
    });
  }

  public async listRequirements(): Promise<ServerBuyerRequirement[]> {
    return this.runFirestore('listRequirements', async () => {
      const docs = await this.store.listDocs<ServerBuyerRequirement & Record<string, unknown>>(
        COLLECTIONS.requirements
      );
      return sortDescByTimestamp(docs.map((d) => ({ ...d.data })), (r) => r.createdAt);
    });
  }

  public async createRequirement(requirement: ServerBuyerRequirement): Promise<ServerBuyerRequirement> {
    return this.runFirestore('createRequirement', async () => {
      await this.store.setDoc(COLLECTIONS.requirements, requirement.id, { ...requirement });
      return { ...requirement };
    });
  }

  public async listOffers(): Promise<ServerMarketplaceOffer[]> {
    return this.runFirestore('listOffers', async () => {
      const docs = await this.store.listDocs<ServerMarketplaceOffer & Record<string, unknown>>(COLLECTIONS.offers);
      return sortDescByTimestamp(docs.map((d) => ({ ...d.data })), (o) => o.updatedAt || o.createdAt);
    });
  }

  public async getOfferById(id: string): Promise<ServerMarketplaceOffer | null> {
    return this.runFirestore('getOfferById', async () => {
      const doc = await this.store.getDoc<ServerMarketplaceOffer & Record<string, unknown>>(COLLECTIONS.offers, id);
      return doc ? { ...doc } : null;
    });
  }

  public async createOffer(offer: ServerMarketplaceOffer): Promise<ServerMarketplaceOffer> {
    return this.runFirestore('createOffer', async () => {
      await this.store.setDoc(COLLECTIONS.offers, offer.id, { ...offer });
      return { ...offer };
    });
  }

  public async updateOffer(
    id: string,
    patch: Partial<Pick<ServerMarketplaceOffer, 'status' | 'deliveryStatus' | 'paymentStatus' | 'farmerUserId' | 'updatedAt'>>
  ): Promise<ServerMarketplaceOffer | null> {
    return this.runFirestore('updateOffer', async () => {
      const existing = await this.store.getDoc<ServerMarketplaceOffer & Record<string, unknown>>(COLLECTIONS.offers, id);
      if (!existing) return null;
      const updated: ServerMarketplaceOffer = {
        ...existing,
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.deliveryStatus !== undefined ? { deliveryStatus: patch.deliveryStatus } : {}),
        ...(patch.paymentStatus !== undefined ? { paymentStatus: patch.paymentStatus } : {}),
        ...(patch.farmerUserId !== undefined ? { farmerUserId: patch.farmerUserId } : {}),
        updatedAt: patch.updatedAt || new Date().toISOString(),
      };
      await this.store.setDoc(COLLECTIONS.offers, id, { ...updated });
      return updated;
    });
  }

  public async listAuditLogs(limit = 40): Promise<MarketplaceAuditLogRecord[]> {
    return this.runFirestore('listAuditLogs', async () => {
      const docs = await this.store.listDocs<MarketplaceAuditLogRecord & Record<string, unknown>>(
        COLLECTIONS.auditLogs
      );
      return sortDescByTimestamp(docs.map((d) => ({ ...d.data })), (l) => l.createdAt).slice(0, limit);
    });
  }

  public async appendAuditLog(log: MarketplaceAuditLogRecord): Promise<MarketplaceAuditLogRecord> {
    return this.runFirestore('appendAuditLog', async () => {
      await this.store.setDoc(COLLECTIONS.auditLogs, log.id, { ...log });
      return { ...log };
    });
  }

  // --- IoT Devices & Readings ---
  public async listIotDevices(ownerUserId?: string): Promise<IotDeviceRecord[]> {
    return this.runFirestore('listIotDevices', async () => {
      const docs = ownerUserId
        ? await this.store.queryEqual<IotDeviceRecord & Record<string, unknown>>(
            COLLECTIONS.iotDevices,
            'ownerUserId',
            ownerUserId
          )
        : await this.store.listDocs<IotDeviceRecord & Record<string, unknown>>(COLLECTIONS.iotDevices);
      return sortDescByTimestamp(docs.map((d) => ({ ...d.data })), (d) => d.createdAt);
    });
  }

  public async getIotDeviceById(deviceId: string): Promise<IotDeviceRecord | null> {
    return this.runFirestore('getIotDeviceById', async () => {
      const doc = await this.store.getDoc<IotDeviceRecord & Record<string, unknown>>(COLLECTIONS.iotDevices, deviceId);
      return doc ? { ...doc } : null;
    });
  }

  public async createIotDevice(device: IotDeviceRecord): Promise<IotDeviceRecord> {
    return this.runFirestore('createIotDevice', async () => {
      await this.store.setDoc(COLLECTIONS.iotDevices, device.deviceId, { ...device });
      return { ...device };
    });
  }

  public async revokeIotDevice(deviceId: string, revokedAt: string): Promise<IotDeviceRecord | null> {
    return this.runFirestore('revokeIotDevice', async () => {
      const existing = await this.store.getDoc<IotDeviceRecord & Record<string, unknown>>(
        COLLECTIONS.iotDevices,
        deviceId
      );
      if (!existing) return null;
      const updated: IotDeviceRecord = { ...existing, revoked: true, revokedAt };
      await this.store.setDoc(COLLECTIONS.iotDevices, deviceId, { ...updated });
      return updated;
    });
  }

  public async appendIotReading(reading: IotReadingRecord): Promise<IotReadingRecord> {
    return this.runFirestore('appendIotReading', async () => {
      await this.store.setDoc(COLLECTIONS.iotReadings, reading.id, { ...reading });
      return { ...reading };
    });
  }

  public async listIotReadings(deviceId?: string, limit = 20): Promise<IotReadingRecord[]> {
    return this.runFirestore('listIotReadings', async () => {
      const docs = deviceId
        ? await this.store.queryEqual<IotReadingRecord & Record<string, unknown>>(
            COLLECTIONS.iotReadings,
            'deviceId',
            deviceId
          )
        : await this.store.listDocs<IotReadingRecord & Record<string, unknown>>(COLLECTIONS.iotReadings);
      return sortDescByTimestamp(docs.map((d) => ({ ...d.data })), (r) => r.at).slice(0, limit);
    });
  }

  // --- Phase 2: Farmer Domain ---
  public async listFarmerListings(ownerUserId?: string): Promise<FarmerListingRecord[]> {
    return this.runFirestore('listFarmerListings', async () => {
      const docs = ownerUserId
        ? await this.store.queryEqual<FarmerListingRecord & Record<string, unknown>>(
            COLLECTIONS.farmerListings,
            'ownerUserId',
            ownerUserId
          )
        : await this.store.listDocs<FarmerListingRecord & Record<string, unknown>>(COLLECTIONS.farmerListings);
      return sortDescByTimestamp(docs.map((d) => ({ ...d.data })), (l) => l.updatedAt || l.createdAt);
    });
  }

  public async getFarmerListingById(id: string): Promise<FarmerListingRecord | null> {
    return this.runFirestore('getFarmerListingById', async () => {
      const doc = await this.store.getDoc<FarmerListingRecord & Record<string, unknown>>(
        COLLECTIONS.farmerListings,
        id
      );
      return doc ? { ...doc } : null;
    });
  }

  public async createFarmerListing(listing: FarmerListingRecord): Promise<FarmerListingRecord> {
    return this.runFirestore('createFarmerListing', async () => {
      await this.store.setDoc(COLLECTIONS.farmerListings, listing.id, { ...listing });
      return { ...listing };
    });
  }

  public async updateFarmerListing(
    id: string,
    patch: Partial<Pick<FarmerListingRecord, 'quantityQuintals' | 'expectedPriceRsQ' | 'status' | 'updatedAt'>>
  ): Promise<FarmerListingRecord | null> {
    return this.runFirestore('updateFarmerListing', async () => {
      const existing = await this.store.getDoc<FarmerListingRecord & Record<string, unknown>>(
        COLLECTIONS.farmerListings,
        id
      );
      if (!existing) return null;
      const updated: FarmerListingRecord = {
        ...existing,
        ...(patch.quantityQuintals !== undefined ? { quantityQuintals: patch.quantityQuintals } : {}),
        ...(patch.expectedPriceRsQ !== undefined ? { expectedPriceRsQ: patch.expectedPriceRsQ } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        updatedAt: patch.updatedAt ?? new Date().toISOString(),
      };
      await this.store.setDoc(COLLECTIONS.farmerListings, id, { ...updated });
      return updated;
    });
  }

  public async listSoilReports(ownerUserId?: string, limit = 50): Promise<FarmerSoilReportRecord[]> {
    return this.runFirestore('listSoilReports', async () => {
      const docs = ownerUserId
        ? await this.store.queryEqual<FarmerSoilReportRecord & Record<string, unknown>>(
            COLLECTIONS.soilReports,
            'ownerUserId',
            ownerUserId
          )
        : await this.store.listDocs<FarmerSoilReportRecord & Record<string, unknown>>(COLLECTIONS.soilReports);
      return sortDescByTimestamp(docs.map((d) => ({ ...d.data })), (r) => r.createdAt).slice(0, limit);
    });
  }

  public async createSoilReport(report: FarmerSoilReportRecord): Promise<FarmerSoilReportRecord> {
    return this.runFirestore('createSoilReport', async () => {
      await this.store.setDoc(COLLECTIONS.soilReports, report.id, { ...report });
      return { ...report };
    });
  }

  public async listLeafDiagnoses(ownerUserId?: string, limit = 50): Promise<FarmerLeafDiagnosisRecord[]> {
    return this.runFirestore('listLeafDiagnoses', async () => {
      const docs = ownerUserId
        ? await this.store.queryEqual<FarmerLeafDiagnosisRecord & Record<string, unknown>>(
            COLLECTIONS.leafDiagnoses,
            'ownerUserId',
            ownerUserId
          )
        : await this.store.listDocs<FarmerLeafDiagnosisRecord & Record<string, unknown>>(COLLECTIONS.leafDiagnoses);
      return sortDescByTimestamp(docs.map((d) => ({ ...d.data })), (d) => d.createdAt)
        .slice(0, limit)
        .map((d) => ({
          ...d,
          soilLinkageCauses: Array.isArray(d.soilLinkageCauses) ? [...d.soilLinkageCauses] : [],
          ipmSteps: Array.isArray(d.ipmSteps) ? [...d.ipmSteps] : [],
        }));
    });
  }

  public async createLeafDiagnosis(diagnosis: FarmerLeafDiagnosisRecord): Promise<FarmerLeafDiagnosisRecord> {
    return this.runFirestore('createLeafDiagnosis', async () => {
      const clean: FarmerLeafDiagnosisRecord = {
        ...diagnosis,
        soilLinkageCauses: [...diagnosis.soilLinkageCauses],
        ipmSteps: [...diagnosis.ipmSteps],
      };
      await this.store.setDoc(COLLECTIONS.leafDiagnoses, clean.id, { ...clean });
      return clean;
    });
  }

  public async listInsuranceDrafts(ownerUserId?: string, limit = 50): Promise<FarmerInsuranceDraftRecord[]> {
    return this.runFirestore('listInsuranceDrafts', async () => {
      const docs = ownerUserId
        ? await this.store.queryEqual<FarmerInsuranceDraftRecord & Record<string, unknown>>(
            COLLECTIONS.insuranceDrafts,
            'ownerUserId',
            ownerUserId
          )
        : await this.store.listDocs<FarmerInsuranceDraftRecord & Record<string, unknown>>(
            COLLECTIONS.insuranceDrafts
          );
      return sortDescByTimestamp(docs.map((d) => ({ ...d.data })), (d) => d.createdAt).slice(0, limit);
    });
  }

  public async createInsuranceDraft(draft: FarmerInsuranceDraftRecord): Promise<FarmerInsuranceDraftRecord> {
    return this.runFirestore('createInsuranceDraft', async () => {
      await this.store.setDoc(COLLECTIONS.insuranceDrafts, draft.id, { ...draft });
      return { ...draft };
    });
  }

  // --- Persistent Security Events ---
  public async listSecurityEvents(limit = 40): Promise<PersistedSecurityEventRecord[]> {
    return this.runFirestore('listSecurityEvents', async () => {
      const docs = await this.store.listDocs<PersistedSecurityEventRecord & Record<string, unknown>>(
        COLLECTIONS.securityEvents
      );
      return sortDescByTimestamp(docs.map((d) => ({ ...d.data })), (e) => e.at).slice(0, limit);
    });
  }

  public async appendSecurityEvent(event: PersistedSecurityEventRecord): Promise<PersistedSecurityEventRecord> {
    return this.runFirestore('appendSecurityEvent', async () => {
      await this.store.setDoc(COLLECTIONS.securityEvents, event.id, { ...event });
      return { ...event };
    });
  }

  // --- Complete Idempotent Legacy Migration (Phase 1 + Phase 2 Collections) ---
  public async migrateLegacySnapshot(
    partial: Partial<Phase1PersistedSnapshot>
  ): Promise<{ migratedRecords: number }> {
    return this.runFirestore('migrateLegacySnapshot', async () => {
      let migratedRecords = 0;

      for (const u of partial.users || []) {
        const reserved = await this.store.createDocIfAbsent(COLLECTIONS.phoneIndex, u.phone, {
          userId: u.id,
          createdAt: u.createdAt,
        });
        if (reserved) {
          const inserted = await this.store.createDocIfAbsent(COLLECTIONS.users, u.id, { ...u });
          if (inserted) migratedRecords += 1;
        }
      }

      for (const t of partial.revokedTokens || []) {
        if (await this.store.createDocIfAbsent(COLLECTIONS.revokedTokens, t.jti, { ...t })) {
          migratedRecords += 1;
        }
      }

      if (partial.adminConfig) {
        if (
          await this.store.createDocIfAbsent(COLLECTIONS.config, 'admin_claim', {
            ...partial.adminConfig,
          })
        ) {
          migratedRecords += 1;
        }
      }

      for (const b of partial.marketplaceBuyers || []) {
        if (await this.store.createDocIfAbsent(COLLECTIONS.buyers, b.id, { ...b })) migratedRecords += 1;
      }
      for (const r of partial.marketplaceRequirements || []) {
        if (await this.store.createDocIfAbsent(COLLECTIONS.requirements, r.id, { ...r })) migratedRecords += 1;
      }
      for (const o of partial.marketplaceOffers || []) {
        if (await this.store.createDocIfAbsent(COLLECTIONS.offers, o.id, { ...o })) migratedRecords += 1;
      }
      for (const l of partial.marketplaceAuditLogs || []) {
        if (await this.store.createDocIfAbsent(COLLECTIONS.auditLogs, l.id, { ...l })) migratedRecords += 1;
      }
      for (const d of partial.iotDevices || []) {
        if (await this.store.createDocIfAbsent(COLLECTIONS.iotDevices, d.deviceId, { ...d })) migratedRecords += 1;
      }
      for (const r of partial.iotReadings || []) {
        if (await this.store.createDocIfAbsent(COLLECTIONS.iotReadings, r.id, { ...r })) migratedRecords += 1;
      }
      for (const l of partial.farmerListings || []) {
        if (await this.store.createDocIfAbsent(COLLECTIONS.farmerListings, l.id, { ...l })) migratedRecords += 1;
      }
      for (const s of partial.soilReports || []) {
        if (await this.store.createDocIfAbsent(COLLECTIONS.soilReports, s.id, { ...s })) migratedRecords += 1;
      }
      for (const d of partial.leafDiagnoses || []) {
        if (await this.store.createDocIfAbsent(COLLECTIONS.leafDiagnoses, d.id, { ...d })) migratedRecords += 1;
      }
      for (const ins of partial.insuranceDrafts || []) {
        if (await this.store.createDocIfAbsent(COLLECTIONS.insuranceDrafts, ins.id, { ...ins })) migratedRecords += 1;
      }
      for (const ev of partial.securityEvents || []) {
        if (await this.store.createDocIfAbsent(COLLECTIONS.securityEvents, ev.id, { ...ev })) migratedRecords += 1;
      }

      return { migratedRecords };
    });
  }
}
