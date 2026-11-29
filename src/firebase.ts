import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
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

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return VALID_ID_REGEX.test(cleaned) ? cleaned : `id-${Date.now()}`;
}

export function truncateForBlueprint(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;
  if (user.emailVerified && user.email) {
    const profilePath = `users/${user.uid}`;
    try {
      await setDoc(
        doc(db, 'users', sanitizeFirestoreId(user.uid)),
        {
          uid: sanitizeFirestoreId(user.uid),
          displayName: truncateForBlueprint(user.displayName || 'Arbio User', 120),
          email: truncateForBlueprint(user.email, 200),
          role: 'customer',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch {
      // Existing profile may restrict role/createdAt mutation; safe to ignore after initial signup.
    }
    void profilePath;
  }
  return user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

/**
 * Mirrors an operational audit event into Firestore when a verified user is signed in.
 * Enforces firebase-blueprint.json schema boundaries strictly prior to write.
 */
export async function syncAuditEventToFirestore(params: {
  id: string;
  incidentId: string;
  action: string;
  actorRole: 'customer' | 'ops_agent' | 'technician' | 'owner' | 'admin' | 'system';
  detail: string;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;

  const eventId = sanitizeFirestoreId(params.id);
  const docPath = `auditEvents/${eventId}`;
  try {
    await setDoc(doc(db, 'auditEvents', eventId), {
      id: eventId,
      ownerUid: sanitizeFirestoreId(currentUser.uid),
      incidentId: sanitizeFirestoreId(params.incidentId),
      action: truncateForBlueprint(params.action || 'lifecycle_event', 120),
      actorRole: params.actorRole,
      detail: truncateForBlueprint(params.detail || '', 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}
