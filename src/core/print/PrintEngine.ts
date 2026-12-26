export interface PageSetupSettings {
  paperSize: string; // 'A4' | 'A3' | 'B5' | 'Letter'
  orientation: 'portrait' | 'landscape';
  marginTop: number; // mm
  marginBottom: number; // mm
  marginLeft: number; // mm
  marginRight: number; // mm
  showLineNumbers: boolean;
  headerText: string;
  footerText: string;
}

export const DEFAULT_PAGE_SETUP_SETTINGS: PageSetupSettings = {
  paperSize: 'A4',
  orientation: 'portrait',
  marginTop: 20,
  marginBottom: 20,
  marginLeft: 15,
  marginRight: 15,
  showLineNumbers: true,
  headerText: '&f',
  footerText: '- &p -',
};

export interface PrintLineItem {
  lineNum: number; // 1-based, or 0 if wrapped line
  text: string;
}

export const PAPER_DIMENSIONS: Record<string, { widthMm: number; heightMm: number }> = {
  A4: { widthMm: 210, heightMm: 297 },
  A3: { widthMm: 297, heightMm: 420 },
  B5: { widthMm: 182, heightMm: 257 },
  Letter: { widthMm: 215.9, heightMm: 279.4 },
};

export function getPaperDimensions(settings: PageSetupSettings): { widthMm: number; heightMm: number } {
  const base = PAPER_DIMENSIONS[settings.paperSize] || PAPER_DIMENSIONS['A4'];
  if (settings.orientation === 'landscape') {
    return { widthMm: base.heightMm, heightMm: base.widthMm };
  }
  return base;
}

/**
 * 全角・半角判定による文字幅計算
 */
export function getCharWidth(ch: string): number {
  const code = ch.codePointAt(0) || 0;
  if (code > 0xffff) {
    return 2;
  }
  if (
    (code >= 0x3000 && code <= 0x9fff) ||
    (code >= 0xff01 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0xac00 && code <= 0xd7af)
  ) {
    return 2;
  }
  return 1;
}

export function getLineWidth(text: string): number {
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const isSurrogate = code >= 0xd800 && code <= 0xdbff && i + 1 < text.length;
    const ch = isSurrogate ? text.slice(i, i + 2) : text[i];
    w += getCharWidth(ch);
    if (isSurrogate) i++;
  }
  return w;
}

const PRINT_HEAD_KINSOKU = '、。，．)）]｝」』】〕’”）ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶー・：；？！';
const PRINT_TAIL_KINSOKU = '(（[｛「『【〔‘“';

/**
 * 表示桁数（半角換算）に応じた行の自動折り返し（本家準拠の行頭・行末禁則処理付き）
 */
export function wrapLineByWidth(text: string, maxWidth: number): string[] {
  if (getLineWidth(text) <= maxWidth) return [text];
  const chunks: string[] = [];
  let curChars: string[] = [];
  let curWidths: number[] = [];
  let curW = 0;

  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const isSurrogate = code >= 0xd800 && code <= 0xdbff && i + 1 < text.length;
    const ch = isSurrogate ? text.slice(i, i + 2) : text[i];
    const cw = getCharWidth(ch);
    if (curW + cw > maxWidth && curChars.length > 0) {
      // 行頭禁則: 次の行の先頭が禁則文字なら1文字手前から次行へ送る
      if (PRINT_HEAD_KINSOKU.includes(ch) && curChars.length > 1) {
        const movedChar = curChars.pop()!;
        const movedW = curWidths.pop()!;
        chunks.push(curChars.join(''));
        curChars = [movedChar, ch];
        curWidths = [movedW, cw];
        curW = movedW + cw;
      } else if (curChars.length > 1 && PRINT_TAIL_KINSOKU.includes(curChars[curChars.length - 1])) {
        // 行末禁則: 行末文字が開き括弧等なら次行先頭へ送る
        const movedChar = curChars.pop()!;
        const movedW = curWidths.pop()!;
        chunks.push(curChars.join(''));
        curChars = [movedChar, ch];
        curWidths = [movedW, cw];
        curW = movedW + cw;
      } else {
        chunks.push(curChars.join(''));
        curChars = [ch];
        curWidths = [cw];
        curW = cw;
      }
    } else {
      curChars.push(ch);
      curWidths.push(cw);
      curW += cw;
    }
    if (isSurrogate) i++;
  }
  if (curChars.length > 0) {
    chunks.push(curChars.join(''));
  }
  return chunks;
}

/**
 * ページ設定に応じた1ページあたりの行数を計算
 */
export function getLinesPerPage(settings: PageSetupSettings): number {
  const dims = getPaperDimensions(settings);
  const availHeightMm = dims.heightMm - settings.marginTop - settings.marginBottom - 18;
  const lines = Math.floor(availHeightMm / 4.8);
  return Math.max(15, Math.min(120, lines));
}

/**
 * ページ設定に応じた1行あたりの折り返し文字数を計算
 */
export function getWrapColumn(settings: PageSetupSettings, customWrap?: number): number {
  if (customWrap && customWrap > 20) return customWrap;
  const dims = getPaperDimensions(settings);
  const availWidthMm = dims.widthMm - settings.marginLeft - settings.marginRight;
  const cols = Math.floor(availWidthMm / 2.1);
  return Math.max(40, cols);
}

export interface HeaderFooterSections {
  left: string;
  center: string;
  right: string;
}

/**
 * サクラエディタのマクロ文字書式（&f, &p, &P, &d, &t, &w）を展開
 */
export function formatHeaderFooter(
  template: string,
  page: number,
  totalPages: number,
  title: string
): string {
  if (!template) return '';
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const days = ['日', '月', '火', '水', '木', '金', '土'];
  const dayName = days[now.getDay()];

  let res = template;
  res = res.replace(/&f|\$f/g, title);
  res = res.replace(/&p|\$p/g, String(page));
  res = res.replace(/&P|\$P/g, String(totalPages));
  res = res.replace(/&d|\$d/g, `${yyyy}/${mm}/${dd}`);
  res = res.replace(/&t|\$t/g, `${hh}:${min}`);
  res = res.replace(/&w|\$w/g, dayName);
  return res;
}

/**
 * サクラエディタの配置マクロ（&l 左寄せ, &c 中央揃え, &r 右寄せ）を考慮してヘッダー/フッターをパース
 */
export function parseHeaderFooterSections(
  template: string,
  page: number,
  totalPages: number,
  title: string,
  defaultAlign: 'left' | 'center' | 'right' = 'center'
): HeaderFooterSections {
  if (!template) {
    return { left: '', center: '', right: '' };
  }

  const hasAlignMacro = /&[lcrLCR]/.test(template);
  if (!hasAlignMacro) {
    const formatted = formatHeaderFooter(template, page, totalPages, title);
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

  const tokens = template.split(/(&[lcrLCR])/g);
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
    left: formatHeaderFooter(parts.left.join(''), page, totalPages, title),
    center: formatHeaderFooter(parts.center.join(''), page, totalPages, title),
    right: formatHeaderFooter(parts.right.join(''), page, totalPages, title),
  };
}

/**
 * テキスト全文から印刷用ページ配列を作成
 */
export function calculatePrintPages(
  fullText: string,
  settings: PageSetupSettings,
  customWrap?: number
): PrintLineItem[][] {
  const rawLines = fullText.split(/\r\n|\r|\n/);
  const wrapCol = getWrapColumn(settings, customWrap);
  const linesPerPage = getLinesPerPage(settings);

  const wrapped: PrintLineItem[] = [];
  rawLines.forEach((line, idx) => {
    const chunks = wrapLineByWidth(line, wrapCol);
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
