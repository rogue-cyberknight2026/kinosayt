import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  type UserCredential,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const INITIAL_ADMIN_EMAIL = 'h3sn.cybersec@gmail.com';
const SYNTHETIC_DOMAIN = '@ucurum.app';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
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
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
