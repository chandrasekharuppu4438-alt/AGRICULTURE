# DATA QUALITY REPORT — Official APMARKFED & Market Datasets

**Audit Date:** 2026-12-25  
**Scope:** Bit-for-bit integrity of original APMARKFED CSV files, record/duplicate/missing-value audits, multi-lot RBK group preservation, and provenance separation between official CSVs, live AGMARKNET quotes, and reference baselines.

---

## 1. Original APMARKFED CSV Bit-for-Bit SHA-256 Verification (`PASS`)

All three original CSV datasets under `public/assets/aistudio/` were verified unchanged against their original SHA-256 digests (`tests/final-production.test.ts` #5):

| File | Verified SHA-256 Checksum | Role | Status |
|---|---|---|---|
| `public/assets/aistudio/Seasonwiseprocurementdetails2023_4e30798f.csv` | `4e30798f6ef826f720d3b88389b2dde579d50c27837b0fe07176bfecc70ab430` | Official APMARKFED Season-wise State Procurement | `PASS` (Bit-for-bit identical) |
| `public/assets/aistudio/RBKWisefarmerdata_a9753fba.csv` | `a9753fbac22cc63c9aab9cac6d68cbd49bef9cfbae8ecbd955cf1150cdf25d7b` | Official APMARKFED RBK-wise Village Granular Procurement | `PASS` (Bit-for-bit identical) |
| `public/assets/aistudio/Seasonwiseprocurementdetails2023_0_3db143d2.csv` | `3db143d2e1fbb8a100b225f46b2713d24eb711d73d6e7fff125d22077fba3a28` | Identical duplicate copy of Seasonal file (used to prove deduplication) | `PASS` (Bit-for-bit identical; `0` rows re-inserted) |

---

## 2. Validated APMARKFED Dataset Metrics (Measured Directly via `ProcurementService`)

### A. Seasonal State Procurement Dataset (`stateScope`)
- **Valid Records Loaded:** `97` (`97` official, `0` unverified)
- **Reporting Periods (6 Seasons):** `Rabi 2019-20`, `Kharif-2020`, `Rabi 2020-21`, `Kharif-2021`, `Rabi 2021-22`, `Kharif-2022`
- **District Coverage:** `17` Andhra Pradesh districts (Top district: `KURNOOL` — `1,978,353.5` MTs, `26.64%` share, `42,802` farmer participations, `₹420.30 Cr`)
- **Commodity Coverage:** `13` commodities (Top commodity: `Maize` — `5,005,269` MTs, `67.39%` share, `88,502` farmer participations)
- **Total Quantity (Header Unit `MTs`):** `7,427,084.9`
- **Total Farmer-Season Participations:** `179,862`
- **Total Procurement Amount:** `₹16,665,811,336.75` (`₹1,666.58 Cr`)
- **Concentration Index:** Top-3 Districts Share `54.53%`, HHI `1,428`

### B. RBK-Wise Granular Procurement Dataset (`rbkScope`)
- **Valid Records Loaded:** `2,170` (`2,170` official, `0` unverified)
- **Reporting Periods (3 Seasons):** `Rabi 2019-20`, `Kharif-2020`, `Rabi 2020-21`
- **District Coverage:** `12` districts
- **Mandal Coverage:** `287` distinct mandals
- **Missing Mandal Values Audit:** Exactly **`3` rows** have missing mandal names in the original official CSV. These are **strictly preserved as `null`** (never fabricated or guessed) and explicitly surfaced in `rbkScope.missingMandalRows = 3`.
- **Unique RBK Villages:** `1,886`
- **Multi-Lot Procurement Groups Preserved:** **`56` multi-lot `(RBK, Season)` groups** are preserved as distinct procurement lots rather than being erroneously collapsed as duplicates.
- **Total Quantity:** `2,304,141.55`
- **Total Farmer-Lot Participations:** `54,569`
- **Total Procurement Amount:** `₹4,503,635,782.50` (`₹450.36 Cr`)

### C. Deduplication Audit
- **Import Batches Recorded on Bootstrap:** `3`
- **Total Duplicate Records Prevented:** **`97`** (all 97 rows in `Seasonwiseprocurementdetails2023_0_3db143d2.csv` detected and skipped by SHA-256 file + record hashing; verified again in `tests/final-production.test.ts` #5 with `duplicateFileDetected: true`, `validNewCount: 0`).

---

## 3. Provenance Separation & No-Fabrication Rules

1. **Official APMARKFED CSVs** are tagged `OFFICIAL_CSV`; admin-uploaded CSVs are tagged `ADMIN_UPLOADED_UNVERIFIED` until verified.
2. **Official AGMARKNET Live Quotes** (`data.gov.in` Resource `9ef84268-d588-465a-a308-a864a43d0070`) are tagged `DATA_GOV_AGMARKNET`. When `DATA_GOV_API_KEY` is missing or upstream returns `HTTP 429`/`502`, the proxy returns an explicit error/rate-limit notice and **never fabricates official mandi rows**.
3. **5-Year Daily Reference Series** (`REFERENCE_5Y_SERIES`) is explicitly labeled `REF 5Y` in the UI ledger and CSV exports so users can immediately distinguish modeled reference baselines from `AGMARKNET LIVE` and `MANUAL_USER` observations.
4. **Open-Meteo Weather** rows are tagged `OPEN_METEO_ARCHIVE` / `OPEN_METEO_LIVE` vs `REFERENCE_CLIMATE`.
