import { describe, it, expect } from 'vitest';
import { SakuraIni, cssHexToSakuraBgr, sakuraBgrToCssHex } from '../SakuraIni';
import { DEFAULT_TYPE_SETTINGS } from '../TypeSettingsModel';
import { DEFAULT_COMMON_SETTINGS } from '../CommonSettingsModel';

describe('SakuraIni (Ver. 2.4.3 authentic compatibility)', () => {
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
    expect(ini).toContain('nInts=0,80,0,2,-1,-1,0,1,1,0,0,0');
    // 本家 Ver. 2.4.3.7173 正式識別子 (CMT / LNO / MRK / NUM / BRC / EOL / SQT / WQT)
    expect(ini).toContain('C[CMT]=');
    expect(ini).toContain('C[LNO]=');
    expect(ini).toContain('C[MRK]=');
    expect(ini).toContain('C[NUM]=');
    expect(ini).toContain('C[BRC]=');
    expect(ini).toContain('C[EOL]=');
    expect(ini).toContain('C[SQT]=');
    expect(ini).toContain('C[WQT]=');
    // 青 #0000cc -> BBGGRR cc0000, クリーム #ffffef -> efffff
    expect(ini).toContain('C[RK1]=1,1,cc0000,efffff,0');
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
    // URL #0000ee -> BBGGRR ee0000, クリーム #ffffef -> efffff
    expect(col).toContain('C[URL]=1,0,ee0000,efffff,1');
    expect(col).toContain('C[RK1]=1,1,cc0000,efffff,0');

    const parsed = SakuraIni.parseColorsFromCol(col);
    expect(parsed).not.toBeNull();
    expect(parsed!.url.underline).toBe(true);
    expect(parsed!.url.fg).toBe('#0000ee');
    expect(parsed!.regex1.fg).toBe('#0000cc');
    expect(parsed!.regex1.bold).toBe(true);
    expect(parsed!.halfSpace.show).toBe(false);
  });

  it('exports .rkw with Japanese color names and parses Japanese names, RK codes, and numeric indices', () => {
    const entries = [
      { id: '1', pattern: '/^#{1,6}\\s+.*$/k', colorName: '正規表現キーワード1' },
      { id: '2', pattern: '/https?:\\/\\/\\S+/k', colorName: 'URL' },
    ];
    const rkw = SakuraIni.exportRegexKeywordsToRkw(entries, 'Markdown');
    expect(rkw).toContain('// 正規表現キーワード Ver1');
    expect(rkw).toContain('RxKey[000]=正規表現キーワード1,/^#{1,6}\\s+.*$/k');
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
    ].join('\r\n');
    expect(
      SakuraIni.parseRegexKeywordsFromRkw(mixedInput).map(({ pattern, colorName }) => ({ pattern, colorName }))
    ).toEqual([
      { pattern: '/^# .*/k', colorName: '正規表現キーワード1' },
      { pattern: '/https?:\\/\\/.+/k', colorName: 'URL' },
      { pattern: '/TODO/ki', colorName: '正規表現キーワード3' },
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

  it('exports and round-trips .key (KeyBind) and .mnu (MainMenu / CustMenu) files', () => {
    const keyStr = SakuraIni.exportKeyBindingsToKey({ save: 'Ctrl+S', 'save-as': 'Shift+Ctrl+S' });
    expect(keyStr).toContain('[KeyBind]');
    expect(keyStr).toContain('save=Ctrl+S');
    const parsedKey = SakuraIni.parseKeyBindingsFromKey(keyStr);
    expect(parsedKey).toEqual({ save: 'Ctrl+S', 'save-as': 'Shift+Ctrl+S' });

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
    expect(mnuStr).toContain('[MainMenu]');
    expect(mnuStr).toContain('Item[00_001]=SEP,---');
    const parsedMnu = SakuraIni.parseMainMenuFromMnu(mnuStr);
    expect(parsedMnu).not.toBeNull();
    expect(parsedMnu![0].id).toBe('file');
    expect(parsedMnu![0].children?.[1].isSeparator).toBe(true);
    expect(parsedMnu![0].children?.[2].id).toBe('save');

    const custItems = [
      { id: 'undo', name: '元に戻す' },
      { id: 'sep-0', name: '---', isSeparator: true },
      { id: 'copy', name: 'コピー' },
    ];
    const custStr = SakuraIni.exportCustMenuToMnu(custItems, 1);
    expect(custStr).toContain('[CustMenu_1]');
    const parsedCust = SakuraIni.parseCustMenuFromMnu(custStr);
    expect(parsedCust).not.toBeNull();
    expect(parsedCust!.length).toBe(3);
    expect(parsedCust![1].isSeparator).toBe(true);
    expect(parsedCust![2]).toEqual({ id: 'copy', name: 'コピー' });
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
});
