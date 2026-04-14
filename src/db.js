const DB_NAME = 'personal-calendar';
const DB_VERSION = 1;
const STORE_NAME = 'events';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('date', 'date', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function runStore(mode, callback) {
  return openDatabase().then((db) =>
    new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const store = transaction.objectStore(STORE_NAME);
      const request = callback(store);

      transaction.oncomplete = () => {
        db.close();
        resolve(request?.result);
      };
      transaction.onerror = () => {
        db.close();
        reject(transaction.error);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
    })
  );
}

export function getAllEvents() {
  return runStore('readonly', (store) => store.getAll()).then((events = []) =>
    events.sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))
  );
}

export function saveEvent(event) {
  const now = new Date().toISOString();
  const record = {
    id: event.id || crypto.randomUUID(),
    date: event.date,
    title: event.title.trim(),
    time: event.time || '',
    memo: event.memo?.trim() || '',
    createdAt: event.createdAt || now,
    updatedAt: now,
  };

  return runStore('readwrite', (store) => store.put(record)).then(() => record);
}

export function deleteEvent(id) {
  return runStore('readwrite', (store) => store.delete(id));
}
