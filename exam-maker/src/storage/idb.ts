/** 아주 작은 IndexedDB 래퍼: 키-값 하나의 저장소 */
const DB = 'exam-maker';
const STORE = 'kv';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

let dbp: Promise<IDBDatabase> | null = null;
function db() {
  return (dbp ??= open());
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then((d) => new Promise<T>((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

export const idbGet = (k: string) => tx<unknown>('readonly', (s) => s.get(k));
export const idbSet = (k: string, v: unknown) => tx('readwrite', (s) => s.put(v, k)).then(() => undefined);
export const idbDel = (k: string) => tx('readwrite', (s) => s.delete(k)).then(() => undefined);
