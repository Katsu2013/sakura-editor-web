import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { TextBuffer } from './core/buffer/TextBuffer';
import { UndoManager } from './core/buffer/UndoManager';
import {
  appendOutputEntries,
  applyIndentSpace,
  applyMoveHistoryAction,
  applyUnindentSpace,
  buildColorHtmlText,
  buildCopyLinesText,
  collectTagJumpCandidates,
  computeCutLineRange,
  computeExtendBoxSelection,
  computeExtendSelection,
  computeMoveDownCursor,
  computeMoveLeftCursor,
  computeMoveRightCursor,
  computeMoveTabTargetIndex,
  computeMoveUpCursor,
  computeNextParagraphCursor,
  computePageStepLines,
  computePrevParagraphCursor,
  computeSelectedByteLength,
  computeTargetLineRange,
  computeUnindentSpaceRemovals,
  computeWordLeftCursor,
  computeWordRightCursor,
  computeWrappedLineEdgeCursor,
  decodeBase64ToText,
  decodeUuencodeToText,
  findAdjacentOutlineLine,
  findModifiedLine,
  formatDateTimePattern,
  formatKeyBindListText,
  getLineCutStartRange,
  getOrderedGroupIds,
  getWordRangeAtCursor,
  isActionableCustMenu,
  moveTabToAdjacentGroup,
  findMatchingHeaderOrSourceTabIndex,
  normalizeGroupId,
  parseCustMenuCommandIndex,
  reorderTabsByGroup,
  resolveSelectCountMode,
  runSaveTimeMacros,
  separateTabToNewGroup,
  shouldCloseSourceTabAfterTagJump,
  stepFontSizePt,
  switchAdjacentGroup,
  type TagJumpCandidate,
  type TagJumpResult,
} from './core/buffer/EditCommands';
import { LayoutEngine, type WrapConfig } from './core/layout/LayoutEngine';
import { LineMap } from './core/layout/LineMap';
import { CharEncoding } from './core/encoding/CharEncoding';
import { SearchEngine, type SearchOptions } from './core/search/SearchEngine';
import { replaceInSelection } from './core/search/SelectionReplace';
import {
  compileGrepFileFilter,
  replaceTextForGrep,
  searchLinesForGrep,
} from './core/search/GrepEngine';
import { SyntaxHighlighter, DocumentSyntaxStateTracker } from './core/syntax/SyntaxHighlighter';
import {
  sanitizeCommonSettings,
  sanitizeTypeSettingsList,
} from './core/config/SettingsValidator';
import {
  applyEditorConfigOnSave,
  editorConfigCharsetToEncoding,
  editorConfigEolToLineEnding,
  parseEditorConfig,
  resolveEditorConfig,
} from './core/config/EditorConfig';
import {
  checkConfigFileSize,
  confirmEditorFileSize,
  confirmSaveAsBackupBeforePicker,
} from './core/platform/FileLimits';
import {
  executeSafeDirectorySave,
  executeSafeSave,
  SAVE_FILE_FILTERS,
  type DirectoryHandleLike,
  type PrePreparedSavePayload,
  type SafeSavePipelineResult,
  type SaveFileFilterId,
} from './core/platform/SafeSavePipeline';
import {
  saveAllWithEntryRouting,
  saveDocumentWithEntryRouting,
  saveQuietWithEntryRouting,
} from './core/platform/SaveEntryCoordinator';
import { lineEndingLength, lineEndingToString, type CharacterEncoding, type LineEnding, type Position, type SelectionRange } from './core/buffer/types';
import { BookmarkManager, BracketMatcher } from './core/navigation/BookmarkManager';
import { TextTransform } from './core/transform/TextTransform';
import { MacroRecorder, formatSakuraMacroString } from './core/macro/MacroRecorder';
import { normalizeShortcutCombo } from './core/config/SakuraFunctionCodes';
import { SessionStore, type PersistedTabState } from './core/storage/SessionStore';
import { installDialogDragSupport } from './ui/utils/DialogDragManager';
import { installAccessKeySupport } from './ui/utils/AccessKeyManager';
import { MenuBar, type MenuAction, type MenuGroup } from './ui/components/MenuBar';
import { ToolBar } from './ui/components/ToolBar';
import { TabBar } from './ui/components/TabBar';
import { StatusBar } from './ui/components/StatusBar';
import { EditorView } from './ui/components/EditorView';
import { ContextMenu, type ContextMenuItem } from './ui/components/ContextMenu';
import type { TypeSettingTabKey } from './ui/components/Dialogs/TypeSettingDialog';
import { DEFAULT_TYPE_SETTINGS, type TypeSettingItem } from './core/config/TypeSettingsModel';
import type { CommonTabKey } from './ui/components/Dialogs/CommonSettingDialog';
import { PrintDocument } from './ui/components/PrintDocument';
import { type PageSetupSettings, DEFAULT_PAGE_SETUP_SETTINGS } from './core/print/PrintEngine';
import type { SaveAsParams } from './ui/components/Dialogs/SaveAsDialog';
import type { AutoSaveItem } from './ui/components/Dialogs/AutoSaveRecoveryDialog';
import type { ReplaceExtraOptions } from './ui/components/Dialogs/SearchDialog';
import type { GrepExecuteParams, GrepFolderSummary, GrepResultItem } from './ui/components/Dialogs/GrepDialog';
import { MacroInputDialog, MacroYesNoDialog } from './ui/components/Dialogs/MacroPromptDialogs';

const TypeSettingDialog = React.lazy(() => import('./ui/components/Dialogs/TypeSettingDialog').then((m) => ({ default: m.TypeSettingDialog })));
const TypeListDialog = React.lazy(() => import('./ui/components/Dialogs/TypeListDialog').then((m) => ({ default: m.TypeListDialog })));
const CommonSettingDialog = React.lazy(() => import('./ui/components/Dialogs/CommonSettingDialog').then((m) => ({ default: m.CommonSettingDialog })));
const SaveConfirmDialog = React.lazy(() => import('./ui/components/Dialogs/SaveConfirmDialog').then((m) => ({ default: m.SaveConfirmDialog })));
const SaveAsDialog = React.lazy(() => import('./ui/components/Dialogs/SaveAsDialog').then((m) => ({ default: m.SaveAsDialog })));
const AutoSaveRecoveryDialog = React.lazy(() => import('./ui/components/Dialogs/AutoSaveRecoveryDialog').then((m) => ({ default: m.AutoSaveRecoveryDialog })));
const SearchDialog = React.lazy(() => import('./ui/components/Dialogs/SearchDialog').then((m) => ({ default: m.SearchDialog })));
const GrepDialog = React.lazy(() => import('./ui/components/Dialogs/GrepDialog').then((m) => ({ default: m.GrepDialog })));
const EncodingDialog = React.lazy(() => import('./ui/components/Dialogs/EncodingDialog').then((m) => ({ default: m.EncodingDialog })));
const AboutDialog = React.lazy(() => import('./ui/components/Dialogs/AboutDialog').then((m) => ({ default: m.AboutDialog })));
const DiffDialog = React.lazy(() => import('./ui/components/Dialogs/DiffDialog').then((m) => ({ default: m.DiffDialog })));
const JumpDialog = React.lazy(() => import('./ui/components/Dialogs/JumpDialog').then((m) => ({ default: m.JumpDialog })));
const NumberingDialog = React.lazy(() => import('./ui/components/Dialogs/NumberingDialog').then((m) => ({ default: m.NumberingDialog })));
const MacroDialog = React.lazy(() => import('./ui/components/Dialogs/MacroDialog').then((m) => ({ default: m.MacroDialog })));
const OutlineDialog = React.lazy(() => import('./ui/components/Dialogs/OutlineDialog').then((m) => ({ default: m.OutlineDialog })));
const FilePropertyDialog = React.lazy(() => import('./ui/components/Dialogs/FilePropertyDialog').then((m) => ({ default: m.FilePropertyDialog })));
const PageSetupDialog = React.lazy(() => import('./ui/components/Dialogs/PageSetupDialog').then((m) => ({ default: m.PageSetupDialog })));
const ExternalToolDialog = React.lazy(() => import('./ui/components/Dialogs/ExternalToolDialog').then((m) => ({ default: m.ExternalToolDialog })));
const PrintPreviewDialog = React.lazy(() => import('./ui/components/Dialogs/PrintPreviewDialog').then((m) => ({ default: m.PrintPreviewDialog })));
const CommandListDialog = React.lazy(() => import('./ui/components/Dialogs/CommandListDialog').then((m) => ({ default: m.CommandListDialog })));
const FontDialog = React.lazy(() => import('./ui/components/Dialogs/FontDialog').then((m) => ({ default: m.FontDialog })));
const HtmlPreviewDialog = React.lazy(() => import('./ui/components/Dialogs/HtmlPreviewDialog').then((m) => ({ default: m.HtmlPreviewDialog })));
const CtrlCodeDialog = React.lazy(() => import('./ui/components/Dialogs/CtrlCodeDialog').then((m) => ({ default: m.CtrlCodeDialog })));
const WindowListDialog = React.lazy(() => import('./ui/components/Dialogs/WindowListDialog').then((m) => ({ default: m.WindowListDialog })));
const TagJumpListDialog = React.lazy(() => import('./ui/components/Dialogs/TagJumpListDialog').then((m) => ({ default: m.TagJumpListDialog })));
const OutputPanel = React.lazy(() => import('./ui/components/OutputPanel').then((m) => ({ default: m.OutputPanel })));
import { FileHandleStore } from './core/platform/FileHandleStore';
import { IncrementalSearchBar } from './ui/components/IncrementalSearchBar';
import { FileTreePanel } from './ui/components/FileTreePanel';
import { TitleBar } from './ui/components/TitleBar';
import { FunctionKeyBar } from './ui/components/FunctionKeyBar';
import { buildWindowMenuItems } from './ui/utils/buildWindowMenu';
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
const HistoryManagementDialog = React.lazy(() => import('./ui/components/Dialogs/HistoryManagementDialog').then((m) => ({ default: m.HistoryManagementDialog })));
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
  /** S10: 読込元または明示保存時の BOM 有無（UTF-16 BOM無し保持用） */
  hasBom?: boolean;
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
  /** タブグループID（1以上・既定は 1） */
  groupId?: number;
  /** タブ個別の折り返し一時上書き（設定メニューからの変更を共有タイプ設定へ波及させない） */
  wrapConfigOverride?: Partial<WrapConfig>;
  /** Web版拡張: EditorConfig によるタブ単位のソフトタブ上書き（手動変更を優先し再上書きしない） */
  insertSpacesForTabOverride?: boolean;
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

function getInitialNewDocEncoding(): CharacterEncoding {
  try {
    const saved = localStorage.getItem('sakura_common_settings');
    if (saved) {
      const s = sanitizeCommonSettings(JSON.parse(saved));
      return s.file.defaultEncoding === 'UTF-8' && s.file.defaultBom
        ? 'UTF-8-BOM'
        : s.file.defaultEncoding;
    }
  } catch {}
  return DEFAULT_COMMON_SETTINGS.file.defaultEncoding === 'UTF-8' && DEFAULT_COMMON_SETTINGS.file.defaultBom
    ? 'UTF-8-BOM'
    : DEFAULT_COMMON_SETTINGS.file.defaultEncoding;
}

export const App: React.FC = () => {
  // 初期ドキュメント（共通設定の既定文字コードを参照、既定 UTF-8）
  const [tabs, setTabs] = useState<TabDoc[]>(() => {
    const initEnc = getInitialNewDocEncoding();
    return [
      {
        id: 'tab-1',
        title: '(無題)1',
        buffer: new TextBuffer(SAMPLE_TEXT, 'CRLF'),
        encoding: initEnc,
        hasBom: initEnc === 'UTF-8-BOM',
        lineEnding: 'CRLF',
        isModified: false,
        cursor: { line: 0, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        undoManager: new UndoManager(100, SAMPLE_TEXT),
      },
    ];
  });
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
    const maxCount = Math.max(1, commonSettingsRef.current?.general?.fileHistoryMax || 10);
    setRecentFiles((prev) => {
      const next = [name, ...prev.filter((f) => f !== name)].slice(0, maxCount);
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

  // 起動時の自動保存リカバリ状態 (S05: 文書ID・文字コード・改行・BOMを保持して復元)
  const [recoveryItems] = useState<AutoSaveItem[]>(() => {
    PlatformService.pruneBackups(Date.now(), commonSettings.backup.maxGenerations);
    return PlatformService.listAutoSaves().map((item) => ({
      key: item.key,
      docId: item.docId,
      title: item.title,
      text: item.text,
      encoding: item.encoding,
      lineEnding: item.lineEnding,
      hasBom: item.hasBom,
    }));
  });
  const [isRecoveryOpen, setIsRecoveryOpen] = useState<boolean>(() => recoveryItems.length > 0);

  // 画面分割状態 (none, vertical, horizontal, quad) & 分割比率・スクロール同期値
  const [splitMode, setSplitMode] = useState<'none' | 'vertical' | 'horizontal' | 'quad'>('none');
  const [splitRatioX, setSplitRatioX] = useState<number>(0.5);
  const [splitRatioY, setSplitRatioY] = useState<number>(0.5);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const startSplitDrag = useCallback(
    (axis: 'x' | 'y') => (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      const rect = splitContainerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const onMove = (ev: MouseEvent) => {
        if (axis === 'x') {
          const next = Math.min(0.85, Math.max(0.15, (ev.clientX - rect.left) / rect.width));
          setSplitRatioX(next);
        } else {
          const next = Math.min(0.85, Math.max(0.15, (ev.clientY - rect.top) / rect.height));
          setSplitRatioY(next);
        }
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    []
  );
  // §5.1.2: アクティブ分割ペイン追跡 (1..4)
  const [activePaneIndex, setActivePaneIndex] = useState<1 | 2 | 3 | 4>(1);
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
    pendingAutoExecRef.current = { kind: 'open', tabId: newDoc.id };
  }, []);

  // 検索ハイライト & 直前の検索条件（C21/C24: F3・Shift+F3 および Canvas ハイライトの双方で単語単位を保持）
  const [searchHighlight, setSearchHighlight] = useState<{
    query: string;
    isRegex: boolean;
    matchCase: boolean;
    matchWholeWord?: boolean;
  } | null>(null);
  const [lastSearchOptions, setLastSearchOptions] = useState<SearchOptions | null>(null);

  // C07: Grep結果行 -> 元タブID / FileSystemFileHandle の厳密紐付けマップ (同名別フォルダー識別用)
  const grepResultMetaRef = useRef<Map<string, { tabId?: string; fileHandle?: FileSystemFileHandle; filePath?: string }>>(new Map());

  // マクロレコーダー
  const macroRecorderRef = useRef<MacroRecorder>(new MacroRecorder());
  const [isRecordingMacro, setIsRecordingMacro] = useState(false);
  const [lastMacroScript, setLastMacroScript] = useState('');

  // ステータス表示情報
  const [visualCol, setVisualCol] = useState(0);
  const [visualLineNum, setVisualLineNum] = useState(0);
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
  const [searchInitialQuery, setSearchInitialQuery] = useState('');
  const [grepInitialQuery, setGrepInitialQuery] = useState('');
  const [isTypeListOpen, setIsTypeListOpen] = useState(false);
  const [isTypeSettingsOpen, setIsTypeSettingsOpen] = useState(false);
  const [isGrepOpen, setIsGrepOpen] = useState(false);
  const [isEncodingOpen, setIsEncodingOpen] = useState(false);
  const [eolMenuState, setEolMenuState] = useState<{ isOpen: boolean; x: number; y: number }>({
    isOpen: false,
    x: 0,
    y: 0,
  });
  const [isSaveAsOpen, setIsSaveAsOpen] = useState(false);
  const [saveAsTargetDoc, setSaveAsTargetDoc] = useState<TabDoc | null>(null);
  const [putFileDialogState, setPutFileDialogState] = useState<{
    doc: TabDoc;
    suggestedName: string;
    encoding: CharacterEncoding;
    contentOverride: string;
    pathHint?: string;
    contentLabel: string;
  } | null>(null);
  const [pendingPickerRetryState, setPendingPickerRetryState] = useState<{
    doc: TabDoc;
    fileName: string;
    encoding: CharacterEncoding;
    lineEnding?: LineEnding;
    bom?: boolean;
    contentOverride?: string;
    exportOnly?: boolean;
    fileFilter?: SaveFileFilterId;
    textToSave: string;
    encoded: Uint8Array;
    snapshotVersion: number;
    message: string;
  } | null>(null);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isCtrlCodeOpen, setIsCtrlCodeOpen] = useState(false);
  const [isWindowListOpen, setIsWindowListOpen] = useState(false);
  const [isSearchBoxOpen, setIsSearchBoxOpen] = useState(false);
  const [isOutputOpen, setIsOutputOpen] = useState(false);
  const [outputLines, setOutputLines] = useState<string[]>([]);
  const [tagJumpListState, setTagJumpListState] = useState<{
    isOpen: boolean;
    symbol: string;
    candidates: TagJumpCandidate[];
  }>({ isOpen: false, symbol: '', candidates: [] });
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

  // §5.1.2: アクティブ分割ペインの入力ブリッジを取得し、ダイアログ終了後にフォーカス復帰
  const activePaneRef = useRef<1 | 2 | 3 | 4>(1);
  const effectivePane: 1 | 2 | 3 | 4 =
    splitMode === 'none'
      ? 1
      : splitMode === 'quad'
      ? activePaneIndex
      : activePaneIndex === 2
      ? 2
      : 1;
  useEffect(() => {
    activePaneRef.current = effectivePane;
  }, [effectivePane]);

  const getActiveInputBridge = useCallback((): InputBridge | null => {
    switch (activePaneRef.current) {
      case 2: return inputBridgeRef2.current || inputBridgeRef.current;
      case 3: return inputBridgeRef3.current || inputBridgeRef.current;
      case 4: return inputBridgeRef4.current || inputBridgeRef.current;
      default: return inputBridgeRef.current;
    }
  }, []);

  const restoreEditorFocus = useCallback(() => {
    setTimeout(() => {
      getActiveInputBridge()?.focus();
    }, 50);
  }, [getActiveInputBridge]);

  // C36: 印刷ページ設定の localStorage 永続化
  const [pageSetup, setPageSetup] = useState<PageSetupSettings>(() => {
    try {
      const saved = localStorage.getItem('sakura_page_setup');
      if (saved) {
        return { ...DEFAULT_PAGE_SETUP_SETTINGS, ...JSON.parse(saved) };
      }
    } catch {}
    return DEFAULT_PAGE_SETUP_SETTINGS;
  });

  // §5.4: 印刷時のみ PrintDocument をオンデマンドマウント（通常編集時の巨大 DOM 生成を完全排除）
  const [isPrinting, setIsPrinting] = useState(false);
  useEffect(() => {
    const onBeforePrint = () => setIsPrinting(true);
    const onAfterPrint = () => setIsPrinting(false);
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, []);

  const triggerPrint = useCallback(() => {
    setIsPrinting(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.print();
      });
    });
  }, []);

  // インクリメンタルサーチ状態
  const [isIncSearchOpen, setIsIncSearchOpen] = useState(false);
  const [incSearchQuery, setIncSearchQuery] = useState('');
  const [incSearchMatchCase, setIncSearchMatchCase] = useState(false);
  const [incSearchIsRegex, setIncSearchIsRegex] = useState(false);

  const inputBridgeRef = useRef<InputBridge | null>(null);

  // アクティブドキュメント
  const currentDoc = tabs.find((t) => t.id === activeTabId) || tabs[0];

  // §5.1.2: アクティブ分割ペインのカーソル・選択範囲・更新ヘルパー
  const activeCursor: Position =
    effectivePane === 2
      ? cursor2
      : effectivePane === 3
      ? cursor3
      : effectivePane === 4
      ? cursor4
      : currentDoc.cursor;
  const activeSelection: SelectionRange | null =
    effectivePane === 2
      ? selection2
      : effectivePane === 3
      ? selection3
      : effectivePane === 4
      ? selection4
      : currentDoc.selection;

  // ドキュメント更新トリガー
  const updateCurrentDoc = useCallback((updater: (doc: TabDoc) => TabDoc) => {
    // P23: 更新結果が同一参照なら tabs を置換せず不要な全体再描画を抑止
    setTabs((prev) => {
      let changed = false;
      const next = prev.map((t) => {
        if (t.id !== activeTabId) return t;
        const updated = updater(t);
        if (updated !== t) changed = true;
        return updated;
      });
      return changed ? next : prev;
    });
  }, [activeTabId]);

  const setActivePaneState = useCallback(
    (patch: { cursor?: Position; selection?: SelectionRange | null; isModified?: boolean }) => {
      if (effectivePane === 2) {
        if (patch.cursor !== undefined) setCursor2(patch.cursor);
        if (patch.selection !== undefined) setSelection2(patch.selection);
        if (patch.isModified) updateCurrentDoc((d) => ({ ...d, isModified: true }));
      } else if (effectivePane === 3) {
        if (patch.cursor !== undefined) setCursor3(patch.cursor);
        if (patch.selection !== undefined) setSelection3(patch.selection);
        if (patch.isModified) updateCurrentDoc((d) => ({ ...d, isModified: true }));
      } else if (effectivePane === 4) {
        if (patch.cursor !== undefined) setCursor4(patch.cursor);
        if (patch.selection !== undefined) setSelection4(patch.selection);
        if (patch.isModified) updateCurrentDoc((d) => ({ ...d, isModified: true }));
      } else {
        updateCurrentDoc((d) => ({
          ...d,
          ...(patch.cursor !== undefined ? { cursor: patch.cursor } : {}),
          ...(patch.selection !== undefined ? { selection: patch.selection } : {}),
          ...(patch.isModified ? { isModified: true } : {}),
        }));
      }
    },
    [effectivePane, updateCurrentDoc]
  );

  // §5.5.3: 検索・Grepダイアログを開く際の初期検索語（単一行選択またはカーソル位置の単語）を自動抽出
  const extractInitialSearchQuery = useCallback((): string => {
    if (activeSelection && !activeSelection.isBoxSelect) {
      if (activeSelection.start.line === activeSelection.end.line) {
        const line = currentDoc.buffer.getLine(activeSelection.start.line);
        const s = Math.min(activeSelection.start.column, activeSelection.end.column);
        const e = Math.max(activeSelection.start.column, activeSelection.end.column);
        const selected = line.slice(s, e);
        if (selected.length > 0 && selected.length <= 200) return selected;
      }
    }
    const lineText = currentDoc.buffer.getLine(activeCursor.line) || '';
    const col = Math.min(activeCursor.column, lineText.length);
    const isWordChar = (ch: string) => /[a-zA-Z0-9_\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/.test(ch);
    let s = col;
    let e = col;
    if (s > 0 && (s === lineText.length || !isWordChar(lineText[s])) && isWordChar(lineText[s - 1])) {
      s--;
      e = s;
    }
    while (s > 0 && isWordChar(lineText[s - 1])) s--;
    while (e < lineText.length && isWordChar(lineText[e])) e++;
    const word = lineText.slice(s, e);
    return word.length <= 200 ? word : '';
  }, [activeSelection, activeCursor, currentDoc.buffer]);

  const openSearchDialog = useCallback(
    (replaceMode: boolean) => {
      setSearchInitialQuery(extractInitialSearchQuery());
      setIsReplaceMode(replaceMode);
      setIsSearchOpen(true);
    },
    [extractInitialSearchQuery]
  );

  const openGrepDialog = useCallback(
    (replaceMode: boolean = false) => {
      setGrepInitialQuery(extractInitialSearchQuery());
      setIsGrepReplaceMode(replaceMode);
      setIsGrepOpen(true);
    },
    [extractInitialSearchQuery]
  );

  // S20: タブ切替時は分割ペイン(2〜4)のカーソル・選択を初期化し、別文書の座標を引き継がない
  useEffect(() => {
    const origin: Position = { line: 0, column: 0 };
    setCursor2(origin);
    setCursor3(origin);
    setCursor4(origin);
    setSelection2(null);
    setSelection3(null);
    setSelection4(null);
  }, [activeTabId]);

  // S20: 他ペイン編集・Undo/Redo・置換等でバッファが縮んだ場合に分割ペインのカーソル・選択を範囲内へ補正
  const paneBufferVersion = currentDoc.buffer.getVersion();
  const freeCursorForPanes = commonSettings.general.freeCursor;
  useEffect(() => {
    void paneBufferVersion;
    const buf = currentDoc.buffer;
    const lc = Math.max(1, buf.getLineCount());
    const clampPos = (p: Position): Position => {
      const line = Math.min(p.line, lc - 1);
      const len = buf.getLine(line).length;
      const column = line !== p.line ? len : freeCursorForPanes ? p.column : Math.min(p.column, len);
      return line === p.line && column === p.column ? p : { line, column };
    };
    const clampSel = (s: SelectionRange | null): SelectionRange | null =>
      !s || (s.start.line < lc && s.end.line < lc) ? s : null;
    setCursor2((p) => clampPos(p));
    setCursor3((p) => clampPos(p));
    setCursor4((p) => clampPos(p));
    setSelection2((s) => clampSel(s));
    setSelection3((s) => clampSel(s));
    setSelection4((s) => clampSel(s));
  }, [currentDoc.buffer, paneBufferVersion, freeCursorForPanes]);

  // §5.3: ダークモード / Undo上限 / ファイル履歴上限の共通設定を即時反映
  useEffect(() => {
    document.documentElement.dataset.theme = commonSettings.window.darkMode ? 'dark' : 'light';
  }, [commonSettings.window.darkMode]);

  useEffect(() => {
    const maxUndo = Math.max(1, commonSettings.edit.maxUndoCount || 100);
    tabsRef.current.forEach((t) => t.undoManager.setMaxSize(maxUndo));
  }, [commonSettings.edit.maxUndoCount]);

  useEffect(() => {
    const maxRecent = Math.max(1, commonSettings.general.fileHistoryMax || 10);
    setRecentFiles((prev) => {
      if (prev.length <= maxRecent) return prev;
      const sliced = prev.slice(0, maxRecent);
      try {
        localStorage.setItem('sakura_recent_files', JSON.stringify(sliced));
      } catch {}
      return sliced;
    });
  }, [commonSettings.general.fileHistoryMax]);

  const notifyBookmarkChanged = useCallback(() => {
    setBookmarkVersion((v) => v + 1);
    updateCurrentDoc((d) => ({ ...d }));
  }, [updateCurrentDoc]);

  // アクティブドキュメントのタイプIDおよび適用タイプ設定（各タブの typeSettingId と一時折り返し上書きを合成）
  const activeTypeId = currentDoc.typeSettingId || 'type-text';
  const baseActiveTypeSetting = useMemo(() => {
    return typeSettingsList.find((t) => t.id === activeTypeId) || typeSettingsList[0];
  }, [typeSettingsList, activeTypeId]);
  const activeTypeSetting = useMemo(() => {
    if (!currentDoc.wrapConfigOverride && currentDoc.insertSpacesForTabOverride === undefined) {
      return baseActiveTypeSetting;
    }
    return {
      ...baseActiveTypeSetting,
      ...(currentDoc.insertSpacesForTabOverride !== undefined
        ? { insertSpacesForTab: currentDoc.insertSpacesForTabOverride }
        : {}),
      ...(currentDoc.wrapConfigOverride
        ? {
            wrapConfig: {
              ...baseActiveTypeSetting.wrapConfig,
              ...currentDoc.wrapConfigOverride,
            },
          }
        : {}),
    };
  }, [baseActiveTypeSetting, currentDoc.wrapConfigOverride, currentDoc.insertSpacesForTabOverride]);

  const parsedEditorConfig = useMemo(() => {
    const ec = commonSettings.file.editorConfig;
    if (!ec?.enabled || !ec.content) return null;
    return parseEditorConfig(ec.content);
  }, [commonSettings.file.editorConfig]);

  // ファイルオープン時のみ EditorConfig を初期適用する（手動変更後は黙って上書きし続けない）
  const applyEditorConfigToNewDoc = useCallback(
    (doc: TabDoc): TabDoc => {
      if (!parsedEditorConfig) return doc;
      const resolved = resolveEditorConfig(parsedEditorConfig, doc.title);
      let nextEncoding = doc.encoding;
      let nextHasBom = doc.hasBom;
      let nextLineEnding = doc.lineEnding;
      let nextWrapOverride = doc.wrapConfigOverride ? { ...doc.wrapConfigOverride } : undefined;
      let nextInsertSpaces = doc.insertSpacesForTabOverride;

      if (resolved.charset) {
        nextEncoding = editorConfigCharsetToEncoding(resolved.charset);
        nextHasBom =
          resolved.charset === 'utf-8-bom' ||
          resolved.charset === 'utf-16le' ||
          resolved.charset === 'utf-16be';
      }
      if (resolved.endOfLine) {
        nextLineEnding = editorConfigEolToLineEnding(resolved.endOfLine);
        doc.buffer.setDefaultLineEnding(nextLineEnding);
      }
      if (resolved.indentStyle === 'tab') {
        nextInsertSpaces = false;
      } else if (resolved.indentStyle === 'space') {
        nextInsertSpaces = true;
      }
      if (resolved.tabWidth !== undefined) {
        nextWrapOverride = { ...nextWrapOverride, tabSize: resolved.tabWidth };
      }
      if (resolved.maxLineLength === 'off') {
        nextWrapOverride = { ...nextWrapOverride, wrapMode: 'none' };
      } else if (typeof resolved.maxLineLength === 'number') {
        nextWrapOverride = {
          ...nextWrapOverride,
          wrapMode: 'column',
          wrapColumn: Math.max(10, Math.min(10240, resolved.maxLineLength)),
        };
      }
      return {
        ...doc,
        encoding: nextEncoding,
        hasBom: nextHasBom,
        lineEnding: nextLineEnding,
        wrapConfigOverride: nextWrapOverride,
        insertSpacesForTabOverride: nextInsertSpaces,
      };
    },
    [parsedEditorConfig]
  );

  // P19: 4分割表示時に全ペインで構文ルールおよび構文状態トラッカーを共有し重複構築・重複スキャンを防止
  const sharedSyntaxRule = useMemo(
    () => SyntaxHighlighter.buildRuleForType(activeTypeSetting, commonSettings.keyword.sets),
    [activeTypeSetting, commonSettings.keyword.sets]
  );
  const sharedSyntaxTrackerMapRef = useRef<WeakMap<TextBuffer, DocumentSyntaxStateTracker>>(new WeakMap());
  const sharedSyntaxTracker = useMemo(() => {
    let tracker = sharedSyntaxTrackerMapRef.current.get(currentDoc.buffer);
    if (!tracker) {
      tracker = new DocumentSyntaxStateTracker();
      sharedSyntaxTrackerMapRef.current.set(currentDoc.buffer, tracker);
    }
    return tracker;
  }, [currentDoc.buffer]);
  const lastTrackedBufRef = useRef<{ buffer: TextBuffer | null; version: number }>({ buffer: null, version: -1 });
  useEffect(() => {
    const curVer = currentDoc.buffer.getVersion();
    if (lastTrackedBufRef.current.buffer !== currentDoc.buffer) {
      lastTrackedBufRef.current = { buffer: currentDoc.buffer, version: curVer };
    } else if (lastTrackedBufRef.current.version !== curVer) {
      const dirty = currentDoc.buffer.getMinDirtyLineSince(lastTrackedBufRef.current.version);
      if (dirty === 0) sharedSyntaxTracker.reset();
      else if (dirty > 0) sharedSyntaxTracker.invalidateFrom(dirty);
      lastTrackedBufRef.current.version = curVer;
    }
  });

  // 本家サクラエディタ互換タイトルバー書式展開 (§5.2.4: $x/$y 未使用時はカーソル移動で再計算しない)
  const titleFormatRaw = (commonSettings.window.activeTitleFormat || '').trim();
  const titleUsesCursor = /\$[xy]/.test(titleFormatRaw);
  const titleCursorCol = titleUsesCursor ? activeCursor.column : 0;
  const titleCursorLine = titleUsesCursor ? activeCursor.line : 0;
  const formattedWindowTitle = useMemo(() => {
    const fmt = titleFormatRaw;
    const encLabel = CharEncoding.getEncodingLabel(currentDoc.encoding);
    if (!fmt || fmt === DEFAULT_COMMON_SETTINGS.window.activeTitleFormat || fmt.startsWith('${w?{h?')) {
      return `${currentDoc.title}${currentDoc.isModified ? ' (更新)' : ''} - サクラエディタ Web (非公式) 2.4.3.7173${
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
      .replace(/\$x/g, String(titleCursorCol + 1))
      .replace(/\$y/g, String(titleCursorLine + 1))
      .split('\uE000')
      .join('$');
  }, [
    titleFormatRaw,
    currentDoc.title,
    currentDoc.isModified,
    currentDoc.isReadOnly,
    currentDoc.encoding,
    currentDoc.lineEnding,
    titleCursorCol,
    titleCursorLine,
    activeTypeSetting.name,
  ]);

  // タイトルバー・ブラウザタブタイトル同期
  useEffect(() => {
    document.title = formattedWindowTitle;
  }, [formattedWindowTitle]);

  // §5.2.2: 選択範囲文字数・行数計算（文字列確保なし O(選択行数) 集計）
  const selectedInfo = useMemo(() => {
    if (!activeSelection) return { chars: 0, lines: 0 };
    if (
      activeSelection.isBoxSelect &&
      activeSelection.boxStartCol !== undefined &&
      activeSelection.boxEndCol !== undefined
    ) {
      const sLine = Math.min(activeSelection.start.line, activeSelection.end.line);
      const eLine = Math.max(activeSelection.start.line, activeSelection.end.line);
      const sCol = Math.min(activeSelection.boxStartCol, activeSelection.boxEndCol);
      const eCol = Math.max(activeSelection.boxStartCol, activeSelection.boxEndCol);
      const lines = eLine - sLine + 1;
      const chars = lines * Math.abs(eCol - sCol);
      return { chars, lines };
    }
    const isRev =
      activeSelection.start.line > activeSelection.end.line ||
      (activeSelection.start.line === activeSelection.end.line &&
        activeSelection.start.column > activeSelection.end.column);
    const normStart = isRev ? activeSelection.end : activeSelection.start;
    const normEnd = isRev ? activeSelection.start : activeSelection.end;
    const lineCount = currentDoc.buffer.getLineCount();
    const sLine = Math.max(0, Math.min(normStart.line, lineCount - 1));
    const eLine = Math.max(sLine, Math.min(normEnd.line, lineCount - 1));
    const lines = eLine - sLine + 1;
    if (sLine === eLine) {
      const len = currentDoc.buffer.getLine(sLine).length;
      const sCol = Math.max(0, Math.min(normStart.column, len));
      const eCol = Math.max(sCol, Math.min(normEnd.column, len));
      return { chars: eCol - sCol, lines: 1 };
    }
    const eolLen = (lineIdx: number) => lineEndingLength(currentDoc.buffer.getLineEnding(lineIdx));
    const firstLen = currentDoc.buffer.getLine(sLine).length;
    let chars = Math.max(0, firstLen - Math.min(normStart.column, firstLen)) + eolLen(sLine);
    for (let l = sLine + 1; l < eLine; l++) {
      chars += currentDoc.buffer.getLine(l).length + eolLen(l);
    }
    chars += Math.min(normEnd.column, currentDoc.buffer.getLine(eLine).length);
    return { chars, lines };
  }, [activeSelection, currentDoc.buffer]);

  // §5.5.4 / P25: 行番号表示が「折り返し単位(visual)」の表示行番号は EditorView の実 LineMap から onCursorChange 経由で受け取る（全文 LineMap 再構築を廃止）

  // §5.1.3: キーワードヘルプ自動表示辞書 (.khp / 共通設定辞書 + 基本内蔵リファレンス)
  const keywordHelpLookup = useMemo(() => {
    if (!showKeywordHelp || !commonSettings.helper.useKeywordHelp) return null;
    const map = new Map<string, { word: string; description: string }>();
    const builtin: Array<[string, string]> = [
      ['function', '関数を宣言します。 function name(args) { ... }'],
      ['const', '再代入不可のブロックスコープ定数を宣言します。'],
      ['let', 'ブロックスコープのローカル変数を宣言します。'],
      ['async', 'Promise を返す非同期関数を宣言します。'],
      ['await', 'Promise の解決を待機して結果を取得します。'],
      ['interface', 'TypeScript のオブジェクト型インターフェースを定義します。'],
      ['return', '関数の実行を終了し、呼び出し元へ値を返します。'],
      ['class', 'クラス定義を開始します。'],
      ['import', '外部モジュールからシンボルを取り込みます。'],
      ['export', 'モジュールのシンボルを外部へ公開します。'],
      ['SELECT', 'SQL: テーブルから条件に一致する行を抽出します。'],
      ['INSERT', 'SQL: テーブルへ新しい行を挿入します。'],
      ['UPDATE', 'SQL: テーブルの既存行を更新します。'],
      ['DELETE', 'SQL: テーブルから条件に一致する行を削除します。'],
      ['include', 'C/C++: 指定ヘッダーファイルをプリプロセッサで取り込みます。'],
      ['S_InsText', 'サクラエディタマクロ: カーソル位置へ文字列を挿入します。'],
      ['S_SearchNext', 'サクラエディタマクロ: 下方向へ文字列を検索します。'],
      ['S_ReplaceAll', 'サクラエディタマクロ: 条件に一致する箇所をすべて置換します。'],
    ];
    for (const [w, d] of builtin) {
      map.set(w.toLowerCase(), { word: w, description: d });
    }
    const dictLines = PlatformService.getDictWords('keyword_help');
    if (dictLines && dictLines.length > 0) {
      for (const rawLine of dictLines) {
        const trimmed = rawLine.trim();
        if (!trimmed || trimmed.startsWith(';') || trimmed.startsWith('//')) continue;
        const sepIdx = rawLine.indexOf(' /// ');
        if (sepIdx > 0) {
          const left = rawLine.slice(0, sepIdx);
          const desc = rawLine.slice(sepIdx + 5).replace(/\\n/g, '\n');
          for (const kw of left.split(',')) {
            if (kw.trim()) {
              map.set(kw.trim().toLowerCase(), { word: kw.trim(), description: desc });
            }
          }
        }
      }
      for (const line of dictLines) {
        if (!line.includes('///') && line.includes('\t')) {
          const [kw, ...rest] = line.split('\t');
          if (kw.trim() && rest.length > 0) {
            map.set(kw.trim().toLowerCase(), { word: kw.trim(), description: rest.join('\t').trim() });
          }
        }
      }
    }
    return map;
  }, [showKeywordHelp, commonSettings.helper.useKeywordHelp]);

  const activeKeywordHelp = useMemo(() => {
    if (!keywordHelpLookup) return null;
    const lineText = currentDoc.buffer.getLine(activeCursor.line) || '';
    const col = Math.min(activeCursor.column, lineText.length);
    const isWordChar = (ch: string) => /[a-zA-Z0-9_$\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/.test(ch);
    let s = col;
    let e = col;
    if (s > 0 && (s === lineText.length || !isWordChar(lineText[s])) && isWordChar(lineText[s - 1])) {
      s--;
      e = s;
    }
    while (s > 0 && isWordChar(lineText[s - 1])) s--;
    while (e < lineText.length && isWordChar(lineText[e])) e++;
    const word = lineText.slice(s, e);
    if (!word) return null;
    return keywordHelpLookup.get(word.toLowerCase()) || null;
  }, [keywordHelpLookup, currentDoc.buffer, activeCursor]);

  const setActiveTypeId = useCallback((id: string) => {
    updateCurrentDoc((doc) => ({ ...doc, typeSettingId: id }));
  }, [updateCurrentDoc]);

  // アンドゥ用スナップショットの保存 (S17: 改行コード・文字コード・BOM も保持)
  const pushUndoState = useCallback(() => {
    currentDoc.undoManager.pushState({
      text: currentDoc.buffer.getText(),
      cursor: { ...activeCursor },
      selection: activeSelection ? { ...activeSelection } : null,
      lineEnding: currentDoc.lineEnding,
      encoding: currentDoc.encoding,
      hasBom: currentDoc.hasBom,
    });
  }, [currentDoc, activeCursor, activeSelection]);

  // 元に戻す (Ctrl+Z) (S17: 改行コード・文字コード・BOM も復元)
  const handleUndo = useCallback(() => {
    if (currentDoc.isReadOnly) return;
    const prev = currentDoc.undoManager.undo({
      text: currentDoc.buffer.getText(),
      cursor: { ...activeCursor },
      selection: activeSelection ? { ...activeSelection } : null,
      lineEnding: currentDoc.lineEnding,
      encoding: currentDoc.encoding,
      hasBom: currentDoc.hasBom,
    });
    if (prev) {
      if (isRecordingMacro) macroRecorderRef.current.record('S_Undo(0);');
      currentDoc.buffer.setText(prev.text);
      if (prev.lineEnding) {
        currentDoc.buffer.setDefaultLineEnding(prev.lineEnding);
      }
      const isClean = currentDoc.undoManager.isClean(prev.text);
      // S20: 復元先はアクティブペインのカーソル／選択
      setActivePaneState({ cursor: prev.cursor, selection: prev.selection });
      updateCurrentDoc((d) => ({
        ...d,
        lineEnding: prev.lineEnding ?? d.lineEnding,
        encoding: prev.encoding ?? d.encoding,
        hasBom: prev.hasBom !== undefined ? prev.hasBom : d.hasBom,
        isModified: !isClean,
      }));
    }
  }, [currentDoc, activeCursor, activeSelection, setActivePaneState, updateCurrentDoc, isRecordingMacro]);

  // やり直し (Ctrl+Y) (S17: 改行コード・文字コード・BOM も復元)
  const handleRedo = useCallback(() => {
    if (currentDoc.isReadOnly) return;
    const next = currentDoc.undoManager.redo({
      text: currentDoc.buffer.getText(),
      cursor: { ...activeCursor },
      selection: activeSelection ? { ...activeSelection } : null,
      lineEnding: currentDoc.lineEnding,
      encoding: currentDoc.encoding,
      hasBom: currentDoc.hasBom,
    });
    if (next) {
      if (isRecordingMacro) macroRecorderRef.current.record('S_Redo(0);');
      currentDoc.buffer.setText(next.text);
      if (next.lineEnding) {
        currentDoc.buffer.setDefaultLineEnding(next.lineEnding);
      }
      const isClean = currentDoc.undoManager.isClean(next.text);
      setActivePaneState({ cursor: next.cursor, selection: next.selection });
      updateCurrentDoc((d) => ({
        ...d,
        lineEnding: next.lineEnding ?? d.lineEnding,
        encoding: next.encoding ?? d.encoding,
        hasBom: next.hasBom !== undefined ? next.hasBom : d.hasBom,
        isModified: !isClean,
      }));
    }
  }, [currentDoc, activeCursor, activeSelection, setActivePaneState, updateCurrentDoc, isRecordingMacro]);

  // 切り取り (Ctrl+X / F7) - S04: クリップボード書き込み成功＋文書・版数一致確認後に削除
  const handleCut = useCallback(async () => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
      showStatusNotification('クリップボードへの書き込み API が利用できないため切り取りを中止しました');
      return;
    }
    const targetDocId = currentDoc.id;
    const targetBuffer = currentDoc.buffer;
    const expectedVersion = targetBuffer.getVersion();
    const cutSel = activeSelection;
    const cutLineIdx = activeCursor.line;
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;

    let textToCut: string;
    if (!cutSel) {
      const curLine = targetBuffer.getLine(cutLineIdx);
      const eolType = targetBuffer.getLineEnding(cutLineIdx);
      const eol = lineEndingToString(eolType);
      textToCut = curLine + eol;
    } else {
      textToCut = targetBuffer.getTextInRange(cutSel, tabSize);
    }

    try {
      await navigator.clipboard.writeText(textToCut);
    } catch {
      showStatusNotification('クリップボードへの書き込みに失敗したため本文は削除されませんでした');
      return;
    }

    // 非同期完了後に対象文書・版数・編集可否を再検証
    const latestDoc = tabsRef.current.find((t) => t.id === targetDocId);
    if (!latestDoc || latestDoc.isReadOnly || latestDoc.buffer !== targetBuffer || targetBuffer.getVersion() !== expectedVersion) {
      return;
    }

    if (!cutSel) {
      pushUndoState();
      targetBuffer.deleteLines([cutLineIdx]);
      latestDoc.bookmarkManager.adjustForLineEdit(cutLineIdx, 1, 0);
      const nextLine = Math.min(cutLineIdx, Math.max(0, targetBuffer.getLineCount() - 1));
      setActivePaneState({ cursor: { line: nextLine, column: 0 }, selection: null, isModified: true });
      if (isRecordingMacro) macroRecorderRef.current.record('S_Cut(0);');
      return;
    }

    pushUndoState();
    let newPos: Position;
    if (cutSel.isBoxSelect && cutSel.boxStartCol !== undefined && cutSel.boxEndCol !== undefined) {
      targetBuffer.deleteBox(cutSel.start.line, cutSel.end.line, cutSel.boxStartCol, cutSel.boxEndCol, tabSize);
      const sLine = Math.min(cutSel.start.line, cutSel.end.line);
      const sVCol = Math.min(cutSel.boxStartCol, cutSel.boxEndCol);
      newPos = {
        line: sLine,
        column: TextBuffer.visualColToInsertIndex(targetBuffer.getLine(sLine), sVCol, tabSize).index,
      };
    } else {
      const beforeLines = targetBuffer.getLineCount();
      const sLine = Math.min(cutSel.start.line, cutSel.end.line);
      const res = targetBuffer.deleteRange(cutSel);
      const afterLines = targetBuffer.getLineCount();
      if (afterLines !== beforeLines) {
        latestDoc.bookmarkManager.adjustForLineEdit(sLine, 1 + (beforeLines - afterLines), 1);
      }
      newPos = res.newPos;
    }
    setActivePaneState({ cursor: newPos, selection: null, isModified: true });
    if (isRecordingMacro) macroRecorderRef.current.record('S_Cut(0);');
  }, [currentDoc, activeCursor, activeSelection, setActivePaneState, activeTypeSetting, pushUndoState, isRecordingMacro, showStatusNotification]);

  // コピー (Ctrl+C / F8) - C04: 無効設定・表示行コピー・折り返し改行・選択解除対応
  const handleCopy = useCallback(async () => {
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    let textToCopy = '';
    if (activeSelection) {
      if (
        commonSettings.edit.addCrlfOnWrapCopy &&
        !activeSelection.isBoxSelect &&
        activeTypeSetting.wrapConfig.wrapMode === 'column' &&
        activeTypeSetting.wrapConfig.wrapColumn > 0
      ) {
        const eng = new LayoutEngine(activeTypeSetting.wrapConfig);
        const startL = Math.min(activeSelection.start.line, activeSelection.end.line);
        const endL = Math.max(activeSelection.start.line, activeSelection.end.line);
        const normStart =
          activeSelection.start.line < activeSelection.end.line ||
          (activeSelection.start.line === activeSelection.end.line && activeSelection.start.column <= activeSelection.end.column)
            ? activeSelection.start
            : activeSelection.end;
        const normEnd = normStart === activeSelection.start ? activeSelection.end : activeSelection.start;
        const wrappedParts: string[] = [];
        for (let li = startL; li <= endL; li++) {
          const lineText = currentDoc.buffer.getLine(li);
          const eol = lineEndingToString(currentDoc.buffer.getLineEnding(li));
          const sCol = li === startL ? normStart.column : 0;
          const eCol = li === endL ? normEnd.column : lineText.length;
          const spans = eng.layoutLogicalLine(li, lineText);
          if (spans.length <= 1) {
            wrappedParts.push(lineText.slice(sCol, eCol));
          } else {
            const subChunks: string[] = [];
            for (const sp of spans) {
              const cs = Math.max(sCol, sp.startCharIndex);
              const ce = Math.min(eCol, sp.endCharIndex);
              if (ce > cs) subChunks.push(lineText.slice(cs, ce));
            }
            wrappedParts.push(subChunks.join(eol));
          }
          if (li < endL) wrappedParts.push(eol);
        }
        textToCopy = wrappedParts.join('');
      } else {
        textToCopy = currentDoc.buffer.getTextInRange(activeSelection, tabSize);
      }
    } else {
      if (commonSettings.edit.copyLineWhenNoSelection === false) return;
      const curLineIdx = activeCursor.line;
      const eolType = currentDoc.buffer.getLineEnding(curLineIdx);
      const eol = lineEndingToString(eolType);
      const curLine = currentDoc.buffer.getLine(curLineIdx);
      if (activeTypeSetting.wrapConfig.wrapMode === 'column' && activeTypeSetting.wrapConfig.wrapColumn > 0) {
        const eng = new LayoutEngine(activeTypeSetting.wrapConfig);
        const spans = eng.layoutLogicalLine(curLineIdx, curLine);
        const hitSpan =
          spans.find((s) => activeCursor.column >= s.startCharIndex && activeCursor.column <= s.endCharIndex) ||
          spans[0];
        textToCopy = hitSpan ? curLine.slice(hitSpan.startCharIndex, hitSpan.endCharIndex) + eol : curLine + eol;
      } else {
        textToCopy = curLine + eol;
      }
    }
    try {
      await navigator.clipboard.writeText(textToCopy);
    } catch {}
    if (activeSelection && commonSettings.edit.unselectAfterCopy) {
      setActivePaneState({ selection: null });
    }
    if (isRecordingMacro) macroRecorderRef.current.record('S_Copy(0);');
  }, [
    currentDoc,
    activeCursor,
    activeSelection,
    activeTypeSetting,
    commonSettings.edit.copyLineWhenNoSelection,
    commonSettings.edit.addCrlfOnWrapCopy,
    commonSettings.edit.unselectAfterCopy,
    setActivePaneState,
    isRecordingMacro,
  ]);

  // 貼り付け (Ctrl+V / F9) - S06: 失敗時選択復元 + C08: 貼り付け改行変換設定連動
  const handlePaste = useCallback(async () => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const targetDocId = currentDoc.id;
    const targetBuffer = currentDoc.buffer;
    const expectedVersion = targetBuffer.getVersion();
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    const preserveInputEndings = !commonSettings.edit.convertEolOnPaste;
    const pasteCursor = activeCursor;
    const pasteSel = activeSelection;
    try {
      const textToPaste = await navigator.clipboard.readText();
      if (!textToPaste) return;
      const latestDoc = tabsRef.current.find((t) => t.id === targetDocId);
      if (!latestDoc || latestDoc.isReadOnly || latestDoc.buffer !== targetBuffer || targetBuffer.getVersion() !== expectedVersion) {
        return;
      }
      const backupText = pasteSel ? targetBuffer.getText() : null;
      pushUndoState();
      let targetPos = pasteCursor;
      try {
        if (pasteSel) {
          if (pasteSel.isBoxSelect && pasteSel.boxStartCol !== undefined && pasteSel.boxEndCol !== undefined) {
            targetBuffer.deleteBox(pasteSel.start.line, pasteSel.end.line, pasteSel.boxStartCol, pasteSel.boxEndCol, tabSize);
            const sLine = Math.min(pasteSel.start.line, pasteSel.end.line);
            const sVCol = Math.min(pasteSel.boxStartCol, pasteSel.boxEndCol);
            targetPos = {
              line: sLine,
              column: TextBuffer.visualColToInsertIndex(targetBuffer.getLine(sLine), sVCol, tabSize).index,
            };
          } else {
            const res = targetBuffer.deleteRange(pasteSel);
            targetPos = res.newPos;
          }
        } else if (commonSettings.edit.enableLineModePaste !== false && /(?:\r\n|\n|\r)$/.test(textToPaste)) {
          targetPos = { line: pasteCursor.line, column: 0 };
        }
        const beforeLines = targetBuffer.getLineCount();
        const newPos = targetBuffer.insert(targetPos, textToPaste, preserveInputEndings);
        const afterLines = targetBuffer.getLineCount();
        if (afterLines !== beforeLines) {
          latestDoc.bookmarkManager.adjustForLineEdit(targetPos.line, 1, 1 + (afterLines - beforeLines));
        }
        setActivePaneState({ cursor: newPos, selection: null, isModified: true });
        if (isRecordingMacro) macroRecorderRef.current.record('S_Paste(0);');
      } catch (insertErr) {
        if (backupText !== null) {
          targetBuffer.setText(backupText);
        }
        console.error(insertErr);
      }
    } catch (e) {
      console.error(e);
    }
  }, [currentDoc, activeCursor, activeSelection, setActivePaneState, activeTypeSetting, commonSettings.edit.convertEolOnPaste, commonSettings.edit.enableLineModePaste, pushUndoState, isRecordingMacro, showStatusNotification]);

  // C01: カーソル前を削除 (Backspace 相当)
  const handleDeleteBack = useCallback(() => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    if (activeSelection) {
      pushUndoState();
      if (isRecordingMacro) macroRecorderRef.current.record('S_DeleteBack(0);');
      let newPos: Position;
      if (activeSelection.isBoxSelect && activeSelection.boxStartCol !== undefined && activeSelection.boxEndCol !== undefined) {
        currentDoc.buffer.deleteBox(activeSelection.start.line, activeSelection.end.line, activeSelection.boxStartCol, activeSelection.boxEndCol, tabSize);
        const sLine = Math.min(activeSelection.start.line, activeSelection.end.line);
        const sVCol = Math.min(activeSelection.boxStartCol, activeSelection.boxEndCol);
        newPos = {
          line: sLine,
          column: TextBuffer.visualColToInsertIndex(currentDoc.buffer.getLine(sLine), sVCol, tabSize).index,
        };
      } else {
        const res = currentDoc.buffer.deleteRange(activeSelection);
        newPos = res.newPos;
      }
      setActivePaneState({ cursor: newPos, selection: null, isModified: true });
      return;
    }
    const cur = activeCursor;
    if (cur.column > 0) {
      const lineStr = currentDoc.buffer.getLine(cur.line);
      const isSurr =
        cur.column >= 2 &&
        lineStr.charCodeAt(cur.column - 2) >= 0xd800 &&
        lineStr.charCodeAt(cur.column - 2) <= 0xdbff &&
        lineStr.charCodeAt(cur.column - 1) >= 0xdc00 &&
        lineStr.charCodeAt(cur.column - 1) <= 0xdfff;
      const step = isSurr ? 2 : 1;
      pushUndoState();
      if (isRecordingMacro) macroRecorderRef.current.record('S_DeleteBack(0);');
      currentDoc.buffer.deleteRange({
        start: { line: cur.line, column: cur.column - step },
        end: cur,
        isBoxSelect: false,
      });
      setActivePaneState({
        cursor: { line: cur.line, column: cur.column - step },
        isModified: true,
      });
    } else if (cur.line > 0) {
      const prevLen = currentDoc.buffer.getLine(cur.line - 1).length;
      pushUndoState();
      if (isRecordingMacro) macroRecorderRef.current.record('S_DeleteBack(0);');
      currentDoc.buffer.deleteRange({
        start: { line: cur.line - 1, column: prevLen },
        end: cur,
        isBoxSelect: false,
      });
      currentDoc.bookmarkManager.adjustForLineEdit(cur.line - 1, 2, 1);
      setActivePaneState({
        cursor: { line: cur.line - 1, column: prevLen },
        isModified: true,
      });
    }
  }, [currentDoc, activeCursor, activeSelection, setActivePaneState, activeTypeSetting, pushUndoState, isRecordingMacro, showStatusNotification]);

  // 削除 (Del)
  const handleDelete = useCallback(() => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    pushUndoState();
    if (isRecordingMacro) macroRecorderRef.current.record('S_Delete(0);');
    if (activeSelection) {
      let newPos: Position;
      if (activeSelection.isBoxSelect && activeSelection.boxStartCol !== undefined && activeSelection.boxEndCol !== undefined) {
        currentDoc.buffer.deleteBox(activeSelection.start.line, activeSelection.end.line, activeSelection.boxStartCol, activeSelection.boxEndCol, tabSize);
        const sLine = Math.min(activeSelection.start.line, activeSelection.end.line);
        const sVCol = Math.min(activeSelection.boxStartCol, activeSelection.boxEndCol);
        newPos = {
          line: sLine,
          column: TextBuffer.visualColToInsertIndex(currentDoc.buffer.getLine(sLine), sVCol, tabSize).index,
        };
      } else {
        const res = currentDoc.buffer.deleteRange(activeSelection);
        newPos = res.newPos;
      }
      setActivePaneState({ cursor: newPos, selection: null, isModified: true });
    } else {
      const curLine = currentDoc.buffer.getLine(activeCursor.line);
      if (activeCursor.column < curLine.length) {
        const code = curLine.charCodeAt(activeCursor.column);
        const step = code >= 0xd800 && code <= 0xdbff && activeCursor.column + 1 < curLine.length ? 2 : 1;
        currentDoc.buffer.deleteRange({
          start: activeCursor,
          end: { line: activeCursor.line, column: activeCursor.column + step },
          isBoxSelect: false,
        });
        setActivePaneState({ isModified: true });
      } else if (activeCursor.line < currentDoc.buffer.getLineCount() - 1) {
        currentDoc.buffer.deleteRange({
          start: activeCursor,
          end: { line: activeCursor.line + 1, column: 0 },
          isBoxSelect: false,
        });
        setActivePaneState({ isModified: true });
      }
    }
  }, [currentDoc, activeCursor, activeSelection, setActivePaneState, activeTypeSetting, pushUndoState, isRecordingMacro, showStatusNotification]);

  // すべて選択 (Ctrl+A)
  const handleSelectAll = useCallback(() => {
    const lineCount = currentDoc.buffer.getLineCount();
    const lastLineLen = currentDoc.buffer.getLine(lineCount - 1).length;
    if (isRecordingMacro) {
      macroRecorderRef.current.record('S_SelectAll(0);');
    }
    setActivePaneState({
      cursor: { line: lineCount - 1, column: lastLineLen },
      selection: {
        start: { line: 0, column: 0 },
        end: { line: lineCount - 1, column: lastLineLen },
        isBoxSelect: false,
      },
    });
  }, [currentDoc, setActivePaneState, isRecordingMacro]);

  // 単語を選択
  const handleSelectWord = useCallback(() => {
    const lineText = currentDoc.buffer.getLine(activeCursor.line);
    if (!lineText) return;
    let startCol = activeCursor.column;
    let endCol = activeCursor.column;
    const isWordChar = (ch: string) => /[a-zA-Z0-9_\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(ch);
    while (startCol > 0 && isWordChar(lineText[startCol - 1])) startCol--;
    while (endCol < lineText.length && isWordChar(lineText[endCol])) endCol++;
    if (startCol < endCol) {
      if (isRecordingMacro) macroRecorderRef.current.record('S_SelectWord(0);');
      setActivePaneState({
        cursor: { line: activeCursor.line, column: endCol },
        selection: {
          start: { line: activeCursor.line, column: startCol },
          end: { line: activeCursor.line, column: endCol },
          isBoxSelect: false,
        },
      });
    }
  }, [currentDoc, activeCursor, setActivePaneState, isRecordingMacro]);

  // 再変換 (選択範囲またはカーソル位置の単語のみ対象・文書全体の上書きバグ修正)
  const handleReconvert = useCallback(() => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    let targetRange: SelectionRange | null = activeSelection;
    if (!targetRange) {
      const lineText = currentDoc.buffer.getLine(activeCursor.line);
      if (!lineText) return;
      let startCol = Math.min(activeCursor.column, lineText.length);
      let endCol = startCol;
      const isWordChar = (ch: string) => /[a-zA-Z0-9_\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(ch);
      while (startCol > 0 && isWordChar(lineText[startCol - 1])) startCol--;
      while (endCol < lineText.length && isWordChar(lineText[endCol])) endCol++;
      if (startCol === endCol) return;
      targetRange = {
        start: { line: activeCursor.line, column: startCol },
        end: { line: activeCursor.line, column: endCol },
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
    setActivePaneState({
      isModified: true,
      cursor: newEnd,
      selection: { start: delRes.newPos, end: newEnd, isBoxSelect: false },
    });
  }, [currentDoc, activeCursor, activeSelection, setActivePaneState, activeTypeSetting, pushUndoState, showStatusNotification]);

  // CRLF改行でコピー
  const handleCopyCrlf = useCallback(async () => {
    if (!activeSelection) return;
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    const text = currentDoc.buffer.getTextInRange(activeSelection, tabSize);
    const crlfText = text.replace(/\r\n|\r|\n/g, '\r\n');
    try {
      await navigator.clipboard.writeText(crlfText);
    } catch {}
    if (isRecordingMacro) macroRecorderRef.current.record('S_CopyCRLF(0);');
  }, [currentDoc, activeSelection, activeTypeSetting, isRecordingMacro]);

  // C03: 折り返し位置に改行をつけてコピー (LineMap 表示幅ベース・全角/TAB/途中選択対応)
  const handleCopyWrap = useCallback(async () => {
    if (!activeSelection) {
      window.dispatchEvent(new Event('sakura-copy-wrapped'));
      return;
    }
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    if (activeSelection.isBoxSelect) {
      const boxText = currentDoc.buffer.getTextInRange(activeSelection, tabSize);
      try {
        await navigator.clipboard.writeText(boxText);
      } catch {}
      return;
    }
    const eng = new LayoutEngine(activeTypeSetting.wrapConfig);
    const lm = new LineMap(currentDoc.buffer, eng);
    const sel = activeSelection;
    const isRev =
      sel.start.line > sel.end.line ||
      (sel.start.line === sel.end.line && sel.start.column > sel.end.column);
    const normStart = isRev ? sel.end : sel.start;
    const normEnd = isRev ? sel.start : sel.end;
    const sVis = lm.logicalToVisual(normStart);
    const eVis = lm.logicalToVisual(normEnd);
    const totalV = lm.getVisualLineCount();
    const defaultEol =
      lineEndingToString(currentDoc.lineEnding);
    const eolOfLine = (l: number) => {
      const t = currentDoc.buffer.getLineEnding(l);
      return lineEndingToString(t);
    };
    const parts: string[] = [];
    for (let r = Math.max(0, sVis.visualLine); r <= Math.min(totalV - 1, eVis.visualLine); r++) {
      const span = lm.getSpan(r);
      if (!span) continue;
      const lineText = currentDoc.buffer.getLine(span.logicalLine);
      const segStart = r === sVis.visualLine ? Math.max(span.startCharIndex, normStart.column) : span.startCharIndex;
      const segEnd = r === eVis.visualLine ? Math.min(span.endCharIndex, normEnd.column) : span.endCharIndex;
      parts.push(lineText.slice(segStart, segEnd));
      if (r < eVis.visualLine) {
        parts.push(span.endCharIndex < lineText.length ? defaultEol : eolOfLine(span.logicalLine));
      }
    }
    try {
      await navigator.clipboard.writeText(parts.join(''));
    } catch {}
  }, [currentDoc, activeSelection, activeTypeSetting]);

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
      const startLine = activeCursor.line;
      const endLine = startLine + pasteLines.length - 1;
      const linePrefix = currentDoc.buffer.getLine(startLine).slice(0, activeCursor.column);
      const startVisualCol = TextBuffer.visualColsToCharRange(linePrefix, 0, Number.MAX_SAFE_INTEGER, tabSize).endVCol;
      currentDoc.buffer.insertBox(startLine, endLine, startVisualCol, pasteLines, tabSize);
      updateCurrentDoc((d) => ({ ...d, isModified: true }));
    } catch {}
  }, [currentDoc, activeCursor, activeTypeSetting, pushUndoState, updateCurrentDoc, showStatusNotification]);

  // 対括弧の検索 (Ctrl+[)
  const handleMatchBracket = useCallback(() => {
    const match = BracketMatcher.findMatchingBracket(currentDoc.buffer, activeCursor);
    if (match) {
      if (isRecordingMacro) macroRecorderRef.current.record('S_BracketPair(0);');
      setActivePaneState({ cursor: match, selection: null });
    } else {
      alert('カーソル位置に対になる括弧が見つかりませんでした。');
    }
  }, [currentDoc.buffer, activeCursor, setActivePaneState, isRecordingMacro]);

  // C07: Grep結果行やタグ行からの直接ジャンプ (文書ID・ハンドル・相対パス優先で同名別フォルダーの誤ジャンプを防止)
  const handleJumpFromGrepOrTag = useCallback(async (lineText: string, lineIndex?: number): Promise<TagJumpResult> => {
    const match = lineText.match(/^(.+?)\((\d+)(?:,\s*(\d+))?\)/);
    if (!match) return { jumped: false };
    const targetFilename = match[1].trim();
    const targetLine = Math.max(0, parseInt(match[2], 10) - 1);
    const targetCol = match[3] ? Math.max(0, parseInt(match[3], 10) - 1) : 0;

    const metaKey = lineIndex !== undefined ? `${currentDoc.id}:${lineIndex}` : '';
    const meta = metaKey ? grepResultMetaRef.current.get(metaKey) : undefined;

    const focusTabAtLine = (targetTab: TabDoc) => {
      setTagJumpStack((prev) => [...prev, currentDoc.cursor]);
      setActiveTabId(targetTab.id);
      const safeLine = Math.max(0, Math.min(targetLine, Math.max(0, targetTab.buffer.getLineCount() - 1)));
      const lineLen = targetTab.buffer.getLine(safeLine)?.length || 0;
      setTabs((prev) =>
        prev.map((t) =>
          t.id === targetTab.id
            ? {
                ...t,
                cursor: { line: safeLine, column: Math.min(targetCol, lineLen) },
                selection: {
                  start: { line: safeLine, column: 0 },
                  end: { line: safeLine, column: lineLen },
                  isBoxSelect: false,
                },
              }
            : t
        )
      );
    };

    // 1. 検索元の固有 tabId が紐付いていればそれを最優先
    if (meta?.tabId) {
      const exactTab = tabs.find((t) => t.id === meta.tabId);
      if (exactTab) {
        focusTabAtLine(exactTab);
        return { jumped: true, targetTabId: exactTab.id };
      }
    }

    // 2. フォルダ Grep 由来の FileSystemFileHandle があれば同一ハンドル一致タブを探索、未オープンなら直接開く
    if (meta?.fileHandle) {
      for (const t of tabs) {
        if (t.fileHandle && typeof t.fileHandle.isSameEntry === 'function') {
          try {
            if (await t.fileHandle.isSameEntry(meta.fileHandle)) {
              focusTabAtLine(t);
              return { jumped: true, targetTabId: t.id };
            }
          } catch {}
        }
      }
      try {
        const file = await meta.fileHandle.getFile();
        if (!confirmEditorFileSize(file)) return { jumped: false };
        const arrayBuf = await file.arrayBuffer();
        const rawBytes = new Uint8Array(arrayBuf);
        await CharEncoding.ensureLoaded();
    const decoded = CharEncoding.decode(rawBytes, commonSettings.file.defaultEncoding);
        const newId = `tab-${Date.now()}`;
        const detectedTypeId = detectTypeFromFilename(file.name, decoded.text);
        const buf = new TextBuffer(decoded.text, decoded.lineEnding);
        const safeLine = Math.max(0, Math.min(targetLine, Math.max(0, buf.getLineCount() - 1)));
        const lineLen = buf.getLine(safeLine).length;
        const newDoc: TabDoc = {
          id: newId,
          title: file.name,
          buffer: buf,
          encoding: decoded.encoding,
          lineEnding: decoded.lineEnding,
          hasBom: decoded.hasBom,
          isModified: false,
          fileHandle: meta.fileHandle,
          rawBytes: rawBytes.byteLength <= 2 * 1024 * 1024 ? rawBytes : undefined,
          cursor: { line: safeLine, column: Math.min(targetCol, lineLen) },
          selection: {
            start: { line: safeLine, column: 0 },
            end: { line: safeLine, column: lineLen },
            isBoxSelect: false,
          },
          bookmarkManager: new BookmarkManager(),
          undoManager: new UndoManager(commonSettings.edit.maxUndoCount || 100, decoded.text),
          typeSettingId: detectedTypeId,
        };
        setTagJumpStack((prev) => [...prev, currentDoc.cursor]);
        addOrReplaceTab(newDoc);
        addRecentFile(file.name, meta.fileHandle);
        return { jumped: true, targetTabId: newId };
      } catch (e) {
        console.warn('Failed to open Grep target handle:', e);
      }
    }

    const norm = (s: string) => s.replace(/\\/g, '/').toLowerCase();
    const targetNorm = norm(targetFilename);
    const matchingTabs = tabs.filter((t) => {
      const tNorm = norm(t.title);
      return tNorm === targetNorm || tNorm.endsWith('/' + targetNorm) || targetNorm.endsWith('/' + tNorm);
    });
    if (matchingTabs.length === 1) {
      focusTabAtLine(matchingTabs[0]);
      return { jumped: true, targetTabId: matchingTabs[0].id };
    }
    if (matchingTabs.length > 1) {
      showStatusNotification(`同名ファイル「${targetFilename}」が複数開かれているため、元の検索結果から対象を特定できませんでした。`);
      return { jumped: false };
    }

    // 未オープンファイルへのジャンプフォールバック
    try {
      const handle = await FileHandleStore.getHandle(targetFilename);
      if (handle) {
        const file = await handle.getFile();
        if (!confirmEditorFileSize(file)) return { jumped: false };
        const arrayBuf = await file.arrayBuffer();
        const rawBytes = new Uint8Array(arrayBuf);
        await CharEncoding.ensureLoaded();
    const decoded = CharEncoding.decode(rawBytes, commonSettings.file.defaultEncoding);
        const newId = `tab-${Date.now()}`;
        const detectedTypeId = detectTypeFromFilename(file.name, decoded.text);
        const buf = new TextBuffer(decoded.text, decoded.lineEnding);
        const safeLine = Math.max(0, Math.min(targetLine, Math.max(0, buf.getLineCount() - 1)));
        const lineLen = buf.getLine(safeLine).length;
        const newDoc: TabDoc = {
          id: newId,
          title: file.name,
          buffer: buf,
          encoding: decoded.encoding,
          lineEnding: decoded.lineEnding,
          hasBom: decoded.hasBom,
          isModified: false,
          fileHandle: handle,
          rawBytes: rawBytes.byteLength <= 2 * 1024 * 1024 ? rawBytes : undefined,
          cursor: { line: safeLine, column: Math.min(targetCol, lineLen) },
          selection: {
            start: { line: safeLine, column: 0 },
            end: { line: safeLine, column: lineLen },
            isBoxSelect: false,
          },
          bookmarkManager: new BookmarkManager(),
          undoManager: new UndoManager(commonSettings.edit.maxUndoCount || 100, decoded.text),
          typeSettingId: detectedTypeId,
        };
        setTagJumpStack((prev) => [...prev, currentDoc.cursor]);
        addOrReplaceTab(newDoc);
        addRecentFile(file.name, handle);
        return { jumped: true, targetTabId: newId };
      }
    } catch (e) {
      console.warn('Failed to open file from handle during Grep jump:', e);
    }
    alert(`ファイル「${targetFilename}」は現在開かれていません。\n[ファイル] - [開く] から該当ファイルを開いてください。`);
    return { jumped: false };
  }, [tabs, currentDoc, commonSettings.file.defaultEncoding, commonSettings.edit.maxUndoCount, detectTypeFromFilename, addOrReplaceTab, addRecentFile, showStatusNotification]);

  // C06: タグジャンプ (F12) - 現在タブだけでなく全タブおよび tags タブの定義を検索してジャンプ
  const jumpToSymbolDefinition = useCallback((word: string): TagJumpResult => {
    const escapedWord = SearchEngine.escapeRegExp(word);
    const defRegex = new RegExp(`\\b(function|def|class|struct|interface|type|enum)\\s+${escapedWord}\\b|^#+\\s+.*${escapedWord}`, 'i');

    // 1. tags タブが開いていれば tags エントリから対象ファイル・行を解決
    const tagsTab = tabs.find((t) => t.title.toLowerCase() === 'tags');
    if (tagsTab) {
      const tagLineCount = tagsTab.buffer.getLineCount();
      for (let i = 0; i < tagLineCount; i++) {
        const tl = tagsTab.buffer.getLine(i);
        if (!tl.startsWith(`${word}\t`)) continue;
        const cols = tl.split('\t');
        const targetTitle = cols[1]?.trim();
        const patternPart = cols[2] || '';
        const targetTab = tabs.find((t) => t.title === targetTitle || t.title.endsWith('/' + targetTitle) || t.title.endsWith('\\' + targetTitle));
        if (targetTab) {
          const lineNumMatch = patternPart.match(/^(\d+)/);
          let foundLine = lineNumMatch ? Math.max(0, parseInt(lineNumMatch[1], 10) - 1) : -1;
          if (foundLine === -1) {
            const rawPattern = patternPart.replace(/^\/\^/, '').replace(/\$\/;"?.*$/, '').replace(/\\\\/g, '\\');
            for (let l = 0; l < targetTab.buffer.getLineCount(); l++) {
              if (targetTab.buffer.getLine(l) === rawPattern || defRegex.test(targetTab.buffer.getLine(l))) {
                foundLine = l;
                break;
              }
            }
          }
          if (foundLine >= 0) {
            setTagJumpStack((prev) => [...prev, currentDoc.cursor]);
            setActiveTabId(targetTab.id);
            setTabs((prev) => prev.map((t) => (t.id === targetTab.id ? { ...t, cursor: { line: foundLine, column: 0 }, selection: null } : t)));
            return { jumped: true, targetTabId: targetTab.id };
          }
        }
      }
    }

    // 2. 現在タブ → 他タブの順で定義行を探索
    const searchOrder = [currentDoc, ...tabs.filter((t) => t.id !== currentDoc.id && t.title.toLowerCase() !== 'tags')];
    for (const doc of searchOrder) {
      const totalLines = doc.buffer.getLineCount();
      for (let i = 0; i < totalLines; i++) {
        if (doc.id === currentDoc.id && i === currentDoc.cursor.line) continue;
        if (defRegex.test(doc.buffer.getLine(i))) {
          setTagJumpStack((prev) => [...prev, currentDoc.cursor]);
          if (doc.id !== currentDoc.id) setActiveTabId(doc.id);
          setTabs((prev) => prev.map((t) => (t.id === doc.id ? { ...t, cursor: { line: i, column: 0 }, selection: null } : t)));
          return { jumped: true, targetTabId: doc.id };
        }
      }
    }
    return { jumped: false };
  }, [tabs, currentDoc]);

  const handleTagJump = useCallback(async (): Promise<TagJumpResult> => {
    const lineText = currentDoc.buffer.getLine(currentDoc.cursor.line);

    // 1. Grep 結果行またはコンパイラ出力行形式の判定
    const grepMatch = lineText.match(/^(.+?)\((\d+)(?:,\s*(\d+))?\)/);
    if (grepMatch) {
      return await handleJumpFromGrepOrTag(lineText, currentDoc.cursor.line);
    }

    let startCol = currentDoc.cursor.column;
    let endCol = currentDoc.cursor.column;
    const isWordChar = (ch: string) => /[a-zA-Z0-9_]/.test(ch);
    while (startCol > 0 && isWordChar(lineText[startCol - 1])) startCol--;
    while (endCol < lineText.length && isWordChar(lineText[endCol])) endCol++;
    const word = lineText.substring(startCol, endCol);
    if (!word) {
      alert('タグジャンプ対象のシンボル（関数名・クラス名等）にカーソルを合わせてください。');
      return { jumped: false };
    }

    const defRes = jumpToSymbolDefinition(word);
    if (defRes.jumped) return defRes;

    const totalLines = currentDoc.buffer.getLineCount();
    for (let i = 0; i < totalLines; i++) {
      if (i === currentDoc.cursor.line) continue;
      if (currentDoc.buffer.getLine(i).includes(word)) {
        setTagJumpStack((prev) => [...prev, currentDoc.cursor]);
        updateCurrentDoc((d) => ({ ...d, cursor: { line: i, column: 0 }, selection: null }));
        return { jumped: true, targetTabId: currentDoc.id };
      }
    }
    alert(`タグ「${word}」の定義先が見つかりませんでした。`);
    return { jumped: false };
  }, [currentDoc, updateCurrentDoc, handleJumpFromGrepOrTag, jumpToSymbolDefinition]);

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
      undoManager: new UndoManager(maxUndoRef.current || 100, tagsContent),
    };
    setTabs((prev) => [...prev, newDoc]);
    setActiveTabId(newId);
    alert(`タグファイル（tags）を作成しました。${count} 個のシンボルを登録しました。`);
  }, [tabs]);

  // キーワードを指定してタグジャンプ (C06: 全タブ・tags タブ横断対応)
  const handleKeywordTagJump = useCallback((initialWord?: string) => {
    const word = initialWord !== undefined ? initialWord : prompt('ジャンプするキーワード（シンボル名）を入力してください:');
    if (!word) return;
    if (jumpToSymbolDefinition(word).jumped) return;
    const totalLines = currentDoc.buffer.getLineCount();
    for (let i = 0; i < totalLines; i++) {
      if (currentDoc.buffer.getLine(i).includes(word)) {
        setTagJumpStack((prev) => [...prev, currentDoc.cursor]);
        updateCurrentDoc((d) => ({
          ...d,
          cursor: { line: i, column: 0 },
          selection: null,
        }));
        return;
      }
    }
    alert(`キーワード「${word}」の定義先が見つかりませんでした。`);
  }, [currentDoc, jumpToSymbolDefinition, updateCurrentDoc]);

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

    let resultItems: {
      fileName: string;
      line: number;
      col: number;
      encoding: string;
      text: string;
      tabId?: string;
      fileHandle?: FileSystemFileHandle;
    }[] = [];
    let totalReplacedCount = 0;
    let skippedReadOnlyCount = 0;

    if (params.targetScope === 'folder') {
      const items = folderResults || [];
      resultItems = items.map((r) => ({
        fileName: r.filePath || r.fileName,
        line: r.line,
        col: r.column,
        encoding: r.encoding || 'UTF-8',
        text: r.lineText,
        fileHandle: r.fileHandle,
      }));
      totalReplacedCount = folderSummary?.replacedCount ?? 0;
    } else {
      const candidateDocs = params.targetScope === 'current-tab' ? [currentDoc] : tabs;
      const compiledFilter = compileGrepFileFilter(params.filePattern);
      const docsToSearch = candidateDocs.filter((doc) => compiledFilter.matchesFile(doc.title));

      if (params.isReplaceMode) {
        const repText = params.replaceText || '';
        const replacementsByDocId = new Map<string, { origText: string; newText: string }>();

        for (const doc of docsToSearch) {
          // §5.4: ビューモード（読み取り専用）タブは Grep 置換で書き換えない
          if (doc.isReadOnly) {
            skippedReadOnlyCount++;
            continue;
          }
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
                tabId: doc.id,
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
              tabId: doc.id,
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

    const readOnlyNote = skippedReadOnlyCount > 0 ? ` (ビューモード ${skippedReadOnlyCount} タブをスキップ)` : '';
    const skippedNote =
      (folderSummary && folderSummary.skippedFileCount > 0
        ? ` (バイナリ/サイズ上限/文字コード変換不能等により ${folderSummary.skippedFileCount} ファイルをスキップ)`
        : '') + readOnlyNote;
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
    const targetGrepTabId = existingGrepTab ? existingGrepTab.id : `tab-grep-${Date.now()}`;

    // C07: 結果行ごとの厳密な tabId / fileHandle メタデータを登録
    for (const key of grepResultMetaRef.current.keys()) {
      if (key.startsWith(`${targetGrepTabId}:`)) {
        grepResultMetaRef.current.delete(key);
      }
    }
    resultItems.forEach((r, idx) => {
      grepResultMetaRef.current.set(`${targetGrepTabId}:${headerLines.length + idx}`, {
        tabId: r.tabId,
        fileHandle: r.fileHandle,
        filePath: r.fileName,
      });
    });

    if (existingGrepTab) {
      existingGrepTab.buffer.setText(grepText);
      existingGrepTab.isModified = false;
      existingGrepTab.cursor = { line: 8, column: 0 };
      setActiveTabId(existingGrepTab.id);
      setTabs((prev) => [...prev]);
    } else {
      const newDoc: TabDoc = {
        id: targetGrepTabId,
        title: grepTabTitle,
        buffer: new TextBuffer(grepText, 'CRLF'),
        encoding: 'UTF-8',
        lineEnding: 'CRLF',
        isModified: false,
        cursor: { line: 8, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        undoManager: new UndoManager(commonSettings.edit.maxUndoCount || 100, grepText),
      };
      setTabs((prev) => [...prev, newDoc]);
      setActiveTabId(targetGrepTabId);
    }
  }, [tabs, currentDoc, commonSettings.edit.maxUndoCount]);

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
    const isFileDrag = (e: DragEvent) =>
      !!(e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files'));

    const handleDragOver = (e: DragEvent) => {
      // C37: タブ並べ替え等の内部ドラッグ時はファイルドロップ枠を出さない
      if (!isFileDrag(e)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
      setIsDraggingOver(true);
    };

    const handleDragLeave = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) {
        setIsDraggingOver(false);
      }
    };

    const handleDrop = async (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      e.stopPropagation();
      setIsDraggingOver(false);

      const dtItems = e.dataTransfer?.items ? Array.from(e.dataTransfer.items) : [];
      const files = e.dataTransfer?.files;
      if (!files || files.length === 0) return;

      // C37: 対応ブラウザでは getAsFileSystemHandle() で上書き保存用ハンドルを取得
      const handles: Array<FileSystemFileHandle | undefined> = await Promise.all(
        dtItems.map(async (item) => {
          const anyItem = item as DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> };
          if (item.kind === 'file' && typeof anyItem.getAsFileSystemHandle === 'function') {
            try {
              const h = await anyItem.getAsFileSystemHandle();
              if (h && h.kind === 'file') return h as FileSystemFileHandle;
            } catch {}
          }
          return undefined;
        })
      );

      const latestFileSettings = commonSettingsRef.current.file;
      const maxDrop = Math.max(1, Math.min(50, latestFileSettings.dropFileMax ?? 8));
      const dropCount = Math.min(files.length, maxDrop);
      if (files.length > maxDrop) {
        showStatusNotification(`一度にドロップできる上限（${maxDrop} 件）を超えたため、先頭 ${maxDrop} 件のみ開きます。`);
      }
      if (latestFileSettings.dropOpenClose && tabsRef.current.length > 0) {
        const activeTab = tabsRef.current.find((t) => t.id === activeTabIdRef.current) || tabsRef.current[0];
        if (activeTab) {
          handleCloseTabRef.current(activeTab.id);
        }
      }
      const fileSizeOpts = {
        warnEnabled: latestFileSettings.warnLargeFile !== false,
        warnThresholdMb: latestFileSettings.largeFileWarningMb ?? 10,
      };
      for (let i = 0; i < dropCount; i++) {
        const file = files[i];
        const fileHandle = handles[i];
        if (!confirmEditorFileSize(file, fileSizeOpts)) continue;
        try {
          const arrayBuf = await file.arrayBuffer();
          const rawBytes = new Uint8Array(arrayBuf);
          if (CharEncoding.checkHasNullBytes(rawBytes)) {
            if (!confirm(`ファイル「${file.name}」の中に NULL(0x00) 文字が含まれています。\nバイナリファイル、または異なる文字コードの可能性がありますが、開きますか？`)) {
              continue;
            }
          }
          await CharEncoding.ensureLoaded();
    const decoded = CharEncoding.decode(rawBytes, commonSettings.file.defaultEncoding);
          const newId = `tab-${Date.now()}-${i}`;
          const detectedTypeId = detectTypeFromFilename(file.name, decoded.text);
          const newDoc: TabDoc = {
            id: newId,
            title: file.name,
            buffer: new TextBuffer(decoded.text, decoded.lineEnding),
            encoding: decoded.encoding,
            lineEnding: decoded.lineEnding,
            hasBom: decoded.hasBom,
            isModified: false,
            fileHandle,
            rawBytes: fileHandle && rawBytes.byteLength > 2 * 1024 * 1024 ? undefined : rawBytes,
            cursor: { line: 0, column: 0 },
            selection: null,
            bookmarkManager: new BookmarkManager(),
            undoManager: new UndoManager(maxUndoRef.current || 100, decoded.text),
            typeSettingId: detectedTypeId,
          };
          addOrReplaceTab(newDoc);
          addRecentFile(file.name, fileHandle);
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
  }, [detectTypeFromFilename, addRecentFile, addOrReplaceTab, commonSettings.file.defaultEncoding, applyEditorConfigToNewDoc, showStatusNotification]);

  // 全ダイアログのタイトルバードラッグ移動・Alt+アクセスキーサポートを有効化
  useEffect(() => installDialogDragSupport(), []);
  useEffect(() => installAccessKeySupport(), []);

  // 自動保存・IndexedDB セッション永続化用参照
  const tabsRef = useRef<TabDoc[]>(tabs);
  const activeTabIdRef = useRef<string>(activeTabId);
  const handleCloseTabRef = useRef<(id: string) => void>(() => {});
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

  // 起動時に IndexedDB から前回終了時の全タブ・編集内容を自動復元（persistSession !== false の場合のみ）
  const persistSessionInitialRef = useRef<boolean>(commonSettings.file.persistSession !== false);
  useEffect(() => {
    if (!persistSessionInitialRef.current) {
      sessionRestoredRef.current = true;
      return;
    }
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
              hasBom: st.hasBom,
              isModified: st.isModified,
              cursor: { line: safeLine, column: safeCol },
              selection: null,
              bookmarkManager: bm,
              undoManager: new UndoManager(maxUndoRef.current || 100, st.text),
              isReadOnly: st.isReadOnly,
              typeSettingId: st.typeSettingId,
              groupId: normalizeGroupId(st.groupId),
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
          hasBom: t.hasBom,
          isModified: t.isModified,
          cursor: t.cursor,
          bookmarks: t.bookmarkManager.getBookmarkedLines(),
          isReadOnly: t.isReadOnly,
          typeSettingId: t.typeSettingId,
          groupId: normalizeGroupId(t.groupId),
          hasFileHandle: Boolean(t.fileHandle),
        };
      }),
    };
  }, []);

  // 本文・タブ構成変更は 400ms、カーソル移動のみは 2500ms でデバウンスして IndexedDB へ永続化
  const sessionContentSig = `${activeTabId}|${splitMode}|${bookmarkVersion}|${tabs
    .map(
      (t) =>
        `${t.id}:${t.title}:${t.buffer.getVersion()}:${t.encoding}:${t.lineEnding}:${t.isModified ? 1 : 0}:${t.isReadOnly ? 1 : 0}:${t.typeSettingId || ''}:${normalizeGroupId(t.groupId)}:${t.fileHandle ? 1 : 0}`
    )
    .join('\u0001')}`;
  const lastSavedContentSigRef = useRef(sessionContentSig);

  useEffect(() => {
    if (!sessionRestoredRef.current || commonSettings.file.persistSession === false) return;
    const isContentChanged = lastSavedContentSigRef.current !== sessionContentSig;
    const delayMs = isContentChanged ? 400 : 2500;
    const timer = window.setTimeout(() => {
      lastSavedContentSigRef.current = sessionContentSig;
      void SessionStore.saveSession(buildSessionSnapshot()).then((res) => {
        // S11: 容量上限超過・割当超過で保存対象から外れたタブを利用者へ通知
        if (res.quotaExceeded) {
          showStatusNotification('セッション保存領域の容量上限に達したため、一部未保存タブを保存できませんでした。');
        } else if (res.excludedTabs.length > 0) {
          const names = res.excludedTabs.map((e) => e.title).join(', ');
          showStatusNotification(`容量上限によりセッション保存対象外になったタブがあります: ${names}`);
        }
      });
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [sessionContentSig, tabs, activeTabId, splitMode, commonSettings.file.persistSession, buildSessionSnapshot, showStatusNotification]);

  // ブラウザ終了・タブ非表示・リロード直前に即時フラッシュ保存
  useEffect(() => {
    const flushNow = () => {
      if (!sessionRestoredRef.current || commonSettingsRef.current.file.persistSession === false) return;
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

  // 自動保存タイマー (S05: 文書固有 ID・文字コード・改行・BOM を保持して同名衝突を防止)
  useEffect(() => {
    if (!commonSettings.file.autoSave || commonSettings.file.autoSaveIntervalMinutes <= 0) return;
    const interval = commonSettings.file.autoSaveIntervalMinutes * 60 * 1000;
    const timer = setInterval(() => {
      tabsRef.current.forEach((tab) => {
        if (tab.isModified) {
          PlatformService.saveAutoSaveEntry({
            docId: tab.id,
            fileName: tab.title,
            content: tab.buffer.getText(),
            encoding: tab.encoding,
            lineEnding: tab.lineEnding,
            hasBom: tab.hasBom,
          });
        }
      });
    }, interval);
    return () => clearInterval(timer);
  }, [commonSettings.file.autoSave, commonSettings.file.autoSaveIntervalMinutes]);

  const handleRecoverAutoSave = (items: AutoSaveItem[]) => {
    const recoveredTabs: TabDoc[] = items.map((item, idx) => {
      const newId = item.docId || `tab-recovered-${Date.now()}-${idx}`;
      const detectedTypeId = detectTypeFromFilename(item.title, item.text);
      const recEncoding: CharacterEncoding = item.encoding || 'UTF-8';
      const recLineEnding: LineEnding = item.lineEnding || 'CRLF';
      return {
        id: newId,
        title: item.title,
        buffer: new TextBuffer(item.text, recLineEnding),
        encoding: recEncoding,
        lineEnding: recLineEnding,
        hasBom: item.hasBom,
        isModified: true,
        cursor: { line: 0, column: 0 },
        selection: null,
        bookmarkManager: new BookmarkManager(),
        undoManager: new UndoManager(maxUndoRef.current || 100, item.text),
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
      PlatformService.clearAutoSave(it.docId || it.key);
    });
    setIsRecoveryOpen(false);
    restoreEditorFocus();
  };

  const handleDiscardAutoSave = () => {
    recoveryItems.forEach((it) => {
      PlatformService.clearAutoSave(it.docId || it.key);
    });
    setIsRecoveryOpen(false);
    restoreEditorFocus();
  };

  // 共通設定のデフォルト新規文字コード・改行コード解決
  const getDefaultNewDocEncoding = useCallback((): CharacterEncoding => {
    const base = commonSettings.file.defaultEncoding;
    if (base === 'UTF-8' && commonSettings.file.defaultBom) return 'UTF-8-BOM';
    return base;
  }, [commonSettings.file.defaultEncoding, commonSettings.file.defaultBom]);
  const getDefaultNewDocLineEnding = useCallback((): LineEnding => commonSettings.file.defaultLineEnding || 'CRLF', [commonSettings.file.defaultLineEnding]);

  // タイプ別設定のデフォルト文字コード・改行コード解決（未設定・無効値時は共通設定へフォールバック）
  const resolveTypeDefaultEncoding = useCallback((typeItem?: TypeSettingItem): CharacterEncoding => {
    if (!typeItem || typeItem.defaultCodetype === undefined) return getDefaultNewDocEncoding();
    const mapped = CharEncoding.sakuraCodeTypeToEncoding(
      typeItem.defaultCodetype,
      !!typeItem.defaultBom
    );
    return mapped ?? getDefaultNewDocEncoding();
  }, [getDefaultNewDocEncoding]);
  const resolveTypeDefaultLineEnding = useCallback((typeItem?: TypeSettingItem): LineEnding => {
    if (!typeItem || typeItem.defaultEoltype === undefined) return getDefaultNewDocLineEnding();
    switch (typeItem.defaultEoltype) {
      case 1: return 'CRLF';
      case 2: return 'CR';
      case 3: return 'LF';
      default: return getDefaultNewDocLineEnding();
    }
  }, [getDefaultNewDocLineEnding]);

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
      undoManager: new UndoManager(maxUndoRef.current || 100, ''),
      typeSettingId: 'type-text',
      groupId: normalizeGroupId(currentDoc.groupId),
    };
    setTabs((prev) => reorderTabsByGroup([...prev, newDoc]));
    setActiveTabId(newId);
    setActiveTypeId('type-text');
    pendingAutoExecRef.current = { kind: 'open', tabId: newId };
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
      undoManager: new UndoManager(maxUndoRef.current || 100, ''),
      typeSettingId: detectedTypeId,
      groupId: normalizeGroupId(currentDoc.groupId),
    };
    setTabs((prev) => reorderTabsByGroup([...prev, newDoc]));
    setActiveTabId(newId);
    setActiveTypeId(detectedTypeId);
    addRecentFile(newTitle);
  };

  // 単一タブの保存 (S01/S02/S08/S09/S10: 混在改行保持・原本バックアップ・変換欠損警告・保存中追記保護・BOM維持)
  // 破壊的確定（showSaveFilePicker / createWritable）の前に、すべての中止可能処理
  // （保存時自動実行マクロ、EditorConfig 整形、欠落チェック、エンコード）を完了させる。
  const saveDocument = async (
    doc: TabDoc,
    saveAs: boolean = false,
    overrides?: {
      fileName?: string;
      encoding?: CharacterEncoding;
      lineEnding?: LineEnding;
      bom?: boolean;
      contentOverride?: string;
      exportOnly?: boolean;
      directoryHandle?: DirectoryHandleLike;
      useStandardPicker?: boolean;
      fileFilter?: SaveFileFilterId;
      prePrepared?: PrePreparedSavePayload & { snapshotVersion: number };
    }
  ): Promise<boolean> => {
    try {
      const exportOnly = Boolean(overrides?.exportOnly);
      const targetEncoding: CharacterEncoding = overrides?.encoding ?? doc.encoding;
      const explicitLineEnding: LineEnding | undefined = overrides?.lineEnding;
      const targetLineEnding: LineEnding = explicitLineEnding ?? doc.lineEnding;
      const targetTitle: string = overrides?.fileName?.trim() || doc.title;
      // S10: UTF-16 BOM無し等の明示指定・読込状態を通常保存へ引き継ぐ
      const effectiveBom: boolean | undefined =
        overrides?.bom !== undefined
          ? overrides.bom
          : targetEncoding === 'UTF-8-BOM'
          ? true
          : doc.hasBom;

      const snapshotBuffer = doc.buffer;
      let snapshotVersion = overrides?.prePrepared?.snapshotVersion ?? snapshotBuffer.getVersion();

      const backupSourceRawBytes = () => {
        if (commonSettings.backup.createBackup && doc.rawBytes && doc.rawBytes.byteLength > 0) {
          PlatformService.saveBackupBytes(doc.id, doc.title, doc.rawBytes, {
            backupType: commonSettings.backup.backupType,
            ext: commonSettings.backup.backupExtension,
            maxGenerations: commonSettings.backup.maxGenerations,
          });
        }
      };

      const backupExistingTargetFn = async (existingTargetHandle: {
        getFile: () => Promise<{ name?: string; size: number; arrayBuffer: () => Promise<ArrayBuffer> }>;
      }) => {
        if (!commonSettings.backup.createBackup) return true;
        let existingBytes: Uint8Array | null = null;
        let existingName = targetTitle;
        try {
          const origFile = await existingTargetHandle.getFile();
          existingName = origFile.name || targetTitle;
          if (origFile.size > 0) {
            existingBytes = new Uint8Array(await origFile.arrayBuffer());
          }
        } catch {
          // 新規作成直後のファイル等で読めない場合は既存バイトなし扱い
        }
        if (existingBytes && existingBytes.byteLength > 0) {
          const backupOk = PlatformService.saveBackupBytes(doc.id, existingName, existingBytes, {
            backupType: commonSettings.backup.backupType,
            ext: commonSettings.backup.backupExtension,
            maxGenerations: commonSettings.backup.maxGenerations,
          });
          if (!backupOk) {
            return window.confirm(
              `上書き前の原本バックアップ退避に失敗しました（容量上限等）。\nバックアップなしで「${existingName}」を上書き保存しますか？`
            );
          }
        }
        return true;
      };

      const selectedFilter =
        SAVE_FILE_FILTERS.find((f) => f.id === overrides?.fileFilter) ?? SAVE_FILE_FILTERS[0];

      let result: SafeSavePipelineResult;
      if (!overrides?.directoryHandle) {
        result = await executeSafeSave({
          exportOnly,
          saveAs,
          existingHandle: doc.fileHandle,
          isModified: doc.isModified,
          saveWithoutChange: commonSettings.file.saveWithoutChange !== false,
          targetTitle,
          hasSaveFilePicker: 'showSaveFilePicker' in window,
          prePrepared: overrides?.prePrepared
            ? { textToSave: overrides.prePrepared.textToSave, encoded: overrides.prePrepared.encoded }
            : undefined,
          // 保存時自動実行マクロ（ピッカー／書込前）
          // 別名保存時は showSaveFilePicker() 呼び出し前のため候補ファイル名（proposedFileName）を渡し、
          // OS フルパスは捏造しない。exportOnly（PutFile 代替）時は現在文書保存ではないため呼ばない。
          runMacros: async (proposedFileName) => {
            if (isRunningSaveMacroRef.current) {
              return { proceedSave: true };
            }
            isRunningSaveMacroRef.current = true;
            try {
              return await runSaveTimeMacros({
                macros: commonSettings.macros,
                isAlreadyRunning: false,
                isReadOnly: Boolean(doc.isReadOnly),
                getScript: (id) => PlatformService.getMacroCode(id),
                execute: async (script) => {
                  await runSaveMacroRef.current(script, doc, proposedFileName);
                },
                onSkipNotice: (msg) => showStatusNotification(msg),
              });
            } finally {
              isRunningSaveMacroRef.current = false;
            }
          },
          // S09: マクロ実行完了後の最新バッファ版数を記録（保存中の後続編集を保存済み扱いしないため）
          // S01: 通常保存および Save As「変換しない」時は各行の混在改行をそのまま保持する
          buildTextToSave: (proposedFileName) => {
            snapshotVersion = snapshotBuffer.getVersion();
            const rawTextToSave =
              overrides?.contentOverride !== undefined
                ? overrides.contentOverride
                : explicitLineEnding
                ? snapshotBuffer.getText(explicitLineEnding)
                : snapshotBuffer.getText();
            const ecSaveProps =
              !exportOnly && parsedEditorConfig
                ? resolveEditorConfig(parsedEditorConfig, proposedFileName)
                : null;
            const textToSave = ecSaveProps
              ? applyEditorConfigOnSave(rawTextToSave, ecSaveProps, targetLineEnding)
              : rawTextToSave;
            return { textToSave };
          },
          ensureEncodingLoaded: () => CharEncoding.ensureLoaded(),
          // S08: Shift_JIS / EUC-JP / ISO-2022-JP で変換欠落する文字をピッカー前に検知して警告
          confirmLossless: (textToSave) => {
            const lossCheck = CharEncoding.checkLosslessEncoding(textToSave, targetEncoding);
            if (lossCheck.lossless) return true;
            const sampleChar = lossCheck.firstLossyChar || '?';
            return window.confirm(
              `文字コード「${CharEncoding.getEncodingLabel(targetEncoding)}」では表現できない文字が ${lossCheck.lossyCount} 文字含まれています（例: 「${sampleChar}」）。\n` +
                `このまま保存すると該当文字が「?」に置き換わり失われます。\n\n` +
                `このまま保存を続行しますか？（[キャンセル] で保存を中止し元の本文・ファイルを保持します）`
            );
          },
          encode: (textToSave) =>
            CharEncoding.encode(
              textToSave,
              targetEncoding,
              effectiveBom !== undefined ? { bom: effectiveBom } : undefined
            ),
          // File System Access 仕様上、showSaveFilePicker() で既存ファイルを選ぶと戻る前に 0 バイト化されるため、
          // バックアップ有効時はピッカーを開く前にユーザーへ事前確認する（キャンセル時はピッカーを開かず中止）。
          confirmSaveAsBackup: () => confirmSaveAsBackupBeforePicker(commonSettings.backup.createBackup),
          pickSaveFile: async () => {
            try {
              return await (window as any).showSaveFilePicker({
                suggestedName: targetTitle,
                types: [
                  {
                    description: selectedFilter.description,
                    accept: { 'text/*': selectedFilter.extensions },
                  },
                ],
              });
            } catch (pickerErr: any) {
              if (pickerErr.name === 'AbortError') return undefined;
              throw pickerErr;
            }
          },
          backupSourceBytes: backupSourceRawBytes,
          backupExistingTarget: backupExistingTargetFn,
          downloadFile: (encoded) => {
            const blob = new Blob([encoded as any], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = targetTitle;
            a.click();
            URL.revokeObjectURL(url);
          },
        });
      } else {
        // 経路 A（主経路: showDirectoryPicker() で取得したフォルダへの非破壊保存）
        // 確定した実ファイル名でマクロ -> EditorConfig -> 欠落チェック -> エンコード -> 原本退避 -> 書込を実行。
        result = await executeSafeDirectorySave({
          directoryHandle: overrides.directoryHandle,
          fileName: targetTitle,
          exportOnly,
          confirmOverwrite: (_existingHandle, existingName) =>
            window.confirm(
              `「${existingName}」は既に存在します。上書きしますか？\n\n` +
                `（[OK] 後に保存時マクロ・文字コード検証・原本バックアップを行い、一時ファイルへ書き込み成功時のみ差し替えます）`
            ),
          runMacros: async (actualFileName) => {
            if (isRunningSaveMacroRef.current) {
              return { proceedSave: true };
            }
            isRunningSaveMacroRef.current = true;
            try {
              return await runSaveTimeMacros({
                macros: commonSettings.macros,
                isAlreadyRunning: false,
                isReadOnly: Boolean(doc.isReadOnly),
                getScript: (id) => PlatformService.getMacroCode(id),
                execute: async (script) => {
                  await runSaveMacroRef.current(script, doc, actualFileName);
                },
                onSkipNotice: (msg) => showStatusNotification(msg),
              });
            } finally {
              isRunningSaveMacroRef.current = false;
            }
          },
          buildTextToSave: (actualFileName) => {
            snapshotVersion = snapshotBuffer.getVersion();
            const rawTextToSave =
              overrides?.contentOverride !== undefined
                ? overrides.contentOverride
                : explicitLineEnding
                ? snapshotBuffer.getText(explicitLineEnding)
                : snapshotBuffer.getText();
            const ecSaveProps =
              !exportOnly && parsedEditorConfig
                ? resolveEditorConfig(parsedEditorConfig, actualFileName)
                : null;
            const textToSave = ecSaveProps
              ? applyEditorConfigOnSave(rawTextToSave, ecSaveProps, targetLineEnding)
              : rawTextToSave;
            return { textToSave };
          },
          ensureEncodingLoaded: () => CharEncoding.ensureLoaded(),
          confirmLossless: (textToSave) => {
            const lossCheck = CharEncoding.checkLosslessEncoding(textToSave, targetEncoding);
            if (lossCheck.lossless) return true;
            const sampleChar = lossCheck.firstLossyChar || '?';
            return window.confirm(
              `文字コード「${CharEncoding.getEncodingLabel(targetEncoding)}」では表現できない文字が ${lossCheck.lossyCount} 文字含まれています（例: 「${sampleChar}」）。\n` +
                `このまま保存すると該当文字が「?」に置き換わり失われます。\n\n` +
                `このまま保存を続行しますか？（[キャンセル] で保存を中止し元の本文・ファイルを保持します）`
            );
          },
          encode: (textToSave) =>
            CharEncoding.encode(
              textToSave,
              targetEncoding,
              effectiveBom !== undefined ? { bom: effectiveBom } : undefined
            ),
          backupExistingTarget: backupExistingTargetFn,
        });
      }

      if (!result.saved) {
        if (result.abortedAt === 'skipped-unmodified') {
          showStatusNotification('変更がないため上書き保存をスキップしました（共通設定「ファイル」で変更可能）。');
          return true;
        }
        if (result.abortedAt === 'invalid-filename') {
          alert(result.abortedMessage || 'ファイル名を確認してください。');
          return false;
        }
        if (result.abortedAt === 'macro') {
          showStatusNotification(result.abortedMessage || '保存時マクロエラーにより保存を中止しました。');
          return false;
        }
        if (result.abortedAt === 'picker-activation-lost' && result.encoded) {
          lastSaveAbortedByActivationRef.current = true;
          const msg =
            result.abortedMessage ||
            'ブラウザの操作要件が失効したため保存ダイアログを開けませんでした。再試行ボタンから保存ダイアログを開いてください。';
          showStatusNotification(msg);
          setPendingPickerRetryState({
            doc,
            fileName: targetTitle,
            encoding: targetEncoding,
            lineEnding: explicitLineEnding,
            bom: effectiveBom,
            contentOverride: overrides?.contentOverride,
            exportOnly,
            fileFilter: overrides?.fileFilter,
            textToSave: result.textToSave ?? '',
            encoded: result.encoded,
            snapshotVersion,
            message: msg,
          });
          return false;
        }
        return false;
      }

      if (exportOnly) return true;
      const textToSave = result.textToSave ?? '';
      const encoded = result.encoded!;
      const savedHandle = result.handle as FileSystemFileHandle | undefined;

      if (result.via === 'download') {
        const editedDuringSave = snapshotBuffer.getVersion() !== snapshotVersion;
        // S01: 明示改行変換は保存成功後にのみバッファへ反映
        if (!editedDuringSave && explicitLineEnding && explicitLineEnding !== doc.lineEnding) {
          doc.undoManager.pushState({
            text: snapshotBuffer.getText(),
            cursor: { ...doc.cursor },
            selection: doc.selection ? { ...doc.selection } : null,
            lineEnding: doc.lineEnding,
            encoding: doc.encoding,
            hasBom: doc.hasBom,
          });
          snapshotBuffer.convertAllLineEndings(explicitLineEnding);
        }

        if (!editedDuringSave) {
          snapshotBuffer.clearModifiedStatus();
          doc.undoManager.setCleanText(textToSave);
          PlatformService.clearAutoSave(doc.id);
          PlatformService.clearAutoSave(doc.title);
        }

        const nextTypeId =
          targetTitle !== doc.title ? detectTypeFromFilename(targetTitle, textToSave) : doc.typeSettingId;
        setTabs((prev) =>
          prev.map((t) =>
            t.id === doc.id
              ? {
                  ...t,
                  title: targetTitle,
                  encoding: targetEncoding,
                  lineEnding: targetLineEnding,
                  hasBom: effectiveBom,
                  typeSettingId: nextTypeId,
                  isModified: editedDuringSave ? true : false,
                  rawBytes: encoded.byteLength <= 2 * 1024 * 1024 ? encoded : undefined,
                }
              : t
          )
        );
        addRecentFile(targetTitle);
        return !editedDuringSave;
      }

      if (savedHandle) {
        const file = await savedHandle.getFile();

        // S09: 書き込み完了後に最新バッファ版数を検証し、保存中に追加編集があれば未保存状態を維持
        const editedDuringSave = snapshotBuffer.getVersion() !== snapshotVersion;
        if (!editedDuringSave && explicitLineEnding && explicitLineEnding !== doc.lineEnding) {
          doc.undoManager.pushState({
            text: snapshotBuffer.getText(),
            cursor: { ...doc.cursor },
            selection: doc.selection ? { ...doc.selection } : null,
            lineEnding: doc.lineEnding,
            encoding: doc.encoding,
            hasBom: doc.hasBom,
          });
          snapshotBuffer.convertAllLineEndings(explicitLineEnding);
        }

        if (!editedDuringSave) {
          snapshotBuffer.clearModifiedStatus();
          doc.undoManager.setCleanText(textToSave);
          PlatformService.clearAutoSave(doc.id);
          PlatformService.clearAutoSave(doc.title);
          if (doc.title !== file.name) {
            PlatformService.clearAutoSave(file.name);
          }
        } else {
          showStatusNotification(`「${file.name}」の保存中に追加編集が行われたため、未保存状態を維持しました。`);
        }

        const nextTypeId =
          file.name !== doc.title ? detectTypeFromFilename(file.name, textToSave) : doc.typeSettingId;
        setTabs((prev) =>
          prev.map((t) =>
            t.id === doc.id
              ? {
                  ...t,
                  title: file.name,
                  encoding: targetEncoding,
                  lineEnding: targetLineEnding,
                  hasBom: effectiveBom,
                  typeSettingId: nextTypeId,
                  fileHandle: savedHandle,
                  isModified: editedDuringSave ? true : false,
                  rawBytes: encoded.byteLength <= 2 * 1024 * 1024 ? encoded : undefined,
                }
              : t
          )
        );
        addRecentFile(file.name, savedHandle);
        void FileHandleStore.saveTabHandle(doc.id, savedHandle);
        return !editedDuringSave;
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

  // すべての保存入口から共通の SaveAsDialog を開いて結果を待機する
  const pendingSaveAsResolveRef = useRef<((ok: boolean) => void) | null>(null);
  const lastSaveAbortedByActivationRef = useRef<boolean>(false);

  const resolvePendingSaveAs = (ok: boolean) => {
    const resolve = pendingSaveAsResolveRef.current;
    pendingSaveAsResolveRef.current = null;
    if (resolve) resolve(ok);
  };

  const requestSaveAsDialogForDoc = (doc: TabDoc): Promise<boolean> => {
    if (pendingSaveAsResolveRef.current) {
      return Promise.resolve(false);
    }
    setActiveTabId(doc.id);
    setPutFileDialogState(null);
    setSaveAsTargetDoc(doc);
    setIsSaveAsOpen(true);
    return new Promise<boolean>((resolve) => {
      pendingSaveAsResolveRef.current = resolve;
    });
  };

  const saveDocWithUnifiedRouting = (doc: TabDoc): Promise<boolean> =>
    saveDocumentWithEntryRouting(doc, {
      focusTab: (tabId) => setActiveTabId(tabId),
      promptSaveAsDialog: (target) => requestSaveAsDialogForDoc(target),
      overwriteDirectly: (target) => saveDocument(target, false),
    });

  // C38: すべて上書き保存（本家仕様互換: 保存先未確定の無題文書・読み取り専用文書はダイアログを開かずスキップし件数通知）
  const handleSaveAll = async () => {
    await saveAllWithEntryRouting(tabs, {
      overwriteDirectly: (tab) => saveDocument(tab, false),
      onInterrupted: (tab, res) => {
        const skippedParts: string[] = [];
        if (res.skippedUntitledTabIds.length > 0) {
          skippedParts.push(`無題 ${res.skippedUntitledTabIds.length} 件スキップ`);
        }
        if (res.skippedReadOnlyTabIds.length > 0) {
          skippedParts.push(`読み取り専用 ${res.skippedReadOnlyTabIds.length} 件スキップ`);
        }
        const suffix = skippedParts.length > 0 ? `（${skippedParts.join('、')}）` : '';
        showStatusNotification(
          `「${tab.title}」の保存がキャンセルまたは未完了のため、すべて保存を中断しました${suffix}。`
        );
      },
      onComplete: (res) => {
        const skippedUntitled = res.skippedUntitledTabIds.length;
        const skippedReadOnly = res.skippedReadOnlyTabIds.length;
        if (skippedUntitled > 0 || skippedReadOnly > 0) {
          const parts: string[] = [`保存済み ${res.savedTabIds.length} 件`];
          if (skippedUntitled > 0) parts.push(`無題（保存先未確定）${skippedUntitled} 件をスキップ`);
          if (skippedReadOnly > 0) parts.push(`読み取り専用 ${skippedReadOnly} 件をスキップ`);
          showStatusNotification(
            `すべて上書き保存: ${parts.join('、')}しました（本家仕様により無題文書ではダイアログを開きません）。`
          );
        }
      },
    });
  };

  // F_FILESAVE_QUIET / save-quiet: 静かに上書き保存（本家互換として無題・読み取り専用文書はダイアログを開かずスキップして通知）
  const handleSaveQuiet = async () => {
    await saveQuietWithEntryRouting(currentDoc, {
      overwriteDirectly: (target) => saveDocument(target, false),
      onSkippedUntitled: (doc) => {
        showStatusNotification(
          `「${doc.title}」は保存先未確定（無題）のため、静かに上書き保存をスキップしました（ダイアログは開きません）。`
        );
      },
      onSkippedReadOnly: (doc) => {
        showStatusNotification(
          `「${doc.title}」はビューモード（読み取り専用）のため、静かに上書き保存をスキップしました。`
        );
      },
    });
  };

  // transient activation 失効時の再試行ダイアログを閉じる共通キャンセル処理
  const handleCancelPendingPickerRetry = () => {
    const retry = pendingPickerRetryState;
    setPendingPickerRetryState(null);
    lastSaveAbortedByActivationRef.current = false;
    if (retry && !retry.exportOnly) {
      resolvePendingSaveAs(false);
    } else if (!retry && pendingSaveAsResolveRef.current) {
      resolvePendingSaveAs(false);
    }
    restoreEditorFocus();
  };

  // 行インデント (字下げ)
  const handleIndent = useCallback(() => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    pushUndoState();
    if (isRecordingMacro) macroRecorderRef.current.record('S_IndentTab(0);');
    const sel = activeSelection;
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
      currentDoc.buffer.insert({ line: activeCursor.line, column: 0 }, tabStr);
    }
    updateCurrentDoc((d) => ({ ...d, isModified: true }));
  }, [currentDoc, activeCursor, activeSelection, activeTypeSetting, pushUndoState, updateCurrentDoc, isRecordingMacro, showStatusNotification]);

  // 行逆インデント (字上げ)
  const handleUnindent = useCallback(() => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const sel = activeSelection;
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    let sLine = activeCursor.line;
    let eLine = activeCursor.line;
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
  }, [currentDoc, activeCursor.line, activeSelection, activeTypeSetting, pushUndoState, updateCurrentDoc, isRecordingMacro, showStatusNotification]);

  // C38: 同名 C/C++ ソース/ヘッダーを開く (Shift+Ctrl+C) - 大文字小文字無視・.cc/.cxx/.hxx/.hh 対応・新規内容適正化
  const handleToggleHeaderSource = useCallback(() => {
    const curTitle = currentDoc.title;
    const extMatch = curTitle.match(/\.([^.]+)$/);
    if (!extMatch) {
      alert('現在のファイルは C/C++ ソースまたはヘッダーではありません。');
      return;
    }
    const extLower = extMatch[1].toLowerCase();
    const baseName = curTitle.slice(0, -(extMatch[1].length + 1));
    const sourceExts = ['cpp', 'cc', 'cxx', 'c'];
    const headerExts = ['h', 'hpp', 'hxx', 'hh'];
    const isSource = sourceExts.includes(extLower);
    const isHeader = headerExts.includes(extLower);
    if (!isSource && !isHeader) {
      alert('現在のファイルは C/C++ ソースまたはヘッダーではありません。');
      return;
    }

    const candidateExts = isSource ? headerExts : sourceExts;
    const existing = tabs.find((t) =>
      candidateExts.some((ce) => t.title.toLowerCase() === `${baseName}.${ce}`.toLowerCase())
    );
    if (existing) {
      setActiveTabId(existing.id);
      setActiveTypeId(existing.typeSettingId || detectTypeFromFilename(existing.title, existing.buffer.getText()));
      return;
    }

    const targetExt = isSource ? '.h' : '.cpp';
    const targetTitle = baseName + targetExt;
    const cppType = typeSettingsList.find((t) => t.id === 'type-cpp');
    const defEncoding = resolveTypeDefaultEncoding(cppType);
    const defEol = resolveTypeDefaultLineEnding(cppType);
    const eolStr = lineEndingToString(defEol);
    const initialBody = isSource
      ? `// ${targetTitle}${eolStr}#pragma once${eolStr}${eolStr}`
      : `#include "${curTitle}"${eolStr}${eolStr}`;
    const newId = `tab-${Date.now()}`;
    const newDoc: TabDoc = {
      id: newId,
      title: targetTitle,
      buffer: new TextBuffer(initialBody, defEol),
      encoding: defEncoding,
      lineEnding: defEol,
      hasBom: defEncoding === 'UTF-8-BOM' || defEncoding === 'UTF-16LE' || defEncoding === 'UTF-16BE',
      isModified: true,
      cursor: { line: isSource ? 3 : 2, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      undoManager: new UndoManager(maxUndoRef.current || 100, initialBody),
      typeSettingId: 'type-cpp',
    };
    setTabs((prev) => [...prev, newDoc]);
    setActiveTabId(newId);
    setActiveTypeId('type-cpp');
  }, [currentDoc, tabs, typeSettingsList, detectTypeFromFilename, setActiveTypeId, resolveTypeDefaultEncoding, resolveTypeDefaultLineEnding]);

  // ファイルを開く (C29: ASCII のみファイル時は共通設定の既定文字コードを引き継ぐ / S10: hasBom 保持 / P22: 2MB超ハンドル付ファイルは rawBytes 常駐回避)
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
        if (!confirmEditorFileSize(file, { warnEnabled: commonSettings.file.warnLargeFile !== false, warnThresholdMb: commonSettings.file.largeFileWarningMb ?? 10 })) return;
        const arrayBuf = await file.arrayBuffer();
        const rawBytes = new Uint8Array(arrayBuf);
        if (CharEncoding.checkHasNullBytes(rawBytes)) {
          if (!confirm(`ファイル「${file.name}」の中に NULL(0x00) 文字が含まれています。\nバイナリファイル、または異なる文字コードの可能性がありますが、開きますか？`)) {
            return;
          }
        }
        await CharEncoding.ensureLoaded();
    const decoded = CharEncoding.decode(rawBytes, commonSettings.file.defaultEncoding);

        const newId = `tab-${Date.now()}`;
        const detectedTypeId = detectTypeFromFilename(file.name, decoded.text);
        const newDoc: TabDoc = {
          id: newId,
          title: file.name,
          buffer: new TextBuffer(decoded.text, decoded.lineEnding),
          encoding: decoded.encoding,
          lineEnding: decoded.lineEnding,
          hasBom: decoded.hasBom,
          isModified: false,
          fileHandle,
          rawBytes: rawBytes.byteLength <= 2 * 1024 * 1024 ? rawBytes : undefined,
          cursor: { line: 0, column: 0 },
          selection: null,
          bookmarkManager: new BookmarkManager(),
          undoManager: new UndoManager(maxUndoRef.current || 100, decoded.text),
          typeSettingId: detectedTypeId,
        };
        addOrReplaceTab(applyEditorConfigToNewDoc(newDoc));
        addRecentFile(file.name, fileHandle);
      } else {
        const input = document.createElement('input');
        input.type = 'file';
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file) return;
          if (!confirmEditorFileSize(file, { warnEnabled: commonSettings.file.warnLargeFile !== false, warnThresholdMb: commonSettings.file.largeFileWarningMb ?? 10 })) return;
          const arrayBuf = await file.arrayBuffer();
          const rawBytes = new Uint8Array(arrayBuf);
          if (CharEncoding.checkHasNullBytes(rawBytes)) {
            if (!confirm(`ファイル「${file.name}」の中に NULL(0x00) 文字が含まれています。\nバイナリファイル、または異なる文字コードの可能性がありますが、開きますか？`)) {
              return;
            }
          }
          await CharEncoding.ensureLoaded();
    const decoded = CharEncoding.decode(rawBytes, commonSettings.file.defaultEncoding);
          const newId = `tab-${Date.now()}`;
          const detectedTypeId = detectTypeFromFilename(file.name, decoded.text);
          const newDoc: TabDoc = {
            id: newId,
            title: file.name,
            buffer: new TextBuffer(decoded.text, decoded.lineEnding),
            encoding: decoded.encoding,
            lineEnding: decoded.lineEnding,
            hasBom: decoded.hasBom,
            isModified: false,
            rawBytes,
            cursor: { line: 0, column: 0 },
            selection: null,
            bookmarkManager: new BookmarkManager(),
            undoManager: new UndoManager(maxUndoRef.current || 100, decoded.text),
            typeSettingId: detectedTypeId,
          };
          addOrReplaceTab(applyEditorConfigToNewDoc(newDoc));
          addRecentFile(file.name);
        };
        input.click();
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') console.error(err);
    }
  }, [detectTypeFromFilename, addRecentFile, addOrReplaceTab, commonSettings.file.defaultEncoding, commonSettings.file.warnLargeFile, commonSettings.file.largeFileWarningMb, applyEditorConfigToNewDoc]);

  // S03: ファイルハンドルから最新バイトを安全に読み取る共通ヘルパー（読み取り失敗時は null を返し本文を壊さない）
  const readSourceBytesForDoc = useCallback(async (doc: TabDoc): Promise<Uint8Array | null> => {
    if (doc.fileHandle) {
      try {
        if (typeof doc.fileHandle.queryPermission === 'function') {
          let perm = await doc.fileHandle.queryPermission({ mode: 'read' });
          if (perm !== 'granted' && typeof doc.fileHandle.requestPermission === 'function') {
            perm = await doc.fileHandle.requestPermission({ mode: 'read' });
          }
          if (perm !== 'granted') {
            showStatusNotification('ファイルの読み取り権限が拒否されたため、現在の編集内容を保持しました。');
            return null;
          }
        }
        const file: File = await doc.fileHandle.getFile();
        if (!confirmEditorFileSize(file)) return null;
        return new Uint8Array(await file.arrayBuffer());
      } catch (err) {
        console.warn('Failed to read bytes from fileHandle:', err);
        showStatusNotification('元ファイルの読み取りに失敗したため、現在の編集内容を保持しました。');
        return null;
      }
    }
    if (doc.rawBytes) {
      return doc.rawBytes;
    }
    return null;
  }, [showStatusNotification]);

  // S03: 開き直す (指定文字コードで元ファイルまたは原バイトから再デコード、取得失敗時は本文・設定を変更しない)
  const handleReopenWithEncoding = useCallback(async (enc: CharacterEncoding) => {
    if (currentDoc.isModified) {
      if (!confirm(`「${currentDoc.title}」の変更を破棄して、${CharEncoding.getEncodingLabel(enc)} で開き直しますか？`)) {
        return;
      }
    }
    const bytes = await readSourceBytesForDoc(currentDoc);
    if (!bytes) {
      if (!currentDoc.fileHandle) {
        showStatusNotification('元のファイルデータが存在しないため開き直せません（現在の内容を保持しました）。');
      }
      return;
    }
    await CharEncoding.ensureLoaded();
    const decoded = CharEncoding.decodeWithEncoding(bytes, enc);
    currentDoc.buffer.setText(decoded.text);
    currentDoc.buffer.setDefaultLineEnding(decoded.lineEnding);
    currentDoc.buffer.clearModifiedStatus();
    currentDoc.undoManager.setCleanText(decoded.text);
    updateCurrentDoc((d) => ({
      ...d,
      encoding: enc,
      lineEnding: decoded.lineEnding,
      hasBom: decoded.hasBom,
      rawBytes: d.fileHandle && bytes.byteLength > 2 * 1024 * 1024 ? undefined : bytes,
      cursor: { line: 0, column: 0 },
      selection: null,
      isModified: false,
    }));
  }, [currentDoc, readSourceBytesForDoc, updateCurrentDoc, showStatusNotification]);

  // 最近使ったファイル履歴から開く (IndexedDB ファイルハンドル対応)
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
          await CharEncoding.ensureLoaded();
    const decoded = CharEncoding.decode(rawBytes, commonSettings.file.defaultEncoding);

          const newId = `tab-${Date.now()}`;
          const detectedTypeId = detectTypeFromFilename(file.name, decoded.text);
          const newDoc: TabDoc = {
            id: newId,
            title: file.name,
            buffer: new TextBuffer(decoded.text, decoded.lineEnding),
            encoding: decoded.encoding,
            lineEnding: decoded.lineEnding,
            hasBom: decoded.hasBom,
            isModified: false,
            fileHandle: handle,
            rawBytes: rawBytes.byteLength <= 2 * 1024 * 1024 ? rawBytes : undefined,
            cursor: { line: 0, column: 0 },
            selection: null,
            bookmarkManager: new BookmarkManager(),
            undoManager: new UndoManager(maxUndoRef.current || 100, decoded.text),
            typeSettingId: detectedTypeId,
          };
          addOrReplaceTab(applyEditorConfigToNewDoc(newDoc));
          addRecentFile(file.name, handle);
          return;
        }
      } catch (err) {
        console.warn('Failed to open file via stored handle, fallback to handleOpen:', err);
      }
    }

    handleOpen();
  }, [tabs, detectTypeFromFilename, addRecentFile, handleOpen, addOrReplaceTab, commonSettings.file.defaultEncoding, applyEditorConfigToNewDoc]);

  // 上書き保存 / 名前を付けて保存（ハンドル未取得の初回保存は全入口で共通 SaveAsDialog へ誘導）
  const handleSave = async (saveAs: boolean = false) => {
    if (saveAs) {
      return await requestSaveAsDialogForDoc(currentDoc);
    }
    return await saveDocWithUnifiedRouting(currentDoc);
  };

  // 名前を付けて保存ダイアログ確定ハンドラ（経路 A: directoryHandle / 経路 B: useStandardPicker）
  const handleConfirmSaveAs = async (params: SaveAsParams) => {
    setIsSaveAsOpen(false);
    const activePutFile = putFileDialogState;
    const targetDoc = saveAsTargetDoc ?? currentDoc;
    setPutFileDialogState(null);
    setSaveAsTargetDoc(null);
    if (activePutFile) {
      await saveDocument(activePutFile.doc, true, {
        fileName: params.fileName,
        encoding: params.encoding,
        lineEnding: params.lineEnding === 'keep' ? undefined : params.lineEnding,
        bom: params.bom,
        contentOverride: activePutFile.contentOverride,
        exportOnly: true,
        directoryHandle: params.directoryHandle,
        useStandardPicker: params.useStandardPicker,
        fileFilter: params.fileFilter,
      });
      restoreEditorFocus();
      return;
    }
    lastSaveAbortedByActivationRef.current = false;
    const ok = await saveDocument(targetDoc, true, {
      fileName: params.fileName,
      encoding: params.encoding,
      lineEnding: params.lineEnding === 'keep' ? undefined : params.lineEnding,
      bom: params.bom,
      directoryHandle: params.directoryHandle,
      useStandardPicker: params.useStandardPicker,
      fileFilter: params.fileFilter,
    });
    // transient activation 失効時は再試行モーダル完了まで pendingSaveAsResolveRef を保持
    if (!ok && lastSaveAbortedByActivationRef.current) {
      return;
    }
    resolvePendingSaveAs(ok);
    if (!ok) {
      restoreEditorFocus();
    }
  };

  // タブ強制即時クローズ (S05: タブ固有 ID で自動保存をクリーンアップし同名他タブを消さない / 関数型更新で直前のタブ追加を失わない)
  const closeTabDirect = (id: string) => {
    const currentTabs = tabsRef.current;
    const target = currentTabs.find((t) => t.id === id);
    if (target) {
      PlatformService.clearAutoSave(target.id);
    }
    void FileHandleStore.removeTabHandle(id);

    if (currentTabs.length === 1) {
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
          hasBom: defEncoding === 'UTF-8-BOM' || defEncoding === 'UTF-16LE' || defEncoding === 'UTF-16BE',
          isModified: false,
          cursor: { line: 0, column: 0 },
          selection: null,
          bookmarkManager: new BookmarkManager(),
          undoManager: new UndoManager(maxUndoRef.current || 100, ''),
          typeSettingId: 'type-text',
        },
      ]);
      setActiveTabId(freshId);
      setActiveTypeId('type-text');
      return;
    }

    setTabs((prev) => {
      const filtered = prev.filter((t) => t.id !== id);
      return filtered.length > 0 ? filtered : prev;
    });
    if (activeTabIdRef.current === id) {
      const remaining = currentTabs.filter((t) => t.id !== id);
      if (remaining.length > 0) {
        setActiveTabId(remaining[0].id);
      }
    }
  };

  // タブ閉じる (C38: 無題タブの「はい」は SaveAsDialog を経由して文字コード・改行選択可能にする)
  const handleCloseTab = (id: string, force: boolean = false, afterClose?: () => void) => {
    const target = tabs.find((t) => t.id === id);
    if (!target) return;

    if (target.isModified && !force) {
      setSaveConfirmState({
        tabId: id,
        title: target.title,
        onYes: async () => {
          setSaveConfirmState(null);
          const saved = await saveDocWithUnifiedRouting(target);
          if (saved) {
            closeTabDirect(id);
            afterClose?.();
          } else {
            restoreEditorFocus();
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
  useEffect(() => {
    handleCloseTabRef.current = (id: string) => handleCloseTab(id);
  });

  // 編集の全終了 (Shift+Alt+F4)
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
          const saved = await saveDocWithUnifiedRouting(tab);
          if (!saved) {
            restoreEditorFocus();
            return;
          }
        }
      }
    }

    tabs.forEach((t) => {
      PlatformService.clearAutoSave(t.id);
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
        undoManager: new UndoManager(maxUndoRef.current || 100, ''),
        typeSettingId: 'type-text',
      },
    ]);
    setActiveTabId(newTabId);
    setActiveTypeId('type-text');
    restoreEditorFocus();
  };

  // 指定条件に一致するタブをまとめて閉じる (Win32 3択保存確認対応・未保存内容は無確認で破棄しない)
  const handleCloseTabsByTargets = async (targets: TabDoc[], keepId: string) => {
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
          const saved = await saveDocWithUnifiedRouting(tab);
          if (!saved) {
            restoreEditorFocus();
            return;
          }
        }
      }
    }

    const targetIds = new Set(targets.map((t) => t.id));
    targets.forEach((t) => {
      PlatformService.clearAutoSave(t.id);
      void FileHandleStore.removeTabHandle(t.id);
    });

    setTabs((prev) => prev.filter((t) => !targetIds.has(t.id)));
    setActiveTabId(keepId);
    const kept = tabs.find((t) => t.id === keepId);
    if (kept) {
      setActiveTypeId(kept.typeSettingId || detectTypeFromFilename(kept.title, kept.buffer.getText()));
    }
    restoreEditorFocus();
  };

  // 他のタブをすべて閉じる (Win32 3択保存確認対応)
  const handleCloseOtherTabs = async (keepId: string) => {
    const targets = tabs.filter((t) => t.id !== keepId);
    await handleCloseTabsByTargets(targets, keepId);
  };

  // 左のタブをすべて閉じる (Win32 3択保存確認対応)
  const handleCloseLeftTabs = async (keepId: string) => {
    const idx = tabs.findIndex((t) => t.id === keepId);
    if (idx <= 0) return;
    await handleCloseTabsByTargets(tabs.slice(0, idx), keepId);
  };

  // 右のタブをすべて閉じる (Win32 3択保存確認対応)
  const handleCloseRightTabs = async (keepId: string) => {
    const idx = tabs.findIndex((t) => t.id === keepId);
    if (idx < 0 || idx >= tabs.length - 1) return;
    await handleCloseTabsByTargets(tabs.slice(idx + 1), keepId);
  };

  // グループごとの直近アクティブタブ記憶（NextGroup / PrevGroup で復帰先を選ぶ）
  const lastActiveTabByGroupRef = useRef<Record<number, string>>({});
  useEffect(() => {
    const gid = normalizeGroupId(currentDoc.groupId);
    lastActiveTabByGroupRef.current[gid] = activeTabId;
  }, [activeTabId, currentDoc.groupId]);

  const handleSeparateTabToNewGroup = useCallback(() => {
    const result = separateTabToNewGroup(tabs, activeTabId);
    if (!result) {
      showStatusNotification('現在のグループにはタブが1つしかないため、新規グループに分離できません。');
      return;
    }
    setTabs(result.tabs);
    showStatusNotification(`新規タブグループ（G${getOrderedGroupIds(result.tabs).indexOf(result.newGroupId) + 1}）へ分離しました。`);
  }, [tabs, activeTabId, showStatusNotification]);

  const handleMoveTabToGroup = useCallback((direction: 'next' | 'prev') => {
    const result = moveTabToAdjacentGroup(tabs, activeTabId, direction);
    if (!result) {
      showStatusNotification('タブグループが1つしかないため移動できません。');
      return;
    }
    setTabs(result.tabs);
    const labelIdx = getOrderedGroupIds(result.tabs).indexOf(result.targetGroupId) + 1;
    showStatusNotification(`タブをグループ G${labelIdx} へ移動しました。`);
  }, [tabs, activeTabId, showStatusNotification]);

  const handleSwitchGroup = useCallback((direction: 'next' | 'prev') => {
    const result = switchAdjacentGroup(tabs, activeTabId, direction, lastActiveTabByGroupRef.current);
    if (!result) {
      showStatusNotification('タブグループが1つしかないため切り替えできません。');
      return;
    }
    setActiveTabId(result.targetTabId);
    const targetDoc = tabs.find((t) => t.id === result.targetTabId);
    if (targetDoc) {
      setActiveTypeId(targetDoc.typeSettingId || detectTypeFromFilename(targetDoc.title, targetDoc.buffer.getText()));
    }
    const labelIdx = getOrderedGroupIds(tabs).indexOf(result.targetGroupId) + 1;
    showStatusNotification(`グループ G${labelIdx} に切り替えました。`);
  }, [tabs, activeTabId, detectTypeFromFilename, setActiveTypeId, showStatusNotification]);

  const handleCloseCurrentGroup = async () => {
    const groupOrder = getOrderedGroupIds(tabs);
    if (groupOrder.length <= 1) {
      await handleCloseAllTabs();
      return;
    }
    const curGid = normalizeGroupId(currentDoc.groupId);
    const targets = tabs.filter((t) => normalizeGroupId(t.groupId) === curGid);
    const remaining = tabs.filter((t) => normalizeGroupId(t.groupId) !== curGid);
    if (remaining.length === 0) {
      await handleCloseAllTabs();
      return;
    }
    const curGroupIdx = groupOrder.indexOf(curGid);
    const fallbackGroupId = groupOrder[(curGroupIdx + 1) % groupOrder.length];
    const rememberedId = lastActiveTabByGroupRef.current[fallbackGroupId];
    const keepTab =
      (rememberedId ? remaining.find((t) => t.id === rememberedId) : undefined) ??
      remaining.find((t) => normalizeGroupId(t.groupId) === fallbackGroupId) ??
      remaining[0];
    await handleCloseTabsByTargets(targets, keepTab.id);
  };

  // タブ並び替え (Drag and Drop・別グループへドロップした場合はそのグループへ編入し連続性を維持)
  const handleReorderTabs = (fromIdx: number, toIdx: number) => {
    setTabs((prev) => {
      if (fromIdx < 0 || fromIdx >= prev.length || toIdx < 0 || toIdx >= prev.length || fromIdx === toIdx) {
        return prev;
      }
      const next = [...prev];
      const targetGroupId = normalizeGroupId(prev[toIdx].groupId);
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, { ...moved, groupId: targetGroupId });
      return reorderTabsByGroup(next);
    });
  };

  // 検索マークの切替え (Ctrl+F3 - 選択文字列またはカーソル位置の単語を自動抽出)
  const handleToggleSearchMark = useCallback(() => {
    if (searchHighlight) {
      setSearchHighlight(null);
      return;
    }
    let query = '';
    if (activeSelection) {
      query = currentDoc.buffer.getTextInRange(activeSelection);
    }
    if (!query) {
      const lineText = currentDoc.buffer.getLine(activeCursor.line) || '';
      const col = activeCursor.column;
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
  }, [currentDoc, activeCursor.line, activeCursor.column, activeSelection, searchHighlight, incSearchQuery]);

  const encodeSearchMacroFlags = (opts: SearchOptions): number => {
    let flags = 0;
    if (opts.matchWholeWord) flags |= 0x01;
    if (opts.matchCase) flags |= 0x02;
    if (opts.isRegex) flags |= 0x04;
    if (opts.notifyNotFound !== false) flags |= 0x08;
    if (opts.wrapAround !== false) flags |= 0x20;
    return flags;
  };

  // 検索処理 (サクラエディタ標準 F3/Shift+F3 対応・直前の詳細検索オプションを保持)
  const handleFindNext = (options?: SearchOptions, quiet: boolean = false, startPosOverride?: Position) => {
    if (options && options.query) {
      setLastSearchOptions(options);
    }
    const opts =
      options ||
      (lastSearchOptions &&
      (!searchHighlight || lastSearchOptions.query === searchHighlight.query)
        ? lastSearchOptions
        : searchHighlight
        ? { ...searchHighlight, matchWholeWord: false }
        : null);
    if (!opts || !opts.query) {
      if (!quiet) {
        openSearchDialog(false);
      }
      return;
    }
    if (isRecordingMacro && !quiet) {
      macroRecorderRef.current.record(
        `S_SearchNext(${formatSakuraMacroString(opts.query)}, ${encodeSearchMacroFlags(opts)});`
      );
    }
    if (!searchOriginPos) {
      setSearchOriginPos(activeCursor);
    }
    setSearchHighlight({
      query: opts.query,
      isRegex: opts.isRegex,
      matchCase: opts.matchCase,
      matchWholeWord: opts.matchWholeWord,
    });
    const match = SearchEngine.findNext(currentDoc.buffer, opts, startPosOverride ?? activeCursor);
    if (match) {
      const endLine = match.endLine ?? match.line;
      const newPos = { line: endLine, column: match.endCol };
      setActivePaneState({
        cursor: newPos,
        selection: {
          start: { line: match.line, column: match.startCol },
          end: newPos,
          isBoxSelect: false,
        },
      });
      if (match.wrapped) {
        showStatusNotification('※先頭から循環検索しました');
      }
    } else if (!quiet && opts.notifyNotFound !== false) {
      alert(`「${opts.query}」は見つかりませんでした。`);
    }
  };

  const handleFindPrevious = (options?: SearchOptions, quiet: boolean = false) => {
    if (options && options.query) {
      setLastSearchOptions(options);
    }
    const opts =
      options ||
      (lastSearchOptions &&
      (!searchHighlight || lastSearchOptions.query === searchHighlight.query)
        ? lastSearchOptions
        : searchHighlight
        ? { ...searchHighlight, matchWholeWord: false }
        : null);
    if (!opts || !opts.query) {
      if (!quiet) {
        openSearchDialog(false);
      }
      return;
    }
    if (isRecordingMacro && !quiet) {
      macroRecorderRef.current.record(
        `S_SearchPrev(${formatSakuraMacroString(opts.query)}, ${encodeSearchMacroFlags(opts)});`
      );
    }
    if (!searchOriginPos) {
      setSearchOriginPos(activeCursor);
    }
    setSearchHighlight({
      query: opts.query,
      isRegex: opts.isRegex,
      matchCase: opts.matchCase,
      matchWholeWord: opts.matchWholeWord,
    });
    let searchFrom = activeCursor;
    if (activeSelection) {
      const s = activeSelection.start;
      const e = activeSelection.end;
      const isStartBefore = s.line < e.line || (s.line === e.line && s.column < e.column);
      searchFrom = isStartBefore ? s : e;
    }
    const match = SearchEngine.findPrevious(currentDoc.buffer, opts, searchFrom);
    if (match) {
      const endLine = match.endLine ?? match.line;
      const newPos = { line: endLine, column: match.endCol };
      setActivePaneState({
        cursor: newPos,
        selection: {
          start: { line: match.line, column: match.startCol },
          end: newPos,
          isBoxSelect: false,
        },
      });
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
      return;
    }
    if (incSearchIsRegex) {
      const safety = SearchEngine.validateRegexSafety(q);
      if (!safety.safe) {
        setSearchHighlight(null);
        showStatusNotification(safety.reason || '正規表現が安全制限を超えました');
        return;
      }
      try {
        // eslint-disable-next-line no-new
        new RegExp(q, incSearchMatchCase ? '' : 'i');
      } catch (err) {
        setSearchHighlight(null);
        showStatusNotification(`正規表現エラー: ${err instanceof Error ? err.message : String(err)}`);
        return;
      }
    }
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

  // P06: バッファ版数を依存に含め、単一行検索時は全文連結を回避して件数集計
  const currentDocBufferVersion = currentDoc.buffer.getVersion();
  const incSearchMatchCount = useMemo(() => {
    if (!incSearchQuery) return 0;
    void currentDocBufferVersion;
    try {
      return SearchEngine.countMatchesInBuffer(currentDoc.buffer, {
        query: incSearchQuery,
        isRegex: incSearchIsRegex,
        matchCase: incSearchMatchCase,
        matchWholeWord: false,
      });
    } catch {
      return 0;
    }
  }, [currentDoc.buffer, currentDocBufferVersion, incSearchQuery, incSearchMatchCase, incSearchIsRegex]);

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

    let nextSearchStart: Position | undefined;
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
        nextSearchStart = { line: nextLine, column: 0 };
        setActivePaneState({
          isModified: true,
          selection: null,
          cursor: { line: nextLine, column: 0 },
        });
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
      nextSearchStart = newPos;
      setActivePaneState({
        isModified: true,
        selection: null,
        cursor: newPos,
      });
      return true;
    };

    let replaced = false;
    if (activeSelection) {
      replaced = applyToSelection(activeSelection);
    }

    // 連続置換 ON かつ現在未選択（または未一致）の場合は次を検索して即座に置換する
    if (!replaced && extra?.consecutiveReplace && testRegex) {
      const nextHit = SearchEngine.findNext(currentDoc.buffer, options, activeCursor, false);
      if (nextHit) {
        applyToSelection({
          start: { line: nextHit.line, column: nextHit.startCol },
          end: { line: nextHit.endLine ?? nextHit.line, column: nextHit.endCol },
          isBoxSelect: false,
        });
      }
    }

    // S22: 置換後の位置（React 再描画前の古いカーソルではなく）から次を検索する
    handleFindNext(options, false, nextSearchStart);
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

    // 選択範囲内すべて置換（未選択時はファイル全体へフォールバックせず無変更で終了、矩形選択と各行改行コードを保護）
    if (scope === 'selection') {
      const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
      const selRes = replaceInSelection(
        currentDoc.buffer,
        activeSelection,
        options,
        replaceText,
        target,
        tabSize,
        pushUndoState
      );
      if (selRes.status === 'no-selection') {
        showStatusNotification('選択範囲がありません（選択範囲置換は実行されませんでした）');
        return;
      }
      if (selRes.status === 'invalid-regex') {
        if (selRes.error) alert(selRes.error);
        return;
      }
      if (selRes.status === 'no-match') {
        alert(
          target === 'delete'
            ? '選択範囲内に置換対象が見つかりませんでした。(0 行削除)'
            : '選択範囲内に置換対象が見つかりませんでした。(0 箇所置換)'
        );
        return;
      }
      updateCurrentDoc((d) => ({
        ...d,
        isModified: true,
        selection: null,
        cursor: selRes.newCursor || d.cursor,
      }));
      alert(
        selRes.status === 'deleted'
          ? `選択範囲内の ${selRes.count} 行を削除しました。`
          : `選択範囲内の ${selRes.count} 箇所を置換しました。`
      );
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
  const applyTransform = (transformFn: (text: string, startVisualCol: number) => string) => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
    if (activeSelection) {
      if (
        activeSelection.isBoxSelect &&
        activeSelection.boxStartCol !== undefined &&
        activeSelection.boxEndCol !== undefined
      ) {
        pushUndoState();
        // 矩形選択範囲に対する変換（表示桁単位で正確にスライス）
        const sLine = Math.min(activeSelection.start.line, activeSelection.end.line);
        const eLine = Math.max(activeSelection.start.line, activeSelection.end.line);
        const sCol = Math.min(activeSelection.boxStartCol, activeSelection.boxEndCol);
        const eCol = Math.max(activeSelection.boxStartCol, activeSelection.boxEndCol);
        for (let l = sLine; l <= eLine; l++) {
          const lineText = currentDoc.buffer.getLine(l);
          const { startIdx, endIdx, startVCol } = TextBuffer.visualColsToCharRange(lineText, sCol, eCol, tabSize);
          if (startIdx < endIdx) {
            const left = lineText.substring(0, startIdx);
            const mid = lineText.substring(startIdx, endIdx);
            const right = lineText.substring(endIdx);
            const transformed = transformFn(mid, startVCol);
            currentDoc.buffer.replaceLine(l, left + transformed + right);
          }
        }
        updateCurrentDoc((d) => ({ ...d, isModified: true }));
      } else {
        // 通常のストリーム選択範囲に対する変換（各行の選択箇所のみ更新し、開始表示桁・既存改行コード・選択外・Undo 1回を保持）
        let { start, end } = activeSelection;
        if (start.line > end.line || (start.line === end.line && start.column > end.column)) {
          const tmp = start;
          start = end;
          end = tmp;
        }
        const lineCount = currentDoc.buffer.getLineCount();
        const startLine = Math.max(0, Math.min(start.line, lineCount - 1));
        const endLine = Math.max(startLine, Math.min(end.line, lineCount - 1));
        const startLineText = currentDoc.buffer.getLine(startLine);
        const endLineText = currentDoc.buffer.getLine(endLine);
        const startCol = Math.max(0, Math.min(start.column, startLineText.length));
        const endCol =
          startLine === endLine
            ? Math.max(startCol, Math.min(end.column, endLineText.length))
            : Math.max(0, Math.min(end.column, endLineText.length));
        const normStart: Position = { line: startLine, column: startCol };
        const normEnd: Position = { line: endLine, column: endCol };

        const lineUpdates: Array<{
          line: number;
          nextLineText: string;
          changed: boolean;
          endCol: number;
        }> = [];
        let hasNewlineInTransform = false;

        for (let l = startLine; l <= endLine; l++) {
          const lineText = currentDoc.buffer.getLine(l);
          const segStart = l === startLine ? startCol : 0;
          const segEnd = l === endLine ? endCol : lineText.length;
          const left = lineText.slice(0, segStart);
          const mid = lineText.slice(segStart, segEnd);
          const right = lineText.slice(segEnd);
          const lineStartVCol =
            l === startLine
              ? TextBuffer.visualColsToCharRange(left, 0, Number.MAX_SAFE_INTEGER, tabSize).endVCol
              : 0;
          const transformed = segStart < segEnd ? transformFn(mid, lineStartVCol) : '';
          if (transformed.includes('\n') || transformed.includes('\r')) {
            hasNewlineInTransform = true;
            break;
          }
          const nextLineText = left + transformed + right;
          lineUpdates.push({
            line: l,
            nextLineText,
            changed: nextLineText !== lineText,
            endCol: left.length + transformed.length,
          });
        }

        if (!hasNewlineInTransform) {
          if (!lineUpdates.some((u) => u.changed)) return;
          pushUndoState();
          for (const u of lineUpdates) {
            if (u.changed) {
              currentDoc.buffer.replaceLine(u.line, u.nextLineText);
            }
          }
          const lastUpdate = lineUpdates[lineUpdates.length - 1];
          const newEnd: Position = { line: lastUpdate.line, column: lastUpdate.endCol };
          updateCurrentDoc((d) => ({
            ...d,
            isModified: true,
            cursor: newEnd,
            selection: { start: normStart, end: newEnd, isBoxSelect: false },
          }));
        } else {
          let selText = '';
          for (let l = startLine; l <= endLine; l++) {
            const lineText = currentDoc.buffer.getLine(l);
            const segStart = l === startLine ? startCol : 0;
            const segEnd = l === endLine ? endCol : lineText.length;
            selText += lineText.slice(segStart, segEnd);
            if (l < endLine) {
              const eol = currentDoc.buffer.getLineEnding(l);
              selText += lineEndingToString(eol);
            }
          }
          const startPrefix = startLineText.slice(0, startCol);
          const startVCol = TextBuffer.visualColsToCharRange(
            startPrefix,
            0,
            Number.MAX_SAFE_INTEGER,
            tabSize
          ).endVCol;
          const transformed = transformFn(selText, startVCol);
          if (transformed === selText) return;
          const insertedEndings: LineEnding[] = [];
          for (let i = 0; i < transformed.length; i++) {
            const code = transformed.charCodeAt(i);
            if (code === 13) {
              if (i + 1 < transformed.length && transformed.charCodeAt(i + 1) === 10) {
                insertedEndings.push('CRLF');
                i++;
              } else {
                insertedEndings.push('CR');
              }
            } else if (code === 10) {
              insertedEndings.push('LF');
            }
          }
          pushUndoState();
          const delRes = currentDoc.buffer.deleteRange({
            start: normStart,
            end: normEnd,
            isBoxSelect: false,
          });
          const newEnd = currentDoc.buffer.insert(delRes.newPos, transformed);
          for (let idx = 0; idx < insertedEndings.length; idx++) {
            currentDoc.buffer.setLineEnding(delRes.newPos.line + idx, insertedEndings[idx]);
          }
          updateCurrentDoc((d) => ({
            ...d,
            isModified: true,
            cursor: newEnd,
            selection: { start: normStart, end: newEnd, isBoxSelect: false },
          }));
        }
      }
    } else {
      // C43: 選択範囲なし時は誤って文書全体を変換せず無動作とする（メニュー無効状態・本家仕様と整合）
      return;
    }
  };

  // S07: 選択行のみ整形し、範囲外の文字と各行の混在改行コードを保持する（実変更時のみ Undo を1回記録）
  const applyLineTransform = (lineTransformFn: (lines: string[]) => string[]) => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    const beforeText = currentDoc.buffer.getText();
    const beforeCursor = { ...activeCursor };
    const beforeSelection = activeSelection ? { ...activeSelection } : null;
    const res = TextTransform.transformLinesInSelection(
      currentDoc.buffer,
      activeSelection,
      lineTransformFn
    );
    if (!res.changed) return;
    currentDoc.undoManager.pushState({
      text: beforeText,
      cursor: beforeCursor,
      selection: beforeSelection,
      lineEnding: currentDoc.lineEnding,
      encoding: currentDoc.encoding,
      hasBom: currentDoc.hasBom,
    });
    updateCurrentDoc((d) => ({
      ...d,
      isModified: true,
      cursor: {
        line: Math.min(d.cursor.line, Math.max(0, currentDoc.buffer.getLineCount() - 1)),
        column: 0,
      },
      selection: null,
    }));
  };

  // 行の二重化 (Ctrl+D) (C32: 対象行の実際の改行コードを保持 / §5.1.2: アクティブペイン対応)
  const duplicateCurrentLine = () => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    pushUndoState();
    if (isRecordingMacro) macroRecorderRef.current.record('S_DuplicateLine(0);');
    const l = activeCursor.line;
    const curLine = currentDoc.buffer.getLine(l);
    const eolType =
      l < currentDoc.buffer.getLineCount() - 1
        ? currentDoc.buffer.getLineEnding(l)
        : l > 0
        ? currentDoc.buffer.getLineEnding(l - 1)
        : currentDoc.lineEnding;
    const savedNextEnding = currentDoc.buffer.getLineEnding(l);
    currentDoc.buffer.insert({ line: l, column: curLine.length }, '\n' + curLine);
    currentDoc.buffer.setLineEnding(l, eolType);
    if (l + 1 < currentDoc.buffer.getLineCount() - 1) {
      currentDoc.buffer.setLineEnding(l + 1, savedNextEnding);
    }
    currentDoc.bookmarkManager.adjustForLineEdit(l, 1, 2);
    setActivePaneState({
      isModified: true,
      cursor: { line: activeCursor.line + 1, column: activeCursor.column },
    });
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
    const defEnc = getDefaultNewDocEncoding();
    const newDoc: TabDoc = {
      id: newId,
      title: `ブックマーク抽出.txt`,
      buffer: new TextBuffer(extracted, 'CRLF'),
      encoding: defEnc,
      hasBom: defEnc === 'UTF-8-BOM',
      lineEnding: 'CRLF',
      isModified: true,
      cursor: { line: 0, column: 0 },
      selection: null,
      bookmarkManager: new BookmarkManager(),
      undoManager: new UndoManager(maxUndoRef.current || 100, extracted),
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
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため変換できません');
      return;
    }
    if (currentDoc.encoding === targetEnc) return;
    pushUndoState();
    const nextBom =
      targetEnc === 'UTF-8-BOM'
        ? true
        : targetEnc === 'UTF-16LE' || targetEnc === 'UTF-16BE'
        ? currentDoc.hasBom ?? true
        : false;
    updateCurrentDoc((d) => ({ ...d, encoding: targetEnc, hasBom: nextBom, isModified: true }));
  };

  // 改行コード変換（本文の全行を明示変換）
  const handleConvertLineEnding = (targetEnding: LineEnding) => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため変換できません');
      return;
    }
    if (currentDoc.lineEnding === targetEnding) return;
    pushUndoState();
    currentDoc.buffer.convertAllLineEndings(targetEnding);
    updateCurrentDoc((d) => ({ ...d, lineEnding: targetEnding, isModified: true }));
  };

  // C08: 入力改行コード指定（既存行の改行コードは変換せず、以降の Enter 入力のみへ適用）
  const handleSetInputLineEnding = (targetEnding: LineEnding) => {
    if (
      (targetEnding === 'NEL' || targetEnding === 'PS' || targetEnding === 'LS') &&
      !commonSettings.edit.enableExtEol
    ) {
      showStatusNotification(
        `改行コード ${targetEnding} は共通設定「編集」の「改行コードNEL, PS, LSを有効にする(O)」がオフのため指定できません。`
      );
      return;
    }
    if (currentDoc.lineEnding === targetEnding) return;
    currentDoc.buffer.setDefaultLineEnding(targetEnding);
    updateCurrentDoc((d) => ({ ...d, lineEnding: targetEnding }));
    showStatusNotification(`入力改行コードを ${targetEnding} に設定しました（既存行は変更されません）`);
  };

  // S03: 変更を破棄して開き直す (ハンドルから最新原本を取得し、取得・デコード成功後にのみ本文を置換)
  const handleRevertDocument = async () => {
    if (!currentDoc.isModified) return;
    if (!confirm('変更内容を破棄して開き直しますか？')) return;
    const bytes = await readSourceBytesForDoc(currentDoc);
    if (!bytes) {
      if (!currentDoc.fileHandle) {
        showStatusNotification('元のファイルデータが存在しないため開き直せません（現在の編集内容を保持しました）。');
      }
      return;
    }
    await CharEncoding.ensureLoaded();
    const decoded = CharEncoding.decodeWithEncoding(bytes, currentDoc.encoding);
    pushUndoState();
    currentDoc.buffer.setText(decoded.text);
    currentDoc.buffer.setDefaultLineEnding(decoded.lineEnding);
    currentDoc.undoManager.setCleanText(decoded.text);
    currentDoc.buffer.clearModifiedStatus();
    updateCurrentDoc((d) => ({
      ...d,
      lineEnding: decoded.lineEnding,
      hasBom: decoded.hasBom,
      rawBytes: d.fileHandle && bytes.byteLength > 2 * 1024 * 1024 ? undefined : bytes,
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

  const activeViewMetricsRef = useRef<{ viewLines: number; viewColumns: number; viewTop: number }>({
    viewLines: 0,
    viewColumns: 0,
    viewTop: 0,
  });
  const macroScrollSeqRef = useRef(0);
  const moveHistoryRef = useRef<{ items: Position[]; index: number }>({ items: [], index: -1 });
  const [macroScrollRequest, setMacroScrollRequest] = useState<{
    seq: number;
    mode: 'top' | 'center' | 'bottom' | 'setTop' | 'setLeft' | 'delta';
    line?: number;
    col?: number;
    deltaLines?: number;
    deltaCols?: number;
  } | null>(null);
  const [macroCustMenu, setMacroCustMenu] = useState<{
    isOpen: boolean;
    items: ContextMenuItem[];
    x: number;
    y: number;
  }>({ isOpen: false, items: [], x: 0, y: 0 });
  const macroRecursionDepthRef = useRef(0);
  const isRunningSaveMacroRef = useRef(false);
  const isRunningAutoExecRef = useRef(false);
  const pendingAutoExecRef = useRef<{ kind: 'open' | 'typeChange'; tabId: string } | null>(null);
  const runSaveMacroRef = useRef<(script: string, targetDoc: TabDoc, saveFileName: string) => Promise<void>>(
    async () => {}
  );
  const runEventMacroRef = useRef<(script: string, targetDoc: TabDoc) => Promise<void>>(
    async () => {}
  );
  const [macroYesNoState, setMacroYesNoState] = useState<{
    mode: 'yesno' | 'okcancel';
    message: string;
    resolve: (positive: boolean) => void;
  } | null>(null);
  const [macroInputState, setMacroInputState] = useState<{
    message: string;
    value: string;
    maxLen: number;
    resolve: (val: string | null) => void;
  } | null>(null);
  const macroMenuResolveRef = useRef<((index1Based: number) => void) | null>(null);
  const [macroPathDialogState, setMacroPathDialogState] = useState<{
    kind: 'save' | 'open' | 'folder';
    defaultValue: string;
    filter: string;
    resolve: (name: string | null) => void;
  } | null>(null);
  const handleActiveViewMetricsChange = useCallback(
    (metrics: { viewLines: number; viewColumns: number; viewTop: number }) => {
      activeViewMetricsRef.current = metrics;
    },
    []
  );

  // 初回表示完了後のアイドル時間に encoding-japanese チャンクを先読みする（失敗しても本体に影響させない）
  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => CharEncoding.prefetch(), { timeout: 3000 });
      return () => {
        if (typeof win.cancelIdleCallback === 'function') {
          win.cancelIdleCallback(idleId);
        }
      };
    }
    const timerId = window.setTimeout(() => CharEncoding.prefetch(), 1500);
    return () => window.clearTimeout(timerId);
  }, []);

  // マクロのタブ・ウィンドウ操作を最新クロージャで実行する ref（useEffect 内で更新）
  const macroTabWindowHandlerRef = useRef<(action: import('./core/macro/MacroEngine').MacroTabWindowAction) => void>(() => {});
  useEffect(() => {
    macroTabWindowHandlerRef.current = (action) => {
      switch (action) {
        case 'FileNew':
          handleNew();
          break;
        case 'FileClose':
          handleCloseTab(activeTabId, false, tabs.length > 1 ? () => handleNew() : undefined);
          break;
        case 'WinClose':
          handleCloseTab(activeTabId);
          break;
        case 'WinCloseAll':
        case 'GroupClose':
          void handleCloseAllTabs();
          break;
        case 'TabCloseOther':
          void handleCloseOtherTabs(activeTabId);
          break;
        case 'TabCloseLeft':
          void handleCloseLeftTabs(activeTabId);
          break;
        case 'TabCloseRight':
          void handleCloseRightTabs(activeTabId);
          break;
        case 'TabMoveRight': {
          const idx = tabs.findIndex((t) => t.id === activeTabId);
          if (idx >= 0 && idx < tabs.length - 1) {
            handleReorderTabs(idx, idx + 1);
          }
          break;
        }
        case 'TabMoveLeft': {
          const idx = tabs.findIndex((t) => t.id === activeTabId);
          if (idx > 0) {
            handleReorderTabs(idx, idx - 1);
          }
          break;
        }
        case 'NextWindow': {
          if (tabs.length > 1) {
            const idx = tabs.findIndex((t) => t.id === activeTabId);
            const next = tabs[(idx + 1) % tabs.length];
            setActiveTabId(next.id);
            setActiveTypeId(next.typeSettingId || detectTypeFromFilename(next.title, next.buffer.getText()));
          }
          break;
        }
        case 'PrevWindow': {
          if (tabs.length > 1) {
            const idx = tabs.findIndex((t) => t.id === activeTabId);
            const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
            setActiveTabId(prev.id);
            setActiveTypeId(prev.typeSettingId || detectTypeFromFilename(prev.title, prev.buffer.getText()));
          }
          break;
        }
        case 'SplitWinV':
          // 本家 F_SPLIT_V = 上下分割トグル
          setSplitMode((prev) => (prev === 'horizontal' ? 'none' : 'horizontal'));
          break;
        case 'SplitWinH':
          // 本家 F_SPLIT_H = 左右分割トグル
          setSplitMode((prev) => (prev === 'vertical' ? 'none' : 'vertical'));
          break;
        case 'SplitWinVH':
          // 本家 F_SPLIT_VH = 縦横4分割トグル
          setSplitMode((prev) => (prev === 'quad' ? 'none' : 'quad'));
          break;
        case 'ShowToolbar':
          setCommonSettings((prev) => {
            const nextShow = !prev.toolbar.showToolbar;
            const updated = {
              ...prev,
              window: { ...prev.window, showToolbar: nextShow },
              toolbar: { ...prev.toolbar, showToolbar: nextShow },
            };
            try {
              localStorage.setItem('sakura_common_settings', JSON.stringify(updated));
            } catch {}
            return updated;
          });
          break;
        case 'ShowFunckey':
          setCommonSettings((prev) => {
            const curShow =
              prev.functionKey?.showFunctionKey !== false &&
              prev.window.showFunctionKey !== false;
            const nextShow = !curShow;
            const updated = {
              ...prev,
              window: { ...prev.window, showFunctionKey: nextShow },
              functionKey: {
                ...prev.functionKey,
                showFunctionKey: nextShow,
                position: prev.functionKey?.position || prev.window.fnKeyPosition || 'bottom',
              },
            };
            try {
              localStorage.setItem('sakura_common_settings', JSON.stringify(updated));
            } catch {}
            return updated;
          });
          break;
        case 'ShowTab':
          setCommonSettings((prev) => {
            const updated = {
              ...prev,
              tabbar: { ...prev.tabbar, showTabbar: !prev.tabbar.showTabbar },
            };
            try {
              localStorage.setItem('sakura_common_settings', JSON.stringify(updated));
            } catch {}
            return updated;
          });
          break;
        case 'ShowStatusbar':
          setCommonSettings((prev) => {
            const nextShow = !prev.statusbar.showStatusbar;
            const updated = {
              ...prev,
              window: { ...prev.window, showStatusbar: nextShow },
              statusbar: { ...prev.statusbar, showStatusbar: nextShow },
            };
            try {
              localStorage.setItem('sakura_common_settings', JSON.stringify(updated));
            } catch {}
            return updated;
          });
          break;
        case 'ShowMiniMap':
          setShowMiniMap((prev) => !prev);
          break;
      }
    };
  });

  // マクロのファイル保存・開き直し・印刷・表示モード操作を最新クロージャで実行する ref（useEffect 内で更新）
  const macroFileActionHandlerRef = useRef<(action: import('./core/macro/MacroEngine').MacroFileAction) => void>(() => {});
  const macroPathIoActionHandlerRef = useRef<(action: import('./core/macro/MacroEngine').MacroPathIoAction) => void>(() => {});
  useEffect(() => {
    macroPathIoActionHandlerRef.current = (action) => {
      switch (action.type) {
        case 'FileOpen': {
          if (action.pathHint) {
            showStatusNotification(
              `FileOpen: ブラウザ制約により引数パス「${action.pathHint}」は直接開けないため、ファイル選択ダイアログを開きます。`
            );
          }
          void handleOpen();
          break;
        }
        case 'FileSaveAs': {
          if (action.pathHint) {
            showStatusNotification(
              `FileSaveAs: ブラウザ制約により引数パス「${action.pathHint}」へ直接書き込めないため、名前を付けて保存ダイアログを開きます。`
            );
          }
          void handleSave(true);
          break;
        }
        case 'OpenHfromtoC': {
          const curIdx = tabs.findIndex((t) => t.id === activeTabId);
          const matchedIdx = findMatchingHeaderOrSourceTabIndex(
            tabs.map((t) => t.title),
            curIdx
          );
          if (matchedIdx < 0) {
            showStatusNotification('OpenHfromtoC: 開いているタブ内に対応するヘッダー／ソースが見つかりませんでした。');
            break;
          }
          const matchedTab = tabs[matchedIdx];
          setActiveTabId(matchedTab.id);
          setActiveTypeId(
            matchedTab.typeSettingId || detectTypeFromFilename(matchedTab.title, matchedTab.buffer.getText())
          );
          break;
        }
        case 'PutFile': {
          const isSelectionOnly = action.option === 1;
          if (isSelectionOnly && !activeSelection) {
            showStatusNotification('PutFile: 選択範囲出力（option=1）ですがテキストが選択されていません。');
            break;
          }
          const contentOverride =
            isSelectionOnly && activeSelection
              ? currentDoc.buffer.getTextInRange(activeSelection)
              : currentDoc.buffer.getText();
          const label = isSelectionOnly ? '選択範囲' : '本文全体';
          const hintLine = action.pathHint
            ? `引数パス「${action.pathHint}」へは直接書き込めないため、参照情報として無視します。\n`
            : '';
          if (
            !window.confirm(
              `マクロ PutFile によるファイル出力\n\n${hintLine}ユーザーがピッカーで選択したファイルへ「${label}」を書き出します。続けますか？`
            )
          ) {
            break;
          }
          const mappedEnc =
            action.charCode !== undefined && action.charCode !== 99
              ? CharEncoding.sakuraCodeTypeToEncoding(action.charCode) ?? currentDoc.encoding
              : currentDoc.encoding;
          const suggested = action.pathHint
            ? action.pathHint.split(/[\\/]/).pop() || currentDoc.title
            : currentDoc.title;
          setPutFileDialogState({
            doc: currentDoc,
            suggestedName: suggested,
            encoding: mappedEnc,
            contentOverride,
            pathHint: action.pathHint,
            contentLabel: label,
          });
          setSaveAsTargetDoc(currentDoc);
          setIsSaveAsOpen(true);
          break;
        }
        case 'InsFile': {
          if (currentDoc.isReadOnly) {
            showStatusNotification('ビューモード（読み取り専用）のためファイル内容を挿入できません。');
            break;
          }
          if (action.pathHint) {
            showStatusNotification(
              `InsFile: ブラウザ制約により引数パス「${action.pathHint}」は直接読めないため、ファイル選択ダイアログを開きます。`
            );
          }
          const targetDocId = currentDoc.id;
          const targetBuffer = currentDoc.buffer;
          const expectedVersion = targetBuffer.getVersion();
          const selSnapshot = activeSelection
            ? {
                ...activeSelection,
                start: { ...activeSelection.start },
                end: { ...activeSelection.end },
              }
            : null;
          const cursorSnapshot = { ...activeCursor };

          void (async () => {
            let file: File | null = null;
            if ('showOpenFilePicker' in window) {
              try {
                const [fh] = await (window as any).showOpenFilePicker({
                  types: [
                    {
                      description: 'テキストファイル (*.*)',
                      accept: { 'text/*': ['.txt', '.c', '.cpp', '.h', '.js', '.ts', '.py', '.html', '.md', '.log', '.ini', '.mac'] },
                    },
                  ],
                });
                file = await fh.getFile();
              } catch (err: any) {
                if (err?.name === 'AbortError') return;
                showStatusNotification(`InsFile: ファイル選択に失敗しました（${err?.message || err}）。`);
                return;
              }
            } else {
              file = await new Promise<File | null>((resolve) => {
                const input = document.createElement('input');
                input.type = 'file';
                let settled = false;
                const done = (f: File | null) => {
                  if (settled) return;
                  settled = true;
                  resolve(f);
                };
                input.onchange = () => done(input.files?.[0] ?? null);
                input.addEventListener('cancel', () => done(null), { once: true });
                input.click();
              });
            }
            if (!file) return;
            if (!confirmEditorFileSize(file)) return;
            const rawBytes = new Uint8Array(await file.arrayBuffer());
            if (CharEncoding.checkHasNullBytes(rawBytes)) {
              if (!window.confirm(`「${file.name}」には NULL(0x00) が含まれています。挿入を続けますか？`)) {
                return;
              }
            }
            await CharEncoding.ensureLoaded();
            const requestedEnc =
              action.charCode !== undefined && action.charCode !== 99
                ? CharEncoding.sakuraCodeTypeToEncoding(action.charCode)
                : null;
            if (action.charCode !== undefined && action.charCode !== 99 && !requestedEnc) {
              showStatusNotification(`InsFile: 未対応の文字コード指定 (${action.charCode}) のため自動判別で読み込みます。`);
            }
            const decoded = requestedEnc
              ? CharEncoding.decodeWithEncoding(rawBytes, requestedEnc)
              : CharEncoding.decode(rawBytes, commonSettings.file.defaultEncoding);
            if (decoded.text.length > 1_000_000) {
              showStatusNotification('InsFile: 挿入テキストが上限（1,000,000 文字）を超えているため中止しました。');
              return;
            }
            const latestDoc = tabsRef.current.find((t) => t.id === targetDocId);
            if (
              !latestDoc ||
              latestDoc.isReadOnly ||
              latestDoc.buffer !== targetBuffer ||
              targetBuffer.getVersion() !== expectedVersion
            ) {
              showStatusNotification('InsFile: 対象文書が変更または閉じられたため挿入を中止しました。');
              return;
            }
            pushUndoState();
            let insertPos = cursorSnapshot;
            if (selSnapshot) {
              if (selSnapshot.isBoxSelect && selSnapshot.boxStartCol !== undefined && selSnapshot.boxEndCol !== undefined) {
                const sLine = Math.min(selSnapshot.start.line, selSnapshot.end.line);
                const eLine = Math.max(selSnapshot.start.line, selSnapshot.end.line);
                const sCol = Math.min(selSnapshot.boxStartCol, selSnapshot.boxEndCol);
                const eCol = Math.max(selSnapshot.boxStartCol, selSnapshot.boxEndCol);
                const ts = latestDoc.wrapConfigOverride?.tabSize ?? activeTypeSetting?.wrapConfig.tabSize ?? 4;
                for (let l = eLine; l >= sLine; l--) {
                  const lineText = targetBuffer.getLine(l);
                  const r = TextBuffer.visualColsToCharRange(lineText, sCol, eCol, ts);
                  if (r.endIdx > r.startIdx) {
                    targetBuffer.deleteRange({
                      start: { line: l, column: r.startIdx },
                      end: { line: l, column: r.endIdx },
                      isBoxSelect: false,
                    });
                  }
                }
                const firstR = TextBuffer.visualColsToCharRange(targetBuffer.getLine(sLine), sCol, sCol, ts);
                insertPos = { line: sLine, column: firstR.startIdx };
              } else {
                insertPos = targetBuffer.deleteRange(selSnapshot).newPos;
              }
            }
            const endPos = targetBuffer.insert(insertPos, decoded.text);
            setActivePaneState({ cursor: endPos, selection: null, isModified: true });
          })();
          break;
        }
      }
    };
  });
  useEffect(() => {
    macroFileActionHandlerRef.current = (action) => {
      switch (action) {
        case 'FileSave':
          void handleSave(false);
          break;
        case 'FileSaveAll':
          void handleSaveAll();
          break;
        case 'FileSaveAsDialog':
          void handleSave(true);
          break;
        case 'FileCloseOpen':
          handleCloseTab(activeTabId, false, () => {
            void handleOpen();
          });
          break;
        case 'FileReopen':
          void handleReopenWithEncoding(currentDoc.encoding);
          break;
        case 'FileReopenSJIS':
          void handleReopenWithEncoding('Shift_JIS');
          break;
        case 'FileReopenJIS':
          void handleReopenWithEncoding('ISO-2022-JP');
          break;
        case 'FileReopenEUC':
          void handleReopenWithEncoding('EUC-JP');
          break;
        case 'FileReopenLatin1':
          void handleReopenWithEncoding('Latin1');
          break;
        case 'FileReopenUNICODE':
          void handleReopenWithEncoding('UTF-16LE');
          break;
        case 'FileReopenUNICODEBE':
          void handleReopenWithEncoding('UTF-16BE');
          break;
        case 'FileReopenUTF8':
          void handleReopenWithEncoding('UTF-8');
          break;
        case 'FileReopenUTF7':
          void handleReopenWithEncoding('UTF-7');
          break;
        case 'FileReopenCESU8':
          void handleReopenWithEncoding('CESU-8');
          break;
        case 'Print':
        case 'PrintDialog':
          // ブラウザ制約によりサイレント直接印刷は不可。常にブラウザ印刷ダイアログを開く
          triggerPrint();
          break;
        case 'PrintPreview':
          setIsPrintPreviewOpen(true);
          break;
        case 'PrintPageSetup':
          setIsPageSetupOpen(true);
          break;
        case 'Browse':
          handleBrowse();
          break;
        case 'ViewMode':
        case 'ReadOnly':
          // 本家 CSMacroMgr.cpp で ViewMode / ReadOnly はともに F_VIEWMODE（トグル）
          updateCurrentDoc((d) => ({ ...d, isReadOnly: !d.isReadOnly }));
          break;
      }
    };
  });

  // マクロの検索・Grep・タグジャンプ・Diff・ブックマーク・関数一覧操作を最新クロージャで実行する ref（useEffect 内で更新）
  const macroSearchActionHandlerRef = useRef<(action: import('./core/macro/MacroEngine').MacroSearchAction) => void>(() => {});
  useEffect(() => {
    macroSearchActionHandlerRef.current = (action) => {
      switch (action.type) {
        case 'SearchDialog':
          openSearchDialog(false);
          break;
        case 'ReplaceDialog':
          openSearchDialog(true);
          break;
        case 'SearchStartPos': {
          if (searchOriginPos) {
            setActivePaneState({ cursor: searchOriginPos, selection: null });
          } else {
            showStatusNotification('直前の検索開始位置が記録されていません。');
          }
          break;
        }
        case 'Grep':
          setGrepInitialQuery(action.pattern ?? extractInitialSearchQuery());
          setIsGrepReplaceMode(false);
          setIsGrepOpen(true);
          break;
        case 'GrepReplace':
          setGrepInitialQuery(action.pattern ?? extractInitialSearchQuery());
          setIsGrepReplaceMode(true);
          setIsGrepOpen(true);
          break;
        case 'Outline':
          setIsOutlineOpen((prev) => !prev);
          break;
        case 'TagJump':
        case 'DirectTagJump':
          handleTagJump();
          break;
        case 'TagJumpBack':
          handleTagJumpBack();
          break;
        case 'KeywordTagJump':
          handleKeywordTagJump(action.keyword);
          break;
        case 'Compare':
        case 'DiffDialog':
        case 'Diff':
          // ブラウザ制約により任意パスの直接比較は不可のため Diff ダイアログを開く
          setIsDiffOpen(true);
          break;
        case 'DiffNext':
          handleDiffNext();
          break;
        case 'DiffPrev':
          handleDiffPrev();
          break;
        case 'DiffReset':
          handleDiffClear();
          break;
        case 'BookmarkView':
          extractBookmarksToNewTab();
          break;
        case 'BookmarkPattern': {
          const pattern = action.pattern !== undefined ? action.pattern : prompt('ブックマークする検索パターンを入力してください:');
          if (!pattern) return;
          const opt = action.option ?? 0;
          const isRegex = (opt & 0x04) !== 0;
          const matchCase = (opt & 0x02) !== 0;
          const matchWholeWord = (opt & 0x01) !== 0;
          const totalLines = currentDoc.buffer.getLineCount();
          let added = 0;
          for (let line = 0; line < totalLines; line++) {
            const lineMatches = SearchEngine.findAllInLine(currentDoc.buffer.getLine(line), {
              query: pattern,
              isRegex,
              matchCase,
              matchWholeWord,
            });
            if (lineMatches.length > 0 && !currentDoc.bookmarkManager.isBookmarked(line)) {
              currentDoc.bookmarkManager.toggle(line);
              added++;
            }
          }
          if (added > 0) {
            setBookmarkVersion((v) => v + 1);
            showStatusNotification(`${added} 行にブックマークを設定しました。`);
          } else {
            showStatusNotification('パターンに一致する未マーク行はありませんでした。');
          }
          break;
        }
        case 'FuncListNext':
        case 'FuncListPrev': {
          const isNext = action.type === 'FuncListNext';
          void import('./core/outline/OutlineAnalyzer').then(({ analyzeOutline, outlineKeyToId }) => {
            const typeId = outlineKeyToId(activeTypeSetting.outlineRule);
            const items = analyzeOutline(currentDoc.buffer, typeId, activeTypeSetting.outlineRuleContent);
            if (items.length === 0) {
              showStatusNotification('アウトライン（関数一覧）項目が見つかりません。');
              return;
            }
            const curLine = activeCursor.line;
            const targetLine = findAdjacentOutlineLine(items, curLine, isNext ? 'next' : 'prev');
            if (targetLine === null) {
              showStatusNotification(
                isNext ? '最後のアウトライン項目です。' : '最初のアウトライン項目です。'
              );
              return;
            }
            setActivePaneState({ cursor: { line: targetLine, column: 0 }, selection: null });
          });
          break;
        }
      }
    };
  });

  // マクロのモード切替・タイプ別設定・設定ダイアログ・表示操作を最新クロージャで実行する ref（useEffect 内で更新）
  const resolveMacroFontSizePtRef = useRef<(currentPt: number, sizeTenthPt: number, shiftStep?: number) => number>(
    (cur) => cur
  );
  const macroModeActionHandlerRef = useRef<(action: import('./core/macro/MacroEngine').MacroModeAction) => void>(() => {});
  const macroCustMenuHandlerRef = useRef<(menuIndex: number) => void>(() => {});
  useEffect(() => {
    macroCustMenuHandlerRef.current = (menuIndex) => {
      const raw = commonSettings.custMenu.menus[menuIndex];
      if (!isActionableCustMenu(raw)) {
        showStatusNotification(`カスタムメニュー${menuIndex} は未定義または空です。`);
        return;
      }
      const items: ContextMenuItem[] = raw.map((item) =>
        item.isSeparator
          ? { id: item.id, label: '', separator: true }
          : {
              id: item.id,
              label: item.name,
              action: () => handleExecuteCommand(item.id),
            }
      );
      setMacroCustMenu({
        isOpen: true,
        items,
        x: Math.max(24, Math.floor(window.innerWidth / 2 - 110)),
        y: Math.max(60, Math.floor(window.innerHeight / 3)),
      });
    };
  });
  useEffect(() => {
    macroModeActionHandlerRef.current = (action) => {
      switch (action.type) {
        case 'ChgmodINS':
          setCommonSettings((prev) => ({
            ...prev,
            general: { ...prev.general, overstrike: !prev.general.overstrike },
          }));
          break;
        case 'ChgCharSet': {
          const codeMap: Record<number, CharacterEncoding> = {
            0: 'Shift_JIS',
            1: 'ISO-2022-JP',
            2: 'EUC-JP',
            3: 'UTF-16LE',
            4: 'UTF-8',
            5: 'UTF-7',
            6: 'UTF-16BE',
            7: 'CESU-8',
            8: 'Latin1',
          };
          const enc = codeMap[action.code];
          if (!enc) {
            showStatusNotification(`未対応または無効な文字コード指定 (${action.code}) のため変更しませんでした。`);
            break;
          }
          const hasBom = action.bom !== undefined ? action.bom !== 0 : (enc === 'UTF-16LE' || enc === 'UTF-16BE');
          updateCurrentDoc((d) => ({ ...d, encoding: enc, hasBom }));
          break;
        }
        case 'ChgmodEOL': {
          // 本家 v2.4.3 準拠: 0=変更なし, 1=CRLF, 3=LF, 4=CR, 5=NEL, 6=LS, 7=PS (2=廃止LFCR は無操作)
          const eolMap: Record<number, LineEnding> = {
            1: 'CRLF',
            3: 'LF',
            4: 'CR',
            5: 'NEL',
            6: 'LS',
            7: 'PS',
          };
          const targetEol = eolMap[action.eol];
          if (!targetEol) break;
          if (
            (targetEol === 'NEL' || targetEol === 'PS' || targetEol === 'LS') &&
            !commonSettings.edit.enableExtEol
          ) {
            showStatusNotification(
              `ChgmodEOL: 改行コード ${targetEol} は共通設定「編集」の「改行コードNEL, PS, LSを有効にする(O)」がオフのため変更しませんでした。`
            );
            break;
          }
          currentDoc.buffer.setDefaultLineEnding(targetEol);
          updateCurrentDoc((d) => ({ ...d, lineEnding: targetEol }));
          break;
        }
        case 'TypeList':
          setIsTypeListOpen(true);
          break;
        case 'ChangeType': {
          const idx = action.index - 1;
          if (idx < 0 || idx >= typeSettingsList.length) {
            showStatusNotification(`タイプ番号 ${action.index} は範囲外のため変更しませんでした。`);
            break;
          }
          const targetType = typeSettingsList[idx];
          updateCurrentDoc((d) => ({ ...d, typeSettingId: targetType.id }));
          setActiveTypeId(targetType.id);
          pendingAutoExecRef.current = { kind: 'typeChange', tabId: currentDoc.id };
          break;
        }
        case 'OptionType':
          setEditingTypeItem(baseActiveTypeSetting);
          setTypeSettingInitialTab('screen');
          setIsTypeSettingsOpen(true);
          break;
        case 'OptionCommon':
          setCommonSettingInitialTab('general');
          setIsCommonSettingsOpen(true);
          break;
        case 'OptionFavorite':
          setIsHistoryOpen(true);
          break;
        case 'SelectFont':
          setIsFontOpen(true);
          break;
        case 'SetFontSize': {
          const curSize = activeTypeSetting.fontSize || 10;
          const nextSize = resolveMacroFontSizePtRef.current(curSize, action.size, action.shift ?? 0);
          const targetId = activeTypeSetting.id;
          setTypeSettingsList((prev) =>
            prev.map((item) => (item.id === targetId ? { ...item, fontSize: nextSize } : item))
          );
          break;
        }
        case 'WrapWindowWidth':
          updateCurrentDoc((d) => ({
            ...d,
            wrapConfigOverride: { ...d.wrapConfigOverride, wrapMode: 'window' },
          }));
          break;
        case 'TextWrapMethod': {
          const methodMap: Record<number, 'none' | 'column' | 'window'> = {
            0: 'none',
            1: 'column',
            2: 'window',
          };
          const nextMode = methodMap[action.method];
          if (!nextMode) break;
          updateCurrentDoc((d) => ({
            ...d,
            wrapConfigOverride: { ...d.wrapConfigOverride, wrapMode: nextMode },
          }));
          break;
        }
        case 'SetMsgQuoteStr':
          setCommonSettings((prev) => ({
            ...prev,
            format: { ...prev.format, quoteString: action.quote },
          }));
          break;
        case 'ToggleKeyHelpSearch':
          if (action.mode === 1) setShowKeywordHelp(true);
          else if (action.mode === 2) setShowKeywordHelp(false);
          else setShowKeywordHelp((prev) => !prev);
          break;
        case 'CommandList':
          setIsCommandListOpen(true);
          break;
        case 'About':
          setIsAboutOpen(true);
          break;
        case 'CtrlCodeDialog':
          setIsCtrlCodeOpen(true);
          break;
        case 'WindowList':
          setIsWindowListOpen(true);
          break;
        case 'RMenu':
          window.dispatchEvent(new Event('sakura-trigger-context-menu'));
          break;
        case 'NextGroup':
          handleSwitchGroup('next');
          break;
        case 'PrevGroup':
          handleSwitchGroup('prev');
          break;
        case 'Complete':
          window.dispatchEvent(new Event('sakura-trigger-word-complete'));
          break;
        case 'TileWinV':
          setSplitMode('vertical');
          showStatusNotification('上下分割表示に切り替えました（単一ウィンドウSPA代替）。');
          break;
        case 'TileWinH':
          setSplitMode('horizontal');
          showStatusNotification('左右分割表示に切り替えました（単一ウィンドウSPA代替）。');
          break;
        case 'CopyTag': {
          const tagText = `${currentDoc.title}(${activeCursor.line + 1},${activeCursor.column + 1})`;
          navigator.clipboard?.writeText(tagText).catch(() => {});
          showStatusNotification(`タグ位置「${tagText}」をクリップボードにコピーしました（ファイル名のみ・OSフルパス非公開）。`);
          break;
        }
        case 'TagMake':
          handleCreateTagsFile();
          break;
        case 'SelectCountMode': {
          const curMode = commonSettings.statusbar.selectCountMode ?? 'char';
          const nextMode = resolveSelectCountMode(curMode, action.mode);
          setCommonSettings((prev) => {
            const updated = {
              ...prev,
              statusbar: { ...prev.statusbar, selectCountMode: nextMode },
            };
            try {
              localStorage.setItem('sakura_common_settings', JSON.stringify(updated));
            } catch {}
            return updated;
          });
          showStatusNotification(
            nextMode === 'byte'
              ? '文字カウント方式: バイト数表示に切り替えました。'
              : '文字カウント方式: 文字数表示に切り替えました。'
          );
          break;
        }
      }
    };
  });

  // 統合マクロ実行ヘルパー (キーマクロ / 登録マクロ / マクロダイアログ共通で本家完全互換コンテキストを供給)
  const executeMacroCore = useCallback(async (
    script: string,
    options?: { targetDoc?: TabDoc; saveFileName?: string; rethrow?: boolean }
  ) => {
    const targetDoc = options?.targetDoc ?? currentDoc;
    const isSaveHook = options?.saveFileName !== undefined;
    if (targetDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のためマクロ編集は実行できません');
      return;
    }
    // 遅延ロード: マクロ実行時にのみ MacroEngine 本体を読み込む
    const { MacroEngine, loadMacroCookies, saveMacroCookies, resolveMacroFontSizePt } = await import('./core/macro/MacroEngine');
    resolveMacroFontSizePtRef.current = resolveMacroFontSizePt;
    if (/(?:AutoToSJIS|JIStoSJIS|EUCtoSJIS|CodeCnvUNICODEtoSJIS|CodeCnvUNICODEBEtoSJIS|UTF8toSJIS|UTF7toSJIS|SJIStoJIS|SJIStoEUC|SJIStoUTF8|SJIStoUTF7|InsFile|PutFile)/i.test(script)) {
      await CharEncoding.ensureLoaded();
    }
    const cookieStore = loadMacroCookies();
    // 低2: コメント・文字列を除外した上でクリップボード参照 API を含むマクロの場合のみ読み取る
    let clipboardText = '';
    if (MacroEngine.scriptMayReadClipboard(script)) {
      try {
        clipboardText = await navigator.clipboard.readText();
      } catch {
        // クリップボード読み取り未許可環境でも実行継続
      }
    }
    if (macroRecursionDepthRef.current >= 5) {
      const msg = 'マクロの再帰呼び出し上限（5階層）に達したため中断しました。';
      showStatusNotification(msg);
      if (options?.rethrow) throw new Error(msg);
      return;
    }
    const targetType = isSaveHook
      ? (typeSettingsList.find((t) => t.id === targetDoc.typeSettingId) ?? activeTypeSetting)
      : activeTypeSetting;
    const targetCursor = isSaveHook ? targetDoc.cursor : activeCursor;
    const targetSelection = isSaveHook ? targetDoc.selection : activeSelection;
    const updateTargetDoc = (updater: (d: TabDoc) => TabDoc) => {
      if (isSaveHook) {
        setTabs((prev) => prev.map((t) => (t.id === targetDoc.id ? updater(t) : t)));
      } else {
        updateCurrentDoc(updater);
      }
    };
    macroRecursionDepthRef.current += 1;
    try {
      if (isSaveHook) {
        targetDoc.undoManager.pushState({
          text: targetDoc.buffer.getText(),
          cursor: { ...targetDoc.cursor },
          selection: targetDoc.selection ? { ...targetDoc.selection } : null,
          lineEnding: targetDoc.lineEnding,
          encoding: targetDoc.encoding,
          hasBom: targetDoc.hasBom,
        });
      } else {
        pushUndoState();
      }
      await MacroEngine.executeMacro(script, {
        buffer: targetDoc.buffer,
        cursor: targetCursor,
        selection: targetSelection,
        bookmarkManager: targetDoc.bookmarkManager,
        setCursor: (pos) =>
          isSaveHook
            ? updateTargetDoc((d) => ({ ...d, cursor: pos }))
            : setActivePaneState({ cursor: pos }),
        setSelection: (sel) =>
          isSaveHook
            ? updateTargetDoc((d) => ({ ...d, selection: sel }))
            : setActivePaneState({ selection: sel }),
        triggerChange: () => updateTargetDoc((d) => ({ ...d, isModified: true })),
        undo: handleUndo,
        redo: handleRedo,
        fileName: targetDoc.title,
        ...(isSaveHook ? { saveFileName: options.saveFileName } : {}),
        encoding: targetDoc.encoding,
        lineEnding: targetDoc.lineEnding,
        tabSize: targetType.wrapConfig.tabSize || 4,
        viewLines: activeViewMetricsRef.current.viewLines,
        viewColumns: activeViewMetricsRef.current.viewColumns,
        viewTop: activeViewMetricsRef.current.viewTop,
        wrapColumn: targetType.wrapConfig.wrapColumn,
        typeExtensions: targetType.extensions || '',
        isShownStatus: commonSettings.statusbar.showStatusbar,
        insertSpacesForTab: Boolean(targetType.insertSpacesForTab),
        onChangeInsertSpace: (insertSpace) => {
          const targetId = activeTypeSetting.id;
          setTypeSettingsList((prev) =>
            prev.map((item) =>
              item.id === targetId
                ? { ...item, insertSpacesForTab: insertSpace }
                : item
            )
          );
        },
        onModeAction: (action) => {
          macroModeActionHandlerRef.current(action);
        },
        onCodeCnvAction: (mode) => {
          void applyCodeCnvSelectionRef.current(mode);
        },
        onCopyKeyBindList: () => {
          const text = formatKeyBindListText(commonSettings.keyBindings || {});
          const count = text ? text.split('\r\n').length : 0;
          navigator.clipboard?.writeText(text).catch(() => {});
          showStatusNotification(`キー割り当て一覧（${count} 件）をクリップボードにコピーしました。`);
        },
        onInsertRecentFiles: () => {
          if (recentFiles.length === 0) {
            showStatusNotification('最近使ったファイルの履歴がありません。');
            return;
          }
          const text = recentFiles.join(lineEndingToString(targetDoc.lineEnding));
          targetDoc.buffer.insert(targetCursor, text);
          updateTargetDoc((d) => ({ ...d, isModified: true }));
        },
        macroCookies: cookieStore,
        onSetCookie: (scope, key, value) => {
          cookieStore[scope][key] = value;
          saveMacroCookies(cookieStore);
        },
        onDeleteCookie: (scope, key) => {
          delete cookieStore[scope][key];
          saveMacroCookies(cookieStore);
        },
        onScrollCursorLine: (mode) => {
          macroScrollSeqRef.current += 1;
          setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode });
        },
        onScrollDelta: (deltaLines, deltaCols) => {
          macroScrollSeqRef.current += 1;
          setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'delta', deltaLines, deltaCols });
        },
        onSetViewTop: (topLine1Based) => {
          macroScrollSeqRef.current += 1;
          setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'setTop', line: Math.max(0, topLine1Based - 1) });
        },
        onSetViewLeft: (leftCol1Based) => {
          macroScrollSeqRef.current += 1;
          setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'setLeft', col: Math.max(0, leftCol1Based - 1) });
        },
        onPropertyFile: () => {
          setIsPropertyOpen(true);
        },
        onCommitUndoBuffer: () => {
          pushUndoState();
        },
        onMoveHistAction: (action) => {
          const nextCursor = applyMoveHistoryAction(moveHistoryRef.current, action, activeCursor);
          if (nextCursor) {
            setActivePaneState({ cursor: nextCursor, selection: null });
          }
        },
        onOpenCustMenu: (menuIndex) => {
          macroCustMenuHandlerRef.current(menuIndex);
        },
        onYesNoBox: (message) =>
          new Promise<boolean>((resolve) => {
            setMacroYesNoState({ mode: 'yesno', message, resolve });
          }),
        onOkCancelBox: (message) =>
          new Promise<boolean>((resolve) => {
            setMacroYesNoState({ mode: 'okcancel', message, resolve });
          }),
        onInputBox: (message, defaultValue, maxLen) =>
          new Promise<string | null>((resolve) => {
            setMacroInputState({ message, value: defaultValue, maxLen, resolve });
          }),
        onCreateMenu: (_posFlag, parsedItems) =>
          new Promise<number>((resolve) => {
            macroMenuResolveRef.current = resolve;
            const items: ContextMenuItem[] = parsedItems.map((it, idx) =>
              it.isSeparator
                ? { id: `mm-sep-${idx}`, label: '', separator: true }
                : {
                    id: `mm-item-${it.index1Based}`,
                    label: it.label,
                    action: () => {
                      const fn = macroMenuResolveRef.current;
                      macroMenuResolveRef.current = null;
                      fn?.(it.index1Based);
                    },
                  }
            );
            setMacroCustMenu({
              isOpen: true,
              items,
              x: Math.max(24, Math.floor(window.innerWidth / 2 - 110)),
              y: Math.max(60, Math.floor(window.innerHeight / 3)),
            });
          }),
        onPathDialog: (kind, defaultValue, filter) =>
          new Promise<string | null>((resolve) => {
            setMacroPathDialogState({ kind, defaultValue, filter, resolve });
          }),
        onStatusMessage: (msg) => {
          showStatusNotification(msg);
        },
        onChangeWrapColumn: (col) => {
          const targetId = activeTypeSetting.id;
          setTypeSettingsList((prev) =>
            prev.map((item) =>
              item.id === targetId
                ? {
                    ...item,
                    wrapConfig: {
                      ...item.wrapConfig,
                      wrapColumn: col,
                    },
                  }
                : item
            )
          );
        },
        onTabWindowAction: (action) => {
          macroTabWindowHandlerRef.current(action);
        },
        onFileAction: (action) => {
          macroFileActionHandlerRef.current(action);
        },
        onPathIoAction: (action) => {
          macroPathIoActionHandlerRef.current(action);
        },
        onSearchAction: (action) => {
          macroSearchActionHandlerRef.current(action);
        },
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
        onTraceOut: (msg) => {
          setOutputLines((prev) => appendOutputEntries(prev, msg));
          setIsOutputOpen(true);
        },
      });
      setBookmarkVersion((v) => v + 1);
    } catch (err: any) {
      if (options?.rethrow) {
        throw err;
      }
      alert(`マクロ実行エラー: ${err.message}`);
    } finally {
      macroRecursionDepthRef.current = Math.max(0, macroRecursionDepthRef.current - 1);
    }
  }, [pushUndoState, currentDoc, activeCursor, activeSelection, setActivePaneState, updateCurrentDoc, handleUndo, handleRedo, activeTypeSetting, typeSettingsList, commonSettings.statusbar.showStatusbar, commonSettings.keyBindings, recentFiles, showStatusNotification]);

  const runMacroScript = useCallback(async (script: string) => {
    await executeMacroCore(script);
  }, [executeMacroCore]);

  useEffect(() => {
    runSaveMacroRef.current = async (script, targetDoc, saveFileName) => {
      await executeMacroCore(script, { targetDoc, saveFileName, rethrow: true });
    };
    runEventMacroRef.current = async (script, targetDoc) => {
      await executeMacroCore(script, { targetDoc, rethrow: false });
    };
  }, [executeMacroCore]);

  // 自動実行マクロ（新規／開いた後・タイプ変更後）を隔離サンドボックス経由で非再帰実行
  useEffect(() => {
    const pending = pendingAutoExecRef.current;
    if (!pending) return;
    if (isRunningAutoExecRef.current || isRunningSaveMacroRef.current) return;
    const targetDoc = tabs.find((t) => t.id === pending.tabId);
    if (!targetDoc) return;
    pendingAutoExecRef.current = null;
    if (targetDoc.isReadOnly) return;
    const targets = commonSettings.macros
      .filter((m) =>
        pending.kind === 'open' ? Boolean(m.autoExecOnOpen) : Boolean(m.autoExecOnTypeChange)
      )
      .sort((a, b) => a.id - b.id);
    if (targets.length === 0) return;

    isRunningAutoExecRef.current = true;
    void (async () => {
      try {
        for (const macro of targets) {
          const script = PlatformService.getMacroCode(macro.id);
          if (!script) {
            showStatusNotification(
              `自動実行マクロ「${macro.name || macro.id}」のスクリプトが未読込のためスキップしました。`
            );
            continue;
          }
          await runEventMacroRef.current(script, targetDoc);
        }
      } finally {
        isRunningAutoExecRef.current = false;
      }
    })();
  }, [tabs, activeTabId, activeTypeId, commonSettings.macros, showStatusNotification]);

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
        await CharEncoding.ensureLoaded();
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
        `※隔離サンドボックス（ストレージ・外部通信遮断）で実行され、現在の文書にのみ作用します。\n` +
        `※マクロがクリップボードの読み取り・書き換えを行う場合があります。\n\n` +
        `--- スクリプト先頭 ---\n${preview}`
    );
    if (!confirmed) return;

    await runMacroScript(script);
  }, [runMacroScript]);

  // sakura.ini エクスポート (現在タイプの完全な INI + 関連 .kwd エクスポート / UTF-8 BOM + CRLF)
  const handleExportIni = useCallback(async () => {
    const { SakuraIni } = await import('./core/config/SakuraIni');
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
      const { SakuraIni } = await import('./core/config/SakuraIni');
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

  // 外部コマンド実行結果の適用 (S18: ビューモード保護＋挿入後カーソル位置更新＋選択解除)
  const handleExecuteExternalTool = (output: string) => {
    if (!output) return;
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため外部コマンド結果を挿入できません');
      return;
    }
    pushUndoState();
    const newPos = currentDoc.buffer.insert(activeCursor, output);
    setActivePaneState({ cursor: newPos, selection: null, isModified: true });
  };

  // 選択範囲の文字コード再解釈変換（読み取り専用・未選択・版数検証・Undo ガード付き）
  const applyCodeCnvSelection = async (
    mode: Parameters<typeof CharEncoding.convertCodeText>[1]
  ) => {
    if (currentDoc.isReadOnly) {
      showStatusNotification('ビューモード（読み取り専用）のため編集できません');
      return;
    }
    if (!activeSelection) {
      showStatusNotification(`${mode}: 変換対象のテキストが選択されていません。`);
      return;
    }
    const targetDocId = currentDoc.id;
    const targetBuffer = currentDoc.buffer;
    const expectedVersion = targetBuffer.getVersion();
    const selSnapshot = {
      ...activeSelection,
      start: { ...activeSelection.start },
      end: { ...activeSelection.end },
    };
    await CharEncoding.ensureLoaded();
    const latestDoc = tabsRef.current.find((t) => t.id === targetDocId);
    if (!latestDoc || latestDoc.isReadOnly || latestDoc.buffer !== targetBuffer || targetBuffer.getVersion() !== expectedVersion) {
      return;
    }
    const target = targetBuffer.getTextInRange(selSnapshot);
    const converted = CharEncoding.convertCodeText(target, mode);
    if (converted === target) return;
    pushUndoState();
    const { newPos } = targetBuffer.deleteRange(selSnapshot);
    const endPos = targetBuffer.insert(newPos, converted);
    setActivePaneState({ cursor: endPos, selection: { start: newPos, end: endPos, isBoxSelect: false }, isModified: true });
  };

  const applyCodeCnvSelectionRef = useRef<(mode: Parameters<typeof CharEncoding.convertCodeText>[1]) => Promise<void>>(
    async () => {}
  );
  useEffect(() => {
    applyCodeCnvSelectionRef.current = applyCodeCnvSelection;
  });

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
      case 'save-quiet': void handleSaveQuiet(); break;
      case 'save-close': {
        const targetTabId = currentDoc.id;
        void saveDocWithUnifiedRouting(currentDoc).then((ok) => {
          if (ok) handleCloseTab(targetTabId, true);
        });
        break;
      }
      case 'close': handleCloseTab(activeTabId); break;
      case 'close-untitled': handleCloseTab(activeTabId, false, () => handleNew()); break;
      case 'close-open': handleCloseTab(activeTabId, false, () => { void handleOpen(); }); break;
      case 'print': triggerPrint(); break;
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
      case 'del-prev-caret': handleDeleteBack(); break;
      case 'select-all': handleSelectAll(); break;
      case 'select-word':
      case 'sel-word': handleSelectWord(); break;
      case 'select-line':
      case 'sel-line': {
        // C32: マクロ S_SelectLine と統一し、最終行以外は次行先頭（改行含む）まで選択
        if (isRecordingMacro) macroRecorderRef.current.record('S_SelectLine(0);');
        const lineIdx = activeCursor.line;
        const hasNext = lineIdx < currentDoc.buffer.getLineCount() - 1;
        const endPos: Position = hasNext
          ? { line: lineIdx + 1, column: 0 }
          : { line: lineIdx, column: currentDoc.buffer.getLine(lineIdx).length };
        setActivePaneState({
          cursor: endPos,
          selection: {
            start: { line: lineIdx, column: 0 },
            end: endPos,
            isBoxSelect: false,
          },
        });
        break;
      }
      case 'mv-head':
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoLineTop(0);');
        setActivePaneState({ cursor: { line: activeCursor.line, column: 0 }, selection: null });
        break;
      case 'mv-tail':
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoLineEnd(0);');
        setActivePaneState({ cursor: { line: activeCursor.line, column: currentDoc.buffer.getLine(activeCursor.line).length }, selection: null });
        break;
      case 'mv-top':
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoFileTop(0);');
        setActivePaneState({ cursor: { line: 0, column: 0 }, selection: null });
        break;
      case 'mv-bot':
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoFileEnd(0);');
        setActivePaneState({
          cursor: {
            line: currentDoc.buffer.getLineCount() - 1,
            column: currentDoc.buffer.getLine(currentDoc.buffer.getLineCount() - 1).length,
          },
          selection: null,
        });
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
        getActiveInputBridge()?.focus();
        window.dispatchEvent(new Event('sakura-trigger-word-complete'));
        break;
      case 'ins-datetime':
      case 'ins-date': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        pushUndoState();
        const fallbackDate = commonSettings.format.dateFormat || 'YYYY/MM/DD';
        const fallbackTime = commonSettings.format.timeFormat || 'HH:mm:ss';
        const formatStr =
          cmdId === 'ins-date'
            ? fallbackDate
            : commonSettings.format.dateTimeFormat || `${fallbackDate} ${fallbackTime}`;
        const formattedDate = formatDateTimePattern(formatStr, new Date());
        const newPos = currentDoc.buffer.insert(activeCursor, formattedDate);
        setActivePaneState({ cursor: newPos, selection: null, isModified: true });
        break;
      }
      case 'ins-time': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        pushUndoState();
        const formatStr = commonSettings.format.timeFormat || 'HH:mm:ss';
        const formattedTime = formatDateTimePattern(formatStr, new Date());
        const newPos = currentDoc.buffer.insert(activeCursor, formattedTime);
        setActivePaneState({ cursor: newPos, selection: null, isModified: true });
        break;
      }
      case 'ins-recent-files': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        if (recentFiles.length === 0) {
          showStatusNotification('最近使ったファイルの履歴がありません。');
          break;
        }
        pushUndoState();
        const eol = lineEndingToString(currentDoc.lineEnding);
        const text = recentFiles.join(eol);
        const newPos = currentDoc.buffer.insert(activeCursor, text);
        setActivePaneState({ cursor: newPos, selection: null, isModified: true });
        break;
      }
      case 'to-zen-kata':
        if (isRecordingMacro) macroRecorderRef.current.record('S_ToZenKata(0);');
        applyTransform(TextTransform.hanPlusZenHiraToZenKata);
        break;
      case 'to-zen-hira':
        if (isRecordingMacro) macroRecorderRef.current.record('S_ToZenHira(0);');
        applyTransform(TextTransform.hanPlusZenKataToZenHira);
        break;
      case 'codecnv-auto2sjis': void applyCodeCnvSelection('AutoToSJIS'); break;
      case 'codecnv-jis2sjis': void applyCodeCnvSelection('JIStoSJIS'); break;
      case 'codecnv-euc2sjis': void applyCodeCnvSelection('EUCtoSJIS'); break;
      case 'codecnv-uni2sjis': void applyCodeCnvSelection('CodeCnvUNICODEtoSJIS'); break;
      case 'codecnv-utf82sjis': void applyCodeCnvSelection('UTF8toSJIS'); break;
      case 'codecnv-utf72sjis': void applyCodeCnvSelection('UTF7toSJIS'); break;
      case 'codecnv-unibe2sjis': void applyCodeCnvSelection('CodeCnvUNICODEBEtoSJIS'); break;
      case 'codecnv-sjis2jis': void applyCodeCnvSelection('SJIStoJIS'); break;
      case 'codecnv-sjis2euc': void applyCodeCnvSelection('SJIStoEUC'); break;
      case 'codecnv-sjis2utf8': void applyCodeCnvSelection('SJIStoUTF8'); break;
      case 'codecnv-sjis2utf7': void applyCodeCnvSelection('SJIStoUTF7'); break;
      case 'decode-base64':
      case 'decode-uu': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        if (!activeSelection) {
          showStatusNotification(`${cmdId}: 変換対象のテキストが選択されていません。`);
          break;
        }
        const src = currentDoc.buffer.getTextInRange(activeSelection);
        const res = cmdId === 'decode-base64' ? decodeBase64ToText(src) : decodeUuencodeToText(src);
        if (!res.ok) {
          showStatusNotification(`${cmdId}: デコードに失敗したため本文を変更しませんでした。`);
          break;
        }
        pushUndoState();
        const { newPos } = currentDoc.buffer.deleteRange(activeSelection);
        const endPos = currentDoc.buffer.insert(newPos, res.text);
        setActivePaneState({ cursor: endPos, selection: { start: newPos, end: endPos, isBoxSelect: false }, isModified: true });
        break;
      }
      case 'grep-replace-dlg': openGrepDialog(true); break;
      case 'outline-toggle': setIsOutlineOpen((prev) => !prev); break;
      case 'direct-tag-jump': handleTagJump(); break;
      case 'bookmark-view': extractBookmarksToNewTab(); break;
      case 'isearch-prev':
        setIsIncSearchOpen(true);
        if (incSearchQuery) handleIncSearchPrev();
        break;
      case 'funclist-next': {
        void import('./core/outline/OutlineAnalyzer').then(({ analyzeOutline, outlineKeyToId }) => {
          const typeId = outlineKeyToId(activeTypeSetting.outlineRule);
          const items = analyzeOutline(currentDoc.buffer, typeId, activeTypeSetting.outlineRuleContent);
          if (items.length === 0) {
            showStatusNotification('アウトライン（関数一覧）項目が見つかりません。');
            return;
          }
          const target = items.find((it) => it.line > activeCursor.line) || items[0];
          setActivePaneState({ cursor: { line: target.line, column: 0 }, selection: null });
        });
        break;
      }
      case 'funclist-prev': {
        void import('./core/outline/OutlineAnalyzer').then(({ analyzeOutline, outlineKeyToId }) => {
          const typeId = outlineKeyToId(activeTypeSetting.outlineRule);
          const items = analyzeOutline(currentDoc.buffer, typeId, activeTypeSetting.outlineRuleContent);
          if (items.length === 0) {
            showStatusNotification('アウトライン（関数一覧）項目が見つかりません。');
            return;
          }
          const target = [...items].reverse().find((it) => it.line < activeCursor.line) || items[items.length - 1];
          setActivePaneState({ cursor: { line: target.line, column: 0 }, selection: null });
        });
        break;
      }
      case 'type-setting-window':
        setEditingTypeItem(baseActiveTypeSetting);
        setTypeSettingInitialTab('window');
        setIsTypeSettingsOpen(true);
        break;
      case 'type-setting-screen':
        setEditingTypeItem(baseActiveTypeSetting);
        setTypeSettingInitialTab('screen');
        setIsTypeSettingsOpen(true);
        break;
      case 'type-setting-helper':
        setEditingTypeItem(baseActiveTypeSetting);
        setTypeSettingInitialTab('support');
        setIsTypeSettingsOpen(true);
        break;
      case 'type-setting-regex':
        setEditingTypeItem(baseActiveTypeSetting);
        setTypeSettingInitialTab('regex');
        setIsTypeSettingsOpen(true);
        break;
      case 'type-setting-keyhelp':
        setEditingTypeItem(baseActiveTypeSetting);
        setTypeSettingInitialTab('keyword_help');
        setIsTypeSettingsOpen(true);
        break;
      case 'font-size-up': {
        const curSize = activeTypeSetting.fontSize || 10;
        const nextSize = stepFontSizePt(curSize, 1);
        const targetId = activeTypeSetting.id;
        setTypeSettingsList((prev) =>
          prev.map((item) => (item.id === targetId ? { ...item, fontSize: nextSize } : item))
        );
        break;
      }
      case 'font-size-down': {
        const curSize = activeTypeSetting.fontSize || 10;
        const nextSize = stepFontSizePt(curSize, -1);
        const targetId = activeTypeSetting.id;
        setTypeSettingsList((prev) =>
          prev.map((item) => (item.id === targetId ? { ...item, fontSize: nextSize } : item))
        );
        break;
      }
      case 'win-close': handleCloseTab(activeTabId); break;
      case 'group-close': void handleCloseCurrentGroup(); break;
      case 'next-group': handleSwitchGroup('next'); break;
      case 'prev-group': handleSwitchGroup('prev'); break;
      case 'tab-separate': handleSeparateTabToNewGroup(); break;
      case 'tab-joint-next': handleMoveTabToGroup('next'); break;
      case 'tab-joint-prev': handleMoveTabToGroup('prev'); break;
      case 'tab-move-right': {
        const idx = tabs.findIndex((t) => t.id === activeTabId);
        const targetIdx = computeMoveTabTargetIndex(idx, tabs.length, 'right');
        if (targetIdx !== null) handleReorderTabs(idx, targetIdx);
        break;
      }
      case 'tab-move-left': {
        const idx = tabs.findIndex((t) => t.id === activeTabId);
        const targetIdx = computeMoveTabTargetIndex(idx, tabs.length, 'left');
        if (targetIdx !== null) handleReorderTabs(idx, targetIdx);
        break;
      }
      case 'tab-close-other': void handleCloseOtherTabs(activeTabId); break;
      case 'tab-close-left': void handleCloseLeftTabs(activeTabId); break;
      case 'tab-close-right': void handleCloseRightTabs(activeTabId); break;
      case 'toggle-key-search': setShowKeywordHelp((prev) => !prev); break;
      case 'menu-allfunc': setIsCommandListOpen(true); break;
      case 'option-general': setCommonSettingInitialTab('general'); setIsCommonSettingsOpen(true); break;
      case 'option-window': setCommonSettingInitialTab('win'); setIsCommonSettingsOpen(true); break;
      case 'option-edit': setCommonSettingInitialTab('edit'); setIsCommonSettingsOpen(true); break;
      case 'option-file': setCommonSettingInitialTab('file'); setIsCommonSettingsOpen(true); break;
      case 'option-backup': setCommonSettingInitialTab('backup'); setIsCommonSettingsOpen(true); break;
      case 'option-format': setCommonSettingInitialTab('format'); setIsCommonSettingsOpen(true); break;
      case 'option-grep': setCommonSettingInitialTab('grep'); setIsCommonSettingsOpen(true); break;
      case 'option-keybind': setCommonSettingInitialTab('keybind'); setIsCommonSettingsOpen(true); break;
      case 'option-custmenu': setCommonSettingInitialTab('custmenu'); setIsCommonSettingsOpen(true); break;
      case 'option-toolbar': setCommonSettingInitialTab('toolbar'); setIsCommonSettingsOpen(true); break;
      case 'option-keyword': setCommonSettingInitialTab('keyword'); setIsCommonSettingsOpen(true); break;
      case 'option-helper': setCommonSettingInitialTab('helper'); setIsCommonSettingsOpen(true); break;
      case 'option-fname': setCommonSettingInitialTab('fname'); setIsCommonSettingsOpen(true); break;
      case 'option-tab': setCommonSettingInitialTab('tabbar'); setIsCommonSettingsOpen(true); break;
      case 'option-statusbar': setCommonSettingInitialTab('statusbar'); setIsCommonSettingsOpen(true); break;
      case 'option-plugin': setCommonSettingInitialTab('plugin'); setIsCommonSettingsOpen(true); break;
      case 'option-mainmenu': setCommonSettingInitialTab('mainmenu'); setIsCommonSettingsOpen(true); break;
      case 'cust-menu-1':
      case 'cust-menu-2':
      case 'cust-menu-3':
      case 'cust-menu-4':
      case 'cust-menu-5':
      case 'cust-menu-6':
      case 'cust-menu-7':
      case 'cust-menu-8':
      case 'cust-menu-9':
      case 'cust-menu-10':
      case 'cust-menu-11':
      case 'cust-menu-12':
      case 'cust-menu-13':
      case 'cust-menu-14':
      case 'cust-menu-15':
      case 'cust-menu-16':
      case 'cust-menu-17':
      case 'cust-menu-18':
      case 'cust-menu-19':
      case 'cust-menu-20':
      case 'cust-menu-21':
      case 'cust-menu-22':
      case 'cust-menu-23':
      case 'cust-menu-24': {
        const menuIdx = parseCustMenuCommandIndex(cmdId);
        if (menuIdx !== null) {
          macroCustMenuHandlerRef.current(menuIdx);
        }
        break;
      }
      case 'ctrl-code-dialog':
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        setIsCtrlCodeOpen(true);
        break;
      case 'select-count-mode': {
        const curMode = commonSettings.statusbar.selectCountMode ?? 'char';
        const nextMode = resolveSelectCountMode(curMode, 0);
        setCommonSettings((prev) => {
          const updated = {
            ...prev,
            statusbar: { ...prev.statusbar, selectCountMode: nextMode },
          };
          try {
            localStorage.setItem('sakura_common_settings', JSON.stringify(updated));
          } catch {}
          return updated;
        });
        showStatusNotification(
          nextMode === 'byte'
            ? '文字カウント方式: バイト数表示に切り替えました。'
            : '文字カウント方式: 文字数表示に切り替えました。'
        );
        break;
      }
      case 'dlg-win-list':
        setIsWindowListOpen(true);
        break;
      case 'win-list':
        if (!commonSettings.tabbar.showTabbar) {
          showStatusNotification('タブバーが非表示のため、ウィンドウ一覧ドロップダウンを開けませんでした（ウィンドウ一覧ダイアログをご利用ください）。');
          break;
        }
        window.dispatchEvent(new Event('sakura-open-winlist'));
        break;
      case 'menu-rbutton':
        window.dispatchEvent(new Event('sakura-trigger-context-menu'));
        break;
      case 'auto-scroll':
        window.dispatchEvent(new Event('sakura-trigger-autoscroll'));
        break;
      case 'search-box':
        setIsSearchBoxOpen(true);
        window.dispatchEvent(new Event('sakura-focus-search-box'));
        break;
      case 'win-output':
        setIsOutputOpen((prev) => !prev);
        break;
      case 'tag-jump-list': {
        const lineText = currentDoc.buffer.getLine(activeCursor.line);
        const range = getWordRangeAtCursor(lineText, activeCursor.column);
        const symbol = range ? lineText.slice(range.start, range.end) : '';
        if (!symbol) {
          showStatusNotification('タグジャンプ対象のシンボルにカーソルを合わせてください。');
          break;
        }
        const candidates = collectTagJumpCandidates(tabs, symbol);
        if (candidates.length === 0) {
          showStatusNotification(`タグ「${symbol}」の候補が見つかりませんでした。`);
          break;
        }
        if (candidates.length === 1) {
          const target = candidates[0];
          setTagJumpStack((prev) => [...prev, activeCursor]);
          setActiveTabId(target.tabId);
          setTabs((prev) =>
            prev.map((t) =>
              t.id === target.tabId ? { ...t, cursor: { line: target.line, column: 0 }, selection: null } : t
            )
          );
          showStatusNotification(`タグ「${symbol}」へジャンプしました（${target.title}:${target.line + 1}）`);
          break;
        }
        setTagJumpListState({ isOpen: true, symbol, candidates });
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
        const rawQuote = commonSettings.format.quoteString ?? '>';
        const quote =
          commonSettings.format.quoteAddSpace && rawQuote.length > 0 && !rawQuote.endsWith(' ')
            ? `${rawQuote} `
            : rawQuote;
        applyLineTransform((lines) => lines.map((l) => quote + l));
        break;
      }
      case 'ins-filename': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        pushUndoState();
        const newPos = currentDoc.buffer.insert(activeCursor, currentDoc.title);
        setActivePaneState({ cursor: newPos, selection: null, isModified: true });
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
        const l = activeCursor.line;
        currentDoc.buffer.deleteLines([l]);
        currentDoc.bookmarkManager.adjustForLineEdit(l, 1, 0);
        const nextLine = Math.min(l, Math.max(0, currentDoc.buffer.getLineCount() - 1));
        setActivePaneState({ isModified: true, cursor: { line: nextLine, column: 0 }, selection: null });
        break;
      }
      case 'trim-head': if (isRecordingMacro) macroRecorderRef.current.record('S_LTrim(0);'); applyLineTransform(TextTransform.trimLineStart); break;
      case 'trim-tail': if (isRecordingMacro) macroRecorderRef.current.record('S_RTrim(0);'); applyLineTransform(TextTransform.trimLineEnd); break;
      case 'remove-empty': applyLineTransform(TextTransform.removeEmptyLines); break;
      case 'remove-dup': if (isRecordingMacro) macroRecorderRef.current.record('S_Merge(0);'); applyLineTransform(TextTransform.mergeAdjacentDuplicateLines); break;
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
      case 'tab-to-space':
        if (isRecordingMacro) macroRecorderRef.current.record('S_TABToSPACE(0);');
        applyTransform((t, startVCol) => TextTransform.tabToSpaces(t, activeTypeSetting.wrapConfig.tabSize, startVCol));
        break;
      case 'space-to-tab':
        if (isRecordingMacro) macroRecorderRef.current.record('S_SPACEToTAB(0);');
        applyTransform((t, startVCol) => TextTransform.spacesToTab(t, activeTypeSetting.wrapConfig.tabSize, startVCol));
        break;
      case 'code-change': setIsEncodingOpen(true); break;
      case 'find':
      case 'search-find': openSearchDialog(false); break;
      case 'find-next': handleFindNext(); break;
      case 'find-prev': handleFindPrevious(); break;
      case 'replace':
      case 'search-replace': openSearchDialog(true); break;
      case 'toggle-search-mark':
      case 'search-clear': handleToggleSearchMark(); break;
      case 'search-start-pos': handleReturnSearchOrigin(); break;
      case 'inc-search': setIsIncSearchOpen(true); break;
      case 'isearch-regexp-next':
        setIncSearchIsRegex(true);
        setIsIncSearchOpen(true);
        if (incSearchQuery) {
          handleFindNext({
            query: incSearchQuery,
            isRegex: true,
            matchCase: incSearchMatchCase,
            matchWholeWord: false,
          });
        }
        break;
      case 'isearch-regexp-prev':
        setIncSearchIsRegex(true);
        setIsIncSearchOpen(true);
        if (incSearchQuery) {
          handleFindPrevious({
            query: incSearchQuery,
            isRegex: true,
            matchCase: incSearchMatchCase,
            matchWholeWord: false,
          });
        }
        break;
      case 'bm-toggle':
      case 'bookmark-toggle': {
        if (isRecordingMacro) macroRecorderRef.current.record('S_BookmarkSet(0);');
        // C10: 複数行選択時は選択行すべてに対してブックマーク設定・解除を適用
        if (activeSelection) {
          const sel = activeSelection;
          const range = TextTransform.resolveTargetLineRange(currentDoc.buffer.getLineCount(), sel);
          if (range) {
            currentDoc.bookmarkManager.toggleRange(range.startLine, range.endLine);
          }
        } else {
          currentDoc.bookmarkManager.toggle(activeCursor.line);
        }
        notifyBookmarkChanged();
        break;
      }
      case 'bm-next':
      case 'bookmark-next': {
        const next = currentDoc.bookmarkManager.getNext(activeCursor.line, currentDoc.buffer.getLineCount());
        if (next !== null) {
          if (isRecordingMacro) macroRecorderRef.current.record('S_BookmarkNext(0);');
          setActivePaneState({ cursor: { line: next, column: 0 } });
        }
        break;
      }
      case 'bm-prev':
      case 'bookmark-prev': {
        const prev = currentDoc.bookmarkManager.getPrev(activeCursor.line);
        if (prev !== null) {
          if (isRecordingMacro) macroRecorderRef.current.record('S_BookmarkPrev(0);');
          setActivePaneState({ cursor: { line: prev, column: 0 } });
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
      case 'save-as-path': handleSave(true); break;
      case 'open-dropdown': setIsHistoryOpen(true); break;
      case 'ro-sjis': void handleReopenWithEncoding('Shift_JIS'); break;
      case 'ro-jis': void handleReopenWithEncoding('ISO-2022-JP'); break;
      case 'ro-euc': void handleReopenWithEncoding('EUC-JP'); break;
      case 'ro-unicode': void handleReopenWithEncoding('UTF-16LE'); break;
      case 'ro-utf8': void handleReopenWithEncoding('UTF-8'); break;
      case 'ro-utf7': void handleReopenWithEncoding('UTF-7'); break;
      case 'ro-unicode-be': void handleReopenWithEncoding('UTF-16BE'); break;
      case 'ro-cesu8': void handleReopenWithEncoding('CESU-8'); break;
      case 'ro-latin1': void handleReopenWithEncoding('Latin1'); break;
      case 'exit-all-editors': void handleCloseAllTabs(); break;
      case 'word-cut': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        const wordInfo = getWordRangeAtCursor(currentDoc.buffer.getLine(activeCursor.line), activeCursor.column);
        if (!wordInfo) break;
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
          showStatusNotification('クリップボードへの書き込み API が利用できないため切り取りを中止しました');
          break;
        }
        const targetDocId = currentDoc.id;
        const targetBuffer = currentDoc.buffer;
        const expectedVersion = targetBuffer.getVersion();
        const targetLine = activeCursor.line;
        void navigator.clipboard.writeText(wordInfo.text).then(() => {
          const latestDoc = tabsRef.current.find((t) => t.id === targetDocId);
          if (!latestDoc || latestDoc.isReadOnly || latestDoc.buffer !== targetBuffer || targetBuffer.getVersion() !== expectedVersion) {
            return;
          }
          pushUndoState();
          targetBuffer.deleteRange({
            start: { line: targetLine, column: wordInfo.start },
            end: { line: targetLine, column: wordInfo.end },
            isBoxSelect: false,
          });
          if (isRecordingMacro) macroRecorderRef.current.record('S_WordCut(0);');
          setActivePaneState({ cursor: { line: targetLine, column: wordInfo.start }, selection: null, isModified: true });
        }).catch(() => {
          showStatusNotification('クリップボードへの書き込みに失敗したため本文は削除されませんでした');
        });
        break;
      }
      case 'line-cut-to-start': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        const cutInfo = getLineCutStartRange(currentDoc.buffer.getLine(activeCursor.line), activeCursor.column);
        if (!cutInfo) break;
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
          showStatusNotification('クリップボードへの書き込み API が利用できないため切り取りを中止しました');
          break;
        }
        const targetDocId = currentDoc.id;
        const targetBuffer = currentDoc.buffer;
        const expectedVersion = targetBuffer.getVersion();
        const targetLine = activeCursor.line;
        void navigator.clipboard.writeText(cutInfo.text).then(() => {
          const latestDoc = tabsRef.current.find((t) => t.id === targetDocId);
          if (!latestDoc || latestDoc.isReadOnly || latestDoc.buffer !== targetBuffer || targetBuffer.getVersion() !== expectedVersion) {
            return;
          }
          pushUndoState();
          targetBuffer.deleteRange({
            start: { line: targetLine, column: cutInfo.start },
            end: { line: targetLine, column: cutInfo.end },
            isBoxSelect: false,
          });
          if (isRecordingMacro) macroRecorderRef.current.record('S_LineCutToStart(0);');
          setActivePaneState({ cursor: { line: targetLine, column: 0 }, selection: null, isModified: true });
        }).catch(() => {
          showStatusNotification('クリップボードへの書き込みに失敗したため本文は削除されませんでした');
        });
        break;
      }
      case 'line-del-to-start': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        const delInfo = getLineCutStartRange(currentDoc.buffer.getLine(activeCursor.line), activeCursor.column);
        if (!delInfo) break;
        pushUndoState();
        currentDoc.buffer.deleteRange({
          start: { line: activeCursor.line, column: delInfo.start },
          end: { line: activeCursor.line, column: delInfo.end },
          isBoxSelect: false,
        });
        if (isRecordingMacro) macroRecorderRef.current.record('S_LineDeleteToStart(0);');
        setActivePaneState({ cursor: { line: activeCursor.line, column: 0 }, selection: null, isModified: true });
        break;
      }
      case 'cut-line': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
          showStatusNotification('クリップボードへの書き込み API が利用できないため切り取りを中止しました');
          break;
        }
        const targetDocId = currentDoc.id;
        const targetBuffer = currentDoc.buffer;
        const expectedVersion = targetBuffer.getVersion();
        const cutLineInfo = computeCutLineRange(targetBuffer, activeCursor.line);
        const targetLine = activeCursor.line;
        void navigator.clipboard.writeText(cutLineInfo.text).then(() => {
          const latestDoc = tabsRef.current.find((t) => t.id === targetDocId);
          if (!latestDoc || latestDoc.isReadOnly || latestDoc.buffer !== targetBuffer || targetBuffer.getVersion() !== expectedVersion) {
            return;
          }
          pushUndoState();
          targetBuffer.deleteRange(cutLineInfo.range);
          latestDoc.bookmarkManager.adjustForLineEdit(targetLine, 1, 0);
          const nextLine = Math.min(cutLineInfo.nextLine, Math.max(0, targetBuffer.getLineCount() - 1));
          if (isRecordingMacro) macroRecorderRef.current.record('S_CutLine(0);');
          setActivePaneState({ cursor: { line: nextLine, column: 0 }, selection: null, isModified: true });
        }).catch(() => {
          showStatusNotification('クリップボードへの書き込みに失敗したため本文は削除されませんでした');
        });
        break;
      }
      case 'indent-space': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        const { startLine, endLine } = computeTargetLineRange(activeCursor, activeSelection);
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        pushUndoState();
        applyIndentSpace(currentDoc.buffer, startLine, endLine, tabSize);
        if (isRecordingMacro) macroRecorderRef.current.record('S_IndentSpace(0);');
        updateCurrentDoc((d) => ({ ...d, isModified: true }));
        break;
      }
      case 'unindent-space': {
        if (currentDoc.isReadOnly) {
          showStatusNotification('ビューモード（読み取り専用）のため編集できません');
          break;
        }
        const { startLine, endLine } = computeTargetLineRange(activeCursor, activeSelection);
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const removals = computeUnindentSpaceRemovals(currentDoc.buffer, startLine, endLine, tabSize);
        if (removals.length === 0) break;
        pushUndoState();
        applyUnindentSpace(currentDoc.buffer, removals);
        if (isRecordingMacro) macroRecorderRef.current.record('S_UnindentSpace(0);');
        updateCurrentDoc((d) => ({ ...d, isModified: true }));
        break;
      }
      case 'mv-up': {
        const nextPos = computeMoveUpCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Up(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'mv-down': {
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, 1);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Down(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'mv-left': {
        const nextPos = computeMoveLeftCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Left(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'mv-right': {
        const nextPos = computeMoveRightCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Right(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'mv-up2': {
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, -2);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Up2(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'mv-down2': {
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, 2);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Down2(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'mv-word-left': {
        const nextPos = computeWordLeftCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_WordLeft(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'mv-word-right': {
        const nextPos = computeWordRightCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_WordRight(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'mv-half-page-up': {
        const step = computePageStepLines(activeViewMetricsRef.current.viewLines, true);
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, -step);
        if (isRecordingMacro) macroRecorderRef.current.record('S_HalfPageUp(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'mv-half-page-down': {
        const step = computePageStepLines(activeViewMetricsRef.current.viewLines, true);
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, step);
        if (isRecordingMacro) macroRecorderRef.current.record('S_HalfPageDown(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'mv-page-up': {
        const step = computePageStepLines(activeViewMetricsRef.current.viewLines, false);
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, -step);
        if (isRecordingMacro) macroRecorderRef.current.record('S_1PageUp(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'mv-page-down': {
        const step = computePageStepLines(activeViewMetricsRef.current.viewLines, false);
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, step);
        if (isRecordingMacro) macroRecorderRef.current.record('S_1PageDown(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'cur-line-center':
        if (isRecordingMacro) macroRecorderRef.current.record('S_CurLineCenter(0);');
        macroScrollSeqRef.current += 1;
        setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'center' });
        break;
      case 'cur-line-top':
        if (isRecordingMacro) macroRecorderRef.current.record('S_CurLineTop(0);');
        macroScrollSeqRef.current += 1;
        setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'top' });
        break;
      case 'cur-line-bottom':
        if (isRecordingMacro) macroRecorderRef.current.record('S_CurLineBottom(0);');
        macroScrollSeqRef.current += 1;
        setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'bottom' });
        break;
      case 'move-hist-prev': {
        if (isRecordingMacro) macroRecorderRef.current.record('S_MoveHistPrev(0);');
        const nextPos = applyMoveHistoryAction(moveHistoryRef.current, 'prev', activeCursor);
        if (nextPos) setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'move-hist-next': {
        if (isRecordingMacro) macroRecorderRef.current.record('S_MoveHistNext(0);');
        const nextPos = applyMoveHistoryAction(moveHistoryRef.current, 'next', activeCursor);
        if (nextPos) setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'move-hist-set':
        if (isRecordingMacro) macroRecorderRef.current.record('S_MoveHistSet(0);');
        applyMoveHistoryAction(moveHistoryRef.current, 'set', activeCursor);
        break;
      case 'wnd-scroll-down':
        if (isRecordingMacro) macroRecorderRef.current.record('S_WndScrollDown(0);');
        macroScrollSeqRef.current += 1;
        setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'delta', deltaLines: 1, deltaCols: 0 });
        break;
      case 'wnd-scroll-up':
        if (isRecordingMacro) macroRecorderRef.current.record('S_WndScrollUp(0);');
        macroScrollSeqRef.current += 1;
        setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'delta', deltaLines: -1, deltaCols: 0 });
        break;
      case 'mv-next-para': {
        const nextPos = computeNextParagraphCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoNextParagraph(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'mv-prev-para': {
        const nextPos = computePrevParagraphCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoPrevParagraph(0);');
        setActivePaneState({ cursor: nextPos, selection: null });
        break;
      }
      case 'wheel-up': {
        if (isRecordingMacro) macroRecorderRef.current.record('S_WheelUp(0);');
        const step = commonSettings.general.scrollLines || 3;
        macroScrollSeqRef.current += 1;
        setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'delta', deltaLines: -step, deltaCols: 0 });
        break;
      }
      case 'wheel-down': {
        if (isRecordingMacro) macroRecorderRef.current.record('S_WheelDown(0);');
        const step = commonSettings.general.scrollLines || 3;
        macroScrollSeqRef.current += 1;
        setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'delta', deltaLines: step, deltaCols: 0 });
        break;
      }
      case 'wheel-left':
        if (isRecordingMacro) macroRecorderRef.current.record('S_WheelLeft(0);');
        macroScrollSeqRef.current += 1;
        setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'delta', deltaLines: 0, deltaCols: -3 });
        break;
      case 'wheel-right':
        if (isRecordingMacro) macroRecorderRef.current.record('S_WheelRight(0);');
        macroScrollSeqRef.current += 1;
        setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'delta', deltaLines: 0, deltaCols: 3 });
        break;
      case 'wheel-page-up': {
        const lines = Math.max(1, activeViewMetricsRef.current.viewLines || 20);
        if (isRecordingMacro) macroRecorderRef.current.record('S_WheelPageUp(0);');
        macroScrollSeqRef.current += 1;
        setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'delta', deltaLines: -lines, deltaCols: 0 });
        break;
      }
      case 'wheel-page-down': {
        const lines = Math.max(1, activeViewMetricsRef.current.viewLines || 20);
        if (isRecordingMacro) macroRecorderRef.current.record('S_WheelPageDown(0);');
        macroScrollSeqRef.current += 1;
        setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'delta', deltaLines: lines, deltaCols: 0 });
        break;
      }
      case 'wheel-page-left': {
        const cols = Math.max(1, activeViewMetricsRef.current.viewColumns || 40);
        if (isRecordingMacro) macroRecorderRef.current.record('S_WheelPageLeft(0);');
        macroScrollSeqRef.current += 1;
        setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'delta', deltaLines: 0, deltaCols: -cols });
        break;
      }
      case 'wheel-page-right': {
        const cols = Math.max(1, activeViewMetricsRef.current.viewColumns || 40);
        if (isRecordingMacro) macroRecorderRef.current.record('S_WheelPageRight(0);');
        macroScrollSeqRef.current += 1;
        setMacroScrollRequest({ seq: macroScrollSeqRef.current, mode: 'delta', deltaLines: 0, deltaCols: cols });
        break;
      }
      case 'modify-line-next': {
        const target = findModifiedLine(currentDoc.buffer, activeCursor.line, 'next');
        if (target >= 0) {
          if (isRecordingMacro) macroRecorderRef.current.record('S_GoModifyLineNext(0);');
          setActivePaneState({ cursor: { line: target, column: 0 }, selection: null });
        } else {
          showStatusNotification('変更行がありません');
        }
        break;
      }
      case 'modify-line-prev': {
        const target = findModifiedLine(currentDoc.buffer, activeCursor.line, 'prev');
        if (target >= 0) {
          if (isRecordingMacro) macroRecorderRef.current.record('S_GoModifyLinePrev(0);');
          setActivePaneState({ cursor: { line: target, column: 0 }, selection: null });
        } else {
          showStatusNotification('変更行がありません');
        }
        break;
      }
      case 'begin-sel':
        if (isRecordingMacro) macroRecorderRef.current.record('S_BeginSelect(0);');
        setActivePaneState({
          selection: {
            start: { ...activeCursor },
            end: { ...activeCursor },
            isBoxSelect: false,
          },
        });
        break;
      case 'mv-up-sel': {
        const nextPos = computeMoveUpCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Up_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-down-sel': {
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, 1);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Down_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-left-sel': {
        const nextPos = computeMoveLeftCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Left_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-right-sel': {
        const nextPos = computeMoveRightCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Right_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-up2-sel': {
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, -2);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Up2_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-down2-sel': {
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, 2);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Down2_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-word-left-sel': {
        const nextPos = computeWordLeftCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_WordLeft_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-word-right-sel': {
        const nextPos = computeWordRightCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_WordRight_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-line-top-sel': {
        const nextPos = computeWrappedLineEdgeCursor(currentDoc.buffer, activeCursor, activeTypeSetting.wrapConfig, 'top');
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoLineTop_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-line-end-sel': {
        const nextPos = computeWrappedLineEdgeCursor(currentDoc.buffer, activeCursor, activeTypeSetting.wrapConfig, 'end');
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoLineEnd_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-half-page-up-sel': {
        const step = computePageStepLines(activeViewMetricsRef.current.viewLines, true);
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, -step);
        if (isRecordingMacro) macroRecorderRef.current.record('S_HalfPageUp_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-half-page-down-sel': {
        const step = computePageStepLines(activeViewMetricsRef.current.viewLines, true);
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, step);
        if (isRecordingMacro) macroRecorderRef.current.record('S_HalfPageDown_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-page-up-sel': {
        const step = computePageStepLines(activeViewMetricsRef.current.viewLines, false);
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, -step);
        if (isRecordingMacro) macroRecorderRef.current.record('S_1PageUp_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-page-down-sel': {
        const step = computePageStepLines(activeViewMetricsRef.current.viewLines, false);
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, step);
        if (isRecordingMacro) macroRecorderRef.current.record('S_1PageDown_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-file-top-sel': {
        const nextPos: Position = { line: 0, column: 0 };
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoFileTop_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-file-end-sel': {
        const lastLine = Math.max(0, currentDoc.buffer.getLineCount() - 1);
        const nextPos: Position = { line: lastLine, column: currentDoc.buffer.getLine(lastLine).length };
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoFileEnd_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-next-para-sel': {
        const nextPos = computeNextParagraphCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoNextParagraph_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'mv-prev-para-sel': {
        const nextPos = computePrevParagraphCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoPrevParagraph_Sel(0);');
        setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        break;
      }
      case 'modify-line-next-sel': {
        const target = findModifiedLine(currentDoc.buffer, activeCursor.line, 'next');
        if (target >= 0) {
          const nextPos: Position = { line: target, column: 0 };
          if (isRecordingMacro) macroRecorderRef.current.record('S_GoModifyLineNext_Sel(0);');
          setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        } else {
          showStatusNotification('変更行がありません');
        }
        break;
      }
      case 'modify-line-prev-sel': {
        const target = findModifiedLine(currentDoc.buffer, activeCursor.line, 'prev');
        if (target >= 0) {
          const nextPos: Position = { line: target, column: 0 };
          if (isRecordingMacro) macroRecorderRef.current.record('S_GoModifyLinePrev_Sel(0);');
          setActivePaneState({ cursor: nextPos, selection: computeExtendSelection(activeCursor, activeSelection, nextPos) });
        } else {
          showStatusNotification('変更行がありません');
        }
        break;
      }
      case 'begin-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        if (isRecordingMacro) macroRecorderRef.current.record('S_BeginBoxSelect(0);');
        setActivePaneState({
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, null, activeCursor, tabSize),
        });
        break;
      }
      case 'mv-up-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const nextPos = computeMoveUpCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Up_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-down-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, 1);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Down_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-left-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const nextPos = computeMoveLeftCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Left_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-right-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const nextPos = computeMoveRightCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Right_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-up2-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, -2);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Up2_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-down2-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, 2);
        if (isRecordingMacro) macroRecorderRef.current.record('S_Down2_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-word-left-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const nextPos = computeWordLeftCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_WordLeft_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-word-right-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const nextPos = computeWordRightCursor(currentDoc.buffer, activeCursor);
        if (isRecordingMacro) macroRecorderRef.current.record('S_WordRight_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-logic-line-top-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const nextPos: Position = { line: activeCursor.line, column: 0 };
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoLogicalLineTop_BoxSel(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-line-top-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const nextPos = computeWrappedLineEdgeCursor(currentDoc.buffer, activeCursor, activeTypeSetting.wrapConfig, 'top');
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoLineTop_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-line-end-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const nextPos = computeWrappedLineEdgeCursor(currentDoc.buffer, activeCursor, activeTypeSetting.wrapConfig, 'end');
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoLineEnd_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-half-page-up-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const step = computePageStepLines(activeViewMetricsRef.current.viewLines, true);
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, -step);
        if (isRecordingMacro) macroRecorderRef.current.record('S_HalfPageUp_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-half-page-down-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const step = computePageStepLines(activeViewMetricsRef.current.viewLines, true);
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, step);
        if (isRecordingMacro) macroRecorderRef.current.record('S_HalfPageDown_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-page-up-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const step = computePageStepLines(activeViewMetricsRef.current.viewLines, false);
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, -step);
        if (isRecordingMacro) macroRecorderRef.current.record('S_1PageUp_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-page-down-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const step = computePageStepLines(activeViewMetricsRef.current.viewLines, false);
        const nextPos = computeMoveDownCursor(currentDoc.buffer, activeCursor, step);
        if (isRecordingMacro) macroRecorderRef.current.record('S_1PageDown_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-file-top-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const nextPos: Position = { line: 0, column: 0 };
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoFileTop_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'mv-file-end-box': {
        const tabSize = activeTypeSetting.wrapConfig.tabSize || 4;
        const lastLine = Math.max(0, currentDoc.buffer.getLineCount() - 1);
        const nextPos: Position = { line: lastLine, column: currentDoc.buffer.getLine(lastLine).length };
        if (isRecordingMacro) macroRecorderRef.current.record('S_GoFileEnd_Box(0);');
        setActivePaneState({
          cursor: nextPos,
          selection: computeExtendBoxSelection(currentDoc.buffer, activeCursor, activeSelection, nextPos, tabSize),
        });
        break;
      }
      case 'copy-lines': {
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
          showStatusNotification('クリップボードへの書き込み API が利用できません');
          break;
        }
        const text = buildCopyLinesText(currentDoc.buffer, activeCursor, activeSelection, 'plain');
        if (isRecordingMacro) macroRecorderRef.current.record('S_CopyLines(0);');
        void navigator.clipboard.writeText(text).catch(() => {
          showStatusNotification('クリップボードへのコピーに失敗しました');
        });
        break;
      }
      case 'copy-lines-passage': {
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
          showStatusNotification('クリップボードへの書き込み API が利用できません');
          break;
        }
        const rawQuote = commonSettings.format.quoteString ?? '>';
        const quote = commonSettings.format.quoteAddSpace && rawQuote.length > 0 && !rawQuote.endsWith(' ')
          ? `${rawQuote} `
          : rawQuote;
        const text = buildCopyLinesText(currentDoc.buffer, activeCursor, activeSelection, 'passage', quote);
        if (isRecordingMacro) macroRecorderRef.current.record('S_CopyLinesAsPassage(0);');
        void navigator.clipboard.writeText(text).catch(() => {
          showStatusNotification('クリップボードへのコピーに失敗しました');
        });
        break;
      }
      case 'copy-lines-linenum': {
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
          showStatusNotification('クリップボードへの書き込み API が利用できません');
          break;
        }
        const text = buildCopyLinesText(currentDoc.buffer, activeCursor, activeSelection, 'linenumber');
        if (isRecordingMacro) macroRecorderRef.current.record('S_CopyLinesWithLineNumber(0);');
        void navigator.clipboard.writeText(text).catch(() => {
          showStatusNotification('クリップボードへのコピーに失敗しました');
        });
        break;
      }
      case 'copy-color-html': {
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
          showStatusNotification('クリップボードへの書き込み API が利用できません');
          break;
        }
        const html = buildColorHtmlText(currentDoc.buffer, activeSelection, false);
        if (isRecordingMacro) macroRecorderRef.current.record('S_CopyColorHtml(0);');
        void navigator.clipboard.writeText(html).catch(() => {
          showStatusNotification('クリップボードへのコピーに失敗しました');
        });
        break;
      }
      case 'copy-color-html-linenum': {
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
          showStatusNotification('クリップボードへの書き込み API が利用できません');
          break;
        }
        const html = buildColorHtmlText(currentDoc.buffer, activeSelection, true);
        if (isRecordingMacro) macroRecorderRef.current.record('S_CopyColorHtmlWithLineNumber(0);');
        void navigator.clipboard.writeText(html).catch(() => {
          showStatusNotification('クリップボードへのコピーに失敗しました');
        });
        break;
      }
      case 'copy-fname': {
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
          showStatusNotification('クリップボードへの書き込み API が利用できません');
          break;
        }
        if (isRecordingMacro) macroRecorderRef.current.record('S_CopyFilename(0);');
        void navigator.clipboard.writeText(currentDoc.title).catch(() => {
          showStatusNotification('クリップボードへのコピーに失敗しました');
        });
        break;
      }
      case 'copy-keybind-list': {
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
          showStatusNotification('クリップボードへの書き込み API が利用できません');
          break;
        }
        const text = formatKeyBindListText(commonSettings.keyBindings || {});
        const count = text ? text.split('\r\n').length : 0;
        if (isRecordingMacro) macroRecorderRef.current.record('S_CopyKeyBindList(0);');
        void navigator.clipboard.writeText(text).then(() => {
          showStatusNotification(`キー割り当て一覧（${count} 件）をクリップボードにコピーしました。`);
        }).catch(() => {
          showStatusNotification('クリップボードへのコピーに失敗しました');
        });
        break;
      }
      case 'grep':
      case 'search-grep': openGrepDialog(false); break;
      case 'jump':
      case 'search-jump': setIsJumpOpen(true); break;
      case 'outline': setIsOutlineOpen(true); break;
      case 'file-tree': setIsTreeOpen((prev) => !prev); break;
      case 'tag-jump': void handleTagJump(); break;
      case 'tag-jump-close': {
        const sourceTabId = activeTabId;
        void handleTagJump().then((res) => {
          if (!shouldCloseSourceTabAfterTagJump(sourceTabId, res)) {
            if (res.jumped && res.targetTabId === sourceTabId) {
              showStatusNotification('同一タブ内へのタグジャンプのため、元タブは閉じませんでした。');
            }
            return;
          }
          handleCloseTab(sourceTabId);
        });
        break;
      }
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
      case 'type-settings': setEditingTypeItem(baseActiveTypeSetting); setTypeSettingInitialTab('screen'); setIsTypeSettingsOpen(true); break;
      case 'color-settings': setEditingTypeItem(baseActiveTypeSetting); setTypeSettingInitialTab('color'); setIsTypeSettingsOpen(true); break;
      case 'common-setting':
      case 'common-settings': setCommonSettingInitialTab('general'); setIsCommonSettingsOpen(true); break;
      case 'font-setting':
      case 'font-dialog': setIsFontOpen(true); break;
      case 'toggle-toolbar':
        setCommonSettings((prev) => {
          const nextShow = !prev.toolbar.showToolbar;
          const updated = {
            ...prev,
            window: { ...prev.window, showToolbar: nextShow },
            toolbar: { ...prev.toolbar, showToolbar: nextShow },
          };
          try {
            localStorage.setItem('sakura_common_settings', JSON.stringify(updated));
          } catch {}
          return updated;
        });
        break;
      case 'toggle-fnkey':
        setCommonSettings((prev) => {
          const curShow =
            prev.functionKey?.showFunctionKey !== false &&
            prev.window.showFunctionKey !== false;
          const nextShow = !curShow;
          const updated = {
            ...prev,
            window: { ...prev.window, showFunctionKey: nextShow },
            functionKey: {
              ...prev.functionKey,
              showFunctionKey: nextShow,
              position: prev.functionKey?.position || prev.window.fnKeyPosition || 'bottom',
            },
          };
          try {
            localStorage.setItem('sakura_common_settings', JSON.stringify(updated));
          } catch {}
          return updated;
        });
        break;
      case 'toggle-tabbar':
        setCommonSettings((prev) => {
          const updated = {
            ...prev,
            tabbar: { ...prev.tabbar, showTabbar: !prev.tabbar.showTabbar },
          };
          try {
            localStorage.setItem('sakura_common_settings', JSON.stringify(updated));
          } catch {}
          return updated;
        });
        break;
      case 'toggle-statusbar':
        setCommonSettings((prev) => {
          const nextShow = !prev.statusbar.showStatusbar;
          const updated = {
            ...prev,
            window: { ...prev.window, showStatusbar: nextShow },
            statusbar: { ...prev.statusbar, showStatusbar: nextShow },
          };
          try {
            localStorage.setItem('sakura_common_settings', JSON.stringify(updated));
          } catch {}
          return updated;
        });
        break;
      case 'toggle-minimap':
        setShowMiniMap((prev) => !prev);
        break;
      case 'history-manage':
        setIsHistoryOpen(true);
        break;
      case 'wrap-none': {
        // 本家準拠: 設定メニューからの折り返し切替は現在のタブのみに一時適用し、共有タイプ別設定を書き換えない
        updateCurrentDoc((d) => ({
          ...d,
          wrapConfigOverride: { ...d.wrapConfigOverride, wrapMode: 'none' },
        }));
        break;
      }
      case 'wrap-col': {
        updateCurrentDoc((d) => ({
          ...d,
          wrapConfigOverride: { ...d.wrapConfigOverride, wrapMode: 'column' },
        }));
        break;
      }
      case 'wrap-right': {
        updateCurrentDoc((d) => ({
          ...d,
          wrapConfigOverride: { ...d.wrapConfigOverride, wrapMode: 'window' },
        }));
        break;
      }
      case 'wrap-column-count': {
        const input = prompt('折り返し桁数を入力してください (10 - 1000):', activeTypeSetting.wrapConfig.wrapColumn.toString());
        const val = parseInt(input || '', 10);
        if (!isNaN(val) && val >= 10 && val <= 1000) {
          updateCurrentDoc((d) => ({
            ...d,
            wrapConfigOverride: { ...d.wrapConfigOverride, wrapColumn: val, wrapMode: 'column' },
          }));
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
      case 'line-ending-nel':
        handleSetInputLineEnding('NEL');
        break;
      case 'line-ending-ps':
        handleSetInputLineEnding('PS');
        break;
      case 'line-ending-ls':
        handleSetInputLineEnding('LS');
        break;
      case 'export-ini': handleExportIni(); break;
      case 'import-ini': handleImportIni(); break;
      case 'win-vsplit':
      case 'tile-v':
      case 'split-v': setSplitMode('vertical'); break;
      case 'split-v-toggle': setSplitMode((prev) => (prev === 'vertical' ? 'none' : 'vertical')); break;
      case 'win-hsplit':
      case 'tile-h':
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
        if (pendingPickerRetryState) {
          handleCancelPendingPickerRetry();
          break;
        }
        if (isSaveAsOpen) {
          setIsSaveAsOpen(false);
          setPutFileDialogState(null);
          setSaveAsTargetDoc(null);
          setPendingPickerRetryState(null);
          lastSaveAbortedByActivationRef.current = false;
          resolvePendingSaveAs(false);
          restoreEditorFocus();
          break;
        }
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
        if (isCtrlCodeOpen) { setIsCtrlCodeOpen(false); restoreEditorFocus(); break; }
        if (isWindowListOpen) { setIsWindowListOpen(false); restoreEditorFocus(); break; }
        if (tagJumpListState.isOpen) { setTagJumpListState((prev) => ({ ...prev, isOpen: false })); restoreEditorFocus(); break; }
        if (isOutputOpen) { setIsOutputOpen(false); restoreEditorFocus(); break; }
        if (isSearchBoxOpen) { setIsSearchBoxOpen(false); restoreEditorFocus(); break; }
        if (isBrowsePreviewOpen) { setIsBrowsePreviewOpen(false); restoreEditorFocus(); break; }
        if (isIncSearchOpen) setIsIncSearchOpen(false);
        if (searchHighlight) setSearchHighlight(null);
        if (activeSelection) setActivePaneState({ selection: null });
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
      // S19: IME 変換中の F6〜F10 / Esc 等は IME が消費するためエディタコマンドへ流さない
      if (e.isComposing || e.keyCode === 229) return;
      // F5 / Shift+F5 / Ctrl+F5 によるブラウザ再読み込みの確実な防止（カスタム割り当て・明示解除は優先）
      if (e.key === 'F5' && !e.altKey) {
        e.preventDefault();
        const f5Parts: string[] = [];
        if (e.ctrlKey || e.metaKey) f5Parts.push('Ctrl');
        if (e.shiftKey) f5Parts.push('Shift');
        f5Parts.push('F5');
        const f5Upper = normalizeShortcutCombo(f5Parts.join('+'));
        const latestF5Settings = commonSettingsRef.current;
        if (latestF5Settings.multiKeyBindings) {
          for (const [cmdId, list] of Object.entries(latestF5Settings.multiKeyBindings)) {
            if (list.some((sc) => sc && normalizeShortcutCombo(sc) === f5Upper)) {
              handleExecuteCommandRef.current(cmdId);
              return;
            }
          }
        }
        for (const [cmdId, boundKey] of Object.entries(latestF5Settings.keyBindings)) {
          if (boundKey && normalizeShortcutCombo(boundKey) === f5Upper) {
            handleExecuteCommandRef.current(cmdId);
            return;
          }
        }
        if (
          latestF5Settings.unboundKeys?.some(
            (sc) => sc && normalizeShortcutCombo(sc) === f5Upper
          )
        ) {
          return;
        }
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

      // 3. 共通設定のカスタムキーバインド (multiKeyBindings / keyBindings) 判定
      const pressedUpper = normalizeShortcutCombo(pressedCombo);
      if (latestSettings.multiKeyBindings) {
        for (const [cmdId, list] of Object.entries(latestSettings.multiKeyBindings)) {
          if (list.some((sc) => sc && normalizeShortcutCombo(sc) === pressedUpper)) {
            e.preventDefault();
            handleExecuteCommandRef.current(cmdId);
            return;
          }
        }
      }
      for (const [cmdId, boundKey] of Object.entries(latestSettings.keyBindings)) {
        if (boundKey && normalizeShortcutCombo(boundKey) === pressedUpper) {
          e.preventDefault();
          handleExecuteCommandRef.current(cmdId);
          return;
        }
      }

      // 3.5. 本家 .key 等で明示解除（0）されたキーは既定ショートカットへフォールバックさせない
      if (
        latestSettings.unboundKeys?.some(
          (sc) => sc && normalizeShortcutCombo(sc) === pressedUpper
        )
      ) {
        e.preventDefault();
        return;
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
        // 本家 v2.4.3 既定: F1（外部HTMLヘルプ）と F10（SQL*Plusで実行）はブラウザ制約により未対応のため既定割当なし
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
        'Ctrl+Shift+;': 'split-quad',
        'Shift+Ctrl+;': 'split-quad',
        'Ctrl+F4': 'close',
        'Alt+F4': 'exit-all-edit',
        'F5': 'redraw',
        'Shift+F5': 'ro-revert',
        'Ctrl+F5': 'ro-revert',
        'F6': 'begin-sel',
        'Shift+F6': 'begin-box',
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
        'Ctrl+Alt+Shift+F5': 'space-to-tab',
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

      const matchedCmd = defaultMap[pressedCombo] || defaultMap[pressedUpper];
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
        { id: 'save-close', label: '保存して閉じる(E)', icon: <SaveCloseIcon size={16} />, action: () => {
          const targetTabId = currentDoc.id;
          void saveDocWithUnifiedRouting(currentDoc).then((ok) => { if (ok) handleCloseTab(targetTabId, true); });
        } },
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
            { id: 'ro-utf7', label: 'UTF-7で開き直す', action: () => handleReopenWithEncoding('UTF-7') },
            { id: 'ro-sep', label: '', separator: true },
            { id: 'ro-revert', label: '変更を破棄して開き直す(R)', action: handleRevertDocument, disabled: !currentDoc.isModified },
          ],
        },
        { id: 'f-sep2', label: '', separator: true },
        { id: 'print', label: '印刷(P)...', shortcut: 'Ctrl+P', icon: <PrintIcon size={16} />, action: triggerPrint },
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
        { id: 'cut', label: '切り取り(T)', shortcut: 'F7', icon: <CutIcon size={16} />, action: handleCut, disabled: !!currentDoc.isReadOnly || (!activeSelection && commonSettings.edit.copyLineWhenNoSelection === false) },
        { id: 'copy', label: 'コピー(C)', shortcut: 'F8', icon: <CopyIcon size={16} />, action: handleCopy },
        { id: 'paste', label: '貼り付け(P)', shortcut: 'F9', icon: <PasteIcon size={16} />, action: handlePaste },
        { id: 'del', label: '削除(D)', shortcut: 'Del', icon: <DeleteIcon size={16} />, action: handleDelete },
        { id: 'select-all', label: 'すべて選択(A)', shortcut: 'Ctrl+A', icon: <SelectAllIcon size={16} />, action: handleSelectAll },
        { id: 'e-sep2', label: '', separator: true },
        { id: 'reconvert', label: '再変換(R)', icon: <ReconvertIcon size={16} />, action: handleReconvert, disabled: !activeSelection },
        { id: 'e-sep3', label: '', separator: true },
        { id: 'copy-crlf', label: 'CRLF改行でコピー(L)', shortcut: 'Shift+F8', icon: <CopyCrlfIcon size={16} />, action: handleCopyCrlf, disabled: !activeSelection },
        { id: 'copy-wrap-nl', label: '折り返し位置に改行をつけてコピー(H)', icon: <CopyWrapIcon size={16} />, action: handleCopyWrap },
        { id: 'box-paste', label: '矩形貼り付け(X)', shortcut: 'Shift+F9', icon: <BoxPasteIcon size={16} />, action: () => { getActiveInputBridge()?.focus(); window.dispatchEvent(new Event('sakura-paste-box')); }, disabled: !!currentDoc.isReadOnly },
        { id: 'del-prev-caret', label: 'カーソル前を削除(B)', shortcut: 'BkSp', icon: <BkSpDeleteIcon size={16} />, action: handleDeleteBack, disabled: !!currentDoc.isReadOnly },
        { id: 'e-sep4', label: '', separator: true },
        {
          id: 'insert-sub',
          label: '挿入(I)',
          children: [
            { id: 'word-complete', label: '単語補完(W)', shortcut: 'Ctrl+Space', icon: <WordCompleteIcon size={16} />, action: () => handleExecuteCommand('word-complete') },
            {
              id: 'ins-datetime',
              label: '現在日時を挿入',
              disabled: !!currentDoc.isReadOnly,
              action: () => handleExecuteCommand('ins-datetime'),
            },
            { id: 'ins-num', label: '連番挿入...', disabled: !!currentDoc.isReadOnly, action: () => handleExecuteCommand('ins-num') },
            { id: 'ins-quote', label: '引用符を付加', disabled: !!currentDoc.isReadOnly, action: () => handleExecuteCommand('ins-quote') },
            {
              id: 'ins-filename',
              label: 'ファイル名を挿入',
              disabled: !!currentDoc.isReadOnly,
              action: () => handleExecuteCommand('ins-filename'),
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
            { id: 'mv-head', label: '行頭へ移動', shortcut: 'Home', action: () => handleExecuteCommand('mv-head') },
            { id: 'mv-tail', label: '行末へ移動', shortcut: 'End', action: () => handleExecuteCommand('mv-tail') },
            { id: 'mv-top', label: 'ファイル先頭へ移動', shortcut: 'Ctrl+Home', action: () => handleExecuteCommand('mv-top') },
            { id: 'mv-bot', label: 'ファイル末尾へ移動', shortcut: 'Ctrl+End', action: () => handleExecuteCommand('mv-bot') },
          ],
        },
        {
          id: 'select-sub',
          label: '選択(S)',
          children: [
            {
              id: 'sel-line',
              label: '現在行を選択',
              action: () => handleExecuteCommand('sel-line'),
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
        { id: 'to-lower', label: '小文字(L)', shortcut: 'Ctrl+F6', icon: <ToLowerIcon size={16} />, action: () => handleExecuteCommand('to-lower'), disabled: !activeSelection },
        { id: 'to-upper', label: '大文字(U)', shortcut: 'Ctrl+F7', icon: <ToUpperIcon size={16} />, action: () => handleExecuteCommand('to-upper'), disabled: !activeSelection },
        { id: 'c-sep1', label: '', separator: true },
        { id: 'to-half', label: '全角→半角(F)', shortcut: 'Ctrl+F8', icon: <ZenToHanIcon size={16} />, action: () => handleExecuteCommand('to-half'), disabled: !activeSelection },
        { id: 'to-kana', label: '半角＋全ひら→全角・カタカナ(Z)', shortcut: 'Ctrl+F9', icon: <ToZenKanaIcon size={16} />, action: () => handleExecuteCommand('to-kana'), disabled: !activeSelection },
        { id: 'to-hira', label: '半角＋全カタ→全角・ひらがな(N)', shortcut: 'Ctrl+F10', icon: <ToZenHiraIcon size={16} />, action: () => handleExecuteCommand('to-hira'), disabled: !activeSelection },
        { id: 'to-half-alnum', label: '全角英数→半角英数(A)', icon: <ZenAlnumToHanIcon size={16} />, action: () => handleExecuteCommand('to-half-alnum'), disabled: !activeSelection },
        { id: 'to-full-alnum', label: '半角英数→全角英数(M)', icon: <HanAlnumToZenIcon size={16} />, action: () => handleExecuteCommand('to-full-alnum'), disabled: !activeSelection },
        { id: 'to-half-kana', label: '全角カタカナ→半角カタカナ(J)', icon: <ZenKataToHanIcon size={16} />, action: () => handleExecuteCommand('to-half-kana'), disabled: !activeSelection },
        { id: 'to-full-kana', label: '半角カタカナ→全角カタカナ(K)', shortcut: 'Ctrl+F11', icon: <HanKataToZenIcon size={16} />, action: () => handleExecuteCommand('to-full-kana'), disabled: !activeSelection },
        { id: 'to-full-hira', label: '半角カタカナ→全角ひらがな(H)', shortcut: 'Ctrl+F12', icon: <HanKataToZenHiraIcon size={16} />, action: () => handleExecuteCommand('to-full-hira'), disabled: !activeSelection },
        { id: 'c-sep2', label: '', separator: true },
        { id: 'tab-to-space', label: 'TAB→空白(S)', shortcut: 'Ctrl+Alt+F5', icon: <TabToSpaceIcon size={16} />, action: () => handleExecuteCommand('tab-to-space'), disabled: !activeSelection },
        { id: 'space-to-tab', label: '空白→TAB(T)', shortcut: 'Shift+Ctrl+Alt+F5', icon: <SpaceToTabIcon size={16} />, action: () => handleExecuteCommand('space-to-tab'), disabled: !activeSelection },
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
            { id: 'cc-utf7', label: 'UTF-7に変換', action: () => handleConvertEncoding('UTF-7') },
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
        { id: 'find', label: '検索(F)...', shortcut: 'Ctrl+F', icon: <FindIcon size={16} />, action: () => openSearchDialog(false) },
        { id: 'find-next', label: '次を検索(N)', shortcut: 'F3', icon: <FindNextIcon size={16} />, action: () => handleFindNext() },
        { id: 'find-prev', label: '前を検索(P)', shortcut: 'Shift+F3', icon: <FindPrevIcon size={16} />, action: () => handleFindPrevious() },
        { id: 'replace', label: '置換(R)...', shortcut: 'Ctrl+R', icon: <ReplaceIcon size={16} />, action: () => openSearchDialog(true) },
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
        { id: 'grep', label: 'Grep(G)...', shortcut: 'Ctrl+G', icon: <GrepIcon size={16} />, action: () => openGrepDialog(false) },
        { id: 'grep-rep', label: 'Grep置換...', icon: <GrepReplaceIcon size={16} />, action: () => openGrepDialog(true) },
        { id: 'jump', label: '指定行へジャンプ(J)...', shortcut: 'Ctrl+J', icon: <JumpIcon size={16} />, action: () => setIsJumpOpen(true) },
        { id: 'outline', label: 'アウトライン解析(L)...', shortcut: 'F11', icon: <OutlineIcon size={16} />, action: () => setIsOutlineOpen(true) },
        { id: 'file-tree', label: 'ファイルツリー(E)', icon: <FileTreeIcon size={16} />, action: () => setIsTreeOpen((prev) => !prev) },
        { id: 'tag-jump', label: 'タグジャンプ(T)', shortcut: 'F12', icon: <TagJumpIcon size={16} />, action: handleTagJump },
        { id: 'tag-jump-back', label: 'タグジャンプバック(B)', shortcut: 'Shift+F12', icon: <TagJumpBackIcon size={16} />, action: handleTagJumpBack },
        { id: 'tag-file-create', label: 'タグファイルの作成...', icon: <TagCreateIcon size={16} />, action: handleCreateTagsFile },
        { id: 'direct-tag-jump', label: 'ダイレクトタグジャンプ', icon: <TagJumpIcon size={16} />, action: handleTagJump },
        { id: 'keyword-tag-jump', label: 'キーワードを指定してタグジャンプ...', icon: <FindIcon size={16} />, action: handleKeywordTagJump },
        { id: 'toggle-header', label: '同名のC/C++ヘッダー(ソース)を開く(C)', shortcut: 'Shift+Ctrl+C', icon: <HeaderSourceIcon size={16} />, action: handleToggleHeaderSource, disabled: !(/\.(c|cpp|cc|cxx|h|hpp|hxx|hh)$/i.test(currentDoc.title)) },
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
            setEditingTypeItem(baseActiveTypeSetting);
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
              action: () => handleExecuteCommand('wrap-none'),
            },
            {
              id: 'wrap-col',
              label: '指定桁で折り返す(S)',
              shortcut: 'Ctrl+Alt+S',
              icon: <WrapColIcon size={16} />,
              checked: activeTypeSetting.wrapConfig.wrapMode === 'column',
              action: () => handleExecuteCommand('wrap-col'),
            },
            {
              id: 'wrap-right',
              label: '右端で折り返す(W)',
              shortcut: 'Ctrl+Alt+W',
              icon: <WrapRightIcon size={16} />,
              checked: activeTypeSetting.wrapConfig.wrapMode === 'window',
              action: () => handleExecuteCommand('wrap-right'),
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
          action: () => handleExecuteCommand('wrap-column-count'),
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
              action: () => handleSetInputLineEnding('CRLF'),
            },
            {
              id: 'line-ending-lf',
              label: '入力改行コード指定(LF)',
              icon: <LfIcon size={16} />,
              checked: currentDoc.lineEnding === 'LF',
              action: () => handleSetInputLineEnding('LF'),
            },
            {
              id: 'line-ending-cr',
              label: '入力改行コード指定(CR)',
              icon: <CrIcon size={16} />,
              checked: currentDoc.lineEnding === 'CR',
              action: () => handleSetInputLineEnding('CR'),
            },
            {
              id: 'line-ending-nel',
              label: '入力改行コード指定(NEL)',
              checked: currentDoc.lineEnding === 'NEL',
              action: () => handleSetInputLineEnding('NEL'),
            },
            {
              id: 'line-ending-ps',
              label: '入力改行コード指定(PS)',
              checked: currentDoc.lineEnding === 'PS',
              action: () => handleSetInputLineEnding('PS'),
            },
            {
              id: 'line-ending-ls',
              label: '入力改行コード指定(LS)',
              checked: currentDoc.lineEnding === 'LS',
              action: () => handleSetInputLineEnding('LS'),
            },
          ],
        },
      ],
    },
    {
      title: 'ウィンドウ',
      accessKey: 'W',
      items: buildWindowMenuItems({
        splitMode,
        tabs,
        activeTabId,
        isOutputOpen,
        onToggleSplitHorizontal: () => setSplitMode((prev) => (prev === 'horizontal' ? 'none' : 'horizontal')),
        onToggleSplitVertical: () => setSplitMode((prev) => (prev === 'vertical' ? 'none' : 'vertical')),
        onToggleSplitQuad: () => setSplitMode((prev) => (prev === 'quad' ? 'none' : 'quad')),
        onTileHorizontal: () => {
          setSplitMode('horizontal');
          showStatusNotification('上下分割表示に切り替えました（単一ウィンドウSPA代替）。');
        },
        onTileVertical: () => {
          setSplitMode('vertical');
          showStatusNotification('左右分割表示に切り替えました（単一ウィンドウSPA代替）。');
        },
        onCloseActive: () => handleCloseTab(activeTabId),
        onCloseAll: () => { void handleCloseAllTabs(); },
        onCloseOthers: () => { void handleCloseOtherTabs(activeTabId); },
        onCloseLeft: () => { void handleCloseLeftTabs(activeTabId); },
        onCloseRight: () => { void handleCloseRightTabs(activeTabId); },
        onNextTab: () => {
          const idx = tabs.findIndex((t) => t.id === activeTabId);
          const next = tabs[(idx + 1) % tabs.length];
          setActiveTabId(next.id);
          setActiveTypeId(next.typeSettingId || detectTypeFromFilename(next.title, next.buffer.getText()));
        },
        onPrevTab: () => {
          const idx = tabs.findIndex((t) => t.id === activeTabId);
          const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
          setActiveTabId(prev.id);
          setActiveTypeId(prev.typeSettingId || detectTypeFromFilename(prev.title, prev.buffer.getText()));
        },
        onSelectTab: (tabId) => {
          const target = tabs.find((t) => t.id === tabId);
          if (!target) return;
          setActiveTabId(target.id);
          setActiveTypeId(target.typeSettingId || detectTypeFromFilename(target.title, target.buffer.getText()));
        },
        onOpenWindowListDropdown: () => handleExecuteCommand('win-list'),
        onOpenWindowListDialog: () => setIsWindowListOpen(true),
        onTabCommand: (cmd) => handleExecuteCommand(cmd),
        onRedraw: () => handleExecuteCommand('redraw'),
        onToggleOutput: () => setIsOutputOpen((prev) => !prev),
      }),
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

  // C44: DiffDialog 用タブ一覧をメモ化し、buffer を遅延読み出しして無関係な再描画による差分結果消失を防ぐ
  const diffOtherTabsSig = tabs
    .filter((t) => t.id !== activeTabId)
    .map((t) => `${t.id}\u0000${t.title}`)
    .join('\u0001');
  const diffOtherTabs = useMemo(
    () =>
      tabs
        .filter((t) => t.id !== activeTabId)
        .map((t) => ({ id: t.id, title: t.title, buffer: t.buffer })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [diffOtherTabsSig]
  );

  // タブバー・ファイルツリー表示用の軽量タブ一覧 (カーソル移動のみで再生成しないようメモ化)
  const tabSummaryKey = tabs
    .map((t) => `${t.id}\u0000${t.title}\u0000${t.isModified ? 1 : 0}\u0000${normalizeGroupId(t.groupId)}`)
    .join('\u0001');
  const tabBarItems = useMemo(
    () =>
      tabSummaryKey
        .split('\u0001')
        .filter(Boolean)
        .map((entry) => {
          const [id, title, mod, gid] = entry.split('\u0000');
          return { id, title, isModified: mod === '1', groupId: normalizeGroupId(Number(gid)) };
        }),
    [tabSummaryKey]
  );

  // 共通設定のメインメニューカスタマイズ / .mnu インポート / アイコン表示・アクセスキー括弧表示設定を反映
  const showMenuIcons = commonSettings.window.menuIcon !== false;
  const showMenuParens = commonSettings.mainMenu.showAccessKeyInParens !== false;
  const extractMenuKey = (lbl: string) => {
    const m = lbl.match(/\(([A-Za-z0-9])\)/);
    return m ? m[1].toUpperCase() : undefined;
  };
  const formatMenuLabel = (lbl: string) =>
    showMenuParens ? lbl : lbl.replace(/\([A-Za-z0-9]\)/, '');
  const applyMenuVisualPrefs = (items: MenuAction[]): MenuAction[] =>
    items.map((it) => ({
      ...it,
      accessKey: it.accessKey ?? extractMenuKey(it.label),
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

  // P26: メニュー構造（ラベル・無効・チェック状態）が変わらない間は同一参照を MenuBar へ渡し、
  // 毎打鍵・毎カーソル移動でのグローバル keydown リスナー着脱とメニュー再構築を抑止する。
  // 実行時はトランポリン経由で「最新レンダーのアクション」を呼ぶため古いクロージャを実行しない。
  const latestMenuActionsRef = useRef<Map<string, () => void>>(new Map());
  const menuSigParts: string[] = [];
  const latestMenuActions = new Map<string, () => void>();
  const collectMenuSig = (items: MenuAction[], prefix: string) => {
    items.forEach((it, i) => {
      const key = `${prefix}.${i}`;
      menuSigParts.push(
        `${key}|${it.id}|${it.label}|${it.shortcut ?? ''}|${it.disabled ? 1 : 0}|${
          it.checked === undefined ? '-' : it.checked ? 1 : 0
        }|${it.separator ? 1 : 0}|${it.action ? 1 : 0}`
      );
      if (it.action) latestMenuActions.set(key, it.action);
      if (it.children) collectMenuSig(it.children, key);
    });
  };
  effectiveMenuGroups.forEach((g, gi) => {
    menuSigParts.push(`G${gi}|${g.title}|${g.accessKey}`);
    collectMenuSig(g.items, `g${gi}`);
  });
  const menuSignature = menuSigParts.join('\u0001');
  useEffect(() => {
    latestMenuActionsRef.current = latestMenuActions;
  });
  const stableMenuGroups = useMemo<MenuGroup[]>(() => {
    const wrap = (items: MenuAction[], prefix: string): MenuAction[] =>
      items.map((it, i) => {
        const key = `${prefix}.${i}`;
        return {
          ...it,
          action: it.action ? () => latestMenuActionsRef.current.get(key)?.() : undefined,
          children: it.children ? wrap(it.children, key) : undefined,
        };
      });
    return effectiveMenuGroups.map((g, gi) => ({ ...g, items: wrap(g.items, `g${gi}`) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuSignature]);

  const effectiveFnKeyShow =
    commonSettings.functionKey?.showFunctionKey !== false &&
    commonSettings.window.showFunctionKey !== false;
  const effectiveFnKeyPos =
    commonSettings.functionKey?.position || commonSettings.window.fnKeyPosition || 'bottom';

  // 該当行マーク (検索に一致した全行にブックマークを設定) - P28: ループ前に 1 回のみ正規表現コンパイル・ReDoS 検証・単語単位対応
  const handleMarkAll = (options: SearchOptions) => {
    if (!options.query) return;
    const regexRes = SearchEngine.buildRegexWithError(options, '');
    if (!regexRes.regex) {
      if (regexRes.error) alert(regexRes.error);
      return;
    }
    const lineCount = currentDoc.buffer.getLineCount();
    let markCount = 0;
    for (let i = 0; i < lineCount; i++) {
      const lineText = currentDoc.buffer.getLine(i);
      regexRes.regex.lastIndex = 0;
      if (regexRes.regex.test(lineText)) {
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
    <div
      data-theme={commonSettings.window.darkMode ? 'dark' : 'light'}
      style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', overflow: 'hidden' }}
    >
      {/* ウィンドウ タイトルバー (Windows サクラエディタ完全再現) */}
      <TitleBar
        title={`${currentDoc.title}${currentDoc.isReadOnly ? ' (ビューモード)' : ''}`}
        isModified={currentDoc.isModified}
        formattedTitle={formattedWindowTitle}
      />

      {/* メニューバー (真正 Win32 アイコン・カスタム .mnu 対応) */}
      <MenuBar groups={stableMenuGroups} />

      {/* ツールバー (真正 Win32 アイコン付き) */}
      {commonSettings.toolbar.showToolbar && (
        <ToolBar
          onNew={handleNew}
          onNewWithType={handleNewWithType}
          onOpen={handleOpen}
          onSave={() => handleSave(false)}
          onSaveAs={() => handleSave(true)}
          onPrint={triggerPrint}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onCut={handleCut}
          onCopy={handleCopy}
          onPaste={handlePaste}
          onFind={() => openSearchDialog(false)}
          onFindNext={() => handleFindNext()}
          onFindPrev={() => handleFindPrevious()}
          onReplace={() => openSearchDialog(true)}
          onGrep={() => openGrepDialog(false)}
          onOutline={() => setIsOutlineOpen(true)}
          onBookmarkToggle={() => handleExecuteCommand('bm-toggle')}
          onBookmarkPrev={() => handleExecuteCommand('bm-prev')}
          onBookmarkNext={() => handleExecuteCommand('bm-next')}
          onBookmarkClear={() => handleExecuteCommand('bm-clear')}
          onTypeList={() => setIsTypeListOpen(true)}
          onTypeSettings={() => {
            setEditingTypeItem(baseActiveTypeSetting);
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
          canCut={!currentDoc.isReadOnly && (!!activeSelection || commonSettings.edit.copyLineWhenNoSelection !== false)}
          canCopy={true}
          flatButtons={commonSettings.toolbar.flatButtons}
          showTooltips={commonSettings.toolbar.showTooltips}
          customItems={commonSettings.toolbar.items}
          onExecuteCommand={handleExecuteCommand}
          showSearchBox={isSearchBoxOpen}
          searchBoxQuery={incSearchQuery}
          onSearchBoxQueryChange={handleIncSearchChange}
          onSearchBoxNext={handleIncSearchNext}
          onSearchBoxPrev={handleIncSearchPrev}
          onSearchBoxClose={() => {
            setIsSearchBoxOpen(false);
            restoreEditorFocus();
          }}
        />
      )}

      {/* ファンクションキーバー (上部配置の場合) */}
      {effectiveFnKeyShow && effectiveFnKeyPos === 'top' && (
        <FunctionKeyBar
          onExecuteCommand={handleExecuteCommand}
          keyBindings={commonSettings.keyBindings}
          multiKeyBindings={commonSettings.multiKeyBindings}
          unboundKeys={commonSettings.unboundKeys}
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
            // S16: 右クリック対象タブ id を直接保存（setActiveTabId の非同期更新による旧アクティブタブ誤保存を防止）
            const targetDoc = tabs.find((t) => t.id === id);
            setActiveTabId(id);
            if (targetDoc) {
              void saveDocWithUnifiedRouting(targetDoc);
            }
          }}
          onNewTab={handleNew}
          showCloseButton={commonSettings.tabbar.showCloseButton}
          closeButtonMode={commonSettings.tabbar.closeButtonMode}
          sortTabs={commonSettings.tabbar.sortTabs}
          showModifiedMarker={commonSettings.tabbar.showModifiedMarker}
          equalWidth={commonSettings.tabbar.equalWidth}
          multiLine={commonSettings.tabbar.multiLine}
          mouseWheelSwitch={commonSettings.tabbar.mouseWheelSwitch}
          fontName={commonSettings.tabbar.fontName}
          showIcon={commonSettings.tabbar.showIcon}
          customContextMenu={commonSettings.custMenu.menus[2]}
          onExecuteCommand={handleExecuteCommand}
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
          onJumpToLine={(line) => setActivePaneState({ cursor: { line: line - 1, column: 0 }, selection: null })}
        />

        {/* エディタ分割コンテナ */}
        <div
          ref={splitContainerRef}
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
              <div style={{ flex: splitRatioY, display: 'flex', flexDirection: 'row', overflow: 'hidden', minHeight: 0 }}>
                <div style={{ flex: splitRatioX, position: 'relative', overflow: 'hidden', minWidth: 0 }}>
                  <EditorView
                    key={`${currentDoc.id}-quad-1`}
                    isActivePane={effectivePane === 1}
                    buffer={currentDoc.buffer}
                    settings={activeTypeSetting}
                    cursor={currentDoc.cursor}
                    selection={currentDoc.selection}
                    diffMarks={currentDoc.diffMarks}
                    readOnly={!!currentDoc.isReadOnly}
                    onPaneFocus={() => setActivePaneIndex(1)}
                    cursorShape={commonSettings.general.cursorShape}
                    rulerTextGap={commonSettings.window.rulerTextGap}
                    lineNumTextGap={commonSettings.window.lineNumTextGap}
                    stopWordEnd={commonSettings.general.stopWordEnd}
                    noCursorMoveOnActivate={commonSettings.general.noCursorMoveOnActivate}
                    stopParagraphEnd={commonSettings.general.stopParagraphEnd}
                    wordWrapByPunctuation={commonSettings.general.wordWrapByPunctuation}
                    enableBoxSelect={commonSettings.edit.enableBoxSelect}
                    enableDragAndDrop={commonSettings.edit.enableDragAndDrop}
                    dropCopyWithoutCtrl={commonSettings.edit.dropCopyWithoutCtrl}
                    onViewMetricsChange={handleActiveViewMetricsChange}
                    macroScrollRequest={macroScrollRequest}
                    useCompletion={commonSettings.helper.useCompletion}
                    compFromCurrentDoc={commonSettings.helper.compFromCurrentDoc}
                    compFromKeyword={commonSettings.helper.compFromKeyword}
                    onCursorChange={(pos, vCol, charCode, vLine) => {
                      updateCurrentDoc((d) => (d.cursor.line === pos.line && d.cursor.column === pos.column ? d : { ...d, cursor: pos }));
                      setVisualCol(vCol);
                      setVisualLineNum(vLine ?? pos.line);
                      setCurrentCharCode(charCode);
                    }}
                    onSelectionChange={(sel) => updateCurrentDoc((d) => (d.selection === sel || (!d.selection && !sel) ? d : { ...d, selection: sel }))}
                    onBeforeChange={pushUndoState}
                    onContentChange={() => {
                      updateCurrentDoc((d) => ({ ...d, isModified: true }));
                    }}
                    onUndo={handleUndo}
                    onRedo={handleRedo}
                    inputBridgeRef={inputBridgeRef}
                    bookmarkManager={currentDoc.bookmarkManager}
                    searchHighlight={searchHighlight}
                    sharedSyntaxRule={sharedSyntaxRule}
                    sharedSyntaxTracker={sharedSyntaxTracker}
                    enableUnselectedLineCopy={commonSettings.edit.copyLineWhenNoSelection !== false}
                    preservePastedLineEndings={!commonSettings.edit.convertEolOnPaste}
                  addCrlfOnWrapCopy={Boolean(commonSettings.edit.addCrlfOnWrapCopy)}
                  unselectAfterCopy={Boolean(commonSettings.edit.unselectAfterCopy)}
                  enableLineModePaste={commonSettings.edit.enableLineModePaste !== false}
                  clickableUrl={commonSettings.edit.clickableUrl !== false}
                  overWriteBoxDelete={Boolean(commonSettings.edit.overWriteBoxDelete)}
                  compDecideKeys={{
                    enter: commonSettings.helper.compDecideEnter !== false,
                    tab: Boolean(commonSettings.helper.compDecideTab),
                    right: commonSettings.helper.compDecideRight !== false,
                  }}
                    onClearSearchHighlight={() => setSearchHighlight(null)}
                    onOpenSearch={() => openSearchDialog(false)}
                    onOpenReplace={() => openSearchDialog(true)}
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
                    customMultiKeyBindings={commonSettings.multiKeyBindings}
                    customUnboundKeys={commonSettings.unboundKeys}
                    syncedScrollTop={commonSettings.window.syncSplitVScroll ? paneScrolls.topRowV : undefined}
                    syncedScrollLeft={commonSettings.window.syncSplitHScroll ? paneScrolls.leftColH : undefined}
                    onScrollViewport={(top, left) =>
                      setPaneScrolls((p) =>
                        p.topRowV === top && p.leftColH === left ? p : { ...p, topRowV: top, leftColH: left }
                      )
                    }
                  />
                </div>
                <div style={{ backgroundColor: '#808080', width: '4px', cursor: 'col-resize', zIndex: 5 }} onMouseDown={startSplitDrag('x')} onDoubleClick={() => setSplitRatioX(0.5)} title="ドラッグで分割比率を変更（ダブルクリックで均等）" />
                <div style={{ flex: 1 - splitRatioX, position: 'relative', overflow: 'hidden', minWidth: 0 }}>
                  <EditorView
                    key={`${currentDoc.id}-quad-2`}
                    isActivePane={effectivePane === 2}
                    buffer={currentDoc.buffer}
                    settings={activeTypeSetting}
                    cursor={cursor2}
                    selection={selection2}
                    diffMarks={currentDoc.diffMarks}
                    readOnly={!!currentDoc.isReadOnly}
                    onPaneFocus={() => setActivePaneIndex(2)}
                    cursorShape={commonSettings.general.cursorShape}
                    rulerTextGap={commonSettings.window.rulerTextGap}
                    lineNumTextGap={commonSettings.window.lineNumTextGap}
                    stopWordEnd={commonSettings.general.stopWordEnd}
                    noCursorMoveOnActivate={commonSettings.general.noCursorMoveOnActivate}
                    stopParagraphEnd={commonSettings.general.stopParagraphEnd}
                    wordWrapByPunctuation={commonSettings.general.wordWrapByPunctuation}
                    enableBoxSelect={commonSettings.edit.enableBoxSelect}
                    enableDragAndDrop={commonSettings.edit.enableDragAndDrop}
                    dropCopyWithoutCtrl={commonSettings.edit.dropCopyWithoutCtrl}
                    onViewMetricsChange={handleActiveViewMetricsChange}
                    macroScrollRequest={macroScrollRequest}
                    useCompletion={commonSettings.helper.useCompletion}
                    compFromCurrentDoc={commonSettings.helper.compFromCurrentDoc}
                    compFromKeyword={commonSettings.helper.compFromKeyword}
                    onCursorChange={(pos, vCol, charCode, vLine) => {
                      setCursor2((prev) => (prev.line === pos.line && prev.column === pos.column ? prev : pos));
                      setVisualCol(vCol);
                      setVisualLineNum(vLine ?? pos.line);
                      setCurrentCharCode(charCode);
                    }}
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
                    sharedSyntaxRule={sharedSyntaxRule}
                    sharedSyntaxTracker={sharedSyntaxTracker}
                    enableUnselectedLineCopy={commonSettings.edit.copyLineWhenNoSelection !== false}
                    preservePastedLineEndings={!commonSettings.edit.convertEolOnPaste}
                  addCrlfOnWrapCopy={Boolean(commonSettings.edit.addCrlfOnWrapCopy)}
                  unselectAfterCopy={Boolean(commonSettings.edit.unselectAfterCopy)}
                  enableLineModePaste={commonSettings.edit.enableLineModePaste !== false}
                  clickableUrl={commonSettings.edit.clickableUrl !== false}
                  overWriteBoxDelete={Boolean(commonSettings.edit.overWriteBoxDelete)}
                  compDecideKeys={{
                    enter: commonSettings.helper.compDecideEnter !== false,
                    tab: Boolean(commonSettings.helper.compDecideTab),
                    right: commonSettings.helper.compDecideRight !== false,
                  }}
                    onClearSearchHighlight={() => setSearchHighlight(null)}
                    onOpenSearch={() => openSearchDialog(false)}
                    onOpenReplace={() => openSearchDialog(true)}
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
                    customMultiKeyBindings={commonSettings.multiKeyBindings}
                    customUnboundKeys={commonSettings.unboundKeys}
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
              <div style={{ backgroundColor: '#808080', height: '4px', cursor: 'row-resize', zIndex: 5 }} onMouseDown={startSplitDrag('y')} onDoubleClick={() => setSplitRatioY(0.5)} title="ドラッグで分割比率を変更（ダブルクリックで均等）" />

              {/* 下段 (Pane 3 & Pane 4) */}
              <div style={{ flex: 1 - splitRatioY, display: 'flex', flexDirection: 'row', overflow: 'hidden', minHeight: 0 }}>
                <div style={{ flex: splitRatioX, position: 'relative', overflow: 'hidden', minWidth: 0 }}>
                  <EditorView
                    key={`${currentDoc.id}-quad-3`}
                    isActivePane={effectivePane === 3}
                    buffer={currentDoc.buffer}
                    settings={activeTypeSetting}
                    cursor={cursor3}
                    selection={selection3}
                    diffMarks={currentDoc.diffMarks}
                    readOnly={!!currentDoc.isReadOnly}
                    onPaneFocus={() => setActivePaneIndex(3)}
                    cursorShape={commonSettings.general.cursorShape}
                    rulerTextGap={commonSettings.window.rulerTextGap}
                    lineNumTextGap={commonSettings.window.lineNumTextGap}
                    stopWordEnd={commonSettings.general.stopWordEnd}
                    noCursorMoveOnActivate={commonSettings.general.noCursorMoveOnActivate}
                    stopParagraphEnd={commonSettings.general.stopParagraphEnd}
                    wordWrapByPunctuation={commonSettings.general.wordWrapByPunctuation}
                    enableBoxSelect={commonSettings.edit.enableBoxSelect}
                    enableDragAndDrop={commonSettings.edit.enableDragAndDrop}
                    dropCopyWithoutCtrl={commonSettings.edit.dropCopyWithoutCtrl}
                    onViewMetricsChange={handleActiveViewMetricsChange}
                    macroScrollRequest={macroScrollRequest}
                    useCompletion={commonSettings.helper.useCompletion}
                    compFromCurrentDoc={commonSettings.helper.compFromCurrentDoc}
                    compFromKeyword={commonSettings.helper.compFromKeyword}
                    onCursorChange={(pos, vCol, charCode, vLine) => {
                      setCursor3((prev) => (prev.line === pos.line && prev.column === pos.column ? prev : pos));
                      setVisualCol(vCol);
                      setVisualLineNum(vLine ?? pos.line);
                      setCurrentCharCode(charCode);
                    }}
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
                    sharedSyntaxRule={sharedSyntaxRule}
                    sharedSyntaxTracker={sharedSyntaxTracker}
                    enableUnselectedLineCopy={commonSettings.edit.copyLineWhenNoSelection !== false}
                    preservePastedLineEndings={!commonSettings.edit.convertEolOnPaste}
                  addCrlfOnWrapCopy={Boolean(commonSettings.edit.addCrlfOnWrapCopy)}
                  unselectAfterCopy={Boolean(commonSettings.edit.unselectAfterCopy)}
                  enableLineModePaste={commonSettings.edit.enableLineModePaste !== false}
                  clickableUrl={commonSettings.edit.clickableUrl !== false}
                  overWriteBoxDelete={Boolean(commonSettings.edit.overWriteBoxDelete)}
                  compDecideKeys={{
                    enter: commonSettings.helper.compDecideEnter !== false,
                    tab: Boolean(commonSettings.helper.compDecideTab),
                    right: commonSettings.helper.compDecideRight !== false,
                  }}
                    onClearSearchHighlight={() => setSearchHighlight(null)}
                    onOpenSearch={() => openSearchDialog(false)}
                    onOpenReplace={() => openSearchDialog(true)}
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
                    customMultiKeyBindings={commonSettings.multiKeyBindings}
                    customUnboundKeys={commonSettings.unboundKeys}
                    syncedScrollTop={commonSettings.window.syncSplitVScroll ? paneScrolls.bottomRowV : undefined}
                    syncedScrollLeft={commonSettings.window.syncSplitHScroll ? paneScrolls.leftColH : undefined}
                    onScrollViewport={(top, left) =>
                      setPaneScrolls((p) =>
                        p.bottomRowV === top && p.leftColH === left ? p : { ...p, bottomRowV: top, leftColH: left }
                      )
                    }
                  />
                </div>
                <div style={{ backgroundColor: '#808080', width: '4px', cursor: 'col-resize', zIndex: 5 }} onMouseDown={startSplitDrag('x')} onDoubleClick={() => setSplitRatioX(0.5)} title="ドラッグで分割比率を変更（ダブルクリックで均等）" />
                <div style={{ flex: 1 - splitRatioX, position: 'relative', overflow: 'hidden', minWidth: 0 }}>
                  <EditorView
                    key={`${currentDoc.id}-quad-4`}
                    isActivePane={effectivePane === 4}
                    buffer={currentDoc.buffer}
                    settings={activeTypeSetting}
                    cursor={cursor4}
                    selection={selection4}
                    diffMarks={currentDoc.diffMarks}
                    readOnly={!!currentDoc.isReadOnly}
                    onPaneFocus={() => setActivePaneIndex(4)}
                    cursorShape={commonSettings.general.cursorShape}
                    rulerTextGap={commonSettings.window.rulerTextGap}
                    lineNumTextGap={commonSettings.window.lineNumTextGap}
                    stopWordEnd={commonSettings.general.stopWordEnd}
                    noCursorMoveOnActivate={commonSettings.general.noCursorMoveOnActivate}
                    stopParagraphEnd={commonSettings.general.stopParagraphEnd}
                    wordWrapByPunctuation={commonSettings.general.wordWrapByPunctuation}
                    enableBoxSelect={commonSettings.edit.enableBoxSelect}
                    enableDragAndDrop={commonSettings.edit.enableDragAndDrop}
                    dropCopyWithoutCtrl={commonSettings.edit.dropCopyWithoutCtrl}
                    onViewMetricsChange={handleActiveViewMetricsChange}
                    macroScrollRequest={macroScrollRequest}
                    useCompletion={commonSettings.helper.useCompletion}
                    compFromCurrentDoc={commonSettings.helper.compFromCurrentDoc}
                    compFromKeyword={commonSettings.helper.compFromKeyword}
                    onCursorChange={(pos, vCol, charCode, vLine) => {
                      setCursor4((prev) => (prev.line === pos.line && prev.column === pos.column ? prev : pos));
                      setVisualCol(vCol);
                      setVisualLineNum(vLine ?? pos.line);
                      setCurrentCharCode(charCode);
                    }}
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
                    sharedSyntaxRule={sharedSyntaxRule}
                    sharedSyntaxTracker={sharedSyntaxTracker}
                    enableUnselectedLineCopy={commonSettings.edit.copyLineWhenNoSelection !== false}
                    preservePastedLineEndings={!commonSettings.edit.convertEolOnPaste}
                  addCrlfOnWrapCopy={Boolean(commonSettings.edit.addCrlfOnWrapCopy)}
                  unselectAfterCopy={Boolean(commonSettings.edit.unselectAfterCopy)}
                  enableLineModePaste={commonSettings.edit.enableLineModePaste !== false}
                  clickableUrl={commonSettings.edit.clickableUrl !== false}
                  overWriteBoxDelete={Boolean(commonSettings.edit.overWriteBoxDelete)}
                  compDecideKeys={{
                    enter: commonSettings.helper.compDecideEnter !== false,
                    tab: Boolean(commonSettings.helper.compDecideTab),
                    right: commonSettings.helper.compDecideRight !== false,
                  }}
                    onClearSearchHighlight={() => setSearchHighlight(null)}
                    onOpenSearch={() => openSearchDialog(false)}
                    onOpenReplace={() => openSearchDialog(true)}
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
                    customMultiKeyBindings={commonSettings.multiKeyBindings}
                    customUnboundKeys={commonSettings.unboundKeys}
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
              <div style={{ flex: splitMode === 'vertical' ? splitRatioX : splitMode === 'horizontal' ? splitRatioY : 1, display: 'flex', flexDirection: 'row', overflow: 'hidden', minWidth: 0, minHeight: 0 }}>
                <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
                  <EditorView
                    key={currentDoc.id}
                    isActivePane={effectivePane === 1}
                    buffer={currentDoc.buffer}
                    settings={activeTypeSetting}
                    cursor={currentDoc.cursor}
                    selection={currentDoc.selection}
                    diffMarks={currentDoc.diffMarks}
                    readOnly={!!currentDoc.isReadOnly}
                    onPaneFocus={() => setActivePaneIndex(1)}
                    cursorShape={commonSettings.general.cursorShape}
                    rulerTextGap={commonSettings.window.rulerTextGap}
                    lineNumTextGap={commonSettings.window.lineNumTextGap}
                    stopWordEnd={commonSettings.general.stopWordEnd}
                    noCursorMoveOnActivate={commonSettings.general.noCursorMoveOnActivate}
                    stopParagraphEnd={commonSettings.general.stopParagraphEnd}
                    wordWrapByPunctuation={commonSettings.general.wordWrapByPunctuation}
                    enableBoxSelect={commonSettings.edit.enableBoxSelect}
                    enableDragAndDrop={commonSettings.edit.enableDragAndDrop}
                    dropCopyWithoutCtrl={commonSettings.edit.dropCopyWithoutCtrl}
                    onViewMetricsChange={handleActiveViewMetricsChange}
                    macroScrollRequest={macroScrollRequest}
                    useCompletion={commonSettings.helper.useCompletion}
                    compFromCurrentDoc={commonSettings.helper.compFromCurrentDoc}
                    compFromKeyword={commonSettings.helper.compFromKeyword}
                  onCursorChange={(pos, vCol, charCode, vLine) => {
                    updateCurrentDoc((d) => (d.cursor.line === pos.line && d.cursor.column === pos.column ? d : { ...d, cursor: pos }));
                    setVisualCol(vCol);
                      setVisualLineNum(vLine ?? pos.line);
                    setCurrentCharCode(charCode);
                  }}
                  onSelectionChange={(sel) => updateCurrentDoc((d) => (d.selection === sel || (!d.selection && !sel) ? d : { ...d, selection: sel }))}
                  onBeforeChange={pushUndoState}
                  onContentChange={() => {
                    updateCurrentDoc((d) => ({ ...d, isModified: true }));
                  }}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  inputBridgeRef={inputBridgeRef}
                  bookmarkManager={currentDoc.bookmarkManager}
                  searchHighlight={searchHighlight}
                  sharedSyntaxRule={sharedSyntaxRule}
                  sharedSyntaxTracker={sharedSyntaxTracker}
                  enableUnselectedLineCopy={commonSettings.edit.copyLineWhenNoSelection !== false}
                  preservePastedLineEndings={!commonSettings.edit.convertEolOnPaste}
                  addCrlfOnWrapCopy={Boolean(commonSettings.edit.addCrlfOnWrapCopy)}
                  unselectAfterCopy={Boolean(commonSettings.edit.unselectAfterCopy)}
                  enableLineModePaste={commonSettings.edit.enableLineModePaste !== false}
                  clickableUrl={commonSettings.edit.clickableUrl !== false}
                  overWriteBoxDelete={Boolean(commonSettings.edit.overWriteBoxDelete)}
                  compDecideKeys={{
                    enter: commonSettings.helper.compDecideEnter !== false,
                    tab: Boolean(commonSettings.helper.compDecideTab),
                    right: commonSettings.helper.compDecideRight !== false,
                  }}
                  onClearSearchHighlight={() => setSearchHighlight(null)}
                  onOpenSearch={() => openSearchDialog(false)}
                  onOpenReplace={() => openSearchDialog(true)}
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
                    customMultiKeyBindings={commonSettings.multiKeyBindings}
                    customUnboundKeys={commonSettings.unboundKeys}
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
                    onMouseDown={startSplitDrag(splitMode === 'vertical' ? 'x' : 'y')}
                    onDoubleClick={() => (splitMode === 'vertical' ? setSplitRatioX(0.5) : setSplitRatioY(0.5))}
                    title="ドラッグで分割比率を変更（ダブルクリックで均等）"
                    style={{
                      backgroundColor: '#808080',
                      width: splitMode === 'vertical' ? '4px' : '100%',
                      height: splitMode === 'horizontal' ? '4px' : '100%',
                      cursor: splitMode === 'vertical' ? 'col-resize' : 'row-resize',
                      zIndex: 5,
                    }}
                  />
                  <div style={{ flex: splitMode === 'vertical' ? 1 - splitRatioX : 1 - splitRatioY, position: 'relative', overflow: 'hidden', minWidth: 0, minHeight: 0 }}>
                    <EditorView
                      key={`${currentDoc.id}-split-pane`}
                      isActivePane={effectivePane === 2}
                      buffer={currentDoc.buffer}
                      settings={activeTypeSetting}
                      cursor={cursor2}
                      selection={selection2}
                      diffMarks={currentDoc.diffMarks}
                      readOnly={!!currentDoc.isReadOnly}
                      onPaneFocus={() => setActivePaneIndex(2)}
                      cursorShape={commonSettings.general.cursorShape}
                      rulerTextGap={commonSettings.window.rulerTextGap}
                      lineNumTextGap={commonSettings.window.lineNumTextGap}
                      stopWordEnd={commonSettings.general.stopWordEnd}
                      noCursorMoveOnActivate={commonSettings.general.noCursorMoveOnActivate}
                      stopParagraphEnd={commonSettings.general.stopParagraphEnd}
                      wordWrapByPunctuation={commonSettings.general.wordWrapByPunctuation}
                      enableBoxSelect={commonSettings.edit.enableBoxSelect}
                    enableDragAndDrop={commonSettings.edit.enableDragAndDrop}
                    dropCopyWithoutCtrl={commonSettings.edit.dropCopyWithoutCtrl}
                    onViewMetricsChange={handleActiveViewMetricsChange}
                    macroScrollRequest={macroScrollRequest}
                      useCompletion={commonSettings.helper.useCompletion}
                      compFromCurrentDoc={commonSettings.helper.compFromCurrentDoc}
                      compFromKeyword={commonSettings.helper.compFromKeyword}
                      onCursorChange={(pos, vCol, charCode, vLine) => {
                        setCursor2((prev) => (prev.line === pos.line && prev.column === pos.column ? prev : pos));
                        setVisualCol(vCol);
                      setVisualLineNum(vLine ?? pos.line);
                        setCurrentCharCode(charCode);
                      }}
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
                      sharedSyntaxRule={sharedSyntaxRule}
                      sharedSyntaxTracker={sharedSyntaxTracker}
                      enableUnselectedLineCopy={commonSettings.edit.copyLineWhenNoSelection !== false}
                      preservePastedLineEndings={!commonSettings.edit.convertEolOnPaste}
                  addCrlfOnWrapCopy={Boolean(commonSettings.edit.addCrlfOnWrapCopy)}
                  unselectAfterCopy={Boolean(commonSettings.edit.unselectAfterCopy)}
                  enableLineModePaste={commonSettings.edit.enableLineModePaste !== false}
                  clickableUrl={commonSettings.edit.clickableUrl !== false}
                  overWriteBoxDelete={Boolean(commonSettings.edit.overWriteBoxDelete)}
                  compDecideKeys={{
                    enter: commonSettings.helper.compDecideEnter !== false,
                    tab: Boolean(commonSettings.helper.compDecideTab),
                    right: commonSettings.helper.compDecideRight !== false,
                  }}
                      onClearSearchHighlight={() => setSearchHighlight(null)}
                      onOpenSearch={() => openSearchDialog(false)}
                      onOpenReplace={() => openSearchDialog(true)}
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
                    customMultiKeyBindings={commonSettings.multiKeyBindings}
                    customUnboundKeys={commonSettings.unboundKeys}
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
            // S16: 右クリック対象タブ id を直接保存（setActiveTabId の非同期更新による旧アクティブタブ誤保存を防止）
            const targetDoc = tabs.find((t) => t.id === id);
            setActiveTabId(id);
            if (targetDoc) {
              void saveDocWithUnifiedRouting(targetDoc);
            }
          }}
          onNewTab={handleNew}
          showCloseButton={commonSettings.tabbar.showCloseButton}
          closeButtonMode={commonSettings.tabbar.closeButtonMode}
          sortTabs={commonSettings.tabbar.sortTabs}
          showModifiedMarker={commonSettings.tabbar.showModifiedMarker}
          equalWidth={commonSettings.tabbar.equalWidth}
          multiLine={commonSettings.tabbar.multiLine}
          mouseWheelSwitch={commonSettings.tabbar.mouseWheelSwitch}
          fontName={commonSettings.tabbar.fontName}
          showIcon={commonSettings.tabbar.showIcon}
          customContextMenu={commonSettings.custMenu.menus[2]}
          onExecuteCommand={handleExecuteCommand}
          position="bottom"
        />
      )}

      {/* §5.1.3: キーワードヘルプ自動表示ツールチップ */}
      {activeKeywordHelp && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            right: '16px',
            bottom: '34px',
            maxWidth: '460px',
            backgroundColor: '#ffffe1',
            color: '#000000',
            border: '1px solid #000000',
            boxShadow: '2px 2px 6px rgba(0,0,0,0.22)',
            padding: '5px 8px',
            fontSize: '12px',
            lineHeight: 1.4,
            fontFamily: 'var(--sakura-ui-font)',
            zIndex: 9000,
            pointerEvents: 'none',
            whiteSpace: 'pre-wrap',
          }}
        >
          <div style={{ fontWeight: 'bold', borderBottom: '1px solid #d4d0c8', marginBottom: '2px', paddingBottom: '1px' }}>
            {activeKeywordHelp.word}
          </div>
          <div>{activeKeywordHelp.description}</div>
        </div>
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
          keyBindings={commonSettings.keyBindings}
          multiKeyBindings={commonSettings.multiKeyBindings}
          unboundKeys={commonSettings.unboundKeys}
          position="bottom"
          groupCount={commonSettings.window.fnKeyGroupCount}
        />
      )}

      {/* アウトプットウィンドウ (F_WIN_OUTPUT / マクロ TraceOut 出力) */}
      {isOutputOpen && (
        <DialogErrorBoundary>
          <React.Suspense fallback={null}>
            <OutputPanel
              isOpen={isOutputOpen}
              lines={outputLines}
              onClear={() => setOutputLines([])}
              onClose={() => {
                setIsOutputOpen(false);
                restoreEditorFocus();
              }}
            />
          </React.Suspense>
        </DialogErrorBoundary>
      )}

      {/* ステータスバー */}
      {commonSettings.statusbar.showStatusbar && (
        <StatusBar
          cursor={activeCursor}
          displayLineNumber={activeTypeSetting.lineNumberType === 'visual' ? visualLineNum + 1 : undefined}
          lineNumberType={activeTypeSetting.lineNumberType}
          visualCol={visualCol}
          totalLines={currentDoc.buffer.getLineCount()}
          selectedChars={selectedInfo.chars}
          selectedBytes={
            commonSettings.statusbar.selectCountMode === 'byte' && activeSelection
              ? computeSelectedByteLength(
                  currentDoc.buffer.getTextInRange(activeSelection, activeTypeSetting.wrapConfig.tabSize || 4),
                  currentDoc.encoding
                )
              : undefined
          }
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
          onLineEndingClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setEolMenuState({
              isOpen: true,
              x: Math.max(0, rect.left),
              y: Math.max(0, rect.top - 160),
            });
          }}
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

      {/* ダイアログ群 (React.lazy 遅延読み込み + Suspense + ErrorBoundary 保護) */}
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
          setPutFileDialogState(null);
          setSaveAsTargetDoc(null);
          setPendingPickerRetryState(null);
          lastSaveAbortedByActivationRef.current = false;
          resolvePendingSaveAs(false);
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
        <React.Suspense fallback={null}>
        {isSearchOpen && (
        <SearchDialog
          isOpen={isSearchOpen}
          isReplaceMode={isReplaceMode}
          initialQuery={searchInitialQuery}
          defaultMatchCase={commonSettings.grep.matchCase}
          defaultMatchWholeWord={commonSettings.grep.matchWord}
          defaultIsRegex={commonSettings.grep.useRegex}
          defaultAutoClose={commonSettings.grep.autoCloseDialog}
          searchHistoryMax={commonSettings.grep.searchHistoryMax}
          replaceHistoryMax={commonSettings.grep.replaceHistoryMax}
          onClose={() => { setIsSearchOpen(false); restoreEditorFocus(); }}
          onFindNext={handleFindNext}
          onFindPrevious={handleFindPrevious}
          onReplace={handleReplace}
          onReplaceAll={handleReplaceAll}
          onMarkAll={handleMarkAll}
        />
        )}

        {isTypeListOpen && (
            <TypeListDialog
              isOpen={isTypeListOpen}
              typeSettingsList={typeSettingsList}
              activeTypeId={activeTypeId}
              keywordSets={commonSettings.keyword.sets}
              onClose={() => { setIsTypeListOpen(false); restoreEditorFocus(); }}
              onSelectType={(id) => {
                setActiveTypeId(id);
                updateCurrentDoc((d) => ({ ...d, typeSettingId: id }));
                pendingAutoExecRef.current = { kind: 'typeChange', tabId: currentDoc.id };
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
              onImportKeywordSets={(importedSets) => {
                setCommonSettings((prev) => {
                  const nextSets = [...prev.keyword.sets];
                  for (const imp of importedSets) {
                    const idx = nextSets.findIndex(
                      (s) => s.name.trim().toLowerCase() === imp.name.trim().toLowerCase()
                    );
                    if (idx >= 0) {
                      nextSets[idx] = {
                        ...nextSets[idx],
                        caseSensitive: imp.caseSensitive,
                        keywords: imp.keywords,
                      };
                    } else {
                      const maxId = nextSets.reduce((m, s) => Math.max(m, s.id), 0);
                      nextSets.push({
                        id: maxId + 1,
                        name: imp.name,
                        caseSensitive: imp.caseSensitive,
                        keywords: imp.keywords,
                      });
                    }
                  }
                  const updated = {
                    ...prev,
                    keyword: { ...prev.keyword, sets: nextSets },
                  };
                  try {
                    localStorage.setItem('sakura_common_settings', JSON.stringify(updated));
                  } catch {}
                  return updated;
                });
              }}
            />
          )}

          {isTypeSettingsOpen && (
            <TypeSettingDialog
              isOpen={isTypeSettingsOpen}
              typeItem={editingTypeItem || baseActiveTypeSetting}
              initialTab={typeSettingInitialTab}
              commonKeywordSets={commonSettings.keyword.sets}
              onUpdateCommonKeywordSets={(nextSets) => {
                setCommonSettings((prev) => {
                  const updated = {
                    ...prev,
                    keyword: { ...prev.keyword, sets: nextSets },
                  };
                  try {
                    localStorage.setItem('sakura_common_settings', JSON.stringify(updated));
                  } catch {}
                  return updated;
                });
              }}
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
              onClearRecentFiles={() => setRecentFiles([])}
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
              recentFiles={recentFiles}
              onUpdateRecentFiles={(nextFiles) => setRecentFiles(nextFiles)}
              onOpenFile={(path) => {
                void openRecentFileByName(path);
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
                setActivePaneState({
                  cursor: { line: line - 1, column: 0 },
                  selection: null,
                });
              }}
            />
          )}

          {isPropertyOpen && (
            <FilePropertyDialog
              isOpen={isPropertyOpen}
              title={currentDoc.title}
              encoding={currentDoc.encoding}
              lineEnding={currentDoc.lineEnding}
              typeName={activeTypeSetting.name}
              isModified={currentDoc.isModified}
              buffer={currentDoc.buffer}
              onClose={() => { setIsPropertyOpen(false); restoreEditorFocus(); }}
            />
          )}

          {isPageSetupOpen && (
            <PageSetupDialog
              isOpen={isPageSetupOpen}
              settings={pageSetup}
              onClose={() => { setIsPageSetupOpen(false); restoreEditorFocus(); }}
              onApply={(newSettings) => {
                setPageSetup(newSettings);
                try {
                  localStorage.setItem('sakura_page_setup', JSON.stringify(newSettings));
                } catch {}
              }}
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
              initialQuery={grepInitialQuery}
              defaultMatchCase={commonSettings.grep.matchCase}
              defaultMatchWholeWord={commonSettings.grep.matchWord}
              defaultIsRegex={commonSettings.grep.useRegex}
              defaultSubFolders={commonSettings.grep.grepIncludeSubfolders}
              searchHistoryMax={commonSettings.grep.searchHistoryMax}
              replaceHistoryMax={commonSettings.grep.replaceHistoryMax}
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
              currentHasBom={currentDoc.hasBom}
              isReadOnly={!!currentDoc.isReadOnly}
              onClose={() => { setIsEncodingOpen(false); restoreEditorFocus(); }}
              onApply={(newEnc, newEnding, newHasBom) => {
                // S17: ビューモード保護・無変更ガード・文字コードのみ変更時の混在改行保護
                if (currentDoc.isReadOnly) {
                  showStatusNotification('ビューモード（読み取り専用）のため変換できません');
                  return;
                }
                const encChanged = newEnc !== currentDoc.encoding;
                const eolChanged = newEnding !== currentDoc.lineEnding;
                const resolvedBom =
                  newHasBom !== undefined
                    ? newHasBom
                    : newEnc === 'UTF-8-BOM'
                      ? true
                      : newEnc === 'UTF-16LE' || newEnc === 'UTF-16BE'
                        ? currentDoc.hasBom ?? true
                        : false;
                const bomChanged = resolvedBom !== (currentDoc.hasBom ?? false);
                if (!encChanged && !eolChanged && !bomChanged) return;
                pushUndoState();
                if (eolChanged) {
                  currentDoc.buffer.convertAllLineEndings(newEnding);
                }
                updateCurrentDoc((d) => ({
                  ...d,
                  encoding: newEnc,
                  lineEnding: newEnding,
                  hasBom: resolvedBom,
                  isModified: true,
                }));
              }}
            />
          )}

          {isSaveAsOpen && (
            <SaveAsDialog
              isOpen={isSaveAsOpen}
              mode={putFileDialogState ? 'put-file' : 'save-as'}
              pathHint={putFileDialogState?.pathHint}
              contentLabel={putFileDialogState?.contentLabel}
              currentTitle={putFileDialogState?.suggestedName ?? (saveAsTargetDoc ?? currentDoc).title}
              currentEncoding={putFileDialogState?.encoding ?? (saveAsTargetDoc ?? currentDoc).encoding}
              currentLineEnding={
                putFileDialogState
                  ? putFileDialogState.doc.lineEnding
                  : (saveAsTargetDoc ?? currentDoc).lineEnding
              }
              currentHasBom={
                putFileDialogState
                  ? putFileDialogState.doc.hasBom
                  : (saveAsTargetDoc ?? currentDoc).hasBom
              }
              onClose={() => {
                setPutFileDialogState(null);
                setSaveAsTargetDoc(null);
                setIsSaveAsOpen(false);
                resolvePendingSaveAs(false);
                restoreEditorFocus();
              }}
              onSave={handleConfirmSaveAs}
            />
          )}

          {isDiffOpen && (
            <DiffDialog
              isOpen={isDiffOpen}
              currentTitle={currentDoc.title}
              currentText={currentDoc.buffer.getText()}
              otherTabs={diffOtherTabs}
              onClose={() => { setIsDiffOpen(false); restoreEditorFocus(); }}
              onJumpToLine={(line) => {
                setActivePaneState({ cursor: { line: line - 1, column: 0 }, selection: null });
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
              currentLine={activeCursor.line}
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
                    setActivePaneState({
                      cursor: { line: span.logicalLine, column: span.startCharIndex },
                      selection: null,
                    });
                    return;
                  }
                }
                const clampedLine = Math.min(
                  Math.max(0, line - 1),
                  Math.max(0, currentDoc.buffer.getLineCount() - 1)
                );
                setActivePaneState({
                  cursor: { line: clampedLine, column: 0 },
                  selection: null,
                });
              }}
            />
          )}

          {isNumberingOpen && (
            <NumberingDialog
              isOpen={isNumberingOpen}
              selectedLineCount={Math.max(1, selectedInfo.lines)}
              onClose={() => { setIsNumberingOpen(false); restoreEditorFocus(); }}
              onInsert={(seq) => {
                if (currentDoc.isReadOnly) {
                  showStatusNotification('ビューモード（読み取り専用）のため編集できません');
                  return;
                }
                pushUndoState();
                const eol =
                  currentDoc.lineEnding === 'LF'
                    ? '\n'
                    : currentDoc.lineEnding === 'CR'
                    ? '\r'
                    : '\r\n';
                const textToInsert = seq.join(eol);
                const newPos = currentDoc.buffer.insert(activeCursor, textToInsert);
                setActivePaneState({ cursor: newPos, selection: null, isModified: true });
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
              tabSize={activeTypeSetting.wrapConfig.tabSize}
              onRequestPrint={triggerPrint}
              onOpenPageSetup={() => setIsPageSetupOpen(true)}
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
          {isCtrlCodeOpen && (
            <CtrlCodeDialog
              isOpen={isCtrlCodeOpen}
              onClose={() => { setIsCtrlCodeOpen(false); restoreEditorFocus(); }}
              onInsert={(code) => {
                if (currentDoc.isReadOnly) {
                  showStatusNotification('ビューモード（読み取り専用）のため編集できません');
                  return;
                }
                pushUndoState();
                const ch = String.fromCharCode(code);
                const newPos = currentDoc.buffer.insert(activeCursor, ch);
                setActivePaneState({ cursor: newPos, selection: null, isModified: true });
                if (isRecordingMacro) macroRecorderRef.current.record(`S_CtrlCode(${code});`);
              }}
            />
          )}
          {isWindowListOpen && (
            <WindowListDialog
              isOpen={isWindowListOpen}
              tabs={tabs.map((t) => ({
                id: t.id,
                title: t.title,
                isModified: t.isModified,
                isReadOnly: t.isReadOnly,
                encoding: t.encoding,
                lineCount: t.buffer.getLineCount(),
              }))}
              activeTabId={activeTabId}
              onClose={() => { setIsWindowListOpen(false); restoreEditorFocus(); }}
              onSelectTab={(tabId) => {
                setActiveTabId(tabId);
                restoreEditorFocus();
              }}
            />
          )}
          {tagJumpListState.isOpen && (
            <TagJumpListDialog
              isOpen={tagJumpListState.isOpen}
              symbol={tagJumpListState.symbol}
              candidates={tagJumpListState.candidates}
              onClose={() => {
                setTagJumpListState((prev) => ({ ...prev, isOpen: false }));
                restoreEditorFocus();
              }}
              onSelect={(cand) => {
                setTagJumpStack((prev) => [...prev, activeCursor]);
                setActiveTabId(cand.tabId);
                setTabs((prev) =>
                  prev.map((t) =>
                    t.id === cand.tabId ? { ...t, cursor: { line: cand.line, column: 0 }, selection: null } : t
                  )
                );
                showStatusNotification(`タグ「${tagJumpListState.symbol}」へジャンプしました（${cand.title}:${cand.line + 1}）`);
                restoreEditorFocus();
              }}
            />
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
      </React.Suspense>
      </DialogErrorBoundary>

      <PrintDocument
        buffer={currentDoc.buffer}
        title={currentDoc.title}
        pageSetup={pageSetup}
        wrapColumn={activeTypeSetting.wrapConfig.wrapColumn}
        fontFamily={activeTypeSetting.fontFamily}
        fontSize={activeTypeSetting.fontSize}
        tabSize={activeTypeSetting.wrapConfig.tabSize}
        enabled={isPrinting}
      />

      <DialogErrorBoundary
        onReset={() => {
          setSaveConfirmState((prev) => {
            prev?.onCancel();
            return null;
          });
          setIsSaveAsOpen(false);
          setPutFileDialogState(null);
          setSaveAsTargetDoc(null);
          setPendingPickerRetryState(null);
          lastSaveAbortedByActivationRef.current = false;
          resolvePendingSaveAs(false);
          setIsRecoveryOpen(false);
          restoreEditorFocus();
        }}
      >
        <React.Suspense fallback={null}>
          {saveConfirmState && (
            <SaveConfirmDialog
              isOpen={true}
              title={saveConfirmState.title}
              onYes={saveConfirmState.onYes}
              onNo={saveConfirmState.onNo}
              onCancel={saveConfirmState.onCancel}
            />
          )}

          {isRecoveryOpen && (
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
          )}
        </React.Suspense>
      </DialogErrorBoundary>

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
      <ContextMenu
        isOpen={eolMenuState.isOpen}
        x={eolMenuState.x}
        y={eolMenuState.y}
        items={(['CRLF', 'LF', 'CR', 'NEL', 'PS', 'LS'] as LineEnding[]).map((eol) => {
          const isExt = eol === 'NEL' || eol === 'PS' || eol === 'LS';
          return {
            id: `statusbar-eol-${eol}`,
            label: isExt && !commonSettings.edit.enableExtEol ? `${eol} (設定で無効)` : eol,
            checked: currentDoc.lineEnding === eol,
            disabled: isExt && !commonSettings.edit.enableExtEol,
            action: () => handleSetInputLineEnding(eol),
          };
        })}
        onClose={() => {
          setEolMenuState((prev) => ({ ...prev, isOpen: false }));
          restoreEditorFocus();
        }}
      />
      <ContextMenu
        isOpen={macroCustMenu.isOpen}
        x={macroCustMenu.x}
        y={macroCustMenu.y}
        items={macroCustMenu.items}
        onClose={() => {
          setMacroCustMenu((prev) => ({ ...prev, isOpen: false }));
          const fn = macroMenuResolveRef.current;
          macroMenuResolveRef.current = null;
          fn?.(0);
          restoreEditorFocus();
        }}
      />
      {macroYesNoState && (
        <MacroYesNoDialog
          mode={macroYesNoState.mode}
          message={macroYesNoState.message}
          onResolve={(positive) => {
            const res = macroYesNoState.resolve;
            setMacroYesNoState(null);
            restoreEditorFocus();
            res(positive);
          }}
        />
      )}
      {macroInputState && (
        <MacroInputDialog
          message={macroInputState.message}
          value={macroInputState.value}
          maxLen={macroInputState.maxLen}
          onChangeValue={(nextVal) =>
            setMacroInputState((prev) => (prev ? { ...prev, value: nextVal } : null))
          }
          onResolve={(val) => {
            const res = macroInputState.resolve;
            setMacroInputState(null);
            restoreEditorFocus();
            res(val);
          }}
        />
      )}
      {macroPathDialogState && (
        <div
          className="sakura-dialog-overlay"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              const res = macroPathDialogState.resolve;
              setMacroPathDialogState(null);
              restoreEditorFocus();
              res(null);
            }
          }}
        >
          <div
            className="sakura-dialog-window"
            role="dialog"
            aria-modal="true"
            style={{ width: '420px', maxWidth: '92vw' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sakura-dialog-titlebar">
              <span>
                {macroPathDialogState.kind === 'save'
                  ? '保存ファイル名の選択（ファイル名のみ返却）'
                  : macroPathDialogState.kind === 'folder'
                  ? 'フォルダの選択（フォルダ名のみ返却）'
                  : '開くファイルの選択（ファイル名のみ返却）'}
              </span>
              <span
                style={{ cursor: 'pointer', padding: '0 4px' }}
                onClick={() => {
                  const res = macroPathDialogState.resolve;
                  setMacroPathDialogState(null);
                  restoreEditorFocus();
                  res(null);
                }}
              >
                ✕
              </span>
            </div>
            <div style={{ padding: '14px 16px', fontSize: '12px', color: '#333' }}>
              {macroPathDialogState.kind === 'save'
                ? '※実ファイルには一切アクセスせず、入力したファイル名のみマクロへ返します（既存ファイルが空になるのを防ぐためファイルピッカーは使用しません）。'
                : macroPathDialogState.kind === 'folder' && macroPathDialogState.filter
                ? macroPathDialogState.filter
                : '※ブラウザ制約によりOSフルパスは取得できず、選択した名前のみマクロへ返します（ファイルの内容は読み書きしません）。'}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', padding: '4px 16px 12px' }}>
              <button
                className="sakura-dialog-btn primary"
                autoFocus
                onClick={async () => {
                  const { kind, defaultValue, resolve } = macroPathDialogState;
                  try {
                    if (kind === 'open') {
                      if ('showOpenFilePicker' in window) {
                        const [handle] = await (window as unknown as {
                          showOpenFilePicker: () => Promise<Array<{ name: string }>>;
                        }).showOpenFilePicker();
                        setMacroPathDialogState(null);
                        restoreEditorFocus();
                        resolve(handle?.name ?? null);
                        return;
                      }
                      const input = document.createElement('input');
                      input.type = 'file';
                      input.onchange = () => {
                        const name = input.files?.[0]?.name ?? null;
                        setMacroPathDialogState(null);
                        restoreEditorFocus();
                        resolve(name);
                      };
                      input.click();
                      return;
                    }
                    if (kind === 'save') {
                      // showSaveFilePicker() は戻る前に既存ファイルを 0 バイト化するため絶対に使わず、
                      // 既存の IME 対応 InputBox モーダルでファイル名文字列のみを取得して返す。
                      setMacroPathDialogState(null);
                      setMacroInputState({
                        message: '保存ファイル名を入力してください（ファイル名のみ返却・実ファイルには触れません）:',
                        value: defaultValue,
                        maxLen: 255,
                        resolve: (val) => resolve(val ? val : null),
                      });
                      return;
                    }
                    if ('showDirectoryPicker' in window) {
                      const handle = await (window as unknown as {
                        showDirectoryPicker: () => Promise<{ name: string }>;
                      }).showDirectoryPicker();
                      setMacroPathDialogState(null);
                      restoreEditorFocus();
                      resolve(handle?.name ?? null);
                      return;
                    }
                    showStatusNotification('このブラウザはフォルダ選択ピッカー（showDirectoryPicker）に非対応です。');
                    setMacroPathDialogState(null);
                    restoreEditorFocus();
                    resolve(null);
                  } catch {
                    setMacroPathDialogState(null);
                    restoreEditorFocus();
                    resolve(null);
                  }
                }}
              >
                {macroPathDialogState.kind === 'folder'
                  ? 'フォルダを選択...'
                  : macroPathDialogState.kind === 'save'
                  ? 'ファイル名を入力...'
                  : 'ファイルを選択...'}
              </button>
              <button
                className="sakura-dialog-btn"
                onClick={() => {
                  const res = macroPathDialogState.resolve;
                  setMacroPathDialogState(null);
                  restoreEditorFocus();
                  res(null);
                }}
              >
                キャンセル
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 経路 B transient activation 失効時の再試行モーダル（背景クリック・Esc・×・キャンセルすべて共通終了処理） */}
      {pendingPickerRetryState && (
        <div
          className="sakura-dialog-overlay"
          onClick={handleCancelPendingPickerRetry}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              handleCancelPendingPickerRetry();
            }
          }}
        >
          <div
            className="sakura-dialog-window"
            role="dialog"
            aria-label="保存ダイアログの再試行"
            onClick={(e) => e.stopPropagation()}
            style={{ width: '440px', maxWidth: 'calc(100vw - 24px)' }}
          >
            <div className="sakura-dialog-titlebar">
              <span>保存ダイアログの再試行</span>
              <span
                role="button"
                aria-label="閉じる"
                style={{ cursor: 'pointer', padding: '0 4px' }}
                onClick={handleCancelPendingPickerRetry}
              >
                ✕
              </span>
            </div>
            <div className="sakura-dialog-body" style={{ fontSize: '12px', lineHeight: '1.5' }}>
              <div style={{ marginBottom: '12px' }}>{pendingPickerRetryState.message}</div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                <button
                  type="button"
                  className="sakura-dialog-btn primary"
                  onClick={async () => {
                    const retry = pendingPickerRetryState;
                    setPendingPickerRetryState(null);
                    lastSaveAbortedByActivationRef.current = false;
                    const ok = await saveDocument(retry.doc, true, {
                      fileName: retry.fileName,
                      encoding: retry.encoding,
                      lineEnding: retry.lineEnding,
                      bom: retry.bom,
                      contentOverride: retry.contentOverride,
                      exportOnly: retry.exportOnly,
                      fileFilter: retry.fileFilter,
                      useStandardPicker: true,
                      prePrepared: {
                        textToSave: retry.textToSave,
                        encoded: retry.encoded,
                        snapshotVersion: retry.snapshotVersion,
                      },
                    });
                    if (!ok && lastSaveAbortedByActivationRef.current) {
                      return;
                    }
                    if (!retry.exportOnly) {
                      resolvePendingSaveAs(ok);
                    }
                    if (!ok) {
                      restoreEditorFocus();
                    }
                  }}
                >
                  保存ダイアログを開く
                </button>
                <button
                  type="button"
                  className="sakura-dialog-btn"
                  onClick={handleCancelPendingPickerRetry}
                >
                  キャンセル
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
