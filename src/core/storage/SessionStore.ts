import { VALID_LINE_ENDINGS as ALL_LINE_ENDINGS, type CharacterEncoding, type LineEnding, type Position } from '../buffer/types';

/**
 * SessionStore: IndexedDB を使って画面上で編集中の全タブ・ファイル内容・カーソル位置・
 * 文字コード・BOM・改行コード・ブックマーク・タイプ別設定ID・アクティブタブを永続化する。
 *
 * P05: セッションメタデータ (sessionMeta) と各タブ本文 (tabTexts: tab_text:<id>) を
 * 別レコードに分離し、書き込みを直列化・重複排除することで、カーソル移動・アクティブタブ切替時に
 * 未変更の大容量本文を再書き込みしない。旧単一レコード形式 (v1) の後方互換読込も維持する。
 */

const DB_NAME = 'sakura_editor_session_db';
const STORE_NAME = 'workspace_sessions';
const LEGACY_SESSION_KEY = 'current_session';
const SESSION_META_KEY = 'session_meta';
const TAB_TEXT_KEY_PREFIX = 'tab_text:';
const DB_VERSION = 1;

export const MAX_PERSISTED_TABS = 50;
export const MAX_PERSISTED_TOTAL_CHARS = 50 * 1024 * 1024; // 50M chars (~50-100MB in IndexedDB)

export interface PersistedTabState {
  id: string;
  title: string;
  text: string;
  encoding: CharacterEncoding;
  lineEnding: LineEnding;
  /** UTF-8 / UTF-16LE / UTF-16BE の明示 BOM 有無を永続化 (S10) */
  hasBom?: boolean;
  isModified: boolean;
  cursor: Position;
  bookmarks: number[];
  isReadOnly?: boolean;
  typeSettingId?: string;
  /** タブグループID（1以上・未指定時は 1） */
  groupId?: number;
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

export type ExcludedTabReason = 'max_tabs_exceeded' | 'total_size_exceeded' | 'invalid_tab';

export interface ExcludedSessionTab {
  id: string;
  title: string;
  reason: ExcludedTabReason;
}

export interface SaveSessionResult {
  saved: boolean;
  excludedTabs: ExcludedSessionTab[];
  quotaExceeded?: boolean;
  /** 今回の保存で本文レコードの書き込みが発生したか（メタデータのみ更新なら false） */
  wroteTabTexts?: boolean;
  /** 今回の保存で実際に書き込んだ本文レコード件数 */
  writtenTextCount?: number;
}

interface PersistedTabMeta extends Omit<PersistedTabState, 'text'> {
  textFingerprint: string;
  textLength: number;
}

interface PersistedSessionMetaRecord {
  key: typeof SESSION_META_KEY;
  version: 2;
  savedAt: number;
  activeTabId: string;
  splitMode: 'none' | 'vertical' | 'horizontal' | 'quad';
  tabs: PersistedTabMeta[];
}

interface PersistedTabTextRecord {
  key: string;
  tabId: string;
  text: string;
  fingerprint: string;
  savedAt: number;
}

interface SanitizedSessionReport {
  session: PersistedWorkspaceSession | null;
  excludedTabs: ExcludedSessionTab[];
}

interface FactoryWriteState {
  inFlight: Promise<void> | null;
  pending: {
    payload: Omit<PersistedWorkspaceSession, 'key' | 'version' | 'savedAt'>;
    resolvers: Array<(res: SaveSessionResult) => void>;
  } | null;
  /** 直近 IndexedDB に永続化済みのタブ本文フィンガープリント (tabId -> fingerprint) */
  persistedFingerprints: Map<string, string>;
  /** 高速 O(1) 同一参照ショートカット用 (tabId -> { text, fingerprint }) */
  textRefCache: Map<string, { text: string; fingerprint: string }>;
  /** 旧 v1 レコードを削除済みか */
  legacyCleaned: boolean;
}

const VALID_ENCODINGS = new Set<CharacterEncoding>([
  'Shift_JIS',
  'UTF-8',
  'UTF-8-BOM',
  'EUC-JP',
  'ISO-2022-JP',
  'UTF-16LE',
  'UTF-16BE',
  'UTF-7',
  'CESU-8',
  'Latin1',
]);

const VALID_LINE_ENDINGS = new Set<LineEnding>(ALL_LINE_ENDINGS);
const VALID_SPLIT_MODES = new Set(['none', 'vertical', 'horizontal', 'quad'] as const);

const DEFAULT_FACTORY_KEY = {};
const factoryStates = new WeakMap<object, FactoryWriteState>();

function getFactoryState(idbFactory?: IDBFactory): FactoryWriteState {
  const key: object = (idbFactory as unknown as object) || DEFAULT_FACTORY_KEY;
  let st = factoryStates.get(key);
  if (!st) {
    st = {
      inFlight: null,
      pending: null,
      persistedFingerprints: new Map(),
      textRefCache: new Map(),
      legacyCleaned: false,
    };
    factoryStates.set(key, st);
  }
  return st;
}

function resetFactoryCache(idbFactory?: IDBFactory): void {
  const st = getFactoryState(idbFactory);
  st.persistedFingerprints.clear();
  st.textRefCache.clear();
  st.legacyCleaned = false;
}

/**
 * 本文の高速・決定的フィンガープリント（長さ + 二重 32bit FNV-1a ハッシュ）
 */
function computeTextFingerprint(text: string): string {
  const len = text.length;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < len; i++) {
    const c = text.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${len}:${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`;
}

function getFingerprintCached(state: FactoryWriteState, tabId: string, text: string): string {
  const cached = state.textRefCache.get(tabId);
  if (cached && cached.text === text) {
    return cached.fingerprint;
  }
  const fp = computeTextFingerprint(text);
  state.textRefCache.set(tabId, { text, fingerprint: fp });
  return fp;
}

function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number; message?: string };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014 ||
    (typeof e.message === 'string' && /quota/i.test(e.message))
  );
}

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
 * 読み出したセッションデータを安全に検証・正規化し、除外されたタブ一覧も返す
 */
export function sanitizePersistedSessionWithReport(raw: unknown): SanitizedSessionReport {
  const excludedTabs: ExcludedSessionTab[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { session: null, excludedTabs };
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.tabs) || obj.tabs.length === 0) {
    return { session: null, excludedTabs };
  }

  const tabs: PersistedTabState[] = [];
  let totalChars = 0;

  for (let i = 0; i < obj.tabs.length; i++) {
    const item = obj.tabs[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      excludedTabs.push({ id: '', title: '(不明)', reason: 'invalid_tab' });
      continue;
    }
    const t = item as Record<string, unknown>;
    const rawId = typeof t.id === 'string' ? t.id.trim() : '';
    const rawTitle = typeof t.title === 'string' ? (t.title || '(無題)').slice(0, 500) : '(無題)';

    if (!rawId || typeof t.title !== 'string' || typeof t.text !== 'string') {
      excludedTabs.push({ id: rawId.slice(0, 128), title: rawTitle, reason: 'invalid_tab' });
      continue;
    }

    if (tabs.length >= MAX_PERSISTED_TABS) {
      excludedTabs.push({ id: rawId.slice(0, 128), title: rawTitle, reason: 'max_tabs_exceeded' });
      continue;
    }

    if (totalChars + t.text.length > MAX_PERSISTED_TOTAL_CHARS) {
      excludedTabs.push({ id: rawId.slice(0, 128), title: rawTitle, reason: 'total_size_exceeded' });
      continue;
    }
    totalChars += t.text.length;

    const encoding: CharacterEncoding =
      typeof t.encoding === 'string' && VALID_ENCODINGS.has(t.encoding as CharacterEncoding)
        ? (t.encoding as CharacterEncoding)
        : 'UTF-8';
    const lineEnding: LineEnding =
      typeof t.lineEnding === 'string' && VALID_LINE_ENDINGS.has(t.lineEnding as LineEnding)
        ? (t.lineEnding as LineEnding)
        : 'CRLF';
    const hasBom = typeof t.hasBom === 'boolean' ? t.hasBom : undefined;

    const curRaw = t.cursor && typeof t.cursor === 'object' ? (t.cursor as Record<string, unknown>) : {};
    const line =
      typeof curRaw.line === 'number' && Number.isFinite(curRaw.line) && curRaw.line >= 0
        ? Math.floor(curRaw.line)
        : 0;
    const column =
      typeof curRaw.column === 'number' && Number.isFinite(curRaw.column) && curRaw.column >= 0
        ? Math.floor(curRaw.column)
        : 0;

    const bookmarks = Array.isArray(t.bookmarks)
      ? Array.from(
          new Set(
            t.bookmarks.filter(
              (b): b is number => typeof b === 'number' && Number.isInteger(b) && b >= 0
            )
          )
        ).sort((a, b) => a - b)
      : [];

    const persistedTab: PersistedTabState = {
      id: rawId.slice(0, 128),
      title: rawTitle,
      text: t.text,
      encoding,
      lineEnding,
      isModified: Boolean(t.isModified),
      cursor: { line, column },
      bookmarks,
      isReadOnly: Boolean(t.isReadOnly),
      typeSettingId: typeof t.typeSettingId === 'string' ? t.typeSettingId.slice(0, 128) : undefined,
      groupId:
        typeof t.groupId === 'number' && Number.isInteger(t.groupId) && t.groupId >= 1 && t.groupId <= 10_000
          ? t.groupId
          : 1,
      hasFileHandle: Boolean(t.hasFileHandle),
    };
    if (hasBom !== undefined) {
      persistedTab.hasBom = hasBom;
    }

    tabs.push(persistedTab);
  }

  if (tabs.length === 0) {
    return { session: null, excludedTabs };
  }

  const rawActiveId = typeof obj.activeTabId === 'string' ? obj.activeTabId : tabs[0].id;
  const activeTabId = tabs.some((t) => t.id === rawActiveId) ? rawActiveId : tabs[0].id;
  const splitMode =
    typeof obj.splitMode === 'string' &&
    VALID_SPLIT_MODES.has(obj.splitMode as 'none' | 'vertical' | 'horizontal' | 'quad')
      ? (obj.splitMode as 'none' | 'vertical' | 'horizontal' | 'quad')
      : 'none';
  const savedAt =
    typeof obj.savedAt === 'number' && Number.isFinite(obj.savedAt) ? obj.savedAt : Date.now();

  return {
    session: {
      key: LEGACY_SESSION_KEY,
      version: 1,
      savedAt,
      activeTabId,
      splitMode,
      tabs,
    },
    excludedTabs,
  };
}

/**
 * 読み出したセッションデータを安全に検証・正規化する
 */
export function sanitizePersistedSession(raw: unknown): PersistedWorkspaceSession | null {
  return sanitizePersistedSessionWithReport(raw).session;
}

export class SessionStore {
  /**
   * 現在の全編集タブ・作業状態を IndexedDB に保存する。
   * - 同時呼び出しは直列化・最新スナップショットへ重複排除される (P05)
   * - 未変更タブ本文は再書き込みせず、軽量メタデータのみ更新する (P05)
   * - 容量上限・タブ数上限で除外されたタブや割当超過を構造化して返却する (S11)
   */
  public static saveSession(
    payload: Omit<PersistedWorkspaceSession, 'key' | 'version' | 'savedAt'>,
    idbFactory?: IDBFactory
  ): Promise<SaveSessionResult> {
    const state = getFactoryState(idbFactory);

    return new Promise<SaveSessionResult>((resolve) => {
      if (state.inFlight) {
        // 実行中トランザクションがある場合は最新スナップショットに統合（コアレス）
        if (state.pending) {
          state.pending.payload = payload;
          state.pending.resolvers.push(resolve);
        } else {
          state.pending = { payload, resolvers: [resolve] };
        }
        return;
      }

      const runNext = (
        currentPayload: Omit<PersistedWorkspaceSession, 'key' | 'version' | 'savedAt'>,
        currentResolvers: Array<(res: SaveSessionResult) => void>
      ) => {
        state.inFlight = SessionStore.executeSaveOnce(currentPayload, state, idbFactory)
          .then((result) => {
            for (const r of currentResolvers) r(result);
          })
          .catch((err) => {
            const fallback: SaveSessionResult = {
              saved: false,
              excludedTabs: [],
              quotaExceeded: isQuotaExceededError(err),
            };
            for (const r of currentResolvers) r(fallback);
          })
          .finally(() => {
            if (state.pending) {
              const next = state.pending;
              state.pending = null;
              runNext(next.payload, next.resolvers);
            } else {
              state.inFlight = null;
            }
          });
      };

      runNext(payload, [resolve]);
    });
  }

  private static async executeSaveOnce(
    payload: Omit<PersistedWorkspaceSession, 'key' | 'version' | 'savedAt'>,
    state: FactoryWriteState,
    idbFactory?: IDBFactory
  ): Promise<SaveSessionResult> {
    const now = Date.now();
    const { session: sanitized, excludedTabs } = sanitizePersistedSessionWithReport({
      ...payload,
      key: LEGACY_SESSION_KEY,
      version: 1,
      savedAt: now,
    });

    if (!sanitized) {
      // 全タブが容量超過・無効の場合は既存の正常セッションを上書きしない (S11)
      return {
        saved: false,
        excludedTabs,
        quotaExceeded: false,
        wroteTabTexts: false,
        writtenTextCount: 0,
      };
    }

    const inputTabIds = new Set(
      Array.isArray(payload.tabs)
        ? payload.tabs.map((t) => (typeof t?.id === 'string' ? t.id.trim().slice(0, 128) : '')).filter(Boolean)
        : []
    );

    const metaTabs: PersistedTabMeta[] = [];
    const textsToWrite: PersistedTabTextRecord[] = [];
    const nextFingerprints = new Map<string, string>(state.persistedFingerprints);

    for (const tab of sanitized.tabs) {
      const fingerprint = getFingerprintCached(state, tab.id, tab.text);
      const { text, ...rest } = tab;
      metaTabs.push({
        ...rest,
        textFingerprint: fingerprint,
        textLength: text.length,
      });

      const prevFp = state.persistedFingerprints.get(tab.id);
      if (prevFp !== fingerprint) {
        textsToWrite.push({
          key: `${TAB_TEXT_KEY_PREFIX}${tab.id}`,
          tabId: tab.id,
          text,
          fingerprint,
          savedAt: now,
        });
        nextFingerprints.set(tab.id, fingerprint);
      }
    }

    // 実際に閉じられたタブのみ本文レコードを削除（容量超過で一時除外されたタブの過去正常本文は保護する）
    const closedTabIds: string[] = [];
    for (const oldTabId of state.persistedFingerprints.keys()) {
      if (!inputTabIds.has(oldTabId)) {
        closedTabIds.push(oldTabId);
        nextFingerprints.delete(oldTabId);
      }
    }

    const metaRecord: PersistedSessionMetaRecord = {
      key: SESSION_META_KEY,
      version: 2,
      savedAt: sanitized.savedAt,
      activeTabId: sanitized.activeTabId,
      splitMode: sanitized.splitMode,
      tabs: metaTabs,
    };

    let db: IDBDatabase | null = null;
    try {
      db = await openSessionDB(idbFactory);
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);

      const txDone = new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
      });

      for (const textRec of textsToWrite) {
        store.put(textRec);
      }
      store.put(metaRecord);
      for (const closedId of closedTabIds) {
        store.delete(`${TAB_TEXT_KEY_PREFIX}${closedId}`);
      }
      if (!state.legacyCleaned) {
        store.delete(LEGACY_SESSION_KEY);
      }

      await txDone;

      state.persistedFingerprints = nextFingerprints;
      for (const closedId of closedTabIds) {
        state.textRefCache.delete(closedId);
      }
      state.legacyCleaned = true;

      return {
        saved: true,
        excludedTabs,
        quotaExceeded: false,
        wroteTabTexts: textsToWrite.length > 0,
        writtenTextCount: textsToWrite.length,
      };
    } catch (e) {
      const quotaExceeded = isQuotaExceededError(e);
      console.warn('Failed to save workspace session to IndexedDB:', e);
      // 失敗時はキャッシュを無効化して次回再試行時に確実に書き込めるようにする
      resetFactoryCache(idbFactory);
      return {
        saved: false,
        excludedTabs,
        quotaExceeded,
        wroteTabTexts: false,
        writtenTextCount: 0,
      };
    } finally {
      db?.close();
    }
  }

  /**
   * IndexedDB から前回終了時の編集セッションを復元する（v2 分離形式 + 旧 v1 単一レコード後方互換）
   */
  public static async loadSession(idbFactory?: IDBFactory): Promise<PersistedWorkspaceSession | null> {
    const state = getFactoryState(idbFactory);
    let db: IDBDatabase | null = null;
    try {
      db = await openSessionDB(idbFactory);
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);

      const getRecord = (key: string) =>
        new Promise<unknown>((resolve, reject) => {
          const req = store.get(key);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });

      const rawMeta = await getRecord(SESSION_META_KEY);
      if (
        rawMeta &&
        typeof rawMeta === 'object' &&
        !Array.isArray(rawMeta) &&
        (rawMeta as PersistedSessionMetaRecord).version === 2 &&
        Array.isArray((rawMeta as PersistedSessionMetaRecord).tabs)
      ) {
        const meta = rawMeta as PersistedSessionMetaRecord;
        const textRecords = await Promise.all(
          meta.tabs.map((t) => getRecord(`${TAB_TEXT_KEY_PREFIX}${t.id}`))
        );

        const reconstructedTabs: PersistedTabState[] = [];
        const loadedFingerprints = new Map<string, string>();
        const loadedRefCache = new Map<string, { text: string; fingerprint: string }>();

        for (let i = 0; i < meta.tabs.length; i++) {
          const tMeta = meta.tabs[i];
          const tRec = textRecords[i] as PersistedTabTextRecord | undefined;
          if (!tRec || typeof tRec.text !== 'string') continue;

          const { textFingerprint, textLength: _textLength, ...rest } = tMeta;
          reconstructedTabs.push({
            ...rest,
            text: tRec.text,
          });
          const fp = typeof tRec.fingerprint === 'string'
            ? tRec.fingerprint
            : typeof textFingerprint === 'string'
              ? textFingerprint
              : computeTextFingerprint(tRec.text);
          loadedFingerprints.set(tMeta.id, fp);
          loadedRefCache.set(tMeta.id, { text: tRec.text, fingerprint: fp });
        }

        const sanitized = sanitizePersistedSession({
          key: LEGACY_SESSION_KEY,
          version: 1,
          savedAt: meta.savedAt,
          activeTabId: meta.activeTabId,
          splitMode: meta.splitMode,
          tabs: reconstructedTabs,
        });

        if (sanitized) {
          state.persistedFingerprints = loadedFingerprints;
          state.textRefCache = loadedRefCache;
          state.legacyCleaned = true;

          // S33: 孤立した tab_text:* キーを gc する（現在の live タブは保持）
          if (typeof store.getAllKeys === 'function') {
            try {
              const liveKeys = new Set(sanitized.tabs.map((t) => `${TAB_TEXT_KEY_PREFIX}${t.id}`));
              const allKeys = await new Promise<IDBValidKey[]>((resolve, reject) => {
                const req = store.getAllKeys();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => reject(req.error);
              });
              const orphanKeys = allKeys.filter(
                (k): k is string =>
                  typeof k === 'string' &&
                  k.startsWith(TAB_TEXT_KEY_PREFIX) &&
                  !liveKeys.has(k)
              );
              if (orphanKeys.length > 0 && db) {
                const gcTx = db.transaction(STORE_NAME, 'readwrite');
                const gcStore = gcTx.objectStore(STORE_NAME);
                const gcDone = new Promise<void>((resolve, reject) => {
                  gcTx.oncomplete = () => resolve();
                  gcTx.onerror = () => reject(gcTx.error);
                  gcTx.onabort = () => reject(gcTx.error);
                });
                for (const key of orphanKeys) {
                  gcStore.delete(key);
                }
                await gcDone;
              }
            } catch {
              // GC failure should not prevent session load
            }
          }

          return sanitized;
        }
      }

      // 旧 v1 単一レコード形式への後方互換フォールバック
      const legacyResult = await getRecord(LEGACY_SESSION_KEY);
      return sanitizePersistedSession(legacyResult);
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
    const state = getFactoryState(idbFactory);
    const knownTabIds = Array.from(state.persistedFingerprints.keys());
    let db: IDBDatabase | null = null;
    try {
      db = await openSessionDB(idbFactory);
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);

      const txDone = new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
      });

      if (typeof store.clear === 'function') {
        store.clear();
      } else {
        store.delete(SESSION_META_KEY);
        store.delete(LEGACY_SESSION_KEY);
        for (const tabId of knownTabIds) {
          store.delete(`${TAB_TEXT_KEY_PREFIX}${tabId}`);
        }
      }

      await txDone;
    } catch {
      // ignore
    } finally {
      resetFactoryCache(idbFactory);
      db?.close();
    }
  }
}
