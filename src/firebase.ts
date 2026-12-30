import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-config.json';
import { OperationType } from './types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Keep the admin Google session persisted reliably across reloads and PWA restarts.
export const authPersistenceReady: Promise<void> = setPersistence(auth, indexedDBLocalPersistence)
  .catch(() => setPersistence(auth, browserLocalPersistence))
  .catch(() => undefined);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const ADMIN_EMAIL = 'arsh91066@gmail.com';

// Settings se add kiye gaye admins (adminEmails collection)
const extraAdmins = new Set<string>();

export async function loadAdminRole(user: User | null): Promise<void> {
  const email = user?.email?.toLowerCase();
  if (!email || email === ADMIN_EMAIL.toLowerCase()) return;
  try {
    const snap = await getDoc(doc(db, 'adminEmails', email));
    if (snap.exists()) extraAdmins.add(email);
    else extraAdmins.delete(email);
  } catch {
    extraAdmins.delete(email);
  }
}

export function isAuthorizedAdmin(user: User | null | undefined): boolean {
  return Boolean(
    user?.emailVerified &&
      user.email &&
      (user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() ||
        extraAdmins.has(user.email.toLowerCase()))
  );
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  deviceKeyShort?: string;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  deviceKey?: string
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    deviceKeyShort: deviceKey ? `${deviceKey.slice(0, 6)}…${deviceKey.slice(-4)}` : undefined,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function signInAdmin() {
  await authPersistenceReady;
  return signInWithPopup(auth, googleProvider);
}

export async function signOutAdmin() {
  return signOut(auth);
}
