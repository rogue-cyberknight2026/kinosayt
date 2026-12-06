import { deleteApp, getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  type UserCredential,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const INITIAL_ADMIN_EMAIL = 'h3sn.cybersec@gmail.com';
const SYNTHETIC_DOMAIN = '@ucurum.app';

const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createResilientFirestore(firebaseApp: FirebaseApp): Firestore {
  try {
    return initializeFirestore(
      firebaseApp,
      { experimentalForceLongPolling: true },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  }
}

export const db: Firestore = createResilientFirestore(app);
export const auth = getAuth(app);

export function normalizeAccessCodeInput(codeOrEmail: string): {
  accessCode: string;
  authEmail: string;
} {
  const trimmed = codeOrEmail.trim().toLowerCase();
  if (!trimmed || trimmed.length < 2) {
    throw new Error('Giriş kodu ən azı 2 simvol olmalıdır.');
  }
  if (trimmed.includes('@')) {
    return {
      accessCode: trimmed,
      authEmail: trimmed,
    };
  }
  if (!/^[a-z0-9._-]{2,40}$/.test(trimmed)) {
    throw new Error(
      'Giriş kodu yalnız ingilis hərfləri, rəqəmlər, nöqtə (.) və ya tire (-/_) ola bilər.'
    );
  }
  return {
    accessCode: trimmed,
    authEmail: `${trimmed}${SYNTHETIC_DOMAIN}`,
  };
}

export async function signInWithCodeAndPassword(
  codeOrEmail: string,
  password: string
): Promise<UserCredential> {
  const { authEmail } = normalizeAccessCodeInput(codeOrEmail);
  if (!password || password.length < 6) {
    throw new Error('Parol ən azı 6 simvoldan ibarət olmalıdır.');
  }
  return signInWithEmailAndPassword(auth, authEmail, password);
}

export async function registerPrimaryAuthUser(
  codeOrEmail: string,
  password: string
): Promise<{ credential: UserCredential; accessCode: string }> {
  const { accessCode, authEmail } = normalizeAccessCodeInput(codeOrEmail);
  if (!password || password.length < 6) {
    throw new Error('Parol ən azı 6 simvoldan ibarət olmalıdır.');
  }
  const credential = await createUserWithEmailAndPassword(auth, authEmail, password);
  return { credential, accessCode };
}

export async function createStaffAuthAccount(
  codeOrEmail: string,
  password: string
): Promise<{ uid: string; accessCode: string }> {
  const { accessCode, authEmail } = normalizeAccessCodeInput(codeOrEmail);
  if (!password || password.length < 6) {
    throw new Error('Parol ən azı 6 simvoldan ibarət olmalıdır.');
  }
  const secondaryAppName = `staffCreator_${Date.now()}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
  try {
    const secondaryAuth = getAuth(secondaryApp);
    const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, password);
    const uid = cred.user.uid;
    await signOut(secondaryAuth);
    return { uid, accessCode };
  } finally {
    await deleteApp(secondaryApp).catch(() => {});
  }
}

export function getAuthErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Firebase Console -> Authentication -> Sign-in method bölməsində "Email/Password" giriş növünü aktiv edin (Enable).';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Giriş kodu və ya parol yanlışdır.';
    case 'auth/email-already-in-use':
      return 'Bu giriş kodu artıq istifadə olunur. Başqa kod seçin və ya mövcud hesabla daxil olun.';
    case 'auth/weak-password':
      return 'Parol çox sadədir. Ən azı 6 simvoldan ibarət güclü parol seçin.';
    case 'auth/too-many-requests':
      return 'Çox sayda uğursuz cəhd oldu. Bir az gözləyib yenidən cəhd edin.';
    case 'auth/network-request-failed':
      return 'İnternet bağlantısı xətası. Bağlantınızı yoxlayın.';
    default:
      return err instanceof Error ? err.message : 'Giriş zamanı xəta baş verdi.';
  }
}

export { signOut };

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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return;
    } catch (error) {
      const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
      const isOfflineOrUnavailable =
        msg.includes('the client is offline') || msg.includes('unavailable');

      if (!isOfflineOrUnavailable) {
        return;
      }

      if (attempt < maxAttempts) {
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      } else {
        console.error('Please check your Firebase configuration.');
      }
    }
  }
}

void testConnection();
