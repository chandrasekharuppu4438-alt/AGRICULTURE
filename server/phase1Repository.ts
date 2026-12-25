import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type AppUserRole = 'farmer' | 'buyer' | 'admin';

export interface AuthUserRecord {
  id: string;
  name: string;
  phone: string;
  role: AppUserRole;
  saltHex: string;
  passwordHashHex: string;
  consentAt: string;
  createdAt: string;
}

export interface RevokedTokenRecord {
  jti: string;
  exp: number;
  revokedAt: string;
}

export interface ClaimedAdminRecord {
  id: string;
  name: string;
  saltHex: string;
  passcodeHashHex: string;
  claimedAt: string;
}

export interface ServerBuyerAccount {
  id: string;
  ownerUserId: string;
  companyName: string;
  licenceOrGst: string;
  state: string;
  district: string;
  contactLabel: string;
  verified: boolean;
  verifiedAt: string | null;
  reliabilityScore: number;
  createdAt: string;
}

export interface ServerBuyerRequirement {
  id: string;
  buyerId: string;
  commodityId: string;
  neededQtyQuintals: number;
  offeredPriceRsQ: number;
  grade: string;
  validTill: string;
  district: string;
  createdAt: string;
}

export interface ServerMarketplaceOffer {
  id: string;
  listingLabel: string;
  buyerId: string;
  buyerCompany: string;
  farmerUserId?: string;
  offeredPriceRsQ: number;
  quantityQuintals: number;
  status: 'pending' | 'accepted' | 'declined';
  deliveryStatus: string;
  paymentStatus: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MarketplaceAuditLogRecord {
  id: string;
  entry: string;
  actorId: string;
  actorRole: AppUserRole | 'system';
  action: string;
  targetId?: string;
  createdAt: string;
}

export interface IotDeviceRecord {
  deviceId: string;
  ownerUserId: string;
  ownerName: string;
  ownerRole: AppUserRole;
  label: string;
  district: string;
  saltHex: string;
  keyHashHex: string;
  createdAt: string;
  revoked: boolean;
  revokedAt: string | null;
}

export interface IotReadingRecord {
  id: string;
  deviceId: string;
  district: string;
  moisture: number;
  temp: number;
  humidity: number;
  ph?: number;
  at: string;
}

export interface FarmerListingRecord {
  id: string;
  ownerUserId: string;
  farmerName: string;
  commodityId: string;
  variety: string;
  district: string;
  mandi: string;
  quantityQuintals: number;
  expectedPriceRsQ: number;
  status: 'open' | 'reserved' | 'sold' | 'closed';
  createdAt: string;
  updatedAt: string;
}

export interface FarmerSoilReportRecord {
  id: string;
  ownerUserId: string;
  district: string;
  commodityId: string;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  ph: number;
  ec: number;
  moisture: number;
  organicCarbonPct?: number;
  zincPpm?: number;
  ironPpm?: number;
  sulphurPpm?: number;
  testDate: string;
  retestRecommended: boolean;
  lastFertilizerNote?: string;
  irrigationPattern?: string;
  summaryNote: string;
  createdAt: string;
}

export interface FarmerLeafDiagnosisRecord {
  id: string;
  ownerUserId: string;
  cropName: string;
  district: string;
  category: string;
  primaryLabel: string;
  confidencePct: number;
  uncertainGateTriggered: boolean;
  visualObservations: string;
  soilLinkageCauses: string[];
  ipmSteps: string[];
  officerAdvice: string;
  createdAt: string;
}

export interface FarmerInsuranceDraftRecord {
  id: string;
  ownerUserId: string;
  farmerName: string;
  state: string;
  district: string;
  cropName: string;
  season: 'Kharif' | 'Rabi' | 'Commercial/Horticultural';
  areaHectares: number;
  sumInsuredRs: number;
  farmerPremiumRs: number;
  status: 'prepared_not_submitted';
  portalUrl: string;
  createdAt: string;
}

export interface PersistedSecurityEventRecord {
  id: string;
  at: string;
  category: 'AUTH' | 'RBAC' | 'MARKETPLACE' | 'IOT' | 'UPLOAD' | 'RATE_LIMIT';
  action: string;
  httpStatus: number;
  detail: string;
}

export interface Phase1PersistedSnapshot {
  schemaVersion: number;
  updatedAt: string;
  users: AuthUserRecord[];
  revokedTokens: RevokedTokenRecord[];
  adminConfig: ClaimedAdminRecord | null;
  marketplaceBuyers: ServerBuyerAccount[];
  marketplaceRequirements: ServerBuyerRequirement[];
  marketplaceOffers: ServerMarketplaceOffer[];
  marketplaceAuditLogs: MarketplaceAuditLogRecord[];
  iotDevices: IotDeviceRecord[];
  iotReadings: IotReadingRecord[];
  farmerListings: FarmerListingRecord[];
  soilReports: FarmerSoilReportRecord[];
  leafDiagnoses: FarmerLeafDiagnosisRecord[];
  insuranceDrafts: FarmerInsuranceDraftRecord[];
  securityEvents: PersistedSecurityEventRecord[];
}

export class PersistenceUnavailableError extends Error {
  public readonly httpStatus = 503;
  public readonly code = 'PERSISTENCE_UNAVAILABLE';

  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = 'PersistenceUnavailableError';
    if (cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = cause;
    }
  }
}

export interface Phase1Repository {
  readonly driver: string;
  healthCheck(): Promise<{ healthy: boolean; driver: string; detail?: string }>;

  // Authentication & Token Revocation
  getUserByPhone(phone: string): Promise<AuthUserRecord | null>;
  getUserById(id: string): Promise<AuthUserRecord | null>;
  createUser(user: AuthUserRecord): Promise<AuthUserRecord>;
  isTokenRevoked(jti: string): Promise<boolean>;
  revokeToken(record: RevokedTokenRecord): Promise<void>;
  getClaimedAdmin(): Promise<ClaimedAdminRecord | null>;
  claimAdmin(admin: ClaimedAdminRecord): Promise<ClaimedAdminRecord>;

  // Marketplace
  listBuyers(): Promise<ServerBuyerAccount[]>;
  getBuyerById(id: string): Promise<ServerBuyerAccount | null>;
  createBuyer(buyer: ServerBuyerAccount): Promise<ServerBuyerAccount>;
  updateBuyerVerification(id: string, verified: boolean, verifiedAt: string | null): Promise<ServerBuyerAccount | null>;
  listRequirements(): Promise<ServerBuyerRequirement[]>;
  createRequirement(requirement: ServerBuyerRequirement): Promise<ServerBuyerRequirement>;
  listOffers(): Promise<ServerMarketplaceOffer[]>;
  getOfferById(id: string): Promise<ServerMarketplaceOffer | null>;
  createOffer(offer: ServerMarketplaceOffer): Promise<ServerMarketplaceOffer>;
  updateOffer(
    id: string,
    patch: Partial<Pick<ServerMarketplaceOffer, 'status' | 'deliveryStatus' | 'paymentStatus' | 'farmerUserId' | 'updatedAt'>>
  ): Promise<ServerMarketplaceOffer | null>;
  listAuditLogs(limit?: number): Promise<MarketplaceAuditLogRecord[]>;
  appendAuditLog(log: MarketplaceAuditLogRecord): Promise<MarketplaceAuditLogRecord>;

  // IoT Devices & Readings
  listIotDevices(ownerUserId?: string): Promise<IotDeviceRecord[]>;
  getIotDeviceById(deviceId: string): Promise<IotDeviceRecord | null>;
  createIotDevice(device: IotDeviceRecord): Promise<IotDeviceRecord>;
  revokeIotDevice(deviceId: string, revokedAt: string): Promise<IotDeviceRecord | null>;
  appendIotReading(reading: IotReadingRecord): Promise<IotReadingRecord>;
  listIotReadings(deviceId?: string, limit?: number): Promise<IotReadingRecord[]>;

  // Phase 2: Farmer Domain Persistence (Listings, Soil Reports, Leaf Diagnoses, Insurance Drafts)
  listFarmerListings(ownerUserId?: string): Promise<FarmerListingRecord[]>;
  getFarmerListingById(id: string): Promise<FarmerListingRecord | null>;
  createFarmerListing(listing: FarmerListingRecord): Promise<FarmerListingRecord>;
  updateFarmerListing(
    id: string,
    patch: Partial<Pick<FarmerListingRecord, 'quantityQuintals' | 'expectedPriceRsQ' | 'status' | 'updatedAt'>>
  ): Promise<FarmerListingRecord | null>;

  listSoilReports(ownerUserId?: string, limit?: number): Promise<FarmerSoilReportRecord[]>;
  createSoilReport(report: FarmerSoilReportRecord): Promise<FarmerSoilReportRecord>;

  listLeafDiagnoses(ownerUserId?: string, limit?: number): Promise<FarmerLeafDiagnosisRecord[]>;
  createLeafDiagnosis(diagnosis: FarmerLeafDiagnosisRecord): Promise<FarmerLeafDiagnosisRecord>;

  listInsuranceDrafts(ownerUserId?: string, limit?: number): Promise<FarmerInsuranceDraftRecord[]>;
  createInsuranceDraft(draft: FarmerInsuranceDraftRecord): Promise<FarmerInsuranceDraftRecord>;

  // Phase 2: Persistent Security Audit Events
  listSecurityEvents(limit?: number): Promise<PersistedSecurityEventRecord[]>;
  appendSecurityEvent(event: PersistedSecurityEventRecord): Promise<PersistedSecurityEventRecord>;

  // Safe idempotent migration (never creates duplicates)
  migrateLegacySnapshot(partial: Partial<Phase1PersistedSnapshot>): Promise<{ migratedRecords: number }>;
}

function emptySnapshot(): Phase1PersistedSnapshot {
  return {
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
    users: [],
    revokedTokens: [],
    adminConfig: null,
    marketplaceBuyers: [],
    marketplaceRequirements: [],
    marketplaceOffers: [],
    marketplaceAuditLogs: [],
    iotDevices: [],
    iotReadings: [],
    farmerListings: [],
    soilReports: [],
    leafDiagnoses: [],
    insuranceDrafts: [],
    securityEvents: [],
  };
}

/**
 * Atomic file-backed repository with Firestore-aligned collection schemas.
 * Persists every auth, token revocation, admin claim, marketplace, and IoT record
 * cleanly across server restarts on local dev or Render Persistent Disk, and surfaces
 * explicit PersistenceUnavailableError (HTTP 503) if disk I/O fails.
 */
export class PersistentFilePhase1Repository implements Phase1Repository {
  public readonly driver = 'persistent-file';
  private readonly storePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(storeFilePath: string) {
    this.storePath = storeFilePath;
    this.ensureStoreInitialized();
  }

  private ensureStoreInitialized(): void {
    try {
      const dir = path.dirname(this.storePath);
      fs.mkdirSync(dir, { recursive: true });
      if (!fs.existsSync(this.storePath)) {
        this.atomicWriteSync(emptySnapshot());
      }
    } catch (err) {
      throw new PersistenceUnavailableError(
        `Unable to initialize persistent store at ${this.storePath}.`,
        err
      );
    }
  }

  private readSnapshotSync(): Phase1PersistedSnapshot {
    try {
      if (!fs.existsSync(this.storePath)) {
        return emptySnapshot();
      }
      const raw = fs.readFileSync(this.storePath, 'utf8');
      if (!raw.trim()) {
        return emptySnapshot();
      }
      const parsed = JSON.parse(raw) as Partial<Phase1PersistedSnapshot>;
      return {
        schemaVersion: typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 1,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        users: Array.isArray(parsed.users) ? parsed.users : [],
        revokedTokens: Array.isArray(parsed.revokedTokens) ? parsed.revokedTokens : [],
        adminConfig: parsed.adminConfig && typeof parsed.adminConfig === 'object' ? parsed.adminConfig : null,
        marketplaceBuyers: Array.isArray(parsed.marketplaceBuyers) ? parsed.marketplaceBuyers : [],
        marketplaceRequirements: Array.isArray(parsed.marketplaceRequirements) ? parsed.marketplaceRequirements : [],
        marketplaceOffers: Array.isArray(parsed.marketplaceOffers) ? parsed.marketplaceOffers : [],
        marketplaceAuditLogs: Array.isArray(parsed.marketplaceAuditLogs) ? parsed.marketplaceAuditLogs : [],
        iotDevices: Array.isArray(parsed.iotDevices) ? parsed.iotDevices : [],
        iotReadings: Array.isArray(parsed.iotReadings) ? parsed.iotReadings : [],
        farmerListings: Array.isArray(parsed.farmerListings) ? parsed.farmerListings : [],
        soilReports: Array.isArray(parsed.soilReports) ? parsed.soilReports : [],
        leafDiagnoses: Array.isArray(parsed.leafDiagnoses) ? parsed.leafDiagnoses : [],
        insuranceDrafts: Array.isArray(parsed.insuranceDrafts) ? parsed.insuranceDrafts : [],
        securityEvents: Array.isArray(parsed.securityEvents) ? parsed.securityEvents : [],
      };
    } catch (err) {
      throw new PersistenceUnavailableError('Failed to read persisted application state.', err);
    }
  }

  private atomicWriteSync(snapshot: Phase1PersistedSnapshot): void {
    try {
      const dir = path.dirname(this.storePath);
      fs.mkdirSync(dir, { recursive: true });
      snapshot.updatedAt = new Date().toISOString();
      const tmpPath = `${this.storePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
      fs.writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmpPath, this.storePath);
    } catch (err) {
      throw new PersistenceUnavailableError('Failed to persist application state to storage.', err);
    }
  }

  private async runMutation<T>(mutator: (snapshot: Phase1PersistedSnapshot) => T): Promise<T> {
    let result!: T;
    const nextOp = this.writeQueue.then(() => {
      const snapshot = this.readSnapshotSync();
      // Prune expired revoked tokens during writes to keep storage compact
      const now = Date.now();
      snapshot.revokedTokens = snapshot.revokedTokens.filter((t) => typeof t.exp === 'number' && t.exp > now);
      result = mutator(snapshot);
      this.atomicWriteSync(snapshot);
    });
    // Keep queue alive even if one operation throws
    this.writeQueue = nextOp.catch(() => undefined);
    await nextOp;
    return result;
  }

  public async healthCheck(): Promise<{ healthy: boolean; driver: string; detail?: string }> {
    try {
      this.readSnapshotSync();
      return { healthy: true, driver: this.driver };
    } catch (err) {
      return {
        healthy: false,
        driver: this.driver,
        detail: err instanceof Error ? err.message : 'Persistence check failed',
      };
    }
  }

  // --- Auth ---
  public async getUserByPhone(phone: string): Promise<AuthUserRecord | null> {
    const snap = this.readSnapshotSync();
    return snap.users.find((u) => u.phone === phone) ?? null;
  }

  public async getUserById(id: string): Promise<AuthUserRecord | null> {
    const snap = this.readSnapshotSync();
    return snap.users.find((u) => u.id === id) ?? null;
  }

  public async createUser(user: AuthUserRecord): Promise<AuthUserRecord> {
    return this.runMutation((snap) => {
      if (snap.users.some((u) => u.phone === user.phone)) {
        const err = new Error('Already registered') as Error & { code?: string };
        err.code = 'DUPLICATE_PHONE';
        throw err;
      }
      snap.users.push({ ...user });
      return user;
    });
  }

  public async isTokenRevoked(jti: string): Promise<boolean> {
    const snap = this.readSnapshotSync();
    const now = Date.now();
    return snap.revokedTokens.some((t) => t.jti === jti && t.exp > now);
  }

  public async revokeToken(record: RevokedTokenRecord): Promise<void> {
    await this.runMutation((snap) => {
      if (!snap.revokedTokens.some((t) => t.jti === record.jti)) {
        snap.revokedTokens.push({ ...record });
      }
    });
  }

  public async getClaimedAdmin(): Promise<ClaimedAdminRecord | null> {
    const snap = this.readSnapshotSync();
    return snap.adminConfig ? { ...snap.adminConfig } : null;
  }

  public async claimAdmin(admin: ClaimedAdminRecord): Promise<ClaimedAdminRecord> {
    return this.runMutation((snap) => {
      if (snap.adminConfig) {
        const err = new Error('Admin already claimed') as Error & { code?: string };
        err.code = 'ADMIN_ALREADY_CLAIMED';
        throw err;
      }
      snap.adminConfig = { ...admin };
      return admin;
    });
  }

  // --- Marketplace ---
  public async listBuyers(): Promise<ServerBuyerAccount[]> {
    const snap = this.readSnapshotSync();
    return snap.marketplaceBuyers.map((b) => ({ ...b }));
  }

  public async getBuyerById(id: string): Promise<ServerBuyerAccount | null> {
    const snap = this.readSnapshotSync();
    const found = snap.marketplaceBuyers.find((b) => b.id === id);
    return found ? { ...found } : null;
  }

  public async createBuyer(buyer: ServerBuyerAccount): Promise<ServerBuyerAccount> {
    return this.runMutation((snap) => {
      if (!snap.marketplaceBuyers.some((b) => b.id === buyer.id)) {
        snap.marketplaceBuyers.unshift({ ...buyer });
      }
      return buyer;
    });
  }

  public async updateBuyerVerification(
    id: string,
    verified: boolean,
    verifiedAt: string | null
  ): Promise<ServerBuyerAccount | null> {
    return this.runMutation((snap) => {
      const target = snap.marketplaceBuyers.find((b) => b.id === id);
      if (!target) return null;
      target.verified = verified;
      target.verifiedAt = verifiedAt;
      return { ...target };
    });
  }

  public async listRequirements(): Promise<ServerBuyerRequirement[]> {
    const snap = this.readSnapshotSync();
    return snap.marketplaceRequirements.map((r) => ({ ...r }));
  }

  public async createRequirement(requirement: ServerBuyerRequirement): Promise<ServerBuyerRequirement> {
    return this.runMutation((snap) => {
      if (!snap.marketplaceRequirements.some((r) => r.id === requirement.id)) {
        snap.marketplaceRequirements.unshift({ ...requirement });
      }
      return requirement;
    });
  }

  public async listOffers(): Promise<ServerMarketplaceOffer[]> {
    const snap = this.readSnapshotSync();
    return snap.marketplaceOffers.map((o) => ({ ...o }));
  }

  public async getOfferById(id: string): Promise<ServerMarketplaceOffer | null> {
    const snap = this.readSnapshotSync();
    const found = snap.marketplaceOffers.find((o) => o.id === id);
    return found ? { ...found } : null;
  }

  public async createOffer(offer: ServerMarketplaceOffer): Promise<ServerMarketplaceOffer> {
    return this.runMutation((snap) => {
      if (!snap.marketplaceOffers.some((o) => o.id === offer.id)) {
        snap.marketplaceOffers.unshift({ ...offer });
      }
      return offer;
    });
  }

  public async updateOffer(
    id: string,
    patch: Partial<Pick<ServerMarketplaceOffer, 'status' | 'deliveryStatus' | 'paymentStatus' | 'farmerUserId' | 'updatedAt'>>
  ): Promise<ServerMarketplaceOffer | null> {
    return this.runMutation((snap) => {
      const target = snap.marketplaceOffers.find((o) => o.id === id);
      if (!target) return null;
      if (patch.status !== undefined) target.status = patch.status;
      if (patch.deliveryStatus !== undefined) target.deliveryStatus = patch.deliveryStatus;
      if (patch.paymentStatus !== undefined) target.paymentStatus = patch.paymentStatus;
      if (patch.farmerUserId !== undefined) target.farmerUserId = patch.farmerUserId;
      target.updatedAt = patch.updatedAt || new Date().toISOString();
      return { ...target };
    });
  }

  public async listAuditLogs(limit = 40): Promise<MarketplaceAuditLogRecord[]> {
    const snap = this.readSnapshotSync();
    return snap.marketplaceAuditLogs.slice(0, limit).map((l) => ({ ...l }));
  }

  public async appendAuditLog(log: MarketplaceAuditLogRecord): Promise<MarketplaceAuditLogRecord> {
    return this.runMutation((snap) => {
      if (!snap.marketplaceAuditLogs.some((l) => l.id === log.id)) {
        snap.marketplaceAuditLogs.unshift({ ...log });
        if (snap.marketplaceAuditLogs.length > 500) {
          snap.marketplaceAuditLogs.length = 500;
        }
      }
      return log;
    });
  }

  // --- IoT Devices & Readings ---
  public async listIotDevices(ownerUserId?: string): Promise<IotDeviceRecord[]> {
    const snap = this.readSnapshotSync();
    const list = ownerUserId
      ? snap.iotDevices.filter((d) => d.ownerUserId === ownerUserId)
      : snap.iotDevices;
    return list.map((d) => ({ ...d }));
  }

  public async getIotDeviceById(deviceId: string): Promise<IotDeviceRecord | null> {
    const snap = this.readSnapshotSync();
    const found = snap.iotDevices.find((d) => d.deviceId === deviceId);
    return found ? { ...found } : null;
  }

  public async createIotDevice(device: IotDeviceRecord): Promise<IotDeviceRecord> {
    return this.runMutation((snap) => {
      if (!snap.iotDevices.some((d) => d.deviceId === device.deviceId)) {
        snap.iotDevices.unshift({ ...device });
      }
      return device;
    });
  }

  public async revokeIotDevice(deviceId: string, revokedAt: string): Promise<IotDeviceRecord | null> {
    return this.runMutation((snap) => {
      const target = snap.iotDevices.find((d) => d.deviceId === deviceId);
      if (!target) return null;
      target.revoked = true;
      target.revokedAt = revokedAt;
      return { ...target };
    });
  }

  public async appendIotReading(reading: IotReadingRecord): Promise<IotReadingRecord> {
    return this.runMutation((snap) => {
      snap.iotReadings.unshift({ ...reading });
      if (snap.iotReadings.length > 500) {
        snap.iotReadings.length = 500;
      }
      return reading;
    });
  }

  public async listIotReadings(deviceId?: string, limit = 20): Promise<IotReadingRecord[]> {
    const snap = this.readSnapshotSync();
    const filtered = deviceId
      ? snap.iotReadings.filter((r) => r.deviceId === deviceId)
      : snap.iotReadings;
    return filtered.slice(0, limit).map((r) => ({ ...r }));
  }

  // --- Phase 2: Farmer Listings ---
  public async listFarmerListings(ownerUserId?: string): Promise<FarmerListingRecord[]> {
    const snap = this.readSnapshotSync();
    const filtered = ownerUserId
      ? snap.farmerListings.filter((l) => l.ownerUserId === ownerUserId)
      : snap.farmerListings;
    return filtered.map((l) => ({ ...l }));
  }

  public async getFarmerListingById(id: string): Promise<FarmerListingRecord | null> {
    const snap = this.readSnapshotSync();
    const found = snap.farmerListings.find((l) => l.id === id);
    return found ? { ...found } : null;
  }

  public async createFarmerListing(listing: FarmerListingRecord): Promise<FarmerListingRecord> {
    return this.runMutation((snap) => {
      snap.farmerListings.unshift({ ...listing });
      return { ...listing };
    });
  }

  public async updateFarmerListing(
    id: string,
    patch: Partial<Pick<FarmerListingRecord, 'quantityQuintals' | 'expectedPriceRsQ' | 'status' | 'updatedAt'>>
  ): Promise<FarmerListingRecord | null> {
    return this.runMutation((snap) => {
      const target = snap.farmerListings.find((l) => l.id === id);
      if (!target) return null;
      if (patch.quantityQuintals !== undefined) target.quantityQuintals = patch.quantityQuintals;
      if (patch.expectedPriceRsQ !== undefined) target.expectedPriceRsQ = patch.expectedPriceRsQ;
      if (patch.status !== undefined) target.status = patch.status;
      target.updatedAt = patch.updatedAt ?? new Date().toISOString();
      return { ...target };
    });
  }

  // --- Phase 2: Soil Reports ---
  public async listSoilReports(ownerUserId?: string, limit = 50): Promise<FarmerSoilReportRecord[]> {
    const snap = this.readSnapshotSync();
    const filtered = ownerUserId
      ? snap.soilReports.filter((r) => r.ownerUserId === ownerUserId)
      : snap.soilReports;
    return filtered.slice(0, limit).map((r) => ({ ...r }));
  }

  public async createSoilReport(report: FarmerSoilReportRecord): Promise<FarmerSoilReportRecord> {
    return this.runMutation((snap) => {
      snap.soilReports.unshift({ ...report });
      if (snap.soilReports.length > 500) {
        snap.soilReports.length = 500;
      }
      return { ...report };
    });
  }

  // --- Phase 2: Leaf Diagnoses ---
  public async listLeafDiagnoses(ownerUserId?: string, limit = 50): Promise<FarmerLeafDiagnosisRecord[]> {
    const snap = this.readSnapshotSync();
    const filtered = ownerUserId
      ? snap.leafDiagnoses.filter((d) => d.ownerUserId === ownerUserId)
      : snap.leafDiagnoses;
    return filtered.slice(0, limit).map((d) => ({
      ...d,
      soilLinkageCauses: [...d.soilLinkageCauses],
      ipmSteps: [...d.ipmSteps],
    }));
  }

  public async createLeafDiagnosis(diagnosis: FarmerLeafDiagnosisRecord): Promise<FarmerLeafDiagnosisRecord> {
    return this.runMutation((snap) => {
      snap.leafDiagnoses.unshift({
        ...diagnosis,
        soilLinkageCauses: [...diagnosis.soilLinkageCauses],
        ipmSteps: [...diagnosis.ipmSteps],
      });
      if (snap.leafDiagnoses.length > 500) {
        snap.leafDiagnoses.length = 500;
      }
      return { ...diagnosis };
    });
  }

  // --- Phase 2: PMFBY Insurance Drafts ---
  public async listInsuranceDrafts(ownerUserId?: string, limit = 50): Promise<FarmerInsuranceDraftRecord[]> {
    const snap = this.readSnapshotSync();
    const filtered = ownerUserId
      ? snap.insuranceDrafts.filter((d) => d.ownerUserId === ownerUserId)
      : snap.insuranceDrafts;
    return filtered.slice(0, limit).map((d) => ({ ...d }));
  }

  public async createInsuranceDraft(draft: FarmerInsuranceDraftRecord): Promise<FarmerInsuranceDraftRecord> {
    return this.runMutation((snap) => {
      snap.insuranceDrafts.unshift({ ...draft });
      if (snap.insuranceDrafts.length > 500) {
        snap.insuranceDrafts.length = 500;
      }
      return { ...draft };
    });
  }

  // --- Phase 2: Persistent Security Audit Events ---
  public async listSecurityEvents(limit = 40): Promise<PersistedSecurityEventRecord[]> {
    const snap = this.readSnapshotSync();
    return snap.securityEvents.slice(0, limit).map((e) => ({ ...e }));
  }

  public async appendSecurityEvent(event: PersistedSecurityEventRecord): Promise<PersistedSecurityEventRecord> {
    return this.runMutation((snap) => {
      snap.securityEvents.unshift({ ...event });
      if (snap.securityEvents.length > 120) {
        snap.securityEvents.length = 120;
      }
      return { ...event };
    });
  }

  // --- Safe Idempotent Migration ---
  public async migrateLegacySnapshot(partial: Partial<Phase1PersistedSnapshot>): Promise<{ migratedRecords: number }> {
    return this.runMutation((snap) => {
      let count = 0;

      for (const u of partial.users || []) {
        if (!snap.users.some((x) => x.phone === u.phone || x.id === u.id)) {
          snap.users.push({ ...u });
          count += 1;
        }
      }
      for (const t of partial.revokedTokens || []) {
        if (!snap.revokedTokens.some((x) => x.jti === t.jti)) {
          snap.revokedTokens.push({ ...t });
          count += 1;
        }
      }
      if (partial.adminConfig && !snap.adminConfig) {
        snap.adminConfig = { ...partial.adminConfig };
        count += 1;
      }
      for (const b of partial.marketplaceBuyers || []) {
        if (!snap.marketplaceBuyers.some((x) => x.id === b.id)) {
          snap.marketplaceBuyers.push({ ...b });
          count += 1;
        }
      }
      for (const r of partial.marketplaceRequirements || []) {
        if (!snap.marketplaceRequirements.some((x) => x.id === r.id)) {
          snap.marketplaceRequirements.push({ ...r });
          count += 1;
        }
      }
      for (const o of partial.marketplaceOffers || []) {
        if (!snap.marketplaceOffers.some((x) => x.id === o.id)) {
          snap.marketplaceOffers.push({ ...o });
          count += 1;
        }
      }
      for (const l of partial.marketplaceAuditLogs || []) {
        if (!snap.marketplaceAuditLogs.some((x) => x.id === l.id)) {
          snap.marketplaceAuditLogs.push({ ...l });
          count += 1;
        }
      }
      for (const d of partial.iotDevices || []) {
        if (!snap.iotDevices.some((x) => x.deviceId === d.deviceId)) {
          snap.iotDevices.push({ ...d });
          count += 1;
        }
      }
      for (const r of partial.iotReadings || []) {
        if (!snap.iotReadings.some((x) => x.id === r.id)) {
          snap.iotReadings.push({ ...r });
          count += 1;
        }
      }
      for (const l of partial.farmerListings || []) {
        if (!snap.farmerListings.some((x) => x.id === l.id)) {
          snap.farmerListings.push({ ...l });
          count += 1;
        }
      }
      for (const s of partial.soilReports || []) {
        if (!snap.soilReports.some((x) => x.id === s.id)) {
          snap.soilReports.push({ ...s });
          count += 1;
        }
      }
      for (const d of partial.leafDiagnoses || []) {
        if (!snap.leafDiagnoses.some((x) => x.id === d.id)) {
          snap.leafDiagnoses.push({
            ...d,
            soilLinkageCauses: Array.isArray(d.soilLinkageCauses) ? [...d.soilLinkageCauses] : [],
            ipmSteps: Array.isArray(d.ipmSteps) ? [...d.ipmSteps] : [],
          });
          count += 1;
        }
      }
      for (const ins of partial.insuranceDrafts || []) {
        if (!snap.insuranceDrafts.some((x) => x.id === ins.id)) {
          snap.insuranceDrafts.push({ ...ins });
          count += 1;
        }
      }
      for (const ev of partial.securityEvents || []) {
        if (!snap.securityEvents.some((x) => x.id === ev.id)) {
          snap.securityEvents.push({ ...ev });
          count += 1;
        }
      }

      return { migratedRecords: count };
    });
  }
}

export function createPhase1Repository(options: {
  workspaceRoot: string;
  storeFilePath?: string;
  isProd?: boolean;
}): Phase1Repository {
  const isProd = options.isProd ?? process.env.NODE_ENV === 'production';
  if (isProd) {
    throw new PersistenceUnavailableError(
      'Local-file persistence is disabled in production (NODE_ENV=production). Configure Cloud Firestore via Firebase Admin environment variables.'
    );
  }
  const envDataDir = (process.env.DATA_STORE_DIR || '').trim();
  const defaultPath = envDataDir
    ? path.resolve(envDataDir, 'phase1-store.json')
    : path.join(options.workspaceRoot, 'data', 'phase1-store.json');
  const resolvedPath = options.storeFilePath || defaultPath;
  return new PersistentFilePhase1Repository(resolvedPath);
}
