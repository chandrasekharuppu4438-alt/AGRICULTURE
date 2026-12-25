import { applicationDefault, cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import type { App, ServiceAccount } from 'firebase-admin/app';
import { getFirestore, initializeFirestore } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';
import { PersistenceUnavailableError } from './phase1Repository.ts';

export type FirebaseAdminAuthMode = 'service-account-json' | 'service-account-env' | 'adc';

export interface FirebaseAdminConfig {
  mode: FirebaseAdminAuthMode;
  projectId?: string;
  databaseId?: string;
  serviceAccount?: ServiceAccount;
}
const ADMIN_APP_NAME = 'agrimarket-server-admin';

function normalizePrivateKey(raw: string): string {
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');
  return trimmed.replace(/\\n/g, '\n');
}

function parseServiceAccountJson(raw: string): ServiceAccount {
  const trimmed = raw.trim();
  let jsonStr = trimmed;
  // Support base64-encoded service account JSON in Render env vars as a convenience
  if (!trimmed.startsWith('{')) {
    try {
      const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim();
      if (decoded.startsWith('{')) {
        jsonStr = decoded;
      }
    } catch {
      // Fall through to JSON.parse error handling below
    }
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(jsonStr) as Record<string, unknown>;
  } catch {
    throw new PersistenceUnavailableError(
      'FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON (or base64-encoded JSON).'
    );
  }

  const projectId = String(parsed.project_id ?? parsed.projectId ?? '').trim();
  const clientEmail = String(parsed.client_email ?? parsed.clientEmail ?? '').trim();
  const privateKeyRaw = String(parsed.private_key ?? parsed.privateKey ?? '').trim();

  if (!projectId || !clientEmail || !privateKeyRaw) {
    throw new PersistenceUnavailableError(
      'FIREBASE_SERVICE_ACCOUNT_JSON must contain project_id, client_email, and private_key.'
    );
  }

  return {
    projectId,
    clientEmail,
    privateKey: normalizePrivateKey(privateKeyRaw),
  };
}

/**
 * Resolves Firebase Admin configuration from environment variables without logging secrets.
 * Supported production modes:
 * 1. FIREBASE_SERVICE_ACCOUNT_JSON (raw JSON or base64 JSON)
 * 2. FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY
 * 3. GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_USE_ADC=true (Application Default Credentials)
 * Optional: FIREBASE_DATABASE_ID (non-default Firestore database ID).
 */
export function resolveFirebaseAdminConfig(
  env: Record<string, string | undefined> = process.env
): FirebaseAdminConfig | null {
  const databaseIdRaw = (env.FIREBASE_DATABASE_ID || '').trim();
  const databaseId = databaseIdRaw && databaseIdRaw !== '(default)' ? databaseIdRaw : undefined;

  const saJsonRaw = (env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (saJsonRaw) {
    const serviceAccount = parseServiceAccountJson(saJsonRaw);
    const projectId = (env.FIREBASE_PROJECT_ID || '').trim() || serviceAccount.projectId;
    return {
      mode: 'service-account-json',
      projectId,
      databaseId,
      serviceAccount: { ...serviceAccount, projectId },
    };
  }

  const projectId = (env.FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = (env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKeyRaw = (env.FIREBASE_PRIVATE_KEY || '').trim();

  const partialEnvCount = [projectId, clientEmail, privateKeyRaw].filter(Boolean).length;
  if (partialEnvCount === 3) {
    const privateKey = normalizePrivateKey(privateKeyRaw);
    if (!privateKey.includes('BEGIN PRIVATE KEY') && !privateKey.includes('BEGIN RSA PRIVATE KEY')) {
      throw new PersistenceUnavailableError(
        'FIREBASE_PRIVATE_KEY is malformed (expected PEM private key).'
      );
    }
    return {
      mode: 'service-account-env',
      projectId,
      databaseId,
      serviceAccount: {
        projectId,
        clientEmail,
        privateKey,
      },
    };
  }

  if (partialEnvCount > 0 && !(env.GOOGLE_APPLICATION_CREDENTIALS || '').trim() && env.FIREBASE_USE_ADC !== 'true') {
    throw new PersistenceUnavailableError(
      'Incomplete Firebase Admin credentials: set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY (or FIREBASE_SERVICE_ACCOUNT_JSON).'
    );
  }

  const hasAdc = Boolean((env.GOOGLE_APPLICATION_CREDENTIALS || '').trim()) || env.FIREBASE_USE_ADC === 'true';
  if (hasAdc) {
    return {
      mode: 'adc',
      projectId: projectId || undefined,
      databaseId,
    };
  }

  return null;
}

export function hasFirebaseAdminCredentials(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(
    (env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim() ||
      ((env.FIREBASE_PROJECT_ID || '').trim() &&
        (env.FIREBASE_CLIENT_EMAIL || '').trim() &&
        (env.FIREBASE_PRIVATE_KEY || '').trim()) ||
      (env.GOOGLE_APPLICATION_CREDENTIALS || '').trim() ||
      env.FIREBASE_USE_ADC === 'true'
  );
}

/**
 * Initializes (or reuses) a named Firebase Admin app and returns its Cloud Firestore instance.
 * Never prints credentials or private keys.
 */
export function initAdminFirestore(options?: {
  env?: Record<string, string | undefined>;
  appName?: string;
}): { app: App; db: Firestore; config: FirebaseAdminConfig } {
  const env = options?.env ?? process.env;
  const config = resolveFirebaseAdminConfig(env);
  if (!config) {
    throw new PersistenceUnavailableError(
      'Cloud Firestore Admin credentials are not configured. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY (or FIREBASE_SERVICE_ACCOUNT_JSON) in your environment.'
    );
  }

  const appName = options?.appName || ADMIN_APP_NAME;
  const existing = getApps().find((a) => a.name === appName);
  let app: App;

  try {
    if (existing) {
      app = getApp(appName);
    } else if (config.serviceAccount) {
      app = initializeApp(
        {
          credential: cert(config.serviceAccount),
          projectId: config.projectId,
        },
        appName
      );
    } else {
      app = initializeApp(
        {
          credential: applicationDefault(),
          ...(config.projectId ? { projectId: config.projectId } : {}),
        },
        appName
      );
    }

    let db: Firestore;
    const firestoreSettings = { preferRest: true, ignoreUndefinedProperties: true };
    if (existing) {
      db = config.databaseId ? getFirestore(app, config.databaseId) : getFirestore(app);
    } else {
      try {
        db = config.databaseId
          ? initializeFirestore(app, firestoreSettings, config.databaseId)
          : initializeFirestore(app, firestoreSettings);
      } catch {
        db = config.databaseId ? getFirestore(app, config.databaseId) : getFirestore(app);
      }
    }
    return { app, db, config };
  } catch (err) {
    throw new PersistenceUnavailableError(
      'Failed to initialize Firebase Admin SDK for Cloud Firestore.',
      err
    );
  }
}
