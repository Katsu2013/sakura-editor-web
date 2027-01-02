import { beforeAll, describe, it, expect, beforeEach, vi } from 'vitest';
import { CharEncoding } from '../../encoding/CharEncoding';
import appSrc from '../../../App.tsx?raw';
import {
  AUTOSAVE_PREFIX,
  AUTOSAVE_V2_PREFIX,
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
  SAVE_AS_BACKUP_LIMITATION_MESSAGE,
  confirmSaveAsBackupBeforePicker,
  evaluateConfigFileSize,
  evaluateEditorFileSize,
} from '../FileLimits';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  let keyCalls = 0;
  let throwQuotaOnSet = false;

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
      keyCalls++;
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      if (throwQuotaOnSet) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return {
    store,
    getKeyCalls: () => keyCalls,
    resetKeyCalls: () => {
      keyCalls = 0;
    },
    setThrowQuotaOnSet: (flag: boolean) => {
      throwQuotaOnSet = flag;
    },
  };
}

describe('PlatformService storage retention & limits (S02 + S05 + P22)', () => {
  beforeAll(async () => {
    await CharEncoding.ensureLoaded();
  });
  let ls: ReturnType<typeof installMemoryLocalStorage>;

  beforeEach(() => {
    ls = installMemoryLocalStorage();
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

  it('keys autosaves by unique docId with encoding/lineEnding/hasBom and isolates same-filename tabs on clearAutoSave (S05)', () => {
    const baseTime = 1_700_000_000_000;

    // Two distinct tabs with the SAME fileName ('same.txt') in different folders
    expect(
      PlatformService.saveAutoSaveEntry({
        docId: 'tab-folder-a',
        fileName: 'same.txt',
        content: 'Folder A body\nline2',
        encoding: 'Shift_JIS',
        lineEnding: 'LF',
        hasBom: false,
        timestamp: baseTime + 1000,
      })
    ).toBe(true);

    expect(
      PlatformService.saveAutoSave('same.txt', 'Folder B body\r\nline2', {
        docId: 'tab-folder-b',
        encoding: 'UTF-16LE',
        lineEnding: 'CRLF',
        hasBom: false,
        now: baseTime + 2000,
      })
    ).toBe(true);

    // Also include a legacy filename-keyed entry
    localStorage.setItem(`${AUTOSAVE_PREFIX}old_legacy.txt`, 'legacy content');

    expect(ls.store.has(`${AUTOSAVE_V2_PREFIX}tab-folder-a`)).toBe(true);
    expect(ls.store.has(`${AUTOSAVE_V2_PREFIX}tab-folder-b`)).toBe(true);

    const listed = PlatformService.listAutoSaves(baseTime + 3000);
    expect(listed).toHaveLength(3);
    const tabA = listed.find((i) => i.docId === 'tab-folder-a');
    const tabB = listed.find((i) => i.docId === 'tab-folder-b');
    expect(tabA).toMatchObject({
      docId: 'tab-folder-a',
      fileName: 'same.txt',
      title: 'same.txt',
      content: 'Folder A body\nline2',
      encoding: 'Shift_JIS',
      lineEnding: 'LF',
      hasBom: false,
    });
    expect(tabB).toMatchObject({
      docId: 'tab-folder-b',
      fileName: 'same.txt',
      content: 'Folder B body\r\nline2',
      encoding: 'UTF-16LE',
      lineEnding: 'CRLF',
      hasBom: false,
    });

    // Clearing tab-folder-a must NOT delete tab-folder-b (even though both are 'same.txt')
    PlatformService.clearAutoSave('tab-folder-a');
    const afterClearA = PlatformService.listAutoSaves(baseTime + 4000);
    expect(afterClearA.find((i) => i.docId === 'tab-folder-a')).toBeUndefined();
    expect(afterClearA.find((i) => i.docId === 'tab-folder-b')).toBeDefined();

    // Clearing by legacy filename must NOT delete tab-folder-b either
    PlatformService.clearAutoSave('same.txt');
    const afterClearFilename = PlatformService.listAutoSaves(baseTime + 5000);
    expect(afterClearFilename.find((i) => i.docId === 'tab-folder-b')).toBeDefined();

    // Clearing legacy entry by its filename removes only that legacy entry
    PlatformService.clearAutoSave('old_legacy.txt');
    expect(PlatformService.listAutoSaves(baseTime + 6000)).toHaveLength(1);
  });

  it('saves original file bytes synchronously with docId metadata and detects failure reliably (S02)', () => {
    const baseTime = 1_700_000_000_000;
    // Shift_JIS "あいう\r\nA\nB\r" raw bytes
    const origBytes = new Uint8Array([0x82, 0xa0, 0x82, 0xa2, 0x82, 0xa4, 0x0d, 0x0a, 0x41, 0x0a, 0x42, 0x0d]);

    const ok = PlatformService.saveBackupBytes('doc-1', 'notes.txt', origBytes, {
      maxGenerations: 3,
      now: baseTime,
    });
    expect(ok).toBe(true);

    const backups = PlatformService.listBackups(baseTime + 1000, 3);
    expect(backups).toHaveLength(1);
    expect(backups[0].docId).toBe('doc-1');
    expect(backups[0].filename).toBe('notes.txt');
    expect(backups[0].isRawBytes).toBe(true);

    const restoredBytes = PlatformService.getBackupBytes(backups[0].key);
    expect(restoredBytes).toEqual(origBytes);
    expect(PlatformService.getBackupContent(backups[0].key)).toBe('あいう\r\nA\nB\r');

    // Same filename with a different docId is kept in a separate generation group
    const okOther = PlatformService.saveBackupBytes('doc-2', 'notes.txt', new Uint8Array([0x58]), {
      maxGenerations: 1,
      now: baseTime + 2000,
    });
    expect(okOther).toBe(true);
    expect(PlatformService.listBackups(baseTime + 3000, 1)).toHaveLength(2);

    // Quota failure returns false synchronously
    ls.setThrowQuotaOnSet(true);
    expect(PlatformService.saveBackupBytes('doc-3', 'fail.txt', new Uint8Array([1, 2, 3]))).toBe(false);
    ls.setThrowQuotaOnSet(false);

    // Oversized bytes return false synchronously
    const huge = new Uint8Array(MAX_STORAGE_ENTRY_CHARS);
    expect(PlatformService.saveBackupBytes('doc-4', 'huge.bin', huge)).toBe(false);
  });

  it('scans localStorage only once per saveBackup and computes formattedDate lazily (P22)', async () => {
    const baseTime = 1_700_000_000_000;
    const toLocaleSpy = vi.spyOn(Date.prototype, 'toLocaleString');

    // Seed 5 existing backups
    for (let i = 0; i < 5; i++) {
      await PlatformService.saveBackup(
        `seed_${i}.txt`,
        `data ${i}`,
        'fixed_ext',
        '.bak',
        '',
        5,
        baseTime + i * 1000
      );
    }

    // Saving & pruning must NEVER call toLocaleString()
    expect(toLocaleSpy).not.toHaveBeenCalled();

    // Measure localStorage.key() scan count on a single saveBackup (with 5 existing items)
    ls.resetKeyCalls();
    const existingCountBeforeSave = ls.store.size; // 5
    await PlatformService.saveBackup(
      'target.txt',
      'new content',
      'serial',
      '.bak',
      '',
      5,
      baseTime + 10_000
    );
    // Exactly 1 full pass over localStorage (5 key() calls, NOT 10 or 15!)
    expect(ls.getKeyCalls()).toBe(existingCountBeforeSave);
    expect(toLocaleSpy).not.toHaveBeenCalled();

    // Listing does NOT call toLocaleString() until formattedDate is actually accessed
    const items = PlatformService.listBackups(baseTime + 11_000, 5);
    expect(items.length).toBeGreaterThan(0);
    expect(toLocaleSpy).not.toHaveBeenCalled();

    // Accessing formattedDate computes it lazily and caches it
    const firstDate = items[0].formattedDate;
    expect(typeof firstDate).toBe('string');
    expect(firstDate.length).toBeGreaterThan(0);
    expect(toLocaleSpy).toHaveBeenCalledTimes(1);
    expect(items[0].formattedDate).toBe(firstDate);
    expect(toLocaleSpy).toHaveBeenCalledTimes(1);

    toLocaleSpy.mockRestore();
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

  it('prunes before saving and evicts oldest autosave entry on QuotaExceededError retry (S33)', () => {
    const baseTime = 1_700_000_000_000;
    PlatformService.saveAutoSaveEntry({
      docId: 'oldest',
      fileName: 'old.txt',
      content: 'old data',
      timestamp: baseTime,
    });
    PlatformService.saveAutoSaveEntry({
      docId: 'newer',
      fileName: 'new.txt',
      content: 'new data',
      timestamp: baseTime + 1000,
    });

    const origSetItem = localStorage.setItem.bind(localStorage);
    let failedOnce = false;
    const setSpy = vi.spyOn(localStorage, 'setItem').mockImplementation((k, v) => {
      if (!failedOnce && k === `${AUTOSAVE_V2_PREFIX}target`) {
        failedOnce = true;
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      origSetItem(k, v);
    });

    const ok = PlatformService.saveAutoSaveEntry({
      docId: 'target',
      fileName: 'target.txt',
      content: 'fresh data',
      timestamp: baseTime + 2000,
    });
    expect(ok).toBe(true);
    expect(failedOnce).toBe(true);
    expect(ls.store.has(`${AUTOSAVE_V2_PREFIX}oldest`)).toBe(false);
    expect(ls.store.has(`${AUTOSAVE_V2_PREFIX}newer`)).toBe(true);
    expect(ls.store.has(`${AUTOSAVE_V2_PREFIX}target`)).toBe(true);

    setSpy.mockRestore();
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

  it('confirms save-as backup limitation BEFORE showSaveFilePicker only when backup is enabled', () => {
    const confirmMock = vi.fn(() => true);

    // Backup disabled -> no confirmation dialog
    expect(confirmSaveAsBackupBeforePicker(false, confirmMock)).toBe(true);
    expect(confirmMock).not.toHaveBeenCalled();

    // Backup enabled + OK -> proceeds to picker
    expect(confirmSaveAsBackupBeforePicker(true, confirmMock)).toBe(true);
    expect(confirmMock).toHaveBeenCalledTimes(1);
    expect(confirmMock).toHaveBeenCalledWith(SAVE_AS_BACKUP_LIMITATION_MESSAGE);

    // Backup enabled + Cancel -> aborts before opening picker
    const cancelMock = vi.fn(() => false);
    expect(confirmSaveAsBackupBeforePicker(true, cancelMock)).toBe(false);
    expect(cancelMock).toHaveBeenCalledTimes(1);

    // Static ordering check in App.tsx saveDocument:
    // ALL abortable steps (macro, EditorConfig, lossy check, encode, backup warning) MUST appear before showSaveFilePicker().
    const saveStart = appSrc.indexOf('const saveDocument = async (');
    expect(saveStart).toBeGreaterThan(-1);
    const saveBody = appSrc.slice(saveStart, saveStart + 10000);
    const safePipelineIdx = saveBody.indexOf('executeSafeSave(');
    const macroIdx = saveBody.indexOf('runSaveTimeMacros(');
    const editorConfigIdx = saveBody.indexOf('applyEditorConfigOnSave(');
    const lossyIdx = saveBody.indexOf('checkLosslessEncoding(');
    const encodeIdx = saveBody.indexOf('CharEncoding.encode(');
    const confirmIdx = saveBody.indexOf('confirmSaveAsBackupBeforePicker(');
    const pickerIdx = saveBody.indexOf('.showSaveFilePicker(');
    expect(safePipelineIdx).toBeGreaterThan(-1);
    expect(macroIdx).toBeGreaterThan(safePipelineIdx);
    expect(editorConfigIdx).toBeGreaterThan(macroIdx);
    expect(lossyIdx).toBeGreaterThan(editorConfigIdx);
    expect(encodeIdx).toBeGreaterThan(lossyIdx);
    expect(confirmIdx).toBeGreaterThan(encodeIdx);
    expect(pickerIdx).toBeGreaterThan(confirmIdx);
  });
});
