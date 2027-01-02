import {
  DEFAULT_COMMON_SETTINGS,
  DEFAULT_MAIN_MENU_TREE,
  DEFAULT_TOOLBAR_ITEMS,
  type CommonSettingsModel,
  type MacroRegistration,
  type MenuItemNode,
  type ToolbarItemConfig,
} from './CommonSettingsModel';
import {
  DEFAULT_TYPE_SETTINGS,
  INITIAL_COLOR_SETTINGS,
  type ColorItemSetting,
  type CommentStyleSetting,
  type RegexKeywordEntry,
  type TypeSettingItem,
} from './TypeSettingsModel';
import { classicSakuraTheme, type EditorTheme } from '../../renderer/CanvasRenderer';
import { VALID_LINE_ENDINGS, type CharacterEncoding } from '../buffer/types';
import { normalizeShortcutCombo } from './SakuraFunctionCodes';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function asBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function asString(val: unknown, fallback: string, maxLen = 2000): string {
  if (typeof val !== 'string') return fallback;
  return val.length <= maxLen ? val : val.slice(0, maxLen);
}

function asNumber(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function asEnum<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  return typeof val === 'string' && (allowed as readonly string[]).includes(val) ? (val as T) : fallback;
}

const VALID_ENCODINGS: readonly CharacterEncoding[] = [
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
];

function sanitizeMenuNodes(raw: unknown, depth = 0): MenuItemNode[] | null {
  if (!Array.isArray(raw) || depth > 5) return null;
  const out: MenuItemNode[] = [];
  for (const item of raw.slice(0, 200)) {
    if (!isPlainObject(item)) continue;
    if (typeof item.id !== 'string' || typeof item.label !== 'string') continue;
    const node: MenuItemNode = {
      id: asString(item.id, '', 100),
      label: asString(item.label, '', 200),
    };
    if (typeof item.isSeparator === 'boolean') node.isSeparator = item.isSeparator;
    if (Array.isArray(item.children)) {
      const children = sanitizeMenuNodes(item.children, depth + 1);
      if (children) node.children = children;
    }
    out.push(node);
  }
  return out.length > 0 ? out : null;
}

function sanitizeToolbarItems(raw: unknown): ToolbarItemConfig[] | null {
  if (!Array.isArray(raw)) return null;
  const out: ToolbarItemConfig[] = [];
  for (const item of raw.slice(0, 200)) {
    if (!isPlainObject(item)) continue;
    if (typeof item.id !== 'string' || typeof item.name !== 'string') continue;
    const entry: ToolbarItemConfig = {
      id: asString(item.id, '', 100),
      name: asString(item.name, '', 200),
    };
    if (typeof item.isSeparator === 'boolean') entry.isSeparator = item.isSeparator;
    if (typeof item.isWrap === 'boolean') entry.isWrap = item.isWrap;
    out.push(entry);
  }
  return out.length > 0 ? out : null;
}

function sanitizeKeyBindings(
  raw: unknown,
  multiKeyBindings?: Record<string, string[]>,
  unboundKeys?: string[]
): Record<string, string> {
  if (!isPlainObject(raw)) {
    return { ...DEFAULT_COMMON_SETTINGS.keyBindings };
  }

  const rawBindings: Record<string, string> = {};
  const explicitlyBoundShortcuts = new Set<string>();
  for (const [k, v] of Object.entries(raw)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    if (typeof v === 'string' && k.length <= 100 && v.length <= 100) {
      rawBindings[k] = v;
      const norm = normalizeShortcutCombo(v);
      if (norm) explicitlyBoundShortcuts.add(norm);
    }
  }
  if (multiKeyBindings) {
    for (const shortcuts of Object.values(multiKeyBindings)) {
      for (const sc of shortcuts) {
        const norm = normalizeShortcutCombo(sc);
        if (norm) explicitlyBoundShortcuts.add(norm);
      }
    }
  }

  const unboundSet = new Set<string>();
  if (unboundKeys) {
    for (const sc of unboundKeys) {
      const norm = normalizeShortcutCombo(sc);
      if (norm) unboundSet.add(norm);
    }
  }

  const result: Record<string, string> = {};
  // 既定キーのうち、明示解除済みまたは別コマンドへ再割当て済みのキーは復活させない
  for (const [k, v] of Object.entries(DEFAULT_COMMON_SETTINGS.keyBindings)) {
    if (k in rawBindings) continue;
    const norm = normalizeShortcutCombo(v);
    if (norm && (unboundSet.has(norm) || explicitlyBoundShortcuts.has(norm))) {
      continue;
    }
    result[k] = v;
  }
  for (const [k, v] of Object.entries(rawBindings)) {
    result[k] = v;
  }
  return result;
}

function sanitizeMultiKeyBindings(raw: unknown): Record<string, string[]> | undefined {
  if (!isPlainObject(raw)) return undefined;
  const result: Record<string, string[]> = {};
  let hasAny = false;
  for (const [k, v] of Object.entries(raw)) {
    if (FORBIDDEN_KEYS.has(k) || k.length > 100 || !Array.isArray(v)) continue;
    const deduped: string[] = [];
    const seen = new Set<string>();
    for (const item of v.slice(0, 32)) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim();
      if (!trimmed || trimmed.length > 100) continue;
      const upper = normalizeShortcutCombo(trimmed);
      if (upper && !seen.has(upper)) {
        seen.add(upper);
        deduped.push(trimmed);
      }
    }
    if (deduped.length > 0) {
      result[k] = deduped;
      hasAny = true;
    }
  }
  return hasAny ? result : undefined;
}

function sanitizeUnboundKeys(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, 500)) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > 100) continue;
    const upper = normalizeShortcutCombo(trimmed);
    if (upper && !seen.has(upper)) {
      seen.add(upper);
      result.push(trimmed);
    }
  }
  return result.length > 0 ? result : undefined;
}

function sanitizeExtraColorLines(raw: unknown): Record<string, string> | undefined {
  if (!isPlainObject(raw)) return undefined;
  const out: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (FORBIDDEN_KEYS.has(k) || count >= 100) continue;
    if (/^[A-Za-z0-9_]{1,16}$/.test(k) && typeof v === 'string' && v.length <= 128) {
      out[k.toUpperCase()] = v;
      count++;
    }
  }
  return count > 0 ? out : undefined;
}

function sanitizeMacros(raw: unknown, rejectInlineScripts: boolean): MacroRegistration[] {
  if (!Array.isArray(raw)) return DEFAULT_COMMON_SETTINGS.macros;
  const out: MacroRegistration[] = [];
  for (const item of raw.slice(0, 100)) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === 'number' && Number.isFinite(item.id) ? Math.floor(item.id) : out.length;
    const name = asString(item.name, '', 200);
    let path = asString(item.path, '', 500);
    if (rejectInlineScripts && (path.includes('\n') || path.includes('Editor.') || path.includes('S_'))) {
      path = '';
    }
    const entry: MacroRegistration = { id, name, path };
    if (typeof item.shortcut === 'string' && item.shortcut.length <= 64) {
      entry.shortcut = item.shortcut;
    }
    if (typeof item.autoExecOnSave === 'boolean') {
      entry.autoExecOnSave = item.autoExecOnSave;
    }
    if (typeof item.autoExecOnOpen === 'boolean') {
      entry.autoExecOnOpen = item.autoExecOnOpen;
    }
    if (typeof item.autoExecOnTypeChange === 'boolean') {
      entry.autoExecOnTypeChange = item.autoExecOnTypeChange;
    }
    out.push(entry);
  }
  return out.length > 0 ? out : DEFAULT_COMMON_SETTINGS.macros;
}

/**
 * 任意の未知オブジェクトを CommonSettingsModel へ安全にサニタイズ・正規化する。
 * 壊れた localStorage データで起動不能になるのを防ぐ。
 */
export function sanitizeCommonSettings(
  raw: unknown,
  options?: { stripMacros?: boolean }
): CommonSettingsModel {
  const def = DEFAULT_COMMON_SETTINGS;
  if (!isPlainObject(raw)) {
    return structuredClone(def);
  }

  const g = isPlainObject(raw.general) ? raw.general : {};
  const w = isPlainObject(raw.window) ? raw.window : {};
  const wps = isPlainObject(w.winPosSize) ? w.winPosSize : {};
  const mm = isPlainObject(raw.mainMenu) ? raw.mainMenu : {};
  const tb = isPlainObject(raw.toolbar) ? raw.toolbar : {};
  const tab = isPlainObject(raw.tabbar) ? raw.tabbar : {};
  const f = isPlainObject(raw.file) ? raw.file : {};
  const fn = isPlainObject(raw.fname) ? raw.fname : {};
  const bk = isPlainObject(raw.backup) ? raw.backup : {};
  const fmt = isPlainObject(raw.format) ? raw.format : {};
  const gr = isPlainObject(raw.grep) ? raw.grep : {};
  const cm = isPlainObject(raw.custMenu) ? raw.custMenu : {};
  const kw = isPlainObject(raw.keyword) ? raw.keyword : {};
  const hlp = isPlainObject(raw.helper) ? raw.helper : {};
  const plg = isPlainObject(raw.plugin) ? raw.plugin : {};
  const sb = isPlainObject(raw.statusbar) ? raw.statusbar : {};
  const ed = isPlainObject(raw.edit) ? raw.edit : {};
  const fk = isPlainObject(raw.functionKey) ? raw.functionKey : {};

  // custMenu.menus
  const sanitizedCustMenus: Record<number, Array<{ id: string; name: string; isSeparator?: boolean }>> = {
    ...def.custMenu.menus,
  };
  if (isPlainObject(cm.menus)) {
    for (const [k, v] of Object.entries(cm.menus)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      const numKey = Number(k);
      if (!Number.isInteger(numKey) || !Array.isArray(v)) continue;
      const entries = v
        .slice(0, 200)
        .filter((it): it is Record<string, unknown> => isPlainObject(it) && typeof it.id === 'string' && typeof it.name === 'string')
        .map((it) => ({
          id: asString(it.id, '', 100),
          name: asString(it.name, '', 200),
          ...(typeof it.isSeparator === 'boolean' ? { isSeparator: it.isSeparator } : {}),
        }));
      sanitizedCustMenus[numKey] = entries;
    }
  }

  // keyword.sets
  let sanitizedKeywordSets = def.keyword.sets;
  if (Array.isArray(kw.sets) && kw.sets.length > 0) {
    const sets = kw.sets
      .slice(0, 100)
      .filter((s): s is Record<string, unknown> => isPlainObject(s) && typeof s.name === 'string' && Array.isArray(s.keywords))
      .map((s, idx) => ({
        id: asNumber(s.id, idx + 1, 1, 10000),
        name: asString(s.name, `Set ${idx + 1}`, 200),
        caseSensitive: asBool(s.caseSensitive, false),
        keywords: (s.keywords as unknown[])
          .filter((k): k is string => typeof k === 'string' && k.length > 0 && k.length <= 200)
          .slice(0, 5000),
      }));
    if (sets.length > 0) sanitizedKeywordSets = sets;
  }

  // plugin.plugins
  let sanitizedPlugins = def.plugin.plugins;
  if (Array.isArray(plg.plugins)) {
    sanitizedPlugins = plg.plugins
      .slice(0, 100)
      .filter((p): p is Record<string, unknown> => isPlainObject(p) && typeof p.id === 'string' && typeof p.name === 'string')
      .map((p) => ({
        id: asString(p.id, '', 100),
        name: asString(p.name, '', 200),
        version: asString(p.version, '1.0.0', 50),
        description: asString(p.description, '', 500),
        enabled: asBool(p.enabled, false),
      }));
  }

  const sanitizedMultiKeyBindings = sanitizeMultiKeyBindings(raw.multiKeyBindings);
  const sanitizedUnboundKeys = sanitizeUnboundKeys(raw.unboundKeys);
  const sanitizedKeyBindings = sanitizeKeyBindings(
    raw.keyBindings,
    sanitizedMultiKeyBindings,
    sanitizedUnboundKeys
  );

  return {
    general: {
      freeCursor: asBool(g.freeCursor, def.general.freeCursor),
      stopWordEnd: asBool(g.stopWordEnd, def.general.stopWordEnd),
      stopParagraphEnd: asBool(g.stopParagraphEnd, def.general.stopParagraphEnd),
      noCursorMoveOnActivate: asBool(g.noCursorMoveOnActivate, def.general.noCursorMoveOnActivate),
      cursorShape: asEnum(g.cursorShape, ['windows', 'msdos'] as const, def.general.cursorShape),
      useTaskTray: asBool(g.useTaskTray, def.general.useTaskTray),
      stayTaskTray: asBool(g.stayTaskTray, def.general.stayTaskTray),
      trayMenuShortcut: asString(g.trayMenuShortcut, def.general.trayMenuShortcut, 100),
      confirmMultiWinClose: asBool(g.confirmMultiWinClose, def.general.confirmMultiWinClose),
      confirmExitAll: asBool(g.confirmExitAll, def.general.confirmExitAll),
      scrollLines: asNumber(g.scrollLines, def.general.scrollLines, 1, 50),
      smoothScroll: asBool(g.smoothScroll, def.general.smoothScroll),
      wheelPageScrollModifier: asString(g.wheelPageScrollModifier, def.general.wheelPageScrollModifier, 50),
      wheelHorizontalScrollModifier: asString(g.wheelHorizontalScrollModifier, def.general.wheelHorizontalScrollModifier, 50),
      useScreenCache: asBool(g.useScreenCache, def.general.useScreenCache),
      fileHistoryMax: asNumber(g.fileHistoryMax, def.general.fileHistoryMax, 0, 100),
      folderHistoryMax: asNumber(g.folderHistoryMax, def.general.folderHistoryMax, 0, 100),
      overstrike: asBool(g.overstrike, def.general.overstrike),
      wordWrapByPunctuation: asBool(g.wordWrapByPunctuation, def.general.wordWrapByPunctuation),
      showModifiedGutter: asBool(g.showModifiedGutter, def.general.showModifiedGutter),
    },
    window: {
      showToolbar: asBool(w.showToolbar, def.window.showToolbar),
      showFunctionKey: asBool(w.showFunctionKey, def.window.showFunctionKey),
      showStatusbar: asBool(w.showStatusbar, def.window.showStatusbar),
      showHScrollbar: asBool(w.showHScrollbar, def.window.showHScrollbar),
      darkMode: asBool(w.darkMode, def.window.darkMode),
      menuIcon: asBool(w.menuIcon, def.window.menuIcon),
      winPosSize: {
        mode: asEnum(wps.mode, ['default', 'inherit', 'manual'] as const, def.window.winPosSize.mode),
        x: asNumber(wps.x, def.window.winPosSize.x, -4000, 10000),
        y: asNumber(wps.y, def.window.winPosSize.y, -4000, 10000),
        width: asNumber(wps.width, def.window.winPosSize.width, 320, 10000),
        height: asNumber(wps.height, def.window.winPosSize.height, 240, 10000),
      },
      rulerHeight: asNumber(w.rulerHeight, def.window.rulerHeight, 8, 60),
      rulerTextGap: asNumber(w.rulerTextGap, def.window.rulerTextGap, 0, 40),
      lineNumTextGap: asNumber(w.lineNumTextGap, def.window.lineNumTextGap, 0, 40),
      fnKeyPosition: asEnum(w.fnKeyPosition, ['top', 'bottom'] as const, def.window.fnKeyPosition),
      fnKeyGroupCount: asNumber(w.fnKeyGroupCount, def.window.fnKeyGroupCount, 1, 12),
      language: asString(w.language, def.window.language, 50),
      syncSplitVScroll: asBool(w.syncSplitVScroll, def.window.syncSplitVScroll),
      syncSplitHScroll: asBool(w.syncSplitHScroll, def.window.syncSplitHScroll),
      activeTitleFormat: asString(w.activeTitleFormat, def.window.activeTitleFormat, 500),
      inactiveTitleFormat: asString(w.inactiveTitleFormat, def.window.inactiveTitleFormat, 500),
    },
    mainMenu: {
      showAccessKeyInParens: asBool(mm.showAccessKeyInParens, def.mainMenu.showAccessKeyInParens),
      tree: sanitizeMenuNodes(mm.tree) ?? DEFAULT_MAIN_MENU_TREE,
    },
    toolbar: {
      showToolbar: asBool(tb.showToolbar, def.toolbar.showToolbar),
      flatButtons: asBool(tb.flatButtons, def.toolbar.flatButtons),
      showTooltips: asBool(tb.showTooltips, def.toolbar.showTooltips),
      items: sanitizeToolbarItems(tb.items) ?? DEFAULT_TOOLBAR_ITEMS,
    },
    tabbar: {
      showTabbar: asBool(tab.showTabbar, def.tabbar.showTabbar),
      groupMultiWin: asBool(tab.groupMultiWin, def.tabbar.groupMultiWin),
      retainEmptyWindow: asBool(tab.retainEmptyWindow, def.tabbar.retainEmptyWindow),
      closeOnlyCurrent: asBool(tab.closeOnlyCurrent, def.tabbar.closeOnlyCurrent),
      openNewWinExternal: asBool(tab.openNewWinExternal, def.tabbar.openNewWinExternal),
      showIcon: asBool(tab.showIcon, def.tabbar.showIcon),
      equalWidth: asBool(tab.equalWidth, def.tabbar.equalWidth),
      closeButtonMode: asEnum(tab.closeButtonMode, ['auto', 'none', 'always'] as const, def.tabbar.closeButtonMode),
      fontName: asString(tab.fontName, def.tabbar.fontName, 200),
      sortTabs: asBool(tab.sortTabs, def.tabbar.sortTabs),
      multiLine: asBool(tab.multiLine, def.tabbar.multiLine),
      position: asEnum(tab.position, ['top', 'bottom'] as const, def.tabbar.position),
      titleFormat: asString(tab.titleFormat, def.tabbar.titleFormat, 500),
      mouseWheelSwitch: asBool(tab.mouseWheelSwitch, def.tabbar.mouseWheelSwitch),
      showCloseButton: asBool(tab.showCloseButton, def.tabbar.showCloseButton),
      showModifiedMarker: asBool(tab.showModifiedMarker, def.tabbar.showModifiedMarker),
    },
    file: {
      defaultEncoding: asEnum(f.defaultEncoding, VALID_ENCODINGS, def.file.defaultEncoding),
      defaultLineEnding: asEnum(f.defaultLineEnding, VALID_LINE_ENDINGS, def.file.defaultLineEnding),
      defaultBom: asBool(f.defaultBom, def.file.defaultBom),
      exclusiveLock: asBool(f.exclusiveLock, def.file.exclusiveLock),
      exclusiveLockMode: asEnum(
        f.exclusiveLockMode,
        ['none', 'read', 'no_overwrite', 'no_readwrite'] as const,
        def.file.exclusiveLockMode
      ),
      alertOnExclusiveLockError: asBool(f.alertOnExclusiveLockError, def.file.alertOnExclusiveLockError),
      autoSave: asBool(f.autoSave, def.file.autoSave),
      autoSaveIntervalMinutes: asNumber(f.autoSaveIntervalMinutes, def.file.autoSaveIntervalMinutes, 1, 1440),
      persistSession: asBool(f.persistSession, def.file.persistSession ?? true),
      monitorFileUpdate: asBool(f.monitorFileUpdate, def.file.monitorFileUpdate),
      autoReloadModified: asBool(f.autoReloadModified, def.file.autoReloadModified),
      openDialogOnCloseOpen: asBool(f.openDialogOnCloseOpen, def.file.openDialogOnCloseOpen),
      dropOpenNewWindow: asBool(f.dropOpenNewWindow, def.file.dropOpenNewWindow),
      saveWithoutChange: asBool(f.saveWithoutChange, def.file.saveWithoutChange ?? true),
      dropOpenClose: asBool(f.dropOpenClose, def.file.dropOpenClose ?? false),
      dropFileMax: asNumber(f.dropFileMax, def.file.dropFileMax ?? 8, 1, 50),
      warnLargeFile: asBool(f.warnLargeFile, def.file.warnLargeFile ?? true),
      largeFileWarningMb: asNumber(f.largeFileWarningMb, def.file.largeFileWarningMb ?? 10, 1, 20),
      ...(isPlainObject(f.editorConfig) && !options?.stripMacros
        ? {
            editorConfig: {
              enabled: asBool(f.editorConfig.enabled, false),
              content: asString(f.editorConfig.content, '', 65_536),
              ...(typeof f.editorConfig.fileName === 'string'
                ? { fileName: asString(f.editorConfig.fileName, '', 255) }
                : {}),
            },
          }
        : {}),
    },
    fname: {
      titleDisplayMode: asEnum(
        fn.titleDisplayMode,
        ['name_only', 'full_path', 'folder_and_name'] as const,
        def.fname.titleDisplayMode
      ),
      distinguishSameName: asBool(fn.distinguishSameName, def.fname.distinguishSameName),
      expandEnvVars: asBool(fn.expandEnvVars, def.fname.expandEnvVars),
      grayNonExistent: asBool(fn.grayNonExistent, def.fname.grayNonExistent),
    },
    backup: {
      createBackup: asBool(bk.createBackup, def.backup.createBackup),
      backupType: asEnum(bk.backupType, ['fixed_ext', 'datetime', 'serial'] as const, def.backup.backupType),
      backupExtension: asString(bk.backupExtension, def.backup.backupExtension, 32),
      backupFolder: asString(bk.backupFolder, def.backup.backupFolder, 500),
      useSpecificFolder: asBool(bk.useSpecificFolder, def.backup.useSpecificFolder),
      sendToTrash: asBool(bk.sendToTrash, def.backup.sendToTrash),
      maxGenerations: asNumber(bk.maxGenerations, def.backup.maxGenerations, 1, 50),
    },
    format: {
      dateTimeFormat: asString(fmt.dateTimeFormat, def.format.dateTimeFormat, 100),
      dateFormat: asString(fmt.dateFormat, def.format.dateFormat, 100),
      timeFormat: asString(fmt.timeFormat, def.format.timeFormat, 100),
      quoteString: asString(fmt.quoteString, def.format.quoteString, 50),
      quoteAddSpace: asBool(fmt.quoteAddSpace, def.format.quoteAddSpace),
      headerFormat: asString(fmt.headerFormat, def.format.headerFormat, 200),
      footerFormat: asString(fmt.footerFormat, def.format.footerFormat, 200),
    },
    grep: {
      matchWord: asBool(gr.matchWord, def.grep.matchWord),
      matchCase: asBool(gr.matchCase, def.grep.matchCase),
      useRegex: asBool(gr.useRegex, def.grep.useRegex),
      markMatches: asBool(gr.markMatches, def.grep.markMatches),
      autoCloseDialog: asBool(gr.autoCloseDialog, def.grep.autoCloseDialog),
      searchHistoryMax: asNumber(gr.searchHistoryMax, def.grep.searchHistoryMax, 0, 200),
      replaceHistoryMax: asNumber(gr.replaceHistoryMax, def.grep.replaceHistoryMax, 0, 200),
      grepIncludeSubfolders: asBool(gr.grepIncludeSubfolders, def.grep.grepIncludeSubfolders),
      grepRealtime: asBool(gr.grepRealtime, def.grep.grepRealtime),
      grepDefaultFolder: asString(gr.grepDefaultFolder, def.grep.grepDefaultFolder, 500),
    },
    keyBindings: sanitizedKeyBindings,
    ...(sanitizedMultiKeyBindings ? { multiKeyBindings: sanitizedMultiKeyBindings } : {}),
    ...(sanitizedUnboundKeys ? { unboundKeys: sanitizedUnboundKeys } : {}),
    custMenu: {
      currentMenuId: asNumber(cm.currentMenuId, def.custMenu.currentMenuId, 1, 100),
      menus: sanitizedCustMenus,
    },
    keyword: {
      currentSetId: asNumber(kw.currentSetId, def.keyword.currentSetId, 1, 10000),
      sets: sanitizedKeywordSets,
    },
    helper: {
      useCompletion: asBool(hlp.useCompletion, def.helper.useCompletion),
      compFromCurrentDoc: asBool(hlp.compFromCurrentDoc, def.helper.compFromCurrentDoc),
      compFromKeyword: asBool(hlp.compFromKeyword, def.helper.compFromKeyword),
      compWordFile: asString(hlp.compWordFile, def.helper.compWordFile, 500),
      compDecideEnter: asBool(hlp.compDecideEnter, def.helper.compDecideEnter ?? true),
      compDecideTab: asBool(hlp.compDecideTab, def.helper.compDecideTab ?? false),
      compDecideRight: asBool(hlp.compDecideRight, def.helper.compDecideRight ?? true),
      externalHelpPath: asString(hlp.externalHelpPath, def.helper.externalHelpPath, 500),
      useKeywordHelp: asBool(hlp.useKeywordHelp, def.helper.useKeywordHelp),
      keywordHelpDictPath: asString(hlp.keywordHelpDictPath, def.helper.keywordHelpDictPath, 500),
    },
    macros: options?.stripMacros
      ? def.macros
      : sanitizeMacros(raw.macros, true),
    plugin: {
      pluginFolder: asString(plg.pluginFolder, def.plugin.pluginFolder, 500),
      plugins: sanitizedPlugins,
    },
    statusbar: {
      showStatusbar: asBool(sb.showStatusbar, def.statusbar.showStatusbar),
      showCursorPos: asBool(sb.showCursorPos, def.statusbar.showCursorPos),
      showCharCount: asBool(sb.showCharCount, def.statusbar.showCharCount),
      showEncoding: asBool(sb.showEncoding, def.statusbar.showEncoding),
      showLineEnding: asBool(sb.showLineEnding, def.statusbar.showLineEnding),
      showCharCode: asBool(sb.showCharCode, def.statusbar.showCharCode),
      showInsOvr: asBool(sb.showInsOvr, def.statusbar.showInsOvr),
      showZoom: asBool(sb.showZoom, def.statusbar.showZoom),
      showMacroRec: asBool(sb.showMacroRec, def.statusbar.showMacroRec),
      widthCursorPos: asNumber(sb.widthCursorPos, def.statusbar.widthCursorPos, 40, 500),
      widthCharCount: asNumber(sb.widthCharCount, def.statusbar.widthCharCount, 40, 500),
      widthEncoding: asNumber(sb.widthEncoding, def.statusbar.widthEncoding, 40, 500),
      widthLineEnding: asNumber(sb.widthLineEnding, def.statusbar.widthLineEnding, 30, 500),
      selectCountMode: asEnum(sb.selectCountMode, ['char', 'byte'] as const, def.statusbar.selectCountMode ?? 'char'),
    },
    edit: {
      enableBoxSelect: asBool(ed.enableBoxSelect, def.edit.enableBoxSelect),
      enableDragAndDrop: asBool(ed.enableDragAndDrop, def.edit.enableDragAndDrop),
      dropCopyWithoutCtrl: asBool(ed.dropCopyWithoutCtrl, def.edit.dropCopyWithoutCtrl),
      showModifiedGutter: asBool(ed.showModifiedGutter, def.edit.showModifiedGutter),
      maxUndoCount: asNumber(ed.maxUndoCount, def.edit.maxUndoCount, 10, 50000),
      warnExternalModified: asBool(ed.warnExternalModified, def.edit.warnExternalModified),
      copyLineWhenNoSelection: asBool(ed.copyLineWhenNoSelection, def.edit.copyLineWhenNoSelection ?? true),
      convertEolOnPaste: asBool(ed.convertEolOnPaste, def.edit.convertEolOnPaste ?? false),
      enableExtEol: asBool(ed.enableExtEol, def.edit.enableExtEol ?? false),
      addCrlfOnWrapCopy: asBool(ed.addCrlfOnWrapCopy, def.edit.addCrlfOnWrapCopy ?? false),
      unselectAfterCopy: asBool(ed.unselectAfterCopy, def.edit.unselectAfterCopy ?? false),
      enableLineModePaste: asBool(ed.enableLineModePaste, def.edit.enableLineModePaste ?? true),
      clickableUrl: asBool(ed.clickableUrl, def.edit.clickableUrl ?? true),
      overWriteBoxDelete: asBool(ed.overWriteBoxDelete, def.edit.overWriteBoxDelete ?? false),
    },
    functionKey: {
      showFunctionKey: asBool(fk.showFunctionKey, def.functionKey?.showFunctionKey ?? true),
      position: asEnum(fk.position, ['top', 'bottom'] as const, def.functionKey?.position ?? 'bottom'),
    },
  };
}

const KNOWN_COMMON_SECTIONS = [
  'general',
  'window',
  'mainMenu',
  'toolbar',
  'tabbar',
  'file',
  'fname',
  'backup',
  'format',
  'grep',
  'keyBindings',
  'custMenu',
  'keyword',
  'helper',
  'plugin',
  'statusbar',
  'edit',
] as const;

export type CommonSettingsImportResult =
  | { ok: true; settings: CommonSettingsModel; strippedMacroCount: number }
  | { ok: false; error: string };

/**
 * 外部ファイルからインポートされる共通設定 JSON を厳格にスキーマ検証する。
 * - 不正な構造・型エラーのある設定を拒否する。
 * - 外部設定ファイル経由のマクロ混入を防ぐため macros は自動取り込みせず除外する。
 */
export function validateCommonSettingsImport(raw: unknown): CommonSettingsImportResult {
  if (!isPlainObject(raw)) {
    return { ok: false, error: '有効な共通設定 JSON オブジェクトではありません。' };
  }

  let matchedSectionCount = 0;
  for (const key of KNOWN_COMMON_SECTIONS) {
    if (key in raw) {
      if (!isPlainObject(raw[key])) {
        return { ok: false, error: `設定セクション "${key}" の形式が不正です。` };
      }
      matchedSectionCount++;
    }
  }

  if (matchedSectionCount === 0) {
    return { ok: false, error: '認識可能な共通設定セクションが含まれていません。' };
  }

  const strippedMacroCount = Array.isArray(raw.macros) ? raw.macros.length : 0;
  const settings = sanitizeCommonSettings(raw, { stripMacros: true });
  return { ok: true, settings, strippedMacroCount };
}

function isValidCssColor(val: unknown): val is string {
  return typeof val === 'string' && val.length > 0 && val.length <= 64 && /^[#a-zA-Z0-9(),.%\s-]+$/.test(val);
}

/**
 * カラー設定オブジェクトを検証・サニタイズする
 */
export function validateColorSettingsImport(raw: unknown): Record<string, ColorItemSetting> | null {
  if (!isPlainObject(raw)) return null;
  const out: Record<string, ColorItemSetting> = {};
  let validCount = 0;

  for (const [k, v] of Object.entries(raw)) {
    if (FORBIDDEN_KEYS.has(k) || !isPlainObject(v)) continue;
    const base = INITIAL_COLOR_SETTINGS[k];
    const name = asString(v.name, base?.name || k, 100);
    const key = asString(v.key, base?.key || k, 100);
    const entry: ColorItemSetting = { name, key };
    if (isValidCssColor(v.fg)) entry.fg = v.fg;
    else if (base?.fg) entry.fg = base.fg;
    if (isValidCssColor(v.bg)) entry.bg = v.bg;
    else if (base?.bg) entry.bg = base.bg;
    if (typeof v.bold === 'boolean') entry.bold = v.bold;
    if (typeof v.underline === 'boolean') entry.underline = v.underline;
    if (typeof v.show === 'boolean') entry.show = v.show;
    else if (base?.show !== undefined) entry.show = base.show;
    out[k] = entry;
    validCount++;
  }

  return validCount > 0 ? out : null;
}

function sanitizeTheme(raw: unknown, fallback: EditorTheme): EditorTheme {
  if (!isPlainObject(raw)) return { ...fallback };
  const result = { ...fallback } as Record<string, string>;
  for (const key of Object.keys(fallback)) {
    if (isValidCssColor(raw[key])) {
      result[key] = raw[key];
    }
  }
  return result as unknown as EditorTheme;
}

function sanitizeCommentStyle(raw: unknown): CommentStyleSetting {
  if (!isPlainObject(raw)) return {};
  const out: CommentStyleSetting = {};
  if (isPlainObject(raw.block1) && typeof raw.block1.start === 'string' && typeof raw.block1.end === 'string') {
    out.block1 = { start: raw.block1.start.slice(0, 32), end: raw.block1.end.slice(0, 32) };
  }
  if (isPlainObject(raw.block2) && typeof raw.block2.start === 'string' && typeof raw.block2.end === 'string') {
    out.block2 = { start: raw.block2.start.slice(0, 32), end: raw.block2.end.slice(0, 32) };
  }
  if (typeof raw.line1 === 'string') out.line1 = raw.line1.slice(0, 32);
  if (typeof raw.line2 === 'string') out.line2 = raw.line2.slice(0, 32);
  if (typeof raw.line3 === 'string') out.line3 = raw.line3.slice(0, 32);
  return out;
}

function sanitizeRegexKeywords(raw: unknown): RegexKeywordEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: RegexKeywordEntry[] = [];
  for (let i = 0; i < Math.min(raw.length, 200); i++) {
    const item = raw[i];
    if (!isPlainObject(item)) continue;
    const pattern = asString(item.pattern, '', 500);
    if (!pattern) continue;
    const colorName = asString(item.colorName, '正規表現キーワード1', 100);
    const id = asString(item.id, `regex-${i + 1}`, 100);
    out.push({ id, pattern, colorName });
  }
  return out;
}

/**
 * 単一の TypeSettingItem を検証・サニタイズする
 */
export function validateTypeSettingItem(
  raw: unknown,
  fallbackBase?: TypeSettingItem
): TypeSettingItem | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.name !== 'string' || raw.name.trim().length === 0) return null;

  const base = fallbackBase || DEFAULT_TYPE_SETTINGS[0];
  const wc = isPlainObject(raw.wrapConfig) ? raw.wrapConfig : {};
  const ss = isPlainObject(raw.showSymbols) ? raw.showSymbols : {};
  const validColors = validateColorSettingsImport(raw.colorSettings);

  return {
    id: asString(raw.id, `type-${Date.now()}`, 100),
    name: asString(raw.name, base.name, 100),
    extensions: asString(raw.extensions, base.extensions, 500),
    wrapConfig: {
      wrapMode: asEnum(wc.wrapMode, ['none', 'column', 'window'] as const, base.wrapConfig.wrapMode),
      wrapColumn: asNumber(wc.wrapColumn, base.wrapConfig.wrapColumn, 10, 10240),
      tabSize: asNumber(wc.tabSize, base.wrapConfig.tabSize, 1, 64),
    },
    insertSpacesForTab: asBool(raw.insertSpacesForTab, base.insertSpacesForTab ?? false),
    lineSpacing: asNumber(raw.lineSpacing, base.lineSpacing, 0, 40),
    charSpacing: asNumber(raw.charSpacing, base.charSpacing, 0, 20),
    autoIndent: asBool(raw.autoIndent, base.autoIndent),
    lineNumberType: asEnum(raw.lineNumberType, ['logical', 'visual'] as const, base.lineNumberType),
    showRuler: asBool(raw.showRuler, base.showRuler),
    showLineNumbers: asBool(raw.showLineNumbers, base.showLineNumbers),
    fontSize: asNumber(raw.fontSize, base.fontSize, 6, 72),
    fontFamily: asString(raw.fontFamily, base.fontFamily, 300),
    syntaxName: asString(raw.syntaxName, base.syntaxName, 100),
    outlineRule: asString(raw.outlineRule, base.outlineRule, 100),
    showSymbols: {
      fullSpace: asBool(ss.fullSpace, base.showSymbols.fullSpace),
      halfSpace: asBool(ss.halfSpace, base.showSymbols.halfSpace),
      tab: asBool(ss.tab, base.showSymbols.tab),
      lineEnd: asBool(ss.lineEnd, base.showSymbols.lineEnd),
      eof: asBool(ss.eof, base.showSymbols.eof),
    },
    colorSettings: {
      ...INITIAL_COLOR_SETTINGS,
      ...(base.colorSettings || {}),
      ...(validColors || {}),
    },
    theme: sanitizeTheme(raw.theme, base.theme || classicSakuraTheme),
    keywordSet1: asString(raw.keywordSet1, base.keywordSet1 || '', 100),
    keywordSets2to10: Array.isArray(raw.keywordSets2to10)
      ? Array.from({ length: 9 }, (_, idx) => asString(raw.keywordSets2to10 && (raw.keywordSets2to10 as unknown[])[idx], '', 100))
      : base.keywordSets2to10 || Array(9).fill(''),
    commentStyle: sanitizeCommentStyle(raw.commentStyle ?? base.commentStyle),
    ...(raw.lineCommentColumn1 !== undefined || base.lineCommentColumn1 !== undefined
      ? { lineCommentColumn1: asNumber(raw.lineCommentColumn1, base.lineCommentColumn1 ?? -1, -1, 10240) }
      : {}),
    ...(raw.lineCommentColumn2 !== undefined || base.lineCommentColumn2 !== undefined
      ? { lineCommentColumn2: asNumber(raw.lineCommentColumn2, base.lineCommentColumn2 ?? -1, -1, 10240) }
      : {}),
    ...(raw.lineCommentColumn3 !== undefined || base.lineCommentColumn3 !== undefined
      ? { lineCommentColumn3: asNumber(raw.lineCommentColumn3, base.lineCommentColumn3 ?? -1, -1, 10240) }
      : {}),
    stringEscape: asString(raw.stringEscape, base.stringEscape || 'C/C++言語風 \\', 100),
    stringLineOnly: asBool(raw.stringLineOnly, base.stringLineOnly ?? false),
    stringEndLine: asBool(raw.stringEndLine, base.stringEndLine ?? false),
    smartIndent: asNumber(raw.smartIndent, base.smartIndent ?? 0, 0, 10),
    autoIndentZenSpace: asBool(raw.autoIndentZenSpace, base.autoIndentZenSpace ?? true),
    rtrimPrevLine: asBool(raw.rtrimPrevLine, base.rtrimPrevLine ?? false),
    defaultOutline: asNumber(raw.defaultOutline, base.defaultOutline ?? 0, 0, 50),
    outlineRuleFilename: asString(raw.outlineRuleFilename, base.outlineRuleFilename ?? '', 500),
    outlineRuleContent: asString(raw.outlineRuleContent, base.outlineRuleContent ?? '', 100000),
    wordWrap: asBool(raw.wordWrap, base.wordWrap ?? false),
    kinsokuHeadFlag: asBool(raw.kinsokuHeadFlag, base.kinsokuHeadFlag ?? false),
    kinsokuTailFlag: asBool(raw.kinsokuTailFlag, base.kinsokuTailFlag ?? false),
    kinsokuRetFlag: asBool(raw.kinsokuRetFlag, base.kinsokuRetFlag ?? false),
    kinsokuHideFlag: asBool(raw.kinsokuHideFlag, base.kinsokuHideFlag ?? false),
    kinsokuKutoFlag: asBool(raw.kinsokuKutoFlag, base.kinsokuKutoFlag ?? false),
    kinsokuHead: asString(raw.kinsokuHead, base.kinsokuHead ?? '', 500),
    kinsokuTail: asString(raw.kinsokuTail, base.kinsokuTail ?? '', 500),
    kinsokuKuto: asString(raw.kinsokuKuto, base.kinsokuKuto ?? '、。，．､｡,.', 200),
    defaultCodetype: asNumber(raw.defaultCodetype, base.defaultCodetype ?? 4, 0, 10),
    defaultEoltype: asNumber(raw.defaultEoltype, base.defaultEoltype ?? 1, 1, 5),
    defaultBom: asBool(raw.defaultBom, base.defaultBom ?? false),
    priorCesu8: asBool(raw.priorCesu8, base.priorCesu8 ?? false),
    useDocumentIcon: asBool(raw.useDocumentIcon, base.useDocumentIcon ?? false),
    useHokanByFile: asBool(raw.useHokanByFile, base.useHokanByFile ?? true),
    useHokanByKeyword: asBool(raw.useHokanByKeyword, base.useHokanByKeyword ?? false),
    hokanLoHiCase: asBool(raw.hokanLoHiCase, base.hokanLoHiCase ?? false),
    hokanFile: asString(raw.hokanFile, base.hokanFile ?? '', 500),
    ...(raw.useKeyWordHelp !== undefined ? { useKeyWordHelp: asBool(raw.useKeyWordHelp, false) } : {}),
    ...(raw.keyHelpShowKeyword !== undefined ? { keyHelpShowKeyword: asBool(raw.keyHelpShowKeyword, false) } : {}),
    ...(raw.keyHelpPrefixMatch !== undefined ? { keyHelpPrefixMatch: asBool(raw.keyHelpPrefixMatch, false) } : {}),
    ...(raw.keyHelpHitNext !== undefined ? { keyHelpHitNext: asBool(raw.keyHelpHitNext, false) } : {}),
    ...(Array.isArray(raw.keyHelpDicts)
      ? {
          keyHelpDicts: raw.keyHelpDicts
            .filter((d): d is Record<string, unknown> => isPlainObject(d))
            .slice(0, 50)
            .map((d, i) => ({
              id: asString(d.id, String(i + 1), 100),
              name: asString(d.name, `辞書${i + 1}`, 200),
              desc: asString(d.desc, '', 500),
              path: asString(d.path, '', 500),
            })),
        }
      : {}),
    ...(raw.supportExtHelp !== undefined ? { supportExtHelp: asString(raw.supportExtHelp, '', 500) } : {}),
    ...(raw.supportExtHtmlHelp !== undefined ? { supportExtHtmlHelp: asString(raw.supportExtHtmlHelp, '', 500) } : {}),
    ...(raw.supportSingleViewer !== undefined ? { supportSingleViewer: asBool(raw.supportSingleViewer, true) } : {}),
    ...(raw.supportWarnMixedEol !== undefined ? { supportWarnMixedEol: asBool(raw.supportWarnMixedEol, false) } : {}),
    ...(sanitizeExtraColorLines(raw.extraColorLines ?? base.extraColorLines)
      ? { extraColorLines: sanitizeExtraColorLines(raw.extraColorLines ?? base.extraColorLines) }
      : {}),
    lineNumWidth: asNumber(raw.lineNumWidth, base.lineNumWidth ?? 2, 1, 10),
    lineTermType: asNumber(raw.lineTermType, base.lineTermType ?? 1, 0, 2),
    lineTermChar: asString(raw.lineTermChar, base.lineTermChar ?? ':', 4),
    tabViewString: asString(raw.tabViewString, base.tabViewString ?? '^       ', 32),
    useTypeFont: asBool(raw.useTypeFont, base.useTypeFont ?? false),
    typeFontFaceName: asString(raw.typeFontFaceName, base.typeFontFaceName ?? '', 100),
    useRegexKeywords: asBool(raw.useRegexKeywords, base.useRegexKeywords ?? false),
    regexKeywords: Array.isArray(raw.regexKeywords)
      ? sanitizeRegexKeywords(raw.regexKeywords)
      : (base.regexKeywords ? [...base.regexKeywords] : []),
  };
}

/**
 * localStorage から読み出した TypeSettingItem[] を安全に検証・復元する
 */
export function sanitizeTypeSettingsList(raw: unknown): TypeSettingItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_TYPE_SETTINGS;
  }
  const result: TypeSettingItem[] = [];
  for (const item of raw.slice(0, 100)) {
    if (!isPlainObject(item)) continue;
    const def = typeof item.id === 'string'
      ? DEFAULT_TYPE_SETTINGS.find((d) => d.id === item.id)
      : undefined;
    const validated = validateTypeSettingItem(item, def);
    if (validated) result.push(validated);
  }
  return result.length > 0 ? result : DEFAULT_TYPE_SETTINGS;
}
