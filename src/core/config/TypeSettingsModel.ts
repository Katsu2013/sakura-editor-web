import type { WrapConfig } from '../layout/LayoutEngine';
import type { EditorTheme } from '../../renderer/CanvasRenderer';
import { classicSakuraTheme } from '../../renderer/CanvasRenderer';
import {
  DEFAULT_MARKDOWN_OUTLINE_RULE,
  SAKURA_OUTLINE_TYPES,
  outlineIdToKey,
} from '../outline/OutlineAnalyzer';

export interface CommentStyleSetting {
  block1?: { start: string; end: string };
  block2?: { start: string; end: string };
  line1?: string;
  line2?: string;
  line3?: string;
}

export interface RegexKeywordEntry {
  id: string;
  pattern: string;
  colorName: string;
}

export interface ColorItemSetting {
  name: string;
  key: string;
  fg?: string;
  bg?: string;
  bold?: boolean;
  underline?: boolean;
  show?: boolean;
}

export interface TypeSettingItem {
  id: string;
  name: string;             // 設定の名前 (&N)
  extensions: string;       // ファイル拡張子 (&E)
  wrapConfig: WrapConfig;   // 折り返し方法、折り返し桁数、TAB幅
  insertSpacesForTab?: boolean; // SPACEの挿入（ソフトタブ）
  lineSpacing: number;      // 行の間隔 (ドット)
  charSpacing: number;      // 文字の隙間 (ドット)
  autoIndent: boolean;      // 自動インデント
  lineNumberType: 'logical' | 'visual'; // 行番号表示 (論理行 / 表示行)
  showRuler: boolean;       // ルーラー表示
  showLineNumbers: boolean; // 行番号表示
  fontSize: number;         // フォントサイズ
  fontFamily: string;       // フォント名
  syntaxName: string;       // 構文タイプ
  outlineRule: string;      // アウトライン解析ルール
  showSymbols: {
    fullSpace: boolean;
    halfSpace: boolean;
    tab: boolean;
    lineEnd: boolean;
    eof: boolean;
  };
  colorSettings: Record<string, ColorItemSetting>;
  theme: EditorTheme;
  keywordSet1?: string;
  keywordSets2to10?: string[];
  commentStyle?: CommentStyleSetting;
  lineCommentColumn1?: number;
  lineCommentColumn2?: number;
  lineCommentColumn3?: number;
  stringEscape?: string;
  stringLineOnly?: boolean; // 本家 bStringLineOnly (文字列は行内のみ)
  stringEndLine?: boolean;  // 本家 bStringEndLine (終了文字がない場合行末まで色分け)
  smartIndent?: number;     // 本家 nSmartIndent (0=なし, 1=C/C++)
  autoIndentZenSpace?: boolean; // 本家 bAutoIndent_ZENSPACE (全角空白もインデント対象、既定: true)
  rtrimPrevLine?: boolean;  // 本家 bRTrimPrevLine (改行時に末尾の空白を削除)
  defaultOutline?: number;  // 本家 nDefaultOutline (EOutlineType: 0=C, 1=C/C++, 3=テキスト, 10=HTML, 12=ルールファイル, 16=C++ 等)
  outlineRuleFilename?: string; // 本家 szOutlineRuleFilename (ルールファイル名)
  outlineRuleContent?: string;  // 読み込んだルールファイル (.rule / .rul) の本文
  wordWrap?: boolean;       // 本家 nInts[9] bWordWrap (英文ワードラップ)
  kinsokuHeadFlag?: boolean;// 本家 bKinsokuHead (行頭禁則)
  kinsokuTailFlag?: boolean;// 本家 bKinsokuTail (行末禁則)
  kinsokuRetFlag?: boolean; // 本家 bKinsokuRet (改行ぶら下げ)
  kinsokuHideFlag?: boolean;// 本家 bKinsokuHide (ぶら下げを隠す)
  kinsokuKutoFlag?: boolean;// 本家 bKinsokuKuto (句読点ぶら下げ)
  kinsokuHead?: string;     // 本家 szKinsokuHead (行頭禁則文字)
  kinsokuTail?: string;     // 本家 szKinsokuTail (行末禁則文字)
  kinsokuKuto?: string;     // 本家 szKinsokuKuto (句読点ぶら下げ文字)
  defaultCodetype?: number; // 本家 eDefaultCodetype (0=SJIS,1=JIS,2=EUC,3=UTF-16LE,4=UTF-8,5=UTF-7(自動判別非対象),6=UTF-16BE)
  defaultEoltype?: number;  // 本家 eDefaultEoltype (1=CRLF, 2=CR, 3=LF)
  defaultBom?: boolean;     // 本家 bDefaultBom
  priorCesu8?: boolean;     // 本家 bPriorCesu8
  useDocumentIcon?: boolean;// 本家 bUseDocumentIcon
  useHokanByFile?: boolean; // 本家 bUseHokanByFile (入力補完: 編集中のファイルから候補を探す)
  useHokanByKeyword?: boolean; // 本家 bUseHokanByKeyword (入力補完: 強調キーワードから候補を探す)
  hokanLoHiCase?: boolean;  // 本家 bHokanLoHiCase (入力補完: 英大文字小文字を同一視)
  hokanFile?: string;       // 本家 szHokanFile (入力補完単語ファイル)
  /** S30: 支援タブ・キーワードヘルプタブの永続化フィールド */
  useKeyWordHelp?: boolean;
  keyHelpShowKeyword?: boolean;
  keyHelpPrefixMatch?: boolean;
  keyHelpHitNext?: boolean;
  keyHelpDicts?: Array<{ id: string; name: string; desc: string; path: string }>;
  supportExtHelp?: string;
  supportExtHtmlHelp?: string;
  supportSingleViewer?: boolean;
  supportWarnMixedEol?: boolean;
  extraColorLines?: Record<string, string>; // 本家 C[UND]/C[EBK]/C[CTL] 等の補助色定義の往復保持用
  lineNumWidth?: number;    // 本家 nLineNumWidth (既定: 2)
  lineTermType?: number;    // 本家 nInts[8] nLineTermType (0=なし, 1=縦線, 2=任意)
  lineTermChar?: string;    // 本家 cLineTermChar (既定: ':')
  tabViewString?: string;   // 本家 szTabViewString (既定: '^       ')
  useTypeFont?: boolean;    // 本家 bUseTypeFont (タイプ別フォント使用)
  typeFontFaceName?: string;// 本家 lfFaceName (タイプ別フォント名、未使用時は空文字)
  useRegexKeywords?: boolean;
  regexKeywords?: RegexKeywordEntry[];
}

// 本家サクラエディタ 32bit Ver. 2.4.3.7173 標準カラー設定 (テキスト.ini / C／C++.ini / HTML.ini 実機値準拠)
export const INITIAL_COLOR_SETTINGS: Record<string, ColorItemSetting> = {
  text: { name: 'テキスト', key: 'text', fg: '#000000', bg: '#fffbf0', bold: false, underline: false, show: true },
  ruler: { name: 'ルーラー', key: 'ruler', fg: '#000000', bg: '#efefef', bold: false, underline: false, show: true },
  caret: { name: 'カーソル', key: 'caret', fg: '#000000', bg: '#fffbf0', bold: false, underline: false, show: true },
  currentLine: { name: 'カーソル行背景色', key: 'currentLine', fg: '#000000', bg: '#ffff80', bold: false, underline: false, show: false },
  lineNumber: { name: '行番号', key: 'lineNumber', fg: '#0000ff', bg: '#efefef', bold: false, underline: false, show: true },
  modifiedLine: { name: '行番号(変更行)', key: 'modifiedLine', fg: '#0000ff', bg: '#efefef', bold: true, underline: false, show: true },
  selection: { name: '選択範囲', key: 'selection', fg: '#316ac5', bg: '#316ac5', bold: false, underline: false, show: true },
  tab: { name: 'タブ記号', key: 'tab', fg: '#808080', bg: '#fffbf0', bold: false, underline: false, show: true },
  halfSpace: { name: '半角空白', key: 'halfSpace', fg: '#c0c0c0', bg: '#fffbf0', bold: false, underline: false, show: false },
  fullSpace: { name: '全角空白', key: 'fullSpace', fg: '#c0c0c0', bg: '#fffbf0', bold: false, underline: false, show: true },
  lineEnd: { name: '改行記号', key: 'lineEnd', fg: '#0080ff', bg: '#fffbf0', bold: false, underline: false, show: true },
  wrapMarker: { name: '折り返し記号', key: 'wrapMarker', fg: '#ff00ff', bg: '#fffbf0', bold: false, underline: false, show: true },
  eof: { name: 'EOF記号', key: 'eof', fg: '#00ffff', bg: '#000000', bold: false, underline: false, show: true },
  bookmark: { name: 'ブックマーク', key: 'bookmark', fg: '#fffbf0', bg: '#0080c0', bold: false, underline: false, show: true },
  searchMark: { name: '検索文字列', key: 'searchMark', fg: '#000000', bg: '#ffff00', bold: false, underline: false, show: true },
  bracket: { name: '対括弧の強調', key: 'bracket', fg: '#800000', bg: '#fffbf0', bold: true, underline: false, show: false },
  comment: { name: 'コメント', key: 'comment', fg: '#008000', bg: '#fffbf0', bold: false, underline: false, show: true },
  string: { name: 'シングルクォーテーション文字列', key: 'string', fg: '#408080', bg: '#fffbf0', bold: false, underline: false, show: false },
  doubleString: { name: 'ダブルクォーテーション文字列', key: 'doubleString', fg: '#800040', bg: '#fffbf0', bold: false, underline: false, show: false },
  number: { name: '半角数値', key: 'number', fg: '#eb0000', bg: '#fffbf0', bold: false, underline: false, show: false },
  url: { name: 'URL', key: 'url', fg: '#0000ff', bg: '#fffbf0', bold: false, underline: true, show: true },
  keyword: { name: '強調キーワード1', key: 'keyword', fg: '#0000ff', bg: '#fffbf0', bold: false, underline: false, show: true },
  keyword2: { name: '強調キーワード2', key: 'keyword2', fg: '#ff8000', bg: '#fffbf0', bold: false, underline: false, show: true },
  keyword3: { name: '強調キーワード3', key: 'keyword3', fg: '#ff8000', bg: '#fffbf0', bold: false, underline: false, show: true },
  keyword4: { name: '強調キーワード4', key: 'keyword4', fg: '#ff8000', bg: '#fffbf0', bold: false, underline: false, show: true },
  keyword5: { name: '強調キーワード5', key: 'keyword5', fg: '#ff8000', bg: '#fffbf0', bold: false, underline: false, show: true },
  keyword6: { name: '強調キーワード6', key: 'keyword6', fg: '#ff8000', bg: '#fffbf0', bold: false, underline: false, show: true },
  keyword7: { name: '強調キーワード7', key: 'keyword7', fg: '#ff8000', bg: '#fffbf0', bold: false, underline: false, show: true },
  keyword8: { name: '強調キーワード8', key: 'keyword8', fg: '#ff8000', bg: '#fffbf0', bold: false, underline: false, show: true },
  keyword9: { name: '強調キーワード9', key: 'keyword9', fg: '#ff8000', bg: '#fffbf0', bold: false, underline: false, show: true },
  keyword10: { name: '強調キーワード10', key: 'keyword10', fg: '#ff8000', bg: '#fffbf0', bold: false, underline: false, show: true },
  regex1: { name: '正規表現キーワード1', key: 'regex1', fg: '#0000ff', bg: '#fffbf0', bold: false, underline: false, show: false },
  regex2: { name: '正規表現キーワード2', key: 'regex2', fg: '#0000ff', bg: '#fffbf0', bold: false, underline: false, show: false },
  regex3: { name: '正規表現キーワード3', key: 'regex3', fg: '#0000ff', bg: '#fffbf0', bold: false, underline: false, show: false },
  regex4: { name: '正規表現キーワード4', key: 'regex4', fg: '#0000ff', bg: '#fffbf0', bold: false, underline: false, show: false },
  regex5: { name: '正規表現キーワード5', key: 'regex5', fg: '#0000ff', bg: '#fffbf0', bold: false, underline: false, show: false },
  regex6: { name: '正規表現キーワード6', key: 'regex6', fg: '#0000ff', bg: '#fffbf0', bold: false, underline: false, show: false },
  regex7: { name: '正規表現キーワード7', key: 'regex7', fg: '#0000ff', bg: '#fffbf0', bold: false, underline: false, show: false },
  regex8: { name: '正規表現キーワード8', key: 'regex8', fg: '#0000ff', bg: '#fffbf0', bold: false, underline: false, show: false },
  regex9: { name: '正規表現キーワード9', key: 'regex9', fg: '#0000ff', bg: '#fffbf0', bold: false, underline: false, show: false },
  regex10: { name: '正規表現キーワード10', key: 'regex10', fg: '#0000ff', bg: '#fffbf0', bold: false, underline: false, show: false },
};

interface TypeItemExtras {
  useRegexKeywords?: boolean;
  regexKeywords?: RegexKeywordEntry[];
  colorOverrides?: Record<string, Partial<ColorItemSetting>>;
  stringEscape?: string;
  stringLineOnly?: boolean;
  smartIndent?: number;
  defaultOutline?: number;
  outlineRuleFilename?: string;
  outlineRuleContent?: string;
  kinsokuHead?: string;
  kinsokuTail?: string;
  kinsokuKuto?: string;
}

const DEFAULT_KINSOKU_KUTO = '、。，．､｡,.';
const TEXT_KINSOKU_HEAD = '!%),.:;?]}¢°’”‰′″℃、。々〉》」』】〕゛゜ゝゞ・ヽヾ！％），．：；？］｝｡｣､･ﾞﾟ￠';
const TEXT_KINSOKU_TAIL = '$([\\{£¥‘“〈《「『【〔＄（［｛｢￡￥';

const CODE_COLOR_OVERRIDES: Record<string, Partial<ColorItemSetting>> = {
  bracket: { show: true },
  number: { show: true },
  string: { show: true },
  doubleString: { show: true },
};

const STRING_ONLY_COLOR_OVERRIDES: Record<string, Partial<ColorItemSetting>> = {
  string: { show: true },
  doubleString: { show: true },
};

export const DEFAULT_TEXT_REGEX_KEYWORDS: RegexKeywordEntry[] = [
  { id: 'text-winpath-quoted', pattern: '/(?<=")(\\b[a-zA-Z]:|\\B\\\\\\\\)[^"\\r\\n]*/k', colorName: 'URL' },
  { id: 'text-winpath-bare', pattern: '/(\\b[a-zA-Z]:\\\\|\\B\\\\\\\\)[\\w\\-_.\\\\\\/$%~]*/k', colorName: 'URL' },
];

const createTypeItem = (
  id: string,
  name: string,
  extensions: string,
  syntaxName: string = 'Text',
  outlineRule: string = 'text',
  wrapMode: 'none' | 'column' | 'window' = 'none',
  wrapColumn: number = 80,
  tabSize: number = 4,
  keywordSet1?: string,
  commentStyle?: CommentStyleSetting,
  extras?: TypeItemExtras
): TypeSettingItem => {
  const mergedColors: Record<string, ColorItemSetting> = {};
  for (const [k, v] of Object.entries(INITIAL_COLOR_SETTINGS)) {
    mergedColors[k] = extras?.colorOverrides?.[k]
      ? { ...v, ...extras.colorOverrides[k] }
      : { ...v };
  }

  return {
    id,
    name,
    extensions,
    wrapConfig: { wrapMode, wrapColumn, tabSize },
    insertSpacesForTab: false,
    lineSpacing: 1,
    charSpacing: 0,
    autoIndent: true,
    lineNumberType: 'logical',
    showRuler: true,
    showLineNumbers: true,
    fontSize: 14,
    fontFamily: 'ＭＳ ゴシック',
    syntaxName,
    outlineRule,
    showSymbols: { fullSpace: true, halfSpace: false, tab: true, lineEnd: true, eof: true },
    colorSettings: mergedColors,
    theme: { ...classicSakuraTheme },
    keywordSet1: keywordSet1 !== undefined ? keywordSet1 : (syntaxName !== 'Text' ? syntaxName : ''),
    keywordSets2to10: Array(9).fill(''),
    commentStyle: commentStyle || {},
    stringEscape: extras?.stringEscape ?? 'C/C++言語風 \\',
    stringLineOnly: extras?.stringLineOnly ?? false,
    stringEndLine: false,
    smartIndent: extras?.smartIndent ?? 0,
    defaultOutline: extras?.defaultOutline ?? 0,
    outlineRuleFilename: extras?.outlineRuleFilename ?? '',
    outlineRuleContent: extras?.outlineRuleContent ?? '',
    kinsokuHead: extras?.kinsokuHead ?? '',
    kinsokuTail: extras?.kinsokuTail ?? '',
    kinsokuKuto: extras?.kinsokuKuto ?? DEFAULT_KINSOKU_KUTO,
    tabViewString: '^       ',
    useTypeFont: false,
    typeFontFaceName: '',
    useRegexKeywords: extras?.useRegexKeywords ?? false,
    regexKeywords: extras?.regexKeywords ? extras.regexKeywords.map((r) => ({ ...r })) : [],
  };
};

export const DEFAULT_MARKDOWN_REGEX_KEYWORDS: RegexKeywordEntry[] = [
  { id: 'md-fence', pattern: '/^`{3,}.*$/k', colorName: '正規表現キーワード4' },
  { id: 'md-heading', pattern: '/^#{1,6}\\s+.*$/k', colorName: '正規表現キーワード1' },
  { id: 'md-quote', pattern: '/^>\\s*.*$/k', colorName: '正規表現キーワード2' },
  { id: 'md-hr', pattern: '/^(\\*{3,}|-{3,}|_{3,})\\s*$/k', colorName: '正規表現キーワード7' },
  { id: 'md-inline-code', pattern: '/`[^`\\r\\n]+`/k', colorName: '正規表現キーワード3' },
  { id: 'md-bold-ast', pattern: '/\\*\\*[^*\\r\\n]+\\*\\*/k', colorName: '正規表現キーワード5' },
  { id: 'md-bold-und', pattern: '/__[^_\\r\\n]+__/k', colorName: '正規表現キーワード5' },
  { id: 'md-strike', pattern: '/~~[^~\\r\\n]+~~/k', colorName: '正規表現キーワード8' },
  { id: 'md-link', pattern: '/!?\\[[^\\]\\r\\n]+\\]\\([^)\\r\\n]+\\)/k', colorName: '正規表現キーワード6' },
  { id: 'md-task', pattern: '/^\\s*[-*+]\\s+\\[[ xX]\\]/k', colorName: '正規表現キーワード10' },
  { id: 'md-list', pattern: '/^\\s*([-*+]|\\d+\\.)\\s+/k', colorName: '正規表現キーワード9' },
];

const MARKDOWN_COLOR_OVERRIDES: Record<string, Partial<ColorItemSetting>> = {
  regex1: { fg: '#0000cc', bold: true, underline: false, show: true },        // 見出し (# 〜 ######)
  regex2: { fg: '#008000', bold: false, underline: false, show: true },       // 引用 (> ...)
  regex3: { fg: '#a52a2a', bg: '#f4f1e6', bold: false, underline: false, show: true }, // インラインコード (`code`)
  regex4: { fg: '#6a5acd', bold: true, underline: false, show: true },        // フェンスコード区切り (```)
  regex5: { fg: '#003366', bold: true, underline: false, show: true },        // 太字 (**bold**, __bold__)
  regex6: { fg: '#0055cc', bold: false, underline: true, show: true },        // リンク・画像 ([text](url))
  regex7: { fg: '#707070', bold: true, underline: false, show: true },        // 水平線 (---, ***, ___)
  regex8: { fg: '#888888', bold: false, underline: false, show: true },       // 打ち消し線 (~~strike~~)
  regex9: { fg: '#007777', bold: true, underline: false, show: true },        // リスト記号 (- , * , 1. )
  regex10: { fg: '#c75000', bold: true, underline: false, show: true },       // タスクリスト (- [ ], - [x])
};

export const DEFAULT_TYPE_SETTINGS: TypeSettingItem[] = [
  createTypeItem('type-base', '基本', '', 'Text', 'text', 'none', 10240, 4, '', undefined, { defaultOutline: 0 }),
  createTypeItem('type-text', 'テキスト', 'txt,log,1st,err,ps', 'Text', 'text', 'none', 120, 4, '', undefined, {
    defaultOutline: 3,
    useRegexKeywords: true,
    regexKeywords: DEFAULT_TEXT_REGEX_KEYWORDS,
    kinsokuHead: TEXT_KINSOKU_HEAD,
    kinsokuTail: TEXT_KINSOKU_TAIL,
    kinsokuKuto: DEFAULT_KINSOKU_KUTO,
  }),
  createTypeItem(
    'type-cpp',
    'C/C++',
    'c,cpp,cxx,cc,cp,c++,h,hpp,hxx,hh,hp,h++,rc,hm',
    'C/C++',
    'c_cpp',
    'none',
    10240,
    4,
    'C/C++',
    { block1: { start: '/*', end: '*/' }, block2: { start: '#if 0', end: '#endif' }, line1: '//' },
    {
      stringLineOnly: true,
      smartIndent: 1,
      defaultOutline: SAKURA_OUTLINE_TYPES.C_CPP,
      colorOverrides: CODE_COLOR_OVERRIDES,
    }
  ),
  createTypeItem(
    'type-html',
    'HTML',
    'html,htm,shtml,plg',
    'HTML',
    'html',
    'none',
    10240,
    4,
    'HTML',
    { block1: { start: '<!--', end: '-->' } },
    {
      stringEscape: 'なし',
      stringLineOnly: true,
      defaultOutline: 10,
      colorOverrides: STRING_ONLY_COLOR_OVERRIDES,
    }
  ),
  createTypeItem('type-plsql', 'PL/SQL', 'sql,plsql,pls,dps', 'SQL', outlineIdToKey(SAKURA_OUTLINE_TYPES.PLSQL), 'none', 10240, 4, 'SQL', { block1: { start: '/*', end: '*/' }, line1: '--' }, { stringEscape: 'PL/SQL言語風 ""', defaultOutline: SAKURA_OUTLINE_TYPES.PLSQL, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-cobol', 'COBOL', 'cbl,cpy,pco,cob', 'COBOL', outlineIdToKey(SAKURA_OUTLINE_TYPES.COBOL), 'none', 10240, 4, 'COBOL', { line1: '*' }, { defaultOutline: SAKURA_OUTLINE_TYPES.COBOL, colorOverrides: STRING_ONLY_COLOR_OVERRIDES }),
  createTypeItem('type-java', 'Java', 'java,jav', 'Java', outlineIdToKey(SAKURA_OUTLINE_TYPES.JAVA), 'none', 10240, 4, 'Java', { block1: { start: '/*', end: '*/' }, line1: '//' }, { stringLineOnly: true, smartIndent: 1, defaultOutline: SAKURA_OUTLINE_TYPES.JAVA, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-asm', 'アセンブラ', 'asm,s', 'Assembler', outlineIdToKey(SAKURA_OUTLINE_TYPES.ASM), 'none', 10240, 8, 'Assembler', { line1: ';' }, { defaultOutline: SAKURA_OUTLINE_TYPES.ASM, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-awk', 'AWK', 'awk', 'AWK', outlineIdToKey(SAKURA_OUTLINE_TYPES.TEXT), 'none', 10240, 4, 'AWK', { line1: '#' }, { defaultOutline: SAKURA_OUTLINE_TYPES.TEXT, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-bat', 'MS-DOSバッチファイル', 'bat,cmd', 'Batch', outlineIdToKey(SAKURA_OUTLINE_TYPES.TEXT), 'none', 10240, 4, 'MS-DOSバッチファイル', { line1: 'REM', line2: '::' }, { defaultOutline: SAKURA_OUTLINE_TYPES.TEXT }),
  createTypeItem('type-pascal', 'Pascal', 'dpr,pas', 'Pascal', outlineIdToKey(SAKURA_OUTLINE_TYPES.TEXT), 'none', 10240, 4, 'Pascal', { block1: { start: '(*', end: '*)' }, block2: { start: '{', end: '}' }, line1: '//' }, { defaultOutline: SAKURA_OUTLINE_TYPES.TEXT, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-tex', 'TeX', 'tex,ltx,sty,bio,log,blg,aux,bbl,toc,lof,lot,idx,ind,glo,gls', 'TeX', outlineIdToKey(SAKURA_OUTLINE_TYPES.TEX), 'none', 10240, 4, 'TeX', { line1: '%' }, { defaultOutline: SAKURA_OUTLINE_TYPES.TEX }),
  createTypeItem('type-perl', 'Perl', 'cgi,pl,pm', 'Perl', outlineIdToKey(SAKURA_OUTLINE_TYPES.PERL), 'none', 10240, 4, 'Perl', { line1: '#' }, { defaultOutline: SAKURA_OUTLINE_TYPES.PERL, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-python', 'Python', 'py,pyw', 'Python', outlineIdToKey(SAKURA_OUTLINE_TYPES.PYTHON), 'none', 10240, 4, 'Python', { line1: '#' }, { defaultOutline: SAKURA_OUTLINE_TYPES.PYTHON, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-vb', 'Visual Basic', 'bas,frm,cls,ctl,pag,dob,dsr,vbs', 'Visual Basic', outlineIdToKey(SAKURA_OUTLINE_TYPES.VB), 'none', 10240, 4, 'Visual Basic', { line1: "'" }, { defaultOutline: SAKURA_OUTLINE_TYPES.VB, colorOverrides: STRING_ONLY_COLOR_OVERRIDES }),
  createTypeItem('type-rtf', 'リッチテキスト', 'rtf', 'Text', 'text', 'none', 10240, 4, '', undefined, { defaultOutline: SAKURA_OUTLINE_TYPES.TEXT }),
  createTypeItem('type-cfg', '設定ファイル', 'ini,inf,cnt,kwd,col,conf,cfg', 'INI', 'text', 'none', 10240, 4, '設定ファイル', { line1: ';' }, { defaultOutline: SAKURA_OUTLINE_TYPES.TEXT }),
  createTypeItem('type-php', 'PHP', 'php,phtml,php3,php4,php5', 'PHP', 'html', 'none', 10240, 4, 'PHP', { block1: { start: '/*', end: '*/' }, line1: '//', line2: '#' }, { defaultOutline: SAKURA_OUTLINE_TYPES.HTML, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-ini', 'INI', 'ini,conf,socket,service,env', 'INI', 'text', 'none', 10240, 4, 'INI', { line1: ';' }, { defaultOutline: SAKURA_OUTLINE_TYPES.TEXT }),
  createTypeItem('type-css', 'CSS', 'css,scss,sass,less', 'CSS', 'text', 'none', 10240, 2, 'CSS', { block1: { start: '/*', end: '*/' } }, { defaultOutline: SAKURA_OUTLINE_TYPES.TEXT, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-js', 'JavaScript', 'js,mjs,cjs', 'JavaScript/TypeScript', 'cpp', 'none', 10240, 2, 'JavaScript', { block1: { start: '/*', end: '*/' }, line1: '//' }, { stringLineOnly: true, defaultOutline: SAKURA_OUTLINE_TYPES.CPP, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-ts', 'TypeScript', 'ts,tsx,jsx', 'JavaScript/TypeScript', 'cpp', 'none', 10240, 2, 'JavaScript', { block1: { start: '/*', end: '*/' }, line1: '//' }, { stringLineOnly: true, defaultOutline: SAKURA_OUTLINE_TYPES.CPP, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-json', 'JSON', 'json,jsonc,geojson', 'JSON', 'text', 'none', 10240, 2, 'JSON', undefined, { defaultOutline: SAKURA_OUTLINE_TYPES.TEXT, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem(
    'type-md',
    'Markdown',
    'md,markdown,mdown,mkd',
    'Markdown',
    'file',
    'none',
    10240,
    2,
    '',
    { block1: { start: '<!--', end: '-->' } },
    {
      defaultOutline: SAKURA_OUTLINE_TYPES.FILE,
      outlineRuleFilename: 'Markdown.rule',
      outlineRuleContent: DEFAULT_MARKDOWN_OUTLINE_RULE,
      useRegexKeywords: true,
      regexKeywords: DEFAULT_MARKDOWN_REGEX_KEYWORDS,
      colorOverrides: MARKDOWN_COLOR_OVERRIDES,
    }
  ),
  createTypeItem('type-cs', 'C#', 'cs,csx', 'C#', 'cpp', 'none', 10240, 4, 'C#', { block1: { start: '/*', end: '*/' }, line1: '//' }, { stringLineOnly: true, smartIndent: 1, defaultOutline: SAKURA_OUTLINE_TYPES.CPP, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-go', 'Go', 'go', 'Go', 'cpp', 'none', 10240, 4, 'Go', { block1: { start: '/*', end: '*/' }, line1: '//' }, { stringLineOnly: true, defaultOutline: SAKURA_OUTLINE_TYPES.CPP, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-rust', 'Rust', 'rs', 'Rust', 'cpp', 'none', 10240, 4, 'Rust', { block1: { start: '/*', end: '*/' }, line1: '//' }, { stringLineOnly: true, defaultOutline: SAKURA_OUTLINE_TYPES.CPP, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-ruby', 'Ruby', 'rb,erb,rake,gemspec', 'Ruby', 'text', 'none', 10240, 2, 'Ruby', { line1: '#' }, { defaultOutline: SAKURA_OUTLINE_TYPES.TEXT, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-sh', 'Shell Script', 'sh,bash,zsh,ksh', 'Shell', 'text', 'none', 10240, 4, 'Shell Script', { line1: '#' }, { defaultOutline: SAKURA_OUTLINE_TYPES.TEXT, colorOverrides: CODE_COLOR_OVERRIDES }),
  createTypeItem('type-ps1', 'PowerShell', 'ps1,psm1,psd1', 'PowerShell', 'text', 'none', 10240, 4, 'PowerShell', { block1: { start: '<#', end: '#>' }, line1: '#' }, { defaultOutline: SAKURA_OUTLINE_TYPES.TEXT, colorOverrides: CODE_COLOR_OVERRIDES }),
];

