import type { CharacterEncoding, LineEnding, Position } from '../buffer/types';

/**
 * SessionStore: IndexedDB を使って画面上で編集中の全タブ・ファイル内容・カーソル位置・
 * 文字コード・改行コード・ブックマーク・タイプ別設定ID・アクティブタブを永続化する。
 * ブラウザを閉じて開き直しても直前の編集状態からそのまま作業を再開できる。
 */

const DB_NAME = 'sakura_editor_session_db';
const STORE_NAME = 'workspace_sessions';
const SESSION_KEY = 'current_session';
const DB_VERSION = 1;

export const MAX_PERSISTED_TABS = 50;
export const MAX_PERSISTED_TOTAL_CHARS = 50 * 1024 * 1024; // 50M chars (~50-100MB in IndexedDB)

export interface PersistedTabState {
  id: string;
  title: string;
  text: string;
  encoding: CharacterEncoding;
  lineEnding: LineEnding;
  isModified: boolean;
  cursor: Position;
  bookmarks: number[];
  isReadOnly?: boolean;
  typeSettingId?: string;
  /** タブ固有の保存先 FileSystemFileHandle が紐付いているか（誤紐付け防止用） */
  hasFileHandle?: boolean;
}

export interface PersistedWorkspaceSession {
  key: string;
  version: 1;
  savedAt: number;
  activeTabId: string;
  splitMode: 'none' | 'vertical' | 'horizontal' | 'quad';
  tabs: PersistedTabState[];
}

const VALID_ENCODINGS = new Set<CharacterEncoding>([
  'Shift_JIS',
  'UTF-8',
  'UTF-8-BOM',
  'EUC-JP',
  'ISO-2022-JP',
  'UTF-16LE',
  'UTF-16BE',
]);

const VALID_LINE_ENDINGS = new Set<LineEnding>(['CRLF', 'LF', 'CR']);
const VALID_SPLIT_MODES = new Set(['none', 'vertical', 'horizontal', 'quad'] as const);

function openSessionDB(idbFactory?: IDBFactory): Promise<IDBDatabase> {
  const factory = idbFactory || (typeof indexedDB !== 'undefined' ? indexedDB : undefined);
  return new Promise((resolve, reject) => {
    if (!factory) {
      reject(new Error('IndexedDB is not supported in this environment'));
      return;
    }
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * 読み出したセッションデータを安全に検証・正規化する
 */
export function sanitizePersistedSession(raw: unknown): PersistedWorkspaceSession | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.tabs) || obj.tabs.length === 0) return null;

  const tabs: PersistedTabState[] = [];
  let totalChars = 0;

  for (const item of obj.tabs.slice(0, MAX_PERSISTED_TABS)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const t = item as Record<string, unknown>;
    if (typeof t.id !== 'string' || !t.id.trim()) continue;
    if (typeof t.title !== 'string') continue;
    if (typeof t.text !== 'string') continue;
    if (totalChars + t.text.length > MAX_PERSISTED_TOTAL_CHARS) continue;
    totalChars += t.text.length;

    const encoding: CharacterEncoding =
      typeof t.encoding === 'string' && VALID_ENCODINGS.has(t.encoding as CharacterEncoding)
        ? (t.encoding as CharacterEncoding)
        : 'UTF-8';
    const lineEnding: LineEnding =
      typeof t.lineEnding === 'string' && VALID_LINE_ENDINGS.has(t.lineEnding as LineEnding)
        ? (t.lineEnding as LineEnding)
        : 'CRLF';

    const curRaw = t.cursor && typeof t.cursor === 'object' ? (t.cursor as Record<string, unknown>) : {};
    const line = typeof curRaw.line === 'number' && Number.isFinite(curRaw.line) && curRaw.line >= 0
      ? Math.floor(curRaw.line)
      : 0;
    const column = typeof curRaw.column === 'number' && Number.isFinite(curRaw.column) && curRaw.column >= 0
      ? Math.floor(curRaw.column)
      : 0;

    const bookmarks = Array.isArray(t.bookmarks)
      ? Array.from(
          new Set(
            t.bookmarks
              .filter((b): b is number => typeof b === 'number' && Number.isInteger(b) && b >= 0)
          )
        ).sort((a, b) => a - b)
      : [];

    tabs.push({
      id: t.id.slice(0, 128),
      title: (t.title || '(無題)').slice(0, 500),
      text: t.text,
      encoding,
      lineEnding,
      isModified: Boolean(t.isModified),
      cursor: { line, column },
      bookmarks,
      isReadOnly: Boolean(t.isReadOnly),
      typeSettingId: typeof t.typeSettingId === 'string' ? t.typeSettingId.slice(0, 128) : undefined,
      hasFileHandle: Boolean(t.hasFileHandle),
    });
  }

  if (tabs.length === 0) return null;

  const rawActiveId = typeof obj.activeTabId === 'string' ? obj.activeTabId : tabs[0].id;
  const activeTabId = tabs.some((t) => t.id === rawActiveId) ? rawActiveId : tabs[0].id;
  const splitMode =
    typeof obj.splitMode === 'string' && VALID_SPLIT_MODES.has(obj.splitMode as 'none' | 'vertical' | 'horizontal' | 'quad')
      ? (obj.splitMode as 'none' | 'vertical' | 'horizontal' | 'quad')
      : 'none';
  const savedAt = typeof obj.savedAt === 'number' && Number.isFinite(obj.savedAt) ? obj.savedAt : Date.now();

  return {
    key: SESSION_KEY,
    version: 1,
    savedAt,
    activeTabId,
    splitMode,
    tabs,
  };
}

export class SessionStore {
  /**
   * 現在の全編集タブ・作業状態を IndexedDB に保存する
   */
  public static async saveSession(
    payload: Omit<PersistedWorkspaceSession, 'key' | 'version' | 'savedAt'>,
    idbFactory?: IDBFactory
  ): Promise<boolean> {
    const sanitized = sanitizePersistedSession({
      ...payload,
      key: SESSION_KEY,
      version: 1,
      savedAt: Date.now(),
    });
    if (!sanitized) return false;

    let db: IDBDatabase | null = null;
    try {
      db = await openSessionDB(idbFactory);
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(sanitized);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
      });
      return true;
    } catch (e) {
      console.warn('Failed to save workspace session to IndexedDB:', e);
      return false;
    } finally {
      db?.close();
    }
  }

  /**
   * IndexedDB から前回終了時の編集セッションを復元する
   */
  public static async loadSession(idbFactory?: IDBFactory): Promise<PersistedWorkspaceSession | null> {
    let db: IDBDatabase | null = null;
    try {
      db = await openSessionDB(idbFactory);
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(SESSION_KEY);
      const result = await new Promise<unknown>((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return sanitizePersistedSession(result);
    } catch {
      return null;
    } finally {
      db?.close();
    }
  }

  /**
   * 保存済み編集セッションをクリアする
   */
  public static async clearSession(idbFactory?: IDBFactory): Promise<void> {
    let db: IDBDatabase | null = null;
    try {
      db = await openSessionDB(idbFactory);
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(SESSION_KEY);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // ignore
    } finally {
      db?.close();
    }
  }
}
