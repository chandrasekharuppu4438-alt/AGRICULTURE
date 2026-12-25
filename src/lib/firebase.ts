import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import defaultFirebaseConfig from '../../firebase-applet-config.json';

const envProjectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim();
const envApiKey = (import.meta.env.VITE_FIREBASE_API_KEY || '').trim();
const envAppId = (import.meta.env.VITE_FIREBASE_APP_ID || '').trim();
const useEnvFirebaseConfig = Boolean(envProjectId && envApiKey && envAppId);

const resolvedFirebaseConfig = useEnvFirebaseConfig
  ? {
      projectId: envProjectId,
      apiKey: envApiKey,
      appId: envAppId,
      authDomain:
        (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim() ||
        `${envProjectId}.firebaseapp.com`,
      storageBucket:
        (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim() ||
        `${envProjectId}.firebasestorage.app`,
      messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
      measurementId: (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || '').trim(),
      firestoreDatabaseId:
        (import.meta.env.VITE_FIREBASE_DATABASE_ID || '').trim() || '(default)',
    }
  : defaultFirebaseConfig;

export const activeFirebaseProjectId = resolvedFirebaseConfig.projectId;
export const activeFirebaseDatabaseId = resolvedFirebaseConfig.firestoreDatabaseId || '(default)';

const app = initializeApp(resolvedFirebaseConfig);
export const db = getFirestore(app, activeFirebaseDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity test (verifies Firestore reachability)
let connectionTested = false;
export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (Firestore client is offline).');
    }
  }
}

testFirestoreConnection();
