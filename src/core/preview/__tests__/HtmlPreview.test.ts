import { describe, it, expect } from 'vitest';
import {
  buildSandboxedPreviewHtml,
  escapeHtml,
  getPreviewIframeSandbox,
  isHtmlDocumentTitle,
} from '../HtmlPreview';

describe('HtmlPreview', () => {
  it('escapes HTML special characters including quotes and angle brackets', () => {
    expect(escapeHtml(`</title><script>alert("x"&'y')</script>`)).toBe(
      '&lt;/title&gt;&lt;script&gt;alert(&quot;x&quot;&amp;&#39;y&#39;)&lt;/script&gt;'
    );
  });

  it('detects HTML document filenames case-insensitively', () => {
    expect(isHtmlDocumentTitle('index.html')).toBe(true);
    expect(isHtmlDocumentTitle('PAGE.HTM')).toBe(true);
    expect(isHtmlDocumentTitle('doc.xhtml')).toBe(true);
    expect(isHtmlDocumentTitle('notes.txt')).toBe(false);
  });

  it('escapes title and body and adds restrictive CSP for non-HTML documents', () => {
    const { isHtml, html } = buildSandboxedPreviewHtml(
      'evil</title><script>alert(1)</script>.txt',
      '<b>hello</b> & "world"'
    );

    expect(isHtml).toBe(false);
    expect(html).toContain("default-src 'none'");
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;.txt');
    expect(html).toContain('&lt;b&gt;hello&lt;/b&gt; &amp; &quot;world&quot;');
  });

  it('never enables allow-same-origin on preview iframe sandbox attribute', () => {
    expect(getPreviewIframeSandbox(false, false)).toBe('');
    expect(getPreviewIframeSandbox(false, true)).toBe('');
    expect(getPreviewIframeSandbox(true, false)).toBe('');
    expect(getPreviewIframeSandbox(true, true)).toBe('allow-scripts');
    expect(getPreviewIframeSandbox(true, true)).not.toContain('allow-same-origin');
  });
});
