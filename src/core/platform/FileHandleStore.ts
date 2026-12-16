/**
 * FileHandleStore: IndexedDB を利用して FileSystemFileHandle を永続化
 * ブラウザ再起動後も「最近使ったファイル」から権限再要求のみで直接再オープン可能にする
 */

const DB_NAME = 'sakura_file_store';
const STORE_NAME = 'file_handles';
const DB_VERSION = 1;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB not supported'));
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'name' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export class FileHandleStore {
  /**
   * FileSystemFileHandle を IndexedDB に保存
   */
  public static async saveHandle(name: string, handle: any): Promise<void> {
    if (!handle || typeof handle !== 'object') return;
    try {
      const db = await openDB();
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ name, handle, updatedAt: Date.now() });
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) {
      console.warn('Failed to save file handle to IndexedDB:', e);
    }
  }

  /**
   * ファイル名から FileSystemFileHandle を取得
   */
  public static async getHandle(name: string): Promise<any | null> {
    try {
      const db = await openDB();
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(name);
      return new Promise<any | null>((resolve) => {
        req.onsuccess = () => resolve(req.result ? req.result.handle : null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  /**
   * 保存済みハンドルの削除
   */
  public static async removeHandle(name: string): Promise<void> {
    try {
      const db = await openDB();
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(name);
    } catch {}
  }
}
