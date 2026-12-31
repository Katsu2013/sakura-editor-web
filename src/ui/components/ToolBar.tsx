import React, { useState, useRef, useEffect } from 'react';
import {
  NewIcon,
  NewWinIcon,
  OpenIcon,
  SaveIcon,
  SaveAsIcon,
  SaveAllIcon,
  CloseIcon,
  PrintIcon,
  PrintPrevIcon,
  PrintSetupIcon,
  PropertyIcon,
  BrowseIcon,
  UndoIcon,
  RedoIcon,
  CutIcon,
  CopyIcon,
  PasteIcon,
  DeleteIcon,
  SelectAllIcon,
  FindIcon,
  FindNextIcon,
  FindPrevIcon,
  ReplaceIcon,
  SearchMarkIcon,
  GrepIcon,
  JumpIcon,
  OutlineIcon,
  DiffIcon,
  BookmarkIcon,
  BmNextIcon,
  BmPrevIcon,
  BmClearIcon,
  BracketMatchIcon,
  TagJumpIcon,
  TagJumpBackIcon,
  IncSearchIcon,
  MacroRecIcon,
  MacroPlayIcon,
  TypeListIcon,
  TypeSettingsIcon,
  CommonSettingsIcon,
  FontIcon,
  WindowSplitIcon,
  CommandListIcon,
  AboutIcon,
  ToLowerIcon,
  ToUpperIcon,
  ZenToHanIcon,
  ToZenKanaIcon,
  ToZenHiraIcon,
  TabToSpaceIcon,
  SpaceToTabIcon,
} from './Icons/SakuraIcons';

export interface CustomToolBarItem {
  id: string;
  name: string;
  isSeparator?: boolean;
  isWrap?: boolean;
}

export interface ToolBarProps {
  onNew: () => void;
  onNewWithType?: (syntax: string) => void;
  onOpen: () => void;
  onSave: () => void;
  onSaveAs?: () => void;
  onPrint?: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCut?: () => void;
  onCopy?: () => void;
  onPaste?: () => void;
  onFind: () => void;
  onFindNext: () => void;
  onFindPrev: () => void;
  onReplace: () => void;
  onGrep?: () => void;
  onOutline: () => void;
  onBookmarkToggle?: () => void;
  onBookmarkPrev?: () => void;
  onBookmarkNext?: () => void;
  onBookmarkClear?: () => void;
  onTypeList?: () => void;
  onTypeSettings: () => void;
  onCommonSettings?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  canSave?: boolean;
  canCut?: boolean;
  canCopy?: boolean;
  flatButtons?: boolean;
  showTooltips?: boolean;
  customItems?: CustomToolBarItem[];
  onExecuteCommand?: (cmdId: string) => void;
  showSearchBox?: boolean;
  searchBoxQuery?: string;
  onSearchBoxQueryChange?: (query: string) => void;
  onSearchBoxNext?: () => void;
  onSearchBoxPrev?: () => void;
  onSearchBoxClose?: () => void;
}

export const ToolBar: React.FC<ToolBarProps> = React.memo(({
  onNew,
  onNewWithType,
  onOpen,
  onSave,
  onSaveAs,
  onPrint = () => window.print(),
  onUndo,
  onRedo,
  onCut,
  onCopy,
  onPaste,
  onFind,
  onFindNext,
  onFindPrev,
  onReplace,
  onGrep,
  onOutline,
  onBookmarkToggle,
  onBookmarkPrev,
  onBookmarkNext,
  onBookmarkClear,
  onTypeList,
  onTypeSettings,
  onCommonSettings,
  canUndo = true,
  canRedo = false,
  canSave = true,
  canCut = false,
  canCopy = false,
  flatButtons = true,
  showTooltips = true,
  customItems,
  onExecuteCommand,
  showSearchBox = false,
  searchBoxQuery = '',
  onSearchBoxQueryChange,
  onSearchBoxNext,
  onSearchBoxPrev,
  onSearchBoxClose,
}) => {
  const [isNewMenuOpen, setIsNewMenuOpen] = useState(false);
  const newMenuRef = useRef<HTMLDivElement>(null);
  const searchBoxInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onFocusSearchBox = () => {
      window.setTimeout(() => {
        searchBoxInputRef.current?.focus();
        searchBoxInputRef.current?.select();
      }, 0);
    };
    window.addEventListener('sakura-focus-search-box', onFocusSearchBox);
    return () => window.removeEventListener('sakura-focus-search-box', onFocusSearchBox);
  }, []);

  useEffect(() => {
    if (showSearchBox) {
      const id = window.setTimeout(() => {
        searchBoxInputRef.current?.focus();
        searchBoxInputRef.current?.select();
      }, 0);
      return () => window.clearTimeout(id);
    }
  }, [showSearchBox]);

  const renderSearchBox = () => {
    if (!showSearchBox) return null;
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '2px',
          marginLeft: '6px',
          paddingLeft: '6px',
          borderLeft: '1px solid #a0a0a0',
        }}
      >
        <input
          ref={searchBoxInputRef}
          type="text"
          aria-label="検索(ボックス)"
          placeholder="検索..."
          value={searchBoxQuery}
          onChange={(e) => onSearchBoxQueryChange?.(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter') {
              e.preventDefault();
              if (e.shiftKey) onSearchBoxPrev?.();
              else onSearchBoxNext?.();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              onSearchBoxClose?.();
            }
          }}
          style={{
            width: '148px',
            height: '20px',
            padding: '0 4px',
            fontSize: '11px',
            border: '1px inset #808080',
            backgroundColor: '#ffffff',
            color: '#000000',
            outline: 'none',
          }}
        />
        <button
          type="button"
          className="sakura-tool-btn"
          title={tt('前を検索 (Shift+Enter)')}
          onClick={() => onSearchBoxPrev?.()}
          style={{ width: '18px', height: '20px', fontSize: '9px', padding: 0 }}
        >
          ▲
        </button>
        <button
          type="button"
          className="sakura-tool-btn"
          title={tt('次を検索 (Enter)')}
          onClick={() => onSearchBoxNext?.()}
          style={{ width: '18px', height: '20px', fontSize: '9px', padding: 0 }}
        >
          ▼
        </button>
        <button
          type="button"
          className="sakura-tool-btn"
          title={tt('検索ボックスを閉じる (Esc)')}
          onClick={() => onSearchBoxClose?.()}
          style={{ width: '18px', height: '20px', fontSize: '10px', padding: 0 }}
        >
          ×
        </button>
      </div>
    );
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (newMenuRef.current && !newMenuRef.current.contains(e.target as Node)) {
        setIsNewMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const tt = (text: string) => (showTooltips ? text : undefined);

  const renderNewSplitButton = (key?: string) => (
    <div key={key} ref={newMenuRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      <button
        className="sakura-tool-btn"
        title={tt('新規作成 (Ctrl+N)')}
        onClick={onNew}
        style={{ paddingRight: '1px' }}
      >
        <NewIcon size={16} />
      </button>
      <button
        className="sakura-tool-btn"
        title={tt('タイプを指定して新規作成')}
        onClick={() => setIsNewMenuOpen((prev) => !prev)}
        style={{
          paddingLeft: '1px',
          paddingRight: '3px',
          fontSize: '8px',
          color: '#444444',
          lineHeight: 1,
        }}
      >
        ▼
      </button>

      {isNewMenuOpen && (
        <div
          className="sakura-dropdown"
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            minWidth: '150px',
            zIndex: 300,
          }}
        >
          <div
            className="sakura-dropdown-item"
            onClick={() => {
              onNew();
              setIsNewMenuOpen(false);
            }}
          >
            基本
          </div>
          <div
            className="sakura-dropdown-item"
            onClick={() => {
              onNewWithType?.('C/C++');
              setIsNewMenuOpen(false);
            }}
          >
            C/C++
          </div>
          <div
            className="sakura-dropdown-item"
            onClick={() => {
              onNewWithType?.('HTML');
              setIsNewMenuOpen(false);
            }}
          >
            HTML
          </div>
          <div
            className="sakura-dropdown-item"
            onClick={() => {
              onNewWithType?.('JavaScript');
              setIsNewMenuOpen(false);
            }}
          >
            JavaScript
          </div>
          <div
            className="sakura-dropdown-item"
            onClick={() => {
              onNewWithType?.('Python');
              setIsNewMenuOpen(false);
            }}
          >
            Python
          </div>
        </div>
      )}
    </div>
  );

  if (customItems && customItems.length > 0) {
    const hasWrap = customItems.some((item) => item.isWrap);

    const resolveCustomItem = (
      item: CustomToolBarItem
    ): {
      icon?: React.ReactNode;
      title: string;
      onClick: () => void;
      disabled?: boolean;
    } => {
      const exec = () => onExecuteCommand?.(item.id);
      switch (item.id) {
        case 'new-win':
          return { icon: <NewWinIcon size={16} />, title: item.name || '新規ウインドウを開く', onClick: exec };
        case 'open':
          return { icon: <OpenIcon size={16} />, title: item.name || '開く... (Ctrl+O)', onClick: onOpen };
        case 'save':
          return { icon: <SaveIcon size={16} />, title: item.name || '上書き保存 (Ctrl+S)', onClick: onSave, disabled: !canSave };
        case 'save-as':
          return { icon: <SaveAsIcon size={16} />, title: item.name || '名前を付けて保存...', onClick: onSaveAs ?? exec };
        case 'save-all':
          return { icon: <SaveAllIcon size={16} />, title: item.name || 'すべて上書き保存', onClick: exec };
        case 'close':
          return { icon: <CloseIcon size={16} />, title: item.name || '閉じる', onClick: exec };
        case 'print':
          return { icon: <PrintIcon size={16} />, title: item.name || '印刷... (Ctrl+P)', onClick: onPrint };
        case 'print-prev':
          return { icon: <PrintPrevIcon size={16} />, title: item.name || '印刷プレビュー', onClick: exec };
        case 'print-setup':
          return { icon: <PrintSetupIcon size={16} />, title: item.name || '印刷ページ設定', onClick: exec };
        case 'prop':
          return { icon: <PropertyIcon size={16} />, title: item.name || 'プロパティ', onClick: exec };
        case 'browse':
          return { icon: <BrowseIcon size={16} />, title: item.name || 'ブラウズ', onClick: exec };
        case 'undo':
          return { icon: <UndoIcon size={16} />, title: item.name || '元に戻す (Ctrl+Z)', onClick: onUndo, disabled: !canUndo };
        case 'redo':
          return { icon: <RedoIcon size={16} />, title: item.name || 'やり直し (Ctrl+Y)', onClick: onRedo, disabled: !canRedo };
        case 'cut':
          return { icon: <CutIcon size={16} />, title: item.name || '切り取り (F7)', onClick: onCut ?? exec, disabled: !canCut };
        case 'copy':
          return { icon: <CopyIcon size={16} />, title: item.name || 'コピー (F8)', onClick: onCopy ?? exec, disabled: !canCopy };
        case 'paste':
          return { icon: <PasteIcon size={16} />, title: item.name || '貼り付け (F9)', onClick: onPaste ?? exec };
        case 'del':
          return { icon: <DeleteIcon size={16} />, title: item.name || '削除', onClick: exec };
        case 'select-all':
          return { icon: <SelectAllIcon size={16} />, title: item.name || 'すべて選択', onClick: exec };
        case 'find':
          return { icon: <FindIcon size={16} />, title: item.name || '検索 (Ctrl+F)', onClick: onFind };
        case 'find-next':
          return { icon: <FindNextIcon size={16} />, title: item.name || '次を検索 (F3)', onClick: onFindNext };
        case 'find-prev':
          return { icon: <FindPrevIcon size={16} />, title: item.name || '前を検索 (Shift+F3)', onClick: onFindPrev };
        case 'replace':
          return { icon: <ReplaceIcon size={16} />, title: item.name || '置換 (Ctrl+R)', onClick: onReplace };
        case 'toggle-search-mark':
          return { icon: <SearchMarkIcon size={16} />, title: item.name || '検索マークの切替え', onClick: exec };
        case 'grep':
          return { icon: <GrepIcon size={16} />, title: item.name || 'Grep (Ctrl+G)', onClick: onGrep ?? exec };
        case 'jump':
          return { icon: <JumpIcon size={16} />, title: item.name || '指定行へジャンプ (Ctrl+J)', onClick: exec };
        case 'outline':
          return { icon: <OutlineIcon size={16} />, title: item.name || 'アウトライン解析 (F11)', onClick: onOutline };
        case 'diff-cmp':
          return { icon: <DiffIcon size={16} />, title: item.name || 'DIFF差分比較', onClick: exec };
        case 'bm-toggle':
          return { icon: <BookmarkIcon size={16} />, title: item.name || 'ブックマーク設定・解除 (Ctrl+F2)', onClick: onBookmarkToggle ?? exec };
        case 'bm-prev':
          return { icon: <BmPrevIcon size={16} />, title: item.name || '前のブックマーク (Shift+F2)', onClick: onBookmarkPrev ?? exec };
        case 'bm-next':
          return { icon: <BmNextIcon size={16} />, title: item.name || '次のブックマーク (F2)', onClick: onBookmarkNext ?? exec };
        case 'bm-clear':
          return { icon: <BmClearIcon size={16} />, title: item.name || '全ブックマーク解除', onClick: onBookmarkClear ?? exec };
        case 'match-bracket':
          return { icon: <BracketMatchIcon size={16} />, title: item.name || '対括弧の検索', onClick: exec };
        case 'tag-jump':
          return { icon: <TagJumpIcon size={16} />, title: item.name || 'タグジャンプ', onClick: exec };
        case 'tag-jump-back':
          return { icon: <TagJumpBackIcon size={16} />, title: item.name || 'タグジャンプバック', onClick: exec };
        case 'inc-search':
          return { icon: <IncSearchIcon size={16} />, title: item.name || 'インクリメンタルサーチ', onClick: exec };
        case 'macro-rec':
          return { icon: <MacroRecIcon size={16} />, title: item.name || 'キーマクロ記録', onClick: exec };
        case 'macro-play':
          return { icon: <MacroPlayIcon size={16} />, title: item.name || 'キーマクロ実行', onClick: exec };
        case 'type-list':
          return { icon: <TypeListIcon size={16} />, title: item.name || 'タイプ別設定一覧... (Ctrl+4)', onClick: onTypeList ?? exec };
        case 'type-setting':
          return { icon: <TypeSettingsIcon size={16} />, title: item.name || 'タイプ別設定... (Ctrl+5)', onClick: onTypeSettings };
        case 'common-setting':
          return { icon: <CommonSettingsIcon size={16} />, title: item.name || '共通設定... (Ctrl+6)', onClick: onCommonSettings ?? exec };
        case 'font-setting':
          return { icon: <FontIcon size={16} />, title: item.name || 'フォント設定', onClick: exec };
        case 'win-vsplit':
        case 'win-hsplit':
          return { icon: <WindowSplitIcon size={16} />, title: item.name || 'ウィンドウ分割', onClick: exec };
        case 'command-list':
          return { icon: <CommandListIcon size={16} />, title: item.name || 'コマンド一覧', onClick: exec };
        case 'about':
          return { icon: <AboutIcon size={16} />, title: item.name || 'サクラエディタについて', onClick: exec };
        case 'to-lower':
          return { icon: <ToLowerIcon size={16} />, title: item.name || '小文字に変換', onClick: exec };
        case 'to-upper':
          return { icon: <ToUpperIcon size={16} />, title: item.name || '大文字に変換', onClick: exec };
        case 'to-half':
          return { icon: <ZenToHanIcon size={16} />, title: item.name || '全角→半角', onClick: exec };
        case 'to-kana':
          return { icon: <ToZenKanaIcon size={16} />, title: item.name || '半角カタカナ→全角カタカナ', onClick: exec };
        case 'to-hira':
          return { icon: <ToZenHiraIcon size={16} />, title: item.name || '半角カタカナ→全角ひらがな', onClick: exec };
        case 'tab-to-space':
          return { icon: <TabToSpaceIcon size={16} />, title: item.name || 'TAB→空白', onClick: exec };
        case 'space-to-tab':
          return { icon: <SpaceToTabIcon size={16} />, title: item.name || '空白→TAB', onClick: exec };
        default:
          return { title: item.name || item.id, onClick: exec };
      }
    };

    return (
      <div
        className={`sakura-toolbar ${flatButtons ? 'flat' : 'classic'}`}
        style={{
          display: 'flex',
          flexWrap: hasWrap ? 'wrap' : 'nowrap',
          alignItems: 'center',
          minHeight: '28px',
          height: hasWrap ? 'auto' : '28px',
          padding: '1px 3px',
          backgroundColor: '#ece9d8',
          borderBottom: '1px solid #7f9db9',
          userSelect: 'none',
        }}
      >
        {customItems.map((item, idx) => {
          const itemKey = `${item.id}-${idx}`;
          if (item.isWrap) {
            return <div key={itemKey} style={{ flexBasis: '100%', height: '2px' }} />;
          }
          if (item.isSeparator) {
            return <div key={itemKey} className="sakura-tool-separator" />;
          }
          if (item.id === 'new') {
            return renderNewSplitButton(itemKey);
          }
          const resolved = resolveCustomItem(item);
          return (
            <button
              key={itemKey}
              className="sakura-tool-btn"
              title={tt(resolved.title)}
              onClick={resolved.onClick}
              disabled={resolved.disabled}
              style={resolved.icon ? undefined : { fontSize: '10px', padding: '0 4px', whiteSpace: 'nowrap' }}
            >
              {resolved.icon ?? (item.name || item.id).slice(0, 6)}
            </button>
          );
        })}
        {renderSearchBox()}
      </div>
    );
  }

  return (
    <div
      className={`sakura-toolbar ${flatButtons ? 'flat' : 'classic'}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        height: '28px',
        padding: '1px 3px',
        backgroundColor: '#ece9d8',
        borderBottom: '1px solid #7f9db9',
        userSelect: 'none',
      }}
    >
      {/* ===== グループ 1: 新規、開く、上書き保存、印刷 (実機完全準拠) ===== */}
      {renderNewSplitButton()}

      <button className="sakura-tool-btn" title={tt('開く... (Ctrl+O)')} onClick={onOpen}>
        <OpenIcon size={16} />
      </button>

      <button
        className="sakura-tool-btn"
        title={tt('上書き保存 (Ctrl+S)')}
        onClick={onSave}
        disabled={!canSave}
      >
        <SaveIcon size={16} />
      </button>

      <button className="sakura-tool-btn" title={tt('印刷... (Ctrl+P)')} onClick={onPrint}>
        <PrintIcon size={16} />
      </button>

      <div className="sakura-tool-separator" />

      {/* ===== グループ 2: 元に戻す、やり直し ===== */}
      <button
        className="sakura-tool-btn"
        title={tt('元に戻す (Ctrl+Z)')}
        onClick={onUndo}
        disabled={!canUndo}
      >
        <UndoIcon size={16} />
      </button>

      <button
        className="sakura-tool-btn"
        title={tt('やり直し (Ctrl+Y)')}
        onClick={onRedo}
        disabled={!canRedo}
      >
        <RedoIcon size={16} />
      </button>

      <div className="sakura-tool-separator" />

      {/* ===== グループ 3: 切り取り、コピー、貼り付け ===== */}
      <button
        className="sakura-tool-btn"
        title={tt('切り取り (F7)')}
        onClick={onCut}
        disabled={!canCut}
      >
        <CutIcon size={16} />
      </button>

      <button
        className="sakura-tool-btn"
        title={tt('コピー (F8)')}
        onClick={onCopy}
        disabled={!canCopy}
      >
        <CopyIcon size={16} />
      </button>

      <button
        className="sakura-tool-btn"
        title={tt('貼り付け (F9)')}
        onClick={onPaste}
      >
        <PasteIcon size={16} />
      </button>

      <div className="sakura-tool-separator" />

      {/* ===== グループ 4: 検索、次を検索、前を検索、置換、Grep、アウトライン ===== */}
      <button className="sakura-tool-btn" title={tt('検索 (Ctrl+F)')} onClick={onFind}>
        <FindIcon size={16} />
      </button>

      <button className="sakura-tool-btn" title={tt('次を検索 (F3)')} onClick={onFindNext}>
        <FindNextIcon size={16} />
      </button>

      <button className="sakura-tool-btn" title={tt('前を検索 (Shift+F3)')} onClick={onFindPrev}>
        <FindPrevIcon size={16} />
      </button>

      <button className="sakura-tool-btn" title={tt('置換 (Ctrl+R)')} onClick={onReplace}>
        <ReplaceIcon size={16} />
      </button>

      <button className="sakura-tool-btn" title={tt('Grep (Ctrl+G)')} onClick={onGrep}>
        <GrepIcon size={16} />
      </button>

      <button className="sakura-tool-btn" title={tt('アウトライン解析 (F11)')} onClick={onOutline}>
        <OutlineIcon size={16} />
      </button>

      <div className="sakura-tool-separator" />

      {/* ===== グループ 5: ブックマーク設定、前のしおり、次のしおり、全解除 ===== */}
      <button className="sakura-tool-btn" title={tt('ブックマーク設定・解除 (Ctrl+F2)')} onClick={onBookmarkToggle}>
        <BookmarkIcon size={16} />
      </button>

      <button className="sakura-tool-btn" title={tt('前のブックマーク (Shift+F2)')} onClick={onBookmarkPrev}>
        <BmPrevIcon size={16} />
      </button>

      <button className="sakura-tool-btn" title={tt('次のブックマーク (F2)')} onClick={onBookmarkNext}>
        <BmNextIcon size={16} />
      </button>

      <button className="sakura-tool-btn" title={tt('全ブックマーク解除')} onClick={onBookmarkClear}>
        <BmClearIcon size={16} />
      </button>

      <div className="sakura-tool-separator" />

      {/* ===== グループ 6: タイプ別設定一覧、タイプ別設定、共通設定 ===== */}
      {onTypeList && (
        <button className="sakura-tool-btn" title={tt('タイプ別設定一覧... (Ctrl+4)')} onClick={onTypeList}>
          <TypeListIcon size={16} />
        </button>
      )}

      <button className="sakura-tool-btn" title={tt('タイプ別設定... (Ctrl+5)')} onClick={onTypeSettings}>
        <TypeSettingsIcon size={16} />
      </button>

      <button className="sakura-tool-btn" title={tt('共通設定... (Ctrl+6)')} onClick={onCommonSettings}>
        <CommonSettingsIcon size={16} />
      </button>

      {renderSearchBox()}
    </div>
  );
});
