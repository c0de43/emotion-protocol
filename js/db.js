// Tiny IndexedDB wrapper. Everything stays on this device.

const DB_NAME = 'emotion-protocol';
const DB_VERSION = 1;

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('entries')) {
        const store = db.createObjectStore('entries', { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt');
      }
      if (!db.objectStoreNames.contains('writing')) {
        const store = db.createObjectStore('writing', { keyPath: 'id' });
        store.createIndex('dateKey', 'dateKey');
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open local storage.'));
    request.onblocked = () => reject(new Error('Local storage is blocked by another tab.'));
  });
  return dbPromise;
}

function transaction(storeName, mode, action) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let request = null;
    let result; // eslint-disable-line prefer-const
    try {
      request = action(store);
    } catch (err) {
      reject(err);
      return;
    }
    if (request) {
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => { /* handled by tx.onerror */ };
    }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error('Local storage error.'));
    tx.onabort = () => reject(tx.error || new Error('Local storage transaction aborted.'));
  }));
}

export function get(store, key) {
  return transaction(store, 'readonly', (s) => s.get(key));
}

export function getAll(store) {
  return transaction(store, 'readonly', (s) => s.getAll());
}

export function put(store, value) {
  return transaction(store, 'readwrite', (s) => s.put(value));
}

export function del(store, key) {
  return transaction(store, 'readwrite', (s) => s.delete(key));
}

export function bulkPut(store, items) {
  return transaction(store, 'readwrite', (s) => {
    items.forEach((item) => s.put(item));
    return null;
  });
}

export async function clearAll() {
  await Promise.all(['entries', 'writing', 'meta'].map((store) => (
    transaction(store, 'readwrite', (s) => s.clear())
  )));
}
