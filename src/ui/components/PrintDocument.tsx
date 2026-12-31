import React, { useMemo } from 'react';
import ReactDOM from 'react-dom';
import type { TextBuffer } from '../../core/buffer/TextBuffer';
import {
  type PageSetupSettings,
  calculatePrintPages,
  getPaperDimensions,
  resolveHeaderFooterSections,
  resolvePrintFontFamily,
  resolvePrintFontSizePt,
} from '../../core/print/PrintEngine';

interface PrintDocumentProps {
  buffer: TextBuffer;
  title: string;
  pageSetup: PageSetupSettings;
  wrapColumn?: number;
  fontFamily?: string;
  fontSize?: number;
  tabSize?: number;
  enabled?: boolean;
}

export const PrintDocument: React.FC<PrintDocumentProps> = React.memo(({
  buffer,
  title,
  pageSetup,
  wrapColumn,
  fontFamily = '"MS Gothic", "BIZ UDGothic", "Courier New", monospace',
  fontSize = 10,
  tabSize = 4,
  enabled = true,
}) => {
  const bufferVersion = buffer.getVersion();
  const effectiveFontSizePt = pageSetup.fontHeightTenthMm !== undefined ? resolvePrintFontSizePt(pageSetup) : fontSize;
  const pages = useMemo(() => {
    if (!enabled) return [];
    void bufferVersion;
    return calculatePrintPages(buffer.getText(), pageSetup, wrapColumn, {
      fontSizePt: effectiveFontSizePt,
      tabSize,
    });
  }, [enabled, buffer, bufferVersion, pageSetup, wrapColumn, effectiveFontSizePt, tabSize]);

  if (!enabled) return null;
  const targetEl = typeof document !== 'undefined' ? document.getElementById('sakura-print-area') : null;
  if (!targetEl) return null;

  const totalPages = pages.length;
  const dims = getPaperDimensions(pageSetup);
  const resolvedFontFamily = resolvePrintFontFamily(pageSetup, fontFamily);

  const content = (
    <div className="sakura-print-container">
      {/* 動的 @page ルール（mm 寸法を直接反映） */}
      <style>{`
        @media print {
          @page {
            size: ${dims.widthMm}mm ${dims.heightMm}mm;
            margin: 0;
          }
        }
      `}</style>

      {pages.map((pageLines, pIdx) => {
        const headerSec = resolveHeaderFooterSections(pageSetup, 'header', pIdx + 1, totalPages, title);
        const footerSec = resolveHeaderFooterSections(pageSetup, 'footer', pIdx + 1, totalPages, title);
        const hasHeader = Boolean(headerSec.left || headerSec.center || headerSec.right);
        const hasFooter = Boolean(footerSec.left || footerSec.center || footerSec.right);
        const lineHeightRatio = 1 + (pageSetup.lineSpacingPercent ?? 30) / 100;

        return (
          <div
            key={pIdx}
            className="sakura-print-page"
            style={{
              width: `${dims.widthMm}mm`,
              height: `${dims.heightMm}mm`,
              paddingTop: `${pageSetup.marginTop}mm`,
              paddingBottom: `${pageSetup.marginBottom}mm`,
              paddingLeft: `${pageSetup.marginLeft}mm`,
              paddingRight: `${pageSetup.marginRight}mm`,
              fontFamily: resolvedFontFamily,
              fontSize: `${effectiveFontSizePt}pt`,
              lineHeight: lineHeightRatio,
            }}
          >
            {/* 印刷可能領域（ヘッダー2行領域・本文・フッター2行領域を同一領域内に配置） */}
            <div className="sakura-print-frame">
              {hasHeader && (
                <div
                  className="sakura-print-header"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    marginBottom: `${lineHeightRatio}em`,
                  }}
                >
                  <span className="sakura-print-header-left" style={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{headerSec.left}</span>
                  <span className="sakura-print-header-center" style={{ flex: 1, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{headerSec.center}</span>
                  <span className="sakura-print-header-right" style={{ flex: 1, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{headerSec.right}</span>
                </div>
              )}

              {/* 本文エリア */}
              <div className="sakura-print-body">
                {pageLines.map((item, lIdx) => (
                  <div key={lIdx} className="sakura-print-line">
                    {pageSetup.showLineNumbers && (
                      <span className="sakura-print-linenum">
                        {item.lineNum > 0 ? String(item.lineNum).padStart(4, ' ') : '    '}
                      </span>
                    )}
                    <span className="sakura-print-text">{item.text || '\u00A0'}</span>
                  </div>
                ))}
              </div>

              {hasFooter && (
                <div
                  className="sakura-print-footer"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    marginTop: `${lineHeightRatio}em`,
                  }}
                >
                  <span className="sakura-print-footer-left" style={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{footerSec.left}</span>
                  <span className="sakura-print-footer-center" style={{ flex: 1, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{footerSec.center}</span>
                  <span className="sakura-print-footer-right" style={{ flex: 1, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{footerSec.right}</span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  return ReactDOM.createPortal(content, targetEl);
});
