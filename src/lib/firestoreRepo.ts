import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { SeasonType, StateName } from '../data/masterData';

export interface MarketObservationDoc {
  id: string;
  ownerId: string;
  date: string;
  state: StateName;
  district: string;
  mandi: string;
  commodityId: string;
  modalPrice: number;
  minPrice: number;
  maxPrice: number;
  arrivalsTonnes: number;
  notes: string;
}

export interface ProduceListingDoc {
  id: string;
  ownerId: string;
  state: StateName;
  district: string;
  mandi: string;
  commodityId: string;
  quantityQuintals: number;
  askingPriceRsQ: number;
  grade: 'FAQ' | 'Grade A' | 'Superfine' | 'Organic';
  contactPhone: string;
  status: 'active' | 'sold' | 'closed';
  notes: string;
}

export interface SoilReportDoc {
  id: string;
  ownerId: string;
  district: string;
  commodityId: string;
  testDate: string;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  ph: number;
  ec: number;
  moisture: number;
  summaryNote: string;
}

export interface InsuranceDraftDoc {
  id: string;
  ownerId: string;
  farmerName: string;
  state: StateName;
  district: string;
  commodityId: string;
  season: SeasonType;
  areaAcres: number;
  sumInsuredRs: number;
  farmerPremiumRs: number;
  status: 'prepared';
}

export interface PriceAlertDoc {
  id: string;
  ownerId: string;
  state: StateName;
  district: string;
  mandi: string;
  commodityId: string;
  direction: 'above' | 'below';
  targetPriceRsQ: number;
  status: 'active' | 'triggered' | 'dismissed';
}

function clampStr(v: string, max: number): string {
  return String(v || '').trim().slice(0, max);
}

// Ensure /users/{uid} root document exists before subcollection writes (Master Gate)
export async function ensureUserProfile(user: User, preferredLang: 'en' | 'te' = 'en'): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: clampStr(user.displayName || 'AgriMarket User', 120) || 'AgriMarket User',
        email: clampStr(user.email || 'user@example.com', 200),
        preferredLang,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserLang(uid: string, preferredLang: 'en' | 'te'): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      preferredLang,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Generic owner-scoped live subscription (explicitly enforces where('ownerId', '==', uid) & limit(50))
export function subscribeUserSubcollection<T extends { id: string }>(
  uid: string,
  subcollection: 'marketObservations' | 'listings' | 'soilReports' | 'insuranceDrafts' | 'alerts',
  onData: (items: T[]) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${uid}/${subcollection}`;
  const q = query(
    collection(db, 'users', uid, subcollection),
    where('ownerId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      })) as T[];
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

// 1. Create Manual Market Observation
export async function addMarketObservation(
  uid: string,
  input: Omit<MarketObservationDoc, 'id' | 'ownerId'>
): Promise<string> {
  const path = `users/${uid}/marketObservations`;
  const minP = Math.max(1, Math.min(input.minPrice, input.maxPrice));
  const maxP = Math.max(minP, Math.min(500000, input.maxPrice));
  const modalP = Math.max(1, Math.min(500000, input.modalPrice));
  try {
    const res = await addDoc(collection(db, 'users', uid, 'marketObservations'), {
      ownerId: uid,
      date: clampStr(input.date, 10),
      state: input.state,
      district: clampStr(input.district, 60),
      mandi: clampStr(input.mandi, 80),
      commodityId: clampStr(input.commodityId, 40),
      modalPrice: modalP,
      minPrice: minP,
      maxPrice: maxP,
      arrivalsTonnes: Math.max(0, Math.min(100000, Number(input.arrivalsTonnes) || 0)),
      notes: clampStr(input.notes, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserDoc(
  uid: string,
  subcollection: 'marketObservations' | 'listings' | 'soilReports' | 'insuranceDrafts' | 'alerts',
  docId: string
): Promise<void> {
  const path = `users/${uid}/${subcollection}/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, subcollection, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// 2. Direct-Sell Produce Listings
export async function addProduceListing(
  uid: string,
  input: Omit<ProduceListingDoc, 'id' | 'ownerId' | 'status'>
): Promise<string> {
  const path = `users/${uid}/listings`;
  try {
    const res = await addDoc(collection(db, 'users', uid, 'listings'), {
      ownerId: uid,
      state: input.state,
      district: clampStr(input.district, 60),
      mandi: clampStr(input.mandi, 80),
      commodityId: clampStr(input.commodityId, 40),
      quantityQuintals: Math.max(0.5, Math.min(100000, Number(input.quantityQuintals) || 1)),
      askingPriceRsQ: Math.max(1, Math.min(500000, Number(input.askingPriceRsQ) || 1)),
      grade: input.grade,
      contactPhone: clampStr(input.contactPhone, 20),
      status: 'active',
      notes: clampStr(input.notes, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function closeProduceListing(
  uid: string,
  listingId: string,
  status: 'sold' | 'closed'
): Promise<void> {
  const path = `users/${uid}/listings/${listingId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'listings', listingId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// 3. Soil Health Card Report
export async function addSoilReport(
  uid: string,
  input: Omit<SoilReportDoc, 'id' | 'ownerId'>
): Promise<string> {
  const path = `users/${uid}/soilReports`;
  try {
    const res = await addDoc(collection(db, 'users', uid, 'soilReports'), {
      ownerId: uid,
      district: clampStr(input.district, 60),
      commodityId: clampStr(input.commodityId, 40),
      testDate: clampStr(input.testDate, 10),
      nitrogen: Math.max(0, Math.min(2000, Number(input.nitrogen) || 0)),
      phosphorus: Math.max(0, Math.min(1000, Number(input.phosphorus) || 0)),
      potassium: Math.max(0, Math.min(2000, Number(input.potassium) || 0)),
      ph: Math.max(3, Math.min(11, Number(input.ph) || 7)),
      ec: Math.max(0, Math.min(20, Number(input.ec) || 0.5)),
      moisture: Math.max(0, Math.min(100, Number(input.moisture) || 50)),
      summaryNote: clampStr(input.summaryNote, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// 4. PMFBY Insurance Draft (Prepared, NOT submitted)
export async function addInsuranceDraft(
  uid: string,
  input: Omit<InsuranceDraftDoc, 'id' | 'ownerId' | 'status'>
): Promise<string> {
  const path = `users/${uid}/insuranceDrafts`;
  try {
    const res = await addDoc(collection(db, 'users', uid, 'insuranceDrafts'), {
      ownerId: uid,
      farmerName: clampStr(input.farmerName, 120),
      state: input.state,
      district: clampStr(input.district, 60),
      commodityId: clampStr(input.commodityId, 40),
      season: input.season,
      areaAcres: Math.max(0.1, Math.min(5000, Number(input.areaAcres) || 1)),
      sumInsuredRs: Math.max(100, Math.min(100000000, Number(input.sumInsuredRs) || 1000)),
      farmerPremiumRs: Math.max(0, Math.min(10000000, Number(input.farmerPremiumRs) || 0)),
      status: 'prepared',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// 5. Price Alerts
export async function addPriceAlert(
  uid: string,
  input: Omit<PriceAlertDoc, 'id' | 'ownerId' | 'status'>
): Promise<string> {
  const path = `users/${uid}/alerts`;
  try {
    const res = await addDoc(collection(db, 'users', uid, 'alerts'), {
      ownerId: uid,
      state: input.state,
      district: clampStr(input.district, 60),
      mandi: clampStr(input.mandi, 80),
      commodityId: clampStr(input.commodityId, 40),
      direction: input.direction,
      targetPriceRsQ: Math.max(1, Math.min(500000, Number(input.targetPriceRsQ) || 1)),
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function dismissPriceAlert(uid: string, alertId: string): Promise<void> {
  const path = `users/${uid}/alerts/${alertId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'alerts', alertId), {
      status: 'dismissed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
