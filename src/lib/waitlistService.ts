import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

const STATS_COLLECTION = 'filmStats';
const STATS_DOC_ID = 'premiereWaitlist';
const ENTRIES_COLLECTION = 'waitlistEntries';
const TOKEN_STORAGE_KEY = 'ucurum_waitlist_token_v1';
const JOINED_STORAGE_KEY = 'ucurum_waitlist_joined_v1';

function generateVisitorToken(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `wt_${hex}`;
}

export function getOrCreateWaitlistToken(): string {
  try {
    const existing = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{12,64}$/.test(existing)) {
      return existing;
    }
    const created = generateVisitorToken();
    localStorage.setItem(TOKEN_STORAGE_KEY, created);
    return created;
  } catch {
    return generateVisitorToken();
  }
}

export function readLocalJoinedFlag(): boolean {
  try {
    return localStorage.getItem(JOINED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeLocalJoinedFlag(): void {
  try {
    localStorage.setItem(JOINED_STORAGE_KEY, 'true');
  } catch {
    // ignore storage quota errors
  }
}

export function subscribePremiereWaitlistCount(
  onCount: (count: number) => void,
): Unsubscribe {
  const path = `${STATS_COLLECTION}/${STATS_DOC_ID}`;
  const statsRef = doc(db, STATS_COLLECTION, STATS_DOC_ID);

  return onSnapshot(
    statsRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onCount(0);
        return;
      }
      const raw = snapshot.data()?.waitingCount;
      onCount(typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export async function verifyVisitorJoinedState(): Promise<boolean> {
  if (readLocalJoinedFlag()) return true;

  let token = '';
  try {
    token = localStorage.getItem(TOKEN_STORAGE_KEY) ?? '';
  } catch {
    return false;
  }

  if (!token || !/^[a-zA-Z0-9_-]{12,64}$/.test(token)) {
    return false;
  }

  const path = `${ENTRIES_COLLECTION}/${token}`;
  try {
    const snap = await getDoc(doc(db, ENTRIES_COLLECTION, token));
    if (snap.exists()) {
      writeLocalJoinedFlag();
      return true;
    }
    return false;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function joinPremiereWaitlist(): Promise<number> {
  const token = getOrCreateWaitlistToken();
  const statsRef = doc(db, STATS_COLLECTION, STATS_DOC_ID);
  const entryRef = doc(db, ENTRIES_COLLECTION, token);

  try {
    const nextCount = await runTransaction(db, async (tx) => {
      const [statsSnap, entrySnap] = await Promise.all([tx.get(statsRef), tx.get(entryRef)]);

      const currentCount = statsSnap.exists()
        ? Math.max(0, Math.floor(Number(statsSnap.data()?.waitingCount ?? 0)))
        : 0;

      if (entrySnap.exists()) {
        return currentCount;
      }

      const updatedCount = statsSnap.exists() ? currentCount + 1 : 1;

      if (!statsSnap.exists()) {
        tx.set(statsRef, {
          waitingCount: 1,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(statsRef, {
          waitingCount: updatedCount,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(entryRef, {
        token,
        createdAt: serverTimestamp(),
      });

      return updatedCount;
    });

    writeLocalJoinedFlag();
    return nextCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${STATS_COLLECTION}/${STATS_DOC_ID}`);
  }
}
