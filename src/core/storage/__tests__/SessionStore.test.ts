import { describe, it, expect } from 'vitest';
import {
  SessionStore,
  sanitizePersistedSession,
  MAX_PERSISTED_TABS,
  type PersistedTabState,
} from '../SessionStore';

/**
 * テスト用の軽量インメモリ IDBFactory モック
 */
function createMockIdbFactory(): IDBFactory {
  const stores = new Map<string, Map<string, unknown>>();

  const open = () => {
    const req: Record<string, any> = {};
    queueMicrotask(() => {
      const db = {
        objectStoreNames: {
          contains: (name: string) => stores.has(name),
        },
        createObjectStore: (name: string) => {
          if (!stores.has(name)) stores.set(name, new Map());
          return {};
        },
        transaction: (storeName: string) => {
          const map = stores.get(storeName) || new Map<string, unknown>();
          stores.set(storeName, map);
          const tx: Record<string, any> = {};
          const finish = () => queueMicrotask(() => tx.oncomplete?.());
          tx.objectStore = () => ({
            put: (value: any) => {
              map.set(value.key, structuredClone(value));
              finish();
            },
            get: (key: string) => {
              const getReq: Record<string, any> = {};
              queueMicrotask(() => {
                getReq.result = map.has(key) ? structuredClone(map.get(key)) : undefined;
                getReq.onsuccess?.();
              });
              return getReq;
            },
            delete: (key: string) => {
              map.delete(key);
              finish();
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

  return { open } as unknown as IDBFactory;
}

describe('SessionStore (IndexedDB workspace persistence)', () => {
  it('saves, restores, and clears multi-tab editing sessions preserving exact EOL, encoding, cursor, and bookmarks', async () => {
    const mockIdb = createMockIdbFactory();
    const tabs: PersistedTabState[] = [
      {
        id: 'tab-1',
        title: 'notes.md',
        text: '# Heading\r\nLine 2\r\n',
        encoding: 'UTF-8-BOM',
        lineEnding: 'CRLF',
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
        encoding: 'Shift_JIS',
        lineEnding: 'LF',
        isModified: false,
        cursor: { line: 2, column: 1 },
        bookmarks: [],
        typeSettingId: 'type-cpp',
      },
    ];

    const saved = await SessionStore.saveSession(
      { activeTabId: 'tab-2', splitMode: 'vertical', tabs },
      mockIdb
    );
    expect(saved).toBe(true);

    const restored = await SessionStore.loadSession(mockIdb);
    expect(restored).not.toBeNull();
    expect(restored!.activeTabId).toBe('tab-2');
    expect(restored!.splitMode).toBe('vertical');
    expect(restored!.tabs).toHaveLength(2);
    expect(restored!.tabs[0]).toMatchObject({
      id: 'tab-1',
      title: 'notes.md',
      text: '# Heading\r\nLine 2\r\n',
      encoding: 'UTF-8-BOM',
      lineEnding: 'CRLF',
      isModified: true,
      cursor: { line: 1, column: 4 },
      bookmarks: [0, 1],
      typeSettingId: 'type-md',
    });
    expect(restored!.tabs[1].lineEnding).toBe('LF');
    expect(restored!.tabs[1].encoding).toBe('Shift_JIS');

    await SessionStore.clearSession(mockIdb);
    expect(await SessionStore.loadSession(mockIdb)).toBeNull();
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
});
