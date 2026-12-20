/**
 * ComicFlip — IndexedDB for binary pages / PDF blobs
 * Метаданные остаются в localStorage (storage.js)
 */

const CFDB = (() => {
  const DB_NAME = 'comicflip_v1';
  const DB_VERSION = 1;
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('pages')) {
          // id = comicId + '_' + pageIndex
          db.createObjectStore('pages', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function putFile(id, blob, meta = {}) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').put({ id, blob, meta, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getFile(id) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readonly');
      const req = tx.objectStore('files').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteFile(id) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function putPage(comicId, pageIndex, blob) {
    const db = await open();
    const id = `${comicId}_${pageIndex}`;
    return new Promise((resolve, reject) => {
      const tx = db.transaction('pages', 'readwrite');
      tx.objectStore('pages').put({ id, comicId, pageIndex, blob, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getPage(comicId, pageIndex) {
    const db = await open();
    const id = `${comicId}_${pageIndex}`;
    return new Promise((resolve, reject) => {
      const tx = db.transaction('pages', 'readonly');
      const req = tx.objectStore('pages').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteComicFiles(comicId) {
    const db = await open();
    // files
    await new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').delete(comicId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    // pages — scan
    return new Promise((resolve, reject) => {
      const tx = db.transaction('pages', 'readwrite');
      const store = tx.objectStore('pages');
      const req = store.openCursor();
      req.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          if (cursor.value.comicId === comicId) cursor.delete();
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function estimateUsage() {
    if (navigator.storage && navigator.storage.estimate) {
      return navigator.storage.estimate();
    }
    return { usage: 0, quota: 0 };
  }

  return {
    open,
    putFile,
    getFile,
    deleteFile,
    putPage,
    getPage,
    deleteComicFiles,
    estimateUsage,
  };
})();
