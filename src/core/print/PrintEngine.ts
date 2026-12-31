import { getCharWidth as layoutGetCharWidth } from '../layout/LayoutEngine';

export interface PageSetupSettings {
  settingName?: string; // 本家「ページ設定(1)」名（既定: 印刷設定 1）
  paperSize: string; // 'A4' | 'A3' | 'B5' | 'Letter'
  orientation: 'portrait' | 'landscape';
  marginTop: number; // mm
  marginBottom: number; // mm
  marginLeft: number; // mm
  marginRight: number; // mm
  showLineNumbers: boolean;
  /** 本家「英文ワードラップ(W)」（既定 true） */
  wordWrap?: boolean;
  /** 本家「半角フォント(F)」（既定 ＭＳ 明朝） */
  halfFontFamily?: string;
  /** 本家「全角フォント(K)」（既定 ＭＳ 明朝） */
  fullFontFamily?: string;
  /** 本家「行頭禁則」（既定 false） */
  kinsokuHead?: boolean;
  /** 本家「行末禁則」（既定 false） */
  kinsokuTail?: boolean;
  /** 本家「フォント高(P)」(1/10mm 単位、既定 24 ≈ 6.8pt) */
  fontHeightTenthMm?: number;
  /** 本家「行送り(S)」(% 単位、既定 30%) */
  lineSpacingPercent?: number;
  /** 本家「段数(C)」（既定 1） */
  columns?: number;
  /** 本家「段の隙間(E)」(mm、既定 7mm) */
  columnGapMm?: number;
  /** 本家「ヘッダー使用」（既定 false） */
  headerEnabled?: boolean;
  /** 本家「フッター使用」（既定 false） */
  footerEnabled?: boolean;
  headerLeft?: string;
  headerCenter?: string;
  headerRight?: string;
  footerLeft?: string;
  footerCenter?: string;
  footerRight?: string;
  /** 後方互換: 既存 localStorage 保存値向け単一文字列テンプレート */
  headerText: string;
  footerText: string;
  /** 印刷フォントサイズ (pt、省略時は fontHeightTenthMm から換算) */
  fontSizePt?: number;
  /** 行送り倍率（フォント高さに対する比率、省略時は lineSpacingPercent から換算） */
  lineSpacingRatio?: number;
  /** TAB 幅（半角桁数、省略時は 4） */
  tabSize?: number;
}

export interface PrintCalcOptions {
  /** 印刷フォントサイズ (pt) */
  fontSizePt?: number;
  /** 行送り倍率 */
  lineSpacingRatio?: number;
  /** TAB 幅（半角桁数） */
  tabSize?: number;
  /** 任意の折り返し桁数 */
  customWrap?: number;
}

/** 1/10mm 単位のフォント高をポイント(pt)へ換算（24 -> 6.803pt ≈ 6.8pt） */
export function fontHeightTenthMmToPt(tenthMm: number): number {
  const safe = Number.isFinite(tenthMm) && tenthMm > 0 ? tenthMm : 24;
  return (safe / 10) * (72 / 25.4);
}

export const DEFAULT_PAGE_SETUP_SETTINGS: PageSetupSettings = {
  settingName: '印刷設定 1',
  paperSize: 'A4',
  orientation: 'portrait',
  marginTop: 10,
  marginBottom: 20,
  marginLeft: 20,
  marginRight: 10,
  showLineNumbers: false,
  wordWrap: true,
  halfFontFamily: 'ＭＳ 明朝',
  fullFontFamily: 'ＭＳ 明朝',
  kinsokuHead: false,
  kinsokuTail: false,
  fontHeightTenthMm: 24,
  lineSpacingPercent: 30,
  columns: 1,
  columnGapMm: 7,
  headerEnabled: false,
  footerEnabled: false,
  headerLeft: '$f',
  headerCenter: '',
  headerRight: '',
  footerLeft: '',
  footerCenter: '- $p -',
  footerRight: '',
  headerText: '$f',
  footerText: '- $p -',
  tabSize: 4,
};

export interface PrintLineItem {
  lineNum: number; // 1-based, or 0 if wrapped line
  text: string;
}

export const PRINT_FONT_OPTIONS: ReadonlyArray<string> = [
  'ＭＳ 明朝',
  'ＭＳ ゴシック',
  'BIZ UD明朝',
  'BIZ UDゴシック',
  'Yu Mincho',
  'Yu Gothic',
  'Meiryo',
  'Courier New',
  'Consolas',
];

/**
 * 半角/全角フォント指定から CSS font-family 文字列を構築する。
 * （ブラウザ制約により Win32 HFONT のような文字種別個別切替は不可、CSS フォールバック指定として適用）
 */
export function resolvePrintFontFamily(settings: PageSetupSettings, fallback?: string): string {
  const half = settings.halfFontFamily?.trim();
  const full = settings.fullFontFamily?.trim();
  const list: string[] = [];
  if (half) list.push(`"${half}"`);
  if (full && full !== half) list.push(`"${full}"`);
  if (list.length === 0) {
    return fallback || '"MS Gothic", "BIZ UDGothic", "Courier New", monospace';
  }
  list.push('monospace');
  return list.join(', ');
}

/**
 * Win32 DEVMODE (DMPAPER_*) 標準用紙・封筒サイズ 30 種（mm 単位、1 inch = 25.4 mm 換算）。
 */
export const PAPER_DIMENSIONS: Record<string, { widthMm: number; heightMm: number }> = {
  A4: { widthMm: 210, heightMm: 297 },
  A3: { widthMm: 297, heightMm: 420 },
  A4Small: { widthMm: 210, heightMm: 297 },
  A5: { widthMm: 148, heightMm: 210 },
  B4: { widthMm: 250, heightMm: 354 },
  B5: { widthMm: 182, heightMm: 257 },
  Quarto: { widthMm: 215, heightMm: 275 },
  EnvelopeDL: { widthMm: 110, heightMm: 220 },
  EnvelopeC5: { widthMm: 162, heightMm: 229 },
  EnvelopeC3: { widthMm: 324, heightMm: 458 },
  EnvelopeC4: { widthMm: 229, heightMm: 324 },
  EnvelopeC6: { widthMm: 114, heightMm: 162 },
  EnvelopeC65: { widthMm: 114, heightMm: 229 },
  EnvelopeB4: { widthMm: 250, heightMm: 353 },
  EnvelopeB5: { widthMm: 176, heightMm: 250 },
  EnvelopeB6: { widthMm: 176, heightMm: 125 },
  EnvelopeItaly: { widthMm: 110, heightMm: 230 },
  Letter: { widthMm: 215.9, heightMm: 279.4 },
  Legal: { widthMm: 215.9, heightMm: 355.6 },
  CSheet: { widthMm: 431.8, heightMm: 558.8 },
  DSheet: { widthMm: 558.8, heightMm: 863.6 },
  ESheet: { widthMm: 863.6, heightMm: 1117.6 },
  LetterSmall: { widthMm: 215.9, heightMm: 279.4 },
  Tabloid: { widthMm: 279.4, heightMm: 431.8 },
  Ledger: { widthMm: 431.8, heightMm: 279.4 },
  Statement: { widthMm: 139.7, heightMm: 215.9 },
  Executive: { widthMm: 184.15, heightMm: 266.7 },
  Folio: { widthMm: 215.9, heightMm: 330.2 },
  Sheet10x14: { widthMm: 254, heightMm: 355.6 },
  Sheet11x17: { widthMm: 279.4, heightMm: 431.8 },
};

export const PAPER_LABELS: Record<string, string> = {
  A4: 'A4 (210 x 297 mm)',
  A3: 'A3 (297 x 420 mm)',
  A4Small: 'A4 small (210 x 297 mm)',
  A5: 'A5 (148 x 210 mm)',
  B4: 'B4 (250 x 354 mm)',
  B5: 'B5 (182 x 257 mm)',
  Quarto: 'Quarto (215 x 275 mm)',
  EnvelopeDL: 'DL Envelope (110 x 220 mm)',
  EnvelopeC5: 'C5 Envelope (162 x 229 mm)',
  EnvelopeC3: 'C3 Envelope (324 x 458 mm)',
  EnvelopeC4: 'C4 Envelope (229 x 324 mm)',
  EnvelopeC6: 'C6 Envelope (114 x 162 mm)',
  EnvelopeC65: 'C65 Envelope (114 x 229 mm)',
  EnvelopeB4: 'B4 Envelope (250 x 353 mm)',
  EnvelopeB5: 'B5 Envelope (176 x 250 mm)',
  EnvelopeB6: 'B6 Envelope (176 x 125 mm)',
  EnvelopeItaly: 'Italy Envelope (110 x 230 mm)',
  Letter: 'Letter (8 1/2 x 11 inch)',
  Legal: 'Legal (8 1/2 x 14 inch)',
  CSheet: 'C sheet (17 x 22 inch)',
  DSheet: 'D sheet (22 x 34 inch)',
  ESheet: 'E sheet (34 x 44 inch)',
  LetterSmall: 'Letter Small (8 1/2 x 11 inch)',
  Tabloid: 'Tabloid (11 x 17 inch)',
  Ledger: 'Ledger (17 x 11 inch)',
  Statement: 'Statement (5 1/2 x 8 1/2 inch)',
  Executive: 'Executive (7 1/4 x 10 1/2 inch)',
  Folio: 'Folio (8 1/2 x 13 inch)',
  Sheet10x14: '10x14 inch sheet',
  Sheet11x17: '11x17 inch sheet',
};

const PT_TO_MM = 25.4 / 72;
const DEFAULT_FONT_SIZE_PT = 10;
const DEFAULT_LINE_SPACING_RATIO = 1.36;
const DEFAULT_TAB_SIZE = 4;
const HALF_WIDTH_EM_RATIO = 0.5; // 等幅半角文字幅 ≈ フォント高 × 0.5 (180mm / 1.2mm = 150桁)

export function getPaperDimensions(settings: PageSetupSettings): { widthMm: number; heightMm: number } {
  const base = PAPER_DIMENSIONS[settings.paperSize] || PAPER_DIMENSIONS['A4'];
  if (settings.orientation === 'landscape') {
    return { widthMm: base.heightMm, heightMm: base.widthMm };
  }
  return base;
}

export function resolvePrintFontSizePt(settings: PageSetupSettings, options?: PrintCalcOptions): number {
  const raw =
    options?.fontSizePt ??
    (settings.fontHeightTenthMm !== undefined
      ? fontHeightTenthMmToPt(settings.fontHeightTenthMm)
      : settings.fontSizePt ?? DEFAULT_FONT_SIZE_PT);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_FONT_SIZE_PT;
  return Math.max(4, Math.min(72, raw));
}

function resolveLineSpacingRatio(settings: PageSetupSettings, options?: PrintCalcOptions): number {
  const raw =
    options?.lineSpacingRatio ??
    (settings.lineSpacingPercent !== undefined
      ? 1 + Math.max(0, Math.min(300, settings.lineSpacingPercent)) / 100
      : settings.lineSpacingRatio ?? DEFAULT_LINE_SPACING_RATIO);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_LINE_SPACING_RATIO;
  return Math.max(1.0, Math.min(4.0, raw));
}

function resolveTabSize(settings?: PageSetupSettings, options?: PrintCalcOptions): number {
  const raw = options?.tabSize ?? settings?.tabSize ?? DEFAULT_TAB_SIZE;
  if (!Number.isFinite(raw) || raw < 1) return DEFAULT_TAB_SIZE;
  return Math.max(1, Math.min(32, Math.floor(raw)));
}

/**
 * 全角・半角判定による文字幅計算（LayoutEngine.getCharWidth と共通化）
 */
export function getCharWidth(ch: string, currentVisualCol: number = 0, tabSize: number = DEFAULT_TAB_SIZE): number {
  return layoutGetCharWidth(ch, currentVisualCol, Math.max(1, Math.floor(tabSize || DEFAULT_TAB_SIZE)));
}

export function getLineWidth(text: string, tabSize: number = DEFAULT_TAB_SIZE): number {
  const safeTab = Math.max(1, Math.floor(tabSize || DEFAULT_TAB_SIZE));
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const isSurrogate =
      code >= 0xd800 &&
      code <= 0xdbff &&
      i + 1 < text.length &&
      text.charCodeAt(i + 1) >= 0xdc00 &&
      text.charCodeAt(i + 1) <= 0xdfff;
    const ch = isSurrogate ? text.slice(i, i + 2) : text[i];
    w += getCharWidth(ch, w, safeTab);
    if (isSurrogate) i++;
  }
  return w;
}

const PRINT_HEAD_KINSOKU = '、。，．)）]｝」』】〕’”）ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶー・：；？！';
const PRINT_TAIL_KINSOKU = '(（[｛「『【〔‘“';

/**
 * 表示桁数（半角換算）に応じた行の自動折り返し（TAB 展開＋本家準拠の行頭・行末禁則処理付き）
 */
export function wrapLineByWidth(
  text: string,
  maxWidth: number,
  tabSize: number = DEFAULT_TAB_SIZE,
  kinsoku?: { head?: boolean; tail?: boolean }
): string[] {
  const safeMax = Math.max(1, Math.floor(maxWidth));
  const safeTab = Math.max(1, Math.floor(tabSize || DEFAULT_TAB_SIZE));
  const useHeadKinsoku = kinsoku?.head !== false;
  const useTailKinsoku = kinsoku?.tail !== false;

  // TAB を含まず、全幅が収まる場合は高速パス
  if (!text.includes('\t') && getLineWidth(text, safeTab) <= safeMax) {
    return [text];
  }

  const chunks: string[] = [];
  let curChars: string[] = [];
  let curRawChars: string[] = [];
  let curWidths: number[] = [];
  let curW = 0;

  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const isSurrogate =
      code >= 0xd800 &&
      code <= 0xdbff &&
      i + 1 < text.length &&
      text.charCodeAt(i + 1) >= 0xdc00 &&
      text.charCodeAt(i + 1) <= 0xdfff;
    const ch = isSurrogate ? text.slice(i, i + 2) : text[i];
    const cw = getCharWidth(ch, curW, safeTab);
    const rendered = ch === '\t' ? ' '.repeat(cw) : ch;

    if (curW + cw > safeMax && curChars.length > 0) {
      // 行頭禁則: 次の行の先頭が禁則文字なら1文字手前から次行へ送る
      if (useHeadKinsoku && ch !== '\t' && PRINT_HEAD_KINSOKU.includes(ch) && curChars.length > 1) {
        const movedRaw = curRawChars.pop()!;
        const movedChar = curChars.pop()!;
        curWidths.pop();
        chunks.push(curChars.join(''));
        const movedW = movedRaw === '\t' ? Math.min(safeMax, getCharWidth('\t', 0, safeTab)) : getCharWidth(movedRaw, 0, safeTab);
        const movedRendered = movedRaw === '\t' ? ' '.repeat(movedW) : movedChar;
        curRawChars = [movedRaw, ch];
        curChars = [movedRendered, rendered];
        curWidths = [movedW, cw];
        curW = movedW + cw;
      } else if (useTailKinsoku && curChars.length > 1 && PRINT_TAIL_KINSOKU.includes(curRawChars[curRawChars.length - 1])) {
        // 行末禁則: 行末文字が開き括弧等なら次行先頭へ送る
        const movedRaw = curRawChars.pop()!;
        const movedChar = curChars.pop()!;
        const movedW = curWidths.pop()!;
        chunks.push(curChars.join(''));
        const nextCw = ch === '\t' ? getCharWidth('\t', movedW, safeTab) : cw;
        const nextRendered = ch === '\t' ? ' '.repeat(nextCw) : rendered;
        curRawChars = [movedRaw, ch];
        curChars = [movedChar, nextRendered];
        curWidths = [movedW, nextCw];
        curW = movedW + nextCw;
      } else {
        chunks.push(curChars.join(''));
        const freshCw = ch === '\t' ? Math.min(safeMax, getCharWidth('\t', 0, safeTab)) : cw;
        const freshRendered = ch === '\t' ? ' '.repeat(freshCw) : rendered;
        curRawChars = [ch];
        curChars = [freshRendered];
        curWidths = [freshCw];
        curW = freshCw;
      }
    } else {
      curRawChars.push(ch);
      curChars.push(rendered);
      curWidths.push(cw);
      curW += cw;
    }
    if (isSurrogate) i++;
  }

  if (curChars.length > 0) {
    chunks.push(curChars.join(''));
  } else {
    chunks.push('');
  }
  return chunks;
}

/**
 * ページ設定・印字フォント寸法・行送りに応じた1ページあたりの行数を計算
 */
/**
 * ヘッダー／フッターのいずれかの欄（左・中央・右、または後方互換テンプレート）が非空かを判定する。
 * 本家 v2.4.3 では「使用」チェックは専用フォント指定用であり、テキストが非空なら常に印字される。
 */
export function hasHeaderFooterText(settings: PageSetupSettings, kind: 'header' | 'footer'): boolean {
  const leftRaw = kind === 'header' ? settings.headerLeft : settings.footerLeft;
  const centerRaw = kind === 'header' ? settings.headerCenter : settings.footerCenter;
  const rightRaw = kind === 'header' ? settings.headerRight : settings.footerRight;
  if (leftRaw !== undefined || centerRaw !== undefined || rightRaw !== undefined) {
    return Boolean((leftRaw ?? '').length > 0 || (centerRaw ?? '').length > 0 || (rightRaw ?? '').length > 0);
  }
  const legacy = kind === 'header' ? settings.headerText : settings.footerText;
  return Boolean((legacy ?? '').length > 0);
}

/**
 * ページ設定・印字フォント寸法・行送りに応じた1ページあたりの行数を計算。
 * 本家 v2.4.3 準拠（1/10mm 整数演算）:
 *   lineGap   = floor(fontHeightTenthMm * lineSpacingPercent / 100)
 *   lineStep  = fontHeightTenthMm + lineGap
 *   bodyLines = floor(availHeightTenthMm / lineStep)
 *   ヘッダー／フッターが非空ならそれぞれ 2 行分を差し引く（公式ヘルプ 2.1.0.0 以降仕様）。
 */
export function getLinesPerPage(
  settings: PageSetupSettings,
  options?: PrintCalcOptions
): number {
  const dims = getPaperDimensions(settings);
  const availHeightTenthMm = Math.max(100, Math.round((dims.heightMm - settings.marginTop - settings.marginBottom) * 10));

  const useIntegerTenthMm =
    options?.fontSizePt === undefined &&
    options?.lineSpacingRatio === undefined &&
    settings.fontHeightTenthMm !== undefined;

  let totalLines: number;
  if (useIntegerTenthMm) {
    const fontHTenthMm = Math.max(10, Math.min(200, Math.round(settings.fontHeightTenthMm ?? 24)));
    const spacingPct = Math.max(0, Math.min(300, Math.round(settings.lineSpacingPercent ?? 30)));
    const gapTenthMm = Math.floor((fontHTenthMm * spacingPct) / 100);
    const lineStepTenthMm = Math.max(1, fontHTenthMm + gapTenthMm);
    totalLines = Math.floor(availHeightTenthMm / lineStepTenthMm);
  } else {
    const fontSizePt = resolvePrintFontSizePt(settings, options);
    const lineSpacingRatio = resolveLineSpacingRatio(settings, options);
    const lineHeightMm = fontSizePt * PT_TO_MM * lineSpacingRatio;
    totalLines = Math.floor((availHeightTenthMm / 10) / lineHeightMm);
  }

  const headerReserve = hasHeaderFooterText(settings, 'header') ? 2 : 0;
  const footerReserve = hasHeaderFooterText(settings, 'footer') ? 2 : 0;
  return Math.max(1, Math.min(200, totalLines - headerReserve - footerReserve));
}

/**
 * ページ設定・印字フォント寸法・段組みに応じた1行あたりの折り返し文字数（半角桁数）を計算
 */
export function getWrapColumn(
  settings: PageSetupSettings,
  customWrap?: number,
  options?: PrintCalcOptions
): number {
  const explicitWrap = customWrap ?? options?.customWrap;
  if (explicitWrap !== undefined && Number.isFinite(explicitWrap) && explicitWrap >= 2) {
    return Math.floor(explicitWrap);
  }
  const dims = getPaperDimensions(settings);
  const totalWidthMm = Math.max(10, dims.widthMm - settings.marginLeft - settings.marginRight);
  const cols = Math.max(1, Math.min(4, Math.floor(settings.columns ?? 1)));
  const gapMm = Math.max(0, settings.columnGapMm ?? 7);
  const colWidthMm = Math.max(10, (totalWidthMm - gapMm * (cols - 1)) / cols);
  const fontSizePt = resolvePrintFontSizePt(settings, options);
  const halfCharWidthMm = fontSizePt * PT_TO_MM * HALF_WIDTH_EM_RATIO;
  const rawCols = Math.floor(colWidthMm / halfCharWidthMm + 1e-6);
  const gutterCols = settings.showLineNumbers ? 6 : 0;
  return Math.max(10, rawCols - gutterCols);
}

/**
 * ページ設定ダイアログ右下に表示する実計算値（固定値禁止）
 */
export function getPrintGridMetrics(
  settings: PageSetupSettings,
  options?: PrintCalcOptions
): { charsPerLine: number; linesPerPage: number; fontSizePt: number } {
  return {
    charsPerLine: getWrapColumn(settings, undefined, options),
    linesPerPage: getLinesPerPage(settings, options),
    fontSizePt: resolvePrintFontSizePt(settings, options),
  };
}

/**
 * 本家 v2.4.3 準拠:
 * ヘッダー／フッターの「使用」チェックは専用フォント指定用であり、印字有無そのものではない。
 * 左・中央・右（未定義時は後方互換 headerText/footerText）のテキストが非空なら常に展開して返す。
 */
export function resolveHeaderFooterSections(
  settings: PageSetupSettings,
  kind: 'header' | 'footer',
  page: number,
  totalPages: number,
  title: string,
  fullPath?: string
): HeaderFooterSections {
  const leftRaw = kind === 'header' ? settings.headerLeft : settings.footerLeft;
  const centerRaw = kind === 'header' ? settings.headerCenter : settings.footerCenter;
  const rightRaw = kind === 'header' ? settings.headerRight : settings.footerRight;
  if (leftRaw !== undefined || centerRaw !== undefined || rightRaw !== undefined) {
    return {
      left: formatHeaderFooter(leftRaw ?? '', page, totalPages, title, fullPath),
      center: formatHeaderFooter(centerRaw ?? '', page, totalPages, title, fullPath),
      right: formatHeaderFooter(rightRaw ?? '', page, totalPages, title, fullPath),
    };
  }
  return parseHeaderFooterSections(
    kind === 'header' ? settings.headerText : settings.footerText,
    page,
    totalPages,
    title,
    kind === 'header' ? 'left' : 'center',
    fullPath
  );
}

export interface HeaderFooterSections {
  left: string;
  center: string;
  right: string;
}

function pickUniqueSentinel(sources: string[]): string {
  let code = 0xe000;
  while (code <= 0xf8ff) {
    const ch = String.fromCharCode(code);
    if (sources.every((s) => !s.includes(ch))) return ch;
    code++;
  }
  return '\u0000AMP\u0000';
}

/**
 * 本家 v2.4.3 公式ヘルプ（HLP000284）および実機印刷プレビューに合わせ、
 * 無題タブ連番（例: `(無題)1`）を `$f` / `$F` 展開時に `(無題)` へ正規化する。
 */
function normalizeUntitledPrintTitle(title: string): string {
  return /^\(無題\)\d+$/.test(title) ? '(無題)' : title;
}

function expandHeaderFooterMacrosInternal(
  escapedTemplate: string,
  page: number,
  totalPages: number,
  title: string,
  fullPath?: string,
  now: Date = new Date()
): string {
  if (!escapedTemplate) return '';
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const days = ['日', '月', '火', '水', '木', '金', '土'];
  const dayName = days[now.getDay()];
  const normalizedTitle = normalizeUntitledPrintTitle(title);
  const resolvedFullPath = fullPath || normalizedTitle;
  const dateStr = `${yyyy}/${mm}/${dd}`;
  const timeShort = `${hh}:${min}`;
  const timeLong = `${hh}:${min}:${ss}`;

  return escapedTemplate.replace(/([&$])([fFpPdDtTw])/g, (_, _prefix: string, key: string) => {
    switch (key) {
      case 'F': return resolvedFullPath;
      case 'f': return normalizedTitle;
      case 'p': return String(page);
      case 'P': return String(totalPages);
      case 'D':
      case 'd': return dateStr;
      case 'T': return timeLong;
      case 't': return timeShort;
      case 'w': return dayName;
      default: return '';
    }
  });
}

/**
 * サクラエディタのマクロ文字書式（&f, &F, &p, &P, &d, &D, &t, &T, &w, &&）を展開
 */
export function formatHeaderFooter(
  template: string,
  page: number,
  totalPages: number,
  title: string,
  fullPath?: string
): string {
  if (!template) return '';
  const ampSentinel = pickUniqueSentinel([template, title, fullPath || '']);
  const dollarSentinel = pickUniqueSentinel([template, title, fullPath || '', ampSentinel]);

  const escaped = template
    .replace(/&&/g, ampSentinel)
    .replace(/\$\$/g, dollarSentinel);

  const expanded = expandHeaderFooterMacrosInternal(escaped, page, totalPages, title, fullPath);
  return expanded
    .split(ampSentinel).join('&')
    .split(dollarSentinel).join('$');
}

/**
 * サクラエディタの配置マクロ（&l 左寄せ, &c 中央揃え, &r 右寄せ）と && エスケープを考慮してヘッダー/フッターをパース
 */
export function parseHeaderFooterSections(
  template: string,
  page: number,
  totalPages: number,
  title: string,
  defaultAlign: 'left' | 'center' | 'right' = 'left',
  fullPath?: string
): HeaderFooterSections {
  if (!template) {
    return { left: '', center: '', right: '' };
  }

  // 1. && / $$ を配置マクロ分割・一般マクロ展開の前に一時退避
  const ampSentinel = pickUniqueSentinel([template, title, fullPath || '']);
  const dollarSentinel = pickUniqueSentinel([template, title, fullPath || '', ampSentinel]);
  const escaped = template
    .replace(/&&/g, ampSentinel)
    .replace(/\$\$/g, dollarSentinel);

  const restore = (s: string) =>
    s.split(ampSentinel).join('&').split(dollarSentinel).join('$');

  const now = new Date();
  const hasAlignMacro = /&[lcrLCR]/.test(escaped);
  if (!hasAlignMacro) {
    const formatted = restore(
      expandHeaderFooterMacrosInternal(escaped, page, totalPages, title, fullPath, now)
    );
    return {
      left: defaultAlign === 'left' ? formatted : '',
      center: defaultAlign === 'center' ? formatted : '',
      right: defaultAlign === 'right' ? formatted : '',
    };
  }

  let currentAlign: 'left' | 'center' | 'right' = 'left';
  const parts: { left: string[]; center: string[]; right: string[] } = {
    left: [],
    center: [],
    right: [],
  };

  const tokens = escaped.split(/(&[lcrLCR])/g);
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower === '&l') {
      currentAlign = 'left';
    } else if (lower === '&c') {
      currentAlign = 'center';
    } else if (lower === '&r') {
      currentAlign = 'right';
    } else if (token) {
      parts[currentAlign].push(token);
    }
  }

  return {
    left: restore(expandHeaderFooterMacrosInternal(parts.left.join(''), page, totalPages, title, fullPath, now)),
    center: restore(expandHeaderFooterMacrosInternal(parts.center.join(''), page, totalPages, title, fullPath, now)),
    right: restore(expandHeaderFooterMacrosInternal(parts.right.join(''), page, totalPages, title, fullPath, now)),
  };
}

/**
 * テキスト全文から印刷用ページ配列を作成
 */
export function calculatePrintPages(
  fullText: string,
  settings: PageSetupSettings,
  customWrapOrOptions?: number | PrintCalcOptions,
  options?: PrintCalcOptions
): PrintLineItem[][] {
  const resolvedOptions: PrintCalcOptions | undefined =
    typeof customWrapOrOptions === 'object' && customWrapOrOptions !== null
      ? customWrapOrOptions
      : options;
  const customWrap =
    typeof customWrapOrOptions === 'number'
      ? customWrapOrOptions
      : resolvedOptions?.customWrap;

  const rawLines = fullText.split(/\r\n|\r|\n/);
  const wrapCol = getWrapColumn(settings, customWrap, resolvedOptions);
  const linesPerPage = getLinesPerPage(settings, resolvedOptions);
  const tabSize = resolveTabSize(settings, resolvedOptions);

  const wrapped: PrintLineItem[] = [];
  const kinsokuOpt = {
    head: settings.kinsokuHead !== undefined ? settings.kinsokuHead : true,
    tail: settings.kinsokuTail !== undefined ? settings.kinsokuTail : true,
  };
  rawLines.forEach((line, idx) => {
    const chunks = wrapLineByWidth(line, wrapCol, tabSize, kinsokuOpt);
    if (chunks.length === 0) {
      wrapped.push({ lineNum: idx + 1, text: '' });
    } else {
      chunks.forEach((chunk, cIdx) => {
        wrapped.push({
          lineNum: cIdx === 0 ? idx + 1 : 0,
          text: chunk,
        });
      });
    }
  });

  const pages: PrintLineItem[][] = [];
  for (let i = 0; i < wrapped.length; i += linesPerPage) {
    pages.push(wrapped.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) {
    pages.push([{ lineNum: 1, text: '' }]);
  }
  return pages;
}
