export type ProcurementDatasetType = 'seasonal' | 'rbk';
export type ProcurementDataSource = 'OFFICIAL_CSV' | 'ADMIN_UPLOADED_UNVERIFIED';
export type SeasonGroup = 'Kharif' | 'Rabi' | 'Other';

export interface SeasonProcurementRecord {
  id: string;
  district: string;
  commodity: string;
  season: string;
  seasonGroup: SeasonGroup;
  yearLabel: string;
  qty: number; // Preserved raw numeric value from source CSV (labeled Qty(MTs) in header)
  farmers: number; // Farmer-season participations as reported in source CSV
  amountRs: number; // Procurement amount in INR as reported in source CSV
  dataSource: ProcurementDataSource;
  importBatchId: string;
  sourceFile: string;
  recordHash: string;
  importedAt: string;
}

export interface RbkProcurementRecord {
  id: string;
  district: string;
  mandal: string | null; // Preserved as null when missing in source CSV (never fabricated)
  rbk: string;
  season: string;
  seasonGroup: SeasonGroup;
  qty: number; // Preserved raw numeric value from source CSV (labeled QTY(MTs) in header)
  farmers: number; // Farmer-lot participations as reported in source CSV
  amountRs: number;
  dataSource: ProcurementDataSource;
  importBatchId: string;
  sourceFile: string;
  recordHash: string;
  importedAt: string;
}

export interface RejectedCsvRow {
  rowNumber: number; // 1-based CSV file line number (header = 1)
  rawPreview: string;
  reason: string;
}

export interface ProcurementImportHistoryItem {
  id: string;
  fileName: string;
  fileHash: string;
  datasetType: ProcurementDatasetType;
  dataSource: ProcurementDataSource;
  importedBy: string;
  importedAt: string;
  totalRowsInFile: number;
  insertedCount: number;
  duplicateCount: number;
  rejectedCount: number;
  duplicateFileSkipped: boolean;
  notes: string;
  sampleRejections: RejectedCsvRow[];
}

export interface ProcurementOverviewResponse {
  stateScope: {
    datasetLabel: string;
    totalQty: number;
    qtyHeaderUnit: string;
    totalFarmerParticipations: number;
    totalAmountRs: number;
    districtCount: number;
    commodityCount: number;
    seasonCount: number;
    recordCount: number;
    reportingPeriods: string[];
    topDistrict: { name: string; qty: number; sharePct: number; amountRs: number; farmers: number } | null;
    topCommodity: { name: string; qty: number; sharePct: number; amountRs: number; farmers: number } | null;
    concentrationTop3SharePct: number;
    concentrationHhi: number;
    officialRecordCount: number;
    unverifiedRecordCount: number;
  };
  rbkScope: {
    datasetLabel: string;
    totalQty: number;
    totalFarmerParticipations: number;
    totalAmountRs: number;
    districtCount: number;
    mandalCount: number;
    missingMandalRows: number;
    uniqueRbkCount: number;
    recordCount: number;
    multiLotRbkSeasonGroups: number;
    reportingPeriods: string[];
    officialRecordCount: number;
    unverifiedRecordCount: number;
  };
  lastImportAt: string | null;
  lastImportFile: string | null;
  importBatchCount: number;
  totalDuplicatesPrevented: number;
  aggregationNotes: string[];
  unitVerificationNote: string;
  districtPreview: {
    district: string;
    qty: number;
    farmers: number;
    amountRs: number;
    sharePct: number;
  }[];
  seasonGroupSplit: {
    seasonGroup: SeasonGroup;
    qty: number;
    farmers: number;
    amountRs: number;
    records: number;
  }[];
  commodityShare: {
    commodity: string;
    qty: number;
    farmers: number;
    amountRs: number;
    sharePct: number;
  }[];
}

export interface ProcurementSeasonalResponse {
  filters: {
    district: string | null;
    commodity: string | null;
    seasonGroup: string | null;
  };
  availableDistricts: string[];
  availableCommodities: string[];
  kharifSummary: { qty: number; farmers: number; amountRs: number; records: number; sharePct: number };
  rabiSummary: { qty: number; farmers: number; amountRs: number; records: number; sharePct: number };
  bySeason: {
    season: string;
    seasonGroup: SeasonGroup;
    qty: number;
    farmers: number;
    amountRs: number;
    districtCount: number;
    commodityCount: number;
    records: number;
  }[];
  commodityBySeasonGroup: {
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
  }[];
  records: SeasonProcurementRecord[];
}

export interface DistrictProcurementSummary {
  rank: number;
  district: string;
  qty: number;
  sharePct: number;
  farmers: number;
  amountRs: number;
  avgImpliedRatePerUnit: number;
  commodityCount: number;
  seasonCount: number;
  rbkCenterCount: number | null;
  mandalCount: number | null;
  topCommodity: string;
  commodities: {
    commodity: string;
    qty: number;
    farmers: number;
    amountRs: number;
    seasons: string[];
  }[];
}

export interface ProcurementDistrictsResponse {
  filters: {
    search: string;
    season: string | null;
    commodity: string | null;
  };
  availableSeasons: string[];
  availableCommodities: string[];
  totalDistricts: number;
  totalQty: number;
  totalFarmers: number;
  totalAmountRs: number;
  districts: DistrictProcurementSummary[];
}

export interface RbkTableRow {
  rank: number;
  id: string;
  district: string;
  mandal: string | null;
  rbk: string;
  season: string;
  seasonGroup: SeasonGroup;
  qty: number;
  farmers: number;
  amountRs: number;
  impliedRatePerUnit: number;
  dataSource: ProcurementDataSource;
}

export interface RbkAggregateRankRow {
  rank: number;
  rbk: string;
  district: string;
  mandal: string | null;
  totalQty: number;
  totalFarmers: number;
  totalAmountRs: number;
  lotCount: number;
  seasons: string[];
}

export interface ProcurementRbksResponse {
  filters: {
    district: string | null;
    mandal: string | null;
    season: string | null;
    search: string;
    sortBy: string;
    sortDir: 'asc' | 'desc';
  };
  availableDistricts: string[];
  availableMandals: string[];
  availableSeasons: string[];
  pagination: {
    page: number;
    pageSize: number;
    totalRows: number;
    totalPages: number;
  };
  filteredTotals: {
    qty: number;
    farmers: number;
    amountRs: number;
    missingMandalRows: number;
  };
  rows: RbkTableRow[];
  topRbksByQty: RbkAggregateRankRow[];
  topRbksByFarmers: RbkAggregateRankRow[];
}

export interface MandalProcurementSummary {
  rank: number;
  district: string;
  mandal: string;
  isMissingInSource: boolean;
  rbkCount: number;
  lotCount: number;
  qty: number;
  farmers: number;
  amountRs: number;
  avgQtyPerRbk: number;
  seasons: string[];
}

export interface ProcurementMandalsResponse {
  filters: {
    district: string | null;
    season: string | null;
    search: string;
  };
  availableDistricts: string[];
  availableSeasons: string[];
  totalMandals: number;
  totalRbks: number;
  totalQty: number;
  totalFarmers: number;
  totalAmountRs: number;
  missingMandalSummary: {
    rowCount: number;
    qty: number;
    farmers: number;
    amountRs: number;
    districts: string[];
  };
  mandals: MandalProcurementSummary[];
}

export interface CommodityPriceComparison {
  matchedMasterCommodity: string | null;
  masterCommodityId: string | null;
  impliedProcurementRatePerUnitRs: number;
  referenceMandi2021BaselineRsQ: number | null;
  deltaPctVsRef2021: number | null;
  comparisonStatus: 'MATCHED_2021_REF' | 'NO_MATCHING_MANDI_SERIES';
  comparisonNote: string;
}

export interface CommodityProcurementSummary {
  rank: number;
  commodity: string;
  qty: number;
  sharePct: number;
  farmers: number;
  amountRs: number;
  kharifQty: number;
  rabiQty: number;
  districtCount: number;
  seasonCount: number;
  topDistrict: string;
  districts: { district: string; qty: number; farmers: number; amountRs: number }[];
  seasons: { season: string; seasonGroup: SeasonGroup; qty: number; farmers: number; amountRs: number }[];
  priceComparison: CommodityPriceComparison;
}

export interface ProcurementCommoditiesResponse {
  filters: {
    district: string | null;
    season: string | null;
  };
  availableDistricts: string[];
  availableSeasons: string[];
  totalQty: number;
  totalFarmers: number;
  totalAmountRs: number;
  unitComparisonCaveat: string;
  commodities: CommodityProcurementSummary[];
}

export interface ProcurementImportResult {
  mode: 'preview' | 'commit';
  detectedDatasetType: ProcurementDatasetType | null;
  fileName: string;
  fileHash: string;
  headerValid: boolean;
  detectedHeaders: string[];
  expectedHeaders: string[];
  headerError: string | null;
  duplicateFileDetected: boolean;
  existingBatchId: string | null;
  totalRowsInFile: number;
  validNewCount: number;
  duplicateRecordCount: number;
  rejectedCount: number;
  committed: boolean;
  dataSource: ProcurementDataSource;
  previewRows: Record<string, string | number | null>[];
  rejectedRows: RejectedCsvRow[];
  batchRecord: ProcurementImportHistoryItem | null;
}
