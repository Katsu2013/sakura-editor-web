import { describe, it, expect } from 'vitest';
import { FileHandleStore, buildTabHandleKey } from '../FileHandleStore';
import { SessionStore, type PersistedTabState } from '../../storage/SessionStore';

/**
 * テスト用軽量インメモリ IDBFactory モック（keyPath: 'key' / 'name' 両対応・getAllKeys 対応）
 */
function createMockIdbFactory(): IDBFactory {
  const stores = new Map<string, Map<string, unknown>>();
  const keyPaths = new Map<string, string>();

  const open = (dbName: string) => {
    const req: Record<string, any> = {};
    queueMicrotask(() => {
      const db = {
        objectStoreNames: {
          contains: (name: string) => stores.has(`${dbName}:${name}`),
        },
        createObjectStore: (name: string, opts?: { keyPath?: string }) => {
          const fullName = `${dbName}:${name}`;
          if (!stores.has(fullName)) stores.set(fullName, new Map());
          keyPaths.set(fullName, opts?.keyPath || 'key');
          return {};
        },
        transaction: (storeName: string) => {
          const fullName = `${dbName}:${storeName}`;
          const map = stores.get(fullName) || new Map<string, unknown>();
          stores.set(fullName, map);
          const kp = keyPaths.get(fullName) || 'name';
          const tx: Record<string, any> = {};
          const finish = () => queueMicrotask(() => tx.oncomplete?.());
          tx.objectStore = () => ({
            put: (value: any) => {
              map.set(value[kp], structuredClone(value));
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
            getAllKeys: () => {
              const keysReq: Record<string, any> = {};
              queueMicrotask(() => {
                keysReq.result = Array.from(map.keys());
                keysReq.onsuccess?.();
              });
              return keysReq;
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

describe('FileHandleStore & SessionStore tab-scoped handle isolation', () => {
  it('keeps distinct save handles for two same-named notes.txt files from different folders across reload', async () => {
    const mockIdb = createMockIdbFactory();
    const handleFolderA = { name: 'notes.txt', folder: '/dirA' };
    const handleFolderB = { name: 'notes.txt', folder: '/dirB' };

    // 最近使ったファイル用キー（ファイル名）は後から開いた方で上書きされる
    await FileHandleStore.saveHandle('notes.txt', handleFolderA, mockIdb);
    await FileHandleStore.saveTabHandle('tab-a', handleFolderA, mockIdb);

    await FileHandleStore.saveHandle('notes.txt', handleFolderB, mockIdb);
    await FileHandleStore.saveTabHandle('tab-b', handleFolderB, mockIdb);

    // 3つ目のタブはドラッグ＆ドロップ等で開いたためハンドルを持たない同名ファイル
    const tabs: PersistedTabState[] = [
      {
        id: 'tab-a',
        title: 'notes.txt',
        text: 'content A',
        encoding: 'UTF-8',
        lineEnding: 'CRLF',
        isModified: false,
        cursor: { line: 0, column: 0 },
        bookmarks: [],
        hasFileHandle: true,
      },
      {
        id: 'tab-b',
        title: 'notes.txt',
        text: 'content B',
        encoding: 'UTF-8',
        lineEnding: 'CRLF',
        isModified: false,
        cursor: { line: 0, column: 0 },
        bookmarks: [],
        hasFileHandle: true,
      },
      {
        id: 'tab-c-dropped',
        title: 'notes.txt',
        text: 'dropped copy',
        encoding: 'UTF-8',
        lineEnding: 'CRLF',
        isModified: false,
        cursor: { line: 0, column: 0 },
        bookmarks: [],
        hasFileHandle: false,
      },
    ];

    await SessionStore.saveSession({ activeTabId: 'tab-a', splitMode: 'none', tabs }, mockIdb);
    const restored = await SessionStore.loadSession(mockIdb);
    expect(restored).not.toBeNull();

    // セッション復元ロジックと同様に hasFileHandle && getTabHandle(st.id) のみでハンドル復元
    const restoredHandles = new Map<string, any>();
    for (const st of restored!.tabs) {
      if (!st.hasFileHandle) continue;
      const h = await FileHandleStore.getTabHandle(st.id, mockIdb);
      if (h) restoredHandles.set(st.id, h);
    }

    expect(restoredHandles.get('tab-a')).toEqual(handleFolderA);
    expect(restoredHandles.get('tab-b')).toEqual(handleFolderB);
    expect(restoredHandles.has('tab-c-dropped')).toBe(false);
  });

  it('prunes closed tab handles without deleting live tab handles or recent-file name handles', async () => {
    const mockIdb = createMockIdbFactory();
    const recentHandle = { name: 'notes.txt', kind: 'recent' };
    const liveHandle = { name: 'notes.txt', kind: 'live' };
    const staleHandle = { name: 'old.txt', kind: 'stale' };

    await FileHandleStore.saveHandle('notes.txt', recentHandle, mockIdb);
    await FileHandleStore.saveTabHandle('tab-live', liveHandle, mockIdb);
    await FileHandleStore.saveTabHandle('tab-closed', staleHandle, mockIdb);

    await FileHandleStore.pruneTabHandles(['tab-live'], mockIdb);

    expect(await FileHandleStore.getHandle('notes.txt', mockIdb)).toEqual(recentHandle);
    expect(await FileHandleStore.getTabHandle('tab-live', mockIdb)).toEqual(liveHandle);
    expect(await FileHandleStore.getTabHandle('tab-closed', mockIdb)).toBeNull();
    expect(buildTabHandleKey('tab-live')).toBe('tab:tab-live');
  });
});
