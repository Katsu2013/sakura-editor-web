import { describe, it, expect } from 'vitest';
import {
  SessionStore,
  sanitizePersistedSession,
  MAX_PERSISTED_TABS,
  MAX_PERSISTED_TOTAL_CHARS,
  type PersistedTabState,
} from '../SessionStore';

interface MockIdbControls {
  factory: IDBFactory;
  puts: Array<{ key: string; value: unknown }>;
  deletes: string[];
  rawStore: Map<string, unknown>;
  setFailNextWriteWith: (err: Error | null) => void;
  setDelayMs: (ms: number) => void;
  getTxCount: () => number;
}

/**
 * テスト用の軽量インメモリ IDBFactory モック（put/delete 計測・QuotaExceeded 模擬・非同期遅延対応）
 */
function createMockIdbFactory(): MockIdbControls {
  const stores = new Map<string, Map<string, unknown>>();
  const puts: Array<{ key: string; value: unknown }> = [];
  const deletes: string[] = [];
  let failNextWrite: Error | null = null;
  let delayMs = 0;
  let txCount = 0;

  const ensureStore = (name: string) => {
    let map = stores.get(name);
    if (!map) {
      map = new Map<string, unknown>();
      stores.set(name, map);
    }
    return map;
  };

  const schedule = (fn: () => void) => {
    if (delayMs > 0) {
      setTimeout(fn, delayMs);
    } else {
      queueMicrotask(fn);
    }
  };

  const open = () => {
    const req: Record<string, any> = {};
    queueMicrotask(() => {
      const db = {
        objectStoreNames: {
          contains: (name: string) => stores.has(name),
        },
        createObjectStore: (name: string) => {
          ensureStore(name);
          return {};
        },
        transaction: (storeName: string, mode: string) => {
          const map = ensureStore(storeName);
          txCount++;
          const tx: Record<string, any> = {};
          const pendingOps: Array<() => void> = [];
          let committed = false;

          const scheduleCommit = () => {
            if (committed) return;
            committed = true;
            schedule(() => {
              if (mode === 'readwrite' && failNextWrite) {
                const err = failNextWrite;
                failNextWrite = null;
                tx.error = err;
                tx.onabort?.();
                return;
              }
              for (const op of pendingOps) op();
              tx.oncomplete?.();
            });
          };

          tx.objectStore = () => ({
            put: (value: any) => {
              const cloned = structuredClone(value);
              pendingOps.push(() => {
                puts.push({ key: cloned.key, value: cloned });
                map.set(cloned.key, cloned);
              });
              scheduleCommit();
            },
            get: (key: string) => {
              const getReq: Record<string, any> = {};
              queueMicrotask(() => {
                getReq.result = map.has(key) ? structuredClone(map.get(key)) : undefined;
                getReq.onsuccess?.();
              });
              return getReq;
            },
            getAllKeys: () => {
              const getKeysReq: Record<string, any> = {};
              queueMicrotask(() => {
                getKeysReq.result = Array.from(map.keys());
                getKeysReq.onsuccess?.();
              });
              return getKeysReq;
            },
            delete: (key: string) => {
              pendingOps.push(() => {
                deletes.push(key);
                map.delete(key);
              });
              scheduleCommit();
            },
            clear: () => {
              pendingOps.push(() => {
                map.clear();
              });
              scheduleCommit();
            },
          });
          return tx;
        },
        close: () => {},
      };
      req.result = db;
      req.onupgradeneeded?.();
      req.onsuccess?.();
    });
    return req as unknown as IDBOpenDBRequest;
  };

  return {
    factory: { open } as unknown as IDBFactory,
    puts,
    deletes,
    rawStore: ensureStore('workspace_sessions'),
    setFailNextWriteWith: (err) => {
      failNextWrite = err;
    },
    setDelayMs: (ms) => {
      delayMs = ms;
    },
    getTxCount: () => txCount,
  };
}

describe('SessionStore (IndexedDB workspace persistence: P05 + S10 + S11)', () => {
  it('saves, restores, and clears multi-tab editing sessions preserving EOL, encoding, hasBom, cursor, and bookmarks (S10)', async () => {
    const mock = createMockIdbFactory();
    const tabs: PersistedTabState[] = [
      {
        id: 'tab-1',
        title: 'notes.md',
        text: '# Heading\r\nLine 2\r\n',
        encoding: 'UTF-16LE',
        lineEnding: 'CRLF',
        hasBom: false,
        isModified: true,
        cursor: { line: 1, column: 4 },
        bookmarks: [0, 1],
        isReadOnly: false,
        typeSettingId: 'type-md',
      },
      {
        id: 'tab-2',
        title: 'main.cpp',
        text: 'int main() {\n  return 0;\n}\n',
        encoding: 'UTF-16BE',
        lineEnding: 'LF',
        hasBom: true,
        isModified: false,
        cursor: { line: 2, column: 1 },
        bookmarks: [],
        typeSettingId: 'type-cpp',
      },
    ];

    const saveRes = await SessionStore.saveSession(
      { activeTabId: 'tab-2', splitMode: 'vertical', tabs },
      mock.factory
    );
    expect(saveRes.saved).toBe(true);
    expect(saveRes.excludedTabs).toEqual([]);
    expect(saveRes.wroteTabTexts).toBe(true);
    expect(saveRes.writtenTextCount).toBe(2);

    const restored = await SessionStore.loadSession(mock.factory);
    expect(restored).not.toBeNull();
    expect(restored!.activeTabId).toBe('tab-2');
    expect(restored!.splitMode).toBe('vertical');
    expect(restored!.tabs).toHaveLength(2);
    expect(restored!.tabs[0]).toMatchObject({
      id: 'tab-1',
      title: 'notes.md',
      text: '# Heading\r\nLine 2\r\n',
      encoding: 'UTF-16LE',
      lineEnding: 'CRLF',
      hasBom: false,
      isModified: true,
      cursor: { line: 1, column: 4 },
      bookmarks: [0, 1],
      typeSettingId: 'type-md',
    });
    expect(restored!.tabs[1].hasBom).toBe(true);
    expect(restored!.tabs[1].lineEnding).toBe('LF');
    expect(restored!.tabs[1].encoding).toBe('UTF-16BE');

    await SessionStore.clearSession(mock.factory);
    expect(await SessionStore.loadSession(mock.factory)).toBeNull();
  });

  it('separates metadata from tab text payloads so cursor-only and active-tab-only saves do NOT rewrite unchanged 1MB bodies (P05)', async () => {
    const mock = createMockIdbFactory();
    const bigBody = 'A'.repeat(1_000_000);
    const tabs: PersistedTabState[] = [
      {
        id: 'tab-big',
        title: 'huge.txt',
        text: bigBody,
        encoding: 'UTF-8',
        lineEnding: 'LF',
        isModified: true,
        cursor: { line: 0, column: 0 },
        bookmarks: [],
      },
      {
        id: 'tab-small',
        title: 'small.txt',
        text: 'hello',
        encoding: 'UTF-8',
        lineEnding: 'CRLF',
        isModified: false,
        cursor: { line: 0, column: 0 },
        bookmarks: [],
      },
    ];

    const first = await SessionStore.saveSession(
      { activeTabId: 'tab-big', splitMode: 'none', tabs },
      mock.factory
    );
    expect(first.saved).toBe(true);
    expect(first.writtenTextCount).toBe(2);

    const putsBeforeCursorMove = mock.puts.length;

    // Move cursor and switch activeTabId WITHOUT editing text
    const movedTabs = tabs.map((t) =>
      t.id === 'tab-big' ? { ...t, cursor: { line: 0, column: 500 } } : t
    );
    const second = await SessionStore.saveSession(
      { activeTabId: 'tab-small', splitMode: 'none', tabs: movedTabs },
      mock.factory
    );
    expect(second.saved).toBe(true);
    expect(second.wroteTabTexts).toBe(false);
    expect(second.writtenTextCount).toBe(0);

    const newPuts = mock.puts.slice(putsBeforeCursorMove);
    // Only lightweight session_meta was written — zero tab_text:* writes!
    expect(newPuts).toHaveLength(1);
    expect(newPuts[0].key).toBe('session_meta');

    // Editing only tab-small writes ONLY tab-small's text, not tab-big's 1MB body
    const putsBeforeSmallEdit = mock.puts.length;
    const editedTabs = movedTabs.map((t) =>
      t.id === 'tab-small' ? { ...t, text: 'hello world' } : t
    );
    const third = await SessionStore.saveSession(
      { activeTabId: 'tab-small', splitMode: 'none', tabs: editedTabs },
      mock.factory
    );
    expect(third.saved).toBe(true);
    expect(third.writtenTextCount).toBe(1);
    const editPuts = mock.puts.slice(putsBeforeSmallEdit).map((p) => p.key);
    expect(editPuts).toEqual(['tab_text:tab-small', 'session_meta']);

    const restored = await SessionStore.loadSession(mock.factory);
    expect(restored!.tabs[0].cursor).toEqual({ line: 0, column: 500 });
    expect(restored!.tabs[0].text.length).toBe(1_000_000);
    expect(restored!.tabs[1].text).toBe('hello world');
  });

  it('serializes and coalesces concurrent saveSession calls (P05)', async () => {
    const mock = createMockIdbFactory();
    mock.setDelayMs(10);

    const mkPayload = (col: number) => ({
      activeTabId: 't1',
      splitMode: 'none' as const,
      tabs: [
        {
          id: 't1',
          title: 'a.txt',
          text: 'content',
          encoding: 'UTF-8' as const,
          lineEnding: 'CRLF' as const,
          isModified: true,
          cursor: { line: 0, column: col },
          bookmarks: [],
        },
      ],
    });

    const [r1, r2, r3, r4] = await Promise.all([
      SessionStore.saveSession(mkPayload(1), mock.factory),
      SessionStore.saveSession(mkPayload(2), mock.factory),
      SessionStore.saveSession(mkPayload(3), mock.factory),
      SessionStore.saveSession(mkPayload(4), mock.factory),
    ]);

    expect(r1.saved && r2.saved && r3.saved && r4.saved).toBe(true);
    // 1st ran immediately, 2nd/3rd/4th coalesced into 1 follow-up write -> 2 transactions total
    expect(mock.getTxCount()).toBe(2);

    mock.setDelayMs(0);
    const restored = await SessionStore.loadSession(mock.factory);
    expect(restored!.tabs[0].cursor.column).toBe(4);
  });

  it('reads legacy v1 single-record sessions seamlessly for backward compatibility (P05)', async () => {
    const mock = createMockIdbFactory();
    mock.rawStore.set('current_session', {
      key: 'current_session',
      version: 1,
      savedAt: 1_700_000_000_000,
      activeTabId: 'legacy-1',
      splitMode: 'horizontal',
      tabs: [
        {
          id: 'legacy-1',
          title: 'old.txt',
          text: 'legacy body',
          encoding: 'Shift_JIS',
          lineEnding: 'CRLF',
          isModified: true,
          cursor: { line: 0, column: 3 },
          bookmarks: [0],
        },
      ],
    });

    const restored = await SessionStore.loadSession(mock.factory);
    expect(restored).not.toBeNull();
    expect(restored!.activeTabId).toBe('legacy-1');
    expect(restored!.tabs[0].text).toBe('legacy body');
    expect(restored!.tabs[0].encoding).toBe('Shift_JIS');
  });

  it('reports excludedTabs when exceeding total char limit or tab limit and reports quotaExceeded without corrupting saved state (S11)', async () => {
    const mock = createMockIdbFactory();
    const chunkLen = Math.floor(MAX_PERSISTED_TOTAL_CHARS * 0.4); // 40% each -> 3rd tab exceeds 100%
    const makeTab = (id: string, title: string, len: number): PersistedTabState => ({
      id,
      title,
      text: 'x'.repeat(len),
      encoding: 'UTF-8',
      lineEnding: 'LF',
      isModified: true,
      cursor: { line: 0, column: 0 },
      bookmarks: [],
    });

    // Save initial valid small version of tab-3 first
    await SessionStore.saveSession(
      { activeTabId: 'tab-3', splitMode: 'none', tabs: [makeTab('tab-3', 'third.txt', 10)] },
      mock.factory
    );

    // Now save 3 large tabs where tab-3 pushes over MAX_PERSISTED_TOTAL_CHARS
    const res = await SessionStore.saveSession(
      {
        activeTabId: 'tab-3',
        splitMode: 'none',
        tabs: [
          makeTab('tab-1', 'first.txt', chunkLen),
          makeTab('tab-2', 'second.txt', chunkLen),
          makeTab('tab-3', 'third.txt', chunkLen),
        ],
      },
      mock.factory
    );

    expect(res.saved).toBe(true);
    expect(res.excludedTabs).toEqual([
      { id: 'tab-3', title: 'third.txt', reason: 'total_size_exceeded' },
    ]);
    // Previously saved valid text record for tab-3 is NOT deleted
    expect(mock.rawStore.has('tab_text:tab-3')).toBe(true);

    // Simulate IndexedDB QuotaExceededError
    const quotaErr = new Error('Storage quota exceeded');
    quotaErr.name = 'QuotaExceededError';
    mock.setFailNextWriteWith(quotaErr);

    const quotaRes = await SessionStore.saveSession(
      { activeTabId: 'tab-1', splitMode: 'none', tabs: [makeTab('tab-1', 'first.txt', 20)] },
      mock.factory
    );
    expect(quotaRes.saved).toBe(false);
    expect(quotaRes.quotaExceeded).toBe(true);
  });

  it('sanitizes malformed session payloads and enforces tab count bounds safely', () => {
    expect(sanitizePersistedSession(null)).toBeNull();
    expect(sanitizePersistedSession({ tabs: [] })).toBeNull();

    const oversizedTabs = Array.from({ length: MAX_PERSISTED_TABS + 5 }, (_, i) => ({
      id: `t-${i}`,
      title: `file-${i}.txt`,
      text: `body ${i}`,
      encoding: 'INVALID_ENC',
      lineEnding: 'INVALID_EOL',
      isModified: true,
      cursor: { line: -5, column: NaN },
      bookmarks: [3, -1, 1, 3],
    }));

    const cleaned = sanitizePersistedSession({
      activeTabId: 'non-existent',
      splitMode: 'invalid',
      tabs: oversizedTabs,
    });
    expect(cleaned).not.toBeNull();
    expect(cleaned!.tabs).toHaveLength(MAX_PERSISTED_TABS);
    expect(cleaned!.activeTabId).toBe('t-0');
    expect(cleaned!.splitMode).toBe('none');
    expect(cleaned!.tabs[0].encoding).toBe('UTF-8');
    expect(cleaned!.tabs[0].lineEnding).toBe('CRLF');
    expect(cleaned!.tabs[0].cursor).toEqual({ line: 0, column: 0 });
    expect(cleaned!.tabs[0].bookmarks).toEqual([1, 3]);
  });

  it('garbage-collects orphaned tab_text:* keys on loadSession while preserving live tabs (S33)', async () => {
    const mock = createMockIdbFactory();
    await SessionStore.saveSession(
      {
        activeTabId: 'live-1',
        splitMode: 'none',
        tabs: [
          {
            id: 'live-1',
            title: 'live.txt',
            text: 'still alive',
            encoding: 'UTF-8',
            lineEnding: 'CRLF',
            isModified: true,
            cursor: { line: 0, column: 0 },
            bookmarks: [],
          },
        ],
      },
      mock.factory
    );

    mock.rawStore.set('tab_text:orphan-1', {
      key: 'tab_text:orphan-1',
      tabId: 'orphan-1',
      text: 'stale orphan',
      fingerprint: 'x',
      savedAt: Date.now(),
    });
    expect(mock.rawStore.has('tab_text:orphan-1')).toBe(true);

    const loaded = await SessionStore.loadSession(mock.factory);
    expect(loaded).not.toBeNull();
    expect(loaded!.tabs.map((t) => t.id)).toEqual(['live-1']);
    expect(mock.rawStore.has('tab_text:live-1')).toBe(true);
    expect(mock.rawStore.has('tab_text:orphan-1')).toBe(false);
  });

  it('persists valid groupId and safely falls back to 1 on corrupted values', () => {
    const sanitized = sanitizePersistedSession({
      activeTabId: 't1',
      splitMode: 'none',
      tabs: [
        { id: 't1', title: 'a.txt', text: 'a', encoding: 'UTF-8', lineEnding: 'LF', isModified: false, cursor: { line: 0, column: 0 }, bookmarks: [], groupId: 2 },
        { id: 't2', title: 'b.txt', text: 'b', encoding: 'UTF-8', lineEnding: 'LF', isModified: false, cursor: { line: 0, column: 0 }, bookmarks: [], groupId: 0 },
        { id: 't3', title: 'c.txt', text: 'c', encoding: 'UTF-8', lineEnding: 'LF', isModified: false, cursor: { line: 0, column: 0 }, bookmarks: [], groupId: -5 },
        { id: 't4', title: 'd.txt', text: 'd', encoding: 'UTF-8', lineEnding: 'LF', isModified: false, cursor: { line: 0, column: 0 }, bookmarks: [], groupId: 'bad' },
        { id: 't5', title: 'e.txt', text: 'e', encoding: 'UTF-8', lineEnding: 'LF', isModified: false, cursor: { line: 0, column: 0 }, bookmarks: [], groupId: 1.5 },
        { id: 't6', title: 'f.txt', text: 'f', encoding: 'UTF-8', lineEnding: 'LF', isModified: false, cursor: { line: 0, column: 0 }, bookmarks: [], groupId: 99_999 },
        { id: 't7', title: 'g.txt', text: 'g', encoding: 'UTF-8', lineEnding: 'LF', isModified: false, cursor: { line: 0, column: 0 }, bookmarks: [] },
      ],
    });
    expect(sanitized).not.toBeNull();
    expect(sanitized!.tabs.map((t) => t.groupId)).toEqual([2, 1, 1, 1, 1, 1, 1]);
  });
});
