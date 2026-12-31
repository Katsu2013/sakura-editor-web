import React, { useMemo, useState } from 'react';
import { PrintIcon } from '../Icons/SakuraIcons';
import {
  type PageSetupSettings,
  DEFAULT_PAGE_SETUP_SETTINGS,
  PAPER_LABELS,
  fontHeightTenthMmToPt,
  getPrintGridMetrics,
} from '../../../core/print/PrintEngine';

interface PageSetupDialogProps {
  isOpen: boolean;
  settings?: PageSetupSettings;
  onClose: () => void;
  onApply?: (settings: PageSetupSettings) => void;
}

export type { PageSetupSettings };

export const PageSetupDialog: React.FC<PageSetupDialogProps> = ({
  isOpen,
  settings = DEFAULT_PAGE_SETUP_SETTINGS,
  onClose,
  onApply,
}) => {
  const [settingName, setSettingName] = useState(settings.settingName ?? '印刷設定 1');
  const [isRenaming, setIsRenaming] = useState(false);
  const [paperSize, setPaperSize] = useState(settings.paperSize);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(settings.orientation);
  const [marginTop, setMarginTop] = useState(settings.marginTop);
  const [marginBottom, setMarginBottom] = useState(settings.marginBottom);
  const [marginLeft, setMarginLeft] = useState(settings.marginLeft);
  const [marginRight, setMarginRight] = useState(settings.marginRight);
  const [fontHeightTenthMm, setFontHeightTenthMm] = useState(settings.fontHeightTenthMm ?? 24);
  const [lineSpacingPercent, setLineSpacingPercent] = useState(settings.lineSpacingPercent ?? 30);
  const [columns, setColumns] = useState(settings.columns ?? 1);
  const [columnGapMm, setColumnGapMm] = useState(settings.columnGapMm ?? 7);
  const [showLineNumbers, setShowLineNumbers] = useState(settings.showLineNumbers);
  const [wordWrap, setWordWrap] = useState(settings.wordWrap ?? true);
  const [headerEnabled, setHeaderEnabled] = useState(settings.headerEnabled ?? false);
  const [footerEnabled, setFooterEnabled] = useState(settings.footerEnabled ?? false);
  const [headerLeft, setHeaderLeft] = useState(settings.headerLeft ?? settings.headerText ?? '$f');
  const [headerCenter, setHeaderCenter] = useState(settings.headerCenter ?? '');
  const [headerRight, setHeaderRight] = useState(settings.headerRight ?? '');
  const [footerLeft, setFooterLeft] = useState(settings.footerLeft ?? '');
  const [footerCenter, setFooterCenter] = useState(settings.footerCenter ?? settings.footerText ?? '- $p -');
  const [footerRight, setFooterRight] = useState(settings.footerRight ?? '');

  const [prevSync, setPrevSync] = useState({ isOpen, settings });
  if (prevSync.isOpen !== isOpen || prevSync.settings !== settings) {
    setPrevSync({ isOpen, settings });
    if (isOpen) {
      setSettingName(settings.settingName ?? '印刷設定 1');
      setIsRenaming(false);
      setPaperSize(settings.paperSize);
      setOrientation(settings.orientation);
      setMarginTop(settings.marginTop);
      setMarginBottom(settings.marginBottom);
      setMarginLeft(settings.marginLeft);
      setMarginRight(settings.marginRight);
      setFontHeightTenthMm(settings.fontHeightTenthMm ?? 24);
      setLineSpacingPercent(settings.lineSpacingPercent ?? 30);
      setColumns(settings.columns ?? 1);
      setColumnGapMm(settings.columnGapMm ?? 7);
      setShowLineNumbers(settings.showLineNumbers);
      setWordWrap(settings.wordWrap ?? true);
      setHeaderEnabled(settings.headerEnabled ?? false);
      setFooterEnabled(settings.footerEnabled ?? false);
      setHeaderLeft(settings.headerLeft ?? settings.headerText ?? '$f');
      setHeaderCenter(settings.headerCenter ?? '');
      setHeaderRight(settings.headerRight ?? '');
      setFooterLeft(settings.footerLeft ?? '');
      setFooterCenter(settings.footerCenter ?? settings.footerText ?? '- $p -');
      setFooterRight(settings.footerRight ?? '');
    }
  }

  const draftSettings = useMemo<PageSetupSettings>(
    () => ({
      settingName: settingName.trim() || '印刷設定 1',
      paperSize,
      orientation,
      marginTop,
      marginBottom,
      marginLeft,
      marginRight,
      fontHeightTenthMm,
      lineSpacingPercent,
      columns,
      columnGapMm,
      showLineNumbers,
      wordWrap,
      headerEnabled,
      footerEnabled,
      headerLeft,
      headerCenter,
      headerRight,
      footerLeft,
      footerCenter,
      footerRight,
      headerText: headerLeft,
      footerText: footerCenter,
      tabSize: settings.tabSize ?? 4,
    }),
    [
      settingName,
      paperSize,
      orientation,
      marginTop,
      marginBottom,
      marginLeft,
      marginRight,
      fontHeightTenthMm,
      lineSpacingPercent,
      columns,
      columnGapMm,
      showLineNumbers,
      wordWrap,
      headerEnabled,
      footerEnabled,
      headerLeft,
      headerCenter,
      headerRight,
      footerLeft,
      footerCenter,
      footerRight,
      settings.tabSize,
    ]
  );

  const metrics = useMemo(() => getPrintGridMetrics(draftSettings), [draftSettings]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const clampMargin = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : 0);
    const dims: Record<string, { w: number; h: number }> = {
      A4: { w: 210, h: 297 },
      A3: { w: 297, h: 420 },
      B5: { w: 182, h: 257 },
      Letter: { w: 215.9, h: 279.4 },
    };
    const base = dims[paperSize] || dims.A4;
    const pageW = orientation === 'landscape' ? base.h : base.w;
    const pageH = orientation === 'landscape' ? base.w : base.h;
    const mt = clampMargin(marginTop);
    const mb = clampMargin(marginBottom);
    const ml = clampMargin(marginLeft);
    const mr = clampMargin(marginRight);
    if (mt + mb >= pageH - 20 || ml + mr >= pageW - 20) {
      alert('余白が大きすぎます。印字領域が確保できるよう余白を小さくしてください。');
      return;
    }
    const safeFontH = Math.max(10, Math.min(200, Math.round(Number.isFinite(fontHeightTenthMm) ? fontHeightTenthMm : 24)));
    const safeSpacing = Math.max(0, Math.min(300, Math.round(Number.isFinite(lineSpacingPercent) ? lineSpacingPercent : 30)));
    const safeCols = Math.max(1, Math.min(4, Math.floor(Number.isFinite(columns) ? columns : 1)));
    const safeGap = Math.max(0, Math.min(50, Math.round(Number.isFinite(columnGapMm) ? columnGapMm : 7)));
    onApply?.({
      ...draftSettings,
      marginTop: mt,
      marginBottom: mb,
      marginLeft: ml,
      marginRight: mr,
      fontHeightTenthMm: safeFontH,
      lineSpacingPercent: safeSpacing,
      columns: safeCols,
      columnGapMm: safeGap,
      headerText: headerLeft,
      footerText: footerCenter,
    });
    onClose();
  };

  const numInputStyle: React.CSSProperties = {
    width: '54px',
    padding: '2px 4px',
    border: '1px solid #7f9db9',
    fontSize: '12px',
  };

  return (
    <div className="sakura-dialog-overlay" onClick={onClose} style={{ zIndex: 100000 }}>
      <div
        className="sakura-dialog-window"
        role="dialog"
        aria-modal="true"
        aria-label="印刷ページ設定"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(660px, calc(100vw - 24px))',
          maxHeight: 'calc(100vh - 24px)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div className="sakura-dialog-titlebar" style={{ flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <PrintIcon size={14} />
            <span>印刷ページ設定</span>
          </div>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={onClose}>✕</span>
        </div>

        <form
          onSubmit={handleSave}
          className="sakura-dialog-body"
          style={{ padding: '10px 12px', fontSize: '12px', overflowY: 'auto', minHeight: 0 }}
        >
          {/* ページ設定(1) + 設定名変更(2)... */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <label style={{ whiteSpace: 'nowrap' }}>ページ設定(1)</label>
            {isRenaming ? (
              <input
                type="text"
                autoFocus
                value={settingName}
                onChange={(e) => setSettingName(e.target.value)}
                onBlur={() => setIsRenaming(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    setIsRenaming(false);
                  }
                }}
                style={{ flex: 1, padding: '2px 6px', border: '1px solid #7f9db9', fontSize: '12px' }}
              />
            ) : (
              <select
                value={settingName}
                onChange={(e) => setSettingName(e.target.value)}
                style={{ flex: 1, padding: '2px 6px', border: '1px solid #7f9db9', fontSize: '12px' }}
              >
                <option value={settingName}>{settingName}</option>
              </select>
            )}
            <button
              type="button"
              className="sakura-dialog-btn"
              onClick={() => setIsRenaming((v) => !v)}
            >
              設定名変更(2)...
            </button>
          </div>

          {/* 設定グループボックス */}
          <fieldset style={{ border: '1px solid #7f9db9', padding: '8px 10px', marginBottom: '10px' }}>
            <legend style={{ fontSize: '12px', padding: '0 4px', color: '#1e3a8a' }}>設定</legend>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 220px)', gap: '12px' }}>
              {/* 左列: フォント高・行送り・段数・段の隙間・余白 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '92px' }}>フォント高(P)</span>
                  <input
                    type="number"
                    min={10}
                    max={200}
                    value={fontHeightTenthMm}
                    onChange={(e) => setFontHeightTenthMm(Number(e.target.value))}
                    style={numInputStyle}
                  />
                  <span>(1/10mm)</span>
                  <span style={{ color: '#334155', marginLeft: '4px' }}>
                    {fontHeightTenthMmToPt(fontHeightTenthMm).toFixed(1)}pt
                  </span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '92px' }}>行送り(S)</span>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={lineSpacingPercent}
                    onChange={(e) => setLineSpacingPercent(Number(e.target.value))}
                    style={numInputStyle}
                  />
                  <span>(%)</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '92px' }}>段数(C)</span>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={columns}
                    onChange={(e) => setColumns(Number(e.target.value))}
                    style={numInputStyle}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '92px' }}>段の隙間(E)</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={columnGapMm}
                    onChange={(e) => setColumnGapMm(Number(e.target.value))}
                    style={numInputStyle}
                  />
                  <span>(mm)</span>
                </label>
              </div>

              {/* 右列: オプション + 実計算メトリクス */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <input
                    type="checkbox"
                    checked={showLineNumbers}
                    onChange={(e) => setShowLineNumbers(e.target.checked)}
                  />
                  <span>行番号を印刷(N)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <input
                    type="checkbox"
                    checked={wordWrap}
                    onChange={(e) => setWordWrap(e.target.checked)}
                  />
                  <span>英文ワードラップ(W)</span>
                </label>

                <div
                  style={{
                    marginTop: '6px',
                    border: '1px solid #94a3b8',
                    background: '#f8fafc',
                    padding: '6px 8px',
                    lineHeight: 1.6,
                  }}
                >
                  <div>行あたりの文字数：<strong>{metrics.charsPerLine}</strong></div>
                  <div>縦方向の行数：<strong>{metrics.linesPerPage}</strong></div>
                </div>
              </div>
            </div>

            {/* 用紙サイズ・向き */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px', marginTop: '10px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>用紙サイズ(Z)</span>
                <select
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value)}
                  style={{ padding: '2px 6px', border: '1px solid #7f9db9', fontSize: '12px' }}
                >
                  {Object.entries(PAPER_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </label>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span>用紙の向き</span>
                <label>
                  <input
                    type="radio"
                    name="orientation"
                    checked={orientation === 'portrait'}
                    onChange={() => setOrientation('portrait')}
                  />
                  縦(I)
                </label>
                <label>
                  <input
                    type="radio"
                    name="orientation"
                    checked={orientation === 'landscape'}
                    onChange={() => setOrientation('landscape')}
                  />
                  横(A)
                </label>
              </div>
            </div>

            {/* 余白 + ヘッダー・フッター 3 分割 */}
            <div style={{ display: 'grid', gridTemplateColumns: '185px minmax(0, 1fr)', gap: '12px', marginTop: '10px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: 0 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: '68px' }}>余白／上(T)</span>
                  <input type="number" min={0} max={100} value={marginTop} onChange={(e) => setMarginTop(Number(e.target.value))} style={numInputStyle} />
                  <span>(mm)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: '68px', textAlign: 'right' }}>下(B)</span>
                  <input type="number" min={0} max={100} value={marginBottom} onChange={(e) => setMarginBottom(Number(e.target.value))} style={numInputStyle} />
                  <span>(mm)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: '68px', textAlign: 'right' }}>左(L)</span>
                  <input type="number" min={0} max={100} value={marginLeft} onChange={(e) => setMarginLeft(Number(e.target.value))} style={numInputStyle} />
                  <span>(mm)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: '68px', textAlign: 'right' }}>右(R)</span>
                  <input type="number" min={0} max={100} value={marginRight} onChange={(e) => setMarginRight(Number(e.target.value))} style={numInputStyle} />
                  <span>(mm)</span>
                </label>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                    <span>ヘッダー(U)</span>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <input type="checkbox" checked={headerEnabled} onChange={(e) => setHeaderEnabled(e.target.checked)} />
                      <span>使用</span>
                    </label>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '4px' }}>
                    <input type="text" aria-label="ヘッダー左" value={headerLeft} onChange={(e) => setHeaderLeft(e.target.value)} style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '2px 4px', border: '1px solid #7f9db9', fontSize: '11px' }} />
                    <input type="text" aria-label="ヘッダー中央" value={headerCenter} onChange={(e) => setHeaderCenter(e.target.value)} style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '2px 4px', border: '1px solid #7f9db9', fontSize: '11px' }} />
                    <input type="text" aria-label="ヘッダー右" value={headerRight} onChange={(e) => setHeaderRight(e.target.value)} style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '2px 4px', border: '1px solid #7f9db9', fontSize: '11px' }} />
                  </div>
                </div>

                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                    <span>フッター(D)</span>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <input type="checkbox" checked={footerEnabled} onChange={(e) => setFooterEnabled(e.target.checked)} />
                      <span>使用</span>
                    </label>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '4px' }}>
                    <input type="text" aria-label="フッター左" value={footerLeft} onChange={(e) => setFooterLeft(e.target.value)} style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '2px 4px', border: '1px solid #7f9db9', fontSize: '11px' }} />
                    <input type="text" aria-label="フッター中央" value={footerCenter} onChange={(e) => setFooterCenter(e.target.value)} style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '2px 4px', border: '1px solid #7f9db9', fontSize: '11px' }} />
                    <input type="text" aria-label="フッター右" value={footerRight} onChange={(e) => setFooterRight(e.target.value)} style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '2px 4px', border: '1px solid #7f9db9', fontSize: '11px' }} />
                  </div>
                </div>
              </div>
            </div>

            <div style={{ fontSize: '10px', color: '#475569', marginTop: '8px', lineHeight: 1.4, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
              ※ブラウザ版注記: 半角/全角フォント個別指定・カラー印刷・禁則/ぶら下げ個別切替・ヘッダー/フッター別フォントは未対応（禁則処理は標準適用）。特殊記号は <code>$f</code> / <code>$p</code> / <code>$P</code> / <code>$d</code> / <code>$t</code> 等に対応。
            </div>
          </fieldset>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexShrink: 0 }}>
            <button type="submit" className="sakura-dialog-btn primary">
              OK
            </button>
            <button type="button" className="sakura-dialog-btn" onClick={onClose}>
              キャンセル(X)
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
