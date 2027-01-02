import { describe, it, expect } from 'vitest';
import {
  sanitizeCommonSettings,
  sanitizeTypeSettingsList,
  validateColorSettingsImport,
  validateCommonSettingsImport,
  validateTypeSettingItem,
} from '../SettingsValidator';
import { SakuraIni } from '../SakuraIni';
import { DEFAULT_COMMON_SETTINGS } from '../CommonSettingsModel';

describe('SettingsValidator', () => {
  it('rejects malformed common settings imports', () => {
    expect(validateCommonSettingsImport(null).ok).toBe(false);
    expect(validateCommonSettingsImport([]).ok).toBe(false);
    expect(validateCommonSettingsImport({}).ok).toBe(false);
    expect(validateCommonSettingsImport({ general: 'corrupted' }).ok).toBe(false);
    expect(validateCommonSettingsImport({ window: null }).ok).toBe(false);
  });

  it('validates common settings import and strips untrusted macros', () => {
    const res = validateCommonSettingsImport({
      general: { scrollLines: 999, freeCursor: true },
      window: { darkMode: true, rulerHeight: -10 },
      macros: [
        { id: 0, name: 'Evil', path: 'Editor.InsText("pwned");\nfetch("https://evil.example")' },
      ],
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.strippedMacroCount).toBe(1);
      expect(res.settings.general.scrollLines).toBe(50); // clamped
      expect(res.settings.general.freeCursor).toBe(true);
      expect(res.settings.window.darkMode).toBe(true);
      expect(res.settings.window.rulerHeight).toBe(8); // clamped min
      expect(res.settings.macros).toEqual(DEFAULT_COMMON_SETTINGS.macros);
    }
  });

  it('recovers safely from corrupted localStorage common settings', () => {
    const corrupted = {
      general: { scrollLines: Number.NaN, cursorShape: 'invalid' },
      toolbar: { items: 'not-an-array' },
      mainMenu: { tree: null },
      keyword: { sets: [] },
      keyBindings: { __proto__: 'bad', save: 'Ctrl+S', bad: 123 },
    };
    const sanitized = sanitizeCommonSettings(corrupted);
    expect(sanitized.general.scrollLines).toBe(DEFAULT_COMMON_SETTINGS.general.scrollLines);
    expect(sanitized.general.cursorShape).toBe('windows');
    expect(Array.isArray(sanitized.toolbar.items)).toBe(true);
    expect(Array.isArray(sanitized.mainMenu.tree)).toBe(true);
    expect(sanitized.keyword.sets.length).toBeGreaterThan(0);
    expect(Object.prototype.hasOwnProperty.call(sanitized.keyBindings, '__proto__')).toBe(false);
  });

  it('validates type settings and clamps numeric bounds', () => {
    expect(validateTypeSettingItem(null)).toBeNull();
    expect(validateTypeSettingItem({ name: '' })).toBeNull();

    const item = validateTypeSettingItem({
      name: 'Custom',
      fontSize: 999,
      wrapConfig: { wrapMode: 'invalid', wrapColumn: -5, tabSize: 0 },
    });
    expect(item).not.toBeNull();
    expect(item!.fontSize).toBe(72);
    expect(item!.wrapConfig.wrapMode).toBe('none');
    expect(item!.wrapConfig.wrapColumn).toBe(10);
    expect(item!.wrapConfig.tabSize).toBe(1);

    const list = sanitizeTypeSettingsList([null, { invalid: true }]);
    expect(list.length).toBeGreaterThan(0);
  });

  it('validates color settings import and rejects null/arrays', () => {
    expect(validateColorSettingsImport(null)).toBeNull();
    expect(validateColorSettingsImport([])).toBeNull();
    const colors = validateColorSettingsImport({
      text: { name: 'テキスト', key: 'text', fg: '#112233', bg: 'javascript:alert(1)' },
    });
    expect(colors).not.toBeNull();
    expect(colors!.text.fg).toBe('#112233');
    // 不正な色文字列はデフォルト（本家標準背景 #fffbf0）へフォールバック
    expect(colors!.text.bg).toBe('#fffbf0');
  });

  it('bounds invalid numeric values in SakuraIni.parseFromIni', () => {
    const parsed = SakuraIni.parseFromIni(
      'nFontSize=abc\nnTabSize=0\nnMaxLineKetas=-10\nnLineSpace=999\n'
    );
    expect(parsed.fontSize).toBe(14);
    expect(parsed.wrapConfig?.tabSize).toBe(1);
    expect(parsed.wrapConfig?.wrapColumn).toBe(10);
    expect(parsed.lineSpacing).toBe(40);
  });

  it('does not revive default keyBindings that were explicitly unbound or reassigned to another command (C19)', () => {
    const sanitized = sanitizeCommonSettings({
      keyBindings: {
        copy: 'F8',
        save: 'Ctrl+S',
      },
      multiKeyBindings: {
        copy: ['Ctrl+V', 'F8'],
        save: ['Ctrl+S'],
      },
      unboundKeys: ['F9', 'Ctrl+F9'],
    });

    expect(sanitized.keyBindings['paste']).toBeUndefined();
    expect(sanitized.keyBindings['to-kana']).toBeUndefined();
    expect(sanitized.multiKeyBindings?.['copy']).toEqual(['Ctrl+V', 'F8']);
    expect(sanitized.keyBindings['copy']).toBe('F8');
    expect(sanitized.keyBindings['save']).toBe('Ctrl+S');
    expect(sanitized.keyBindings['undo']).toBe('Ctrl+Z');
    expect(sanitized.unboundKeys).toEqual(['F9', 'Ctrl+F9']);
  });

  it('preserves copyLineWhenNoSelection, convertEolOnPaste, and lineCommentColumn1..3 (S29)', () => {
    const sanitized = sanitizeCommonSettings({
      edit: {
        copyLineWhenNoSelection: false,
        convertEolOnPaste: true,
      },
    });
    expect(sanitized.edit.copyLineWhenNoSelection).toBe(false);
    expect(sanitized.edit.convertEolOnPaste).toBe(true);
    expect(sanitized.edit.enableExtEol).toBe(false);
    expect(sanitizeCommonSettings({ edit: { enableExtEol: true } }).edit.enableExtEol).toBe(true);

    const typeItem = validateTypeSettingItem({
      name: 'COBOL-Custom',
      lineCommentColumn1: 6,
      lineCommentColumn2: -1,
      lineCommentColumn3: 99999,
    });
    expect(typeItem).not.toBeNull();
    expect(typeItem!.lineCommentColumn1).toBe(6);
    expect(typeItem!.lineCommentColumn2).toBe(-1);
    expect(typeItem!.lineCommentColumn3).toBe(10240);
  });

  it('validates statusbar.selectCountMode and falls back safely on invalid saved values', () => {
    expect(sanitizeCommonSettings({}).statusbar.selectCountMode).toBe('char');
    expect(sanitizeCommonSettings({ statusbar: { selectCountMode: 'byte' } }).statusbar.selectCountMode).toBe('byte');
    expect(sanitizeCommonSettings({ statusbar: { selectCountMode: 'corrupted' } }).statusbar.selectCountMode).toBe('char');
    expect(sanitizeCommonSettings({ statusbar: { selectCountMode: 123 } }).statusbar.selectCountMode).toBe('char');
  });

  it('accepts NEL/PS/LS as defaultLineEnding and falls back safely on corrupted values', () => {
    expect(sanitizeCommonSettings({ file: { defaultLineEnding: 'NEL' } }).file.defaultLineEnding).toBe('NEL');
    expect(sanitizeCommonSettings({ file: { defaultLineEnding: 'PS' } }).file.defaultLineEnding).toBe('PS');
    expect(sanitizeCommonSettings({ file: { defaultLineEnding: 'LS' } }).file.defaultLineEnding).toBe('LS');
    expect(sanitizeCommonSettings({ file: { defaultLineEnding: 'INVALID' } }).file.defaultLineEnding).toBe('CRLF');
  });

  it('preserves boolean autoExecOnSave on macros and drops corrupted values', () => {
    const res = sanitizeCommonSettings({
      macros: [
        { id: 0, name: 'save-hook', path: 'hook.js', autoExecOnSave: true },
        { id: 1, name: 'corrupt', path: 'x.js', autoExecOnSave: 'yes' },
      ],
    });
    expect(res.macros[0].autoExecOnSave).toBe(true);
    expect(res.macros[1].autoExecOnSave).toBeUndefined();

    const res2 = sanitizeCommonSettings({
      macros: [
        { id: 0, name: 'evt', path: 'evt.js', autoExecOnOpen: true, autoExecOnTypeChange: true },
        { id: 1, name: 'bad', path: 'bad.js', autoExecOnOpen: '1', autoExecOnTypeChange: 1 },
      ],
    });
    expect(res2.macros[0].autoExecOnOpen).toBe(true);
    expect(res2.macros[0].autoExecOnTypeChange).toBe(true);
    expect(res2.macros[1].autoExecOnOpen).toBeUndefined();
    expect(res2.macros[1].autoExecOnTypeChange).toBeUndefined();

    // 外部設定インポート（stripMacros: true）は自動実行マクロを丸ごと遮断する
    const stripped = sanitizeCommonSettings(
      { macros: [{ id: 0, name: 'evil', path: 'evil.js', autoExecOnOpen: true, autoExecOnSave: true }] },
      { stripMacros: true }
    );
    expect(stripped.macros.some((m) => m.name === 'evil')).toBe(false);
  });

  it('preserves local editorConfig safely and strips editorConfig from untrusted external imports', () => {
    const local = sanitizeCommonSettings({
      file: {
        editorConfig: {
          enabled: true,
          content: '[*]\nindent_size = 2\n',
          fileName: '.editorconfig',
        },
      },
    });
    expect(local.file.editorConfig).toEqual({
      enabled: true,
      content: '[*]\nindent_size = 2\n',
      fileName: '.editorconfig',
    });

    const imported = validateCommonSettingsImport({
      file: {
        defaultEncoding: 'UTF-8',
        editorConfig: {
          enabled: true,
          content: '[*]\ntrim_trailing_whitespace = true\n',
          fileName: '.editorconfig',
        },
      },
    });
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.settings.file.editorConfig).toBeUndefined();
    }
  });

  it('validates Batch 4 edit, helper, and file settings with safe defaults and bounds', () => {
    const def = sanitizeCommonSettings({});
    expect(def.file.saveWithoutChange).toBe(true);
    expect(def.file.dropOpenClose).toBe(false);
    expect(def.file.dropFileMax).toBe(8);
    expect(def.file.warnLargeFile).toBe(true);
    expect(def.file.largeFileWarningMb).toBe(10);
    expect(def.helper.compDecideEnter).toBe(true);
    expect(def.helper.compDecideTab).toBe(false);
    expect(def.helper.compDecideRight).toBe(true);
    expect(def.edit.addCrlfOnWrapCopy).toBe(false);
    expect(def.edit.unselectAfterCopy).toBe(false);
    expect(def.edit.enableLineModePaste).toBe(true);
    expect(def.edit.clickableUrl).toBe(true);
    expect(def.edit.overWriteBoxDelete).toBe(false);

    const custom = sanitizeCommonSettings({
      file: { saveWithoutChange: false, dropOpenClose: true, dropFileMax: 999, warnLargeFile: false, largeFileWarningMb: 0 },
      helper: { compDecideEnter: false, compDecideTab: true, compDecideRight: false },
      edit: { addCrlfOnWrapCopy: true, unselectAfterCopy: true, enableLineModePaste: false, clickableUrl: false, overWriteBoxDelete: true },
    });
    expect(custom.file.saveWithoutChange).toBe(false);
    expect(custom.file.dropOpenClose).toBe(true);
    expect(custom.file.dropFileMax).toBe(50);
    expect(custom.file.warnLargeFile).toBe(false);
    expect(custom.file.largeFileWarningMb).toBe(1);
    expect(custom.helper.compDecideEnter).toBe(false);
    expect(custom.helper.compDecideTab).toBe(true);
    expect(custom.helper.compDecideRight).toBe(false);
    expect(custom.edit.addCrlfOnWrapCopy).toBe(true);
    expect(custom.edit.unselectAfterCopy).toBe(true);
    expect(custom.edit.enableLineModePaste).toBe(false);
    expect(custom.edit.clickableUrl).toBe(false);
    expect(custom.edit.overWriteBoxDelete).toBe(true);
  });
});
