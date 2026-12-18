// On-device copy of the user's library lists (logs, ratings, watchlist...) so
// pages can paint instantly on open, then swap in the fresh copy from Supabase
// a moment later. Stored in IndexedDB because the lists are a few MB, more than
// localStorage reliably holds. Everything here is best-effort: if IndexedDB is
// unavailable (private mode etc) reads come back null and the app just waits
// for the network like before.

const DB_NAME = "media-tracker";
const STORE = "snapshots";
// Bump when a stored row shape changes so old snapshots are ignored.
const VERSION = 1;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

const keyFor = (name: string, userId: string) => `v${VERSION}:${userId}:${name}`;

export async function readSnapshot<T>(name: string, userId: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(keyFor(name, userId));
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeSnapshot(name: string, userId: string, value: unknown) {
  const db = await openDb();
  if (!db) return;
  try {
    db.transaction(STORE, "readwrite").objectStore(STORE).put(value, keyFor(name, userId));
  } catch {
    // Quota or serialisation problems: skip, next open just waits on network.
  }
}

export async function clearSnapshots() {
  const db = await openDb();
  if (!db) return;
  try {
    db.transaction(STORE, "readwrite").objectStore(STORE).clear();
  } catch {
    /* ignore */
  }
}

// Shared loader for a library list context:
// 1. show the on-device copy right away (if there is one),
// 2. fetch the fresh list and swap it in,
// 3. if the user edited something while the old copy was showing, refetch
//    once more shortly after, so a write that hadn't landed yet when the
//    first fetch ran isn't hidden by it.
export async function loadWithSnapshot<T>({
  name,
  userId,
  fetchFresh,
  getRows,
  setRows,
  setLoaded,
}: {
  name: string;
  userId: string;
  fetchFresh: () => Promise<T[]>;
  getRows: () => T[];
  setRows: (rows: T[]) => void;
  setLoaded: (v: boolean) => void;
}) {
  let shown: T[] | null = null;
  let freshDone = false;
  // Kick the network off first so the snapshot read doesn't delay it.
  const fresh = fetchFresh().finally(() => {
    freshDone = true;
  });
  const snap = await readSnapshot<T[]>(name, userId);
  if (Array.isArray(snap) && snap.length && !freshDone) {
    shown = snap;
    setRows(snap);
    setLoaded(true);
  }

  const rows = await fresh;
  // getRows() !== shown means a local edit happened on top of the snapshot.
  // React may not have flushed the snapshot yet, so give it a tick first.
  await new Promise((r) => setTimeout(r, 0));
  const edited = !!shown && getRows() !== shown;
  if (!edited) setRows(rows);
  setLoaded(true);
  writeSnapshot(name, userId, rows);

  if (edited) {
    setTimeout(async () => {
      try {
        const again = await fetchFresh();
        setRows(again);
        writeSnapshot(name, userId, again);
      } catch (err) {
        console.error(`${name} refresh failed`, err);
      }
    }, 1500);
  }
}
