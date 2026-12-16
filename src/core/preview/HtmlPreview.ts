/**
 * HTML 特殊文字を完全にエスケープする
 */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * ファイル名から HTML 文書かどうかを判定する（大文字小文字を区別しない）
 */
export function isHtmlDocumentTitle(title: string): boolean {
  return /\.(?:html?|xhtml)$/i.test(title.trim());
}

/**
 * サンドボックス iframe の srcdoc 用 HTML を構築する。
 * 非HTML文書ではタイトル・本文ともに完全にエスケープし、CSP でスクリプトを禁止する。
 */
export function buildSandboxedPreviewHtml(
  title: string,
  content: string
): { isHtml: boolean; html: string } {
  const isHtml = isHtmlDocumentTitle(title);
  if (isHtml) {
    return { isHtml: true, html: content };
  }

  const safeTitle = escapeHtml(title);
  const safeContent = escapeHtml(content);
  const html =
    `<!DOCTYPE html><html><head><meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">` +
    `<title>${safeTitle}</title>` +
    `<style>body{font-family:"Yu Gothic UI","Meiryo",sans-serif;padding:16px;margin:0;white-space:pre-wrap;word-break:break-word;background:#ffffff;color:#111111;font-size:13px;line-height:1.5;}</style>` +
    `</head><body>${safeContent}</body></html>`;

  return { isHtml: false, html };
}

/**
 * iframe の sandbox 属性値を返す。
 * アプリの localStorage 等へのアクセスを防ぐため allow-same-origin は絶対に付与しない。
 */
export function getPreviewIframeSandbox(isHtml: boolean, allowScripts: boolean): string {
  if (isHtml && allowScripts) {
    return 'allow-scripts';
  }
  return '';
}
