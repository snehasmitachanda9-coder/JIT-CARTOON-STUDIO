import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

interface FirebaseConfigShape {
  apiKey?: string;
  projectId?: string;
  appId?: string;
  authDomain?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  firestoreDatabaseId?: string;
}

function readFirebaseConfig(): FirebaseConfigShape | null {
  try {
    // Optional eager glob so builds succeed even if firebase-applet-config.json is absent on Vercel
    const matched = import.meta.glob<Record<string, unknown>>(
      '/firebase-applet-config.json',
      { eager: true }
    );
    const mod = Object.values(matched)[0] as
      | { default?: FirebaseConfigShape }
      | FirebaseConfigShape
      | undefined;
    const fromJson: FirebaseConfigShape =
      mod && typeof mod === 'object' && 'default' in mod && mod.default
        ? mod.default
        : ((mod as FirebaseConfigShape) || {});

    const env = import.meta.env as Record<string, string | undefined>;
    const merged: FirebaseConfigShape = {
      apiKey:
        (typeof fromJson.apiKey === 'string' && fromJson.apiKey.trim()) ||
        (typeof env?.VITE_FIREBASE_API_KEY === 'string' &&
          env.VITE_FIREBASE_API_KEY.trim()) ||
        undefined,
      projectId:
        (typeof fromJson.projectId === 'string' && fromJson.projectId.trim()) ||
        (typeof env?.VITE_FIREBASE_PROJECT_ID === 'string' &&
          env.VITE_FIREBASE_PROJECT_ID.trim()) ||
        undefined,
      appId:
        (typeof fromJson.appId === 'string' && fromJson.appId.trim()) ||
        (typeof env?.VITE_FIREBASE_APP_ID === 'string' &&
          env.VITE_FIREBASE_APP_ID.trim()) ||
        undefined,
      authDomain:
        (typeof fromJson.authDomain === 'string' && fromJson.authDomain.trim()) ||
        (typeof env?.VITE_FIREBASE_AUTH_DOMAIN === 'string' &&
          env.VITE_FIREBASE_AUTH_DOMAIN.trim()) ||
        undefined,
      storageBucket:
        (typeof fromJson.storageBucket === 'string' &&
          fromJson.storageBucket.trim()) ||
        (typeof env?.VITE_FIREBASE_STORAGE_BUCKET === 'string' &&
          env.VITE_FIREBASE_STORAGE_BUCKET.trim()) ||
        undefined,
      messagingSenderId:
        (typeof fromJson.messagingSenderId === 'string' &&
          fromJson.messagingSenderId.trim()) ||
        (typeof env?.VITE_FIREBASE_MESSAGING_SENDER_ID === 'string' &&
          env.VITE_FIREBASE_MESSAGING_SENDER_ID.trim()) ||
        undefined,
      firestoreDatabaseId:
        (typeof fromJson.firestoreDatabaseId === 'string' &&
          fromJson.firestoreDatabaseId.trim()) ||
        (typeof env?.VITE_FIREBASE_DATABASE_ID === 'string' &&
          env.VITE_FIREBASE_DATABASE_ID.trim()) ||
        undefined,
    };

    if (
      typeof merged.apiKey === 'string' &&
      merged.apiKey.length > 0 &&
      typeof merged.projectId === 'string' &&
      merged.projectId.length > 0
    ) {
      return merged;
    }
    return null;
  } catch {
    return null;
  }
}

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;
let googleProvider: GoogleAuthProvider | null = null;

try {
  const cfg = readFirebaseConfig();
  if (cfg && cfg.apiKey && cfg.projectId) {
    app = getApps().length > 0 ? getApps()[0] : initializeApp(cfg);
    db = cfg.firestoreDatabaseId
      ? getFirestore(app, cfg.firestoreDatabaseId)
      : getFirestore(app);
    auth = getAuth(app);
    googleProvider = new GoogleAuthProvider();
  }
} catch (err) {
  console.warn(
    'Firebase initialization skipped; falling back to localStorage persistence:',
    err instanceof Error ? err.message : String(err)
  );
  app = null;
  db = null;
  auth = null;
  googleProvider = null;
}

export const isFirebaseConfigured = Boolean(app && db && auth);
export { auth, db };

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
  const currentUser = auth?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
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

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline; localStorage persistence active.');
    }
  }
}
if (typeof window !== 'undefined' && db) {
  void testConnection();
}

export function subscribeFirebaseAuth(
  cb: (user: User | null) => void
): () => void {
  if (!auth) {
    try {
      cb(null);
    } catch {
      // ignore callback error in offline mode
    }
    return () => {};
  }
  try {
    return onAuthStateChanged(auth, cb);
  } catch {
    return () => {};
  }
}

export async function signInWithGooglePopup(): Promise<User | null> {
  if (!auth || !googleProvider) {
    throw new Error('Cloud sync unavailable in offline/local mode.');
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
};
