import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { TextBuffer } from './core/buffer/TextBuffer';
import { UndoManager } from './core/buffer/UndoManager';
import { LayoutEngine } from './core/layout/LayoutEngine';
import { LineMap } from './core/layout/LineMap';
import { CharEncoding } from './core/encoding/CharEncoding';
import { SearchEngine, type SearchOptions } from './core/search/SearchEngine';
import {
  matchesWildcardPattern,
  replaceTextForGrep,
  searchLinesForGrep,
} from './core/search/GrepEngine';
import {
  sanitizeCommonSettings,
  sanitizeTypeSettingsList,
} from './core/config/SettingsValidator';
import {
  checkConfigFileSize,
  confirmEditorFileSize,
} from './core/platform/FileLimits';
import type { CharacterEncoding, LineEnding, Position, SelectionRange } from './core/buffer/types';
import { BookmarkManager, BracketMatcher } from './core/navigation/BookmarkManager';
import { TextTransform } from './core/transform/TextTransform';
import { MacroEngine, MacroRecorder, formatSakuraMacroString } from './core/macro/MacroEngine';
import { SakuraIni } from './core/config/SakuraIni';
import { SessionStore, type PersistedTabState } from './core/storage/SessionStore';
import { installDialogDragSupport } from './ui/utils/DialogDragManager';
import { installAccessKeySupport } from './ui/utils/AccessKeyManager';
import { MenuBar, type MenuAction, type MenuGroup } from './ui/components/MenuBar';
import { ToolBar } from './ui/components/ToolBar';
import { TabBar } from './ui/components/TabBar';
import { StatusBar } from './ui/components/StatusBar';
import { EditorView } from './ui/components/EditorView';
import { TypeSettingDialog, type TypeSettingTabKey } from './ui/components/Dialogs/TypeSettingDialog';
import { TypeListDialog } from './ui/components/Dialogs/TypeListDialog';
import { DEFAULT_TYPE_SETTINGS, type TypeSettingItem } from './core/config/TypeSettingsModel';
import { CommonSettingDialog, type CommonTabKey } from './ui/components/Dialogs/CommonSettingDialog';
import { PrintDocument } from './ui/components/PrintDocument';
import { type PageSetupSettings, DEFAULT_PAGE_SETUP_SETTINGS } from './core/print/PrintEngine';
import { SaveConfirmDialog } from './ui/components/Dialogs/SaveConfirmDialog';
import { SaveAsDialog, type SaveAsParams } from './ui/components/Dialogs/SaveAsDialog';
import { AutoSaveRecoveryDialog, type AutoSaveItem } from './ui/components/Dialogs/AutoSaveRecoveryDialog';
import { SearchDialog, type ReplaceExtraOptions } from './ui/components/Dialogs/SearchDialog';
import { GrepDialog, type GrepExecuteParams, type GrepFolderSummary, type GrepResultItem } from './ui/components/Dialogs/GrepDialog';
import { EncodingDialog } from './ui/components/Dialogs/EncodingDialog';
import { AboutDialog } from './ui/components/Dialogs/AboutDialog';
import { DiffDialog } from './ui/components/Dialogs/DiffDialog';
import { JumpDialog } from './ui/components/Dialogs/JumpDialog';
import { NumberingDialog } from './ui/components/Dialogs/NumberingDialog';
import { MacroDialog } from './ui/components/Dialogs/MacroDialog';
import { OutlineDialog } from './ui/components/Dialogs/OutlineDialog';
import { FilePropertyDialog } from './ui/components/Dialogs/FilePropertyDialog';
import { PageSetupDialog } from './ui/components/Dialogs/PageSetupDialog';
import { ExternalToolDialog } from './ui/components/Dialogs/ExternalToolDialog';
import { PrintPreviewDialog } from './ui/components/Dialogs/PrintPreviewDialog';
import { CommandListDialog } from './ui/components/Dialogs/CommandListDialog';
import { FontDialog } from './ui/components/Dialogs/FontDialog';
import { HtmlPreviewDialog } from './ui/components/Dialogs/HtmlPreviewDialog';
import { FileHandleStore } from './core/platform/FileHandleStore';
import { IncrementalSearchBar } from './ui/components/IncrementalSearchBar';
import { FileTreePanel } from './ui/components/FileTreePanel';
import { TitleBar } from './ui/components/TitleBar';
import { FunctionKeyBar } from './ui/components/FunctionKeyBar';
import {
  DEFAULT_COMMON_SETTINGS,
  DEFAULT_MAIN_MENU_TREE,
  type CommonSettingsModel,
  type MacroRegistration,
  type MenuItemNode,
} from './core/config/CommonSettingsModel';
import { PlatformService } from './core/platform/PlatformService';
import type { InputBridge } from './input/InputBridge';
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
  PropertyIcon,
  BrowseIcon,
  UndoIcon,
  RedoIcon,
  CutIcon,
  CopyIcon,
  PasteIcon,
  DeleteIcon,
  SelectAllIcon,
  ReconvertIcon,
  FindIcon,
  FindNextIcon,
  FindPrevIcon,
  ReplaceIcon,
  SearchMarkIcon,
  GrepIcon,
  GrepReplaceIcon,
  BookmarkIcon,
  BmNextIcon,
  BmPrevIcon,
  BmClearIcon,
  JumpIcon,
  OutlineIcon,
  FileTreeIcon,
  DiffIcon,
  BracketMatchIcon,
  TypeListIcon,
  TypeSettingsIcon,
  CommonSettingsIcon,
  FontIcon,
  ExportIniIcon,
  ImportIniIcon,
  WindowSplitIcon,
  MacroRecIcon,
  MacroPlayIcon,
  AboutIcon,
  IndentRightIcon,
  IndentLeftIcon,
  SaveCloseIcon,
  CloseUntitledIcon,
  CloseOpenIcon,
  PrintSetupIcon,
  GroupCloseIcon,
  ExitAllEditIcon,
  SakuraExitIcon,
  CopyCrlfIcon,
  CopyWrapIcon,
  BoxPasteIcon,
  BkSpDeleteIcon,
  ToLowerIcon,
  ToUpperIcon,
  ZenToHanIcon,
  ToZenKanaIcon,
  ToZenHiraIcon,
  ZenAlnumToHanIcon,
  HanAlnumToZenIcon,
  ZenKataToHanIcon,
  HanKataToZenIcon,
  HanKataToZenHiraIcon,
  TabToSpaceIcon,
  SpaceToTabIcon,
  ReturnSearchOriginIcon,
  TagJumpIcon,
  TagJumpBackIcon,
  TagCreateIcon,
  HeaderSourceIcon,
  DiffNextIcon,
  DiffPrevIcon,
  DiffClearIcon,
  WordCompleteIcon,
  CommandListIcon,
  IncSearchIcon,
  SplitQuadIcon,
  FnKeyIcon,
  MiniMapIcon,
  HistoryIcon,
  WrapColIcon,
  WrapRightIcon,
  WrapLengthIcon,
  CharCountIcon,
  ViewModeIcon,
  KeyHelpIcon,
  CharCodeSetIcon,
  LfIcon,
  CrIcon,
} from './ui/components/Icons/SakuraIcons';
import { HistoryManagementDialog } from './ui/components/Dialogs/HistoryManagementDialog';
import { MiniMapPanel } from './ui/components/MiniMapPanel';
import './ui/styles/sakura-theme.css';

// ダイアログ遅延ロード失敗・レンダリング例外からアプリ本体を保護する ErrorBoundary
class DialogErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset?: () => void },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode; onReset?: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'ダイアログの読み込みに失敗しました。' };
  }
  componentDidCatch(error: Error) {
    console.error('DialogErrorBoundary caught:', error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div
          className="sakura-dialog-overlay"
          onClick={() => {
            this.setState({ hasError: false, message: '' });
            this.props.onReset?.();
          }}
        >
          <div className="sakura-dialog-window" onClick={(e) => e.stopPropagation()} style={{ width: '380px' }}>
            <div className="sakura-dialog-titlebar">
              <span>ダイアログエラー</span>
            </div>
            <div className="sakura-dialog-body" style={{ gap: '10px' }}>
              <div>ダイアログの表示中にエラーが発生しました。</div>
              <div style={{ fontSize: '11px', color: '#666' }}>{this.state.message}</div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                <button
                  className="sakura-dialog-btn primary"
                  onClick={() => {
                    this.setState({ hasError: false, message: '' });
                    this.props.onReset?.();
                  }}
                >
                  閉じる
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

interface TabDoc {
  id: string;
  title: string;
  buffer: TextBuffer;
  encoding: CharacterEncoding;
  lineEnding: LineEnding;
  isModified: boolean;
  fileHandle?: any;
  rawBytes?: Uint8Array;
  cursor: Position;
  selection: SelectionRange | null;
  bookmarkManager: BookmarkManager;
  undoManager: UndoManager;
  diffMarks?: Map<number, 'add' | 'del' | 'mod'>;
  isReadOnly?: boolean;
  typeSettingId?: string;
}

const SAMPLE_TEXT = `【Sakura Editor Web（非公式Webクローン）へようこそ】🌸
本エディタは、Windows向けテキストエディタ「サクラエディタ (Sakura Editor)」の
操作感やクラシックUIを参考に、React + TypeScript + HTML5 Canvas で再実装した非公式Webエディタです。

■ 主な実装機能
1. 特殊記号の可視化：
   ・全角空白：　（薄い緑色の四角「□」）
   ・半角空白： (薄いドット)
   ・タブ記号：\t（青い右矢印「─→」）
   ・改行記号：行末の青緑色エンター矢印「↵」および「↓」
   ・[EOF]：ファイル末尾のインジケータ（水色枠・右端まで青実線）

2. 矩形選択（Alt + ドラッグ）＆ ガター操作：
   ・[Alt] キーを押しながらドラッグすると矩形選択が可能です！
   ・行番号列をクリック/ドラッグすると行全体を一括選択できます！
   ・行番号左端のブックマーク列をクリックするとワンクリックで●が設定されます！

3. ブックマーク（F11 / F2）：
   ・[F11] キーで現在行に行番号横の青丸「●」ブックマークを設定/解除！
   ・[F2] キーで次のブックマークへジャンプ、[Shift+F2] で前へ！

4. 対括弧の強調 & ジャンプ (Ctrl+[)：
   ・括弧 (), [], {}, 「」 の位置で [Ctrl+[] を押すと対の括弧へ瞬間ジャンプ！

5. 文字種変換（変換メニュー）：
   ・全角 ↔ 半角、ひらがな ↔ カタカナ、大文字 ↔ 小文字、TAB ↔ 空白
   ・行の昇順/降順ソート、重複行削除、行の二重化 (Ctrl+D)

6. アウトライン解析（F11 / ツールバー）：
   ・Markdown見出し、各言語の関数・クラス・構造体、テキスト章見出しをツリー一覧化
   ・ダブルクリックで該当行へ瞬間ジャンプ！

7. ウィンドウ画面分割（縦分割 / 横分割）：
   ・ツールバー分割アイコンまたはウィンドウメニューから、同一文書を独立スクロール・編集可能！

8. ファイルツリー（サイドバー）：
   ・開いている文書一覧および全ブックマークを左側にドッキング表示！

9. タグジャンプ（F12 / Shift+F12）：
   ・関数やクラスの定義行へ瞬間ジャンプ、[Shift+F12] で元の位置へ復帰！

サクラエディタと全く同じ操作感・ショートカットキー・クラシックUIでお使いいただけます。`;

export const App: React.FC = () => {
  // 初期ドキュメント
  const [tabs, setTabs] = useState<TabDoc[]>(() => [
    {
      id: 'tab-1',
      title: '(無題)1',
      buffer: new TextBuffer(SAMPLE_TEXT, 'CRLF'),
      encoding: 'Shift_JIS',
      lineEnding: 'CRLF',
      isModified: false,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      undoManager: new UndoManager(100, SAMPLE_TEXT),
    },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>('tab-1');

  // 最近使ったファイル履歴
  const [recentFiles, setRecentFiles] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('sakura_recent_files');
      return saved ? JSON.parse(saved) : ['(無題)1'];
    } catch {
      return ['(無題)1'];
    }
  });

  const addRecentFile = useCallback((name: string, handle?: any) => {
    if (handle) {
      FileHandleStore.saveHandle(name, handle);
    }
    setRecentFiles((prev) => {
      const next = [name, ...prev.filter((f) => f !== name)].slice(0, 10);
      try {
        localStorage.setItem('sakura_recent_files', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  // 3択保存確認ダイアログ状態 (P1-3)
  const [saveConfirmState, setSaveConfirmState] = useState<{
    tabId: string;
    title: string;
    onYes: () => void;
    onNo: () => void;
    onCancel: () => void;
  } | null>(null);

  const [commonSettings, setCommonSettings] = useState<CommonSettingsModel>(() => {
    try {
      const saved = localStorage.getItem('sakura_common_settings');
      if (saved) {
        return sanitizeCommonSettings(JSON.parse(saved));
      }
    } catch {}
    return DEFAULT_COMMON_SETTINGS;
  });

  // 起動時の自動保存リカバリ状態 (設定のバックアップ世代数と自動保存TTLを反映して整理)
  const [recoveryItems] = useState<AutoSaveItem[]>(() => {
    PlatformService.pruneBackups(Date.now(), commonSettings.backup.maxGenerations);
    return PlatformService.listAutoSaves().map((item) => ({
      key: item.key,
      title: item.title,
      text: item.text,
    }));
  });
  const [isRecoveryOpen, setIsRecoveryOpen] = useState<boolean>(() => recoveryItems.length > 0);

  // 画面分割状態 (none, vertical, horizontal, quad) & 分割ペイン間のスクロール同期値
  const [splitMode, setSplitMode] = useState<'none' | 'vertical' | 'horizontal' | 'quad'>('none');
  const [paneScrolls, setPaneScrolls] = useState({
    topRowV: 0,
    bottomRowV: 0,
    leftColH: 0,
    rightColH: 0,
    sharedH: 0,
  });
  const [bookmarkVersion, setBookmarkVersion] = useState(0);
  const [cursor2, setCursor2] = useState<Position>({ line: 0, column: 0 });
  const [selection2, setSelection2] = useState<SelectionRange | null>(null);
  const inputBridgeRef2 = useRef<InputBridge | null>(null);

  const [cursor3, setCursor3] = useState<Position>({ line: 0, column: 0 });
  const [selection3, setSelection3] = useState<SelectionRange | null>(null);
  const inputBridgeRef3 = useRef<InputBridge | null>(null);

  const [cursor4, setCursor4] = useState<Position>({ line: 0, column: 0 });
  const [selection4, setSelection4] = useState<SelectionRange | null>(null);
  const inputBridgeRef4 = useRef<InputBridge | null>(null);

  // ファイルツリー (サイドバー)
  const [isTreeOpen, setIsTreeOpen] = useState(false);

  // タグジャンプスタック
  const [tagJumpStack, setTagJumpStack] = useState<Position[]>([]);

  // 検索開始位置
  const [searchOriginPos, setSearchOriginPos] = useState<Position | null>(null);

  // タイプ別設定リスト & 現在適用中のタイプID
  const [typeSettingsList, setTypeSettingsList] = useState<TypeSettingItem[]>(() => {
    try {
      const SCHEMA_VER = '2.4.3.7173-r3';
      const saved = localStorage.getItem('sakura_type_settings');
      const savedVer = localStorage.getItem('sakura_type_settings_schema_ver');
      if (saved) {
        const parsedList = sanitizeTypeSettingsList(JSON.parse(saved));
        if (savedVer === SCHEMA_VER) {
          return parsedList;
        }
        // Ver. 2.4.3.7173 実機互換の既定値へ1回のみ移行（ユーザー追加タイプは保持）
        const defaultIds = new Set(DEFAULT_TYPE_SETTINGS.map((d) => d.id));
        const customUserTypes = parsedList.filter((item) => !defaultIds.has(item.id));
        const migrated = [...DEFAULT_TYPE_SETTINGS, ...customUserTypes];
        localStorage.setItem('sakura_type_settings', JSON.stringify(migrated));
        localStorage.setItem('sakura_type_settings_schema_ver', SCHEMA_VER);
        return migrated;
      }
      localStorage.setItem('sakura_type_settings_schema_ver', SCHEMA_VER);
    } catch {}
    return DEFAULT_TYPE_SETTINGS;
  });
  const [editingTypeItem, setEditingTypeItem] = useState<TypeSettingItem | null>(null);

  // ファイル名および内容からタイプ設定を自動判別
  const detectTypeFromFilename = useCallback((filename: string, sampleContent?: string): string => {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    if (ext && ext !== filename.toLowerCase()) {
      for (const item of typeSettingsList) {
        const extList = item.extensions.split(',').map((e) => e.trim().toLowerCase());
        if (extList.includes(ext)) {
          return item.id;
        }
      }
    }

    // 拡張子がない、または無題ドキュメントの場合の内容ヒューリスティック判定
    if (sampleContent) {
      const trimmed = sampleContent.trimStart();
      if (/^<!DOCTYPE\s+html/i.test(trimmed) || /^<html/i.test(trimmed) || /^<\?xml/i.test(trimmed)) return 'type-html';
      if (/^<\?php/i.test(trimmed)) return 'type-php';
      if (/^(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER)\s+/i.test(trimmed)) return 'type-plsql';
      if (/^#include\s+[<"]/m.test(trimmed)) return 'type-cpp';
      if (/^(import|export)\s+.*\s+from\s+['"]/m.test(trimmed) || /^(const|let|var|function)\s+/m.test(trimmed)) return 'type-ts';
      if (/^(def\s+[a-zA-Z_]|class\s+[a-zA-Z_].*:|import\s+sys|import\s+os)/m.test(trimmed)) return 'type-python';
      if (/^(\{|\[)/.test(trimmed)) {
        try {
          JSON.parse(sampleContent);
          return 'type-json';
        } catch {
          // not valid json
        }
      }
      if (/^#+\s+/m.test(trimmed)) return 'type-md';
      if (/^(@echo\s+off|REM\s+|::)/im.test(trimmed)) return 'type-bat';
      if (/^\[.+\]\s*$/m.test(trimmed)) return 'type-ini';
    }

    return 'type-text';
  }, [typeSettingsList]);

  // サクラエディタ仕様: 未編集の無題タブが1つだけ存在する場合、新規ファイルオープン時にそれを置き換える (P2-3是正)
  const addOrReplaceTab = useCallback((newDoc: TabDoc) => {
    if (newDoc.fileHandle) {
      void FileHandleStore.saveTabHandle(newDoc.id, newDoc.fileHandle);
    }
    setTabs((prev) => {
      const isSingleUntouchedUntitled =
        prev.length === 1 &&
        !prev[0].isModified &&
        (prev[0].title === '(無題)1' || prev[0].title.startsWith('無題') || prev[0].title === '(無題)') &&
        !prev[0].fileHandle;
      return isSingleUntouchedUntitled ? [newDoc] : [...prev, newDoc];
    });
    setActiveTabId(newDoc.id);
  }, []);

  // 検索ハイライト
  const [searchHighlight, setSearchHighlight] = useState<{
    query: string;
    isRegex: boolean;
    matchCase: boolean;
  } | null>(null);

  // マクロレコーダー
  const macroRecorderRef = useRef<MacroRecorder>(new MacroRecorder());
  const [isRecordingMacro, setIsRecordingMacro] = useState(false);
  const [lastMacroScript, setLastMacroScript] = useState('');

  // ステータス表示情報
  const [visualCol, setVisualCol] = useState(0);
  const [currentCharCode, setCurrentCharCode] = useState('');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const statusTimerRef = useRef<any>(null);

  const showStatusNotification = useCallback((msg: string) => {
    setStatusMessage(msg);
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    statusTimerRef.current = setTimeout(() => {
      setStatusMessage('');
    }, 4000);
  }, []);

  // ダイアログ状態
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isReplaceMode, setIsReplaceMode] = useState(false);
  const [isTypeListOpen, setIsTypeListOpen] = useState(false);
  const [isTypeSettingsOpen, setIsTypeSettingsOpen] = useState(false);
  const [isGrepOpen, setIsGrepOpen] = useState(false);
  const [isEncodingOpen, setIsEncodingOpen] = useState(false);
  const [isSaveAsOpen, setIsSaveAsOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isDiffOpen, setIsDiffOpen] = useState(false);
  const [isJumpOpen, setIsJumpOpen] = useState(false);
  const [isNumberingOpen, setIsNumberingOpen] = useState(false);
  const [isMacroOpen, setIsMacroOpen] = useState(false);
  const [isOutlineOpen, setIsOutlineOpen] = useState(false);
  const [isPropertyOpen, setIsPropertyOpen] = useState(false);
  const [isPageSetupOpen, setIsPageSetupOpen] = useState(false);
  const [isPrintPreviewOpen, setIsPrintPreviewOpen] = useState(false);
  const [isCommandListOpen, setIsCommandListOpen] = useState(false);
  const [isExternalToolOpen, setIsExternalToolOpen] = useState(false);
  const [isCommonSettingsOpen, setIsCommonSettingsOpen] = useState(false);
  const [commonSettingInitialTab, setCommonSettingInitialTab] = useState<CommonTabKey>('general');
  const [typeSettingInitialTab, setTypeSettingInitialTab] = useState<TypeSettingTabKey>('screen');
  const [isFontOpen, setIsFontOpen] = useState(false);
  const [isBrowsePreviewOpen, setIsBrowsePreviewOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [showMiniMap, setShowMiniMap] = useState(false);
  const [showKeywordHelp, setShowKeywordHelp] = useState(false);
  const [isGrepReplaceMode, setIsGrepReplaceMode] = useState(false);
  const [zoomPercent, setZoomPercent] = useState<number>(100);

  // ダイアログ終了後にエディタの入力フォーカスを確実に復帰
  const restoreEditorFocus = useCallback(() => {
    setTimeout(() => {
      inputBridgeRef.current?.focus();
    }, 50);
  }, []);

  const [pageSetup, setPageSetup] = useState<PageSetupSettings>(DEFAULT_PAGE_SETUP_SETTINGS);

  // インクリメンタルサーチ状態
  const [isIncSearchOpen, setIsIncSearchOpen] = useState(false);
  const [incSearchQuery, setIncSearchQuery] = useState('');
  const [incSearchMatchCase, setIncSearchMatchCase] = useState(false);
  const [incSearchIsRegex, setIncSearchIsRegex] = useState(false);

  const inputBridgeRef = useRef<InputBridge | null>(null);

  // アクティブドキュメント
  const currentDoc = tabs.find((t) => t.id === activeTabId) || tabs[0];

  // ドキュメント更新トリガー
  const updateCurrentDoc = useCallback((updater: (doc: TabDoc) => TabDoc) => {
    setTabs((prev) => prev.map((t) => (t.id === activeTabId ? updater(t) : t)));
  }, [activeTabId]);

  const notifyBookmarkChanged = useCallback(() => {
    setBookmarkVersion((v) => v + 1);
    updateCurrentDoc((d) => ({ ...d }));
  }, [updateCurrentDoc]);

  // アクティブドキュメントのタイプIDおよび適用タイプ設定（各タブの typeSettingId から完全自動導出）
  const activeTypeId = currentDoc.typeSettingId || 'type-text';
  const activeTypeSetting = useMemo(() => {
    return typeSettingsList.find((t) => t.id === activeTypeId) || typeSettingsList[0];
  }, [typeSettingsList, activeTypeId]);

  // 本家サクラエディタ互換タイトルバー書式展開 (commonSettings.window.activeTitleFormat 連動)
  const formattedWindowTitle = useMemo(() => {
    const fmt = (commonSettings.window.activeTitleFormat || '').trim();
    const encLabel = CharEncoding.getEncodingLabel(currentDoc.encoding);
    if (!fmt || fmt === DEFAULT_COMMON_SETTINGS.window.activeTitleFormat || fmt.startsWith('${w?{h?')) {
      return `${currentDoc.title}${currentDoc.isModified ? ' (更新)' : ''} - サクラエディタ 2.4.3.7173${
        currentDoc.isReadOnly ? ' (ビューモード)' : ''
      } - [${encLabel}]`;
    }
    return fmt
      .split('$$')
      .join('\uE000')
      .replace(/\$\{U\?([^$:]*)\$:([^$]*)\$\}/g, (_, tText: string, fText: string) =>
        currentDoc.isModified ? tText : fText
      )
      .replace(/\$U\?([^:$]*):([^$]*)\$/g, (_, tText: string, fText: string) =>
        currentDoc.isModified ? tText : fText
      )
      .replace(/\$\{R\?([^$:]*)\$:([^$]*)\$\}/g, (_, tText: string, fText: string) =>
        currentDoc.isReadOnly ? tText : fText
      )
      .replace(/\$R\?([^:$]*):([^$]*)\$/g, (_, tText: string, fText: string) =>
        currentDoc.isReadOnly ? tText : fText
      )
      .replace(/\$\{file\}|\$[Ff]/g, currentDoc.title)
      .replace(/\$g/g, currentDoc.title.replace(/\.[^.]+$/, ''))
      .replace(/\$A/g, 'サクラエディタ')
      .replace(/\$V/g, '2.4.3.7173')
      .replace(/\$[cE]/g, encLabel)
      .replace(/\$L/g, currentDoc.lineEnding)
      .replace(/\$T/g, activeTypeSetting.name)
      .replace(/\$x/g, String(currentDoc.cursor.column + 1))
      .replace(/\$y/g, String(currentDoc.cursor.line + 1))
      .split('\uE000')
      .join('$');
  }, [
    commonSettings.window.activeTitleFormat,
    currentDoc.title,
    currentDoc.isModified,
    currentDoc.isReadOnly,
    currentDoc.encoding,
    currentDoc.lineEnding,
    currentDoc.cursor.column,
    currentDoc.cursor.line,
    activeTypeSetting.name,
  ]);

  // タイトルバー・ブラウザタブタイトル同期
  useEffect(() => {
    document.title = formattedWindowTitle;
  }, [formattedWindowTitle]);

  // 選択範囲文字数・行数計算 (ステータスバー連動)
  const selectedInfo = useMemo(() => {
    if (!currentDoc.selection) return { chars: 0, lines: 0 };
    if (
      currentDoc.selection.isBoxSelect &&
      currentDoc.selection.boxStartCol !== undefined &&
      currentDoc.selection.boxEndCol !== undefined
    ) {
      const sLine = Math.min(currentDoc.selection.start.line, currentDoc.selection.end.line);
      const eLine = Math.max(currentDoc.selection.start.line, currentDoc.selection.end.line);
      const sCol = Math.min(currentDoc.selection.boxStartCol, currentDoc.selection.boxEndCol);
      const eCol = Math.max(currentDoc.selection.boxStartCol, currentDoc.selection.boxEndCol);
      const lines = eLine - sLine + 1;
      const chars = lines * Math.abs(eCol - sCol);
      return { chars, lines };
    }
    const text = currentDoc.buffer.getTextInRange(currentDoc.selection);
    let sL = currentDoc.selection.start.line;
    let eL = currentDoc.selection.end.line;
    if (sL > eL) {
      const tmp = sL;
      sL = eL;
      eL = tmp;
    }
    const lines = eL - sL + 1;
    return { chars: text.length, lines };
  }, [currentDoc.selection, currentDoc.buffer]);

  const setActiveTypeId = useCallback((id: string) => {
    updateCurrentDoc((doc) => ({ ...doc, typeSettingId: id }));
  }, [updateCurrentDoc]);

  // アンドゥ用スナップショットの保存
  const pushUndoState = useCallback(() => {
    currentDoc.undoManager.pushState({
      text: currentDoc.buffer.getText(),
      cursor: { ...currentDoc.cursor },
      selection: currentDoc.selection ? { ...currentDoc.selection } : null,
    });
  }, [currentDoc]);

  // 元に戻す (Ctrl+Z)
  const handleUndo = useCallback(() => {
    if (currentDoc.isReadOnly) return;
    const prev = currentDoc.undoManager.undo({
      text: currentDoc.buffer.getText(),
      cursor: { ...currentDoc.cursor },
      selection: currentDoc.selection ? { ...currentDoc.selection } : null,
    });
    if (prev) {
      if (isRecordingMacro) macroRecorderRef.current.record('S_Undo(0);');
      currentDoc.buffer.setText(prev.text);
      const isClean = currentDoc.undoManager.isClean(prev.text);
      updateCurrentDoc((d) => ({
        ...d,
        cursor: prev.cursor,
        selection: prev.selection,
        isModified: !isClean,
      }));
    }
  }, [currentDoc, updateCurrentDoc, isRecordingMacro]);

  // やり直し (Ctrl+Y)
  const handleRedo = useCallback(() => {
    if (currentDoc.isReadOnly) return;
    const next = currentDoc.undoManager.redo({
      text: currentDoc.buffer.getText(),
      cursor: { ...currentDoc.cursor },
      selection: currentDoc.selection ? { ...currentDoc.selection } : null,
    });
    if (next) {
      if (isRecordingMacro) macroRecorderRef.current.record('S_Redo(0);');
      currentDoc.buffer.setText(next.text);
      const isClean = currentDoc.undoManager.isClean(next.text);
      updateCurrentDoc((d) => ({
        ...d,
        cursor: next.cursor,
        selection: next.selection,
        isModified: !isClean,
      }));
    }
  }, [currentDoc, updateCurrentDoc, isRecordingMacro]);

  // 切り取り (Ctrl+X / F7) - 本家標準: 未選択時は現在行全体（改行含む）を切り取り
  const handleCut = useCallback(async () => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    if (!currentDoc.selection) {
      const lineIdx = currentDoc.cursor.line;
      const curLine = currentDoc.buffer.getLine(lineIdx);
      const eol = currentDoc.lineEnding === 'LF' ? '\n' : currentDoc.lineEnding === 'CR' ? '\r' : '\r\n';
      pushUndoState();
      try {
        await navigator.clipboard.writeText(curLine + eol);
      } catch {}
      currentDoc.buffer.deleteLines([lineIdx]);
      const nextLine = Math.min(lineIdx, Math.max(0, currentDoc.buffer.getLineCount() - 1));
      updateCurrentDoc((d) => ({ ...d, cursor: { line: nextLine, column: 0 }, selection: null, isModified: true }));
      if (isRecordingMacro) macroRecorderRef.current.record('S_Cut(0);');
      return;
    }
    pushUndoState();
    const textToCut = currentDoc.buffer.getTextInRange(currentDoc.selection, tabSize);
    try {
      await navigator.clipboard.writeText(textToCut);
    } catch {}
    let newPos: Position;
    if (currentDoc.selection.isBoxSelect && currentDoc.selection.boxStartCol !== undefined && currentDoc.selection.boxEndCol !== undefined) {
      currentDoc.buffer.deleteBox(currentDoc.selection.start.line, currentDoc.selection.end.line, currentDoc.selection.boxStartCol, currentDoc.selection.boxEndCol, tabSize);
      const sLine = Math.min(currentDoc.selection.start.line, currentDoc.selection.end.line);
      const sVCol = Math.min(currentDoc.selection.boxStartCol, currentDoc.selection.boxEndCol);
      newPos = {
        line: sLine,
        column: TextBuffer.visualColToInsertIndex(currentDoc.buffer.getLine(sLine), sVCol, tabSize).index,
      };
    } else {
      const res = currentDoc.buffer.deleteRange(currentDoc.selection);
      newPos = res.newPos;
    }
    updateCurrentDoc((d) => ({ ...d, cursor: newPos, selection: null, isModified: true }));
    if (isRecordingMacro) macroRecorderRef.current.record('S_Cut(0);');
  }, [currentDoc, activeTypeSetting, pushUndoState, updateCurrentDoc, isRecordingMacro, showStatusNotification]);

  // コピー (Ctrl+C / F8)
  const handleCopy = useCallback(async () => {
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    let textToCopy = '';
    if (currentDoc.selection) {
      textToCopy = currentDoc.buffer.getTextInRange(currentDoc.selection, tabSize);
    } else {
      // サクラエディタ標準: 選択範囲なし時はカーソル行全体（改行含む）をコピー
      const curLine = currentDoc.buffer.getLine(currentDoc.cursor.line);
      const eol = currentDoc.lineEnding === 'LF' ? '\n' : currentDoc.lineEnding === 'CR' ? '\r' : '\r\n';
      textToCopy = curLine + eol;
    }
    try {
      await navigator.clipboard.writeText(textToCopy);
    } catch {}
    if (isRecordingMacro) macroRecorderRef.current.record('S_Copy(0);');
  }, [currentDoc, activeTypeSetting, isRecordingMacro]);

  // 貼り付け (Ctrl+V / F9)
  const handlePaste = useCallback(async () => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    try {
      const textToPaste = await navigator.clipboard.readText();
      if (!textToPaste) return;
      pushUndoState();
      let targetPos = currentDoc.cursor;
      if (currentDoc.selection) {
        if (currentDoc.selection.isBoxSelect && currentDoc.selection.boxStartCol !== undefined && currentDoc.selection.boxEndCol !== undefined) {
          currentDoc.buffer.deleteBox(currentDoc.selection.start.line, currentDoc.selection.end.line, currentDoc.selection.boxStartCol, currentDoc.selection.boxEndCol, tabSize);
          const sLine = Math.min(currentDoc.selection.start.line, currentDoc.selection.end.line);
          const sVCol = Math.min(currentDoc.selection.boxStartCol, currentDoc.selection.boxEndCol);
          targetPos = {
            line: sLine,
            column: TextBuffer.visualColToInsertIndex(currentDoc.buffer.getLine(sLine), sVCol, tabSize).index,
          };
        } else {
          const res = currentDoc.buffer.deleteRange(currentDoc.selection);
          targetPos = res.newPos;
        }
      }
      const newPos = currentDoc.buffer.insert(targetPos, textToPaste);
      updateCurrentDoc((d) => ({ ...d, cursor: newPos, selection: null, isModified: true }));
      if (isRecordingMacro) macroRecorderRef.current.record('S_Paste(0);');
    } catch (e) {
      console.error(e);
    }
  }, [currentDoc, activeTypeSetting, pushUndoState, updateCurrentDoc, isRecordingMacro, showStatusNotification]);

  // 削除 (Del)
  const handleDelete = useCallback(() => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    pushUndoState();
    if (isRecordingMacro) macroRecorderRef.current.record('S_Delete(0);');
    if (currentDoc.selection) {
      let newPos: Position;
      if (currentDoc.selection.isBoxSelect && currentDoc.selection.boxStartCol !== undefined && currentDoc.selection.boxEndCol !== undefined) {
        currentDoc.buffer.deleteBox(currentDoc.selection.start.line, currentDoc.selection.end.line, currentDoc.selection.boxStartCol, currentDoc.selection.boxEndCol, tabSize);
        const sLine = Math.min(currentDoc.selection.start.line, currentDoc.selection.end.line);
        const sVCol = Math.min(currentDoc.selection.boxStartCol, currentDoc.selection.boxEndCol);
        newPos = {
          line: sLine,
          column: TextBuffer.visualColToInsertIndex(currentDoc.buffer.getLine(sLine), sVCol, tabSize).index,
        };
      } else {
        const res = currentDoc.buffer.deleteRange(currentDoc.selection);
        newPos = res.newPos;
      }
      updateCurrentDoc((d) => ({ ...d, cursor: newPos, selection: null, isModified: true }));
    } else {
      const curLine = currentDoc.buffer.getLine(currentDoc.cursor.line);
      if (currentDoc.cursor.column < curLine.length) {
        const code = curLine.charCodeAt(currentDoc.cursor.column);
        const step = code >= 0xd800 && code <= 0xdbff && currentDoc.cursor.column + 1 < curLine.length ? 2 : 1;
        currentDoc.buffer.deleteRange({
          start: currentDoc.cursor,
          end: { line: currentDoc.cursor.line, column: currentDoc.cursor.column + step },
          isBoxSelect: false,
        });
        updateCurrentDoc((d) => ({ ...d, isModified: true }));
      } else if (currentDoc.cursor.line < currentDoc.buffer.getLineCount() - 1) {
        currentDoc.buffer.deleteRange({
          start: currentDoc.cursor,
          end: { line: currentDoc.cursor.line + 1, column: 0 },
          isBoxSelect: false,
        });
        updateCurrentDoc((d) => ({ ...d, isModified: true }));
      }
    }
  }, [currentDoc, activeTypeSetting, pushUndoState, updateCurrentDoc, isRecordingMacro, showStatusNotification]);

  // すべて選択 (Ctrl+A)
  const handleSelectAll = useCallback(() => {
    const lineCount = currentDoc.buffer.getLineCount();
    const lastLineLen = currentDoc.buffer.getLine(lineCount - 1).length;
    if (isRecordingMacro) {
      macroRecorderRef.current.record('S_SelectAll(0);');
    }
    updateCurrentDoc((d) => ({
      ...d,
      cursor: { line: lineCount - 1, column: lastLineLen },
      selection: {
        start: { line: 0, column: 0 },
        end: { line: lineCount - 1, column: lastLineLen },
        isBoxSelect: false,
      },
    }));
  }, [currentDoc, updateCurrentDoc, isRecordingMacro]);

  // 単語を選択
  const handleSelectWord = useCallback(() => {
    const lineText = currentDoc.buffer.getLine(currentDoc.cursor.line);
    if (!lineText) return;
    let startCol = currentDoc.cursor.column;
    let endCol = currentDoc.cursor.column;
    const isWordChar = (ch: string) => /[a-zA-Z0-9_\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(ch);
    while (startCol > 0 && isWordChar(lineText[startCol - 1])) startCol--;
    while (endCol < lineText.length && isWordChar(lineText[endCol])) endCol++;
    if (startCol < endCol) {
      if (isRecordingMacro) macroRecorderRef.current.record('S_SelectWord(0);');
      updateCurrentDoc((d) => ({
        ...d,
        cursor: { line: d.cursor.line, column: endCol },
        selection: {
          start: { line: d.cursor.line, column: startCol },
          end: { line: d.cursor.line, column: endCol },
          isBoxSelect: false,
        },
      }));
    }
  }, [currentDoc, updateCurrentDoc, isRecordingMacro]);

  // 再変換 (選択範囲またはカーソル位置の単語のみ対象・文書全体の上書きバグ修正)
  const handleReconvert = useCallback(() => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    let targetRange: SelectionRange | null = currentDoc.selection;
    if (!targetRange) {
      const lineText = currentDoc.buffer.getLine(currentDoc.cursor.line);
      if (!lineText) return;
      let startCol = Math.min(currentDoc.cursor.column, lineText.length);
      let endCol = startCol;
      const isWordChar = (ch: string) => /[a-zA-Z0-9_\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(ch);
      while (startCol > 0 && isWordChar(lineText[startCol - 1])) startCol--;
      while (endCol < lineText.length && isWordChar(lineText[endCol])) endCol++;
      if (startCol === endCol) return;
      targetRange = {
        start: { line: currentDoc.cursor.line, column: startCol },
        end: { line: currentDoc.cursor.line, column: endCol },
        isBoxSelect: false,
      };
    }

    const selText = currentDoc.buffer.getTextInRange(targetRange, tabSize);
    if (!selText) return;
    let converted = selText;
    if (/[a-z]/.test(selText)) {
      converted = TextTransform.toUpperCase(selText);
    } else if (/[A-Z]/.test(selText)) {
      converted = TextTransform.toLowerCase(selText);
    } else {
      converted = TextTransform.toFullWidth(selText);
    }
    if (converted === selText) return;

    pushUndoState();
    const delRes = currentDoc.buffer.deleteRange(targetRange);
    const newEnd = currentDoc.buffer.insert(delRes.newPos, converted);
    updateCurrentDoc((d) => ({
      ...d,
      isModified: true,
      cursor: newEnd,
      selection: { start: delRes.newPos, end: newEnd, isBoxSelect: false },
    }));
  }, [currentDoc, activeTypeSetting, pushUndoState, updateCurrentDoc, showStatusNotification]);

  // CRLF改行でコピー
  const handleCopyCrlf = useCallback(async () => {
    if (!currentDoc.selection) return;
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    const text = currentDoc.buffer.getTextInRange(currentDoc.selection, tabSize);
    const crlfText = text.replace(/\r\n|\r|\n/g, '\r\n');
    try {
      await navigator.clipboard.writeText(crlfText);
    } catch {}
    if (isRecordingMacro) macroRecorderRef.current.record('S_CopyCRLF(0);');
  }, [currentDoc, activeTypeSetting, isRecordingMacro]);

  // 折り返し位置に改行をつけてコピー
  const handleCopyWrap = useCallback(async () => {
    if (!currentDoc.selection) return;
    const wrapCol = activeTypeSetting.wrapConfig.wrapColumn || 80;
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    const rawText = currentDoc.buffer.getTextInRange(currentDoc.selection, tabSize);
    const lines = rawText.split(/\r\n|\r|\n/);
    const wrappedLines: string[] = [];
    for (const l of lines) {
      if (l.length <= wrapCol) {
        wrappedLines.push(l);
      } else {
        for (let i = 0; i < l.length; i += wrapCol) {
          wrappedLines.push(l.slice(i, i + wrapCol));
        }
      }
    }
    try {
      await navigator.clipboard.writeText(wrappedLines.join('\r\n'));
    } catch {}
  }, [currentDoc, activeTypeSetting]);

  // 矩形貼り付け
  const handleBoxPaste = useCallback(async () => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;
      pushUndoState();
      const pasteLines = text.split(/\r\n|\r|\n/);
      const startLine = currentDoc.cursor.line;
      const endLine = startLine + pasteLines.length - 1;
      const linePrefix = currentDoc.buffer.getLine(startLine).slice(0, currentDoc.cursor.column);
      const startVisualCol = TextBuffer.visualColsToCharRange(linePrefix, 0, Number.MAX_SAFE_INTEGER, tabSize).endVCol;
      currentDoc.buffer.insertBox(startLine, endLine, startVisualCol, pasteLines, tabSize);
      updateCurrentDoc((d) => ({ ...d, isModified: true }));
    } catch {}
  }, [currentDoc, activeTypeSetting, pushUndoState, updateCurrentDoc, showStatusNotification]);

  // 対括弧の検索 (Ctrl+[)
  const handleMatchBracket = useCallback(() => {
    const match = BracketMatcher.findMatchingBracket(currentDoc.buffer, currentDoc.cursor);
    if (match) {
      if (isRecordingMacro) macroRecorderRef.current.record('S_BracketPair(0);');
      updateCurrentDoc((d) => ({ ...d, cursor: match, selection: null }));
    } else {
      alert('カーソル位置に対になる括弧が見つかりませんでした。');
    }
  }, [currentDoc, updateCurrentDoc, isRecordingMacro]);

  // Grep結果行やタグ行からの直接ジャンプ
  const handleJumpFromGrepOrTag = useCallback(async (lineText: string) => {
    const match = lineText.match(/^(.+?)\((\d+)(?:,\s*(\d+))?\)/);
    if (!match) return;
    const targetFilename = match[1].trim();
    const targetLine = Math.max(0, parseInt(match[2], 10) - 1);
    const targetCol = match[3] ? Math.max(0, parseInt(match[3], 10) - 1) : 0;

    const norm = (s: string) => s.replace(/\\/g, '/').toLowerCase();
    const targetNorm = norm(targetFilename);
    const targetTab = tabs.find((t) => {
      const tNorm = norm(t.title);
      return tNorm === targetNorm || tNorm.endsWith(targetNorm) || targetNorm.endsWith(tNorm);
    });
    if (targetTab) {
      setTagJumpStack((prev) => [...prev, currentDoc.cursor]);
      setActiveTabId(targetTab.id);
      const lineLen = targetTab.buffer.getLine(targetLine)?.length || 0;
      setTabs((prev) =>
        prev.map((t) =>
          t.id === targetTab.id
            ? {
                ...t,
                cursor: { line: targetLine, column: targetCol },
                selection: {
                  start: { line: targetLine, column: 0 },
                  end: { line: targetLine, column: lineLen },
                  isBoxSelect: false,
                },
              }
            : t
        )
      );
    } else {
      // 未オープンファイルへのジャンプフォールバック
      try {
        const handle = await FileHandleStore.getHandle(targetFilename);
        if (handle) {
          const file = await handle.getFile();
          if (!confirmEditorFileSize(file)) return;
          const arrayBuf = await file.arrayBuffer();
          const rawBytes = new Uint8Array(arrayBuf);
          const decoded = CharEncoding.decode(rawBytes);
          const newId = `tab-${Date.now()}`;
          const detectedTypeId = detectTypeFromFilename(file.name, decoded.text);
          const lineLen = (decoded.text.split(/\r?\n/)[targetLine] || '').length;
          const newDoc: TabDoc = {
            id: newId,
            title: file.name,
            buffer: new TextBuffer(decoded.text, decoded.lineEnding),
            encoding: decoded.encoding,
            lineEnding: decoded.lineEnding,
            isModified: false,
            fileHandle: handle,
            rawBytes,
            cursor: { line: targetLine, column: targetCol },
            selection: {
              start: { line: targetLine, column: 0 },
              end: { line: targetLine, column: lineLen },
              isBoxSelect: false,
            },
            bookmarkManager: new BookmarkManager(),
            undoManager: new UndoManager(100, decoded.text),
            typeSettingId: detectedTypeId,
          };
          setTagJumpStack((prev) => [...prev, currentDoc.cursor]);
          addOrReplaceTab(newDoc);
          addRecentFile(file.name, handle);
          return;
        }
      } catch (e) {
        console.warn('Failed to open file from handle during Grep jump:', e);
      }
      alert(`ファイル「${targetFilename}」は現在開かれていません。\n[ファイル] - [開く] から該当ファイルを開いてください。`);
    }
  }, [tabs, currentDoc, setTagJumpStack, setActiveTabId, setTabs, detectTypeFromFilename, addOrReplaceTab, addRecentFile]);

  // タグジャンプ (F12)
  const handleTagJump = useCallback(() => {
    const lineText = currentDoc.buffer.getLine(currentDoc.cursor.line);

    // 1. Grep 結果行またはコンパイラ出力行形式の判定 (例: "Sample.ts(15, 4): ...", "C:\dir\file.cpp(10): ...")
    const grepMatch = lineText.match(/^(.+?)\((\d+)(?:,\s*(\d+))?\)/);
    if (grepMatch) {
      handleJumpFromGrepOrTag(lineText);
      return;
    }

    let startCol = currentDoc.cursor.column;
    let endCol = currentDoc.cursor.column;
    const isWordChar = (ch: string) => /[a-zA-Z0-9_]/.test(ch);
    while (startCol > 0 && isWordChar(lineText[startCol - 1])) startCol--;
    while (endCol < lineText.length && isWordChar(lineText[endCol])) endCol++;
    const word = lineText.substring(startCol, endCol);
    if (!word) {
      alert('タグジャンプ対象のシンボル（関数名・クラス名等）にカーソルを合わせてください。');
      return;
    }

    const totalLines = currentDoc.buffer.getLineCount();
    let targetLine = -1;
    const escapedWord = SearchEngine.escapeRegExp(word);
    const regex = new RegExp(`\\b(function|def|class|struct|interface|type)\\s+${escapedWord}\\b|^#+\\s+.*${escapedWord}`, 'i');
    for (let i = 0; i < totalLines; i++) {
      if (i === currentDoc.cursor.line) continue;
      if (regex.test(currentDoc.buffer.getLine(i))) {
        targetLine = i;
        break;
      }
    }
    if (targetLine === -1) {
      for (let i = 0; i < totalLines; i++) {
        if (i === currentDoc.cursor.line) continue;
        if (currentDoc.buffer.getLine(i).includes(word)) {
          targetLine = i;
          break;
        }
      }
    }

    if (targetLine !== -1) {
      setTagJumpStack((prev) => [...prev, currentDoc.cursor]);
      updateCurrentDoc((d) => ({
        ...d,
        cursor: { line: targetLine, column: 0 },
        selection: null,
      }));
    } else {
      alert(`タグ「${word}」の定義先が見つかりませんでした。`);
    }
  }, [currentDoc, updateCurrentDoc, handleJumpFromGrepOrTag]);

  // タグファイル (tags) 作成
  const handleCreateTagsFile = useCallback(() => {
    const tagEntries: string[] = [
      '!_TAG_FILE_FORMAT\t2\t/extended format/',
      '!_TAG_FILE_SORTED\t1\t/0=unsorted, 1=sorted, 2=foldcase/',
    ];

    let count = 0;
    tabs.forEach((tab) => {
      const lineCount = tab.buffer.getLineCount();
      for (let i = 0; i < lineCount; i++) {
        const line = tab.buffer.getLine(i);
        const defMatch = line.match(/\b(function|class|def|interface|type|struct|enum)\s+([a-zA-Z0-9_]+)/);
        if (defMatch) {
          const symbol = defMatch[2];
          const kind = defMatch[1][0];
          tagEntries.push(`${symbol}\t${tab.title}\t/^${line.replace(/\\/g, '\\\\')}$/;"\t${kind}`);
          count++;
        }
      }
    });

    tagEntries.sort();
    const tagsContent = tagEntries.join('\r\n');

    const newId = `tab-tags-${Date.now()}`;
    const newDoc: TabDoc = {
      id: newId,
      title: 'tags',
      buffer: new TextBuffer(tagsContent, 'CRLF'),
      encoding: 'UTF-8',
      lineEnding: 'CRLF',
      isModified: false,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      undoManager: new UndoManager(),
    };
    setTabs((prev) => [...prev, newDoc]);
    setActiveTabId(newId);
    alert(`タグファイル（tags）を作成しました。${count} 個のシンボルを登録しました。`);
  }, [tabs]);

  // キーワードを指定してタグジャンプ
  const handleKeywordTagJump = useCallback(() => {
    const word = prompt('ジャンプするキーワード（シンボル名）を入力してください:');
    if (!word) return;
    const totalLines = currentDoc.buffer.getLineCount();
    let targetLine = -1;
    const escapedWord = SearchEngine.escapeRegExp(word);
    const regex = new RegExp(`\\b(function|def|class|struct|interface|type)\\s+${escapedWord}\\b|^#+\\s+.*${escapedWord}`, 'i');
    for (let i = 0; i < totalLines; i++) {
      if (regex.test(currentDoc.buffer.getLine(i))) {
        targetLine = i;
        break;
      }
    }
    if (targetLine === -1) {
      for (let i = 0; i < totalLines; i++) {
        if (currentDoc.buffer.getLine(i).includes(word)) {
          targetLine = i;
          break;
        }
      }
    }
    if (targetLine !== -1) {
      setTagJumpStack((prev) => [...prev, currentDoc.cursor]);
      updateCurrentDoc((d) => ({
        ...d,
        cursor: { line: targetLine, column: 0 },
        selection: null,
      }));
    } else {
      alert(`キーワード「${word}」の定義先が見つかりませんでした。`);
    }
  }, [currentDoc, setTagJumpStack, updateCurrentDoc]);

  // タグジャンプバック (Shift+F12)
  const handleTagJumpBack = useCallback(() => {
    if (tagJumpStack.length === 0) {
      alert('タグジャンプの戻り先履歴がありません。');
      return;
    }
    const prevPos = tagJumpStack[tagJumpStack.length - 1];
    setTagJumpStack((prev) => prev.slice(0, -1));
    updateCurrentDoc((d) => ({
      ...d,
      cursor: prevPos,
      selection: null,
    }));
  }, [tagJumpStack, updateCurrentDoc]);

  // ブラウズ (Ctrl+B): 同一オリジン Blob URL での XSS/localStorage 漏洩を防ぐためサンドボックス iframe プレビューで表示
  const handleBrowse = useCallback(() => {
    setIsBrowsePreviewOpen(true);
  }, []);


  // 差分ジャンプ (次の差分 / 前の差分 / 差分解除)
  const handleDiffNext = useCallback(() => {
    const lineCount = currentDoc.buffer.getLineCount();
    const hasDiffMarks = currentDoc.diffMarks && currentDoc.diffMarks.size > 0;
    const isDiff = (line: number) =>
      hasDiffMarks ? currentDoc.diffMarks!.has(line) : currentDoc.buffer.isLineModified(line);

    for (let i = currentDoc.cursor.line + 1; i < lineCount; i++) {
      if (isDiff(i)) {
        updateCurrentDoc((d) => ({ ...d, cursor: { line: i, column: 0 }, selection: null }));
        return;
      }
    }
    for (let i = 0; i <= currentDoc.cursor.line; i++) {
      if (isDiff(i)) {
        updateCurrentDoc((d) => ({ ...d, cursor: { line: i, column: 0 }, selection: null }));
        return;
      }
    }
    alert('これ以降に差分・変更行はありません。');
  }, [currentDoc, updateCurrentDoc]);

  const handleDiffPrev = useCallback(() => {
    const lineCount = currentDoc.buffer.getLineCount();
    const hasDiffMarks = currentDoc.diffMarks && currentDoc.diffMarks.size > 0;
    const isDiff = (line: number) =>
      hasDiffMarks ? currentDoc.diffMarks!.has(line) : currentDoc.buffer.isLineModified(line);

    for (let i = currentDoc.cursor.line - 1; i >= 0; i--) {
      if (isDiff(i)) {
        updateCurrentDoc((d) => ({ ...d, cursor: { line: i, column: 0 }, selection: null }));
        return;
      }
    }
    for (let i = lineCount - 1; i >= currentDoc.cursor.line; i--) {
      if (isDiff(i)) {
        updateCurrentDoc((d) => ({ ...d, cursor: { line: i, column: 0 }, selection: null }));
        return;
      }
    }
    alert('これより前に差分・変更行はありません。');
  }, [currentDoc, updateCurrentDoc]);

  const handleDiffClear = useCallback(() => {
    currentDoc.buffer.clearModifiedStatus();
    updateCurrentDoc((d) => ({ ...d, diffMarks: undefined }));
  }, [currentDoc, updateCurrentDoc]);

  // Grep検索・置換の実行 (結果を新タブ「(Grep結果)」に出力)
  const handleExecuteGrep = useCallback((
    params: GrepExecuteParams,
    folderResults?: GrepResultItem[],
    folderSummary?: GrepFolderSummary
  ) => {
    const searchOptions: SearchOptions = {
      query: params.query,
      isRegex: params.isRegex,
      matchCase: params.matchCase,
      matchWholeWord: params.matchWholeWord,
    };

    const { regex: validatedRegex, error: regexError } = SearchEngine.buildRegexWithError(searchOptions, '');
    if (!validatedRegex) {
      alert(regexError || '無効な検索条件です。');
      return;
    }

    let resultItems: { fileName: string; line: number; col: number; encoding: string; text: string }[] = [];
    let totalReplacedCount = 0;

    if (params.targetScope === 'folder') {
      const items = folderResults || [];
      resultItems = items.map((r) => ({
        fileName: r.filePath || r.fileName,
        line: r.line,
        col: r.column,
        encoding: r.encoding || 'UTF-8',
        text: r.lineText,
      }));
      totalReplacedCount = folderSummary?.replacedCount ?? 0;
    } else {
      const candidateDocs = params.targetScope === 'current-tab' ? [currentDoc] : tabs;
      const docsToSearch = candidateDocs.filter((doc) =>
        matchesWildcardPattern(doc.title, params.filePattern)
      );

      if (params.isReplaceMode) {
        const repText = params.replaceText || '';
        const replacementsByDocId = new Map<string, { origText: string; newText: string }>();

        for (const doc of docsToSearch) {
          const origText = doc.buffer.getText();
          const repRes = replaceTextForGrep(origText, searchOptions, repText, 2000 - resultItems.length);
          if (repRes.error) {
            alert(repRes.error);
            return;
          }
          if (repRes.replacedCount > 0 && repRes.newText !== origText) {
            totalReplacedCount += repRes.replacedCount;
            replacementsByDocId.set(doc.id, { origText, newText: repRes.newText });
            for (const m of repRes.matches) {
              if (resultItems.length >= 2000) break;
              resultItems.push({
                fileName: doc.title,
                line: m.line,
                col: m.column,
                encoding: doc.encoding,
                text: m.lineText,
              });
            }
          }
        }

        if (replacementsByDocId.size > 0) {
          setTabs((prev) =>
            prev.map((doc) => {
              const rep = replacementsByDocId.get(doc.id);
              if (!rep) return doc;
              doc.undoManager.pushState({ text: rep.origText, cursor: { ...doc.cursor }, selection: null });
              doc.buffer.setText(rep.newText);
              return { ...doc, isModified: true };
            })
          );
        }
      } else {
        for (const doc of docsToSearch) {
          const lineCount = doc.buffer.getLineCount();
          const lines: string[] = [];
          for (let i = 0; i < lineCount; i++) {
            lines.push(doc.buffer.getLine(i));
          }
          const { matches } = searchLinesForGrep(lines, searchOptions, 2000 - resultItems.length);
          for (const m of matches) {
            resultItems.push({
              fileName: doc.title,
              line: m.line,
              col: m.column,
              encoding: doc.encoding,
              text: m.lineText,
            });
            if (resultItems.length >= 2000) break;
          }
          if (resultItems.length >= 2000) break;
        }
      }
    }

    const nowStr = new Date().toLocaleString('ja-JP');
    const headerLines = [
      `■ ${params.isReplaceMode ? '置換条件' : '検索条件'} ----------------------------------------------------`,
      `条件: "${params.query}"${params.isReplaceMode ? ` -> "${params.replaceText || ''}"` : ''}`,
      `対象: ${params.targetScope === 'folder' ? 'フォルダ指定' : params.targetScope === 'current-tab' ? `現在のファイル (${currentDoc.title})` : '開いている全ファイル'} (${params.filePattern})`,
      `大文字/小文字の区別: ${params.matchCase ? 'あり' : 'なし'}`,
      `正規表現: ${params.isRegex ? 'あり' : 'なし'}`,
      `単語単位: ${params.matchWholeWord ? 'あり' : 'なし'}`,
      `検索日時: ${nowStr}`,
      `================================================================`,
    ];

    const bodyLines = resultItems.map(
      (r) => `${r.fileName}(${r.line}, ${r.col}) [${r.encoding}]: ${r.text}`
    );

    const skippedNote =
      folderSummary && folderSummary.skippedFileCount > 0
        ? ` (バイナリ/サイズ上限/文字コード変換不能等により ${folderSummary.skippedFileCount} ファイルをスキップ)`
        : '';
    const backupNote =
      params.isReplaceMode && params.targetScope === 'folder' && folderSummary && folderSummary.backedUpFileCount > 0
        ? ` [置換前バックアップ ${folderSummary.backedUpFileCount} 件をブラウザ内ストレージへ退避]`
        : '';
    const footerSummary = params.isReplaceMode
      ? `置換終了: ${totalReplacedCount} 箇所置換しました${
          params.targetScope === 'folder' && folderSummary
            ? ` (${folderSummary.modifiedFileCount} ファイル更新)`
            : ''
        }${backupNote}${skippedNote}`
      : `検索終了: ${resultItems.length} 個見つかりました${skippedNote}`;

    const encodingSkipLines =
      folderSummary && folderSummary.encodingSkippedFiles.length > 0
        ? [
            `※以下のファイルは元の文字コードで表現できない文字が含まれるため文字化け防止でスキップしました:`,
            ...folderSummary.encodingSkippedFiles.map((f) => `  - ${f}`),
          ]
        : [];

    const footerLines = [
      `================================================================`,
      footerSummary,
      ...encodingSkipLines,
    ];

    const grepText = [...headerLines, ...bodyLines, ...footerLines].join('\r\n');
    const grepTabTitle = params.isReplaceMode ? `(Grep置換結果)` : `(Grep結果)`;
    const existingGrepTab = tabs.find((t) => t.title === grepTabTitle);

    if (existingGrepTab) {
      existingGrepTab.buffer.setText(grepText);
      existingGrepTab.isModified = false;
      existingGrepTab.cursor = { line: 8, column: 0 };
      setActiveTabId(existingGrepTab.id);
      setTabs((prev) => [...prev]);
    } else {
      const newId = `tab-grep-${Date.now()}`;
      const newDoc: TabDoc = {
        id: newId,
        title: grepTabTitle,
        buffer: new TextBuffer(grepText, 'CRLF'),
        encoding: 'UTF-8',
        lineEnding: 'CRLF',
        isModified: false,
        cursor: { line: 8, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        undoManager: new UndoManager(),
      };
      setTabs((prev) => [...prev, newDoc]);
      setActiveTabId(newId);
    }
  }, [tabs, currentDoc]);

  // 検索開始位置へ戻る
  const handleReturnSearchOrigin = useCallback(() => {
    if (searchOriginPos) {
      updateCurrentDoc((d) => ({ ...d, cursor: searchOriginPos, selection: null }));
    } else {
      alert('検索開始位置が記録されていません。');
    }
  }, [searchOriginPos, updateCurrentDoc]);

  // ブラウザ離脱時の未保存ガード (tabsRef 参照でマウント時1回のみ登録)
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const hasUnsaved = tabsRef.current.some((t) => t.isModified);
      if (hasUnsaved) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // ファイルドラッグ＆ドロップによるオープン処理 & ブラウザ離脱事故防止
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  useEffect(() => {
    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
      setIsDraggingOver(true);
    };

    const handleDragLeave = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) {
        setIsDraggingOver(false);
      }
    };

    const handleDrop = async (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDraggingOver(false);

      const files = e.dataTransfer?.files;
      if (!files || files.length === 0) return;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!confirmEditorFileSize(file)) continue;
        try {
          const arrayBuf = await file.arrayBuffer();
          const rawBytes = new Uint8Array(arrayBuf);
          if (CharEncoding.checkHasNullBytes(rawBytes)) {
            if (!confirm(`ファイル「${file.name}」の中に NULL(0x00) 文字が含まれています。\nバイナリファイル、または異なる文字コードの可能性がありますが、開きますか？`)) {
              continue;
            }
          }
          const decoded = CharEncoding.decode(rawBytes);
          const newId = `tab-${Date.now()}-${i}`;
          const detectedTypeId = detectTypeFromFilename(file.name, decoded.text);
          const newDoc: TabDoc = {
            id: newId,
            title: file.name,
            buffer: new TextBuffer(decoded.text, decoded.lineEnding),
            encoding: decoded.encoding,
            lineEnding: decoded.lineEnding,
            isModified: false,
            rawBytes,
            cursor: { line: 0, column: 0 },
            selection: null,
            bookmarkManager: new BookmarkManager(),
            undoManager: new UndoManager(100, decoded.text),
            typeSettingId: detectedTypeId,
          };
          addOrReplaceTab(newDoc);
          addRecentFile(file.name);
        } catch (err) {
          console.error('Failed to open dropped file:', err);
        }
      }
    };

    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);

    return () => {
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [detectTypeFromFilename, addRecentFile, addOrReplaceTab]);

  // 全ダイアログのタイトルバードラッグ移動・Alt+アクセスキーサポートを有効化
  useEffect(() => installDialogDragSupport(), []);
  useEffect(() => installAccessKeySupport(), []);

  // 自動保存・IndexedDB セッション永続化用参照
  const tabsRef = useRef<TabDoc[]>(tabs);
  const activeTabIdRef = useRef<string>(activeTabId);
  const splitModeRef = useRef<'none' | 'vertical' | 'horizontal' | 'quad'>(splitMode);
  const maxUndoRef = useRef<number>(commonSettings.edit.maxUndoCount);
  const sessionRestoredRef = useRef<boolean>(false);

  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  useEffect(() => {
    activeTabIdRef.current = activeTabId;
  }, [activeTabId]);

  useEffect(() => {
    splitModeRef.current = splitMode;
  }, [splitMode]);

  useEffect(() => {
    maxUndoRef.current = commonSettings.edit.maxUndoCount;
  }, [commonSettings.edit.maxUndoCount]);

  // 起動時に IndexedDB から前回終了時の全タブ・編集内容を自動復元
  useEffect(() => {
    let cancelled = false;
    SessionStore.loadSession()
      .then((session) => {
        if (cancelled) return;
        if (session && session.tabs.length > 0) {
          const restoredTabs: TabDoc[] = session.tabs.map((st) => {
            const buf = new TextBuffer(st.text, st.lineEnding);
            const bm = new BookmarkManager();
            for (const lineIdx of st.bookmarks) {
              if (lineIdx >= 0 && lineIdx < buf.getLineCount()) {
                bm.toggle(lineIdx);
              }
            }
            const safeLine = Math.max(0, Math.min(st.cursor.line, Math.max(0, buf.getLineCount() - 1)));
            const safeCol = Math.max(0, Math.min(st.cursor.column, buf.getLine(safeLine).length));
            return {
              id: st.id,
              title: st.title,
              buffer: buf,
              encoding: st.encoding,
              lineEnding: st.lineEnding,
              isModified: st.isModified,
              cursor: { line: safeLine, column: safeCol },
              selection: null,
              bookmarkManager: bm,
              undoManager: new UndoManager(maxUndoRef.current || 100, st.text),
              isReadOnly: st.isReadOnly,
              typeSettingId: st.typeSettingId,
            };
          });

          setTabs(restoredTabs);
          setActiveTabId(session.activeTabId);
          setSplitMode(session.splitMode);
          // IndexedDB セッションで最新状態が復元されたため重複する自動保存ダイアログを抑止
          setIsRecoveryOpen(false);

          // タブ固有キーに紐づく FileSystemFileHandle のみ復元（同名別フォルダの誤紐付け・誤上書きを完全に防止）
          session.tabs.forEach((st) => {
            if (!st.hasFileHandle) return;
            FileHandleStore.getTabHandle(st.id).then((handle) => {
              if (!handle || cancelled) return;
              setTabs((prev) =>
                prev.map((t) => (t.id === st.id && !t.fileHandle ? { ...t, fileHandle: handle } : t))
              );
            }).catch(() => {});
          });
          // 既に存在しないタブの古いタブハンドルを掃除
          void FileHandleStore.pruneTabHandles(restoredTabs.map((t) => t.id));
        }
      })
      .finally(() => {
        if (!cancelled) {
          sessionRestoredRef.current = true;
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // IndexedDB セッション保存用テキストキャッシュ (カーソル移動のみで未変更バッファの getText() 再連結を走らせない)
  const sessionTextCacheRef = useRef<Map<string, { buffer: TextBuffer; version: number; text: string }>>(new Map());

  const buildSessionSnapshot = useCallback((): {
    activeTabId: string;
    splitMode: 'none' | 'vertical' | 'horizontal' | 'quad';
    tabs: PersistedTabState[];
  } => {
    const cache = sessionTextCacheRef.current;
    const liveIds = new Set(tabsRef.current.map((t) => t.id));
    for (const key of cache.keys()) {
      if (!liveIds.has(key)) cache.delete(key);
    }

    return {
      activeTabId: activeTabIdRef.current,
      splitMode: splitModeRef.current,
      tabs: tabsRef.current.map((t) => {
        const curVer = t.buffer.getVersion();
        const cached = cache.get(t.id);
        let text: string;
        if (cached && cached.buffer === t.buffer && cached.version === curVer) {
          text = cached.text;
        } else {
          text = t.buffer.getText();
          cache.set(t.id, { buffer: t.buffer, version: curVer, text });
        }
        return {
          id: t.id,
          title: t.title,
          text,
          encoding: t.encoding,
          lineEnding: t.lineEnding,
          isModified: t.isModified,
          cursor: t.cursor,
          bookmarks: t.bookmarkManager.getBookmarkedLines(),
          isReadOnly: t.isReadOnly,
          typeSettingId: t.typeSettingId,
          hasFileHandle: Boolean(t.fileHandle),
        };
      }),
    };
  }, []);

  // 本文・タブ構成変更は 400ms、カーソル移動のみは 2500ms でデバウンスして IndexedDB へ永続化
  const sessionContentSig = `${activeTabId}|${splitMode}|${bookmarkVersion}|${tabs
    .map(
      (t) =>
        `${t.id}:${t.title}:${t.buffer.getVersion()}:${t.encoding}:${t.lineEnding}:${t.isModified ? 1 : 0}:${t.isReadOnly ? 1 : 0}:${t.typeSettingId || ''}:${t.fileHandle ? 1 : 0}`
    )
    .join('\u0001')}`;
  const lastSavedContentSigRef = useRef(sessionContentSig);

  useEffect(() => {
    if (!sessionRestoredRef.current) return;
    const isContentChanged = lastSavedContentSigRef.current !== sessionContentSig;
    const delayMs = isContentChanged ? 400 : 2500;
    const timer = window.setTimeout(() => {
      lastSavedContentSigRef.current = sessionContentSig;
      void SessionStore.saveSession(buildSessionSnapshot());
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [sessionContentSig, tabs, activeTabId, splitMode, buildSessionSnapshot]);

  // ブラウザ終了・タブ非表示・リロード直前に即時フラッシュ保存
  useEffect(() => {
    const flushNow = () => {
      if (!sessionRestoredRef.current) return;
      void SessionStore.saveSession(buildSessionSnapshot());
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushNow();
      }
    };
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [buildSessionSnapshot]);

  // 自動保存タイマー (共通設定連動・TTL/上限付き)
  useEffect(() => {
    if (!commonSettings.file.autoSave || commonSettings.file.autoSaveIntervalMinutes <= 0) return;
    const interval = commonSettings.file.autoSaveIntervalMinutes * 60 * 1000;
    const timer = setInterval(() => {
      tabsRef.current.forEach((tab) => {
        if (tab.isModified) {
          PlatformService.saveAutoSave(tab.title, tab.buffer.getText());
        }
      });
    }, interval);
    return () => clearInterval(timer);
  }, [commonSettings.file.autoSave, commonSettings.file.autoSaveIntervalMinutes]);

  const handleRecoverAutoSave = (items: AutoSaveItem[]) => {
    const recoveredTabs: TabDoc[] = items.map((item, idx) => {
      const newId = `tab-recovered-${Date.now()}-${idx}`;
      const detectedTypeId = detectTypeFromFilename(item.title, item.text);
      return {
        id: newId,
        title: item.title,
        buffer: new TextBuffer(item.text, 'CRLF'),
        encoding: 'UTF-8',
        lineEnding: 'CRLF',
        isModified: true,
        cursor: { line: 0, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        undoManager: new UndoManager(),
        typeSettingId: detectedTypeId,
      };
    });

    setTabs((prev) => {
      if (prev.length === 1 && prev[0].title.startsWith('(無題)') && !prev[0].isModified && prev[0].buffer.getText().length === 0) {
        return recoveredTabs;
      }
      return [...prev, ...recoveredTabs];
    });

    if (recoveredTabs.length > 0) {
      setActiveTabId(recoveredTabs[0].id);
      setActiveTypeId(recoveredTabs[0].typeSettingId || 'type-text');
    }

    items.forEach((it) => {
      PlatformService.removeAutoSave(it.key);
    });
    setIsRecoveryOpen(false);
    restoreEditorFocus();
  };

  const handleDiscardAutoSave = () => {
    recoveryItems.forEach((it) => {
      PlatformService.removeAutoSave(it.key);
    });
    setIsRecoveryOpen(false);
    restoreEditorFocus();
  };

  // 共通設定のデフォルト新規文字コード・改行コード解決
  const getDefaultNewDocEncoding = (): CharacterEncoding => {
    const base = commonSettings.file.defaultEncoding;
    if (base === 'UTF-8' && commonSettings.file.defaultBom) return 'UTF-8-BOM';
    return base;
  };
  const getDefaultNewDocLineEnding = (): LineEnding => commonSettings.file.defaultLineEnding || 'CRLF';

  // タイプ別設定のデフォルト文字コード・改行コード解決（未設定時は共通設定へフォールバック）
  const resolveTypeDefaultEncoding = (typeItem?: TypeSettingItem): CharacterEncoding => {
    if (!typeItem || typeItem.defaultCodetype === undefined) return getDefaultNewDocEncoding();
    switch (typeItem.defaultCodetype) {
      case 0: return 'Shift_JIS';
      case 1: return 'ISO-2022-JP';
      case 2: return 'EUC-JP';
      case 3: return 'UTF-16LE';
      case 4: return typeItem.defaultBom ? 'UTF-8-BOM' : 'UTF-8';
      case 5: return 'UTF-16BE';
      default: return getDefaultNewDocEncoding();
    }
  };
  const resolveTypeDefaultLineEnding = (typeItem?: TypeSettingItem): LineEnding => {
    if (!typeItem || typeItem.defaultEoltype === undefined) return getDefaultNewDocLineEnding();
    switch (typeItem.defaultEoltype) {
      case 1: return 'CRLF';
      case 2: return 'CR';
      case 3: return 'LF';
      default: return getDefaultNewDocLineEnding();
    }
  };

  // 新規作成
  const handleNew = () => {
    const newId = `tab-${Date.now()}`;
    const newTitle = `(無題)${tabs.length + 1}`;
    const defEncoding = getDefaultNewDocEncoding();
    const defEol = getDefaultNewDocLineEnding();
    const newDoc: TabDoc = {
      id: newId,
      title: newTitle,
      buffer: new TextBuffer('', defEol),
      encoding: defEncoding,
      lineEnding: defEol,
      isModified: false,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      undoManager: new UndoManager(),
      typeSettingId: 'type-text',
    };
    setTabs((prev) => [...prev, newDoc]);
    setActiveTabId(newId);
    setActiveTypeId('type-text');
    addRecentFile(newTitle);
  };

  // タイプ別新規作成
  const handleNewWithType = (syntax: string) => {
    const extMap: Record<string, string> = {
      'C/C++': '.cpp',
      'HTML': '.html',
      'JavaScript/TypeScript': '.ts',
      'Python': '.py',
      'SQL': '.sql',
      'Java': '.java',
      'C#': '.cs',
      'PHP': '.php',
      'CSS': '.css',
      'JSON': '.json',
      'Markdown': '.md',
      'Go': '.go',
      'Rust': '.rs',
      'Ruby': '.rb',
      'Shell': '.sh',
      'PowerShell': '.ps1',
      'Batch': '.bat',
      'INI': '.ini',
    };
    const ext = extMap[syntax] || '.txt';
    const newId = `tab-${Date.now()}`;
    const newTitle = `(無題)${tabs.length + 1}${ext}`;
    const detectedTypeId = detectTypeFromFilename(newTitle);
    const detectedType = typeSettingsList.find((t) => t.id === detectedTypeId);
    const defEncoding = resolveTypeDefaultEncoding(detectedType);
    const defEol = resolveTypeDefaultLineEnding(detectedType);
    const newDoc: TabDoc = {
      id: newId,
      title: newTitle,
      buffer: new TextBuffer('', defEol),
      encoding: defEncoding,
      lineEnding: defEol,
      isModified: false,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      undoManager: new UndoManager(100, ''),
      typeSettingId: detectedTypeId,
    };
    setTabs((prev) => [...prev, newDoc]);
    setActiveTabId(newId);
    setActiveTypeId(detectedTypeId);
    addRecentFile(newTitle);
  };

  // 単一タブの保存 (上書き / 名前を付けて保存・文字コード/BOM/改行コード指定対応)
  const saveDocument = async (
    doc: TabDoc,
    saveAs: boolean = false,
    overrides?: { fileName?: string; encoding?: CharacterEncoding; lineEnding?: LineEnding; bom?: boolean }
  ): Promise<boolean> => {
    try {
      const targetEncoding: CharacterEncoding = overrides?.encoding ?? doc.encoding;
      const targetLineEnding: LineEnding = overrides?.lineEnding ?? doc.lineEnding;
      const targetTitle: string = overrides?.fileName?.trim() || doc.title;

      // 改行コード変更が指定された場合は Undo 履歴を記録した上でバッファ内改行コードも変換
      if (overrides?.lineEnding && overrides.lineEnding !== doc.lineEnding) {
        doc.undoManager.pushState({
          text: doc.buffer.getText(),
          cursor: { ...doc.cursor },
          selection: doc.selection ? { ...doc.selection } : null,
        });
        doc.buffer.convertAllLineEndings(targetLineEnding);
      }

      const text = doc.buffer.getText(targetLineEnding);
      const encoded = CharEncoding.encode(
        text,
        targetEncoding,
        overrides?.bom !== undefined ? { bom: overrides.bom } : undefined
      );

      let handle = doc.fileHandle;
      if (saveAs || !handle) {
        if ('showSaveFilePicker' in window) {
          try {
            handle = await (window as any).showSaveFilePicker({
              suggestedName: targetTitle,
              types: [
                {
                  description: 'テキストファイル (*.txt;*.c;*.cpp;*.js;*.py;*.*)',
                  accept: { 'text/*': ['.txt', '.c', '.cpp', '.h', '.js', '.ts', '.py', '.html', '.md', '.log', '.ini', '.mac'] },
                },
              ],
            });
          } catch (pickerErr: any) {
            if (pickerErr.name === 'AbortError') return false;
            throw pickerErr;
          }
        } else {
          const blob = new Blob([encoded as any], { type: 'text/plain' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = targetTitle;
          a.click();
          if (commonSettings.backup.createBackup) {
            PlatformService.saveBackup(
              targetTitle,
              text,
              commonSettings.backup.backupType,
              commonSettings.backup.backupExtension,
              commonSettings.backup.backupFolder,
              commonSettings.backup.maxGenerations
            );
          }
          URL.revokeObjectURL(url);
          doc.buffer.clearModifiedStatus();
          doc.undoManager.setCleanText(text);
          PlatformService.removeAutoSave(doc.title);
          if (doc.title !== targetTitle) {
            PlatformService.removeAutoSave(targetTitle);
          }
          const nextTypeId =
            targetTitle !== doc.title ? detectTypeFromFilename(targetTitle, text) : doc.typeSettingId;
          setTabs((prev) =>
            prev.map((t) =>
              t.id === doc.id
                ? {
                    ...t,
                    title: targetTitle,
                    encoding: targetEncoding,
                    lineEnding: targetLineEnding,
                    typeSettingId: nextTypeId,
                    isModified: false,
                    rawBytes: encoded,
                  }
                : t
            )
          );
          addRecentFile(targetTitle);
          return true;
        }
      }

      if (handle) {
        const writable = await handle.createWritable();
        await writable.write(encoded);
        await writable.close();
        const file = await handle.getFile();
        if (commonSettings.backup.createBackup) {
          PlatformService.saveBackup(
            file.name,
            text,
            commonSettings.backup.backupType,
            commonSettings.backup.backupExtension,
            commonSettings.backup.backupFolder,
            commonSettings.backup.maxGenerations
          );
        }
        doc.buffer.clearModifiedStatus();
        doc.undoManager.setCleanText(text);
        PlatformService.removeAutoSave(doc.title);
        if (doc.title !== file.name) {
          PlatformService.removeAutoSave(file.name);
        }
        const nextTypeId =
          file.name !== doc.title ? detectTypeFromFilename(file.name, text) : doc.typeSettingId;
        setTabs((prev) =>
          prev.map((t) =>
            t.id === doc.id
              ? {
                  ...t,
                  title: file.name,
                  encoding: targetEncoding,
                  lineEnding: targetLineEnding,
                  typeSettingId: nextTypeId,
                  fileHandle: handle,
                  isModified: false,
                  rawBytes: encoded,
                }
              : t
          )
        );
        addRecentFile(file.name, handle);
        void FileHandleStore.saveTabHandle(doc.id, handle);
        return true;
      }
      return false;
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error(err);
        alert(`「${doc.title}」の保存に失敗しました。\n\n詳細: ${err.message || err}`);
      }
      return false;
    }
  };

  // すべて上書き保存
  const handleSaveAll = async () => {
    for (const tab of tabs) {
      if (tab.isModified) {
        await saveDocument(tab, false);
      }
    }
  };

  // 行インデント (字下げ)
  const handleIndent = useCallback(() => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    pushUndoState();
    if (isRecordingMacro) macroRecorderRef.current.record('S_IndentTab(0);');
    const sel = currentDoc.selection;
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    const tabStr = activeTypeSetting.insertSpacesForTab ? ' '.repeat(tabSize) : '\t';
    if (sel) {
      const isRev =
        sel.start.line > sel.end.line ||
        (sel.start.line === sel.end.line && sel.start.column > sel.end.column);
      const normStart = isRev ? sel.end : sel.start;
      const normEnd = isRev ? sel.start : sel.end;
      const sLine = normStart.line;
      const eLine = normEnd.column === 0 && normEnd.line > sLine ? normEnd.line - 1 : normEnd.line;
      for (let i = sLine; i <= eLine; i++) {
        currentDoc.buffer.insert({ line: i, column: 0 }, tabStr);
      }
    } else {
      currentDoc.buffer.insert({ line: currentDoc.cursor.line, column: 0 }, tabStr);
    }
    updateCurrentDoc((d) => ({ ...d, isModified: true }));
  }, [currentDoc, activeTypeSetting, pushUndoState, updateCurrentDoc, isRecordingMacro, showStatusNotification]);

  // 行逆インデント (字上げ)
  const handleUnindent = useCallback(() => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const sel = currentDoc.selection;
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    let sLine = currentDoc.cursor.line;
    let eLine = currentDoc.cursor.line;
    if (sel) {
      const isRev =
        sel.start.line > sel.end.line ||
        (sel.start.line === sel.end.line && sel.start.column > sel.end.column);
      const normStart = isRev ? sel.end : sel.start;
      const normEnd = isRev ? sel.start : sel.end;
      sLine = normStart.line;
      eLine = normEnd.column === 0 && normEnd.line > sLine ? normEnd.line - 1 : normEnd.line;
    }
    const removals: Array<{ line: number; count: number }> = [];
    for (let i = sLine; i <= eLine; i++) {
      const line = currentDoc.buffer.getLine(i);
      if (line.startsWith('\t')) {
        removals.push({ line: i, count: 1 });
      } else {
        const leadingSpaces = line.match(/^ +/)?.[0].length || 0;
        const toRemove = Math.min(tabSize, leadingSpaces);
        if (toRemove > 0) removals.push({ line: i, count: toRemove });
      }
    }
    if (removals.length === 0) return;

    pushUndoState();
    if (isRecordingMacro) macroRecorderRef.current.record('S_UnindentTab(0);');
    for (const r of removals) {
      currentDoc.buffer.deleteRange({ start: { line: r.line, column: 0 }, end: { line: r.line, column: r.count }, isBoxSelect: false });
    }
    updateCurrentDoc((d) => ({ ...d, isModified: true }));
  }, [currentDoc, activeTypeSetting, pushUndoState, updateCurrentDoc, isRecordingMacro, showStatusNotification]);

  // 同名 C/C++ ソース/ヘッダーを開く (Shift+Ctrl+C)
  const handleToggleHeaderSource = useCallback(() => {
    const curTitle = currentDoc.title;
    let targetExt = '';
    let baseName = '';
    if (curTitle.endsWith('.cpp')) {
      baseName = curTitle.slice(0, -4);
      targetExt = '.h';
    } else if (curTitle.endsWith('.c')) {
      baseName = curTitle.slice(0, -2);
      targetExt = '.h';
    } else if (curTitle.endsWith('.h')) {
      baseName = curTitle.slice(0, -2);
      targetExt = '.cpp';
    } else if (curTitle.endsWith('.hpp')) {
      baseName = curTitle.slice(0, -4);
      targetExt = '.cpp';
    } else {
      alert('現在のファイルは C/C++ ソースまたはヘッダーではありません。');
      return;
    }
    const targetTitle = baseName + targetExt;
    const existing = tabs.find((t) => t.title.toLowerCase() === targetTitle.toLowerCase());
    if (existing) {
      setActiveTabId(existing.id);
      setActiveTypeId(existing.typeSettingId || detectTypeFromFilename(existing.title, existing.buffer.getText()));
    } else {
      const newId = `tab-${Date.now()}`;
      const newDoc: TabDoc = {
        id: newId,
        title: targetTitle,
        buffer: new TextBuffer(`// ${targetTitle}\n#pragma once\n\n`, 'CRLF'),
        encoding: 'UTF-8',
        lineEnding: 'CRLF',
        isModified: true,
        cursor: { line: 3, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        undoManager: new UndoManager(),
        typeSettingId: 'type-cpp',
      };
      setTabs((prev) => [...prev, newDoc]);
      setActiveTabId(newId);
      setActiveTypeId('type-cpp');
    }
  }, [currentDoc, tabs, setActiveTabId, setActiveTypeId, detectTypeFromFilename]);

  // ファイルを開く
  const handleOpen = useCallback(async () => {
    try {
      if ('showOpenFilePicker' in window) {
        const [fileHandle] = await (window as any).showOpenFilePicker({
          types: [
            {
              description: 'テキストファイル (*.txt;*.c;*.cpp;*.js;*.py;*.*)',
              accept: { 'text/*': ['.txt', '.c', '.cpp', '.h', '.js', '.ts', '.py', '.html', '.md', '.log', '.ini', '.mac'] },
            },
          ],
        });
        const file = await fileHandle.getFile();
        if (!confirmEditorFileSize(file)) return;
        const arrayBuf = await file.arrayBuffer();
        const rawBytes = new Uint8Array(arrayBuf);
        if (CharEncoding.checkHasNullBytes(rawBytes)) {
          if (!confirm(`ファイル「${file.name}」の中に NULL(0x00) 文字が含まれています。\nバイナリファイル、または異なる文字コードの可能性がありますが、開きますか？`)) {
            return;
          }
        }
        const decoded = CharEncoding.decode(rawBytes);

        const newId = `tab-${Date.now()}`;
        const detectedTypeId = detectTypeFromFilename(file.name, decoded.text);
        const newDoc: TabDoc = {
          id: newId,
          title: file.name,
          buffer: new TextBuffer(decoded.text, decoded.lineEnding),
          encoding: decoded.encoding,
          lineEnding: decoded.lineEnding,
          isModified: false,
          fileHandle,
          rawBytes,
          cursor: { line: 0, column: 0 },
          selection: null,
          bookmarkManager: new BookmarkManager(),
          undoManager: new UndoManager(100, decoded.text),
          typeSettingId: detectedTypeId,
        };
        addOrReplaceTab(newDoc);
        addRecentFile(file.name, fileHandle);
      } else {
        const input = document.createElement('input');
        input.type = 'file';
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file) return;
          if (!confirmEditorFileSize(file)) return;
          const arrayBuf = await file.arrayBuffer();
          const rawBytes = new Uint8Array(arrayBuf);
          if (CharEncoding.checkHasNullBytes(rawBytes)) {
            if (!confirm(`ファイル「${file.name}」の中に NULL(0x00) 文字が含まれています。\nバイナリファイル、または異なる文字コードの可能性がありますが、開きますか？`)) {
              return;
            }
          }
          const decoded = CharEncoding.decode(rawBytes);
          const newId = `tab-${Date.now()}`;
          const detectedTypeId = detectTypeFromFilename(file.name, decoded.text);
          const newDoc: TabDoc = {
            id: newId,
            title: file.name,
            buffer: new TextBuffer(decoded.text, decoded.lineEnding),
            encoding: decoded.encoding,
            lineEnding: decoded.lineEnding,
            isModified: false,
            rawBytes,
            cursor: { line: 0, column: 0 },
            selection: null,
            bookmarkManager: new BookmarkManager(),
            undoManager: new UndoManager(100, decoded.text),
            typeSettingId: detectedTypeId,
          };
          addOrReplaceTab(newDoc);
          addRecentFile(file.name);
        };
        input.click();
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') console.error(err);
    }
  }, [detectTypeFromFilename, addRecentFile, addOrReplaceTab]);

  // 開き直す (指定文字コードで再デコード) - P1-2是正
  const handleReopenWithEncoding = useCallback((enc: CharacterEncoding) => {
    if (currentDoc.isModified) {
      if (!confirm(`「${currentDoc.title}」の変更を破棄して、${CharEncoding.getEncodingLabel(enc)} で開き直しますか？`)) {
        return;
      }
    }
    if (currentDoc.rawBytes) {
      const decoded = CharEncoding.decodeWithEncoding(currentDoc.rawBytes, enc);
      currentDoc.buffer.setText(decoded.text);
      currentDoc.buffer.clearModifiedStatus();
      currentDoc.undoManager.setCleanText(decoded.text);
      updateCurrentDoc((d) => ({
        ...d,
        encoding: enc,
        lineEnding: decoded.lineEnding,
        cursor: { line: 0, column: 0 },
        selection: null,
        isModified: false,
      }));
    } else {
      updateCurrentDoc((d) => ({ ...d, encoding: enc }));
    }
  }, [currentDoc, updateCurrentDoc]);

  // 最近使ったファイル履歴から開く (IndexedDB ファイルハンドル対応 - P1-1 & P2-3是正)
  const openRecentFileByName = useCallback(async (name: string) => {
    const existing = tabs.find((t) => t.title === name);
    if (existing) {
      setActiveTabId(existing.id);
      return;
    }

    const handle = await FileHandleStore.getHandle(name);
    if (handle) {
      try {
        let perm = await handle.queryPermission({ mode: 'read' });
        if (perm !== 'granted') {
          perm = await handle.requestPermission({ mode: 'read' });
        }
        if (perm === 'granted') {
          const file = await handle.getFile();
          if (!confirmEditorFileSize(file)) return;
          const arrayBuf = await file.arrayBuffer();
          const rawBytes = new Uint8Array(arrayBuf);
          if (CharEncoding.checkHasNullBytes(rawBytes)) {
            if (!confirm(`ファイル「${file.name}」の中に NULL(0x00) 文字が含まれています。\nバイナリファイル、または異なる文字コードの可能性がありますが、開きますか？`)) {
              return;
            }
          }
          const decoded = CharEncoding.decode(rawBytes);

          const newId = `tab-${Date.now()}`;
          const detectedTypeId = detectTypeFromFilename(file.name, decoded.text);
          const newDoc: TabDoc = {
            id: newId,
            title: file.name,
            buffer: new TextBuffer(decoded.text, decoded.lineEnding),
            encoding: decoded.encoding,
            lineEnding: decoded.lineEnding,
            isModified: false,
            fileHandle: handle,
            rawBytes,
            cursor: { line: 0, column: 0 },
            selection: null,
            bookmarkManager: new BookmarkManager(),
            undoManager: new UndoManager(100, decoded.text),
            typeSettingId: detectedTypeId,
          };
          addOrReplaceTab(newDoc);
          addRecentFile(file.name, handle);
          return;
        }
      } catch (err) {
        console.warn('Failed to open file via stored handle, fallback to handleOpen:', err);
      }
    }

    handleOpen();
  }, [tabs, detectTypeFromFilename, addRecentFile, handleOpen, addOrReplaceTab]);

  // 上書き保存 / 名前を付けて保存
  const handleSave = async (saveAs: boolean = false) => {
    if (saveAs) {
      setIsSaveAsOpen(true);
      return true;
    }
    return await saveDocument(currentDoc, false);
  };

  // 名前を付けて保存ダイアログ確定ハンドラ
  const handleConfirmSaveAs = async (params: SaveAsParams) => {
    setIsSaveAsOpen(false);
    await saveDocument(currentDoc, true, {
      fileName: params.fileName,
      encoding: params.encoding,
      lineEnding: params.lineEnding === 'keep' ? undefined : params.lineEnding,
      bom: params.bom,
    });
    restoreEditorFocus();
  };

  // タブ強制即時クローズ (自動保存データ & タブ固有ハンドルクリーンアップ & 無題命名統一)
  const closeTabDirect = (id: string) => {
    const target = tabs.find((t) => t.id === id);
    if (target) {
      PlatformService.removeAutoSave(target.title);
    }
    void FileHandleStore.removeTabHandle(id);

    if (tabs.length === 1) {
      const defEncoding = getDefaultNewDocEncoding();
      const defEol = getDefaultNewDocLineEnding();
      const freshId = `tab-${Date.now()}`;
      setTabs([
        {
          id: freshId,
          title: '(無題)1',
          buffer: new TextBuffer('', defEol),
          encoding: defEncoding,
          lineEnding: defEol,
          isModified: false,
          cursor: { line: 0, column: 0 },
          selection: null,
          bookmarkManager: new BookmarkManager(),
          undoManager: new UndoManager(100, ''),
          typeSettingId: 'type-text',
        },
      ]);
      setActiveTabId(freshId);
      setActiveTypeId('type-text');
      return;
    }

    const filtered = tabs.filter((t) => t.id !== id);
    setTabs(filtered);
    if (activeTabId === id) {
      setActiveTabId(filtered[0].id);
    }
  };

  // タブ閉じる (Win32 3択ダイアログ対応・閉鎖後コールバック対応)
  const handleCloseTab = (id: string, force: boolean = false, afterClose?: () => void) => {
    const target = tabs.find((t) => t.id === id);
    if (!target) return;

    if (target.isModified && !force) {
      setSaveConfirmState({
        tabId: id,
        title: target.title,
        onYes: async () => {
          setSaveConfirmState(null);
          const saved = await saveDocument(target, false);
          if (saved) {
            closeTabDirect(id);
            afterClose?.();
          }
        },
        onNo: () => {
          setSaveConfirmState(null);
          closeTabDirect(id);
          afterClose?.();
        },
        onCancel: () => {
          setSaveConfirmState(null);
          restoreEditorFocus();
        },
      });
      return;
    }

    closeTabDirect(id);
    afterClose?.();
  };

  // 編集の全終了 (Shift+Alt+F4) - P0-3是正
  const handleCloseAllTabs = async () => {
    const dirtyTabs = tabs.filter((t) => t.isModified);
    if (dirtyTabs.length > 0) {
      for (const tab of dirtyTabs) {
        setActiveTabId(tab.id);
        const choice = await new Promise<'yes' | 'no' | 'cancel'>((resolve) => {
          setSaveConfirmState({
            tabId: tab.id,
            title: tab.title,
            onYes: () => resolve('yes'),
            onNo: () => resolve('no'),
            onCancel: () => resolve('cancel'),
          });
        });
        setSaveConfirmState(null);

        if (choice === 'cancel') {
          restoreEditorFocus();
          return;
        }
        if (choice === 'yes') {
          const saved = await saveDocument(tab, false);
          if (!saved) {
            restoreEditorFocus();
            return;
          }
        }
      }
    }

    tabs.forEach((t) => {
      PlatformService.removeAutoSave(t.title);
      void FileHandleStore.removeTabHandle(t.id);
    });

    const newTabId = `tab-${Date.now()}`;
    const defEncoding = getDefaultNewDocEncoding();
    const defEol = getDefaultNewDocLineEnding();
    setTabs([
      {
        id: newTabId,
        title: '(無題)1',
        buffer: new TextBuffer('', defEol),
        encoding: defEncoding,
        lineEnding: defEol,
        isModified: false,
        cursor: { line: 0, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        undoManager: new UndoManager(100, ''),
        typeSettingId: 'type-text',
      },
    ]);
    setActiveTabId(newTabId);
    setActiveTypeId('type-text');
    restoreEditorFocus();
  };

  // 他のタブをすべて閉じる (Win32 3択保存確認対応)
  const handleCloseOtherTabs = async (keepId: string) => {
    const targets = tabs.filter((t) => t.id !== keepId);
    if (targets.length === 0) return;

    const dirtyTabs = targets.filter((t) => t.isModified);
    if (dirtyTabs.length > 0) {
      for (const tab of dirtyTabs) {
        setActiveTabId(tab.id);
        const choice = await new Promise<'yes' | 'no' | 'cancel'>((resolve) => {
          setSaveConfirmState({
            tabId: tab.id,
            title: tab.title,
            onYes: () => resolve('yes'),
            onNo: () => resolve('no'),
            onCancel: () => resolve('cancel'),
          });
        });
        setSaveConfirmState(null);

        if (choice === 'cancel') {
          restoreEditorFocus();
          return;
        }
        if (choice === 'yes') {
          const saved = await saveDocument(tab, false);
          if (!saved) {
            restoreEditorFocus();
            return;
          }
        }
      }
    }

    targets.forEach((t) => {
      PlatformService.removeAutoSave(t.title);
      void FileHandleStore.removeTabHandle(t.id);
    });

    setTabs((prev) => prev.filter((t) => t.id === keepId));
    setActiveTabId(keepId);
    const kept = tabs.find((t) => t.id === keepId);
    if (kept) {
      setActiveTypeId(kept.typeSettingId || detectTypeFromFilename(kept.title, kept.buffer.getText()));
    }
    restoreEditorFocus();
  };

  // タブ並び替え (Drag and Drop)
  const handleReorderTabs = (fromIdx: number, toIdx: number) => {
    setTabs((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  // 検索マークの切替え (Ctrl+F3 - 選択文字列またはカーソル位置の単語を自動抽出)
  const handleToggleSearchMark = useCallback(() => {
    if (searchHighlight) {
      setSearchHighlight(null);
      return;
    }
    let query = '';
    if (currentDoc.selection) {
      query = currentDoc.buffer.getTextInRange(currentDoc.selection);
    }
    if (!query) {
      const lineText = currentDoc.buffer.getLine(currentDoc.cursor.line) || '';
      const col = currentDoc.cursor.column;
      const wordRegex = /[a-zA-Z0-9_\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]+/g;
      let match: RegExpExecArray | null;
      while ((match = wordRegex.exec(lineText)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        if (col >= start && col <= end) {
          query = match[0];
          break;
        }
      }
    }
    if (!query && incSearchQuery) {
      query = incSearchQuery;
    }
    if (query) {
      setSearchHighlight({ query, isRegex: false, matchCase: false });
    }
  }, [currentDoc, searchHighlight, incSearchQuery]);

  const encodeSearchMacroFlags = (opts: SearchOptions): number => {
    let flags = 0;
    if (opts.matchWholeWord) flags |= 0x01;
    if (opts.matchCase) flags |= 0x02;
    if (opts.isRegex) flags |= 0x04;
    if (opts.notifyNotFound !== false) flags |= 0x08;
    if (opts.wrapAround !== false) flags |= 0x20;
    return flags;
  };

  // 検索処理 (サクラエディタ標準 F3/Shift+F3 対応)
  const handleFindNext = (options?: SearchOptions, quiet: boolean = false) => {
    const opts = options || (searchHighlight ? { ...searchHighlight, matchWholeWord: false } : null);
    if (!opts || !opts.query) {
      if (!quiet) {
        setIsReplaceMode(false);
        setIsSearchOpen(true);
      }
      return;
    }
    if (isRecordingMacro && !quiet) {
      macroRecorderRef.current.record(
        `S_SearchNext(${formatSakuraMacroString(opts.query)}, ${encodeSearchMacroFlags(opts)});`
      );
    }
    if (!searchOriginPos) {
      setSearchOriginPos(currentDoc.cursor);
    }
    setSearchHighlight({
      query: opts.query,
      isRegex: opts.isRegex,
      matchCase: opts.matchCase,
    });
    const match = SearchEngine.findNext(currentDoc.buffer, opts, currentDoc.cursor);
    if (match) {
      const endLine = match.endLine ?? match.line;
      const newPos = { line: endLine, column: match.endCol };
      updateCurrentDoc((d) => ({
        ...d,
        cursor: newPos,
        selection: {
          start: { line: match.line, column: match.startCol },
          end: newPos,
          isBoxSelect: false,
        },
      }));
      if (match.wrapped) {
        showStatusNotification('※先頭から循環検索しました');
      }
    } else if (!quiet && opts.notifyNotFound !== false) {
      alert(`「${opts.query}」は見つかりませんでした。`);
    }
  };

  const handleFindPrevious = (options?: SearchOptions, quiet: boolean = false) => {
    const opts = options || (searchHighlight ? { ...searchHighlight, matchWholeWord: false } : null);
    if (!opts || !opts.query) {
      if (!quiet) {
        setIsReplaceMode(false);
        setIsSearchOpen(true);
      }
      return;
    }
    if (isRecordingMacro && !quiet) {
      macroRecorderRef.current.record(
        `S_SearchPrev(${formatSakuraMacroString(opts.query)}, ${encodeSearchMacroFlags(opts)});`
      );
    }
    if (!searchOriginPos) {
      setSearchOriginPos(currentDoc.cursor);
    }
    setSearchHighlight({
      query: opts.query,
      isRegex: opts.isRegex,
      matchCase: opts.matchCase,
    });
    let searchFrom = currentDoc.cursor;
    if (currentDoc.selection) {
      const s = currentDoc.selection.start;
      const e = currentDoc.selection.end;
      const isStartBefore = s.line < e.line || (s.line === e.line && s.column < e.column);
      searchFrom = isStartBefore ? s : e;
    }
    const match = SearchEngine.findPrevious(currentDoc.buffer, opts, searchFrom);
    if (match) {
      const endLine = match.endLine ?? match.line;
      const newPos = { line: endLine, column: match.endCol };
      updateCurrentDoc((d) => ({
        ...d,
        cursor: newPos,
        selection: {
          start: { line: match.line, column: match.startCol },
          end: newPos,
          isBoxSelect: false,
        },
      }));
      if (match.wrapped) {
        showStatusNotification('※末尾から循環検索しました');
      }
    } else if (!quiet && opts.notifyNotFound !== false) {
      alert(`「${opts.query}」は見つかりませんでした。`);
    }
  };

  // インクリメンタルサーチ処理 (Ctrl+I)
  const handleIncSearchChange = (q: string) => {
    setIncSearchQuery(q);
    if (!q) {
      setSearchHighlight(null);
    } else {
      setSearchHighlight({
        query: q,
        isRegex: incSearchIsRegex,
        matchCase: incSearchMatchCase,
      });
      handleFindNext(
        {
          query: q,
          isRegex: incSearchIsRegex,
          matchCase: incSearchMatchCase,
          matchWholeWord: false,
        },
        true
      );
    }
  };

  const handleIncSearchNext = () => {
    if (incSearchQuery) {
      handleFindNext({
        query: incSearchQuery,
        isRegex: incSearchIsRegex,
        matchCase: incSearchMatchCase,
        matchWholeWord: false,
      });
    }
  };

  const handleIncSearchPrev = () => {
    if (incSearchQuery) {
      handleFindPrevious({
        query: incSearchQuery,
        isRegex: incSearchIsRegex,
        matchCase: incSearchMatchCase,
        matchWholeWord: false,
      });
    }
  };

  const incSearchMatchCount = useMemo(() => {
    if (!incSearchQuery) return 0;
    try {
      return SearchEngine.countMatches(currentDoc.buffer.getText(), {
        query: incSearchQuery,
        isRegex: incSearchIsRegex,
        matchCase: incSearchMatchCase,
        matchWholeWord: false,
      });
    } catch {
      return 0;
    }
  }, [currentDoc.buffer, incSearchQuery, incSearchMatchCase, incSearchIsRegex]);

  const handleReplace = (
    options: SearchOptions,
    replaceText: string,
    extra?: ReplaceExtraOptions
  ) => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため置換できません');
      return;
    }
    const target = extra?.replaceTarget ?? 'selected';
    if (isRecordingMacro) {
      macroRecorderRef.current.record(
        `S_Replace(${formatSakuraMacroString(options.query)}, ${formatSakuraMacroString(replaceText)}, ${encodeSearchMacroFlags(options)});`
      );
    }

    const testRegex = SearchEngine.buildRegex(options);
    const unescapeReplace = (raw: string) =>
      options.isRegex
        ? raw.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '\r')
        : raw;

    const applyToSelection = (sel: SelectionRange): boolean => {
      if (!testRegex) return false;
      const selText = currentDoc.buffer.getTextInRange(sel);
      const m = selText.match(testRegex);
      if (!m || m[0] !== selText) return false;

      pushUndoState();
      if (target === 'delete') {
        const sLine = Math.min(sel.start.line, sel.end.line);
        const eLine = Math.max(sel.start.line, sel.end.line);
        const indices: number[] = [];
        for (let l = sLine; l <= eLine; l++) indices.push(l);
        currentDoc.buffer.deleteLines(indices);
        const nextLine = Math.min(sLine, Math.max(0, currentDoc.buffer.getLineCount() - 1));
        updateCurrentDoc((d) => ({
          ...d,
          isModified: true,
          selection: null,
          cursor: { line: nextLine, column: 0 },
        }));
        return true;
      }

      const rawRepl = unescapeReplace(replaceText);
      let processedReplaceText: string;
      if (target === 'head') {
        const prefix = options.isRegex ? selText.replace(testRegex, rawRepl) : rawRepl;
        processedReplaceText = prefix + selText;
      } else if (target === 'tail') {
        const suffix = options.isRegex ? selText.replace(testRegex, rawRepl) : rawRepl;
        processedReplaceText = selText + suffix;
      } else {
        processedReplaceText = options.isRegex ? selText.replace(testRegex, rawRepl) : rawRepl;
      }

      const res = currentDoc.buffer.deleteRange(sel);
      const newPos = currentDoc.buffer.insert(res.newPos, processedReplaceText);
      updateCurrentDoc((d) => ({
        ...d,
        isModified: true,
        selection: null,
        cursor: newPos,
      }));
      return true;
    };

    let replaced = false;
    if (currentDoc.selection) {
      replaced = applyToSelection(currentDoc.selection);
    }

    // 連続置換 ON かつ現在未選択（または未一致）の場合は次を検索して即座に置換する
    if (!replaced && extra?.consecutiveReplace && testRegex) {
      const nextHit = SearchEngine.findNext(currentDoc.buffer, options, currentDoc.cursor, false);
      if (nextHit) {
        applyToSelection({
          start: { line: nextHit.line, column: nextHit.startCol },
          end: { line: nextHit.endLine ?? nextHit.line, column: nextHit.endCol },
          isBoxSelect: false,
        });
      }
    }

    handleFindNext(options, false);
  };

  const handleReplaceAll = (
    options: SearchOptions,
    replaceText: string,
    extra?: ReplaceExtraOptions
  ) => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため置換できません');
      return;
    }
    const target = extra?.replaceTarget ?? 'selected';
    const scope = extra?.replaceScope ?? 'file';
    const regexRes = SearchEngine.buildRegexWithError(options, 'g');
    if (!regexRes.regex) {
      if (regexRes.error) alert(regexRes.error);
      return;
    }

    const unescapeReplace = (raw: string) =>
      options.isRegex
        ? raw.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '\r')
        : raw;

    // 選択範囲内すべて置換
    if (scope === 'selection' && currentDoc.selection) {
      const sel = currentDoc.selection;
      if (target === 'delete') {
        const sLine = Math.min(sel.start.line, sel.end.line);
        const eLine = Math.max(sel.start.line, sel.end.line);
        const matchedLines: number[] = [];
        for (let l = sLine; l <= eLine; l++) {
          regexRes.regex.lastIndex = 0;
          if (regexRes.regex.test(currentDoc.buffer.getLine(l))) {
            matchedLines.push(l);
          }
        }
        if (matchedLines.length === 0) {
          alert('選択範囲内に置換対象が見つかりませんでした。(0 行削除)');
          return;
        }
        pushUndoState();
        currentDoc.buffer.deleteLines(matchedLines);
        const nextLine = Math.min(sLine, Math.max(0, currentDoc.buffer.getLineCount() - 1));
        updateCurrentDoc((d) => ({
          ...d,
          isModified: true,
          selection: null,
          cursor: { line: nextLine, column: 0 },
        }));
        alert(`選択範囲内の ${matchedLines.length} 行を削除しました。`);
        return;
      }

      const selText = currentDoc.buffer.getTextInRange(sel);
      const lineRegex = SearchEngine.buildRegex(options, 'gm');
      if (!lineRegex) return;
      const rawRepl = unescapeReplace(replaceText);
      const effectiveRepl =
        target === 'head'
          ? options.isRegex
            ? `${rawRepl}$&`
            : rawRepl
          : target === 'tail'
          ? options.isRegex
            ? `$&${rawRepl}`
            : rawRepl
          : rawRepl;

      let count = 0;
      let replacedText: string;
      if (options.isRegex) {
        const grepRes = replaceTextForGrep(selText, options, effectiveRepl);
        count = grepRes.replacedCount;
        replacedText = grepRes.newText;
      } else {
        replacedText = selText.replace(lineRegex, (matched) => {
          count++;
          if (target === 'head') return rawRepl + matched;
          if (target === 'tail') return matched + rawRepl;
          return rawRepl;
        });
      }

      if (count === 0) {
        alert('選択範囲内に置換対象が見つかりませんでした。(0 箇所置換)');
        return;
      }
      pushUndoState();
      const delRes = currentDoc.buffer.deleteRange(sel);
      const newPos = currentDoc.buffer.insert(delRes.newPos, replacedText);
      updateCurrentDoc((d) => ({ ...d, isModified: true, selection: null, cursor: newPos }));
      alert(`選択範囲内の ${count} 箇所を置換しました。`);
      return;
    }

    // ファイル全体: 該当行削除
    if (target === 'delete') {
      const lineCount = currentDoc.buffer.getLineCount();
      const matchedLines: number[] = [];
      for (let l = 0; l < lineCount; l++) {
        regexRes.regex.lastIndex = 0;
        if (regexRes.regex.test(currentDoc.buffer.getLine(l))) {
          matchedLines.push(l);
        }
      }
      if (matchedLines.length === 0) {
        alert('削除対象が見つかりませんでした。(0 行削除)');
        return;
      }
      pushUndoState();
      currentDoc.buffer.deleteLines(matchedLines);
      updateCurrentDoc((d) => ({
        ...d,
        isModified: true,
        selection: null,
        cursor: {
          line: Math.min(d.cursor.line, Math.max(0, currentDoc.buffer.getLineCount() - 1)),
          column: 0,
        },
      }));
      alert(`${matchedLines.length} 行を削除しました。`);
      return;
    }

    // ファイル全体: 選択部分の先頭/末尾に挿入
    if (target === 'head' || target === 'tail') {
      const rawRepl = unescapeReplace(replaceText);
      const lineCount = currentDoc.buffer.getLineCount();
      let totalCount = 0;
      const updates: Array<{ line: number; text: string }> = [];
      for (let l = 0; l < lineCount; l++) {
        const lineText = currentDoc.buffer.getLine(l);
        if (options.isRegex) {
          const effRepl = target === 'head' ? `${rawRepl}$&` : `$&${rawRepl}`;
          const res = replaceTextForGrep(lineText, options, effRepl);
          if (res.replacedCount > 0) {
            totalCount += res.replacedCount;
            updates.push({ line: l, text: res.newText });
          }
        } else {
          regexRes.regex.lastIndex = 0;
          let lineHits = 0;
          const nextLine = lineText.replace(regexRes.regex, (matched) => {
            lineHits++;
            return target === 'head' ? rawRepl + matched : matched + rawRepl;
          });
          if (lineHits > 0) {
            totalCount += lineHits;
            updates.push({ line: l, text: nextLine });
          }
        }
      }
      if (totalCount === 0) {
        alert('置換対象が見つかりませんでした。(0 箇所置換)');
        return;
      }
      pushUndoState();
      for (const u of updates) {
        currentDoc.buffer.replaceLine(u.line, u.text);
      }
      updateCurrentDoc((d) => ({ ...d, isModified: true, selection: null }));
      alert(`${totalCount} 箇所を置換しました。`);
      return;
    }

    // ファイル全体: 通常のすべて置換
    const fullText = currentDoc.buffer.getText();
    const matchCount = SearchEngine.countMatches(fullText, options);
    if (matchCount === 0) {
      alert('置換対象が見つかりませんでした。(0 箇所置換)');
      return;
    }
    pushUndoState();
    if (isRecordingMacro) {
      macroRecorderRef.current.record(
        `S_ReplaceAll(${formatSakuraMacroString(options.query)}, ${formatSakuraMacroString(replaceText)}, ${encodeSearchMacroFlags(options)});`
      );
    }
    const count = SearchEngine.replaceAll(currentDoc.buffer, options, replaceText);
    updateCurrentDoc((d) => ({ ...d, isModified: true, selection: null }));
    alert(`${count} 箇所を置換しました。`);
  };

  // テキスト変換・整形ハンドラ (サクラエディタ仕様: 選択範囲優先・ビューモード保護・矩形表示桁対応)
  const applyTransform = (transformFn: (text: string) => string) => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    if (currentDoc.selection) {
      pushUndoState();
      if (
        currentDoc.selection.isBoxSelect &&
        currentDoc.selection.boxStartCol !== undefined &&
        currentDoc.selection.boxEndCol !== undefined
      ) {
        // 矩形選択範囲に対する変換（表示桁単位で正確にスライス）
        const sLine = Math.min(currentDoc.selection.start.line, currentDoc.selection.end.line);
        const eLine = Math.max(currentDoc.selection.start.line, currentDoc.selection.end.line);
        const sCol = Math.min(currentDoc.selection.boxStartCol, currentDoc.selection.boxEndCol);
        const eCol = Math.max(currentDoc.selection.boxStartCol, currentDoc.selection.boxEndCol);
        for (let l = sLine; l <= eLine; l++) {
          const lineText = currentDoc.buffer.getLine(l);
          const { startIdx, endIdx } = TextBuffer.visualColsToCharRange(lineText, sCol, eCol, tabSize);
          if (startIdx < endIdx) {
            const left = lineText.substring(0, startIdx);
            const mid = lineText.substring(startIdx, endIdx);
            const right = lineText.substring(endIdx);
            const transformed = transformFn(mid);
            currentDoc.buffer.replaceLine(l, left + transformed + right);
          }
        }
        updateCurrentDoc((d) => ({ ...d, isModified: true }));
      } else {
        // 通常のストリーム選択範囲に対する変換
        let { start, end } = currentDoc.selection;
        if (start.line > end.line || (start.line === end.line && start.column > end.column)) {
          const tmp = start;
          start = end;
          end = tmp;
        }
        const selText = currentDoc.buffer.getTextInRange(currentDoc.selection, tabSize);
        const transformed = transformFn(selText);
        currentDoc.buffer.deleteRange(currentDoc.selection);
        const newEnd = currentDoc.buffer.insert(start, transformed);
        updateCurrentDoc((d) => ({
          ...d,
          isModified: true,
          cursor: newEnd,
          selection: { start, end: newEnd, isBoxSelect: false },
        }));
      }
    } else {
      // 選択範囲なし: 全体変換 (TAB展開などの場合)
      pushUndoState();
      const fullText = currentDoc.buffer.getText();
      const newText = transformFn(fullText);
      currentDoc.buffer.setText(newText);
      updateCurrentDoc((d) => ({ ...d, isModified: true }));
    }
  };

  const applyLineTransform = (lineTransformFn: (lines: string[]) => string[]) => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    pushUndoState();
    const lineCount = currentDoc.buffer.getLineCount();
    const lines: string[] = [];
    for (let i = 0; i < lineCount; i++) {
      lines.push(currentDoc.buffer.getLine(i));
    }
    const newLines = lineTransformFn(lines);
    const lineEndingStr = currentDoc.lineEnding === 'LF' ? '\n' : currentDoc.lineEnding === 'CR' ? '\r' : '\r\n';
    currentDoc.buffer.setText(newLines.join(lineEndingStr));
    updateCurrentDoc((d) => ({ ...d, isModified: true }));
  };

  // 行の二重化 (Ctrl+D)
  const duplicateCurrentLine = () => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    pushUndoState();
    if (isRecordingMacro) macroRecorderRef.current.record('S_DuplicateLine(0);');
    const curLine = currentDoc.buffer.getLine(currentDoc.cursor.line);
    const lineEndingStr = currentDoc.lineEnding === 'LF' ? '\n' : currentDoc.lineEnding === 'CR' ? '\r' : '\r\n';
    currentDoc.buffer.insert({ line: currentDoc.cursor.line, column: curLine.length }, lineEndingStr + curLine);
    updateCurrentDoc((d) => ({
      ...d,
      isModified: true,
      cursor: { line: d.cursor.line + 1, column: d.cursor.column },
    }));
  };

  // ブックマーク行の抽出
  const extractBookmarksToNewTab = () => {
    const bmLines = currentDoc.bookmarkManager.getBookmarkedLines();
    if (bmLines.length === 0) {
      alert('ブックマークが設定されている行はありません。');
      return;
    }
    const extracted = bmLines.map((l) => currentDoc.buffer.getLine(l)).join('\r\n');
    const newId = `tab-${Date.now()}`;
    const newDoc: TabDoc = {
      id: newId,
      title: `ブックマーク抽出.txt`,
      buffer: new TextBuffer(extracted, 'CRLF'),
      encoding: 'Shift_JIS',
      lineEnding: 'CRLF',
      isModified: true,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      undoManager: new UndoManager(),
    };
    setTabs((prev) => [...prev, newDoc]);
    setActiveTabId(newId);
  };

  // ブックマーク行の反転 (Invert Bookmarks)
  const handleInvertBookmarks = () => {
    currentDoc.bookmarkManager.invert(currentDoc.buffer.getLineCount());
    updateCurrentDoc((d) => ({ ...d }));
  };

  // ブックマーク行の削除 (Delete Bookmarked Lines)
  const handleDeleteBookmarkedLines = () => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const bmLines = currentDoc.bookmarkManager.getBookmarkedLines();
    if (bmLines.length === 0) {
      alert('ブックマークが設定されている行はありません。');
      return;
    }
    pushUndoState();
    currentDoc.buffer.deleteLines(bmLines);
    currentDoc.bookmarkManager.clearAll();
    updateCurrentDoc((d) => ({
      ...d,
      isModified: true,
      cursor: { line: Math.min(d.cursor.line, d.buffer.getLineCount() - 1), column: 0 },
      selection: null,
    }));
  };

  // 文字コード変換
  const handleConvertEncoding = (targetEnc: CharacterEncoding) => {
    if (currentDoc.encoding === targetEnc) return;
    pushUndoState();
    updateCurrentDoc((d) => ({ ...d, encoding: targetEnc, isModified: true }));
  };

  // 改行コード変換
  const handleConvertLineEnding = (targetEnding: LineEnding) => {
    if (currentDoc.lineEnding === targetEnding) return;
    pushUndoState();
    currentDoc.buffer.convertAllLineEndings(targetEnding);
    updateCurrentDoc((d) => ({ ...d, lineEnding: targetEnding, isModified: true }));
  };

  // 変更を破棄して開き直す (Revert Modifications)
  const handleRevertDocument = () => {
    if (!currentDoc.isModified) return;
    if (!confirm('変更内容を破棄して開き直しますか？')) return;
    pushUndoState();
    if (currentDoc.rawBytes) {
      const decoded = CharEncoding.decodeWithEncoding(currentDoc.rawBytes, currentDoc.encoding);
      currentDoc.buffer.setText(decoded.text);
      currentDoc.undoManager.setCleanText(decoded.text);
    } else {
      currentDoc.buffer.setText('');
      currentDoc.undoManager.setCleanText('');
    }
    currentDoc.buffer.clearModifiedStatus();
    updateCurrentDoc((d) => ({
      ...d,
      isModified: false,
      selection: null,
      cursor: { line: 0, column: 0 },
    }));
  };

  // キーマクロ記録ハンドラ
  const handleRecordMacroCommand = useCallback((cmd: string) => {
    if (isRecordingMacro) {
      macroRecorderRef.current.record(cmd);
    }
  }, [isRecordingMacro]);

  // マクロの記録トグル (Ctrl+Shift+M)
  const toggleMacroRecording = useCallback(() => {
    if (isRecordingMacro) {
      const script = macroRecorderRef.current.stop();
      setIsRecordingMacro(false);
      setLastMacroScript(script);
      alert('マクロの記録を終了しました。');
    } else {
      macroRecorderRef.current.start();
      setIsRecordingMacro(true);
      alert('マクロの記録を開始しました (Ctrl+Shift+M で終了)。');
    }
  }, [isRecordingMacro]);

  // 統合マクロ実行ヘルパー (キーマクロ / 登録マクロ / マクロダイアログ共通で本家完全互換コンテキストを供給)
  const runMacroScript = useCallback(async (script: string) => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のためマクロ編集は実行できません');
      return;
    }
    let clipboardText = '';
    try {
      clipboardText = await navigator.clipboard.readText();
    } catch {
      // クリップボード読み取り未許可環境でも実行継続
    }
    try {
      pushUndoState();
      await MacroEngine.executeMacro(script, {
        buffer: currentDoc.buffer,
        cursor: currentDoc.cursor,
        selection: currentDoc.selection,
        bookmarkManager: currentDoc.bookmarkManager,
        setCursor: (pos) => updateCurrentDoc((d) => ({ ...d, cursor: pos })),
        setSelection: (sel) => updateCurrentDoc((d) => ({ ...d, selection: sel })),
        triggerChange: () => updateCurrentDoc((d) => ({ ...d, isModified: true })),
        undo: handleUndo,
        redo: handleRedo,
        fileName: currentDoc.title,
        encoding: currentDoc.encoding,
        lineEnding: currentDoc.lineEnding,
        tabSize: activeTypeSetting.wrapConfig.tabSize || 4,
        clipboardText,
        setClipboardText: (txt) => {
          navigator.clipboard.writeText(txt).catch(() => {});
        },
        onSearchMark: (query, isRegex, matchCase) => {
          setSearchHighlight({ query, isRegex, matchCase });
        },
        onClearSearchMark: () => {
          setSearchHighlight(null);
        },
        onMessage: (msg) => {
          alert(msg);
        },
      });
      setBookmarkVersion((v) => v + 1);
    } catch (err: any) {
      alert(`マクロ実行エラー: ${err.message}`);
    }
  }, [pushUndoState, currentDoc, updateCurrentDoc, handleUndo, handleRedo, activeTypeSetting, showStatusNotification]);

  // キーマクロの直接読み込み (ツール -> キーマクロの読み込み / Ctrl+Shift+L で即実行可能)
  const handleLoadKeyMacroFile = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.mac,.js,.txt';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      if (!checkConfigFileSize(file)) return;
      try {
        const buf = await file.arrayBuffer();
        const decoded = CharEncoding.decode(new Uint8Array(buf));
        setLastMacroScript(decoded.text);
        showStatusNotification(`キーマクロ「${file.name}」(${CharEncoding.getEncodingLabel(decoded.encoding)}) を読み込みました (Ctrl+Shift+L で実行)`);
      } catch {
        alert('キーマクロファイルの読み込みに失敗しました。');
      }
    };
    input.click();
  }, [showStatusNotification]);

  // 記録したマクロの実行 (Ctrl+Shift+L)
  const executeRecordedMacro = useCallback(async () => {
    if (!lastMacroScript) {
      alert('実行できるマクロがありません。');
      return;
    }
    await runMacroScript(lastMacroScript);
  }, [lastMacroScript, runMacroScript]);

  // 登録済みマクロの実行 (設定由来マクロの実行前再確認付き)
  const executeRegisteredMacro = useCallback(async (macro: MacroRegistration) => {
    const script = PlatformService.getMacroCode(macro.id);
    if (!script) {
      alert(`マクロ「${macro.name || macro.id}」のスクリプトが読み込まれていません。「設定」-「共通設定」-「マクロ」タブの「参照...」ボタンからスクリプトを取り込んでください。`);
      return;
    }

    const preview = script.length > 300 ? `${script.slice(0, 300)}\n...(以下省略)` : script;
    const confirmed = window.confirm(
      `登録マクロ「${macro.name || macro.id}」を実行しますか？\n\n` +
        `※隔離サンドボックス（ストレージ・外部通信遮断）で実行され、現在の文書にのみ作用します。\n\n` +
        `--- スクリプト先頭 ---\n${preview}`
    );
    if (!confirmed) return;

    await runMacroScript(script);
  }, [runMacroScript]);

  // sakura.ini エクスポート (現在タイプの完全な INI + 関連 .kwd エクスポート / UTF-8 BOM + CRLF)
  const handleExportIni = useCallback(() => {
    const typeIndex = typeSettingsList.findIndex((t) => t.id === activeTypeSetting.id);
    const mergedKeywordSets = commonSettings.keyword.sets.map((s) => ({ ...s }));
    try {
      const savedKwd = localStorage.getItem('sakura_keyword_sets_data');
      if (savedKwd) {
        const parsed = JSON.parse(savedKwd) as Record<string, { matchCase?: boolean; keywords?: string[] }>;
        for (const [k, v] of Object.entries(parsed)) {
          const idx = mergedKeywordSets.findIndex((s) => s.name.trim().toLowerCase() === k.trim().toLowerCase());
          if (idx >= 0) {
            mergedKeywordSets[idx] = {
              ...mergedKeywordSets[idx],
              caseSensitive: v.matchCase ?? mergedKeywordSets[idx].caseSensitive,
              keywords: Array.isArray(v.keywords) ? v.keywords : mergedKeywordSets[idx].keywords,
            };
          } else if (Array.isArray(v.keywords)) {
            mergedKeywordSets.push({
              id: mergedKeywordSets.length + 1,
              name: k,
              caseSensitive: v.matchCase ?? true,
              keywords: v.keywords,
            });
          }
        }
      }
    } catch {
      // ignore
    }

    const iniContent = SakuraIni.exportTypeSettingToIni(activeTypeSetting, {
      typeIndex: typeIndex >= 0 ? typeIndex : undefined,
      keywordSets: mergedKeywordSets,
    });
    const blob = SakuraIni.createConfigBlob(iniContent);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = SakuraIni.sanitizeConfigFileName(activeTypeSetting.name);
    a.download = `${safeName}.ini`;
    a.click();
    URL.revokeObjectURL(url);

    // 本家サクラエディタ同様、紐付いている強調キーワードセットの .kwd も自動出力
    const linkedKwds = SakuraIni.exportLinkedKeywordFiles(activeTypeSetting, mergedKeywordSets);
    linkedKwds.forEach((kwdFile, offset) => {
      window.setTimeout(() => {
        const kwdBlob = SakuraIni.createConfigBlob(kwdFile.content);
        const kwdUrl = URL.createObjectURL(kwdBlob);
        const link = document.createElement('a');
        link.href = kwdUrl;
        link.download = kwdFile.fileName;
        link.click();
        URL.revokeObjectURL(kwdUrl);
      }, (offset + 1) * 150);
    });

    // ルールファイル (OUTLINE_FILE=12) が設定されている場合は .rule ファイルも同時出力
    const ruleFile = SakuraIni.exportOutlineRuleFile(activeTypeSetting);
    if (ruleFile) {
      window.setTimeout(() => {
        const ruleBlob = SakuraIni.createConfigBlob(ruleFile.content);
        const ruleUrl = URL.createObjectURL(ruleBlob);
        const link = document.createElement('a');
        link.href = ruleUrl;
        link.download = ruleFile.fileName;
        link.click();
        URL.revokeObjectURL(ruleUrl);
      }, (linkedKwds.length + 1) * 150);
    }
  }, [activeTypeSetting, typeSettingsList, commonSettings.keyword.sets]);

  // sakura.ini インポート (Shift_JIS/UTF-8 自動判別 + 全設定復元 & localStorage 永続化)
  const handleImportIni = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ini,.txt';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      if (!checkConfigFileSize(file)) return;
      const text = await SakuraIni.readConfigFileText(file);
      const imported = SakuraIni.parseTypeSettingFromIni(text, activeTypeSetting);
      if (!imported) {
        alert('有効なサクラエディタ設定ファイル (.ini) ではありません。');
        return;
      }
      setTypeSettingsList((prev) => {
        const next = prev.map((t) =>
          t.id === activeTypeId
            ? {
                ...imported,
                id: t.id,
              }
            : t
        );
        try {
          localStorage.setItem('sakura_type_settings', JSON.stringify(next));
        } catch {}
        return next;
      });
      alert('タイプ別設定 (.ini) を読み込みました。');
    };
    input.click();
  }, [activeTypeId, activeTypeSetting]);

  // 外部コマンド実行結果の適用
  const handleExecuteExternalTool = (output: string) => {
    if (output) {
      pushUndoState();
      currentDoc.buffer.insert(currentDoc.cursor, output);
      updateCurrentDoc((d) => ({ ...d, isModified: true }));
    }
  };

  // コマンド一覧からの全コマンド直接実行ハンドラ
  const handleExecuteCommand = (cmdId: string) => {
    switch (cmdId) {
      case 'new':
      case 'file-new': handleNew(); break;
      case 'new-win': window.open(window.location.href, '_blank'); break;
      case 'open':
      case 'file-open': handleOpen(); break;
      case 'save':
      case 'file-save': handleSave(false); break;
      case 'save-as':
      case 'file-save-as': handleSave(true); break;
      case 'save-all': handleSaveAll(); break;
      case 'save-close': {
        saveDocument(currentDoc, false).then((ok) => {
          if (ok) handleCloseTab(activeTabId, true);
        });
        break;
      }
      case 'close': handleCloseTab(activeTabId); break;
      case 'close-untitled': handleCloseTab(activeTabId, false, () => handleNew()); break;
      case 'close-open': handleCloseTab(activeTabId, false, () => { void handleOpen(); }); break;
      case 'print': window.print(); break;
      case 'print-prev': setIsPrintPreviewOpen(true); break;
      case 'print-setup': setIsPageSetupOpen(true); break;
      case 'prop': setIsPropertyOpen(true); break;
      case 'browse': handleBrowse(); break;
      case 'exit-all-edit': handleCloseAllTabs(); break;
      case 'exit-app': window.close(); break;
      case 'undo':
      case 'edit-undo': handleUndo(); break;
      case 'redo':
      case 'edit-redo': handleRedo(); break;
      case 'cut':
      case 'edit-cut': handleCut(); break;
      case 'copy':
      case 'edit-copy': handleCopy(); break;
      case 'paste':
      case 'edit-paste': handlePaste(); break;
      case 'del':
      case 'delete': handleDelete(); break;
      case 'select-all': handleSelectAll(); break;
      case 'select-word':
      case 'sel-word': handleSelectWord(); break;
      case 'select-line':
      case 'sel-line': {
        if (isRecordingMacro) macroRecorderRef.current.record('S_SelectLine(0);');
        const lineIdx = currentDoc.cursor.line;
        const len = currentDoc.buffer.getLine(lineIdx).length;
        updateCurrentDoc((d) => ({
          ...d,
          cursor: { line: lineIdx, column: len },
          selection: {
            start: { line: lineIdx, column: 0 },
            end: { line: lineIdx, column: len },
            isBoxSelect: false,
          },
        }));
        break;
      }
      case 'mv-head':
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoLineTop(0);');
        updateCurrentDoc((d) => ({ ...d, cursor: { line: d.cursor.line, column: 0 }, selection: null }));
        break;
      case 'mv-tail':
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoLineEnd(0);');
        updateCurrentDoc((d) => ({ ...d, cursor: { line: d.cursor.line, column: d.buffer.getLine(d.cursor.line).length }, selection: null }));
        break;
      case 'mv-top':
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoFileTop(0);');
        updateCurrentDoc((d) => ({ ...d, cursor: { line: 0, column: 0 }, selection: null }));
        break;
      case 'mv-bot':
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoFileEnd(0);');
        updateCurrentDoc((d) => ({ ...d, cursor: { line: d.buffer.getLineCount() - 1, column: d.buffer.getLine(d.buffer.getLineCount() - 1).length }, selection: null }));
        break;
      case 'redraw':
        if (isRecordingMacro) macroRecorderRef.current.record('S_ReDraw(0);');
        updateCurrentDoc((d) => ({ ...d }));
        showStatusNotification('再描画しました。');
        break;
      case 'reconvert': handleReconvert(); break;
      case 'copy-crlf': handleCopyCrlf(); break;
      case 'copy-wrap-nl': handleCopyWrap(); break;
      case 'box-paste': handleBoxPaste(); break;
      case 'word-complete':
        inputBridgeRef.current?.focus();
        window.dispatchEvent(new Event('sakura-trigger-word-complete'));
        break;
      case 'ins-datetime': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        pushUndoState();
        const formatStr = commonSettings.format.dateTimeFormat || 'YYYY/MM/DD HH:mm:ss';
        const d = new Date();
        const pad = (n: number) => n.toString().padStart(2, '0');
        const formattedDate = formatStr
          .replace(/YYYY/g, d.getFullYear().toString())
          .replace(/MM/g, pad(d.getMonth() + 1))
          .replace(/DD/g, pad(d.getDate()))
          .replace(/HH/g, pad(d.getHours()))
          .replace(/mm/g, pad(d.getMinutes()))
          .replace(/ss/g, pad(d.getSeconds()));
        currentDoc.buffer.insert(currentDoc.cursor, formattedDate);
        updateCurrentDoc((d) => ({ ...d, isModified: true }));
        break;
      }
      case 'ins-num':
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        setIsNumberingOpen(true);
        break;
      case 'ins-quote': {
        const quote = commonSettings.format.quoteString ?? '> ';
        applyLineTransform((lines) => lines.map((l) => quote + l));
        break;
      }
      case 'ins-filename': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        pushUndoState();
        currentDoc.buffer.insert(currentDoc.cursor, currentDoc.title);
        updateCurrentDoc((d) => ({ ...d, isModified: true }));
        break;
      }
      case 'dup-line': duplicateCurrentLine(); break;
      case 'del-line': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        pushUndoState();
        if (isRecordingMacro) macroRecorderRef.current.record('S_DeleteLine(0);');
        const l = currentDoc.cursor.line;
        currentDoc.buffer.deleteLines([l]);
        const nextLine = Math.min(l, Math.max(0, currentDoc.buffer.getLineCount() - 1));
        updateCurrentDoc((d) => ({ ...d, isModified: true, cursor: { line: nextLine, column: 0 }, selection: null }));
        break;
      }
      case 'trim-head': if (isRecordingMacro) macroRecorderRef.current.record('S_LTrim(0);'); applyLineTransform(TextTransform.trimLineStart); break;
      case 'trim-tail': if (isRecordingMacro) macroRecorderRef.current.record('S_RTrim(0);'); applyLineTransform(TextTransform.trimLineEnd); break;
      case 'remove-empty': applyLineTransform(TextTransform.removeEmptyLines); break;
      case 'remove-dup': if (isRecordingMacro) macroRecorderRef.current.record('S_Merge(0);'); applyLineTransform(TextTransform.removeDuplicateLines); break;
      case 'sort-asc': if (isRecordingMacro) macroRecorderRef.current.record('S_SortAsc(0);'); applyLineTransform(TextTransform.sortLinesAsc); break;
      case 'sort-desc': if (isRecordingMacro) macroRecorderRef.current.record('S_SortDesc(0);'); applyLineTransform(TextTransform.sortLinesDesc); break;
      case 'indent-right': handleIndent(); break;
      case 'indent-left': handleUnindent(); break;
      case 'to-lower': if (isRecordingMacro) macroRecorderRef.current.record('S_ToLower(0);'); applyTransform(TextTransform.toLowerCase); break;
      case 'to-upper': if (isRecordingMacro) macroRecorderRef.current.record('S_ToUpper(0);'); applyTransform(TextTransform.toUpperCase); break;
      case 'to-half': if (isRecordingMacro) macroRecorderRef.current.record('S_ToHankaku(0);'); applyTransform(TextTransform.toHalfWidth); break;
      case 'to-kana': if (isRecordingMacro) macroRecorderRef.current.record('S_ToZenKata(0);'); applyTransform(TextTransform.hanPlusZenHiraToZenKata); break;
      case 'to-hira': if (isRecordingMacro) macroRecorderRef.current.record('S_ToZenHira(0);'); applyTransform(TextTransform.hanPlusZenKataToZenHira); break;
      case 'to-half-alnum': if (isRecordingMacro) macroRecorderRef.current.record('S_ToHanEi(0);'); applyTransform(TextTransform.zenAlnumToHan); break;
      case 'to-full-alnum': if (isRecordingMacro) macroRecorderRef.current.record('S_ToZenEi(0);'); applyTransform(TextTransform.hanAlnumToZen); break;
      case 'to-half-kana': if (isRecordingMacro) macroRecorderRef.current.record('S_ToHanKata(0);'); applyTransform(TextTransform.zenKataToHan); break;
      case 'to-full-kana': if (isRecordingMacro) macroRecorderRef.current.record('S_ToZenKata(0);'); applyTransform(TextTransform.hanKataToZen); break;
      case 'to-full-hira': if (isRecordingMacro) macroRecorderRef.current.record('S_ToZenHira(0);'); applyTransform(TextTransform.hanKataToZenHira); break;
      case 'tab-to-space': if (isRecordingMacro) macroRecorderRef.current.record('S_TABToSPACE(0);'); applyTransform((t) => TextTransform.tabToSpaces(t, activeTypeSetting.wrapConfig.tabSize)); break;
      case 'space-to-tab': if (isRecordingMacro) macroRecorderRef.current.record('S_SPACEToTAB(0);'); applyTransform((t) => TextTransform.spacesToTab(t, activeTypeSetting.wrapConfig.tabSize)); break;
      case 'code-change': setIsEncodingOpen(true); break;
      case 'find':
      case 'search-find': setIsReplaceMode(false); setIsSearchOpen(true); break;
      case 'find-next': handleFindNext(); break;
      case 'find-prev': handleFindPrevious(); break;
      case 'replace':
      case 'search-replace': setIsReplaceMode(true); setIsSearchOpen(true); break;
      case 'toggle-search-mark':
      case 'search-clear': handleToggleSearchMark(); break;
      case 'search-start-pos': handleReturnSearchOrigin(); break;
      case 'inc-search': setIsIncSearchOpen(true); break;
      case 'bm-toggle':
      case 'bookmark-toggle':
        if (isRecordingMacro) macroRecorderRef.current.record('S_BookmarkSet(0);');
        currentDoc.bookmarkManager.toggle(currentDoc.cursor.line);
        notifyBookmarkChanged();
        break;
      case 'bm-next':
      case 'bookmark-next': {
        const next = currentDoc.bookmarkManager.getNext(currentDoc.cursor.line, currentDoc.buffer.getLineCount());
        if (next !== null) {
          if (isRecordingMacro) macroRecorderRef.current.record('S_BookmarkNext(0);');
          updateCurrentDoc((d) => ({ ...d, cursor: { line: next, column: 0 } }));
        }
        break;
      }
      case 'bm-prev':
      case 'bookmark-prev': {
        const prev = currentDoc.bookmarkManager.getPrev(currentDoc.cursor.line);
        if (prev !== null) {
          if (isRecordingMacro) macroRecorderRef.current.record('S_BookmarkPrev(0);');
          updateCurrentDoc((d) => ({ ...d, cursor: { line: prev, column: 0 } }));
        }
        break;
      }
      case 'bm-clear':
      case 'bookmark-clear':
        if (isRecordingMacro) macroRecorderRef.current.record('S_BookmarkReset(0);');
        currentDoc.bookmarkManager.clearAll();
        notifyBookmarkChanged();
        break;
      case 'bm-extract': extractBookmarksToNewTab(); break;
      case 'bm-invert': handleInvertBookmarks(); setBookmarkVersion((v) => v + 1); break;
      case 'bm-delete': handleDeleteBookmarkedLines(); setBookmarkVersion((v) => v + 1); break;
      case 'ro-revert': handleRevertDocument(); break;
      case 'grep':
      case 'search-grep': setIsGrepOpen(true); break;
      case 'jump':
      case 'search-jump': setIsJumpOpen(true); break;
      case 'outline': setIsOutlineOpen(true); break;
      case 'file-tree': setIsTreeOpen((prev) => !prev); break;
      case 'tag-jump': handleTagJump(); break;
      case 'tag-jump-back': handleTagJumpBack(); break;
      case 'tag-file-create': handleCreateTagsFile(); break;
      case 'toggle-header': handleToggleHeaderSource(); break;
      case 'diff':
      case 'diff-cmp': setIsDiffOpen(true); break;
      case 'diff-next': handleDiffNext(); break;
      case 'diff-prev': handleDiffPrev(); break;
      case 'diff-clear': handleDiffClear(); break;
      case 'bracket-pair':
      case 'match-bracket': handleMatchBracket(); break;
      case 'macro-rec': toggleMacroRecording(); break;
      case 'macro-save': setIsMacroOpen(true); break;
      case 'macro-dialog':
      case 'macro-load': handleLoadKeyMacroFile(); break;
      case 'macro-exec':
      case 'macro-play': executeRecordedMacro(); break;
      case 'macro-manage': setIsMacroOpen(true); break;
      case 'macro-register': setCommonSettingInitialTab('macro'); setIsCommonSettingsOpen(true); break;
      case 'external-tool': setIsExternalToolOpen(true); break;
      case 'type-list': setIsTypeListOpen(true); break;
      case 'type-setting':
      case 'type-settings': setEditingTypeItem(activeTypeSetting); setTypeSettingInitialTab('screen'); setIsTypeSettingsOpen(true); break;
      case 'color-settings': setEditingTypeItem(activeTypeSetting); setTypeSettingInitialTab('color'); setIsTypeSettingsOpen(true); break;
      case 'common-setting':
      case 'common-settings': setCommonSettingInitialTab('general'); setIsCommonSettingsOpen(true); break;
      case 'font-setting':
      case 'font-dialog': setIsFontOpen(true); break;
      case 'toggle-toolbar':
        setCommonSettings((prev) => ({
          ...prev,
          toolbar: { ...prev.toolbar, showToolbar: !prev.toolbar.showToolbar },
        }));
        break;
      case 'toggle-fnkey':
        setCommonSettings((prev) => ({
          ...prev,
          functionKey: {
            ...prev.functionKey,
            showFunctionKey: !prev.functionKey?.showFunctionKey,
            position: prev.functionKey?.position || 'bottom',
          },
        }));
        break;
      case 'toggle-tabbar':
        setCommonSettings((prev) => ({
          ...prev,
          tabbar: { ...prev.tabbar, showTabbar: !prev.tabbar.showTabbar },
        }));
        break;
      case 'toggle-statusbar':
        setCommonSettings((prev) => ({
          ...prev,
          statusbar: { ...prev.statusbar, showStatusbar: !prev.statusbar.showStatusbar },
        }));
        break;
      case 'toggle-minimap':
        setShowMiniMap((prev) => !prev);
        break;
      case 'history-manage':
        setIsHistoryOpen(true);
        break;
      case 'wrap-none': {
        const updated = {
          ...activeTypeSetting,
          wrapConfig: { ...activeTypeSetting.wrapConfig, wrapMode: 'none' as const },
        };
        setTypeSettingsList((prev) => prev.map((t) => (t.id === activeTypeId ? updated : t)));
        break;
      }
      case 'wrap-col': {
        const updated = {
          ...activeTypeSetting,
          wrapConfig: { ...activeTypeSetting.wrapConfig, wrapMode: 'column' as const },
        };
        setTypeSettingsList((prev) => prev.map((t) => (t.id === activeTypeId ? updated : t)));
        break;
      }
      case 'wrap-right': {
        const updated = {
          ...activeTypeSetting,
          wrapConfig: { ...activeTypeSetting.wrapConfig, wrapMode: 'window' as const },
        };
        setTypeSettingsList((prev) => prev.map((t) => (t.id === activeTypeId ? updated : t)));
        break;
      }
      case 'wrap-column-count': {
        const input = prompt('折り返し桁数を入力してください (10 - 1000):', activeTypeSetting.wrapConfig.wrapColumn.toString());
        const val = parseInt(input || '', 10);
        if (!isNaN(val) && val >= 10 && val <= 1000) {
          const updated = {
            ...activeTypeSetting,
            wrapConfig: { ...activeTypeSetting.wrapConfig, wrapColumn: val, wrapMode: 'column' as const },
          };
          setTypeSettingsList((prev) => prev.map((t) => (t.id === activeTypeId ? updated : t)));
        }
        break;
      }
      case 'toggle-overstrike':
        setCommonSettings((prev) => ({
          ...prev,
          general: { ...prev.general, overstrike: !prev.general.overstrike },
        }));
        break;
      case 'toggle-viewmode':
        updateCurrentDoc((d) => ({ ...d, isReadOnly: !d.isReadOnly }));
        break;
      case 'toggle-keyword-help':
        setShowKeywordHelp((prev) => !prev);
        break;
      case 'line-ending-crlf':
        handleConvertLineEnding('CRLF');
        break;
      case 'line-ending-lf':
        handleConvertLineEnding('LF');
        break;
      case 'line-ending-cr':
        handleConvertLineEnding('CR');
        break;
      case 'export-ini': handleExportIni(); break;
      case 'import-ini': handleImportIni(); break;
      case 'win-vsplit':
      case 'split-v': setSplitMode('vertical'); break;
      case 'split-v-toggle': setSplitMode((prev) => (prev === 'vertical' ? 'none' : 'vertical')); break;
      case 'win-hsplit':
      case 'split-h': setSplitMode('horizontal'); break;
      case 'split-h-toggle': setSplitMode((prev) => (prev === 'horizontal' ? 'none' : 'horizontal')); break;
      case 'split-vh':
      case 'split-quad': setSplitMode('quad'); break;
      case 'win-close-split':
      case 'split-clear': setSplitMode('none'); break;
      case 'next-tab': {
        const idx = tabs.findIndex((t) => t.id === activeTabId);
        setActiveTabId(tabs[(idx + 1) % tabs.length].id);
        break;
      }
      case 'prev-tab': {
        const idx = tabs.findIndex((t) => t.id === activeTabId);
        setActiveTabId(tabs[(idx - 1 + tabs.length) % tabs.length].id);
        break;
      }
      case 'command-list': setIsCommandListOpen(true); break;
      case 'help-index':
      case 'about': setIsAboutOpen(true); break;
      case 'cancel-mode': {
        if (isTypeSettingsOpen) { setIsTypeSettingsOpen(false); setEditingTypeItem(null); restoreEditorFocus(); break; }
        if (isTypeListOpen) { setIsTypeListOpen(false); restoreEditorFocus(); break; }
        if (isCommonSettingsOpen) { setIsCommonSettingsOpen(false); restoreEditorFocus(); break; }
        if (isFontOpen) { setIsFontOpen(false); restoreEditorFocus(); break; }
        if (isHistoryOpen) { setIsHistoryOpen(false); restoreEditorFocus(); break; }
        if (isSearchOpen) { setIsSearchOpen(false); restoreEditorFocus(); break; }
        if (isGrepOpen) { setIsGrepOpen(false); restoreEditorFocus(); break; }
        if (isEncodingOpen) { setIsEncodingOpen(false); restoreEditorFocus(); break; }
        if (isSaveAsOpen) { setIsSaveAsOpen(false); restoreEditorFocus(); break; }
        if (isJumpOpen) { setIsJumpOpen(false); restoreEditorFocus(); break; }
        if (isOutlineOpen) { setIsOutlineOpen(false); restoreEditorFocus(); break; }
        if (isPropertyOpen) { setIsPropertyOpen(false); restoreEditorFocus(); break; }
        if (isPageSetupOpen) { setIsPageSetupOpen(false); restoreEditorFocus(); break; }
        if (isPrintPreviewOpen) { setIsPrintPreviewOpen(false); restoreEditorFocus(); break; }
        if (isDiffOpen) { setIsDiffOpen(false); restoreEditorFocus(); break; }
        if (isNumberingOpen) { setIsNumberingOpen(false); restoreEditorFocus(); break; }
        if (isMacroOpen) { setIsMacroOpen(false); restoreEditorFocus(); break; }
        if (isExternalToolOpen) { setIsExternalToolOpen(false); restoreEditorFocus(); break; }
        if (isCommandListOpen) { setIsCommandListOpen(false); restoreEditorFocus(); break; }
        if (isAboutOpen) { setIsAboutOpen(false); restoreEditorFocus(); break; }
        if (isBrowsePreviewOpen) { setIsBrowsePreviewOpen(false); restoreEditorFocus(); break; }
        if (isIncSearchOpen) setIsIncSearchOpen(false);
        if (searchHighlight) setSearchHighlight(null);
        if (currentDoc.selection) updateCurrentDoc((d) => ({ ...d, selection: null }));
        break;
      }
      default: break;
    }
  };

  const handleExecuteCommandRef = useRef(handleExecuteCommand);
  const commonSettingsRef = useRef(commonSettings);
  const executeRegisteredMacroRef = useRef(executeRegisteredMacro);
  useEffect(() => {
    handleExecuteCommandRef.current = handleExecuteCommand;
    commonSettingsRef.current = commonSettings;
    executeRegisteredMacroRef.current = executeRegisteredMacro;
  });

  // グローバルショートカット & マクロ & カスタムキーバインド判定 (マウント時1回のみ登録しカーソル移動時の再登録を抑止)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      // F5 / Shift+F5 / Ctrl+F5 によるブラウザ再読み込みの確実な防止
      // 本家 Ver. 2.4.3.7173 標準: F5 = 再描画、Shift+F5 / Ctrl+F5 = 開き直す
      if (e.key === 'F5' && !e.altKey) {
        e.preventDefault();
        if (e.shiftKey || e.ctrlKey) {
          handleExecuteCommandRef.current('ro-revert');
        } else {
          handleExecuteCommandRef.current('redraw');
        }
        return;
      }
      // エディタ入力層 (InputBridge) が処理済みのキーは二重実行しない
      if (e.defaultPrevented) return;

      // モーダルダイアログが開いている間は Esc 以外のエディタショートカットをスキップ
      const hasOpenModal = !!document.querySelector('.sakura-dialog-overlay');
      if (hasOpenModal && e.key !== 'Escape') {
        return;
      }

      // モーダルダイアログ等の入力要素にフォーカスがある場合はエディタショートカットをスキップ (Esc は許可)
      const activeEl = document.activeElement;
      const isInputEl = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT');
      const isEditorTextarea = activeEl && activeEl.getAttribute('aria-label') === 'サクラエディタ本文';
      if (isInputEl && !isEditorTextarea && e.key !== 'Escape') {
        return;
      }

      // 1. キーコンビネーションの正規化
      const parts: string[] = [];
      if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
      if (e.altKey) parts.push('Alt');
      if (e.shiftKey) parts.push('Shift');

      let k = e.key;
      if (k === 'Escape') k = 'Esc';
      else if (k === ' ') k = 'Space';
      else if (k.length === 1) k = k.toUpperCase();
      parts.push(k);
      const pressedCombo = parts.join('+');

      const latestSettings = commonSettingsRef.current;

      // 2. 登録マクロの個別ショートカット判定
      for (const macro of latestSettings.macros) {
        if (macro.shortcut) {
          const normMacro = macro.shortcut.replace(/ /g, '').toUpperCase();
          if (normMacro === pressedCombo.toUpperCase()) {
            e.preventDefault();
            if (macro.path === '(RecKeyMacro)') handleExecuteCommandRef.current('macro-rec');
            else if (macro.path === '(ExecKeyMacro)') handleExecuteCommandRef.current('macro-play');
            else {
              executeRegisteredMacroRef.current(macro);
            }
            return;
          }
        }
      }

      // 3. 共通設定のカスタムキーバインド (keyBindings) 判定
      for (const [cmdId, boundKey] of Object.entries(latestSettings.keyBindings)) {
        if (boundKey && boundKey.replace(/ /g, '').toUpperCase() === pressedCombo.toUpperCase()) {
          e.preventDefault();
          handleExecuteCommandRef.current(cmdId);
          return;
        }
      }

      // 4. サクラエディタ Ver. 2.4.3.7173 標準デフォルトショートカット（FunctionKeyBar と完全一致）
      const defaultMap: Record<string, string> = {
        'Ctrl+Z': 'undo',
        'Ctrl+Y': 'redo',
        'Ctrl+Shift+Z': 'redo',
        'Ctrl+A': 'select-all',
        'Ctrl+S': 'save',
        'Ctrl+Shift+S': 'save-as',
        'Shift+Ctrl+S': 'save-as',
        'Ctrl+O': 'open',
        'Ctrl+N': 'new',
        'Ctrl+F': 'find',
        'F1': 'about',
        'Shift+F1': 'command-list',
        'Ctrl+F1': 'prop',
        'F2': 'bm-next',
        'Shift+F2': 'bm-prev',
        'Ctrl+F2': 'bm-toggle',
        'F3': 'find-next',
        'Shift+F3': 'find-prev',
        'Ctrl+F3': 'toggle-search-mark',
        'Ctrl+Shift+F3': 'search-start-pos',
        'Shift+Ctrl+F3': 'search-start-pos',
        'F4': 'split-h-toggle',
        'Shift+F4': 'split-v-toggle',
        'Ctrl+F4': 'close',
        'Alt+F4': 'exit-all-edit',
        'F5': 'redraw',
        'Shift+F5': 'ro-revert',
        'Ctrl+F5': 'ro-revert',
        'F6': 'select-word',
        'Shift+F6': 'select-line',
        'Ctrl+F6': 'to-lower',
        'F7': 'cut',
        'Shift+F7': 'diff-prev',
        'Ctrl+F7': 'to-upper',
        'F8': 'copy',
        'Shift+F8': 'copy-crlf',
        'Ctrl+F8': 'to-half',
        'F9': 'paste',
        'Shift+F9': 'copy-wrap-nl',
        'Ctrl+F9': 'to-kana',
        'F10': 'to-half-kana',
        'Shift+F10': 'command-list',
        'Ctrl+F10': 'to-hira',
        'F11': 'outline',
        'Shift+F11': 'bm-toggle',
        'Ctrl+F11': 'to-full-kana',
        'F12': 'tag-jump',
        'Shift+F12': 'tag-jump-back',
        'Ctrl+F12': 'to-full-hira',
        'Ctrl+R': 'replace',
        'Ctrl+G': 'grep',
        'Ctrl+J': 'jump',
        'Ctrl+Enter': 'diff-cmp',
        'Ctrl+[': 'match-bracket',
        'Ctrl+Shift+M': 'macro-rec',
        'Ctrl+Shift+L': 'macro-play',
        'Ctrl+Shift+K': 'command-list',
        'Ctrl+I': 'inc-search',
        'Ctrl+Shift+I': 'inc-search',
        'Ctrl+D': 'dup-line',
        'Ctrl+Shift+C': 'toggle-header',
        'Shift+Ctrl+C': 'toggle-header',
        'Ctrl+Shift+P': 'print-prev',
        'Shift+Ctrl+P': 'print-prev',
        'Ctrl+P': 'print',
        'Ctrl+Alt+P': 'print-setup',
        'Ctrl+B': 'browse',
        'Alt+Enter': 'prop',
        'Ctrl+W': 'close',
        'Ctrl+Tab': 'next-tab',
        'Ctrl+Shift+Tab': 'prev-tab',
        'Shift+Ctrl+Tab': 'prev-tab',
        'Ctrl+Alt+F5': 'tab-to-space',
        'Shift+Ctrl+Alt+F5': 'space-to-tab',
        'Ctrl+Shift+Alt+F5': 'space-to-tab',
        'Ctrl+1': 'toggle-toolbar',
        'Ctrl+2': 'toggle-fnkey',
        'Ctrl+3': 'toggle-statusbar',
        'Ctrl+4': 'type-list',
        'Ctrl+5': 'type-settings',
        'Ctrl+6': 'common-settings',
        'Ctrl+7': 'font-dialog',
        'Ctrl+Alt+X': 'wrap-none',
        'Ctrl+Alt+S': 'wrap-col',
        'Ctrl+Alt+W': 'wrap-right',
        'Ctrl+Alt+U': 'wrap-column-count',
        'Insert': 'toggle-overstrike',
        'Ins': 'toggle-overstrike',
        'Esc': 'cancel-mode',
        'Escape': 'cancel-mode',
      };

      const matchedCmd = defaultMap[pressedCombo];
      if (matchedCmd) {
        e.preventDefault();
        handleExecuteCommandRef.current(matchedCmd);
      }
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, []);

  // メニュー構造（サクラエディタ Windows版 画面準拠・完全再現）
  const menuGroups: MenuGroup[] = [
    {
      title: 'ファイル',
      accessKey: 'F',
      items: [
        { id: 'new', label: '新規作成(N)', shortcut: 'Ctrl+N', icon: <NewIcon size={16} />, action: handleNew },
        { id: 'new-win', label: '新規ウインドウを開く(M)', icon: <NewWinIcon size={16} />, action: () => window.open(window.location.href, '_blank') },
        { id: 'open', label: '開く(O)...', shortcut: 'Ctrl+O', icon: <OpenIcon size={16} />, action: handleOpen },
        { id: 'save', label: '上書き保存(S)', shortcut: 'Ctrl+S', icon: <SaveIcon size={16} />, action: () => handleSave(false), disabled: !currentDoc.isModified },
        { id: 'save-as', label: '名前を付けて保存(A)...', shortcut: 'Shift+Ctrl+S', icon: <SaveAsIcon size={16} />, action: () => handleSave(true) },
        { id: 'save-all', label: 'すべて上書き保存(Z)', icon: <SaveAllIcon size={16} />, action: handleSaveAll },
        { id: 'f-sep1', label: '', separator: true },
        { id: 'save-close', label: '保存して閉じる(E)', icon: <SaveCloseIcon size={16} />, action: () => { saveDocument(currentDoc, false).then((ok) => { if (ok) handleCloseTab(activeTabId, true); }); } },
        { id: 'close', label: '閉じる(C)', shortcut: 'Ctrl+F4', icon: <CloseIcon size={16} />, action: () => handleCloseTab(activeTabId) },
        { id: 'close-untitled', label: '閉じて(無題)(R)', icon: <CloseUntitledIcon size={16} />, action: () => { handleCloseTab(activeTabId, false, () => handleNew()); } },
        { id: 'close-open', label: '閉じて開く(L)...', shortcut: 'Shift+Ctrl+F4', icon: <CloseOpenIcon size={16} />, action: () => { handleCloseTab(activeTabId, false, () => { void handleOpen(); }); } },
        {
          id: 'reopen',
          label: '開き直す(W)',
          icon: <OpenIcon size={16} />,
          children: [
            { id: 'ro-sjis', label: 'SJISで開き直す', action: () => handleReopenWithEncoding('Shift_JIS') },
            { id: 'ro-jis', label: 'JISで開き直す', action: () => handleReopenWithEncoding('ISO-2022-JP') },
            { id: 'ro-euc', label: 'EUCで開き直す', action: () => handleReopenWithEncoding('EUC-JP') },
            { id: 'ro-unicode', label: 'Unicodeで開き直す', action: () => handleReopenWithEncoding('UTF-16LE') },
            { id: 'ro-unicode-be', label: 'UnicodeBEで開き直す', action: () => handleReopenWithEncoding('UTF-16BE') },
            { id: 'ro-utf8', label: 'UTF-8で開き直す', action: () => handleReopenWithEncoding('UTF-8') },
            { id: 'ro-utf8-bom', label: 'UTF-8(BOM付)で開き直す', action: () => handleReopenWithEncoding('UTF-8-BOM') },
            { id: 'ro-sep', label: '', separator: true },
            { id: 'ro-revert', label: '変更を破棄して開き直す(R)', action: handleRevertDocument, disabled: !currentDoc.isModified },
          ],
        },
        { id: 'f-sep2', label: '', separator: true },
        { id: 'print', label: '印刷(P)...', shortcut: 'Ctrl+P', icon: <PrintIcon size={16} />, action: () => window.print() },
        { id: 'print-prev', label: '印刷プレビュー(V)', shortcut: 'Shift+Ctrl+P', icon: <PrintPrevIcon size={16} />, action: () => setIsPrintPreviewOpen(true) },
        { id: 'print-setup', label: '印刷ページ設定(U)...', shortcut: 'Ctrl+Alt+P', icon: <PrintSetupIcon size={16} />, action: () => setIsPageSetupOpen(true) },
        { id: 'f-sep3', label: '', separator: true },
        { id: 'prop', label: 'ファイルのプロパティ(T)', shortcut: 'Alt+Enter', icon: <PropertyIcon size={16} />, action: () => setIsPropertyOpen(true) },
        { id: 'browse', label: 'ブラウズ(B)', shortcut: 'Ctrl+B', icon: <BrowseIcon size={16} />, action: handleBrowse, disabled: !currentDoc.fileHandle && !currentDoc.rawBytes && !currentDoc.isModified },
        { id: 'f-sep4', label: '', separator: true },
        {
          id: 'recent-files',
          label: '最近使ったファイル(F)',
          children:
            recentFiles.length > 0
              ? recentFiles.map((name, idx) => ({
                  id: `rf-${idx}`,
                  label: name,
                  action: () => openRecentFileByName(name),
                }))
              : [{ id: 'rf-empty', label: '(履歴なし)', disabled: true }],
        },
        {
          id: 'recent-folders',
          label: '最近使ったフォルダー(D)',
          children: [{ id: 'rd-1', label: '(ローカルドキュメント)', disabled: true }],
        },
        { id: 'f-sep5', label: '', separator: true },
        { id: 'close-grp', label: 'グループを閉じる(G)', shortcut: 'Alt+F4', icon: <GroupCloseIcon size={16} />, action: () => handleCloseTab(activeTabId) },
        { id: 'exit-all-edit', label: '編集の全終了(Q)', shortcut: 'Shift+Alt+F4', icon: <ExitAllEditIcon size={16} />, action: handleCloseAllTabs },
        { id: 'exit-app', label: 'サクラエディタの全終了(X)', shortcut: 'Ctrl+Alt+F4', icon: <SakuraExitIcon size={16} />, action: () => window.close() },
      ],
    },
    {
      title: '編集',
      accessKey: 'E',
      items: [
        { id: 'undo', label: '元に戻す(U)', shortcut: 'Ctrl+Z', icon: <UndoIcon size={16} />, action: handleUndo, disabled: !currentDoc.undoManager.canUndo() },
        { id: 'redo', label: 'やり直し(R)', shortcut: 'Ctrl+Y', icon: <RedoIcon size={16} />, action: handleRedo, disabled: !currentDoc.undoManager.canRedo() },
        { id: 'e-sep1', label: '', separator: true },
        { id: 'cut', label: '切り取り(T)', shortcut: 'F7', icon: <CutIcon size={16} />, action: handleCut, disabled: !currentDoc.selection },
        { id: 'copy', label: 'コピー(C)', shortcut: 'F8', icon: <CopyIcon size={16} />, action: handleCopy },
        { id: 'paste', label: '貼り付け(P)', shortcut: 'F9', icon: <PasteIcon size={16} />, action: handlePaste },
        { id: 'del', label: '削除(D)', shortcut: 'Del', icon: <DeleteIcon size={16} />, action: handleDelete },
        { id: 'select-all', label: 'すべて選択(A)', shortcut: 'Ctrl+A', icon: <SelectAllIcon size={16} />, action: handleSelectAll },
        { id: 'e-sep2', label: '', separator: true },
        { id: 'reconvert', label: '再変換(R)', icon: <ReconvertIcon size={16} />, action: handleReconvert, disabled: !currentDoc.selection },
        { id: 'e-sep3', label: '', separator: true },
        { id: 'copy-crlf', label: 'CRLF改行でコピー(L)', shortcut: 'Shift+F8', icon: <CopyCrlfIcon size={16} />, action: handleCopyCrlf, disabled: !currentDoc.selection },
        { id: 'copy-wrap-nl', label: '折り返し位置に改行をつけてコピー(H)', icon: <CopyWrapIcon size={16} />, action: handleCopyWrap, disabled: !currentDoc.selection },
        { id: 'box-paste', label: '矩形貼り付け(X)', shortcut: 'Shift+F9', icon: <BoxPasteIcon size={16} />, action: handleBoxPaste, disabled: true },
        { id: 'del-prev-caret', label: 'カーソル前を削除(B)', shortcut: 'BkSp', icon: <BkSpDeleteIcon size={16} />, action: handleDelete },
        { id: 'e-sep4', label: '', separator: true },
        {
          id: 'insert-sub',
          label: '挿入(I)',
          children: [
            { id: 'word-complete', label: '単語補完(W)', shortcut: 'Ctrl+Space', icon: <WordCompleteIcon size={16} />, action: () => inputBridgeRef.current?.focus() },
            {
              id: 'ins-datetime',
              label: '現在日時を挿入',
              action: () => {
                pushUndoState();
                const now = new Date().toLocaleString('ja-JP');
                currentDoc.buffer.insert(currentDoc.cursor, now);
                updateCurrentDoc((d) => ({ ...d, isModified: true }));
              },
            },
            { id: 'ins-num', label: '連番挿入...', action: () => setIsNumberingOpen(true) },
            { id: 'ins-quote', label: '引用符を付加', action: () => applyLineTransform((lines) => lines.map((l) => '> ' + l)) },
            {
              id: 'ins-filename',
              label: 'ファイル名を挿入',
              action: () => {
                pushUndoState();
                currentDoc.buffer.insert(currentDoc.cursor, currentDoc.title);
                updateCurrentDoc((d) => ({ ...d, isModified: true }));
              },
            },
          ],
        },
        {
          id: 'advanced-sub',
          label: '高度な操作(V)',
          children: [
            { id: 'dup-line', label: '行の二重化', shortcut: 'Ctrl+D', action: duplicateCurrentLine },
            { id: 'del-line', label: '行の削除', action: () => handleExecuteCommand('del-line') },
            { id: 'trim-head', label: '行頭の空白削除', action: () => handleExecuteCommand('trim-head') },
            { id: 'trim-tail', label: '行末の空白削除', action: () => handleExecuteCommand('trim-tail') },
            { id: 'remove-empty', label: '空行の削除', action: () => handleExecuteCommand('remove-empty') },
            { id: 'remove-dup', label: '重複行の削除 (ユニーク)', action: () => handleExecuteCommand('remove-dup') },
            { id: 'sort-asc', label: '行の昇順ソート', action: () => handleExecuteCommand('sort-asc') },
            { id: 'sort-desc', label: '行の降順ソート', action: () => handleExecuteCommand('sort-desc') },
          ],
        },
        {
          id: 'move-sub',
          label: '移動(O)',
          children: [
            { id: 'mv-head', label: '行頭へ移動', shortcut: 'Home', action: () => { if (isRecordingMacro) macroRecorderRef.current.record('S_GoLineTop(0);'); updateCurrentDoc((d) => ({ ...d, cursor: { line: d.cursor.line, column: 0 }, selection: null })); } },
            { id: 'mv-tail', label: '行末へ移動', shortcut: 'End', action: () => { if (isRecordingMacro) macroRecorderRef.current.record('S_GoLineEnd(0);'); updateCurrentDoc((d) => ({ ...d, cursor: { line: d.cursor.line, column: d.buffer.getLine(d.cursor.line).length }, selection: null })); } },
            { id: 'mv-top', label: 'ファイル先頭へ移動', shortcut: 'Ctrl+Home', action: () => { if (isRecordingMacro) macroRecorderRef.current.record('S_GoFileTop(0);'); updateCurrentDoc((d) => ({ ...d, cursor: { line: 0, column: 0 }, selection: null })); } },
            { id: 'mv-bot', label: 'ファイル末尾へ移動', shortcut: 'Ctrl+End', action: () => { if (isRecordingMacro) macroRecorderRef.current.record('S_GoFileEnd(0);'); updateCurrentDoc((d) => ({ ...d, cursor: { line: d.buffer.getLineCount() - 1, column: d.buffer.getLine(d.buffer.getLineCount() - 1).length }, selection: null })); } },
          ],
        },
        {
          id: 'select-sub',
          label: '選択(S)',
          children: [
            {
              id: 'sel-line',
              label: '現在行を選択',
              action: () => {
                if (isRecordingMacro) macroRecorderRef.current.record('S_SelectLine(0);');
                const lineIdx = currentDoc.cursor.line;
                const len = currentDoc.buffer.getLine(lineIdx).length;
                updateCurrentDoc((d) => ({
                  ...d,
                  cursor: { line: lineIdx, column: len },
                  selection: {
                    start: { line: lineIdx, column: 0 },
                    end: { line: lineIdx, column: len },
                    isBoxSelect: false,
                  },
                }));
              },
            },
            { id: 'sel-word', label: '単語を選択', action: handleSelectWord },
          ],
        },
        {
          id: 'box-select-sub',
          label: '矩形選択(F)',
          children: [
            { id: 'box-sel-guide', label: 'Altキーを押しながらドラッグで矩形選択', disabled: true },
          ],
        },
        {
          id: 'format-sub',
          label: '整形(K)',
          children: [
            { id: 'tab-to-sp', label: 'TAB→空白', shortcut: 'Ctrl+Alt+F5', icon: <TabToSpaceIcon size={16} />, action: () => handleExecuteCommand('tab-to-space') },
            { id: 'sp-to-tab', label: '空白→TAB', shortcut: 'Shift+Ctrl+Alt+F5', icon: <SpaceToTabIcon size={16} />, action: () => handleExecuteCommand('space-to-tab') },
            { id: 'indent-right', label: '行インデント(I)', icon: <IndentRightIcon size={16} />, action: handleIndent },
            { id: 'indent-left', label: '行逆インデント(U)', icon: <IndentLeftIcon size={16} />, action: handleUnindent },
          ],
        },
      ],
    },
    {
      title: '変換',
      accessKey: 'C',
      items: [
        { id: 'to-lower', label: '小文字(L)', shortcut: 'Ctrl+F6', icon: <ToLowerIcon size={16} />, action: () => handleExecuteCommand('to-lower'), disabled: !currentDoc.selection },
        { id: 'to-upper', label: '大文字(U)', shortcut: 'Ctrl+F7', icon: <ToUpperIcon size={16} />, action: () => handleExecuteCommand('to-upper'), disabled: !currentDoc.selection },
        { id: 'c-sep1', label: '', separator: true },
        { id: 'to-half', label: '全角→半角(F)', shortcut: 'Ctrl+F8', icon: <ZenToHanIcon size={16} />, action: () => handleExecuteCommand('to-half'), disabled: !currentDoc.selection },
        { id: 'to-kana', label: '半角＋全ひら→全角・カタカナ(Z)', shortcut: 'Ctrl+F9', icon: <ToZenKanaIcon size={16} />, action: () => handleExecuteCommand('to-kana'), disabled: !currentDoc.selection },
        { id: 'to-hira', label: '半角＋全カタ→全角・ひらがな(N)', shortcut: 'Ctrl+F10', icon: <ToZenHiraIcon size={16} />, action: () => handleExecuteCommand('to-hira'), disabled: !currentDoc.selection },
        { id: 'to-half-alnum', label: '全角英数→半角英数(A)', icon: <ZenAlnumToHanIcon size={16} />, action: () => handleExecuteCommand('to-half-alnum'), disabled: !currentDoc.selection },
        { id: 'to-full-alnum', label: '半角英数→全角英数(M)', icon: <HanAlnumToZenIcon size={16} />, action: () => handleExecuteCommand('to-full-alnum'), disabled: !currentDoc.selection },
        { id: 'to-half-kana', label: '全角カタカナ→半角カタカナ(J)', icon: <ZenKataToHanIcon size={16} />, action: () => handleExecuteCommand('to-half-kana'), disabled: !currentDoc.selection },
        { id: 'to-full-kana', label: '半角カタカナ→全角カタカナ(K)', shortcut: 'Ctrl+F11', icon: <HanKataToZenIcon size={16} />, action: () => handleExecuteCommand('to-full-kana'), disabled: !currentDoc.selection },
        { id: 'to-full-hira', label: '半角カタカナ→全角ひらがな(H)', shortcut: 'Ctrl+F12', icon: <HanKataToZenHiraIcon size={16} />, action: () => handleExecuteCommand('to-full-hira'), disabled: !currentDoc.selection },
        { id: 'c-sep2', label: '', separator: true },
        { id: 'tab-to-space', label: 'TAB→空白(S)', shortcut: 'Ctrl+Alt+F5', icon: <TabToSpaceIcon size={16} />, action: () => handleExecuteCommand('tab-to-space'), disabled: !currentDoc.selection },
        { id: 'space-to-tab', label: '空白→TAB(T)', shortcut: 'Shift+Ctrl+Alt+F5', icon: <SpaceToTabIcon size={16} />, action: () => handleExecuteCommand('space-to-tab'), disabled: !currentDoc.selection },
        {
          id: 'code-change-sub',
          label: '文字コード変換(C)',
          children: [
            { id: 'cc-sjis', label: 'SJISに変換', action: () => handleConvertEncoding('Shift_JIS') },
            { id: 'cc-jis', label: 'JISに変換', action: () => handleConvertEncoding('ISO-2022-JP') },
            { id: 'cc-euc', label: 'EUCに変換', action: () => handleConvertEncoding('EUC-JP') },
            { id: 'cc-unicode', label: 'Unicodeに変換', action: () => handleConvertEncoding('UTF-16LE') },
            { id: 'cc-unicode-be', label: 'UnicodeBEに変換', action: () => handleConvertEncoding('UTF-16BE') },
            { id: 'cc-utf8', label: 'UTF-8に変換', action: () => handleConvertEncoding('UTF-8') },
            { id: 'cc-utf8-bom', label: 'UTF-8(BOM付)に変換', action: () => handleConvertEncoding('UTF-8-BOM') },
            { id: 'cc-sep1', label: '', separator: true },
            { id: 'cc-crlf', label: 'CRLFに変換', action: () => handleConvertLineEnding('CRLF') },
            { id: 'cc-lf', label: 'LFに変換', action: () => handleConvertLineEnding('LF') },
            { id: 'cc-cr', label: 'CRに変換', action: () => handleConvertLineEnding('CR') },
            { id: 'cc-sep2', label: '', separator: true },
            { id: 'cc-dialog', label: '文字コード・改行指定...', action: () => setIsEncodingOpen(true) },
          ],
        },
      ],
    },
    {
      title: '検索',
      accessKey: 'S',
      items: [
        { id: 'find', label: '検索(F)...', shortcut: 'Ctrl+F', icon: <FindIcon size={16} />, action: () => { setIsReplaceMode(false); setIsSearchOpen(true); } },
        { id: 'find-next', label: '次を検索(N)', shortcut: 'F3', icon: <FindNextIcon size={16} />, action: () => handleFindNext() },
        { id: 'find-prev', label: '前を検索(P)', shortcut: 'Shift+F3', icon: <FindPrevIcon size={16} />, action: () => handleFindPrevious() },
        { id: 'replace', label: '置換(R)...', shortcut: 'Ctrl+R', icon: <ReplaceIcon size={16} />, action: () => { setIsReplaceMode(true); setIsSearchOpen(true); } },
        {
          id: 'toggle-search-mark',
          label: '検索マークの切替え(C)',
          shortcut: 'Ctrl+F3',
          icon: <SearchMarkIcon size={16} />,
          action: () => handleToggleSearchMark(),
        },
        { id: 'search-start-pos', label: '検索開始位置へ戻る(I)', shortcut: 'Shift+Ctrl+F3', icon: <ReturnSearchOriginIcon size={16} />, action: handleReturnSearchOrigin, disabled: !searchOriginPos },
        {
          id: 'inc-search',
          label: 'インクリメンタルサーチ(S)',
          icon: <IncSearchIcon size={16} />,
          children: [
            { id: 'inc-fwd', label: '前方インクリメンタルサーチ', shortcut: 'Ctrl+I', action: () => setIsIncSearchOpen(true) },
            { id: 'inc-bwd', label: '後方インクリメンタルサーチ', shortcut: 'Shift+Ctrl+I', action: () => setIsIncSearchOpen(true) },
          ],
        },
        { id: 's-sep1', label: '', separator: true },
        {
          id: 'bm-sub',
          label: 'ブックマーク(M)',
          children: [
            {
              id: 'bm-toggle',
              label: 'ブックマーク設定・解除(B)',
              shortcut: 'Ctrl+F2',
              icon: <BookmarkIcon size={16} />,
              action: () => handleExecuteCommand('bm-toggle'),
            },
            {
              id: 'bm-next',
              label: '次のブックマーク(N)',
              shortcut: 'F2',
              icon: <BmNextIcon size={16} />,
              action: () => handleExecuteCommand('bm-next'),
            },
            {
              id: 'bm-prev',
              label: '前のブックマーク(P)',
              shortcut: 'Shift+F2',
              icon: <BmPrevIcon size={16} />,
              action: () => handleExecuteCommand('bm-prev'),
            },
            {
              id: 'bm-clear',
              label: '全ブックマーク解除(C)',
              icon: <BmClearIcon size={16} />,
              action: () => handleExecuteCommand('bm-clear'),
            },
            { id: 'bm-extract', label: 'ブックマーク行の抽出(E)...', icon: <BookmarkIcon size={16} />, action: extractBookmarksToNewTab },
            { id: 'bm-invert', label: 'ブックマーク行の反転(I)', action: handleInvertBookmarks },
            { id: 'bm-delete', label: 'ブックマーク行の削除(D)', action: handleDeleteBookmarkedLines },
          ],
        },
        { id: 's-sep2', label: '', separator: true },
        { id: 'grep', label: 'Grep(G)...', shortcut: 'Ctrl+G', icon: <GrepIcon size={16} />, action: () => { setIsGrepReplaceMode(false); setIsGrepOpen(true); } },
        { id: 'grep-rep', label: 'Grep置換...', icon: <GrepReplaceIcon size={16} />, action: () => { setIsGrepReplaceMode(true); setIsGrepOpen(true); } },
        { id: 'jump', label: '指定行へジャンプ(J)...', shortcut: 'Ctrl+J', icon: <JumpIcon size={16} />, action: () => setIsJumpOpen(true) },
        { id: 'outline', label: 'アウトライン解析(L)...', shortcut: 'F11', icon: <OutlineIcon size={16} />, action: () => setIsOutlineOpen(true) },
        { id: 'file-tree', label: 'ファイルツリー(E)', icon: <FileTreeIcon size={16} />, action: () => setIsTreeOpen((prev) => !prev) },
        { id: 'tag-jump', label: 'タグジャンプ(T)', shortcut: 'F12', icon: <TagJumpIcon size={16} />, action: handleTagJump },
        { id: 'tag-jump-back', label: 'タグジャンプバック(B)', shortcut: 'Shift+F12', icon: <TagJumpBackIcon size={16} />, action: handleTagJumpBack },
        { id: 'tag-file-create', label: 'タグファイルの作成...', icon: <TagCreateIcon size={16} />, action: handleCreateTagsFile },
        { id: 'direct-tag-jump', label: 'ダイレクトタグジャンプ', icon: <TagJumpIcon size={16} />, action: handleTagJump, disabled: true },
        { id: 'keyword-tag-jump', label: 'キーワードを指定してタグジャンプ...', icon: <FindIcon size={16} />, action: handleKeywordTagJump, disabled: true },
        { id: 'toggle-header', label: '同名のC/C++ヘッダー(ソース)を開く(C)', shortcut: 'Shift+Ctrl+C', icon: <HeaderSourceIcon size={16} />, action: handleToggleHeaderSource, disabled: !(/\.(c|cpp|cc|cxx|h|hpp)$/i.test(currentDoc.title)) },
        { id: 's-sep3', label: '', separator: true },
        { id: 'diff-cmp', label: 'ファイル内容比較(@)...', shortcut: 'Ctrl+Enter', icon: <DiffIcon size={16} />, action: () => setIsDiffOpen(true), disabled: tabs.length <= 1 },
        { id: 'diff-show', label: 'DIFF差分表示(D)...', icon: <DiffIcon size={16} />, action: () => setIsDiffOpen(true) },
        { id: 'diff-next', label: '次の差分へ', icon: <DiffNextIcon size={16} />, action: handleDiffNext, disabled: !currentDoc.diffMarks || currentDoc.diffMarks.size === 0 },
        { id: 'diff-prev', label: '前の差分へ', icon: <DiffPrevIcon size={16} />, action: handleDiffPrev, disabled: !currentDoc.diffMarks || currentDoc.diffMarks.size === 0 },
        { id: 'diff-clear', label: '差分表示の全解除', icon: <DiffClearIcon size={16} />, action: handleDiffClear, disabled: !currentDoc.diffMarks || currentDoc.diffMarks.size === 0 },
        { id: 's-sep4', label: '', separator: true },
        { id: 'match-bracket', label: '対括弧の検索([)', shortcut: 'Ctrl+[', icon: <BracketMatchIcon size={16} />, action: handleMatchBracket },
      ],
    },
    {
      title: 'ツール',
      accessKey: 'T',
      items: [
        {
          id: 'macro-rec',
          label: isRecordingMacro ? 'キーマクロの記録終了(M)' : 'キーマクロの記録開始(M)',
          shortcut: 'Ctrl+Shift+M',
          icon: <MacroRecIcon size={16} />,
          action: toggleMacroRecording,
        },
        { id: 'macro-save', label: 'キーマクロの保存(S)...', icon: <SaveIcon size={16} />, action: () => setIsMacroOpen(true) },
        { id: 'macro-load', label: 'キーマクロの読み込み(L)...', icon: <OpenIcon size={16} />, action: handleLoadKeyMacroFile },
        { id: 'macro-play', label: 'キーマクロの実行(E)', shortcut: 'Ctrl+Shift+L', icon: <MacroPlayIcon size={16} />, action: executeRecordedMacro },
        { id: 't-sep1', label: '', separator: true },
        {
          id: 'macro-list-sub',
          label: 'マクロ(A)',
          children:
            commonSettings.macros.length > 0
              ? commonSettings.macros.map((m) => ({
                  id: `macro-run-${m.id}`,
                  label: `${m.id}: ${m.name || '(名称未設定)'}${m.shortcut ? `\t${m.shortcut}` : ''}`,
                  action: () => executeRegisteredMacro(m),
                }))
              : [{ id: 'no-macro', label: '(登録マクロなし)', disabled: true }],
        },
        { id: 'macro-manage', label: 'マクロの実行・管理...', action: () => setIsMacroOpen(true) },
        {
          id: 'macro-register',
          label: 'マクロ登録(R)...',
          action: () => {
            setCommonSettingInitialTab('macro');
            setIsCommonSettingsOpen(true);
          },
        },
        { id: 'external-tool', label: '外部コマンド実行(X)...', action: () => setIsExternalToolOpen(true) },
        { id: 't-sep2', label: '', separator: true },
        { id: 'export-ini', label: '設定のエクスポート (sakura.ini)...', icon: <ExportIniIcon size={16} />, action: handleExportIni },
        { id: 'import-ini', label: '設定のインポート (sakura.ini)...', icon: <ImportIniIcon size={16} />, action: handleImportIni },
      ],
    },
    {
      title: '設定',
      accessKey: 'O',
      items: [
        {
          id: 'toggle-toolbar',
          label: commonSettings.toolbar.showToolbar ? '表示中のツールバーを隠す(T)' : 'ツールバーを表示(T)',
          shortcut: 'Ctrl+1',
          checked: commonSettings.toolbar.showToolbar,
          action: () =>
            setCommonSettings((prev) => ({
              ...prev,
              toolbar: { ...prev.toolbar, showToolbar: !prev.toolbar.showToolbar },
            })),
        },
        {
          id: 'toggle-fnkey',
          label: commonSettings.functionKey?.showFunctionKey ? '表示中のファンクションキーを隠す(K)' : 'ファンクションキーを表示(K)',
          shortcut: 'Ctrl+2',
          icon: <FnKeyIcon size={16} />,
          checked: !!commonSettings.functionKey?.showFunctionKey,
          action: () =>
            setCommonSettings((prev) => ({
              ...prev,
              functionKey: {
                ...prev.functionKey,
                showFunctionKey: !prev.functionKey?.showFunctionKey,
                position: prev.functionKey?.position || 'bottom',
              },
            })),
        },
        {
          id: 'toggle-tabbar',
          label: commonSettings.tabbar.showTabbar ? '表示中のタブバーを隠す(M)' : 'タブバーを表示(M)',
          checked: commonSettings.tabbar.showTabbar,
          action: () =>
            setCommonSettings((prev) => ({
              ...prev,
              tabbar: { ...prev.tabbar, showTabbar: !prev.tabbar.showTabbar },
            })),
        },
        {
          id: 'toggle-statusbar',
          label: commonSettings.statusbar.showStatusbar ? '表示中のステータスバーを隠す(S)' : 'ステータスバーを表示(S)',
          shortcut: 'Ctrl+3',
          checked: commonSettings.statusbar.showStatusbar,
          action: () =>
            setCommonSettings((prev) => ({
              ...prev,
              statusbar: { ...prev.statusbar, showStatusbar: !prev.statusbar.showStatusbar },
            })),
        },
        {
          id: 'toggle-minimap',
          label: showMiniMap ? '表示中のミニマップを隠す(N)' : 'ミニマップを表示(N)',
          icon: <MiniMapIcon size={16} />,
          checked: showMiniMap,
          action: () => setShowMiniMap((prev) => !prev),
        },
        { id: 'o-sep1', label: '', separator: true },
        {
          id: 'type-list',
          label: 'タイプ別設定一覧(L)...',
          shortcut: 'Ctrl+4',
          icon: <TypeListIcon size={16} />,
          action: () => setIsTypeListOpen(true),
        },
        {
          id: 'type-settings',
          label: 'タイプ別設定(Y)...',
          shortcut: 'Ctrl+5',
          icon: <TypeSettingsIcon size={16} />,
          action: () => {
            setEditingTypeItem(activeTypeSetting);
            setTypeSettingInitialTab('screen');
            setIsTypeSettingsOpen(true);
          },
        },
        {
          id: 'common-settings',
          label: '共通設定(C)...',
          shortcut: 'Ctrl+6',
          icon: <CommonSettingsIcon size={16} />,
          action: () => {
            setCommonSettingInitialTab('general');
            setIsCommonSettingsOpen(true);
          },
        },
        {
          id: 'font-dialog',
          label: 'フォント設定(F)...',
          shortcut: 'Ctrl+7',
          icon: <FontIcon size={16} />,
          action: () => setIsFontOpen(true),
        },
        {
          id: 'history-manage',
          label: '履歴の管理(O)...',
          icon: <HistoryIcon size={16} />,
          action: () => setIsHistoryOpen(true),
        },
        { id: 'o-sep2', label: '', separator: true },
        {
          id: 'wrap-method',
          label: '折り返し方法(X)',
          children: [
            {
              id: 'wrap-none',
              label: '折り返さない(X)',
              shortcut: 'Ctrl+Alt+X',
              checked: activeTypeSetting.wrapConfig.wrapMode === 'none',
              action: () => {
                const updated = {
                  ...activeTypeSetting,
                  wrapConfig: { ...activeTypeSetting.wrapConfig, wrapMode: 'none' as const },
                };
                setTypeSettingsList((prev) => prev.map((t) => (t.id === activeTypeId ? updated : t)));
              },
            },
            {
              id: 'wrap-col',
              label: '指定桁で折り返す(S)',
              shortcut: 'Ctrl+Alt+S',
              icon: <WrapColIcon size={16} />,
              checked: activeTypeSetting.wrapConfig.wrapMode === 'column',
              action: () => {
                const updated = {
                  ...activeTypeSetting,
                  wrapConfig: { ...activeTypeSetting.wrapConfig, wrapMode: 'column' as const },
                };
                setTypeSettingsList((prev) => prev.map((t) => (t.id === activeTypeId ? updated : t)));
              },
            },
            {
              id: 'wrap-right',
              label: '右端で折り返す(W)',
              shortcut: 'Ctrl+Alt+W',
              icon: <WrapRightIcon size={16} />,
              checked: activeTypeSetting.wrapConfig.wrapMode === 'window',
              action: () => {
                const updated = {
                  ...activeTypeSetting,
                  wrapConfig: { ...activeTypeSetting.wrapConfig, wrapMode: 'window' as const },
                };
                setTypeSettingsList((prev) => prev.map((t) => (t.id === activeTypeId ? updated : t)));
              },
            },
          ],
        },
        {
          id: 'wrap-column-count',
          label: `折り返し桁数: ${activeTypeSetting.wrapConfig.wrapColumn} 桁（${
            activeTypeSetting.wrapConfig.wrapMode === 'window'
              ? '右端'
              : activeTypeSetting.wrapConfig.wrapMode === 'none'
              ? '折り返さない'
              : '指定桁'
          }）(W)`,
          shortcut: 'Ctrl+Alt+U',
          icon: <WrapLengthIcon size={16} />,
          action: () => {
            const input = prompt(
              '折り返し桁数を入力してください (10 - 1000):',
              activeTypeSetting.wrapConfig.wrapColumn.toString()
            );
            const val = parseInt(input || '', 10);
            if (!isNaN(val) && val >= 10 && val <= 1000) {
              const updated = {
                ...activeTypeSetting,
                wrapConfig: { ...activeTypeSetting.wrapConfig, wrapColumn: val, wrapMode: 'column' as const },
              };
              setTypeSettingsList((prev) => prev.map((t) => (t.id === activeTypeId ? updated : t)));
            }
          },
        },
        {
          id: 'char-count-method',
          label: '文字カウント方法(B)',
          icon: <CharCountIcon size={16} />,
          action: () => {
            alert(
              `【文字カウント情報】\n` +
              `総文字数: ${currentDoc.buffer.getText(currentDoc.lineEnding).length} 文字\n` +
              `総行数: ${currentDoc.buffer.getLineCount()} 行\n` +
              `選択中: ${selectedInfo.chars} 文字 (${selectedInfo.lines} 行)`
            );
          },
        },
        { id: 'o-sep3', label: '', separator: true },
        {
          id: 'toggle-overstrike',
          label: '挿入／上書きモード切り替え(I)',
          shortcut: 'Ins',
          checked: !commonSettings.general.overstrike,
          action: () =>
            setCommonSettings((prev) => ({
              ...prev,
              general: { ...prev.general, overstrike: !prev.general.overstrike },
            })),
        },
        {
          id: 'toggle-viewmode',
          label: 'ビューモード(R)',
          icon: <ViewModeIcon size={16} />,
          checked: !!currentDoc.isReadOnly,
          action: () => updateCurrentDoc((d) => ({ ...d, isReadOnly: !d.isReadOnly })),
        },
        {
          id: 'toggle-keyword-help',
          label: 'キーワードヘルプ自動表示する(H)',
          icon: <KeyHelpIcon size={16} />,
          checked: showKeywordHelp,
          action: () => setShowKeywordHelp((prev) => !prev),
        },
        {
          id: 'code-change',
          label: '文字コードセット指定(A)...',
          icon: <CharCodeSetIcon size={16} />,
          action: () => setIsEncodingOpen(true),
        },
        {
          id: 'input-line-ending',
          label: '入力改行コード指定(E)',
          children: [
            {
              id: 'line-ending-crlf',
              label: '入力改行コード指定(CRLF)',
              checked: currentDoc.lineEnding === 'CRLF',
              action: () => handleConvertLineEnding('CRLF'),
            },
            {
              id: 'line-ending-lf',
              label: '入力改行コード指定(LF)',
              icon: <LfIcon size={16} />,
              checked: currentDoc.lineEnding === 'LF',
              action: () => handleConvertLineEnding('LF'),
            },
            {
              id: 'line-ending-cr',
              label: '入力改行コード指定(CR)',
              icon: <CrIcon size={16} />,
              checked: currentDoc.lineEnding === 'CR',
              action: () => handleConvertLineEnding('CR'),
            },
          ],
        },
      ],
    },
    {
      title: 'ウィンドウ',
      accessKey: 'W',
      items: [
        { id: 'split-v', label: '縦に分割(V)', icon: <WindowSplitIcon size={16} />, action: () => setSplitMode('vertical') },
        { id: 'split-h', label: '横に分割(H)', icon: <WindowSplitIcon size={16} />, action: () => setSplitMode('horizontal') },
        { id: 'split-quad', label: '4分割(4)', icon: <SplitQuadIcon size={16} />, action: () => setSplitMode('quad') },
        { id: 'split-clear', label: '分割解除(R)', icon: <CloseIcon size={16} />, action: () => setSplitMode('none') },
        { id: 'w-sep1', label: '', separator: true },
        {
          id: 'next-tab',
          label: '次のタブ',
          shortcut: 'Ctrl+Tab',
          icon: <NewWinIcon size={16} />,
          action: () => {
            const idx = tabs.findIndex((t) => t.id === activeTabId);
            const next = tabs[(idx + 1) % tabs.length];
            setActiveTabId(next.id);
            setActiveTypeId(next.typeSettingId || detectTypeFromFilename(next.title, next.buffer.getText()));
          },
        },
        {
          id: 'prev-tab',
          label: '前のタブ',
          shortcut: 'Shift+Ctrl+Tab',
          icon: <NewWinIcon size={16} />,
          action: () => {
            const idx = tabs.findIndex((t) => t.id === activeTabId);
            const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
            setActiveTabId(prev.id);
            setActiveTypeId(prev.typeSettingId || detectTypeFromFilename(prev.title, prev.buffer.getText()));
          },
        },
        { id: 'close-tab-win', label: '閉じる', shortcut: 'Ctrl+W', icon: <CloseIcon size={16} />, action: () => handleCloseTab(activeTabId) },
        { id: 'w-sep2', label: '', separator: true },
        ...tabs.map((tab, idx) => ({
          id: `w-tab-${tab.id}`,
          label: `${idx + 1}: ${tab.title}${tab.isModified ? ' *' : ''}`,
          checked: tab.id === activeTabId,
          action: () => {
            setActiveTabId(tab.id);
            setActiveTypeId(tab.typeSettingId || detectTypeFromFilename(tab.title, tab.buffer.getText()));
          },
        })),
      ],
    },
    {
      title: 'ヘルプ',
      accessKey: 'H',
      items: [
        { id: 'help-index', label: '目次(C)', action: () => setIsAboutOpen(true) },
        { id: 'command-list', label: 'コマンド一覧(K)...', shortcut: 'Ctrl+Shift+K', icon: <CommandListIcon size={16} />, action: () => setIsCommandListOpen(true) },
        { id: 'about', label: 'サクラエディタについて(A)...', icon: <AboutIcon size={16} />, action: () => setIsAboutOpen(true) },
      ],
    },
  ];

  // タブバー・ファイルツリー表示用の軽量タブ一覧 (カーソル移動のみで再生成しないようメモ化)
  const tabSummaryKey = tabs.map((t) => `${t.id}\u0000${t.title}\u0000${t.isModified ? 1 : 0}`).join('\u0001');
  const tabBarItems = useMemo(
    () =>
      tabSummaryKey
        .split('\u0001')
        .filter(Boolean)
        .map((entry) => {
          const [id, title, mod] = entry.split('\u0000');
          return { id, title, isModified: mod === '1' };
        }),
    [tabSummaryKey]
  );

  // 共通設定のメインメニューカスタマイズ / .mnu インポート / アイコン表示・アクセスキー括弧表示設定を反映
  const showMenuIcons = commonSettings.window.menuIcon !== false;
  const showMenuParens = commonSettings.mainMenu.showAccessKeyInParens !== false;
  const formatMenuLabel = (lbl: string) =>
    showMenuParens ? lbl : lbl.replace(/\([A-Za-z0-9]\)/, '');
  const applyMenuVisualPrefs = (items: MenuAction[]): MenuAction[] =>
    items.map((it) => ({
      ...it,
      label: formatMenuLabel(it.label),
      icon: showMenuIcons ? it.icon : undefined,
      children: it.children ? applyMenuVisualPrefs(it.children) : undefined,
    }));

  const isCustomizedMainMenu = useMemo(
    () => JSON.stringify(commonSettings.mainMenu.tree) !== JSON.stringify(DEFAULT_MAIN_MENU_TREE),
    [commonSettings.mainMenu.tree]
  );

  // ファイルツリー用のブックマーク一覧 (ツリー非表示時・カーソル移動時の毎レンダー再計算を抑止)
  const fileTreeBookmarks = useMemo(() => {
    void bookmarkVersion;
    return isTreeOpen ? currentDoc.bookmarkManager.getBookmarkedLines() : [];
  }, [isTreeOpen, currentDoc.bookmarkManager, bookmarkVersion]);

  let effectiveMenuGroups: MenuGroup[];
  if (!isCustomizedMainMenu) {
    effectiveMenuGroups = menuGroups.map((g) => ({
      ...g,
      items: applyMenuVisualPrefs(g.items),
    }));
  } else {
    const actionMap = new Map<string, MenuAction>();
    const collectActions = (items: MenuAction[]) => {
      for (const it of items) {
        if (it.id && !it.separator) actionMap.set(it.id, it);
        if (it.children) collectActions(it.children);
      }
    };
    for (const g of menuGroups) collectActions(g.items);

    const aliasMap: Record<string, string> = {
      'type-setting': 'type-settings',
      'common-setting': 'common-settings',
      'font-setting': 'font-dialog',
      'win-vsplit': 'split-v',
      'win-hsplit': 'split-h',
      'win-close-split': 'split-clear',
      'split-vh': 'split-quad',
      'bookmark-toggle': 'bm-toggle',
      'bookmark-next': 'bm-next',
      'bookmark-prev': 'bm-prev',
      'bookmark-clear': 'bm-clear',
      'search-clear': 'toggle-search-mark',
      'diff': 'diff-cmp',
      'bracket-pair': 'match-bracket',
      'macro-exec': 'macro-play',
      'macro-dialog': 'macro-load',
    };

    const convertNode = (node: MenuItemNode, idx: number): MenuAction => {
      if (node.isSeparator || node.label === '---' || node.id.startsWith('sep')) {
        return { id: `cust-mm-sep-${idx}-${node.id}`, label: '', separator: true };
      }
      const lookupId = aliasMap[node.id] || node.id;
      const baseAction = actionMap.get(lookupId);
      if (node.children && node.children.length > 0) {
        return {
          id: node.id,
          label: formatMenuLabel(node.label),
          icon: showMenuIcons ? baseAction?.icon : undefined,
          children: node.children.map((ch, cIdx) => convertNode(ch, cIdx)),
        };
      }
      if (baseAction) {
        return {
          ...baseAction,
          id: node.id,
          label: formatMenuLabel(node.label || baseAction.label),
          icon: showMenuIcons ? baseAction.icon : undefined,
        };
      }
      return {
        id: node.id,
        label: formatMenuLabel(node.label),
        action: () => handleExecuteCommand(lookupId),
      };
    };

    effectiveMenuGroups = commonSettings.mainMenu.tree.map((topNode, gIdx) => {
      const m = topNode.label.match(/^(.*?)\(([A-Za-z0-9])\)(.*)$/);
      const title = m ? `${m[1]}${m[3]}`.trim() || topNode.label : topNode.label;
      const accessKey = m ? m[2].toUpperCase() : String((gIdx + 1) % 10);
      return {
        title,
        accessKey,
        items: (topNode.children || []).map((ch, cIdx) => convertNode(ch, cIdx)),
      };
    });
  }

  const effectiveFnKeyShow =
    commonSettings.functionKey?.showFunctionKey !== false &&
    commonSettings.window.showFunctionKey !== false;
  const effectiveFnKeyPos =
    commonSettings.functionKey?.position || commonSettings.window.fnKeyPosition || 'bottom';

  // 該当行マーク (検索に一致した全行にブックマークを設定)
  const handleMarkAll = (options: SearchOptions) => {
    if (!options.query) return;
    const lineCount = currentDoc.buffer.getLineCount();
    let markCount = 0;
    for (let i = 0; i < lineCount; i++) {
      const lineText = currentDoc.buffer.getLine(i);
      let matched = false;
      if (options.isRegex) {
        try {
          const reg = new RegExp(options.query, options.matchCase ? 'g' : 'gi');
          matched = reg.test(lineText);
        } catch {}
      } else {
        matched = options.matchCase
          ? lineText.includes(options.query)
          : lineText.toLowerCase().includes(options.query.toLowerCase());
      }
      if (matched) {
        if (!currentDoc.bookmarkManager.isBookmarked(i)) {
          currentDoc.bookmarkManager.toggle(i);
        }
        markCount++;
      }
    }
    notifyBookmarkChanged();
    alert(`${markCount} 行に該当行マーク（ブックマーク）を設定しました。`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', overflow: 'hidden' }}>
      {/* ウィンドウ タイトルバー (Windows サクラエディタ完全再現) */}
      <TitleBar
        title={`${currentDoc.title}${currentDoc.isReadOnly ? ' (ビューモード)' : ''}`}
        isModified={currentDoc.isModified}
        formattedTitle={formattedWindowTitle}
      />

      {/* メニューバー (真正 Win32 アイコン・カスタム .mnu 対応) */}
      <MenuBar groups={effectiveMenuGroups} />

      {/* ツールバー (真正 Win32 アイコン付き) */}
      {commonSettings.toolbar.showToolbar && (
        <ToolBar
          onNew={handleNew}
          onNewWithType={handleNewWithType}
          onOpen={handleOpen}
          onSave={() => handleSave(false)}
          onSaveAs={() => handleSave(true)}
          onPrint={() => window.print()}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onCut={handleCut}
          onCopy={handleCopy}
          onPaste={handlePaste}
          onFind={() => {
            setIsReplaceMode(false);
            setIsSearchOpen(true);
          }}
          onFindNext={() => handleFindNext()}
          onFindPrev={() => handleFindPrevious()}
          onReplace={() => {
            setIsReplaceMode(true);
            setIsSearchOpen(true);
          }}
          onGrep={() => setIsGrepOpen(true)}
          onOutline={() => setIsOutlineOpen(true)}
          onBookmarkToggle={() => {
            currentDoc.bookmarkManager.toggle(currentDoc.cursor.line);
            notifyBookmarkChanged();
          }}
          onBookmarkPrev={() => {
            const prev = currentDoc.bookmarkManager.getPrev(currentDoc.cursor.line);
            if (prev !== null) updateCurrentDoc((d) => ({ ...d, cursor: { line: prev, column: 0 } }));
          }}
          onBookmarkNext={() => {
            const next = currentDoc.bookmarkManager.getNext(currentDoc.cursor.line, currentDoc.buffer.getLineCount());
            if (next !== null) updateCurrentDoc((d) => ({ ...d, cursor: { line: next, column: 0 } }));
          }}
          onBookmarkClear={() => {
            currentDoc.bookmarkManager.clearAll();
            notifyBookmarkChanged();
          }}
          onTypeList={() => setIsTypeListOpen(true)}
          onTypeSettings={() => {
            setEditingTypeItem(activeTypeSetting);
            setTypeSettingInitialTab('screen');
            setIsTypeSettingsOpen(true);
          }}
          onCommonSettings={() => {
            setCommonSettingInitialTab('general');
            setIsCommonSettingsOpen(true);
          }}
          canUndo={currentDoc.undoManager.canUndo()}
          canRedo={currentDoc.undoManager.canRedo()}
          canSave={currentDoc.isModified}
          canCut={!!currentDoc.selection}
          canCopy={true}
          flatButtons={commonSettings.toolbar.flatButtons}
          showTooltips={commonSettings.toolbar.showTooltips}
        />
      )}

      {/* ファンクションキーバー (上部配置の場合) */}
      {effectiveFnKeyShow && effectiveFnKeyPos === 'top' && (
        <FunctionKeyBar
          onExecuteCommand={handleExecuteCommand}
          position="top"
          groupCount={commonSettings.window.fnKeyGroupCount}
        />
      )}

      {/* タブバー (上部配置の場合) */}
      {commonSettings.tabbar.showTabbar && commonSettings.tabbar.position !== 'bottom' && (
        <TabBar
          tabs={tabBarItems}
          activeTabId={activeTabId}
          onSelectTab={(id) => {
            setActiveTabId(id);
            const doc = tabs.find((t) => t.id === id);
            if (doc) {
              setActiveTypeId(doc.typeSettingId || detectTypeFromFilename(doc.title, doc.buffer.getText()));
            }
          }}
          onCloseTab={handleCloseTab}
          onCloseOtherTabs={handleCloseOtherTabs}
          onCloseAllTabs={handleCloseAllTabs}
          onReorderTabs={handleReorderTabs}
          onSaveTab={(id) => {
            setActiveTabId(id);
            handleSave(false);
          }}
          onNewTab={handleNew}
          showCloseButton={commonSettings.tabbar.showCloseButton}
          showModifiedMarker={commonSettings.tabbar.showModifiedMarker}
          equalWidth={commonSettings.tabbar.equalWidth}
          multiLine={commonSettings.tabbar.multiLine}
          mouseWheelSwitch={commonSettings.tabbar.mouseWheelSwitch}
          position="top"
        />
      )}

      {/* メイン領域 (ファイルツリー + エディタ本体 + 分割ビュー) */}
      <div style={{ flexGrow: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>
        {/* ドッキング型ファイルツリー (左側パネル) */}
        <FileTreePanel
          isOpen={isTreeOpen}
          onClose={() => setIsTreeOpen(false)}
          tabs={tabBarItems}
          activeTabId={activeTabId}
          onSelectTab={(id) => {
            setActiveTabId(id);
            const doc = tabs.find((t) => t.id === id);
            if (doc) setActiveTypeId(doc.typeSettingId || detectTypeFromFilename(doc.title, doc.buffer.getText()));
          }}
          bookmarkedLines={fileTreeBookmarks}
          onJumpToLine={(line) => updateCurrentDoc((d) => ({ ...d, cursor: { line: line - 1, column: 0 } }))}
        />

        {/* エディタ分割コンテナ */}
        <div
          style={{
            flexGrow: 1,
            display: 'flex',
            flexDirection: splitMode === 'horizontal' ? 'column' : 'row',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          {splitMode === 'quad' ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              {/* 上段 (Pane 1 & Pane 2) */}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'row', overflow: 'hidden' }}>
                <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
                  <EditorView
                    key={`${currentDoc.id}-quad-1`}
                    buffer={currentDoc.buffer}
                    settings={activeTypeSetting}
                    cursor={currentDoc.cursor}
                    selection={currentDoc.selection}
                    diffMarks={currentDoc.diffMarks}
                    readOnly={!!currentDoc.isReadOnly}
                    onCursorChange={(pos, vCol, charCode) => {
                      updateCurrentDoc((d) => ({ ...d, cursor: pos }));
                      setVisualCol(vCol);
                      setCurrentCharCode(charCode);
                    }}
                    onSelectionChange={(sel) => updateCurrentDoc((d) => ({ ...d, selection: sel }))}
                    onBeforeChange={pushUndoState}
                    onContentChange={() => {
                      updateCurrentDoc((d) => ({ ...d, isModified: true }));
                    }}
                    onUndo={handleUndo}
                    onRedo={handleRedo}
                    inputBridgeRef={inputBridgeRef}
                    bookmarkManager={currentDoc.bookmarkManager}
                    searchHighlight={searchHighlight}
                    onClearSearchHighlight={() => setSearchHighlight(null)}
                    onOpenSearch={() => { setIsReplaceMode(false); setIsSearchOpen(true); }}
                    onOpenReplace={() => { setIsReplaceMode(true); setIsSearchOpen(true); }}
                    onFindNext={() => handleFindNext()}
                    onFindPrev={() => handleFindPrevious()}
                    onOpenProperty={() => setIsPropertyOpen(true)}
                    onToggleOverstrike={() =>
                      setCommonSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, overstrike: !prev.general.overstrike },
                      }))
                    }
                    onOpenIncrementalSearch={(back) => { setIsIncSearchOpen(true); if (back) handleIncSearchPrev(); }}
                    onLineDoubleClick={handleJumpFromGrepOrTag}
                    zoomPercent={zoomPercent}
                    onZoomChange={(delta) => setZoomPercent((prev) => Math.min(300, Math.max(50, prev + delta * 10)))}
                    isOverstrike={commonSettings.general.overstrike}
                    freeCursor={commonSettings.general.freeCursor}
                    showModifiedGutter={commonSettings.general.showModifiedGutter}
                    commonKeywordSets={commonSettings.keyword.sets}
                    onSave={() => handleSave(false)}
                    onOpenJump={() => setIsJumpOpen(true)}
                    onRecordMacroCommand={handleRecordMacroCommand}
                    showHScrollbar={commonSettings.window.showHScrollbar}
                    rulerHeight={commonSettings.window.rulerHeight}
                    bookmarkVersion={bookmarkVersion}
                    onBookmarkChange={notifyBookmarkChanged}
                    customContextMenu={commonSettings.custMenu.menus[1]}
                    onExecuteContextCommand={handleExecuteCommand}
                    wheelScrollLines={commonSettings.general.scrollLines}
                    wheelPageModifier={commonSettings.general.wheelPageScrollModifier}
                    wheelHorizModifier={commonSettings.general.wheelHorizontalScrollModifier}
                    customKeyBindings={commonSettings.keyBindings}
                    syncedScrollTop={commonSettings.window.syncSplitVScroll ? paneScrolls.topRowV : undefined}
                    syncedScrollLeft={commonSettings.window.syncSplitHScroll ? paneScrolls.leftColH : undefined}
                    onScrollViewport={(top, left) =>
                      setPaneScrolls((p) =>
                        p.topRowV === top && p.leftColH === left ? p : { ...p, topRowV: top, leftColH: left }
                      )
                    }
                  />
                </div>
                <div style={{ backgroundColor: '#808080', width: '4px', cursor: 'col-resize', zIndex: 5 }} />
                <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
                  <EditorView
                    key={`${currentDoc.id}-quad-2`}
                    buffer={currentDoc.buffer}
                    settings={activeTypeSetting}
                    cursor={cursor2}
                    selection={selection2}
                    diffMarks={currentDoc.diffMarks}
                    readOnly={!!currentDoc.isReadOnly}
                    onCursorChange={(pos) => setCursor2(pos)}
                    onSelectionChange={(sel) => setSelection2(sel)}
                    onBeforeChange={pushUndoState}
                    onContentChange={() => {
                      updateCurrentDoc((d) => ({ ...d, isModified: true }));
                    }}
                    onUndo={handleUndo}
                    onRedo={handleRedo}
                    inputBridgeRef={inputBridgeRef2}
                    bookmarkManager={currentDoc.bookmarkManager}
                    searchHighlight={searchHighlight}
                    onClearSearchHighlight={() => setSearchHighlight(null)}
                    onOpenSearch={() => { setIsReplaceMode(false); setIsSearchOpen(true); }}
                    onOpenReplace={() => { setIsReplaceMode(true); setIsSearchOpen(true); }}
                    onFindNext={() => handleFindNext()}
                    onFindPrev={() => handleFindPrevious()}
                    onOpenProperty={() => setIsPropertyOpen(true)}
                    onToggleOverstrike={() =>
                      setCommonSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, overstrike: !prev.general.overstrike },
                      }))
                    }
                    onOpenIncrementalSearch={(back) => { setIsIncSearchOpen(true); if (back) handleIncSearchPrev(); }}
                    onLineDoubleClick={handleJumpFromGrepOrTag}
                    zoomPercent={zoomPercent}
                    onZoomChange={(delta) => setZoomPercent((prev) => Math.min(300, Math.max(50, prev + delta * 10)))}
                    isOverstrike={commonSettings.general.overstrike}
                    freeCursor={commonSettings.general.freeCursor}
                    showModifiedGutter={commonSettings.general.showModifiedGutter}
                    commonKeywordSets={commonSettings.keyword.sets}
                    onSave={() => handleSave(false)}
                    onOpenJump={() => setIsJumpOpen(true)}
                    onRecordMacroCommand={handleRecordMacroCommand}
                    showHScrollbar={commonSettings.window.showHScrollbar}
                    rulerHeight={commonSettings.window.rulerHeight}
                    bookmarkVersion={bookmarkVersion}
                    onBookmarkChange={notifyBookmarkChanged}
                    customContextMenu={commonSettings.custMenu.menus[1]}
                    onExecuteContextCommand={handleExecuteCommand}
                    wheelScrollLines={commonSettings.general.scrollLines}
                    wheelPageModifier={commonSettings.general.wheelPageScrollModifier}
                    wheelHorizModifier={commonSettings.general.wheelHorizontalScrollModifier}
                    customKeyBindings={commonSettings.keyBindings}
                    syncedScrollTop={commonSettings.window.syncSplitVScroll ? paneScrolls.topRowV : undefined}
                    syncedScrollLeft={commonSettings.window.syncSplitHScroll ? paneScrolls.rightColH : undefined}
                    onScrollViewport={(top, left) =>
                      setPaneScrolls((p) =>
                        p.topRowV === top && p.rightColH === left ? p : { ...p, topRowV: top, rightColH: left }
                      )
                    }
                  />
                </div>
              </div>

              {/* 水平スプリッター */}
              <div style={{ backgroundColor: '#808080', height: '4px', cursor: 'row-resize', zIndex: 5 }} />

              {/* 下段 (Pane 3 & Pane 4) */}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'row', overflow: 'hidden' }}>
                <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
                  <EditorView
                    key={`${currentDoc.id}-quad-3`}
                    buffer={currentDoc.buffer}
                    settings={activeTypeSetting}
                    cursor={cursor3}
                    selection={selection3}
                    diffMarks={currentDoc.diffMarks}
                    readOnly={!!currentDoc.isReadOnly}
                    onCursorChange={(pos) => setCursor3(pos)}
                    onSelectionChange={(sel) => setSelection3(sel)}
                    onBeforeChange={pushUndoState}
                    onContentChange={() => {
                      updateCurrentDoc((d) => ({ ...d, isModified: true }));
                    }}
                    onUndo={handleUndo}
                    onRedo={handleRedo}
                    inputBridgeRef={inputBridgeRef3}
                    bookmarkManager={currentDoc.bookmarkManager}
                    searchHighlight={searchHighlight}
                    onClearSearchHighlight={() => setSearchHighlight(null)}
                    onOpenSearch={() => { setIsReplaceMode(false); setIsSearchOpen(true); }}
                    onOpenReplace={() => { setIsReplaceMode(true); setIsSearchOpen(true); }}
                    onFindNext={() => handleFindNext()}
                    onFindPrev={() => handleFindPrevious()}
                    onOpenProperty={() => setIsPropertyOpen(true)}
                    onToggleOverstrike={() =>
                      setCommonSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, overstrike: !prev.general.overstrike },
                      }))
                    }
                    onOpenIncrementalSearch={(back) => { setIsIncSearchOpen(true); if (back) handleIncSearchPrev(); }}
                    onLineDoubleClick={handleJumpFromGrepOrTag}
                    zoomPercent={zoomPercent}
                    onZoomChange={(delta) => setZoomPercent((prev) => Math.min(300, Math.max(50, prev + delta * 10)))}
                    isOverstrike={commonSettings.general.overstrike}
                    freeCursor={commonSettings.general.freeCursor}
                    showModifiedGutter={commonSettings.general.showModifiedGutter}
                    commonKeywordSets={commonSettings.keyword.sets}
                    onSave={() => handleSave(false)}
                    onOpenJump={() => setIsJumpOpen(true)}
                    onRecordMacroCommand={handleRecordMacroCommand}
                    showHScrollbar={commonSettings.window.showHScrollbar}
                    rulerHeight={commonSettings.window.rulerHeight}
                    bookmarkVersion={bookmarkVersion}
                    onBookmarkChange={notifyBookmarkChanged}
                    customContextMenu={commonSettings.custMenu.menus[1]}
                    onExecuteContextCommand={handleExecuteCommand}
                    wheelScrollLines={commonSettings.general.scrollLines}
                    wheelPageModifier={commonSettings.general.wheelPageScrollModifier}
                    wheelHorizModifier={commonSettings.general.wheelHorizontalScrollModifier}
                    customKeyBindings={commonSettings.keyBindings}
                    syncedScrollTop={commonSettings.window.syncSplitVScroll ? paneScrolls.bottomRowV : undefined}
                    syncedScrollLeft={commonSettings.window.syncSplitHScroll ? paneScrolls.leftColH : undefined}
                    onScrollViewport={(top, left) =>
                      setPaneScrolls((p) =>
                        p.bottomRowV === top && p.leftColH === left ? p : { ...p, bottomRowV: top, leftColH: left }
                      )
                    }
                  />
                </div>
                <div style={{ backgroundColor: '#808080', width: '4px', cursor: 'col-resize', zIndex: 5 }} />
                <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
                  <EditorView
                    key={`${currentDoc.id}-quad-4`}
                    buffer={currentDoc.buffer}
                    settings={activeTypeSetting}
                    cursor={cursor4}
                    selection={selection4}
                    diffMarks={currentDoc.diffMarks}
                    readOnly={!!currentDoc.isReadOnly}
                    onCursorChange={(pos) => setCursor4(pos)}
                    onSelectionChange={(sel) => setSelection4(sel)}
                    onBeforeChange={pushUndoState}
                    onContentChange={() => {
                      updateCurrentDoc((d) => ({ ...d, isModified: true }));
                    }}
                    onUndo={handleUndo}
                    onRedo={handleRedo}
                    inputBridgeRef={inputBridgeRef4}
                    bookmarkManager={currentDoc.bookmarkManager}
                    searchHighlight={searchHighlight}
                    onClearSearchHighlight={() => setSearchHighlight(null)}
                    onOpenSearch={() => { setIsReplaceMode(false); setIsSearchOpen(true); }}
                    onOpenReplace={() => { setIsReplaceMode(true); setIsSearchOpen(true); }}
                    onFindNext={() => handleFindNext()}
                    onFindPrev={() => handleFindPrevious()}
                    onOpenProperty={() => setIsPropertyOpen(true)}
                    onToggleOverstrike={() =>
                      setCommonSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, overstrike: !prev.general.overstrike },
                      }))
                    }
                    onOpenIncrementalSearch={(back) => { setIsIncSearchOpen(true); if (back) handleIncSearchPrev(); }}
                    onLineDoubleClick={handleJumpFromGrepOrTag}
                    zoomPercent={zoomPercent}
                    onZoomChange={(delta) => setZoomPercent((prev) => Math.min(300, Math.max(50, prev + delta * 10)))}
                    isOverstrike={commonSettings.general.overstrike}
                    freeCursor={commonSettings.general.freeCursor}
                    showModifiedGutter={commonSettings.general.showModifiedGutter}
                    commonKeywordSets={commonSettings.keyword.sets}
                    onSave={() => handleSave(false)}
                    onOpenJump={() => setIsJumpOpen(true)}
                    onRecordMacroCommand={handleRecordMacroCommand}
                    showHScrollbar={commonSettings.window.showHScrollbar}
                    rulerHeight={commonSettings.window.rulerHeight}
                    bookmarkVersion={bookmarkVersion}
                    onBookmarkChange={notifyBookmarkChanged}
                    customContextMenu={commonSettings.custMenu.menus[1]}
                    onExecuteContextCommand={handleExecuteCommand}
                    wheelScrollLines={commonSettings.general.scrollLines}
                    wheelPageModifier={commonSettings.general.wheelPageScrollModifier}
                    wheelHorizModifier={commonSettings.general.wheelHorizontalScrollModifier}
                    customKeyBindings={commonSettings.keyBindings}
                    syncedScrollTop={commonSettings.window.syncSplitVScroll ? paneScrolls.bottomRowV : undefined}
                    syncedScrollLeft={commonSettings.window.syncSplitHScroll ? paneScrolls.rightColH : undefined}
                    onScrollViewport={(top, left) =>
                      setPaneScrolls((p) =>
                        p.bottomRowV === top && p.rightColH === left ? p : { ...p, bottomRowV: top, rightColH: left }
                      )
                    }
                  />
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* ペイン 1 */}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'row', overflow: 'hidden' }}>
                <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
                  <EditorView
                    key={currentDoc.id}
                    buffer={currentDoc.buffer}
                    settings={activeTypeSetting}
                    cursor={currentDoc.cursor}
                    selection={currentDoc.selection}
                    diffMarks={currentDoc.diffMarks}
                    readOnly={!!currentDoc.isReadOnly}
                  onCursorChange={(pos, vCol, charCode) => {
                    updateCurrentDoc((d) => ({ ...d, cursor: pos }));
                    setVisualCol(vCol);
                    setCurrentCharCode(charCode);
                  }}
                  onSelectionChange={(sel) => updateCurrentDoc((d) => ({ ...d, selection: sel }))}
                  onBeforeChange={pushUndoState}
                  onContentChange={() => {
                    updateCurrentDoc((d) => ({ ...d, isModified: true }));
                  }}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  inputBridgeRef={inputBridgeRef}
                  bookmarkManager={currentDoc.bookmarkManager}
                  searchHighlight={searchHighlight}
                  onClearSearchHighlight={() => setSearchHighlight(null)}
                  onOpenSearch={() => { setIsReplaceMode(false); setIsSearchOpen(true); }}
                  onOpenReplace={() => { setIsReplaceMode(true); setIsSearchOpen(true); }}
                  onFindNext={() => handleFindNext()}
                  onFindPrev={() => handleFindPrevious()}
                  onOpenProperty={() => setIsPropertyOpen(true)}
                  onToggleOverstrike={() =>
                    setCommonSettings((prev) => ({
                      ...prev,
                      general: { ...prev.general, overstrike: !prev.general.overstrike },
                    }))
                  }
                  onOpenIncrementalSearch={(back) => { setIsIncSearchOpen(true); if (back) handleIncSearchPrev(); }}
                  onLineDoubleClick={handleJumpFromGrepOrTag}
                  zoomPercent={zoomPercent}
                  onZoomChange={(delta) => setZoomPercent((prev) => Math.min(300, Math.max(50, prev + delta * 10)))}
                  isOverstrike={commonSettings.general.overstrike}
                  freeCursor={commonSettings.general.freeCursor}
                  showModifiedGutter={commonSettings.general.showModifiedGutter}
                  commonKeywordSets={commonSettings.keyword.sets}
                  onSave={() => handleSave(false)}
                  onOpenJump={() => setIsJumpOpen(true)}
                  onRecordMacroCommand={handleRecordMacroCommand}
                  showHScrollbar={commonSettings.window.showHScrollbar}
                  rulerHeight={commonSettings.window.rulerHeight}
                  bookmarkVersion={bookmarkVersion}
                  onBookmarkChange={notifyBookmarkChanged}
                  customContextMenu={commonSettings.custMenu.menus[1]}
                  onExecuteContextCommand={handleExecuteCommand}
                  wheelScrollLines={commonSettings.general.scrollLines}
                  wheelPageModifier={commonSettings.general.wheelPageScrollModifier}
                  wheelHorizModifier={commonSettings.general.wheelHorizontalScrollModifier}
                  customKeyBindings={commonSettings.keyBindings}
                  syncedScrollTop={
                    splitMode === 'vertical' && commonSettings.window.syncSplitVScroll
                      ? paneScrolls.topRowV
                      : undefined
                  }
                  syncedScrollLeft={
                    splitMode !== 'none' && commonSettings.window.syncSplitHScroll
                      ? paneScrolls.sharedH
                      : undefined
                  }
                  onScrollViewport={(top, left) => {
                    if (splitMode === 'none') return;
                    setPaneScrolls((p) =>
                      p.topRowV === top && p.sharedH === left ? p : { ...p, topRowV: top, sharedH: left }
                    );
                  }}
                />
              </div>
              {showMiniMap && (
                <MiniMapPanel
                  buffer={currentDoc.buffer}
                  cursor={currentDoc.cursor}
                  onNavigate={(line) =>
                    updateCurrentDoc((d) => ({
                      ...d,
                      cursor: { line, column: 0 },
                    }))
                  }
                />
              )}
            </div>

              {/* スプリッター & ペイン 2 (画面分割時) */}
              {splitMode !== 'none' && (
                <>
                  <div
                    style={{
                      backgroundColor: '#808080',
                      width: splitMode === 'vertical' ? '4px' : '100%',
                      height: splitMode === 'horizontal' ? '4px' : '100%',
                      cursor: splitMode === 'vertical' ? 'col-resize' : 'row-resize',
                      zIndex: 5,
                    }}
                  />
                  <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
                    <EditorView
                      key={`${currentDoc.id}-split-pane`}
                      buffer={currentDoc.buffer}
                      settings={activeTypeSetting}
                      cursor={cursor2}
                      selection={selection2}
                      diffMarks={currentDoc.diffMarks}
                      readOnly={!!currentDoc.isReadOnly}
                      onCursorChange={(pos) => setCursor2(pos)}
                      onSelectionChange={(sel) => setSelection2(sel)}
                      onBeforeChange={pushUndoState}
                      onContentChange={() => {
                        updateCurrentDoc((d) => ({ ...d, isModified: true }));
                      }}
                      onUndo={handleUndo}
                      onRedo={handleRedo}
                      inputBridgeRef={inputBridgeRef2}
                      bookmarkManager={currentDoc.bookmarkManager}
                      searchHighlight={searchHighlight}
                      onClearSearchHighlight={() => setSearchHighlight(null)}
                      onOpenSearch={() => { setIsReplaceMode(false); setIsSearchOpen(true); }}
                      onOpenReplace={() => { setIsReplaceMode(true); setIsSearchOpen(true); }}
                      onFindNext={() => handleFindNext()}
                      onFindPrev={() => handleFindPrevious()}
                      onOpenProperty={() => setIsPropertyOpen(true)}
                      onToggleOverstrike={() =>
                        setCommonSettings((prev) => ({
                          ...prev,
                          general: { ...prev.general, overstrike: !prev.general.overstrike },
                        }))
                      }
                      onOpenIncrementalSearch={(back) => { setIsIncSearchOpen(true); if (back) handleIncSearchPrev(); }}
                      onLineDoubleClick={handleJumpFromGrepOrTag}
                      zoomPercent={zoomPercent}
                      onZoomChange={(delta) => setZoomPercent((prev) => Math.min(300, Math.max(50, prev + delta * 10)))}
                      isOverstrike={commonSettings.general.overstrike}
                      freeCursor={commonSettings.general.freeCursor}
                      showModifiedGutter={commonSettings.general.showModifiedGutter}
                      commonKeywordSets={commonSettings.keyword.sets}
                      onSave={() => handleSave(false)}
                      onOpenJump={() => setIsJumpOpen(true)}
                      onRecordMacroCommand={handleRecordMacroCommand}
                      showHScrollbar={commonSettings.window.showHScrollbar}
                      rulerHeight={commonSettings.window.rulerHeight}
                      bookmarkVersion={bookmarkVersion}
                      onBookmarkChange={notifyBookmarkChanged}
                      customContextMenu={commonSettings.custMenu.menus[1]}
                      onExecuteContextCommand={handleExecuteCommand}
                      wheelScrollLines={commonSettings.general.scrollLines}
                      wheelPageModifier={commonSettings.general.wheelPageScrollModifier}
                      wheelHorizModifier={commonSettings.general.wheelHorizontalScrollModifier}
                      customKeyBindings={commonSettings.keyBindings}
                      syncedScrollTop={
                        splitMode === 'vertical' && commonSettings.window.syncSplitVScroll
                          ? paneScrolls.topRowV
                          : undefined
                      }
                      syncedScrollLeft={
                        commonSettings.window.syncSplitHScroll ? paneScrolls.sharedH : undefined
                      }
                      onScrollViewport={(top, left) =>
                        setPaneScrolls((p) =>
                          p.topRowV === top && p.sharedH === left ? p : { ...p, topRowV: top, sharedH: left }
                        )
                      }
                    />
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* タブバー (下部配置の場合) */}
      {commonSettings.tabbar.showTabbar && commonSettings.tabbar.position === 'bottom' && (
        <TabBar
          tabs={tabBarItems}
          activeTabId={activeTabId}
          onSelectTab={(id) => {
            setActiveTabId(id);
            const doc = tabs.find((t) => t.id === id);
            if (doc) {
              setActiveTypeId(doc.typeSettingId || detectTypeFromFilename(doc.title, doc.buffer.getText()));
            }
          }}
          onCloseTab={handleCloseTab}
          onCloseOtherTabs={handleCloseOtherTabs}
          onCloseAllTabs={handleCloseAllTabs}
          onReorderTabs={handleReorderTabs}
          onSaveTab={(id) => {
            setActiveTabId(id);
            handleSave(false);
          }}
          onNewTab={handleNew}
          showCloseButton={commonSettings.tabbar.showCloseButton}
          showModifiedMarker={commonSettings.tabbar.showModifiedMarker}
          equalWidth={commonSettings.tabbar.equalWidth}
          multiLine={commonSettings.tabbar.multiLine}
          mouseWheelSwitch={commonSettings.tabbar.mouseWheelSwitch}
          position="bottom"
        />
      )}

      {/* インクリメンタルサーチツールバー */}
      <IncrementalSearchBar
        isOpen={isIncSearchOpen}
        onClose={() => setIsIncSearchOpen(false)}
        query={incSearchQuery}
        onChangeQuery={handleIncSearchChange}
        onFindNext={handleIncSearchNext}
        onFindPrev={handleIncSearchPrev}
        matchCase={incSearchMatchCase}
        onChangeMatchCase={setIncSearchMatchCase}
        isRegex={incSearchIsRegex}
        onChangeIsRegex={setIncSearchIsRegex}
        matchCount={incSearchMatchCount}
      />

      {/* ファンクションキーバー (サクラエディタ標準 F1〜F12 バー・下部配置の場合) */}
      {effectiveFnKeyShow && effectiveFnKeyPos !== 'top' && (
        <FunctionKeyBar
          onExecuteCommand={handleExecuteCommand}
          position="bottom"
          groupCount={commonSettings.window.fnKeyGroupCount}
        />
      )}

      {/* ステータスバー */}
      {commonSettings.statusbar.showStatusbar && (
        <StatusBar
          cursor={currentDoc.cursor}
          visualCol={visualCol}
          totalLines={currentDoc.buffer.getLineCount()}
          selectedChars={selectedInfo.chars}
          selectedLines={selectedInfo.lines}
          encoding={currentDoc.encoding}
          lineEnding={currentDoc.lineEnding}
          isOverstrike={commonSettings.general.overstrike}
          currentCharCode={currentCharCode}
          isRecordingMacro={isRecordingMacro}
          config={commonSettings.statusbar}
          statusMessage={statusMessage}
          onPositionClick={() => setIsJumpOpen(true)}
          onEncodingClick={() => setIsEncodingOpen(true)}
          onLineEndingClick={() => setIsEncodingOpen(true)}
          onMacroRecClick={toggleMacroRecording}
          onOverstrikeClick={() =>
            setCommonSettings((prev) => ({
              ...prev,
              general: { ...prev.general, overstrike: !prev.general.overstrike },
            }))
          }
          zoomPercent={zoomPercent}
          onZoomClick={() =>
            setZoomPercent((prev) =>
              prev === 100 ? 125 : prev === 125 ? 150 : prev === 150 ? 200 : prev === 200 ? 50 : prev === 50 ? 75 : 100
            )
          }
          typeName={activeTypeSetting.name}
          onTypeClick={() => setIsTypeListOpen(true)}
        />
      )}

      {/* ダイアログ群 (静的インポート・ErrorBoundary 保護) */}
      <DialogErrorBoundary
        onReset={() => {
          setIsSearchOpen(false);
          setIsTypeListOpen(false);
          setIsTypeSettingsOpen(false);
          setEditingTypeItem(null);
          setIsCommonSettingsOpen(false);
          setIsHistoryOpen(false);
          setIsOutlineOpen(false);
          setIsPropertyOpen(false);
          setIsPageSetupOpen(false);
          setIsExternalToolOpen(false);
          setIsGrepOpen(false);
          setIsFontOpen(false);
          setIsEncodingOpen(false);
          setIsSaveAsOpen(false);
          setIsDiffOpen(false);
          setIsJumpOpen(false);
          setIsNumberingOpen(false);
          setIsMacroOpen(false);
          setIsPrintPreviewOpen(false);
          setIsCommandListOpen(false);
          setIsAboutOpen(false);
          setIsBrowsePreviewOpen(false);
          restoreEditorFocus();
        }}
      >
        <SearchDialog
          isOpen={isSearchOpen}
          isReplaceMode={isReplaceMode}
          onClose={() => { setIsSearchOpen(false); restoreEditorFocus(); }}
          onFindNext={handleFindNext}
          onFindPrevious={handleFindPrevious}
          onReplace={handleReplace}
          onReplaceAll={handleReplaceAll}
          onMarkAll={handleMarkAll}
        />

        {isTypeListOpen && (
            <TypeListDialog
              isOpen={isTypeListOpen}
              typeSettingsList={typeSettingsList}
              activeTypeId={activeTypeId}
              keywordSets={commonSettings.keyword.sets}
              onClose={() => { setIsTypeListOpen(false); restoreEditorFocus(); }}
              onSelectType={(id) => {
                setActiveTypeId(id);
              }}
              onEditType={(item) => {
                setIsTypeListOpen(false);
                setEditingTypeItem(item);
                setTypeSettingInitialTab('screen');
                setIsTypeSettingsOpen(true);
              }}
              onUpdateList={(newList) => {
                setTypeSettingsList(newList);
                try {
                  localStorage.setItem('sakura_type_settings', JSON.stringify(newList));
                } catch {}
              }}
            />
          )}

          {isTypeSettingsOpen && (
            <TypeSettingDialog
              isOpen={isTypeSettingsOpen}
              typeItem={editingTypeItem || activeTypeSetting}
              initialTab={typeSettingInitialTab}
              onClose={() => {
                setIsTypeSettingsOpen(false);
                setEditingTypeItem(null);
                restoreEditorFocus();
              }}
              onSave={(updated) => {
                const exists = typeSettingsList.some((t) => t.id === updated.id);
                const next = exists
                  ? typeSettingsList.map((t) => (t.id === updated.id ? updated : t))
                  : [...typeSettingsList, updated];
                setTypeSettingsList(next);
                try {
                  localStorage.setItem('sakura_type_settings', JSON.stringify(next));
                } catch {}
                const doc = tabs.find((t) => t.id === activeTabId) || tabs[0];
                if (doc && !doc.typeSettingId) {
                  const ext = doc.title.split('.').pop()?.toLowerCase() || '';
                  if (ext && ext !== doc.title.toLowerCase()) {
                    const matched = next.find((item) =>
                      item.extensions.split(',').map((e) => e.trim().toLowerCase()).includes(ext)
                    );
                    if (matched) {
                      setActiveTypeId(matched.id);
                    }
                  }
                }
              }}
            />
          )}

          {isCommonSettingsOpen && (
            <CommonSettingDialog
              isOpen={isCommonSettingsOpen}
              settings={commonSettings}
              typeSettingsList={typeSettingsList}
              initialTab={commonSettingInitialTab}
              onClose={() => { setIsCommonSettingsOpen(false); restoreEditorFocus(); }}
              onSave={(updated) => {
                setCommonSettings(updated);
                try {
                  localStorage.setItem('sakura_common_settings', JSON.stringify(updated));
                } catch {}
              }}
              onImportTypeSettings={(importedTypes) => {
                setTypeSettingsList(importedTypes);
                try {
                  localStorage.setItem('sakura_type_settings', JSON.stringify(importedTypes));
                } catch {}
              }}
            />
          )}

          {isHistoryOpen && (
            <HistoryManagementDialog
              isOpen={isHistoryOpen}
              onClose={() => { setIsHistoryOpen(false); restoreEditorFocus(); }}
              recentFiles={tabs.map((t) => t.title)}
              onOpenFile={(path) => {
                const found = tabs.find((t) => t.title === path);
                if (found) {
                  setActiveTabId(found.id);
                } else {
                  handleNew();
                  updateCurrentDoc((d) => ({ ...d, title: path }));
                }
              }}
            />
          )}

          {isOutlineOpen && (
            <OutlineDialog
              isOpen={isOutlineOpen}
              buffer={currentDoc.buffer}
              syntaxName={activeTypeSetting.syntaxName}
              outlineRule={activeTypeSetting.outlineRule}
              defaultOutline={activeTypeSetting.defaultOutline}
              outlineRuleFilename={activeTypeSetting.outlineRuleFilename}
              outlineRuleContent={activeTypeSetting.outlineRuleContent}
              onClose={() => { setIsOutlineOpen(false); restoreEditorFocus(); }}
              onJumpToLine={(line) => {
                updateCurrentDoc((d) => ({
                  ...d,
                  cursor: { line: line - 1, column: 0 },
                  selection: null,
                }));
              }}
            />
          )}

          {isPropertyOpen && (
            <FilePropertyDialog
              isOpen={isPropertyOpen}
              title={currentDoc.title}
              encoding={currentDoc.encoding}
              lineEnding={currentDoc.lineEnding}
              buffer={currentDoc.buffer}
              onClose={() => { setIsPropertyOpen(false); restoreEditorFocus(); }}
            />
          )}

          {isPageSetupOpen && (
            <PageSetupDialog
              isOpen={isPageSetupOpen}
              settings={pageSetup}
              onClose={() => { setIsPageSetupOpen(false); restoreEditorFocus(); }}
              onApply={(newSettings) => setPageSetup(newSettings)}
            />
          )}

          {isExternalToolOpen && (
            <ExternalToolDialog
              isOpen={isExternalToolOpen}
              onClose={() => { setIsExternalToolOpen(false); restoreEditorFocus(); }}
              onExecute={handleExecuteExternalTool}
            />
          )}

          {isGrepOpen && (
            <GrepDialog
              isOpen={isGrepOpen}
              isReplaceMode={isGrepReplaceMode}
              currentFileName={currentDoc.title}
              maxBackupGenerations={commonSettings.backup.maxGenerations}
              onClose={() => { setIsGrepOpen(false); restoreEditorFocus(); }}
              onExecuteGrep={handleExecuteGrep}
            />
          )}

          {isFontOpen && (
            <FontDialog
              isOpen={isFontOpen}
              currentFontFamily={activeTypeSetting.fontFamily}
              currentFontSize={activeTypeSetting.fontSize}
              currentBold={!!activeTypeSetting.colorSettings?.text?.bold}
              onClose={() => { setIsFontOpen(false); restoreEditorFocus(); }}
              onApply={(fontFamily, fontSize, style) => {
                // 本家サクラエディタ準拠: 共通フォントは「タイプ別フォントを使用しない」全タイプへ単一フォントとして反映
                setTypeSettingsList((prev) => {
                  const next = prev.map((t) => {
                    if (t.useTypeFont && t.id !== activeTypeId) return t;
                    const nextColors =
                      style && t.colorSettings?.text
                        ? {
                            ...t.colorSettings,
                            text: { ...t.colorSettings.text, bold: style.bold },
                          }
                        : t.colorSettings;
                    return { ...t, fontFamily, fontSize, colorSettings: nextColors };
                  });
                  try {
                    localStorage.setItem('sakura_type_settings', JSON.stringify(next));
                  } catch {}
                  return next;
                });
              }}
            />
          )}

          {isEncodingOpen && (
            <EncodingDialog
              key={`enc-dlg-${currentDoc.id}-${isEncodingOpen}`}
              isOpen={isEncodingOpen}
              currentEncoding={currentDoc.encoding}
              currentLineEnding={currentDoc.lineEnding}
              onClose={() => { setIsEncodingOpen(false); restoreEditorFocus(); }}
              onApply={(newEnc, newEnding) => {
                pushUndoState();
                currentDoc.buffer.convertAllLineEndings(newEnding);
                updateCurrentDoc((d) => ({
                  ...d,
                  encoding: newEnc,
                  lineEnding: newEnding,
                  isModified: true,
                }));
              }}
            />
          )}

          {isSaveAsOpen && (
            <SaveAsDialog
              isOpen={isSaveAsOpen}
              currentTitle={currentDoc.title}
              currentEncoding={currentDoc.encoding}
              currentLineEnding={currentDoc.lineEnding}
              onClose={() => { setIsSaveAsOpen(false); restoreEditorFocus(); }}
              onSave={handleConfirmSaveAs}
            />
          )}

          {isDiffOpen && (
            <DiffDialog
              isOpen={isDiffOpen}
              currentTitle={currentDoc.title}
              currentText={currentDoc.buffer.getText()}
              otherTabs={tabs
                .filter((t) => t.id !== activeTabId)
                .map((t) => ({ id: t.id, title: t.title, text: t.buffer.getText() }))}
              onClose={() => { setIsDiffOpen(false); restoreEditorFocus(); }}
              onJumpToLine={(line) => {
                updateCurrentDoc((d) => ({ ...d, cursor: { line: line - 1, column: 0 }, selection: null }));
              }}
              onApplyDiffMarks={(marks) => {
                updateCurrentDoc((d) => ({ ...d, diffMarks: marks }));
              }}
            />
          )}

          {isJumpOpen && (
            <JumpDialog
              isOpen={isJumpOpen}
              totalLines={currentDoc.buffer.getLineCount()}
              currentLine={currentDoc.cursor.line}
              buffer={currentDoc.buffer}
              onClose={() => { setIsJumpOpen(false); restoreEditorFocus(); }}
              onJump={(line, isCRLFLine = true) => {
                if (isRecordingMacro) {
                  macroRecorderRef.current.record(`S_Jump(${line}, ${isCRLFLine ? 1 : 0});`);
                }
                if (!isCRLFLine) {
                  // 折り返し単位の行番号ジャンプ
                  const eng = new LayoutEngine(activeTypeSetting.wrapConfig);
                  const lm = new LineMap(currentDoc.buffer, eng);
                  const totalVisual = Math.max(1, lm.getVisualLineCount());
                  const targetRow = Math.min(Math.max(0, line - 1), totalVisual - 1);
                  const span = lm.getSpan(targetRow);
                  if (span) {
                    updateCurrentDoc((d) => ({
                      ...d,
                      cursor: { line: span.logicalLine, column: span.startCharIndex },
                      selection: null,
                    }));
                    return;
                  }
                }
                const clampedLine = Math.min(
                  Math.max(0, line - 1),
                  Math.max(0, currentDoc.buffer.getLineCount() - 1)
                );
                updateCurrentDoc((d) => ({
                  ...d,
                  cursor: { line: clampedLine, column: 0 },
                  selection: null,
                }));
              }}
            />
          )}

          {isNumberingOpen && (
            <NumberingDialog
              isOpen={isNumberingOpen}
              selectedLineCount={Math.max(1, selectedInfo.lines)}
              onClose={() => { setIsNumberingOpen(false); restoreEditorFocus(); }}
              onInsert={(seq) => {
                pushUndoState();
                const eol =
                  currentDoc.lineEnding === 'LF'
                    ? '\n'
                    : currentDoc.lineEnding === 'CR'
                    ? '\r'
                    : '\r\n';
                const textToInsert = seq.join(eol);
                currentDoc.buffer.insert(currentDoc.cursor, textToInsert);
                updateCurrentDoc((d) => ({ ...d, isModified: true }));
              }}
            />
          )}

          {isMacroOpen && (
            <MacroDialog
              isOpen={isMacroOpen}
              onClose={() => { setIsMacroOpen(false); restoreEditorFocus(); }}
              lastRecordedScript={lastMacroScript}
              onScriptLoaded={(loaded) => setLastMacroScript(loaded)}
              onExecute={runMacroScript}
            />
          )}

          {isPrintPreviewOpen && (
            <PrintPreviewDialog
              isOpen={isPrintPreviewOpen}
              onClose={() => { setIsPrintPreviewOpen(false); restoreEditorFocus(); }}
              buffer={currentDoc.buffer}
              title={currentDoc.title}
              pageSetup={pageSetup}
              wrapColumn={activeTypeSetting.wrapConfig.wrapColumn}
              fontFamily={activeTypeSetting.fontFamily}
              fontSize={activeTypeSetting.fontSize}
            />
          )}

          {isCommandListOpen && (
            <CommandListDialog
              isOpen={isCommandListOpen}
              onClose={() => { setIsCommandListOpen(false); restoreEditorFocus(); }}
              onExecuteCommand={handleExecuteCommand}
            />
          )}

          {isAboutOpen && (
            <AboutDialog isOpen={isAboutOpen} onClose={() => { setIsAboutOpen(false); restoreEditorFocus(); }} />
          )}

          {isBrowsePreviewOpen && (
            <HtmlPreviewDialog
              isOpen={isBrowsePreviewOpen}
              docKey={`${currentDoc.id}:${currentDoc.title}`}
              title={currentDoc.title}
              content={currentDoc.buffer.getText()}
              onClose={() => { setIsBrowsePreviewOpen(false); restoreEditorFocus(); }}
            />
          )}
      </DialogErrorBoundary>

      <PrintDocument
        buffer={currentDoc.buffer}
        title={currentDoc.title}
        pageSetup={pageSetup}
        wrapColumn={activeTypeSetting.wrapConfig.wrapColumn}
        fontFamily={activeTypeSetting.fontFamily}
        fontSize={activeTypeSetting.fontSize}
      />

      {saveConfirmState && (
        <SaveConfirmDialog
          isOpen={true}
          title={saveConfirmState.title}
          onYes={saveConfirmState.onYes}
          onNo={saveConfirmState.onNo}
          onCancel={saveConfirmState.onCancel}
        />
      )}

      <AutoSaveRecoveryDialog
        isOpen={isRecoveryOpen}
        items={recoveryItems}
        onRecover={handleRecoverAutoSave}
        onDiscard={handleDiscardAutoSave}
        onCancel={() => {
          setIsRecoveryOpen(false);
          restoreEditorFocus();
        }}
      />

      {/* ファイルドラッグ＆ドロップ時の視覚的ガイドオーバーレイ */}
      {isDraggingOver && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 102, 204, 0.25)',
            border: '3px dashed #0066cc',
            zIndex: 999999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              padding: '16px 32px',
              backgroundColor: '#ffffff',
              boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
              borderRadius: '4px',
              fontFamily: 'var(--sakura-ui-font)',
              fontSize: '16px',
              fontWeight: 'bold',
              color: '#0066cc',
            }}
          >
            🌸 ファイルをここにドロップして開く
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
