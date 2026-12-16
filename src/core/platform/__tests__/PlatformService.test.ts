import { describe, it, expect, beforeEach } from 'vitest';
import {
  AUTOSAVE_PREFIX,
  AUTOSAVE_TTL_MS,
  BACKUP_TTL_MS,
  MAX_AUTOSAVE_ENTRIES,
  MAX_STORAGE_ENTRY_CHARS,
  PlatformService,
} from '../PlatformService';
import {
  MAX_CONFIG_FILE_SIZE_BYTES,
  MAX_EDITOR_FILE_SIZE_BYTES,
  WARN_EDITOR_FILE_SIZE_BYTES,
  evaluateConfigFileSize,
  evaluateEditorFileSize,
} from '../FileLimits';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return store;
}

describe('PlatformService storage retention & limits', () => {
  beforeEach(() => {
    installMemoryLocalStorage();
  });

  it('expires autosaves past TTL, caps total entries, and rejects oversized content', () => {
    const baseTime = 1_700_000_000_000;

    // 期限切れエントリは listAutoSaves で自動削除される
    PlatformService.saveAutoSave('old.txt', 'old content', baseTime);
    expect(PlatformService.listAutoSaves(baseTime + AUTOSAVE_TTL_MS + 1000)).toHaveLength(0);

    // 上限超過エントリは拒否される
    expect(
      PlatformService.saveAutoSave('huge.txt', 'x'.repeat(MAX_STORAGE_ENTRY_CHARS + 1), baseTime)
    ).toBe(false);

    // 最大件数上限が守られる
    for (let i = 0; i < MAX_AUTOSAVE_ENTRIES + 4; i++) {
      PlatformService.saveAutoSave(`file_${i}.txt`, `content ${i}`, baseTime + i * 1000);
    }
    const list = PlatformService.listAutoSaves(baseTime + 20_000);
    expect(list).toHaveLength(MAX_AUTOSAVE_ENTRIES);
    expect(list[0].title).toBe(`file_${MAX_AUTOSAVE_ENTRIES + 3}.txt`);
  });

  it('migrates legacy plain-string autosave entries so 7-day TTL expires them', () => {
    const baseTime = 1_700_000_000_000;
    localStorage.setItem(`${AUTOSAVE_PREFIX}legacy.txt`, 'plain legacy text');

    // 初回読み取りでタイムスタンプ付き新形式へ移行される
    const items = PlatformService.listAutoSaves(baseTime);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('legacy.txt');
    expect(items[0].text).toBe('plain legacy text');

    // 7日経過後は自動削除される
    const afterExpiry = PlatformService.listAutoSaves(baseTime + AUTOSAVE_TTL_MS + 1000);
    expect(afterExpiry).toHaveLength(0);
  });

  it('enforces configured backup generations consistently without cross-file collision and respects TTL', async () => {
    const baseTime = 1_700_000_000_000;

    // 8世代設定で8件保存
    for (let i = 0; i < 8; i++) {
      await PlatformService.saveBackup(
        'memo.txt',
        `gen ${i}`,
        'fixed_ext',
        '.bak',
        '',
        8,
        baseTime + i * 1000
      );
    }

    // 起動時や一覧取得時にユーザー設定 (8世代) が5世代へ勝手に切り詰められないこと
    PlatformService.pruneBackups(baseTime + 10_000, 8);
    expect(PlatformService.listBackups(baseTime + 10_000, 8)).toHaveLength(8);
    // 引数省略時も勝手に5世代へ切り詰めない
    PlatformService.pruneBackups(baseTime + 10_000);
    expect(PlatformService.listBackups(baseTime + 10_000)).toHaveLength(8);

    // 前方一致する別ファイル (a.txt と a.txt2) が同一グループ扱いされないこと
    PlatformService.clearAllBackups();
    await PlatformService.saveBackup('a.txt', 'a1', 'fixed_ext', '.bak', '', 1, baseTime + 1000);
    await PlatformService.saveBackup('a.txt2', 'a2', 'fixed_ext', '.bak', '', 1, baseTime + 2000);
    expect(PlatformService.listBackups(baseTime + 3000, 1)).toHaveLength(2);

    // 30日超経過で期限切れ自動削除
    const afterExpiry = PlatformService.listBackups(baseTime + BACKUP_TTL_MS + 100_000, 8);
    expect(afterExpiry).toHaveLength(0);
  });
});

describe('FileLimits', () => {
  it('enforces editor and config file size thresholds', () => {
    expect(evaluateEditorFileSize({ name: 'small.txt', size: 1024 })).toEqual({
      allowed: true,
      needsConfirmation: false,
    });

    const warn = evaluateEditorFileSize({
      name: 'medium.log',
      size: WARN_EDITOR_FILE_SIZE_BYTES + 1,
    });
    expect(warn.allowed).toBe(true);
    expect(warn.needsConfirmation).toBe(true);

    const tooBig = evaluateEditorFileSize({
      name: 'huge.bin',
      size: MAX_EDITOR_FILE_SIZE_BYTES + 1,
    });
    expect(tooBig.allowed).toBe(false);

    expect(
      evaluateConfigFileSize({ name: 'ok.json', size: MAX_CONFIG_FILE_SIZE_BYTES }).allowed
    ).toBe(true);
    expect(
      evaluateConfigFileSize({ name: 'bad.json', size: MAX_CONFIG_FILE_SIZE_BYTES + 1 }).allowed
    ).toBe(false);
  });
});
