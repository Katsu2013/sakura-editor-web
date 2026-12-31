import React, { useState, useMemo } from 'react';
import type { TextBuffer } from '../../../core/buffer/TextBuffer';
import { PrintIcon } from '../Icons/SakuraIcons';
import {
  type PageSetupSettings,
  DEFAULT_PAGE_SETUP_SETTINGS,
  PAPER_LABELS,
  calculatePrintPages,
  getPaperDimensions,
  resolveHeaderFooterSections,
  resolvePrintFontFamily,
  resolvePrintFontSizePt,
} from '../../../core/print/PrintEngine';

interface PrintPreviewDialogProps {
  isOpen: boolean;
  onClose: () => void;
  buffer: TextBuffer;
  title: string;
  pageSetup?: PageSetupSettings;
  wrapColumn?: number;
  fontFamily?: string;
  fontSize?: number;
  tabSize?: number;
  onRequestPrint?: () => void;
  onOpenPageSetup?: () => void;
}

export const PrintPreviewDialog: React.FC<PrintPreviewDialogProps> = ({
  isOpen,
  onClose,
  buffer,
  title,
  pageSetup = DEFAULT_PAGE_SETUP_SETTINGS,
  wrapColumn,
  fontFamily = '"MS Gothic", "BIZ UDGothic", "Courier New", monospace',
  fontSize = 12,
  tabSize = 4,
  onRequestPrint,
  onOpenPageSetup,
}) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [isTwoPage, setIsTwoPage] = useState(false);
  const [zoom, setZoom] = useState<number>(100);
  const [isPageJumpOpen, setIsPageJumpOpen] = useState(false);
  const [pageJumpInput, setPageJumpInput] = useState('1');

  const effectiveFontSizePt =
    pageSetup.fontHeightTenthMm !== undefined ? resolvePrintFontSizePt(pageSetup) : fontSize;

  const bufferVersion = buffer.getVersion();
  const pages = useMemo(() => {
    if (!isOpen) return [[]];
    void bufferVersion;
    return calculatePrintPages(buffer.getText(), pageSetup, wrapColumn, {
      fontSizePt: effectiveFontSizePt,
      tabSize,
    });
  }, [isOpen, buffer, bufferVersion, pageSetup, wrapColumn, effectiveFontSizePt, tabSize]);

  if (!isOpen) return null;

  const totalPages = pages.length;
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const handlePrint = () => {
    if (onRequestPrint) {
      onRequestPrint();
    } else {
      window.print();
    }
  };

  const isLandscape = pageSetup.orientation === 'landscape';
  const paperDims = getPaperDimensions(pageSetup);
  const MM_TO_PX = 96 / 25.4;
  const pageWidthPx = Math.round(paperDims.widthMm * MM_TO_PX);
  const pageMinHeightPx = Math.round(paperDims.heightMm * MM_TO_PX);
  const resolvedFontFamily = resolvePrintFontFamily(pageSetup, fontFamily);
  const paperLabel = `${PAPER_LABELS[pageSetup.paperSize] || pageSetup.paperSize} ${isLandscape ? '横' : '縦'}`;

  const renderSinglePage = (pageIndex: number) => {
    const pageLines = pages[pageIndex] || [];
    const headerSec = resolveHeaderFooterSections(pageSetup, 'header', pageIndex + 1, totalPages, title);
    const footerSec = resolveHeaderFooterSections(pageSetup, 'footer', pageIndex + 1, totalPages, title);
    const hasHeader = Boolean(headerSec.left || headerSec.center || headerSec.right);
    const hasFooter = Boolean(footerSec.left || footerSec.center || footerSec.right);
    const lineHeightRatio = 1 + (pageSetup.lineSpacingPercent ?? 30) / 100;

    const scale = zoom / 100;
    const scaledWidth = Math.round(pageWidthPx * scale);
    const scaledHeight = Math.round(pageMinHeightPx * scale);

    return (
      <div
        key={pageIndex}
        style={{
          width: `${scaledWidth}px`,
          minHeight: `${scaledHeight}px`,
          flexShrink: 0,
          margin: '12px auto',
          position: 'relative',
        }}
      >
      <div
        style={{
          width: `${pageWidthPx}px`,
          height: `${pageMinHeightPx}px`,
          backgroundColor: '#ffffff',
          boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
          paddingTop: `${pageSetup.marginTop * MM_TO_PX}px`,
          paddingBottom: `${pageSetup.marginBottom * MM_TO_PX}px`,
          paddingLeft: `${pageSetup.marginLeft * MM_TO_PX}px`,
          paddingRight: `${pageSetup.marginRight * MM_TO_PX}px`,
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          fontFamily: resolvedFontFamily,
          fontSize: `${effectiveFontSizePt}pt`,
          lineHeight: lineHeightRatio,
          color: '#000000',
        }}
      >
        {/* 印刷可能領域（本家実機どおり黒枠内にヘッダー2行領域・本文・フッター2行領域を配置） */}
        <div
          data-testid="print-page-frame"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            border: '1px solid #000000',
            padding: '1px 3px',
            boxSizing: 'border-box',
            overflow: 'hidden',
          }}
        >
          {hasHeader && (
            <div
              className="sakura-print-header"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                flexShrink: 0,
                marginBottom: `${lineHeightRatio}em`,
              }}
            >
              <span style={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {headerSec.left}
              </span>
              <span style={{ flex: 1, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {headerSec.center}
              </span>
              <span style={{ flex: 1, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {headerSec.right}
              </span>
            </div>
          )}

          {/* 本文エリア */}
          <div
            style={{
              flex: 1,
              whiteSpace: 'pre',
              overflow: 'hidden',
            }}
          >
            {pageLines.map((item, idx) => (
              <div key={idx} style={{ display: 'flex' }}>
                {pageSetup.showLineNumbers && (
                  <span
                    style={{
                      width: '45px',
                      textAlign: 'right',
                      paddingRight: '10px',
                      color: '#666666',
                      userSelect: 'none',
                      flexShrink: 0,
                    }}
                  >
                    {item.lineNum > 0 ? item.lineNum : ''}
                  </span>
                )}
                <span style={{ flex: 1, wordBreak: 'break-all' }}>{item.text || '\u00A0'}</span>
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
                flexShrink: 0,
                marginTop: `${lineHeightRatio}em`,
              }}
            >
              <span style={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {footerSec.left}
              </span>
              <span style={{ flex: 1, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {footerSec.center}
              </span>
              <span style={{ flex: 1, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {footerSec.right}
              </span>
            </div>
          )}
        </div>
      </div>
      </div>
    );
  };

  return (
    <div
      className="sakura-preview-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="印刷プレビュー"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: '#606060',
        zIndex: 99999,
        display: 'flex',
        flexDirection: 'column',
        userSelect: 'none',
      }}
    >
      {/* 本家 v2.4.3 準拠 2段ツールバー */}
      <div
        style={{
          backgroundColor: '#ece9d8',
          borderBottom: '2px solid #999999',
          display: 'flex',
          flexDirection: 'column',
          padding: '4px 8px',
          gap: '4px',
          fontFamily: '"MS UI Gothic", "Meiryo", sans-serif',
          fontSize: '12px',
        }}
      >
        {/* 1段目 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <button
            onClick={handlePrint}
            className="sakura-dialog-btn primary"
            style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 'bold', minWidth: '86px', justifyContent: 'center' }}
          >
            <PrintIcon size={14} />
            印刷(P)...
          </button>

          <button
            disabled={safeCurrentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="sakura-dialog-btn"
          >
            前(V)
          </button>
          <button
            disabled={safeCurrentPage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            className="sakura-dialog-btn"
          >
            次(N)
          </button>
          <button
            type="button"
            className="sakura-dialog-btn"
            title="ページ番号を指定して移動"
            onClick={() => {
              setPageJumpInput(String(safeCurrentPage));
              setIsPageJumpOpen(true);
            }}
          >
            ...
          </button>

          <span style={{ fontSize: '12px', margin: '0 6px', color: '#000000' }}>
            {safeCurrentPage}/{totalPages}頁
          </span>

          <div style={{ flex: 1 }} />

          <button
            onClick={() => setIsTwoPage((p) => !p)}
            className={`sakura-dialog-btn ${isTwoPage ? 'active' : ''}`}
          >
            {isTwoPage ? '1ページ表示' : '2ページ表示'}
          </button>
        </div>

        {/* 2段目 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="sakura-dialog-btn"
            disabled={!onOpenPageSetup}
            title={onOpenPageSetup ? '印刷ページ設定を開く' : 'メニューの「印刷ページ設定」から変更できます'}
            onClick={() => onOpenPageSetup?.()}
            style={{ minWidth: '86px' }}
          >
            ページ設定(S)...
          </button>

          <button
            type="button"
            className="sakura-dialog-btn"
            disabled={zoom <= 10}
            onClick={() => setZoom((z) => Math.max(10, z - 10))}
          >
            縮小(O)
          </button>
          <button
            type="button"
            className="sakura-dialog-btn"
            disabled={zoom >= 400}
            onClick={() => setZoom((z) => Math.min(400, z + 10))}
          >
            拡大(I)
          </button>
          <span style={{ minWidth: '42px', textAlign: 'center', color: '#000000' }}>{zoom} %</span>

          <button
            type="button"
            onClick={onClose}
            className="sakura-dialog-btn"
          >
            戻る(Q)
          </button>

          <span style={{ fontSize: '11px', color: '#333333', marginLeft: '6px' }}>
            {paperLabel}
          </span>
          <span style={{ fontSize: '10px', color: '#64748b', marginLeft: 'auto' }}>
            ※プリンター選択・滑らか表示はブラウザ制約により未対応（印刷時はブラウザ印刷ダイアログを使用）
          </span>
        </div>
      </div>

      {/* プレビュー表示キャンバス */}
      <div
        style={{
          flex: 1,
          overflow: 'auto',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'flex-start',
          padding: '16px',
          gap: '24px',
          backgroundColor: '#7f7f7f',
        }}
      >
        {isTwoPage ? (
          <>
            {renderSinglePage(safeCurrentPage - 1)}
            {safeCurrentPage < totalPages && renderSinglePage(safeCurrentPage)}
          </>
        ) : (
          renderSinglePage(safeCurrentPage - 1)
        )}
      </div>

      {/* 本家 v2.4.3 準拠「プレビューページ指定」モーダル */}
      {isPageJumpOpen && (
        <div
          className="sakura-dialog-overlay"
          style={{ zIndex: 100001 }}
          onClick={() => setIsPageJumpOpen(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setIsPageJumpOpen(false);
            }
          }}
        >
          <div
            className="sakura-dialog-window"
            role="dialog"
            aria-modal="true"
            aria-label="プレビューページ指定"
            onClick={(e) => e.stopPropagation()}
            style={{ width: '320px', maxWidth: 'calc(100vw - 24px)' }}
          >
            <div className="sakura-dialog-titlebar">
              <span>プレビューページ指定</span>
              <span
                style={{ cursor: 'pointer', padding: '0 4px' }}
                onClick={() => setIsPageJumpOpen(false)}
              >
                ✕
              </span>
            </div>
            <form
              className="sakura-dialog-body"
              style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}
              onSubmit={(e) => {
                e.preventDefault();
                const n = Math.floor(Number(pageJumpInput));
                if (Number.isFinite(n) && n >= 1) {
                  setCurrentPage(Math.min(totalPages, n));
                }
                setIsPageJumpOpen(false);
              }}
            >
              <label htmlFor="preview-page-jump-input">
                表示するページ番号を指定してください。(1 - {totalPages})
              </label>
              <input
                id="preview-page-jump-input"
                type="number"
                autoFocus
                min={1}
                max={totalPages}
                value={pageJumpInput}
                onChange={(e) => setPageJumpInput(e.target.value)}
                style={{ padding: '3px 6px', border: '1px solid #7f9db9', fontSize: '12px' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', marginTop: '4px' }}>
                <button type="submit" className="sakura-dialog-btn primary" style={{ minWidth: '72px' }}>
                  OK
                </button>
                <button
                  type="button"
                  className="sakura-dialog-btn"
                  style={{ minWidth: '72px' }}
                  onClick={() => setIsPageJumpOpen(false)}
                >
                  キャンセル(X)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
