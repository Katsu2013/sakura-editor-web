import React, { useMemo, useState } from 'react';
import { PrintIcon } from '../Icons/SakuraIcons';
import {
  type PageSetupSettings,
  DEFAULT_PAGE_SETUP_SETTINGS,
  PAPER_LABELS,
  PRINT_FONT_OPTIONS,
  fontHeightTenthMmToPt,
  getPaperDimensions,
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
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState(settings.settingName ?? '印刷設定 1');
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [paperSize, setPaperSize] = useState(settings.paperSize);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(settings.orientation);
  const [halfFontFamily, setHalfFontFamily] = useState(settings.halfFontFamily ?? 'ＭＳ 明朝');
  const [fullFontFamily, setFullFontFamily] = useState(settings.fullFontFamily ?? 'ＭＳ 明朝');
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
  const [kinsokuHead, setKinsokuHead] = useState(settings.kinsokuHead ?? false);
  const [kinsokuTail, setKinsokuTail] = useState(settings.kinsokuTail ?? false);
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
      setIsRenameOpen(false);
      setRenameDraft(settings.settingName ?? '印刷設定 1');
      setIsHelpOpen(false);
      setPaperSize(settings.paperSize);
      setOrientation(settings.orientation);
      setHalfFontFamily(settings.halfFontFamily ?? 'ＭＳ 明朝');
      setFullFontFamily(settings.fullFontFamily ?? 'ＭＳ 明朝');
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
      setKinsokuHead(settings.kinsokuHead ?? false);
      setKinsokuTail(settings.kinsokuTail ?? false);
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
      halfFontFamily,
      fullFontFamily,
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
      kinsokuHead,
      kinsokuTail,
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
      halfFontFamily,
      fullFontFamily,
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
      kinsokuHead,
      kinsokuTail,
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
    const dims = getPaperDimensions(draftSettings);
    const mt = clampMargin(marginTop);
    const mb = clampMargin(marginBottom);
    const ml = clampMargin(marginLeft);
    const mr = clampMargin(marginRight);
    if (mt + mb >= dims.heightMm - 20 || ml + mr >= dims.widthMm - 20) {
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
    width: '56px',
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
            <select
              value={settingName}
              onChange={(e) => setSettingName(e.target.value)}
              style={{ flex: 1, minWidth: 0, padding: '2px 6px', border: '1px solid #7f9db9', fontSize: '12px' }}
            >
              <option value={settingName}>{settingName}</option>
            </select>
            <button
              type="button"
              className="sakura-dialog-btn"
              onClick={() => {
                setRenameDraft(settingName);
                setIsRenameOpen(true);
              }}
            >
              設定名変更(2)...
            </button>
          </div>

          {/* 設定グループボックス */}
          <fieldset style={{ border: '1px solid #7f9db9', padding: '8px 10px', marginBottom: '10px' }}>
            <legend style={{ fontSize: '12px', padding: '0 4px', color: '#1e3a8a' }}>設定</legend>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 220px)', gap: '12px' }}>
              {/* 左列: 半角/全角フォント・フォント高・行送り・段数・段の隙間 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '92px', flexShrink: 0 }}>半角フォント(F)</span>
                  <select
                    value={halfFontFamily}
                    onChange={(e) => setHalfFontFamily(e.target.value)}
                    style={{ flex: 1, minWidth: 0, padding: '2px 4px', border: '1px solid #7f9db9', fontSize: '12px' }}
                  >
                    {PRINT_FONT_OPTIONS.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '92px', flexShrink: 0 }}>全角フォント(K)</span>
                  <select
                    value={fullFontFamily}
                    onChange={(e) => setFullFontFamily(e.target.value)}
                    style={{ flex: 1, minWidth: 0, padding: '2px 4px', border: '1px solid #7f9db9', fontSize: '12px' }}
                  >
                    {PRINT_FONT_OPTIONS.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '92px', flexShrink: 0 }}>フォント高(P)</span>
                  <input
                    type="number"
                    min={10}
                    max={200}
                    step={1}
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
                  <span style={{ width: '92px', flexShrink: 0 }}>行送り(S)</span>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    step={1}
                    value={lineSpacingPercent}
                    onChange={(e) => setLineSpacingPercent(Number(e.target.value))}
                    style={numInputStyle}
                  />
                  <span>(%)</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '92px', flexShrink: 0 }}>段数(C)</span>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    step={1}
                    value={columns}
                    onChange={(e) => setColumns(Number(e.target.value))}
                    style={numInputStyle}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '92px', flexShrink: 0 }}>段の隙間(E)</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={1}
                    value={columnGapMm}
                    onChange={(e) => setColumnGapMm(Number(e.target.value))}
                    style={numInputStyle}
                  />
                  <span>(mm)</span>
                </label>
              </div>

              {/* 右列: オプション + 実計算メトリクス */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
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
                <div style={{ display: 'flex', gap: '12px', marginTop: '2px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <input
                      type="checkbox"
                      checked={kinsokuHead}
                      onChange={(e) => setKinsokuHead(e.target.checked)}
                    />
                    <span>行頭禁則</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <input
                      type="checkbox"
                      checked={kinsokuTail}
                      onChange={(e) => setKinsokuTail(e.target.checked)}
                    />
                    <span>行末禁則</span>
                  </label>
                </div>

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
                  style={{ padding: '2px 6px', border: '1px solid #7f9db9', fontSize: '12px', maxWidth: '280px' }}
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
                  <input type="number" min={0} max={100} step={1} value={marginTop} onChange={(e) => setMarginTop(Number(e.target.value))} style={numInputStyle} />
                  <span>(mm)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: '68px', textAlign: 'right' }}>下(B)</span>
                  <input type="number" min={0} max={100} step={1} value={marginBottom} onChange={(e) => setMarginBottom(Number(e.target.value))} style={numInputStyle} />
                  <span>(mm)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: '68px', textAlign: 'right' }}>左(L)</span>
                  <input type="number" min={0} max={100} step={1} value={marginLeft} onChange={(e) => setMarginLeft(Number(e.target.value))} style={numInputStyle} />
                  <span>(mm)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: '68px', textAlign: 'right' }}>右(R)</span>
                  <input type="number" min={0} max={100} step={1} value={marginRight} onChange={(e) => setMarginRight(Number(e.target.value))} style={numInputStyle} />
                  <span>(mm)</span>
                </label>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                    <span>ヘッダー(U)</span>
                    <label
                      style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#64748b' }}
                      title="本家では専用フォント使用の切替です（Web版は本文と同じフォントで出力。入力文字は常に印字されます）"
                    >
                      <input type="checkbox" disabled checked={false} onChange={(e) => setHeaderEnabled(e.target.checked)} />
                      <span>専用フォント(未対応)</span>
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
                    <label
                      style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#64748b' }}
                      title="本家では専用フォント使用の切替です（Web版は本文と同じフォントで出力。入力文字は常に印字されます）"
                    >
                      <input type="checkbox" disabled checked={false} onChange={(e) => setFooterEnabled(e.target.checked)} />
                      <span>専用フォント(未対応)</span>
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
              ※ブラウザ版注記: 半角/全角フォントは CSS フォールバック指定として適用（Win32 HFONT のような文字種別完全分離は不可）。カラー印刷・改行/句読点ぶら下げ・ヘッダー/フッター別フォントは未対応。
            </div>
          </fieldset>

          {isHelpOpen && (
            <div
              style={{
                border: '1px solid #94a3b8',
                background: '#f8fafc',
                padding: '6px 8px',
                marginBottom: '8px',
                fontSize: '11px',
                lineHeight: 1.5,
              }}
            >
              <div><strong>ヘッダー／フッター特殊記号:</strong> <code>$f</code> ファイル名 / <code>$F</code> フルパス（Web版はファイル名）/ <code>$p</code> 現在ページ / <code>$P</code> 総ページ / <code>$d</code> 日付 / <code>$t</code> 時刻（<code>$T</code> 秒付き）/ <code>$w</code> 曜日</div>
              <div>※本家ではヘッダー／フッターの各「使用」チェックは専用フォント切替であり、<strong>文字が入力されていればチェック有無に関わらず出力されます</strong>（空欄にすると非表示になり、縦方向行数がそれぞれ +2 行増えます）。実印刷でブラウザ側ヘッダー/フッターが重なる場合は印刷ダイアログ側で無効にしてください。</div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexShrink: 0 }}>
            <button type="submit" className="sakura-dialog-btn primary">
              OK
            </button>
            <button type="button" className="sakura-dialog-btn" onClick={onClose}>
              キャンセル(X)
            </button>
            <button type="button" className="sakura-dialog-btn" onClick={() => setIsHelpOpen((v) => !v)}>
              ヘルプ(H)
            </button>
          </div>
        </form>
      </div>

      {/* 本家 v2.4.3 準拠「設定名の変更」モーダル */}
      {isRenameOpen && (
        <div
          className="sakura-dialog-overlay"
          style={{ zIndex: 100002 }}
          onClick={(e) => {
            e.stopPropagation();
            setIsRenameOpen(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setIsRenameOpen(false);
            }
          }}
        >
          <div
            className="sakura-dialog-window"
            role="dialog"
            aria-modal="true"
            aria-label="設定名の変更"
            onClick={(e) => e.stopPropagation()}
            style={{ width: '340px', maxWidth: 'calc(100vw - 24px)' }}
          >
            <div className="sakura-dialog-titlebar">
              <span>設定名の変更</span>
              <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={() => setIsRenameOpen(false)}>✕</span>
            </div>
            <form
              className="sakura-dialog-body"
              style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}
              onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const trimmed = renameDraft.trim();
                if (trimmed) setSettingName(trimmed);
                setIsRenameOpen(false);
              }}
            >
              <label htmlFor="page-setup-rename-input">設定の名称を入力してください。</label>
              <input
                id="page-setup-rename-input"
                type="text"
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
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
                  onClick={() => setIsRenameOpen(false)}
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
