/**
 * FileHandleStore: IndexedDB を利用して FileSystemFileHandle を永続化
 * - 名前キー: 「最近使ったファイル」からの直接再オープン用
 * - タブ固有キー (`tab:${tabId}`): セッション復元時のタブ単位の上書き保存先復元用
 *   （別フォルダの同名ファイル同士やハンドル未保持タブへの誤紐付け・誤上書きを防止）
 */

const DB_NAME = 'sakura_file_store';
const STORE_NAME = 'file_handles';
const DB_VERSION = 1;
const TAB_KEY_PREFIX = 'tab:';

function openDB(idbFactory?: IDBFactory): Promise<IDBDatabase> {
  const factory = idbFactory || (typeof indexedDB !== 'undefined' ? indexedDB : undefined);
  return new Promise((resolve, reject) => {
    if (!factory) {
      return reject(new Error('IndexedDB not supported'));
    }
    const request = factory.open(DB_NAME, DB_VERSION);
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

export function buildTabHandleKey(tabId: string): string {
  return `${TAB_KEY_PREFIX}${tabId}`;
}

export class FileHandleStore {
  /**
   * 任意キーで FileSystemFileHandle を IndexedDB に保存
   */
  public static async saveHandle(name: string, handle: any, idbFactory?: IDBFactory): Promise<void> {
    if (!name || !handle || typeof handle !== 'object') return;
    let db: IDBDatabase | null = null;
    try {
      db = await openDB(idbFactory);
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ name, handle, updatedAt: Date.now() });
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
      });
    } catch (e) {
      console.warn('Failed to save file handle to IndexedDB:', e);
    } finally {
      db?.close();
    }
  }

  /**
   * キーから FileSystemFileHandle を取得
   */
  public static async getHandle(name: string, idbFactory?: IDBFactory): Promise<any | null> {
    if (!name) return null;
    let db: IDBDatabase | null = null;
    try {
      db = await openDB(idbFactory);
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(name);
      return await new Promise<any | null>((resolve) => {
        req.onsuccess = () => resolve(req.result ? req.result.handle : null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    } finally {
      db?.close();
    }
  }

  /**
   * 保存済みハンドルの削除
   */
  public static async removeHandle(name: string, idbFactory?: IDBFactory): Promise<void> {
    if (!name) return;
    let db: IDBDatabase | null = null;
    try {
      db = await openDB(idbFactory);
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(name);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
      });
    } catch {
      // ignore
    } finally {
      db?.close();
    }
  }

  /**
   * タブ ID ごとに FileSystemFileHandle を保存（同名別フォルダの衝突・誤上書き防止）
   */
  public static async saveTabHandle(tabId: string, handle: any, idbFactory?: IDBFactory): Promise<void> {
    if (!tabId) return;
    await this.saveHandle(buildTabHandleKey(tabId), handle, idbFactory);
  }

  /**
   * タブ ID から FileSystemFileHandle を取得（存在しない場合は null。ファイル名フォールバックは行わない）
   */
  public static async getTabHandle(tabId: string, idbFactory?: IDBFactory): Promise<any | null> {
    if (!tabId) return null;
    return this.getHandle(buildTabHandleKey(tabId), idbFactory);
  }

  /**
   * タブ ID に紐づく保存済みハンドルを削除
   */
  public static async removeTabHandle(tabId: string, idbFactory?: IDBFactory): Promise<void> {
    if (!tabId) return;
    await this.removeHandle(buildTabHandleKey(tabId), idbFactory);
  }

  /**
   * 既に閉じられたタブの古い `tab:` ハンドルを整理する
   */
  public static async pruneTabHandles(liveTabIds: Iterable<string>, idbFactory?: IDBFactory): Promise<void> {
    const liveKeys = new Set<string>();
    for (const id of liveTabIds) {
      if (id) liveKeys.add(buildTabHandleKey(id));
    }
    let db: IDBDatabase | null = null;
    try {
      db = await openDB(idbFactory);
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      if (typeof store.getAllKeys === 'function') {
        const req = store.getAllKeys();
        const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
        for (const k of keys) {
          if (typeof k === 'string' && k.startsWith(TAB_KEY_PREFIX) && !liveKeys.has(k)) {
            store.delete(k);
          }
        }
      }
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
      });
    } catch {
      // ignore
    } finally {
      db?.close();
    }
  }
}
