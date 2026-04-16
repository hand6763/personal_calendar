const DB_NAME = 'personal-calendar';
const DB_VERSION = 1;
const STORE_NAME = 'events';

/**
 * 予定保存用のIndexedDB接続を開く。
 * スキーマ変更が必要になったら、DB_VERSIONを上げてここに移行処理を追加する。
 * @returns {Promise<IDBDatabase>} IndexedDBの接続。
 */
function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        // 日付単位の検索や将来のエクスポート範囲指定で使えるよう、dateにインデックスを張る。
        store.createIndex('date', 'date', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * eventsストアで処理を実行し、トランザクション完了まで待つ。
 * IndexedDBはrequest単体ではなくtransaction完了を待つと、書き込み完了が保証される。
 * @param {'readonly' | 'readwrite'} mode トランザクションのモード。
 * @param {(store: IDBObjectStore) => IDBRequest} callback ストアに対する処理。
 * @returns {Promise<unknown>} IndexedDB requestの結果。
 */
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

/**
 * 保存済みの予定をすべて取得し、日付と時刻の昇順で返す。
 * @returns {Promise<Array<object>>} 予定レコードの配列。
 */
export function getAllEvents() {
  return runStore('readonly', (store) => store.getAll()).then((events = []) =>
    events.sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))
  );
}

/**
 * 予定を新規保存または更新する。
 * @param {object} event 入力中の予定データ。
 * @returns {Promise<object>} 保存後の予定レコード。
 */
export function saveEvent(event) {
  // JSONエクスポートしやすいよう、予定はネストしないフラットなレコードで保存する。
  const record = normalizeEvent({ ...event, updatedAt: new Date().toISOString() });

  return runStore('readwrite', (store) => store.put(record)).then(() => record);
}

/**
 * 複数の予定をまとめて保存または更新する。
 * @param {Array<object>} events 保存する予定レコードの配列。
 * @returns {Promise<Array<object>>} 保存後の予定レコード配列。
 */
export function saveEvents(events) {
  const savedEvents = events.map((event) => normalizeEvent(event));
  return runStore('readwrite', (store) => {
    savedEvents.forEach((event) => store.put(event));
    return null;
  }).then(() => savedEvents);
}

/**
 * 指定したIDの予定を削除する。
 * @param {string} id 削除する予定ID。
 * @returns {Promise<unknown>} 削除処理の結果。
 */
export function deleteEvent(id) {
  return runStore('readwrite', (store) => store.delete(id));
}

/**
 * 予定をすべて削除する。
 * @returns {Promise<unknown>} 削除処理の結果。
 */
export function clearEvents() {
  return runStore('readwrite', (store) => store.clear());
}

/**
 * 保存用の予定レコードを正規化する。
 * @param {object} event 入力またはインポートされた予定データ。
 * @returns {object} 保存可能な予定レコード。
 */
function normalizeEvent(event) {
  const now = new Date().toISOString();
  return {
    id: event.id || crypto.randomUUID(),
    date: event.date,
    title: event.title.trim(),
    time: event.time || '',
    memo: event.memo?.trim() || '',
    createdAt: event.createdAt || now,
    updatedAt: event.updatedAt || now,
  };
}
