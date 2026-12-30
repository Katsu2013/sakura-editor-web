import { beforeAll, describe, it, expect } from 'vitest';
import { CharEncoding } from '../../encoding/CharEncoding';
import { SakuraIni, cssHexToSakuraBgr, sakuraBgrToCssHex } from '../SakuraIni';
import { DEFAULT_TYPE_SETTINGS } from '../TypeSettingsModel';
import { DEFAULT_COMMON_SETTINGS } from '../CommonSettingsModel';
import { sanitizeCommonSettings } from '../SettingsValidator';
import {
  SAKURA_FUNCTION_TABLE,
  normalizeShortcutCombo,
  parseShortcutToSakuraVk,
  sakuraTokenToWebEntry,
  sakuraVkToShortcutString,
  webIdToSakuraEntry,
} from '../SakuraFunctionCodes';

describe('SakuraIni (Ver. 2.4.3 authentic compatibility)', () => {
  beforeAll(async () => {
    await CharEncoding.ensureLoaded();
  });

  it('converts between CSS #RRGGBB and Win32 COLORREF BBGGRR accurately', () => {
    expect(cssHexToSakuraBgr('#0000ff', '#000000')).toBe('ff0000'); // 青
    expect(cssHexToSakuraBgr('#ff0000', '#000000')).toBe('0000ff'); // 赤
    expect(cssHexToSakuraBgr('#ffffef', '#ffffff')).toBe('efffff'); // クリーム
    expect(cssHexToSakuraBgr('#3390ff', '#000000')).toBe('ff9033');

    expect(sakuraBgrToCssHex('ff0000')).toBe('#0000ff');
    expect(sakuraBgrToCssHex('0000ff')).toBe('#ff0000');
    expect(sakuraBgrToCssHex('efffff')).toBe('#ffffef');
    expect(sakuraBgrToCssHex('ff9033')).toBe('#3390ff');
  });

  it('exports and round-trips TypeSettingItem (Markdown) in authentic [Types] inline INI format', () => {
    const md = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-md')!;
    const ini = SakuraIni.exportTypeSettingToIni(md);

    expect(ini.split('\r\n')[0]).toBe('; タイプ別設定 Ver1');
    expect(ini).toContain('[Types]');
    expect(ini).toContain('[Info]');
    expect(ini).toContain('szVersion=2.4.3.7173');
    expect(ini).toContain('vStructureVersion=182');
    expect(ini).not.toContain('[TypeColor]');
    expect(ini).not.toContain('[RegexKeyword]');
    expect(ini).toContain('szTypeName=Markdown');
    expect(ini).toContain('szTypeExts=md,markdown,mdown,mkd');
    expect(ini).toContain('szBlockCommentFrom=<!--');
    expect(ini).toContain('szBlockCommentTo=-->');
    expect(ini).toContain('bUseRegexKeyword=1');
    expect(ini).toContain('nInts=23,10240,0,2,-1,-1,0,1,1,0,0,0');
    // 本家 Ver. 2.4.3.7173 正式識別子 (CMT / LNO / MRK / NUM / BRC / EOL / SQT / WQT)
    expect(ini).toContain('C[CMT]=');
    expect(ini).toContain('C[LNO]=');
    expect(ini).toContain('C[MRK]=');
    expect(ini).toContain('C[NUM]=');
    expect(ini).toContain('C[BRC]=');
    expect(ini).toContain('C[EOL]=');
    expect(ini).toContain('C[SQT]=');
    expect(ini).toContain('C[WQT]=');
    // 青 #0000cc -> BBGGRR cc0000, 本家標準背景 #fffbf0 -> f0fbff
    expect(ini).toContain('C[RK1]=1,1,cc0000,f0fbff,0');
    expect(ini).toContain('RxKey[001]=RK1,/^#{1,6}\\s+.*$/k');

    const restored = SakuraIni.parseTypeSettingFromIni(ini);
    expect(restored).not.toBeNull();
    expect(restored!.name).toBe('Markdown');
    expect(restored!.extensions).toBe('md,markdown,mdown,mkd');
    expect(restored!.wrapConfig.tabSize).toBe(2);
    expect(restored!.commentStyle?.block1).toEqual({ start: '<!--', end: '-->' });
    expect(restored!.useRegexKeywords).toBe(true);
    expect(restored!.regexKeywords?.length).toBe(md.regexKeywords!.length);
    expect(restored!.regexKeywords?.[1].pattern).toBe('/^#{1,6}\\s+.*$/k');
    expect(restored!.regexKeywords?.[1].colorName).toBe('正規表現キーワード1');
    expect(restored!.colorSettings.regex1.fg).toBe('#0000cc');
    expect(restored!.colorSettings.regex1.bold).toBe(true);
    expect(restored!.colorSettings.regex3.bg).toBe('#f4f1e6');
  });

  it('parses real-world Sakura Editor 2.4.3 [Types(0)] section with BBGGRR colors, CMT alias, and nKeyWordSetIdx', () => {
    const nativeIni = [
      '; Win32 Sakura Editor 2.4.3 exported sample',
      '[KeyWord]',
      'nKeyWordSetCount=1',
      'szKWName[00]=Python',
      'bKWCase[00]=1',
      'szKWWords[00]=def,class,return',
      '',
      '[Types(0)]',
      'szTypeName=PythonCustom',
      'szTypeExts=py,pyw',
      'nTextWrapMethod=1',
      'nMaxLineKetas=100',
      'nTabSpace=4',
      'bInsSpace=1',
      'nKeyWordSetIdx[0]=0',
      'szLineComment[0]=#',
      'C[TXT]=1,0,000000,efffff,0',
      'C[CMT]=1,0,008000,efffff,0',
      'C[KW1]=1,1,ff0000,efffff,0',
      'C[RK1]=1,1,0000ff,efffff,1',
      'bUseRegexKeyword=1',
      'RxKey[000]=29,/^def\\s+\\w+/k',
    ].join('\r\n');

    const parsed = SakuraIni.parseTypeSettingFromIni(nativeIni);
    expect(parsed).not.toBeNull();
    expect(parsed!.name).toBe('PythonCustom');
    expect(parsed!.wrapConfig).toEqual({ wrapMode: 'column', wrapColumn: 100, tabSize: 4 });
    expect(parsed!.insertSpacesForTab).toBe(true);
    expect(parsed!.keywordSet1).toBe('Python');
    expect(parsed!.commentStyle?.line1).toBe('#');
    expect(parsed!.colorSettings.keyword.fg).toBe('#0000ff'); // BBGGRR ff0000 -> CSS #0000ff
    expect(parsed!.colorSettings.regex1.fg).toBe('#ff0000');  // BBGGRR 0000ff -> CSS #ff0000
    expect(parsed!.colorSettings.regex1.underline).toBe(true);
    expect(parsed!.regexKeywords?.[0].colorName).toBe('正規表現キーワード1'); // 29 -> COLORIDX_REGEX1
    expect(parsed!.regexKeywords?.[0].pattern).toBe('/^def\\s+\\w+/k');
  });

  it('rejects JSON files and accepts only authentic Sakura INI / COL formats', () => {
    const js = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-js')!;
    const json = JSON.stringify(js);
    expect(SakuraIni.parseTypeSettingFromIni(json)).toBeNull();
    expect(SakuraIni.parseColorsFromCol(JSON.stringify(js.colorSettings))).toBeNull();
    expect(SakuraIni.parseCommonSettingsFromIni(JSON.stringify(DEFAULT_COMMON_SETTINGS)).ok).toBe(false);
  });

  it('exports and parses color settings in authentic .col ([SakuraColor] BBGGRR) format', () => {
    const md = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-md')!;
    const col = SakuraIni.exportColorsToCol(md.colorSettings, md.name);

    // 本家 CImpExpColors::Import は 1行目が厳密に "; テキストエディタ色設定 Ver3" であることを検証する
    expect(col.split('\r\n')[0]).toBe('; テキストエディタ色設定 Ver3');
    expect(col).toContain('[SakuraColor]');
    expect(col).toContain('C[EOL]=');
    expect(col).toContain('C[BRC]=');
    expect(col).toContain('C[NUM]=');
    expect(col).toContain('C[LNO]=');
    expect(col).toContain('C[MRK]=');
    expect(col).toContain('C[KWA]=');
    expect(col).toContain('C[RKA]=');
    // URL #0000ff -> BBGGRR ff0000, 本家標準背景 #fffbf0 -> f0fbff
    expect(col).toContain('C[URL]=1,0,ff0000,f0fbff,1');
    expect(col).toContain('C[RK1]=1,1,cc0000,f0fbff,0');

    const parsed = SakuraIni.parseColorsFromCol(col);
    expect(parsed).not.toBeNull();
    expect(parsed!.url.underline).toBe(true);
    expect(parsed!.url.fg).toBe('#0000ff');
    expect(parsed!.regex1.fg).toBe('#0000cc');
    expect(parsed!.regex1.bold).toBe(true);
    expect(parsed!.halfSpace.show).toBe(false);
  });

  it('exports .rkw with authentic Sakura color codes (RK1/URL) and parses codes, Japanese names, and numeric indices', () => {
    const entries = [
      { id: '1', pattern: '/^#{1,6}\\s+.*$/k', colorName: '正規表現キーワード1' },
      { id: '2', pattern: '/https?:\\/\\/\\S+/k', colorName: 'URL' },
    ];
    const rkw = SakuraIni.exportRegexKeywordsToRkw(entries, 'Markdown');
    expect(rkw).toContain('// 正規表現キーワード Ver1');
    expect(rkw).toContain('RxKey[000]=RK1,/^#{1,6}\\s+.*$/k');
    expect(rkw).toContain('RxKey[001]=URL,/https?:\\/\\/\\S+/k');

    const parsed = SakuraIni.parseRegexKeywordsFromRkw(rkw);
    expect(parsed.map(({ pattern, colorName }) => ({ pattern, colorName }))).toEqual([
      { pattern: '/^#{1,6}\\s+.*$/k', colorName: '正規表現キーワード1' },
      { pattern: '/https?:\\/\\/\\S+/k', colorName: 'URL' },
    ]);

    const mixedInput = [
      'RxKey[000]=29,/^# .*/k',
      'RxKey[001]=12,/https?:\\/\\/.+/k',
      'RxKey[002]=RK3,/TODO/ki',
      'RxKey[003]=正規表現キーワード2,/^>/k',
    ].join('\r\n');
    expect(
      SakuraIni.parseRegexKeywordsFromRkw(mixedInput).map(({ pattern, colorName }) => ({ pattern, colorName }))
    ).toEqual([
      { pattern: '/^# .*/k', colorName: '正規表現キーワード1' },
      { pattern: '/https?:\\/\\/.+/k', colorName: 'URL' },
      { pattern: '/TODO/ki', colorName: '正規表現キーワード3' },
      { pattern: '/^>/k', colorName: '正規表現キーワード2' },
    ]);
  });

  it('exports and parses .khp keyword help files in authentic " /// " format with comma aliases and \\n escapes', () => {
    const khp = SakuraIni.exportKeyHelpToKhp(
      [
        { keyword: 'PC,パソコン', description: '個人用計算機\nPersonal Computer' },
        { keyword: 'Sakura', description: 'サクラエディタ' },
      ],
      'サンプル'
    );
    expect(khp).toContain('; サンプル キーワードヘルプ辞書ファイル');
    expect(khp).toContain('PC,パソコン /// 個人用計算機\\nPersonal Computer');

    const parsed = SakuraIni.parseKeyHelpFromKhp(khp);
    expect(parsed).toEqual([
      { keyword: 'PC', description: '個人用計算機\nPersonal Computer' },
      { keyword: 'パソコン', description: '個人用計算機\nPersonal Computer' },
      { keyword: 'Sakura', description: 'サクラエディタ' },
    ]);
  });

  it('exports and parses .kwd keyword files in authentic Ver. 2.4.3.7173 format', () => {
    const kwd = SakuraIni.exportKeywordsToKwd('C/C++', ['#include', '#define', 'const'], true);
    expect(kwd.startsWith('// C/C++ キーワード定義ファイル\r\n// CASE=True\r\n\r\n')).toBe(true);
    expect(kwd).not.toContain('# サクラエディタ');

    const kwdInsensitive = SakuraIni.exportKeywordsToKwd('SQL', ['SELECT'], false);
    expect(kwdInsensitive).toContain('// CASE=False');

    const parsed = SakuraIni.parseKeywordsFromKwd(kwd);
    expect(parsed).toEqual(['#include', '#define', 'const']);
  });

  it('exports sakura.ini with [Types(n)] sections and parses numeric Win32 encoding/EOL values safely', () => {
    const customCommon = {
      ...DEFAULT_COMMON_SETTINGS,
      general: { ...DEFAULT_COMMON_SETTINGS.general, freeCursor: true, scrollLines: 5 },
      edit: { ...DEFAULT_COMMON_SETTINGS.edit, maxUndoCount: 2000 },
    };
    const ini = SakuraIni.exportCommonSettingsToIni(customCommon, DEFAULT_TYPE_SETTINGS.slice(0, 2));
    expect(ini).toContain('[Common]');
    expect(ini).toContain('bFreeCursor=1');
    expect(ini).toContain('[Types(0)]');
    expect(ini).toContain('[Types(1)]');

    const nativeIni = [
      '[Common]',
      'bFreeCursor=1',
      '[File]',
      'nDefaultCharCode=0',
      'nDefaultEol=3',
      '[Macro]',
      'Name[0]=Evil',
    ].join('\r\n');
    const res = SakuraIni.parseCommonSettingsFromIni(nativeIni);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.settings.general.freeCursor).toBe(true);
      expect(res.settings.file.defaultEncoding).toBe('Shift_JIS');
      expect(res.settings.file.defaultLineEnding).toBe('LF');
      expect(res.strippedMacroCount).toBe(1);
    }
  });

  it('prepends UTF-8 BOM in createConfigBlob for Windows Sakura Editor Japanese compatibility', async () => {
    const blob = SakuraIni.createConfigBlob('[Types]\r\nszTypeName=日本語\r\n');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(bytes[0]).toBe(0xef);
    expect(bytes[1]).toBe(0xbb);
    expect(bytes[2]).toBe(0xbf);

    const sjisBlob = SakuraIni.createConfigBlob('[Types]\r\nszTypeName=日本語\r\n', 'Shift_JIS');
    const sjisBytes = new Uint8Array(await sjisBlob.arrayBuffer());
    expect(sjisBytes[0]).not.toBe(0xef);
    // Shift_JIS で「日」は 0x93 0xFA
    const hasNichi = sjisBytes.some((b, i) => b === 0x93 && sjisBytes[i + 1] === 0xfa);
    expect(hasNichi).toBe(true);
  });

  it('parses [Types(0)]..[Types(N)] bulk type settings from sakura.ini and supports alias sections/keys', () => {
    const ini = SakuraIni.exportCommonSettingsToIni(DEFAULT_COMMON_SETTINGS, DEFAULT_TYPE_SETTINGS.slice(0, 3));
    const parsed = SakuraIni.parseCommonSettingsFromIni(ini);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.typeSettings).toBeDefined();
      expect(parsed.typeSettings!.length).toBe(3);
      expect(parsed.typeSettings![0].name).toBe(DEFAULT_TYPE_SETTINGS[0].name);
    }

    const aliasIni = [
      '[Types]',
      'szTypeName=AliasTest',
      'szTypeExts=alt',
      'bDispRuler=0',
      'bDispLINE=0',
      'szLineComment=--',
      'szBlockCommentFrom=/*',
      'szBlockCommentTo=*/',
      'bUseRegexKeyword=1',
      '[Type_Color]',
      'C[COM]=1,0,008000,efffff,0',
      'C[LNO]=1,0,808080,e0e0e0,0',
      '[Type_RegexKeyword]',
      'RxKey[000]=RK2,/^SELECT\\b/ki',
    ].join('\r\n');

    const aliasParsed = SakuraIni.parseTypeSettingFromIni(aliasIni);
    expect(aliasParsed).not.toBeNull();
    expect(aliasParsed!.showRuler).toBe(false);
    expect(aliasParsed!.showLineNumbers).toBe(false);
    expect(aliasParsed!.commentStyle?.line1).toBe('--');
    expect(aliasParsed!.commentStyle?.block1).toEqual({ start: '/*', end: '*/' });
    expect(aliasParsed!.colorSettings.comment.fg).toBe('#008000');
    expect(aliasParsed!.colorSettings.lineNumber.fg).toBe('#808080');
    expect(aliasParsed!.regexKeywords?.[0]).toMatchObject({
      pattern: '/^SELECT\\b/ki',
      colorName: '正規表現キーワード2',
    });
  });

  it('exports and round-trips authentic Ver. 2.4.3.7173 .key (Ver2 KeyBind) and .mnu (MM / CustMenu nCMIF) files', () => {
    const keyStr = SakuraIni.exportKeyBindingsToKey({ save: 'Ctrl+S', 'save-as': 'Shift+Ctrl+S', new: 'Ctrl+N' });
    expect(keyStr).toContain('// テキストエディタキー設定 Ver2 Count=2');
    expect(keyStr).toContain('[KeyBind]');
    expect(keyStr).toContain('KeyBind[000]=004E,0,0,FileNew,0,0,0,0,0,N');
    expect(keyStr).toContain('KeyBind[001]=0053,0,0,FileSave,FileSaveAsDialog,0,0,0,0,S');
    expect(keyStr).toContain('vStructureVersion=182');
    const parsedKey = SakuraIni.parseKeyBindingsFromKey(keyStr);
    expect(parsedKey).toEqual({ new: 'Ctrl+N', save: 'Ctrl+S', 'save-as': 'Shift+Ctrl+S' });

    const mnuTree = [
      {
        id: 'file',
        label: 'ファイル(F)',
        children: [
          { id: 'new', label: '新規作成(N)' },
          { id: 'sep-1', label: '---', isSeparator: true },
          { id: 'save', label: '上書き保存(S)' },
        ],
      },
    ];
    const mnuStr = SakuraIni.exportMainMenuToMnu(mnuTree);
    expect(mnuStr.startsWith('; メインメニュー設定 Ver1\r\n\r\n[MainMenu]\r\n')).toBe(true);
    expect(mnuStr).toContain('MM[000]=0,0,0,F,ファイル(F)');
    expect(mnuStr).toContain('MM[001]=1,1,30101,N,新規作成(N)');
    expect(mnuStr).toContain('MM[002]=1,2,0,,');
    expect(mnuStr).toContain('MM[003]=1,1,30103,S,上書き保存(S)');
    const parsedMnu = SakuraIni.parseMainMenuFromMnu(mnuStr);
    expect(parsedMnu).not.toBeNull();
    expect(parsedMnu![0].label).toBe('ファイル(F)');
    expect(parsedMnu![0].children?.[0].id).toBe('new');
    expect(parsedMnu![0].children?.[1].isSeparator).toBe(true);
    expect(parsedMnu![0].children?.[2].id).toBe('save');

    const custItems = [
      { id: 'undo', name: '元に戻す(U)' },
      { id: 'sep-0', name: '---', isSeparator: true },
      { id: 'copy', name: 'コピー(C)' },
    ];
    const custStr = SakuraIni.exportCustMenuToMnu(custItems, 1);
    expect(custStr.startsWith('; カスタムメニュー設定 Ver1\r\n\r\n[CustMenu]\r\n')).toBe(true);
    expect(custStr).toContain('szCMName[01]=カスタムメニュー1');
    expect(custStr).toContain('nCMIF[01][00]=30210');
    expect(custStr).toContain('cCMIK[01][00]=U');
    expect(custStr).toContain('nCMIF[01][01]=0');
    expect(custStr).toContain('nCMIF[01][02]=30602');
    const parsedCust = SakuraIni.parseCustMenuFromMnu(custStr);
    expect(parsedCust).not.toBeNull();
    expect(parsedCust!.length).toBe(3);
    expect(parsedCust![0].id).toBe('undo');
    expect(parsedCust![1].isSeparator).toBe(true);
    expect(parsedCust![2]).toEqual({ id: 'copy', name: 'コピー(C)' });

    // 本家 Ver. 2.4.3 Funccode_x.hsrc 実値による .mnu / .key 往復テスト
    const officialMnuInput = [
      '; メインメニュー設定 Ver1',
      '',
      '[MainMenu]',
      'MM[000]=0,0,0,F,ファイル(F)',
      'MM[001]=1,1,30150,P,印刷(P)...',
      'MM[002]=1,1,30119,W,開き直す(W)',
      'MM[003]=1,1,30185,R,ビューモード(R)',
      'MM[004]=0,0,0,E,編集(E)',
      'MM[005]=1,1,30210,U,元に戻す(U)',
      'MM[006]=1,1,30602,C,コピー(C)',
      'MM[007]=1,1,30814,H,半角カタカナ→全角ひらがな(H)',
      'MM[008]=1,1,31141,,折り返さない',
      'MM[009]=1,1,30901,F,検索(F)...',
      '',
    ].join('\r\n');
    const parsedOfficialMnu = SakuraIni.parseMainMenuFromMnu(officialMnuInput);
    expect(parsedOfficialMnu).not.toBeNull();
    const reExportedOfficialMnu = SakuraIni.exportMainMenuToMnu(parsedOfficialMnu!);
    expect(reExportedOfficialMnu).toContain('MM[001]=1,1,30150,P,印刷(P)...');
    expect(reExportedOfficialMnu).toContain('MM[002]=1,1,30119,W,開き直す(W)');
    expect(reExportedOfficialMnu).toContain('MM[003]=1,1,30185,R,ビューモード(R)');
    expect(reExportedOfficialMnu).toContain('MM[005]=1,1,30210,U,元に戻す(U)');
    expect(reExportedOfficialMnu).toContain('MM[006]=1,1,30602,C,コピー(C)');
    expect(reExportedOfficialMnu).toContain('MM[007]=1,1,30814,H,半角カタカナ→全角ひらがな(H)');
    expect(reExportedOfficialMnu).toContain('MM[008]=1,1,31141,,折り返さない');
    expect(reExportedOfficialMnu).toContain('MM[009]=1,1,30901,F,検索(F)...');

    // 本家 Ver. 2.4.3 .key 往復テスト（フェーズ1で修正・本家寄せした識別子を含む）
    const officialKeyInput = [
      '// テキストエディタキー設定 Ver2 Count=4',
      '',
      '[KeyBind]',
      'KeyBind[000]=0043,0,0,Copy,0,0,0,0,0,C',
      'KeyBind[001]=0050,0,0,Print,0,0,0,0,0,P',
      'KeyBind[002]=0052,0,0,FileReopen,0,ViewMode,0,0,0,R',
      'KeyBind[003]=005A,0,0,Undo,0,HanKataToZenHira,0,0,0,Z',
      '',
      '[Info]',
      'szVersion=2.4.3.7173',
      'vStructureVersion=182',
      '',
    ].join('\r\n');
    const parsedOfficialKey = SakuraIni.parseKeyBindingsFromKey(officialKeyInput);
    expect(parsedOfficialKey).not.toBeNull();
    expect(parsedOfficialKey).toEqual({
      copy: 'Ctrl+C',
      print: 'Ctrl+P',
      'ro-revert': 'Ctrl+R',
      'toggle-viewmode': 'Alt+R',
      undo: 'Ctrl+Z',
      'to-hira': 'Alt+Z',
    });
    const reExportedOfficialKey = SakuraIni.exportKeyBindingsToKey(parsedOfficialKey!);
    expect(reExportedOfficialKey).toContain('KeyBind[000]=0043,0,0,Copy,0,0,0,0,0,C');
    expect(reExportedOfficialKey).toContain('KeyBind[001]=0050,0,0,Print,0,0,0,0,0,P');
    expect(reExportedOfficialKey).toContain('KeyBind[002]=0052,0,0,FileReopen,0,ViewMode,0,0,0,R');
    expect(reExportedOfficialKey).toContain('KeyBind[003]=005A,0,0,Undo,0,HanKataToZenHira,0,0,0,Z');
  });

  it('round-trips official EOutlineType values for C/C++ (1), C++ (16), and FILETREE (20) without treating CODEMAX (17) as FILETREE', () => {
    const cppBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-cpp')!;
    const cCppIni = SakuraIni.exportTypeSettingToIni(cppBase);
    expect(cCppIni).toContain('nDefaultOutline=1\r\n');
    const cCppParsed = SakuraIni.parseTypeSettingFromIni(cCppIni, cppBase);
    expect(cCppParsed?.defaultOutline).toBe(1);
    expect(cCppParsed?.outlineRule).toBe('c_cpp');

    const cppOnly = { ...cppBase, outlineRule: 'cpp', defaultOutline: 16 };
    const cppOnlyIni = SakuraIni.exportTypeSettingToIni(cppOnly);
    expect(cppOnlyIni).toContain('nDefaultOutline=16\r\n');
    const cppOnlyParsed = SakuraIni.parseTypeSettingFromIni(cppOnlyIni, cppBase);
    expect(cppOnlyParsed?.defaultOutline).toBe(16);
    expect(cppOnlyParsed?.outlineRule).toBe('cpp');

    const fileTree = { ...cppBase, outlineRule: 'filetree', defaultOutline: 20 };
    const fileTreeIni = SakuraIni.exportTypeSettingToIni(fileTree);
    expect(fileTreeIni).toContain('nDefaultOutline=20\r\n');
    const fileTreeParsed = SakuraIni.parseTypeSettingFromIni(fileTreeIni, cppBase);
    expect(fileTreeParsed?.defaultOutline).toBe(20);
    expect(fileTreeParsed?.outlineRule).toBe('filetree');

    // 17 は本家 OUTLINE_CODEMAX（種別ではない）ため filetree 扱いにならないこと
    const codeMaxIni = cCppIni.replace('nDefaultOutline=1\r\n', 'nDefaultOutline=17\r\n');
    const codeMaxParsed = SakuraIni.parseTypeSettingFromIni(codeMaxIni, cppBase);
    expect(codeMaxParsed?.outlineRule).toBe('text');
  });

  it('parses real Sakura Editor 2.4.3.7173 exported C/C++.ini with nInts, [TypeEx], and [Info] vStructureVersion=182', () => {
    const realSakura243Ini = [
      '; タイプ別設定 Ver1',
      '',
      '[Types]',
      'C[BRC]=1,1,000080,f0fbff,0',
      'C[CMT]=1,0,008000,f0fbff,0',
      'C[EOL]=1,0,ff8000,f0fbff,0',
      'C[KW1]=1,0,ff0000,f0fbff,0',
      'C[LNO]=1,0,ff0000,efefef,0',
      'C[MRK]=1,0,f0fbff,c08000,0',
      'C[NUM]=1,0,0000eb,f0fbff,0',
      'C[TXT]=1,0,000000,f0fbff,0',
      'bAutoIndent=1',
      'bInsSpace=0',
      'bUseRegexKeyword=0',
      'nInts=2,10240,0,4,0,-1,0,1,1,0,0,0',
      'nLineSpace=1',
      'nTextWrapMethod=0',
      'szBlockCommentFrom=/*',
      'szBlockCommentFrom2=#if 0',
      'szBlockCommentTo=*/',
      'szBlockCommentTo2=#endif',
      'szLineComment=//',
      'szTypeExts=c,cpp,h',
      'szTypeName=C/C++',
      '',
      '[TypeEx]',
      'szKeywordCase[1]=1',
      'szKeywordFile[1]=C／C++.kwd',
      'szKeyword[1]=C/C++',
      '',
      '[Info]',
      'szVersion=2.4.3.7173',
      'vStructureVersion=182',
    ].join('\r\n');

    const parsed = SakuraIni.parseTypeSettingFromIni(realSakura243Ini);
    expect(parsed).not.toBeNull();
    expect(parsed!.name).toBe('C/C++');
    expect(parsed!.extensions).toBe('c,cpp,h');
    expect(parsed!.wrapConfig).toEqual({ wrapMode: 'none', wrapColumn: 10240, tabSize: 4 });
    expect(parsed!.keywordSet1).toBe('C/C++');
    expect(parsed!.commentStyle?.block1).toEqual({ start: '/*', end: '*/' });
    expect(parsed!.commentStyle?.block2).toEqual({ start: '#if 0', end: '#endif' });
    expect(parsed!.commentStyle?.line1).toBe('//');
    expect(parsed!.colorSettings.lineNumber.fg).toBe('#0000ff'); // ff0000 BBGGRR -> #0000ff
    expect(parsed!.colorSettings.number.fg).toBe('#eb0000');     // 0000eb BBGGRR -> #eb0000
    expect(parsed!.colorSettings.bracket.bold).toBe(true);
  });

  it('normalizes bare regex patterns into Sakura bregonig /.../k format on export and places RxKey before bAutoIndent', () => {
    const base = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-text')!;
    const ini = SakuraIni.exportTypeSettingToIni({
      ...base,
      useRegexKeywords: true,
      regexKeywords: [
        { id: 'r1', pattern: '^TODO:.*$', colorName: '正規表現キーワード1' },
        { id: 'r2', pattern: '/https?:\\/\\/.+/k', colorName: 'URL' },
      ],
    });
    expect(ini).toContain('RxKey[000]=RK1,/^TODO:.*$/k');
    expect(ini).toContain('RxKey[001]=URL,/https?:\\/\\/.+/k');
    expect(ini.indexOf('RxKey[000]=')).toBeLessThan(ini.indexOf('bAutoIndent='));
  });

  it('matches authentic Sakura Editor 32-bit Ver. 2.4.3.7173 exports for テキスト, C/C++, and HTML', () => {
    expect(SakuraIni.sanitizeConfigFileName('C/C++')).toBe('C／C++');

    const textType = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-text')!;
    const cppType = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-cpp')!;
    const htmlType = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-html')!;

    const textIni = SakuraIni.exportTypeSettingToIni(textType, { typeIndex: 1 });
    expect(textIni).toContain('id=1\r\n');
    expect(textIni).toContain('nInts=1,120,0,4,-1,-1,0,1,1,0,0,0\r\n');
    expect(textIni).toContain('nDefaultOutline=3\r\n');
    expect(textIni).toContain('bUseRegexKeyword=1\r\n');
    expect(textIni).toContain('RxKey[000]=URL,/(?<=")(\\b[a-zA-Z]:|\\B\\\\\\\\)[^"\\r\\n]*/k\r\n');
    expect(textIni).toContain('RxKey[001]=URL,/(\\b[a-zA-Z]:\\\\|\\B\\\\\\\\)[\\w\\-_.\\\\\\/$%~]*/k\r\n');
    expect(textIni).toContain('C[BRC]=0,1,000080,f0fbff,0\r\n');
    expect(textIni).toContain('C[SQT]=0,0,808040,f0fbff,0\r\n');
    expect(textIni).toContain('C[WQT]=0,0,400080,f0fbff,0\r\n');
    expect(textIni).toContain('C[RK1]=0,0,ff0000,f0fbff,0\r\n');
    expect(textIni).toContain('lfFaceName=\r\n');
    expect(textIni).toContain('szTabViewString=^       \r\n');
    expect(textIni).toContain('szTypeExts=txt,log,1st,err,ps\r\n');
    expect(textIni).not.toContain('[TypeEx]');

    const cppIni = SakuraIni.exportTypeSettingToIni(cppType, { typeIndex: 2 });
    expect(cppIni).toContain('id=2\r\n');
    expect(cppIni).toContain('nInts=2,10240,0,4,0,-1,0,1,1,0,0,0\r\n');
    expect(cppIni).toContain('nDefaultOutline=1\r\n');
    expect(cppIni).toContain('nSmartIndent=1\r\n');
    expect(cppIni).toContain('bStringLineOnly=1\r\n');
    expect(cppIni).toContain('C[BRC]=1,1,000080,f0fbff,0\r\n');
    expect(cppIni).toContain('C[NUM]=1,0,0000eb,f0fbff,0\r\n');
    expect(cppIni).toContain('C[SQT]=1,0,808040,f0fbff,0\r\n');
    expect(cppIni).toContain('C[WQT]=1,0,400080,f0fbff,0\r\n');
    expect(cppIni).toContain('szBlockCommentFrom2=#if 0\r\n');
    expect(cppIni).toContain('szBlockCommentTo2=#endif\r\n');
    expect(cppIni).toContain('[TypeEx]\r\nszKeywordCase[1]=1\r\nszKeywordFile[1]=C／C++.kwd\r\nszKeyword[1]=C/C++\r\n');

    const htmlIni = SakuraIni.exportTypeSettingToIni(htmlType, { typeIndex: 3 });
    expect(htmlIni).toContain('id=3\r\n');
    expect(htmlIni).toContain('nInts=3,10240,0,4,1,-1,2,1,1,0,0,0\r\n');
    expect(htmlIni).toContain('nDefaultOutline=10\r\n');
    expect(htmlIni).toContain('bStringLineOnly=1\r\n');
    expect(htmlIni).toContain('C[BRC]=0,1,000080,f0fbff,0\r\n');
    expect(htmlIni).toContain('C[NUM]=0,0,0000eb,f0fbff,0\r\n');
    expect(htmlIni).toContain('C[SQT]=1,0,808040,f0fbff,0\r\n');
    expect(htmlIni).toContain('C[WQT]=1,0,400080,f0fbff,0\r\n');
    expect(htmlIni).toContain('szTypeExts=html,htm,shtml,plg\r\n');
    expect(htmlIni).toContain('[TypeEx]\r\nszKeywordCase[1]=0\r\nszKeywordFile[1]=HTML.kwd\r\nszKeyword[1]=HTML\r\n');
    expect(textIni.endsWith('vStructureVersion=182\r\n\r\n')).toBe(true);
    expect(cppIni.endsWith('vStructureVersion=182\r\n\r\n')).toBe(true);
    expect(htmlIni.endsWith('vStructureVersion=182\r\n\r\n')).toBe(true);

    const cppKw = DEFAULT_COMMON_SETTINGS.keyword.sets.find((s) => s.name === 'C/C++')!;
    const htmlKw = DEFAULT_COMMON_SETTINGS.keyword.sets.find((s) => s.name === 'HTML')!;
    const cppKwd = SakuraIni.exportKeywordsToKwd(cppKw.name, cppKw.keywords, cppKw.caseSensitive);
    const htmlKwd = SakuraIni.exportKeywordsToKwd(htmlKw.name, htmlKw.keywords, htmlKw.caseSensitive);
    expect(cppKwd.startsWith('// C/C++ キーワード定義ファイル\r\n// CASE=True\r\n\r\n#define\r\n')).toBe(true);
    expect(htmlKwd.startsWith('// HTML キーワード定義ファイル\r\n// CASE=False\r\n\r\n_blank\r\n')).toBe(true);
    expect(cppKw.keywords.length).toBe(149);
    expect(htmlKw.keywords.length).toBe(252);

    // 紐付き .kwd 自動出力の検証
    expect(SakuraIni.exportLinkedKeywordFiles(textType)).toHaveLength(0);
    const cppLinked = SakuraIni.exportLinkedKeywordFiles(cppType);
    expect(cppLinked).toHaveLength(1);
    expect(cppLinked[0].fileName).toBe('C／C++.kwd');
    expect(cppLinked[0].content).toBe(cppKwd);
    const htmlLinked = SakuraIni.exportLinkedKeywordFiles(htmlType);
    expect(htmlLinked).toHaveLength(1);
    expect(htmlLinked[0].fileName).toBe('HTML.kwd');
    expect(htmlLinked[0].content).toBe(htmlKwd);

    // タイプ別フォント ON 時は単一フォント名1種類のみ lfFaceName に出力し、OFF 時は空文字
    const customFontIni = SakuraIni.exportTypeSettingToIni({
      ...cppType,
      useTypeFont: true,
      typeFontFaceName: "'ＭＳ ゴシック', 'BIZ UDGothic', monospace",
      fontSize: 12,
    });
    expect(customFontIni).toContain('bUseTypeFont=1\r\n');
    expect(customFontIni).toContain('lfFaceName=ＭＳ ゴシック\r\n');
    expect(customFontIni).toContain('nPointSize=120\r\n');

    // アウトラインルールファイル (OUTLINE_FILE=12) の INI & .rule 出力・復元
    const mdType = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-md')!;
    const mdIni = SakuraIni.exportTypeSettingToIni(mdType);
    expect(mdIni).toContain('nDefaultOutline=12\r\n');
    expect(mdIni).toContain('szOutlineRuleFilename=Markdown.rule\r\n');
    const mdRuleFile = SakuraIni.exportOutlineRuleFile(mdType);
    expect(mdRuleFile).not.toBeNull();
    expect(mdRuleFile!.fileName).toBe('Markdown.rule');
    expect(mdRuleFile!.content).toContain(';Mode=Regex\r\n');
    expect(mdRuleFile!.content).toContain('^#\\s+(.*)$ /// $1,Lv=1\r\n');

    const mdRestored = SakuraIni.parseTypeSettingFromIni(mdIni);
    expect(mdRestored!.defaultOutline).toBe(12);
    expect(mdRestored!.outlineRule).toBe('file');
    expect(mdRestored!.outlineRuleFilename).toBe('Markdown.rule');

    // テキスト・C/C++・HTML は標準ルール (ルールファイル出力なし)
    expect(SakuraIni.exportOutlineRuleFile(textType)).toBeNull();
    expect(SakuraIni.exportOutlineRuleFile(cppType)).toBeNull();
    expect(SakuraIni.exportOutlineRuleFile(htmlType)).toBeNull();
  });

  it('round-trips extended TypeSettingDialog controls (wordWrap, kinsoku flags, default encoding, gutter separator)', () => {
    const baseText = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-text')!;
    const customized = {
      ...baseText,
      wordWrap: true,
      kinsokuHeadFlag: true,
      kinsokuTailFlag: true,
      kinsokuRetFlag: true,
      kinsokuHideFlag: true,
      kinsokuKutoFlag: true,
      kinsokuHead: '、。）」』',
      kinsokuTail: '（「『',
      kinsokuKuto: '、。,.',
      stringEscape: 'PL/SQL言語風 ""',
      stringLineOnly: true,
      stringEndLine: true,
      autoIndentZenSpace: false,
      rtrimPrevLine: true,
      defaultCodetype: 0, // SJIS
      defaultEoltype: 3,  // LF
      defaultBom: true,
      priorCesu8: true,
      useDocumentIcon: true,
      lineNumWidth: 4,
      lineTermType: 2,    // 任意文字
      lineTermChar: '|',
    };

    const ini = SakuraIni.exportTypeSettingToIni(customized, { typeIndex: 0 });
    expect(ini).toContain('nInts=0,120,0,4,-1,-1,1,1,2,1,0,0\r\n');
    expect(ini).toContain('bKinsokuHead=1\r\n');
    expect(ini).toContain('bKinsokuTail=1\r\n');
    expect(ini).toContain('bKinsokuRet=1\r\n');
    expect(ini).toContain('bKinsokuHide=1\r\n');
    expect(ini).toContain('bKinsokuKuto=1\r\n');
    expect(ini).toContain('bStringEndLine=1\r\n');
    expect(ini).toContain('bAutoIndent_ZENSPACE=0\r\n');
    expect(ini).toContain('bRTrimPrevLine=1\r\n');
    expect(ini).toContain('eDefaultCodetype=0\r\n');
    expect(ini).toContain('eDefaultEoltype=3\r\n');
    expect(ini).toContain('bDefaultBom=1\r\n');
    expect(ini).toContain('bPriorCesu8=1\r\n');
    expect(ini).toContain('bUseDocumentIcon=1\r\n');
    expect(ini).toContain('nLineNumWidth=4\r\n');
    expect(ini).toContain('cLineTermChar=|\r\n');

    const parsed = SakuraIni.parseTypeSettingFromIni(ini, baseText)!;
    expect(parsed).not.toBeNull();
    expect(parsed.wordWrap).toBe(true);
    expect(parsed.kinsokuHeadFlag).toBe(true);
    expect(parsed.kinsokuTailFlag).toBe(true);
    expect(parsed.kinsokuRetFlag).toBe(true);
    expect(parsed.kinsokuHideFlag).toBe(true);
    expect(parsed.kinsokuKutoFlag).toBe(true);
    expect(parsed.kinsokuHead).toBe('、。）」』');
    expect(parsed.kinsokuTail).toBe('（「『');
    expect(parsed.kinsokuKuto).toBe('、。,.');
    expect(parsed.stringEscape).toBe('PL/SQL言語風 ""');
    expect(parsed.stringLineOnly).toBe(true);
    expect(parsed.stringEndLine).toBe(true);
    expect(parsed.autoIndentZenSpace).toBe(false);
    expect(parsed.rtrimPrevLine).toBe(true);
    expect(parsed.defaultCodetype).toBe(0);
    expect(parsed.defaultEoltype).toBe(3);
    expect(parsed.defaultBom).toBe(true);
    expect(parsed.priorCesu8).toBe(true);
    expect(parsed.useDocumentIcon).toBe(true);
    expect(parsed.lineNumWidth).toBe(4);
    expect(parsed.lineTermType).toBe(2);
    expect(parsed.lineTermChar).toBe('|');
  });

  it('preserves C[CBK] without overwrite by C[UND]/C[EBK] and round-trips Hokan settings (C17)', () => {
    const baseText = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-text')!;
    const sourceIni = [
      '; タイプ別設定 Ver1',
      '',
      '[Types]',
      'C[CBK]=0,0,000000,80ffff,0',
      'C[EBK]=0,0,112233,f3f3f3,0',
      'C[LNO]=1,0,ff0000,efefef,0',
      'C[TXT]=1,0,000000,f0fbff,0',
      'C[UND]=1,0,ff0000,f0fbff,0',
      'bHokanLoHiCase=1',
      'bUseHokanByFile=0',
      'bUseHokanByKeyword=1',
      'szHokanFile=custom_words.txt',
      'szTypeExts=txt',
      'szTypeName=テキスト',
    ].join('\r\n');

    const parsed = SakuraIni.parseTypeSettingFromIni(sourceIni, baseText)!;
    expect(parsed.colorSettings.currentLine.show).toBe(false);
    expect(parsed.colorSettings.currentLine.fg).toBe('#000000');
    expect(parsed.colorSettings.currentLine.bg).toBe('#ffff80');
    expect(parsed.colorSettings.lineNumber.show).toBe(true);
    expect(parsed.colorSettings.lineNumber.fg).toBe('#0000ff');
    expect(parsed.useHokanByFile).toBe(false);
    expect(parsed.useHokanByKeyword).toBe(true);
    expect(parsed.hokanLoHiCase).toBe(true);
    expect(parsed.hokanFile).toBe('custom_words.txt');

    const reExported = SakuraIni.exportTypeSettingToIni(parsed, { typeIndex: 0 });
    expect(reExported).toContain('C[CBK]=0,0,000000,80ffff,0\r\n');
    expect(reExported).toContain('C[EBK]=0,0,112233,f3f3f3,0\r\n');
    expect(reExported).toContain('C[LNO]=1,0,ff0000,efefef,0\r\n');
    expect(reExported).toContain('C[UND]=1,0,ff0000,f0fbff,0\r\n');
    expect(reExported).toContain('bHokanLoHiCase=1\r\n');
    expect(reExported).toContain('bUseHokanByFile=0\r\n');
    expect(reExported).toContain('bUseHokanByKeyword=1\r\n');
    expect(reExported).toContain('szHokanFile=custom_words.txt\r\n');
  });

  it('maps nDefaultCharCode=6 to UTF-16BE and falls back on unsupported 5=UTF-7 (C16)', () => {
    const iniUtf16Be = '[File]\r\nnDefaultCharCode=6\r\n';
    const resBe = SakuraIni.parseCommonSettingsFromIni(iniUtf16Be);
    expect(resBe.ok).toBe(true);
    if (resBe.ok) {
      expect(resBe.settings.file.defaultEncoding).toBe('UTF-16BE');
    }

    const iniUtf7 = '[File]\r\nnDefaultCharCode=5\r\n';
    const resUtf7 = SakuraIni.parseCommonSettingsFromIni(iniUtf7);
    expect(resUtf7.ok).toBe(true);
    if (resUtf7.ok) {
      expect(resUtf7.settings.file.defaultEncoding).toBe(DEFAULT_COMMON_SETTINGS.file.defaultEncoding);
    }
  });

  it('parses .kwd // CASE=False header and [TypeEx] metadata accurately (C18)', () => {
    const kwdContent = '// HTML キーワード定義ファイル\r\n// CASE=False\r\n\r\ndiv\r\nspan\r\n';
    const parsedKwd = SakuraIni.parseKwdFile(kwdContent);
    expect(parsedKwd.caseSensitive).toBe(false);
    expect(parsedKwd.keywords).toEqual(['div', 'span']);

    const typeIni = [
      '[Types]',
      'szTypeName=HTML',
      '[TypeEx]',
      'szKeywordCase[1]=0',
      'szKeywordFile[1]=HTML.kwd',
      'szKeyword[1]=HTML',
    ].join('\r\n');
    expect(SakuraIni.parseTypeExKeywordMetadata(typeIni)).toEqual([
      { slot: 1, name: 'HTML', fileName: 'HTML.kwd', caseSensitive: false },
    ]);
  });

  it('round-trips multiple shortcuts per command and explicit all-zero unbind rows in .key (C19)', () => {
    const keyFile = [
      '// テキストエディタキー設定 Ver2 Count=3',
      '',
      '[KeyBind]',
      'KeyBind[000]=0043,0,0,Copy,0,0,0,0,0,C',
      'KeyBind[001]=0077,Copy,0,0,0,0,0,0,0,F8',
      'KeyBind[002]=0078,0,0,0,0,0,0,0,0,F9',
    ].join('\r\n');

    const detailed = SakuraIni.parseKeyBindingsDetailed(keyFile);
    expect(detailed).not.toBeNull();
    expect(detailed!.multiKeyBindings['copy']).toEqual(['Ctrl+C', 'F8']);
    expect(detailed!.unboundKeys).toContain('F9');

    const reExported = SakuraIni.exportKeyBindingsToKey(detailed!.keyBindings, {
      multiKeyBindings: detailed!.multiKeyBindings,
      unboundKeys: detailed!.unboundKeys,
    });
    expect(reExported).toContain('KeyBind[000]=0043,0,0,Copy,0,0,0,0,0,C\r\n');
    expect(reExported).toContain('KeyBind[001]=0077,Copy,0,0,0,0,0,0,0,F8\r\n');
    expect(reExported).toContain('KeyBind[002]=0078,0,0,0,0,0,0,0,0,F9\r\n');
  });

  it('reassigns keys away from existing commands, suppresses defaults for unbound keys, and keeps unrelated bindings on .key import (C19)', () => {
    const existing = {
      keyBindings: {
        paste: 'Ctrl+V',
        copy: 'F8',
        save: 'Ctrl+S',
        undo: 'Ctrl+Z',
        'to-kana': 'Ctrl+F9',
      },
      multiKeyBindings: {
        paste: ['Ctrl+V', 'F9'],
        copy: ['F8'],
        save: ['Ctrl+S'],
        undo: ['Ctrl+Z'],
        'to-kana': ['Ctrl+F9'],
      },
      unboundKeys: ['F1'],
    };

    const keyFile = [
      '// テキストエディタキー設定 Ver2 Count=3',
      '',
      '[KeyBind]',
      'KeyBind[000]=0056,0,0,Copy,0,0,0,0,0,V',
      'KeyBind[001]=0077,Copy,0,0,0,0,0,0,0,F8',
      'KeyBind[002]=0078,0,0,0,0,0,0,0,0,F9',
    ].join('\r\n');

    const parsed = SakuraIni.parseKeyBindingsDetailed(keyFile);
    expect(parsed).not.toBeNull();

    const merged = SakuraIni.mergeImportedKeyBindings(existing, parsed!);

    // 今回再割当て・解除されたキーは既存の別コマンド（paste / to-kana）から完全に除去される
    expect(merged.keyBindings['paste']).toBeUndefined();
    expect(merged.multiKeyBindings?.['paste']).toBeUndefined();
    expect(merged.keyBindings['to-kana']).toBeUndefined();
    expect(merged.multiKeyBindings?.['to-kana']).toBeUndefined();

    // 今回割り当てたキーは Copy に集約される
    expect(merged.multiKeyBindings?.['copy']).toEqual(['Ctrl+V', 'F8']);
    expect(merged.keyBindings['copy']).toBe('F8');

    // 無関係な既存割り当ておよび既存の無関係な解除キーは保持される
    expect(merged.keyBindings['save']).toBe('Ctrl+S');
    expect(merged.multiKeyBindings?.['save']).toEqual(['Ctrl+S']);
    expect(merged.keyBindings['undo']).toBe('Ctrl+Z');
    expect(merged.multiKeyBindings?.['undo']).toEqual(['Ctrl+Z']);

    const unboundNormSet = new Set((merged.unboundKeys || []).map(normalizeShortcutCombo));
    expect(unboundNormSet.has('F1')).toBe(true);
    expect(unboundNormSet.has('F9')).toBe(true);
    expect(unboundNormSet.has('CTRL+F9')).toBe(true);
    expect(unboundNormSet.has('SHIFT+F9')).toBe(true);
    expect(unboundNormSet.has('CTRL+V')).toBe(false);
    expect(unboundNormSet.has('F8')).toBe(false);

    // App.tsx と同一順序のショートカット解決（multiKeyBindings -> keyBindings -> unboundKeys -> defaultMap）
    const resolveShortcut = (
      state: { keyBindings: Record<string, string>; multiKeyBindings?: Record<string, string[]>; unboundKeys?: string[] },
      combo: string
    ): string | null => {
      const upper = normalizeShortcutCombo(combo);
      if (state.multiKeyBindings) {
        for (const [cmdId, list] of Object.entries(state.multiKeyBindings)) {
          if (list.some((sc) => sc && normalizeShortcutCombo(sc) === upper)) return cmdId;
        }
      }
      for (const [cmdId, boundKey] of Object.entries(state.keyBindings)) {
        if (boundKey && normalizeShortcutCombo(boundKey) === upper) return cmdId;
      }
      if (state.unboundKeys?.some((sc) => sc && normalizeShortcutCombo(sc) === upper)) {
        return null;
      }
      const defaults: Record<string, string> = {
        'CTRL+V': 'paste',
        'F8': 'copy',
        'F9': 'paste',
        'CTRL+F9': 'to-kana',
        'CTRL+S': 'save',
      };
      return defaults[upper] ?? null;
    };

    expect(resolveShortcut(merged, 'Ctrl+V')).toBe('copy');
    expect(resolveShortcut(merged, 'F8')).toBe('copy');
    expect(resolveShortcut(merged, 'F9')).toBeNull();
    expect(resolveShortcut(merged, 'Ctrl+F9')).toBeNull();
    expect(resolveShortcut(merged, 'Ctrl+S')).toBe('save');

    // localStorage 保存・再読込時の sanitizeCommonSettings でも既定 paste=Ctrl+V や to-kana=Ctrl+F9 が復活しない
    const restored = sanitizeCommonSettings({
      ...DEFAULT_COMMON_SETTINGS,
      keyBindings: merged.keyBindings,
      multiKeyBindings: merged.multiKeyBindings,
      unboundKeys: merged.unboundKeys,
    });
    expect(restored.keyBindings['paste']).toBeUndefined();
    expect(restored.keyBindings['to-kana']).toBeUndefined();
    expect(restored.multiKeyBindings?.['copy']).toEqual(['Ctrl+V', 'F8']);
    expect(resolveShortcut(restored, 'Ctrl+V')).toBe('copy');
    expect(resolveShortcut(restored, 'F9')).toBeNull();
    expect(resolveShortcut(restored, 'Ctrl+F9')).toBeNull();
    expect(resolveShortcut(restored, 'Ctrl+S')).toBe('save');
  });

  it('keeps remaining unrelated shortcuts on affected commands and unbinds re-assigned keys from unboundKeys (C19)', () => {
    const existing = {
      keyBindings: {
        paste: 'Ctrl+V',
        copy: 'F8',
      },
      multiKeyBindings: {
        paste: ['Ctrl+V', 'Shift+Ins'],
        copy: ['Ctrl+C', 'F8'],
        'custom-multi-only': ['Alt+K'],
      },
      unboundKeys: ['Ctrl+V', 'F1'],
    };

    const partialKeyFile = [
      '// テキストエディタキー設定 Ver2 Count=1',
      '',
      '[KeyBind]',
      'KeyBind[000]=0056,0,0,Copy,0,0,0,0,0,V',
    ].join('\r\n');

    const parsed = SakuraIni.parseKeyBindingsDetailed(partialKeyFile);
    expect(parsed).not.toBeNull();

    const merged = SakuraIni.mergeImportedKeyBindings(existing, parsed!);
    expect(merged.multiKeyBindings?.['paste']).toEqual(['Shift+Ins']);
    expect(merged.keyBindings['paste']).toBe('Shift+Ins');
    expect(merged.multiKeyBindings?.['copy']).toEqual(['Ctrl+C', 'F8', 'Ctrl+V']);
    expect(merged.keyBindings['copy']).toBe('Ctrl+V');
    expect(merged.multiKeyBindings?.['custom-multi-only']).toEqual(['Alt+K']);
    expect(merged.keyBindings['custom-multi-only']).toBe('Alt+K');

    const unboundNormSet = new Set((merged.unboundKeys || []).map(normalizeShortcutCombo));
    expect(unboundNormSet.has('CTRL+V')).toBe(false);
    expect(unboundNormSet.has('F1')).toBe(true);
  });

  it('round-trips nLineCommentColumn1..3 in type INI and preserves m<delim>...<delim> regex patterns (C25 + C28)', () => {
    const cobolBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-cobol')!;
    const custom = {
      ...cobolBase,
      commentStyle: { line1: '*', line2: '*>', line3: '//' },
      lineCommentColumn1: 6,
      lineCommentColumn2: -1,
      lineCommentColumn3: 0,
      useRegexKeywords: true,
      regexKeywords: [{ id: 'r1', pattern: 'm#https?://example\\.com#k', colorName: '正規表現キーワード1' }],
    };

    const ini = SakuraIni.exportTypeSettingToIni(custom, { typeIndex: 5 });
    expect(ini).toContain('nLineCommentColumn=6\r\n');
    expect(ini).toContain('nLineCommentColumn2=-1\r\n');
    expect(ini).toContain('nLineCommentColumn3=0\r\n');
    expect(ini).toContain('RxKey[000]=RK1,m#https?://example\\.com#k\r\n');

    const restored = SakuraIni.parseTypeSettingFromIni(ini, cobolBase)!;
    expect(restored.lineCommentColumn1).toBe(6);
    expect(restored.lineCommentColumn2).toBe(-1);
    expect(restored.lineCommentColumn3).toBe(0);
    expect(restored.regexKeywords?.[0].pattern).toBe('m#https?://example\\.com#k');
  });

  it('maps JIS 106/109 OEM VK keys without =/- collision, round-trips Ctrl+[, and maps all major commands (C30)', () => {
    // 1. '-' and '=' must NOT collide on (0x00BD, modIndex=2)
    const parsedMinus = parseShortcutToSakuraVk('Ctrl+-');
    const parsedEqual = parseShortcutToSakuraVk('Ctrl+=');
    expect(parsedMinus).toEqual({ vkCode: 0x00bd, keyLabel: '-', modIndex: 2 });
    expect(parsedEqual).toEqual({ vkCode: 0x00bd, keyLabel: '-', modIndex: 3 }); // Shift+Ctrl+-

    // 2. All JIS 106/109 OEM symbol keys round-trip cleanly via sakuraVkToShortcutString
    const oemPairs: Array<[string, number]> = [
      ['-', 0x00bd],
      ['^', 0x00de],
      ['\\', 0x00dc],
      ['@', 0x00c0],
      ['[', 0x00db],
      [';', 0x00bb],
      [':', 0x00ba],
      [']', 0x00dd],
      [',', 0x00bc],
      ['.', 0x00be],
      ['/', 0x00bf],
    ];
    for (const [sym, expectedVk] of oemPairs) {
      const parsed = parseShortcutToSakuraVk(`Ctrl+${sym}`);
      expect(parsed?.vkCode).toBe(expectedVk);
      expect(parsed?.modIndex).toBe(2);
      expect(sakuraVkToShortcutString(expectedVk, 2)).toBe(`Ctrl+${sym}`);
    }

    // 3. Round-trip Ctrl+[ for match-bracket / bracket-pair through .key export & parse
    const keyFile = SakuraIni.exportKeyBindingsToKey({
      'match-bracket': 'Ctrl+[',
      'del-line': 'Ctrl+Shift+L',
      'copy-crlf': 'Shift+F8',
      'inc-search': 'Ctrl+I',
      'tag-jump': 'F12',
      redraw: 'F5',
    });
    expect(keyFile).toContain('00DB,0,0,BracketPair,0,0,0,0,0,[');
    expect(keyFile).toContain('DeleteLine');
    expect(keyFile).toContain('CopyCRLF');
    expect(keyFile).toContain('ISearchNext');
    expect(keyFile).toContain('TagJump');
    expect(keyFile).toContain('ReDraw');

    const parsedKey = SakuraIni.parseKeyBindingsFromKey(keyFile);
    expect(parsedKey).not.toBeNull();
    expect(parsedKey!['bracket-pair']).toBe('Ctrl+[');
    expect(parsedKey!['del-line']).toBe('Shift+Ctrl+L');
    expect(parsedKey!['copy-crlf']).toBe('Shift+F8');
    expect(parsedKey!['inc-search']).toBe('Ctrl+I');
    expect(parsedKey!['tag-jump']).toBe('F12');
    expect(parsedKey!['redraw']).toBe('F5');

    // 4. All major commands resolve cleanly and SAKURA_FUNCTION_TABLE has zero duplicate codes/enums/macros
    const majorCommands = [
      'del-line', 'copy-crlf', 'select-word', 'inc-search', 'tag-jump', 'redraw',
      'dup-line', 'del-to-end', 'cut-to-end', 'word-del', 'word-del-start', 'word-del-end',
      'go-top', 'go-end', 'select-line', 'sort-asc', 'sort-desc', 'merge-dup',
      'ltrim', 'rtrim', 'tab-to-space', 'space-to-tab', 'trim-head', 'trim-tail',
      'remove-dup', 'match-bracket', 'bm-toggle', 'diff-cmp', 'macro-play',
    ];
    for (const cmd of majorCommands) {
      const entry = webIdToSakuraEntry(cmd);
      expect(entry, `missing Sakura mapping for ${cmd}`).toBeDefined();
      expect(sakuraTokenToWebEntry(entry!.code)?.code).toBe(entry!.code);
      expect(sakuraTokenToWebEntry(entry!.macroName)?.code).toBe(entry!.code);
      expect(sakuraTokenToWebEntry(entry!.enumName)?.code).toBe(entry!.code);
    }

    const codes = new Set<number>();
    const enums = new Set<string>();
    const macros = new Set<string>();
    for (const entry of SAKURA_FUNCTION_TABLE) {
      expect(codes.has(entry.code), `duplicate code ${entry.code}`).toBe(false);
      expect(enums.has(entry.enumName), `duplicate enum ${entry.enumName}`).toBe(false);
      expect(macros.has(entry.macroName.toLowerCase()), `duplicate macro ${entry.macroName}`).toBe(false);
      codes.add(entry.code);
      enums.add(entry.enumName);
      macros.add(entry.macroName.toLowerCase());
    }
  });

  it('preserves trailing whitespace and outer quotes in INI values, handles nInts-only & -1 keyword index, and round-trips Edit flags (S29)', () => {
    const ini = [
      '[Format]',
      'szInyouKigou=> ',
      'szDateFormat="yyyy/MM/dd"',
      '[Edit]',
      'bCopyLineWhenNoSelection=0',
      'bConvertEolOnPaste=1',
    ].join('\r\n');
    const parsed = SakuraIni.parseCommonSettingsFromIni(ini);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.settings.format.quoteString).toBe('> ');
      expect(parsed.settings.format.dateFormat).toBe('"yyyy/MM/dd"');
      expect(parsed.settings.edit.copyLineWhenNoSelection).toBe(false);
      expect(parsed.settings.edit.convertEolOnPaste).toBe(true);

      const reExported = SakuraIni.exportCommonSettingsToIni(parsed.settings);
      expect(reExported).toContain('bCopyLineWhenNoSelection=0\r\n');
      expect(reExported).toContain('bConvertEolOnPaste=1\r\n');
    }

    // nInts-only type section must be recognized and explicit -1 keyword index must clear base keywordSet1
    const cppBase = DEFAULT_TYPE_SETTINGS.find((t) => t.id === 'type-cpp')!;
    expect(cppBase.keywordSet1).toBe('C/C++');
    const nIntsOnly = '[Types]\r\nnInts=2,96,0,8,-1,-1,0,1,1,0,0,0\r\n';
    const parsedType = SakuraIni.parseTypeSettingFromIni(nIntsOnly, cppBase);
    expect(parsedType).not.toBeNull();
    expect(parsedType!.wrapConfig.wrapColumn).toBe(96);
    expect(parsedType!.wrapConfig.tabSize).toBe(8);
    expect(parsedType!.keywordSet1).toBe('');
    expect(parsedType!.keywordSets2to10?.[0]).toBe('');
    expect(cppBase.stringEndLine).toBe(false);
  });

  it('parses trailing + shortcuts and avoids bloating unboundKeys with non-default 0 slots (C54)', () => {
    expect(parseShortcutToSakuraVk('+')).toEqual({ vkCode: 0x00bb, keyLabel: ';', modIndex: 1 });
    expect(parseShortcutToSakuraVk('Ctrl++')).toEqual({ vkCode: 0x00bb, keyLabel: ';', modIndex: 3 });

    const keyFile = [
      '// テキストエディタキー設定 Ver2 Count=2',
      '',
      '[KeyBind]',
      'KeyBind[000]=004E,0,0,FileNew,0,0,0,0,0,N',
      'KeyBind[001]=0053,0,0,FileSave,0,0,0,0,0,S',
    ].join('\r\n');

    const detailed = SakuraIni.parseKeyBindingsDetailed(keyFile);
    expect(detailed).not.toBeNull();
    // On N row: none of the other 7 modifier slots are known defaults -> none added
    // On S row: only Shift+Ctrl+S (save-as) and Ctrl+Alt+S (wrap-col) are known defaults
    expect(detailed!.unboundKeys).toEqual(['Shift+Ctrl+S', 'Ctrl+Alt+S']);
  });
});
