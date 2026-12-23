import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';

export const DEFAULT_FIREBASE_PROJECT_ID = 'gen-lang-client-0455683572';
export const DEFAULT_FIRESTORE_DATABASE_ID =
  'ai-studio-android-verdecha-a94d4d17-a7bd-47f7-ab92-0a340796473b';

const env = import.meta.env;

const apiKey = (env.VITE_FIREBASE_API_KEY || '').trim();
const projectId = (env.VITE_FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID).trim();
const authDomain = (env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`).trim();
const storageBucket = (env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`).trim();
const messagingSenderId = (env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim();
const appId = (env.VITE_FIREBASE_APP_ID || '').trim();
const firestoreDatabaseId = (
  env.VITE_FIREBASE_DATABASE_ID || DEFAULT_FIRESTORE_DATABASE_ID
).trim();

export const FIREBASE_PROJECT_ID = projectId;
export const FIRESTORE_DATABASE_ID = firestoreDatabaseId;

export const MISSING_FIREBASE_ENV_VARS: string[] = [
  ...(!apiKey ? ['VITE_FIREBASE_API_KEY'] : []),
  ...(!appId ? ['VITE_FIREBASE_APP_ID'] : []),
  ...(!messagingSenderId ? ['VITE_FIREBASE_MESSAGING_SENDER_ID'] : []),
];

export const FIREBASE_CONFIGURED = Boolean(apiKey && appId && projectId && firestoreDatabaseId);

const firebaseConfig = {
  apiKey,
  authDomain,
  projectId,
  storageBucket,
  messagingSenderId,
  appId,
};

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;

if (FIREBASE_CONFIGURED) {
  appInstance = initializeApp(firebaseConfig);
  dbInstance = getFirestore(appInstance, firestoreDatabaseId);
  authInstance = getAuth(appInstance);
}

export const db = dbInstance as Firestore;
export const auth = authInstance as Auth;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: authInstance?.currentUser?.uid,
      email: authInstance?.currentUser?.email,
      emailVerified: authInstance?.currentUser?.emailVerified,
      isAnonymous: authInstance?.currentUser?.isAnonymous,
      tenantId: authInstance?.currentUser?.tenantId,
      providerInfo:
        authInstance?.currentUser?.providerData?.map((provider) => ({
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

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (!FIREBASE_CONFIGURED || !dbInstance || connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(dbInstance, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
