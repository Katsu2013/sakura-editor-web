/**
 * 本家サクラエディタ 32bit Ver. 2.4.3.7173 の EFunctionCode (機能番号・マクロ名・F_* 識別子) および
 * Win32 仮想キーコード (VK_*) の双方向マッピングテーブル
 */

export interface SakuraFunctionEntry {
  webId: string;
  aliases?: ReadonlyArray<string>;
  code: number;       // 本家 EFunctionCode 数値 (例: 30101 = F_FILENEW)
  enumName: string;   // 例: 'F_FILENEW'
  macroName: string;  // 例: 'FileNew' (.key ファイル Ver2 の機能名)
  defaultLabel: string;
  isWebOnly?: boolean; // 本家 v2.4.3 に無い Web版独自コマンド（60001〜、本家域と非衝突）
}

export const SAKURA_FUNCTION_TABLE: ReadonlyArray<SakuraFunctionEntry> = [
  // ファイル操作系 (301xx)
  { webId: 'new', aliases: ['file-new'], code: 30101, enumName: 'F_FILENEW', macroName: 'FileNew', defaultLabel: '新規作成(N)' },
  { webId: 'open', aliases: ['file-open'], code: 30102, enumName: 'F_FILEOPEN', macroName: 'FileOpen', defaultLabel: '開く(O)...' },
  { webId: 'save', aliases: ['file-save'], code: 30103, enumName: 'F_FILESAVE', macroName: 'FileSave', defaultLabel: '上書き保存(S)' },
  { webId: 'save-as', aliases: ['file-save-as'], code: 30104, enumName: 'F_FILESAVEAS_DIALOG', macroName: 'FileSaveAsDialog', defaultLabel: '名前を付けて保存(A)...' },
  { webId: 'save-as-path', code: 30106, enumName: 'F_FILESAVEAS', macroName: 'FileSaveAs', defaultLabel: '名前を付けて保存(A)...' },
  { webId: 'open-dropdown', code: 30108, enumName: 'F_FILEOPEN_DROPDOWN', macroName: 'FileOpenDropDown', defaultLabel: '開く(ドロップダウン)' },
  { webId: 'ro-sjis', code: 30111, enumName: 'F_FILE_REOPEN_SJIS', macroName: 'FileReopenSJIS', defaultLabel: 'SJISで開き直す' },
  { webId: 'ro-jis', code: 30112, enumName: 'F_FILE_REOPEN_JIS', macroName: 'FileReopenJIS', defaultLabel: 'JISで開き直す' },
  { webId: 'ro-euc', code: 30113, enumName: 'F_FILE_REOPEN_EUC', macroName: 'FileReopenEUC', defaultLabel: 'EUCで開き直す' },
  { webId: 'ro-unicode', code: 30114, enumName: 'F_FILE_REOPEN_UNICODE', macroName: 'FileReopenUNICODE', defaultLabel: 'Unicodeで開き直す' },
  { webId: 'ro-utf8', code: 30115, enumName: 'F_FILE_REOPEN_UTF8', macroName: 'FileReopenUTF8', defaultLabel: 'UTF-8で開き直す' },
  { webId: 'ro-utf7', code: 30116, enumName: 'F_FILE_REOPEN_UTF7', macroName: 'FileReopenUTF7', defaultLabel: 'UTF-7で開き直す' },
  { webId: 'ro-unicode-be', code: 30117, enumName: 'F_FILE_REOPEN_UNICODEBE', macroName: 'FileReopenUNICODEBE', defaultLabel: 'UnicodeBEで開き直す' },
  { webId: 'ro-cesu8', code: 30118, enumName: 'F_FILE_REOPEN_CESU8', macroName: 'FileReopenCESU8', defaultLabel: 'CESU-8で開き直す' },
  { webId: 'ro-latin1', code: 30122, enumName: 'F_FILE_REOPEN_LATIN1', macroName: 'FileReopenLatin1', defaultLabel: 'Latin1で開き直す' },
  { webId: 'exit-all-editors', code: 30194, enumName: 'F_EXITALLEDITORS', macroName: 'ExitAllEditors', defaultLabel: '編集の全終了' },
  { webId: 'close', code: 30105, enumName: 'F_FILECLOSE', macroName: 'FileClose', defaultLabel: '閉じる(C)' },
  { webId: 'close-open', code: 30107, enumName: 'F_FILECLOSE_OPEN', macroName: 'FileCloseOpen', defaultLabel: '閉じて開く(L)...' },
  { webId: 'print', code: 30150, enumName: 'F_PRINT', macroName: 'Print', defaultLabel: '印刷(P)...' },
  { webId: 'print-prev', code: 30151, enumName: 'F_PRINT_PREVIEW', macroName: 'PrintPreview', defaultLabel: '印刷プレビュー(V)' },
  { webId: 'print-setup', code: 30152, enumName: 'F_PRINT_PAGESETUP', macroName: 'PrintPageSetup', defaultLabel: '印刷ページ設定(U)...' },
  { webId: 'new-win', code: 30110, enumName: 'F_FILENEW_NEWWINDOW', macroName: 'FileNewNewWindow', defaultLabel: '新規ウインドウを開く(M)' },
  { webId: 'ro-revert', code: 30119, enumName: 'F_FILE_REOPEN', macroName: 'FileReopen', defaultLabel: '開き直す(W)' },
  { webId: 'prop', code: 30190, enumName: 'F_PROPERTY_FILE', macroName: 'PropertyFile', defaultLabel: 'ファイルのプロパティ(T)' },
  { webId: 'exit-app', code: 30195, enumName: 'F_EXITALL', macroName: 'ExitAll', defaultLabel: 'サクラエディタの全終了(X)' },
  { webId: 'exit-all-edit', code: 31321, enumName: 'F_WIN_CLOSEALL', macroName: 'WinCloseAll', defaultLabel: '編集の全終了(Q)' },
  { webId: 'toggle-viewmode', code: 30185, enumName: 'F_VIEWMODE', macroName: 'ViewMode', defaultLabel: 'ビューモード(R)' },
  { webId: 'browse', code: 30180, enumName: 'F_BROWSE', macroName: 'Browse', defaultLabel: 'ブラウズ(B)' },
  { webId: 'save-all', code: 30120, enumName: 'F_FILESAVEALL', macroName: 'FileSaveAll', defaultLabel: 'すべて上書き保存(Z)' },
  { webId: 'save-quiet', code: 30121, enumName: 'F_FILESAVE_QUIET', macroName: 'FileSaveQuiet', defaultLabel: '上書き保存(限定動作)' },
  { webId: 'save-close', code: 30109, enumName: 'F_FILESAVECLOSE', macroName: 'FileSaveClose', defaultLabel: '保存して閉じる' },
  { webId: 'close-untitled', code: 60001, enumName: 'F_FILECLOSE_UNTITLED', macroName: 'FileCloseUntitled', defaultLabel: '閉じて(無題)', isWebOnly: true },

  // 編集操作系 (302xx)
  { webId: 'undo', aliases: ['edit-undo'], code: 30210, enumName: 'F_UNDO', macroName: 'Undo', defaultLabel: '元に戻す(U)' },
  { webId: 'redo', aliases: ['edit-redo'], code: 30211, enumName: 'F_REDO', macroName: 'Redo', defaultLabel: 'やり直し(R)' },
  { webId: 'del-back', code: 30222, enumName: 'F_DELETE_BACK', macroName: 'DeleteBack', defaultLabel: 'カーソル前を削除' },
  { webId: 'del', aliases: ['delete'], code: 30221, enumName: 'F_DELETE', macroName: 'Delete', defaultLabel: '削除(D)' },
  { webId: 'word-del-start', code: 30230, enumName: 'F_WordDeleteToStart', macroName: 'WordDeleteToStart', defaultLabel: '単語の左端まで削除' },
  { webId: 'word-del-end', code: 30231, enumName: 'F_WordDeleteToEnd', macroName: 'WordDeleteToEnd', defaultLabel: '単語の右端まで削除' },
  { webId: 'word-del', code: 30233, enumName: 'F_WordDelete', macroName: 'WordDelete', defaultLabel: '単語削除' },
  { webId: 'word-cut', code: 30232, enumName: 'F_WordCut', macroName: 'WordCut', defaultLabel: '単語切り取り' },
  { webId: 'line-cut-to-start', code: 30240, enumName: 'F_LineCutToStart', macroName: 'LineCutToStart', defaultLabel: '行頭まで切り取り(改行単位)' },
  { webId: 'line-del-to-start', code: 30242, enumName: 'F_LineDeleteToStart', macroName: 'LineDeleteToStart', defaultLabel: '行頭まで削除(改行単位)' },
  { webId: 'cut-line', code: 30244, enumName: 'F_CUT_LINE', macroName: 'CutLine', defaultLabel: '行切り取り(折り返し単位)' },
  { webId: 'del-to-end', code: 30243, enumName: 'F_LineDeleteToEnd', macroName: 'LineDeleteToEnd', defaultLabel: '行末まで削除' },
  { webId: 'del-line', code: 30245, enumName: 'F_DELETE_LINE', macroName: 'DeleteLine', defaultLabel: '行削除(折り返し単位)' },
  { webId: 'cut-to-end', code: 30241, enumName: 'F_LineCutToEnd', macroName: 'LineCutToEnd', defaultLabel: '行末まで切り取り' },
  { webId: 'cut', aliases: ['edit-cut'], code: 30601, enumName: 'F_CUT', macroName: 'Cut', defaultLabel: '切り取り(T)' },
  { webId: 'copy', aliases: ['edit-copy'], code: 30602, enumName: 'F_COPY', macroName: 'Copy', defaultLabel: 'コピー(C)' },
  { webId: 'paste', aliases: ['edit-paste'], code: 30604, enumName: 'F_PASTE', macroName: 'Paste', defaultLabel: '貼り付け(P)' },
  { webId: 'copy-crlf', code: 30603, enumName: 'F_COPY_CRLF', macroName: 'CopyCRLF', defaultLabel: 'CRLF改行でコピー' },
  { webId: 'copy-wrap-nl', code: 30608, enumName: 'F_COPY_ADDCRLF', macroName: 'CopyAddCRLF', defaultLabel: '折り返し位置に改行をつけてコピー' },
  { webId: 'copy-lines', code: 30610, enumName: 'F_COPYLINES', macroName: 'CopyLines', defaultLabel: '選択範囲内全行コピー' },
  { webId: 'copy-lines-passage', code: 30611, enumName: 'F_COPYLINESASPASSAGE', macroName: 'CopyLinesAsPassage', defaultLabel: '選択範囲内全行引用符付きコピー' },
  { webId: 'copy-lines-linenum', code: 30612, enumName: 'F_COPYLINESWITHLINENUMBER', macroName: 'CopyLinesWithLineNumber', defaultLabel: '選択範囲内全行行番号付きコピー' },
  { webId: 'copy-color-html', code: 30613, enumName: 'F_COPY_COLOR_HTML', macroName: 'CopyColorHtml', defaultLabel: '選択範囲内色付きHTMLコピー' },
  { webId: 'copy-color-html-linenum', code: 30614, enumName: 'F_COPY_COLOR_HTML_LINENUMBER', macroName: 'CopyColorHtmlWithLineNumber', defaultLabel: '選択範囲内行番号色付きHTMLコピー' },
  { webId: 'copy-fname', code: 30622, enumName: 'F_COPYFNAME', macroName: 'CopyFilename', defaultLabel: 'このファイル名をクリップボードにコピー' },
  { webId: 'copy-keybind-list', code: 30630, enumName: 'F_CREATEKEYBINDLIST', macroName: 'CopyKeyBindList', defaultLabel: 'キー割り当て一覧をコピー' },
  { webId: 'select-all', code: 30401, enumName: 'F_SELECTALL', macroName: 'SelectAll', defaultLabel: 'すべて選択(A)' },
  { webId: 'box-paste', code: 30605, enumName: 'F_PASTEBOX', macroName: 'PasteBox', defaultLabel: '矩形貼り付け' },
  { webId: 'indent-right', code: 30260, enumName: 'F_INDENT_TAB', macroName: 'IndentTab', defaultLabel: 'TABインデント' },
  { webId: 'indent-left', code: 30261, enumName: 'F_UNINDENT_TAB', macroName: 'UnindentTab', defaultLabel: '逆TABインデント' },
  { webId: 'indent-space', code: 30262, enumName: 'F_INDENT_SPACE', macroName: 'IndentSpace', defaultLabel: 'SPACEインデント' },
  { webId: 'unindent-space', code: 30263, enumName: 'F_UNINDENT_SPACE', macroName: 'UnindentSpace', defaultLabel: '逆SPACEインデント' },
  { webId: 'reconvert', code: 30285, enumName: 'F_RECONVERT', macroName: 'Reconvert', defaultLabel: '再変換' },
  { webId: 'word-complete', code: 31430, enumName: 'F_HOKAN', macroName: 'Hokan', defaultLabel: '入力補完' },
  { webId: 'toggle-overstrike', code: 31001, enumName: 'F_CHGMOD_INS', macroName: 'ChgmodINS', defaultLabel: '挿入／上書きモード切り替え' },
  { webId: 'ltrim', aliases: ['trim-head'], code: 30280, enumName: 'F_LTRIM', macroName: 'LTrim', defaultLabel: '左(先頭)の空白を削除' },
  { webId: 'rtrim', aliases: ['trim-tail'], code: 30281, enumName: 'F_RTRIM', macroName: 'RTrim', defaultLabel: '右(末尾)の空白を削除' },
  { webId: 'dup-line', code: 30250, enumName: 'F_DUPLICATELINE', macroName: 'DuplicateLine', defaultLabel: '行の二重化' },
  { webId: 'sort-asc', code: 30282, enumName: 'F_SORT_ASC', macroName: 'SortAsc', defaultLabel: '行の昇順ソート' },
  { webId: 'sort-desc', code: 30283, enumName: 'F_SORT_DESC', macroName: 'SortDesc', defaultLabel: '行の降順ソート' },
  { webId: 'merge-dup', aliases: ['remove-dup'], code: 30284, enumName: 'F_MERGE', macroName: 'Merge', defaultLabel: '選択行のマージ' },
  { webId: 'remove-empty', code: 60002, enumName: 'F_DELETE_EMPTYLINE', macroName: 'DeleteEmptyLine', defaultLabel: '空行の削除', isWebOnly: true },
  { webId: 'ins-datetime', code: 30790, enumName: 'F_INS_DATE', macroName: 'InsertDate', defaultLabel: '現在日時を挿入' },
  { webId: 'ins-time', code: 30791, enumName: 'F_INS_TIME', macroName: 'InsertTime', defaultLabel: '時刻挿入' },
  { webId: 'ins-recent-files', code: 30794, enumName: 'F_INS_FILE_USED_RECENTLY', macroName: 'InsertFileUsedRecently', defaultLabel: '最近使ったファイル挿入' },
  { webId: 'ctrl-code-dialog', code: 30792, enumName: 'F_CTRL_CODE_DIALOG', macroName: 'CtrlCodeDialog', defaultLabel: 'コントロールコードの入力(ダイアログ)' },
  { webId: 'ins-filename', code: 60003, enumName: 'F_INS_FILENAME', macroName: 'InsFileName', defaultLabel: 'ファイル名を挿入', isWebOnly: true },
  { webId: 'ins-num', code: 60004, enumName: 'F_INS_SEQNUM', macroName: 'InsertSeqNum', defaultLabel: '連番挿入', isWebOnly: true },
  { webId: 'ins-quote', code: 30607, enumName: 'F_ADDTAIL_W', macroName: 'AddQuote', defaultLabel: '引用符を付加' },
  { webId: 'line-ending-crlf', code: 31081, enumName: 'F_CHGMOD_EOL_CRLF', macroName: 'ChgmodEOL_CRLF', defaultLabel: '入力改行コード指定(CRLF)' },
  { webId: 'line-ending-lf', code: 31082, enumName: 'F_CHGMOD_EOL_LF', macroName: 'ChgmodEOL_LF', defaultLabel: '入力改行コード指定(LF)' },
  { webId: 'line-ending-cr', code: 31083, enumName: 'F_CHGMOD_EOL_CR', macroName: 'ChgmodEOL_CR', defaultLabel: '入力改行コード指定(CR)' },
  { webId: 'line-ending-nel', code: 31084, enumName: 'F_CHGMOD_EOL_NEL', macroName: 'ChgmodEOL_NEL', defaultLabel: '入力改行コード指定(NEL)' },
  { webId: 'line-ending-ps', code: 31085, enumName: 'F_CHGMOD_EOL_PS', macroName: 'ChgmodEOL_PS', defaultLabel: '入力改行コード指定(PS)' },
  { webId: 'line-ending-ls', code: 31086, enumName: 'F_CHGMOD_EOL_LS', macroName: 'ChgmodEOL_LS', defaultLabel: '入力改行コード指定(LS)' },

  // カーソル移動・選択系 (303xx / 304xx)
  { webId: 'go-top', aliases: ['mv-top'], code: 30350, enumName: 'F_GOFILETOP', macroName: 'GoFileTop', defaultLabel: 'ファイルの先頭に移動' },
  { webId: 'mv-up', code: 30311, enumName: 'F_UP', macroName: 'Up', defaultLabel: 'カーソル上移動' },
  { webId: 'mv-down', code: 30312, enumName: 'F_DOWN', macroName: 'Down', defaultLabel: 'カーソル下移動' },
  { webId: 'mv-left', code: 30313, enumName: 'F_LEFT', macroName: 'Left', defaultLabel: 'カーソル左移動' },
  { webId: 'mv-right', code: 30314, enumName: 'F_RIGHT', macroName: 'Right', defaultLabel: 'カーソル右移動' },
  { webId: 'mv-up2', code: 30315, enumName: 'F_UP2', macroName: 'Up2', defaultLabel: 'カーソル上移動(２行ごと)' },
  { webId: 'mv-down2', code: 30316, enumName: 'F_DOWN2', macroName: 'Down2', defaultLabel: 'カーソル下移動(２行ごと)' },
  { webId: 'mv-word-left', code: 30320, enumName: 'F_WORDLEFT', macroName: 'WordLeft', defaultLabel: '単語の左端に移動' },
  { webId: 'mv-word-right', code: 30321, enumName: 'F_WORDRIGHT', macroName: 'WordRight', defaultLabel: '単語の右端に移動' },
  { webId: 'mv-half-page-up', code: 30340, enumName: 'F_HalfPageUp', macroName: 'HalfPageUp', defaultLabel: '半ページアップ' },
  { webId: 'mv-half-page-down', code: 30341, enumName: 'F_HalfPageDown', macroName: 'HalfPageDown', defaultLabel: '半ページダウン' },
  { webId: 'mv-page-up', code: 30342, enumName: 'F_1PageUp', macroName: 'PageUp', defaultLabel: '１ページアップ' },
  { webId: 'mv-page-down', code: 30343, enumName: 'F_1PageDown', macroName: 'PageDown', defaultLabel: '１ページダウン' },
  { webId: 'cur-line-center', code: 30360, enumName: 'F_CURLINECENTER', macroName: 'CurLineCenter', defaultLabel: 'カーソル行をウィンドウ中央へ' },
  { webId: 'cur-line-top', code: 30361, enumName: 'F_CURLINETOP', macroName: 'CurLineTop', defaultLabel: 'カーソル行をウィンドウ上部へ' },
  { webId: 'cur-line-bottom', code: 30362, enumName: 'F_CURLINEBOTTOM', macroName: 'CurLineBottom', defaultLabel: 'カーソル行をウィンドウ下部へ' },
  { webId: 'move-hist-prev', code: 30370, enumName: 'F_JUMPHIST_PREV', macroName: 'MoveHistPrev', defaultLabel: '移動履歴: 前へ' },
  { webId: 'move-hist-next', code: 30371, enumName: 'F_JUMPHIST_NEXT', macroName: 'MoveHistNext', defaultLabel: '移動履歴: 次へ' },
  { webId: 'move-hist-set', code: 30372, enumName: 'F_JUMPHIST_SET', macroName: 'MoveHistSet', defaultLabel: '現在位置を移動履歴に登録' },
  { webId: 'wnd-scroll-down', code: 30380, enumName: 'F_WndScrollDown', macroName: 'WndScrollDown', defaultLabel: 'テキストを１行下へスクロール' },
  { webId: 'wnd-scroll-up', code: 30381, enumName: 'F_WndScrollUp', macroName: 'WndScrollUp', defaultLabel: 'テキストを１行上へスクロール' },
  { webId: 'mv-next-para', code: 30382, enumName: 'F_GONEXTPARAGRAPH', macroName: 'GoNextParagraph', defaultLabel: '次の段落へ' },
  { webId: 'mv-prev-para', code: 30383, enumName: 'F_GOPREVPARAGRAPH', macroName: 'GoPrevParagraph', defaultLabel: '前の段落へ' },
  { webId: 'auto-scroll', code: 30384, enumName: 'F_AUTOSCROLL', macroName: 'AutoScroll', defaultLabel: 'オートスクロール' },
  { webId: 'wheel-up', code: 30385, enumName: 'F_WHEELUP', macroName: 'WheelUp', defaultLabel: 'ホイールアップ' },
  { webId: 'wheel-down', code: 30386, enumName: 'F_WHEELDOWN', macroName: 'WheelDown', defaultLabel: 'ホイールダウン' },
  { webId: 'wheel-left', code: 30387, enumName: 'F_WHEELLEFT', macroName: 'WheelLeft', defaultLabel: 'ホイール左' },
  { webId: 'wheel-right', code: 30388, enumName: 'F_WHEELRIGHT', macroName: 'WheelRight', defaultLabel: 'ホイール右' },
  { webId: 'wheel-page-up', code: 30389, enumName: 'F_WHEELPAGEUP', macroName: 'WheelPageUp', defaultLabel: 'ホイールページアップ' },
  { webId: 'wheel-page-down', code: 30390, enumName: 'F_WHEELPAGEDOWN', macroName: 'WheelPageDown', defaultLabel: 'ホイールページダウン' },
  { webId: 'wheel-page-left', code: 30391, enumName: 'F_WHEELPAGELEFT', macroName: 'WheelPageLeft', defaultLabel: 'ホイールページ左' },
  { webId: 'wheel-page-right', code: 30392, enumName: 'F_WHEELPAGERIGHT', macroName: 'WheelPageRight', defaultLabel: 'ホイールページ右' },
  { webId: 'modify-line-next', code: 30393, enumName: 'F_MODIFYLINE_NEXT', macroName: 'GoModifyLineNext', defaultLabel: '次の変更行へ' },
  { webId: 'modify-line-prev', code: 30394, enumName: 'F_MODIFYLINE_PREV', macroName: 'GoModifyLinePrev', defaultLabel: '前の変更行へ' },
  { webId: 'begin-sel', code: 30410, enumName: 'F_BEGIN_SEL', macroName: 'BeginSelect', defaultLabel: '範囲選択開始' },
  { webId: 'mv-up-sel', code: 30411, enumName: 'F_UP_SEL', macroName: 'Up_Sel', defaultLabel: '(範囲選択)カーソル上移動' },
  { webId: 'mv-down-sel', code: 30412, enumName: 'F_DOWN_SEL', macroName: 'Down_Sel', defaultLabel: '(範囲選択)カーソル下移動' },
  { webId: 'mv-left-sel', code: 30413, enumName: 'F_LEFT_SEL', macroName: 'Left_Sel', defaultLabel: '(範囲選択)カーソル左移動' },
  { webId: 'mv-right-sel', code: 30414, enumName: 'F_RIGHT_SEL', macroName: 'Right_Sel', defaultLabel: '(範囲選択)カーソル右移動' },
  { webId: 'mv-up2-sel', code: 30415, enumName: 'F_UP2_SEL', macroName: 'Up2_Sel', defaultLabel: '(範囲選択)カーソル上移動(２行ごと)' },
  { webId: 'mv-down2-sel', code: 30416, enumName: 'F_DOWN2_SEL', macroName: 'Down2_Sel', defaultLabel: '(範囲選択)カーソル下移動(２行ごと)' },
  { webId: 'mv-word-left-sel', code: 30420, enumName: 'F_WORDLEFT_SEL', macroName: 'WordLeft_Sel', defaultLabel: '(範囲選択)単語の左端に移動' },
  { webId: 'mv-word-right-sel', code: 30421, enumName: 'F_WORDRIGHT_SEL', macroName: 'WordRight_Sel', defaultLabel: '(範囲選択)単語の右端に移動' },
  { webId: 'mv-line-top-sel', code: 30432, enumName: 'F_GOLINETOP_SEL', macroName: 'GoLineTop_Sel', defaultLabel: '(範囲選択)行頭に移動(折り返し単位)' },
  { webId: 'mv-line-end-sel', code: 30433, enumName: 'F_GOLINEEND_SEL', macroName: 'GoLineEnd_Sel', defaultLabel: '(範囲選択)行末に移動(折り返し単位)' },
  { webId: 'mv-half-page-up-sel', code: 30440, enumName: 'F_HalfPageUp_Sel', macroName: 'HalfPageUp_Sel', defaultLabel: '(範囲選択)半ページアップ' },
  { webId: 'mv-half-page-down-sel', code: 30441, enumName: 'F_HalfPageDown_Sel', macroName: 'HalfPageDown_Sel', defaultLabel: '(範囲選択)半ページダウン' },
  { webId: 'mv-page-up-sel', code: 30442, enumName: 'F_1PageUp_Sel', macroName: 'PageUp_Sel', defaultLabel: '(範囲選択)１ページアップ' },
  { webId: 'mv-page-down-sel', code: 30443, enumName: 'F_1PageDown_Sel', macroName: 'PageDown_Sel', defaultLabel: '(範囲選択)１ページダウン' },
  { webId: 'mv-file-top-sel', code: 30450, enumName: 'F_GOFILETOP_SEL', macroName: 'GoFileTop_Sel', defaultLabel: '(範囲選択)ファイルの先頭に移動' },
  { webId: 'mv-file-end-sel', code: 30451, enumName: 'F_GOFILEEND_SEL', macroName: 'GoFileEnd_Sel', defaultLabel: '(範囲選択)ファイルの最後に移動' },
  { webId: 'mv-next-para-sel', code: 30482, enumName: 'F_GONEXTPARAGRAPH_SEL', macroName: 'GoNextParagraph_Sel', defaultLabel: '(範囲選択)次の段落へ' },
  { webId: 'mv-prev-para-sel', code: 30483, enumName: 'F_GOPREVPARAGRAPH_SEL', macroName: 'GoPrevParagraph_Sel', defaultLabel: '(範囲選択)前の段落へ' },
  { webId: 'modify-line-next-sel', code: 30484, enumName: 'F_MODIFYLINE_NEXT_SEL', macroName: 'GoModifyLineNext_Sel', defaultLabel: '(範囲選択)次の変更行へ' },
  { webId: 'modify-line-prev-sel', code: 30485, enumName: 'F_MODIFYLINE_PREV_SEL', macroName: 'GoModifyLinePrev_Sel', defaultLabel: '(範囲選択)前の変更行へ' },
  { webId: 'begin-box', code: 30510, enumName: 'F_BEGIN_BOX', macroName: 'BeginBoxSelect', defaultLabel: '矩形範囲選択開始' },
  { webId: 'mv-up-box', code: 30511, enumName: 'F_UP_BOX', macroName: 'Up_Box', defaultLabel: '(矩形選択)カーソル上移動' },
  { webId: 'mv-down-box', code: 30512, enumName: 'F_DOWN_BOX', macroName: 'Down_Box', defaultLabel: '(矩形選択)カーソル下移動' },
  { webId: 'mv-left-box', code: 30513, enumName: 'F_LEFT_BOX', macroName: 'Left_Box', defaultLabel: '(矩形選択)カーソル左移動' },
  { webId: 'mv-right-box', code: 30514, enumName: 'F_RIGHT_BOX', macroName: 'Right_Box', defaultLabel: '(矩形選択)カーソル右移動' },
  { webId: 'mv-up2-box', code: 30515, enumName: 'F_UP2_BOX', macroName: 'Up2_Box', defaultLabel: '(矩形選択)カーソル上移動(２行ごと)' },
  { webId: 'mv-down2-box', code: 30516, enumName: 'F_DOWN2_BOX', macroName: 'Down2_Box', defaultLabel: '(矩形選択)カーソル下移動(２行ごと)' },
  { webId: 'mv-word-left-box', code: 30520, enumName: 'F_WORDLEFT_BOX', macroName: 'WordLeft_Box', defaultLabel: '(矩形選択)単語の左端に移動' },
  { webId: 'mv-word-right-box', code: 30521, enumName: 'F_WORDRIGHT_BOX', macroName: 'WordRight_Box', defaultLabel: '(矩形選択)単語の右端に移動' },
  { webId: 'mv-logic-line-top-box', code: 30530, enumName: 'F_GOLOGICALLINETOP_BOX', macroName: 'GoLogicalLineTop_BoxSel', defaultLabel: '(矩形選択)行頭に移動(改行単位)' },
  { webId: 'mv-line-top-box', code: 30532, enumName: 'F_GOLINETOP_BOX', macroName: 'GoLineTop_Box', defaultLabel: '(矩形選択)行頭に移動(折り返し単位)' },
  { webId: 'mv-line-end-box', code: 30533, enumName: 'F_GOLINEEND_BOX', macroName: 'GoLineEnd_Box', defaultLabel: '(矩形選択)行末に移動(折り返し単位)' },
  { webId: 'mv-half-page-up-box', code: 30540, enumName: 'F_HalfPageUp_BOX', macroName: 'HalfPageUp_Box', defaultLabel: '(矩形選択)半ページアップ' },
  { webId: 'mv-half-page-down-box', code: 30541, enumName: 'F_HalfPageDown_BOX', macroName: 'HalfPageDown_Box', defaultLabel: '(矩形選択)半ページダウン' },
  { webId: 'mv-page-up-box', code: 30542, enumName: 'F_1PageUp_BOX', macroName: 'PageUp_Box', defaultLabel: '(矩形選択)１ページアップ' },
  { webId: 'mv-page-down-box', code: 30543, enumName: 'F_1PageDown_BOX', macroName: 'PageDown_Box', defaultLabel: '(矩形選択)１ページダウン' },
  { webId: 'mv-file-top-box', code: 30550, enumName: 'F_GOFILETOP_BOX', macroName: 'GoFileTop_Box', defaultLabel: '(矩形選択)ファイルの先頭に移動' },
  { webId: 'mv-file-end-box', code: 30551, enumName: 'F_GOFILEEND_BOX', macroName: 'GoFileEnd_Box', defaultLabel: '(矩形選択)ファイルの最後に移動' },
  { webId: 'go-end', aliases: ['mv-bot'], code: 30351, enumName: 'F_GOFILEEND', macroName: 'GoFileEnd', defaultLabel: 'ファイルの最後に移動' },
  { webId: 'mv-head', code: 30332, enumName: 'F_GOLINETOP', macroName: 'GoLineTop', defaultLabel: '行頭に移動' },
  { webId: 'mv-tail', code: 30333, enumName: 'F_GOLINEEND', macroName: 'GoLineEnd', defaultLabel: '行末に移動' },
  { webId: 'select-word', aliases: ['sel-word'], code: 30400, enumName: 'F_SELECTWORD', macroName: 'SelectWord', defaultLabel: '現在位置の単語選択' },
  { webId: 'select-line', aliases: ['sel-line'], code: 30403, enumName: 'F_SELECTLINE', macroName: 'SelectLine', defaultLabel: '1行選択' },
  { webId: 'cancel-mode', code: 31099, enumName: 'F_CANCEL_MODE', macroName: 'CancelMode', defaultLabel: '各種モードの取り消し' },

  // 変換系 (306xx)
  { webId: 'to-lower', code: 30800, enumName: 'F_TOLOWER', macroName: 'ToLower', defaultLabel: '小文字に変換(L)' },
  { webId: 'to-upper', code: 30801, enumName: 'F_TOUPPER', macroName: 'ToUpper', defaultLabel: '大文字に変換(U)' },
  { webId: 'to-half', code: 30810, enumName: 'F_TOHANKAKU', macroName: 'ToHankaku', defaultLabel: '全角→半角(F)' },
  { webId: 'to-zen-kata', code: 30811, enumName: 'F_TOZENKAKUKATA', macroName: 'ToZenKata', defaultLabel: '半角＋全ひら→全角・カタカナ' },
  { webId: 'to-zen-hira', code: 30812, enumName: 'F_TOZENKAKUHIRA', macroName: 'ToZenHira', defaultLabel: '半角＋全カタ→全角・ひらがな' },
  { webId: 'to-half-alnum', code: 30816, enumName: 'F_TOHANEI', macroName: 'ToHanEi', defaultLabel: '全角英数→半角英数' },
  { webId: 'to-full-alnum', code: 30815, enumName: 'F_TOZENEI', macroName: 'ToZenEi', defaultLabel: '半角英数→全角英数' },
  { webId: 'to-hira', aliases: ['to-full-hira'], code: 30814, enumName: 'F_HANKATATOZENHIRA', macroName: 'HanKataToZenHira', defaultLabel: '半角カタカナ→全角ひらがな(H)' },
  { webId: 'to-kana', aliases: ['to-full-kana'], code: 30813, enumName: 'F_HANKATATOZENKATA', macroName: 'HanKataToZenKata', defaultLabel: '半角カタカナ→全角カタカナ(K)' },
  { webId: 'to-half-kana', code: 30817, enumName: 'F_TOHANKATA', macroName: 'ToHanKata', defaultLabel: '全角カタカナ→半角カタカナ' },
  { webId: 'tab-to-space', code: 30830, enumName: 'F_TABTOSPACE', macroName: 'TABToSPACE', defaultLabel: 'TAB→空白(S)' },
  { webId: 'space-to-tab', code: 30831, enumName: 'F_SPACETOTAB', macroName: 'SPACEToTAB', defaultLabel: '空白→TAB(T)' },
  { webId: 'codecnv-auto2sjis', code: 30850, enumName: 'F_CODECNV_AUTO2SJIS', macroName: 'AutoToSJIS', defaultLabel: '自動判別→SJISコード変換' },
  { webId: 'codecnv-jis2sjis', code: 30851, enumName: 'F_CODECNV_EMAIL', macroName: 'JIStoSJIS', defaultLabel: 'E-Mail(JIS→SJIS)コード変換' },
  { webId: 'codecnv-euc2sjis', code: 30852, enumName: 'F_CODECNV_EUC2SJIS', macroName: 'EUCtoSJIS', defaultLabel: 'EUC→SJISコード変換' },
  { webId: 'codecnv-uni2sjis', code: 30853, enumName: 'F_CODECNV_UNICODE2SJIS', macroName: 'CodeCnvUNICODEtoSJIS', defaultLabel: 'Unicode→SJISコード変換' },
  { webId: 'codecnv-utf82sjis', code: 30854, enumName: 'F_CODECNV_UTF82SJIS', macroName: 'UTF8toSJIS', defaultLabel: 'UTF-8→SJISコード変換' },
  { webId: 'codecnv-utf72sjis', code: 30855, enumName: 'F_CODECNV_UTF72SJIS', macroName: 'UTF7toSJIS', defaultLabel: 'UTF-7→SJISコード変換' },
  { webId: 'codecnv-unibe2sjis', code: 30856, enumName: 'F_CODECNV_UNICODEBE2SJIS', macroName: 'CodeCnvUNICODEBEtoSJIS', defaultLabel: 'UnicodeBE→SJISコード変換' },
  { webId: 'codecnv-sjis2jis', code: 30860, enumName: 'F_CODECNV_SJIS2JIS', macroName: 'SJIStoJIS', defaultLabel: 'SJIS→JISコード変換' },
  { webId: 'codecnv-sjis2euc', code: 30861, enumName: 'F_CODECNV_SJIS2EUC', macroName: 'SJIStoEUC', defaultLabel: 'SJIS→EUCコード変換' },
  { webId: 'codecnv-sjis2utf8', code: 30862, enumName: 'F_CODECNV_SJIS2UTF8', macroName: 'SJIStoUTF8', defaultLabel: 'SJIS→UTF-8コード変換' },
  { webId: 'codecnv-sjis2utf7', code: 30863, enumName: 'F_CODECNV_SJIS2UTF7', macroName: 'SJIStoUTF7', defaultLabel: 'SJIS→UTF-7コード変換' },
  { webId: 'decode-base64', code: 30870, enumName: 'F_BASE64DECODE', macroName: 'Base64Decode', defaultLabel: 'Base64デコードして保存' },
  { webId: 'decode-uu', code: 30880, enumName: 'F_UUDECODE', macroName: 'Uudecode', defaultLabel: 'uudecodeして保存' },
  { webId: 'code-change', code: 60005, enumName: 'F_CODECNV_DIALOG', macroName: 'CodeCnvDialog', defaultLabel: '文字コード・改行指定', isWebOnly: true },

  // 検索・移動系 (307xx)
  { webId: 'find', aliases: ['search-find'], code: 30901, enumName: 'F_SEARCH_DIALOG', macroName: 'SearchDialog', defaultLabel: '検索(F)...' },
  { webId: 'find-next', code: 30902, enumName: 'F_SEARCH_NEXT', macroName: 'SearchNext', defaultLabel: '次を検索(N)' },
  { webId: 'find-prev', code: 30903, enumName: 'F_SEARCH_PREV', macroName: 'SearchPrev', defaultLabel: '前を検索(P)' },
  { webId: 'replace', aliases: ['search-replace'], code: 30904, enumName: 'F_REPLACE_DIALOG', macroName: 'ReplaceDialog', defaultLabel: '置換(R)...' },
  { webId: 'search-clear', aliases: ['toggle-search-mark'], code: 30905, enumName: 'F_SEARCH_CLEARMARK', macroName: 'SearchClearMark', defaultLabel: '検索マークの切替え(C)' },
  { webId: 'search-box', code: 30908, enumName: 'F_SEARCH_BOX', macroName: 'SearchBox', defaultLabel: '検索(ボックス)' },
  { webId: 'grep', aliases: ['search-grep'], code: 30910, enumName: 'F_GREP_DIALOG', macroName: 'GrepDialog', defaultLabel: 'Grep(G)...' },
  { webId: 'grep-replace-dlg', code: 30912, enumName: 'F_GREP_REPLACE_DLG', macroName: 'GrepReplaceDialog', defaultLabel: 'Grep置換...' },
  { webId: 'jump', aliases: ['search-jump'], code: 30920, enumName: 'F_JUMP_DIALOG', macroName: 'JumpDialog', defaultLabel: '指定行へジャンプ(J)...' },
  { webId: 'outline', code: 30930, enumName: 'F_OUTLINE', macroName: 'Outline', defaultLabel: 'アウトライン解析(L)...' },
  { webId: 'outline-toggle', code: 30931, enumName: 'F_OUTLINE_TOGGLE', macroName: 'OutlineToggle', defaultLabel: 'アウトライン解析(toggle)' },
  { webId: 'diff', aliases: ['diff-cmp'], code: 30976, enumName: 'F_DIFF_DIALOG', macroName: 'DiffDialog', defaultLabel: 'DIFF差分表示(D)...' },
  { webId: 'bookmark-toggle', aliases: ['bm-toggle'], code: 30970, enumName: 'F_BOOKMARK_SET', macroName: 'BookmarkSet', defaultLabel: 'ブックマーク設定・解除(M)' },
  { webId: 'bookmark-next', aliases: ['bm-next'], code: 30971, enumName: 'F_BOOKMARK_NEXT', macroName: 'BookmarkNext', defaultLabel: '次のブックマーク(A)' },
  { webId: 'bookmark-prev', aliases: ['bm-prev'], code: 30972, enumName: 'F_BOOKMARK_PREV', macroName: 'BookmarkPrev', defaultLabel: '前のブックマーク(Z)' },
  { webId: 'bookmark-clear', aliases: ['bm-clear'], code: 30973, enumName: 'F_BOOKMARK_RESET', macroName: 'BookmarkReset', defaultLabel: 'ブックマークの全解除(X)' },
  { webId: 'search-start-pos', code: 30909, enumName: 'F_JUMP_SRCHSTARTPOS', macroName: 'JumpSrchStartPos', defaultLabel: '検索開始位置へ戻る' },
  { webId: 'bracket-pair', aliases: ['match-bracket'], code: 30960, enumName: 'F_BRACKETPAIR', macroName: 'BracketPair', defaultLabel: '対括弧の検索(B)' },
  { webId: 'inc-search', code: 30981, enumName: 'F_ISEARCH_NEXT', macroName: 'ISearchNext', defaultLabel: '前方インクリメンタルサーチ' },
  { webId: 'tag-jump', code: 30940, enumName: 'F_TAGJUMP', macroName: 'TagJump', defaultLabel: 'タグジャンプ' },
  { webId: 'direct-tag-jump', code: 30944, enumName: 'F_DIRECT_TAGJUMP', macroName: 'DirectTagJump', defaultLabel: 'ダイレクトタグジャンプ' },
  { webId: 'tag-jump-close', code: 30945, enumName: 'F_TAGJUMP_CLOSE', macroName: 'TagJumpClose', defaultLabel: '閉じてタグジャンプ' },
  { webId: 'tag-jump-back', code: 30941, enumName: 'F_TAGJUMPBACK', macroName: 'TagJumpBack', defaultLabel: 'タグジャンプバック' },
  { webId: 'tag-jump-list', code: 30942, enumName: 'F_TAGJUMP_LIST', macroName: 'TagJumpList', defaultLabel: 'タグジャンプリスト' },
  { webId: 'tag-file-create', code: 30943, enumName: 'F_TAGS_MAKE', macroName: 'TagsMake', defaultLabel: 'タグファイルの作成' },
  { webId: 'toggle-header', code: 30162, enumName: 'F_OPEN_HfromtoC', macroName: 'OpenHfromtoC', defaultLabel: '同名のC/C++ヘッダー(ソース)を開く' },
  { webId: 'diff-next', code: 30978, enumName: 'F_DIFF_NEXT', macroName: 'DiffNext', defaultLabel: '次の差分へ' },
  { webId: 'diff-prev', code: 30979, enumName: 'F_DIFF_PREV', macroName: 'DiffPrev', defaultLabel: '前の差分へ' },
  { webId: 'diff-clear', code: 30980, enumName: 'F_DIFF_RESET', macroName: 'DiffReset', defaultLabel: '差分表示の全解除' },
  { webId: 'bm-extract', code: 30975, enumName: 'F_BOOKMARK_PATTERN', macroName: 'BookmarkPattern', defaultLabel: 'ブックマーク行の抽出' },
  { webId: 'bookmark-view', code: 30974, enumName: 'F_BOOKMARK_VIEW', macroName: 'BookmarkView', defaultLabel: 'ブックマークの一覧' },
  { webId: 'bm-delete', code: 60006, enumName: 'F_BOOKMARK_DELETE', macroName: 'BookmarkDelete', defaultLabel: 'ブックマーク行を削除', isWebOnly: true },
  { webId: 'bm-invert', code: 60007, enumName: 'F_BOOKMARK_INVERT', macroName: 'BookmarkInvert', defaultLabel: 'ブックマークを反転', isWebOnly: true },
  { webId: 'inc-search-prev', aliases: ['isearch-prev'], code: 30982, enumName: 'F_ISEARCH_PREV', macroName: 'ISearchPrev', defaultLabel: '後方インクリメンタルサーチ' },
  { webId: 'isearch-regexp-next', code: 30983, enumName: 'F_ISEARCH_REGEXP_NEXT', macroName: 'ISearchRegExpNext', defaultLabel: '前方正規表現インクリメンタルサーチ' },
  { webId: 'isearch-regexp-prev', code: 30984, enumName: 'F_ISEARCH_REGEXP_PREV', macroName: 'ISearchRegExpPrev', defaultLabel: '後方正規表現インクリメンタルサーチ' },
  { webId: 'funclist-next', code: 30988, enumName: 'F_FUNCLIST_NEXT', macroName: 'FuncListNext', defaultLabel: '次の関数リストマークへ' },
  { webId: 'funclist-prev', code: 30989, enumName: 'F_FUNCLIST_PREV', macroName: 'FuncListPrev', defaultLabel: '前の関数リストマークへ' },
  { webId: 'file-tree', code: 30990, enumName: 'F_FILETREE', macroName: 'FileTree', defaultLabel: 'ファイルツリー表示' },

  // 設定・マクロ・ウィンドウ・ヘルプ系 (308xx / 309xx / 310xx / 311xx)
  { webId: 'type-list', code: 31110, enumName: 'F_TYPE_LIST', macroName: 'TypeList', defaultLabel: 'タイプ別設定一覧(L)...' },
  { webId: 'type-setting', aliases: ['type-settings'], code: 31111, enumName: 'F_OPTION_TYPE', macroName: 'OptionType', defaultLabel: 'タイプ別設定(Y)...' },
  { webId: 'type-setting-window', code: 31114, enumName: 'F_TYPE_WINDOW', macroName: 'TypeWindow', defaultLabel: 'タイプ別設定『ウィンドウ』' },
  { webId: 'type-setting-screen', code: 31115, enumName: 'F_TYPE_SCREEN', macroName: 'TypeScreen', defaultLabel: 'タイプ別設定『スクリーン』' },
  { webId: 'type-setting-helper', code: 31117, enumName: 'F_TYPE_HELPER', macroName: 'TypeHelper', defaultLabel: 'タイプ別設定『支援』' },
  { webId: 'type-setting-regex', code: 31118, enumName: 'F_TYPE_REGEX_KEYWORD', macroName: 'TypeRegexKeyword', defaultLabel: 'タイプ別設定『正規表現キーワード』' },
  { webId: 'type-setting-keyhelp', code: 31119, enumName: 'F_TYPE_KEYHELP', macroName: 'TypeKeyHelp', defaultLabel: 'タイプ別設定『キーワードヘルプ』' },
  { webId: 'common-setting', aliases: ['common-settings'], code: 31112, enumName: 'F_OPTION', macroName: 'OptionCommon', defaultLabel: '共通設定(C)...' },
  { webId: 'option-general', code: 32000, enumName: 'F_OPTION_GENERAL', macroName: 'OptionGeneral', defaultLabel: '共通設定『全般』' },
  { webId: 'option-window', code: 32001, enumName: 'F_OPTION_WINDOW', macroName: 'OptionWindow', defaultLabel: '共通設定『ウィンドウ』' },
  { webId: 'option-edit', code: 32002, enumName: 'F_OPTION_EDIT', macroName: 'OptionEdit', defaultLabel: '共通設定『編集』' },
  { webId: 'option-file', code: 32003, enumName: 'F_OPTION_FILE', macroName: 'OptionFile', defaultLabel: '共通設定『ファイル』' },
  { webId: 'option-backup', code: 32004, enumName: 'F_OPTION_BACKUP', macroName: 'OptionBackup', defaultLabel: '共通設定『バックアップ』' },
  { webId: 'option-format', code: 32005, enumName: 'F_OPTION_FORMAT', macroName: 'OptionFormat', defaultLabel: '共通設定『書式』' },
  { webId: 'option-grep', code: 32007, enumName: 'F_OPTION_GREP', macroName: 'OptionGrep', defaultLabel: '共通設定『Grep』' },
  { webId: 'option-keybind', code: 32008, enumName: 'F_OPTION_KEYBIND', macroName: 'OptionKeybind', defaultLabel: '共通設定『キー割り当て』' },
  { webId: 'option-custmenu', code: 32009, enumName: 'F_OPTION_CUSTMENU', macroName: 'OptionCustMenu', defaultLabel: '共通設定『カスタムメニュー』' },
  { webId: 'option-toolbar', code: 32010, enumName: 'F_OPTION_TOOLBAR', macroName: 'OptionToolbar', defaultLabel: '共通設定『ツールバー』' },
  { webId: 'option-keyword', code: 32011, enumName: 'F_OPTION_KEYWORD', macroName: 'OptionKeyword', defaultLabel: '共通設定『強調キーワード』' },
  { webId: 'option-helper', code: 32012, enumName: 'F_OPTION_HELPER', macroName: 'OptionHelper', defaultLabel: '共通設定『支援』' },
  { webId: 'option-fname', code: 32014, enumName: 'F_OPTION_FNAME', macroName: 'OptionFname', defaultLabel: '共通設定『ファイル名表示』' },
  { webId: 'option-tab', code: 32015, enumName: 'F_OPTION_TAB', macroName: 'OptionTab', defaultLabel: '共通設定『タブ』' },
  { webId: 'option-statusbar', code: 32016, enumName: 'F_OPTION_STATUSBAR', macroName: 'OptionStatusbar', defaultLabel: '共通設定『ステータスバー』' },
  { webId: 'option-plugin', code: 32017, enumName: 'F_OPTION_PLUGIN', macroName: 'OptionPlugin', defaultLabel: '共通設定『プラグイン』' },
  { webId: 'option-mainmenu', code: 32018, enumName: 'F_OPTION_MAINMENU', macroName: 'OptionMainmenu', defaultLabel: '共通設定『メインメニュー』' },
  { webId: 'font-setting', aliases: ['font-dialog'], code: 31120, enumName: 'F_FONT', macroName: 'SelectFont', defaultLabel: 'フォント設定(F)...' },
  { webId: 'font-size-up', code: 31122, enumName: 'F_SETFONTSIZEUP', macroName: 'SetFontSizeUp', defaultLabel: 'フォントサイズ拡大' },
  { webId: 'font-size-down', code: 31123, enumName: 'F_SETFONTSIZEDOWN', macroName: 'SetFontSizeDown', defaultLabel: 'フォントサイズ縮小' },
  { webId: 'wrap-toggle', code: 31140, enumName: 'F_WRAPWINDOWWIDTH', macroName: 'WrapWindowWidth', defaultLabel: '現在のウィンドウ幅で折り返し(W)' },
  { webId: 'color-settings', code: 31116, enumName: 'F_TYPE_COLOR', macroName: 'TypeColor', defaultLabel: 'カラー設定' },
  { webId: 'wrap-none', code: 31141, enumName: 'F_TMPWRAPNOWRAP', macroName: 'TmpWrapNoWrap', defaultLabel: '折り返さない' },
  { webId: 'wrap-col', aliases: ['wrap-column-count'], code: 31142, enumName: 'F_TMPWRAPSETTING', macroName: 'TmpWrapSetting', defaultLabel: '指定桁で折り返す' },
  { webId: 'wrap-right', code: 31143, enumName: 'F_TMPWRAPWINDOW', macroName: 'TmpWrapWindow', defaultLabel: '右端で折り返す' },
  { webId: 'select-count-mode', code: 31144, enumName: 'F_SELECT_COUNT_MODE', macroName: 'SelectCountMode', defaultLabel: '文字カウントの方法を取得、設定する' },
  { webId: 'toggle-toolbar', code: 31100, enumName: 'F_SHOWTOOLBAR', macroName: 'ShowToolbar', defaultLabel: 'ツールバーの表示' },
  { webId: 'toggle-fnkey', code: 31101, enumName: 'F_SHOWFUNCKEY', macroName: 'ShowFunckey', defaultLabel: 'ファンクションキーの表示' },
  { webId: 'toggle-tabbar', code: 31103, enumName: 'F_SHOWTAB', macroName: 'ShowTab', defaultLabel: 'タブバーの表示' },
  { webId: 'toggle-statusbar', code: 31102, enumName: 'F_SHOWSTATUSBAR', macroName: 'ShowStatusbar', defaultLabel: 'ステータスバーの表示' },
  { webId: 'toggle-minimap', code: 31104, enumName: 'F_SHOWMINIMAP', macroName: 'ShowMiniMap', defaultLabel: 'ミニマップの表示' },
  { webId: 'toggle-keyword-help', code: 60008, enumName: 'F_SHOWKEYHELP', macroName: 'ShowKeyHelp', defaultLabel: 'キーワードヘルプの表示', isWebOnly: true },
  { webId: 'export-ini', code: 60009, enumName: 'F_EXPORT_INI', macroName: 'ExportIni', defaultLabel: '設定エクスポート', isWebOnly: true },
  { webId: 'import-ini', code: 60010, enumName: 'F_IMPORT_INI', macroName: 'ImportIni', defaultLabel: '設定インポート', isWebOnly: true },
  { webId: 'history-manage', code: 31113, enumName: 'F_FAVORITE', macroName: 'Favorite', defaultLabel: '履歴とお気に入りの管理' },
  { webId: 'macro-rec', code: 31250, enumName: 'F_RECKEYMACRO', macroName: 'RecKeyMacro', defaultLabel: 'キーマクロの記録開始/終了(R)' },
  { webId: 'macro-save', code: 31251, enumName: 'F_SAVEKEYMACRO', macroName: 'SaveKeyMacro', defaultLabel: 'キーマクロの保存(S)...' },
  { webId: 'macro-exec', aliases: ['macro-play'], code: 31253, enumName: 'F_EXECKEYMACRO', macroName: 'ExecKeyMacro', defaultLabel: 'キーマクロの実行(E)' },
  { webId: 'macro-dialog', aliases: ['macro-load'], code: 31252, enumName: 'F_LOADKEYMACRO', macroName: 'LoadKeyMacro', defaultLabel: 'キーマクロの読み込み(L)...' },
  { webId: 'macro-manage', code: 31254, enumName: 'F_EXECEXTMACRO', macroName: 'ExecExtMacro', defaultLabel: '名前を指定してマクロ実行' },
  { webId: 'macro-register', code: 32013, enumName: 'F_OPTION_MACRO', macroName: 'OptionMacro', defaultLabel: 'マクロ登録' },
  { webId: 'external-tool', code: 31270, enumName: 'F_EXECMD_DIALOG', macroName: 'ExecCommandDialog', defaultLabel: '外部コマンド実行' },
  { webId: 'redraw', code: 31360, enumName: 'F_REDRAW', macroName: 'ReDraw', defaultLabel: '再描画' },
  { webId: 'win-output', code: 31370, enumName: 'F_WIN_OUTPUT', macroName: 'WinOutput', defaultLabel: 'アウトプットウィンドウ表示' },
  { webId: 'next-tab', code: 31340, enumName: 'F_NEXTWINDOW', macroName: 'NextWindow', defaultLabel: '次のウィンドウ(N)' },
  { webId: 'win-list', code: 31336, enumName: 'F_WINLIST', macroName: 'WinList', defaultLabel: 'ウィンドウ一覧' },
  { webId: 'dlg-win-list', code: 31337, enumName: 'F_DLGWINLIST', macroName: 'WindowList', defaultLabel: 'ウィンドウ一覧ダイアログ' },
  { webId: 'menu-rbutton', code: 31580, enumName: 'F_MENU_RBUTTON', macroName: 'RMenu', defaultLabel: '右クリックメニュー' },
  { webId: 'win-close', code: 31320, enumName: 'F_WINCLOSE', macroName: 'WinClose', defaultLabel: '閉じる' },
  { webId: 'group-close', code: 31380, enumName: 'F_GROUPCLOSE', macroName: 'GroupClose', defaultLabel: 'グループを閉じる' },
  { webId: 'next-group', code: 31381, enumName: 'F_NEXTGROUP', macroName: 'NextGroup', defaultLabel: '次のグループ' },
  { webId: 'prev-group', code: 31382, enumName: 'F_PREVGROUP', macroName: 'PrevGroup', defaultLabel: '前のグループ' },
  { webId: 'tab-move-right', code: 31383, enumName: 'F_TAB_MOVERIGHT', macroName: 'TabMoveRight', defaultLabel: 'タブを右に移動' },
  { webId: 'tab-move-left', code: 31384, enumName: 'F_TAB_MOVELEFT', macroName: 'TabMoveLeft', defaultLabel: 'タブを左に移動' },
  { webId: 'tab-separate', code: 31385, enumName: 'F_TAB_SEPARATE', macroName: 'TabSeparate', defaultLabel: '新規グループ' },
  { webId: 'tab-joint-next', code: 31386, enumName: 'F_TAB_JOINTNEXT', macroName: 'TabJointNext', defaultLabel: '次のグループに移動' },
  { webId: 'tab-joint-prev', code: 31387, enumName: 'F_TAB_JOINTPREV', macroName: 'TabJointPrev', defaultLabel: '前のグループに移動' },
  { webId: 'tab-close-other', code: 31388, enumName: 'F_TAB_CLOSEOTHER', macroName: 'TabCloseOther', defaultLabel: 'このタブ以外を閉じる' },
  { webId: 'tab-close-left', code: 31389, enumName: 'F_TAB_CLOSELEFT', macroName: 'TabCloseLeft', defaultLabel: '左をすべて閉じる' },
  { webId: 'tab-close-right', code: 31390, enumName: 'F_TAB_CLOSERIGHT', macroName: 'TabCloseRight', defaultLabel: '右をすべて閉じる' },
  { webId: 'toggle-key-search', code: 31431, enumName: 'F_TOGGLE_KEY_SEARCH', macroName: 'ToggleKeyHelpSearch', defaultLabel: 'キーワードヘルプ自動表示' },
  { webId: 'menu-allfunc', code: 31445, enumName: 'F_MENU_ALLFUNC', macroName: 'MenuAllFunc', defaultLabel: 'コマンド一覧' },
  { webId: 'cust-menu-1', code: 31501, enumName: 'F_CUSTMENU_1', macroName: 'CustMenu1', defaultLabel: 'カスタムメニュー1' },
  { webId: 'cust-menu-2', code: 31502, enumName: 'F_CUSTMENU_2', macroName: 'CustMenu2', defaultLabel: 'カスタムメニュー2' },
  { webId: 'cust-menu-3', code: 31503, enumName: 'F_CUSTMENU_3', macroName: 'CustMenu3', defaultLabel: 'カスタムメニュー3' },
  { webId: 'cust-menu-4', code: 31504, enumName: 'F_CUSTMENU_4', macroName: 'CustMenu4', defaultLabel: 'カスタムメニュー4' },
  { webId: 'cust-menu-5', code: 31505, enumName: 'F_CUSTMENU_5', macroName: 'CustMenu5', defaultLabel: 'カスタムメニュー5' },
  { webId: 'cust-menu-6', code: 31506, enumName: 'F_CUSTMENU_6', macroName: 'CustMenu6', defaultLabel: 'カスタムメニュー6' },
  { webId: 'cust-menu-7', code: 31507, enumName: 'F_CUSTMENU_7', macroName: 'CustMenu7', defaultLabel: 'カスタムメニュー7' },
  { webId: 'cust-menu-8', code: 31508, enumName: 'F_CUSTMENU_8', macroName: 'CustMenu8', defaultLabel: 'カスタムメニュー8' },
  { webId: 'cust-menu-9', code: 31509, enumName: 'F_CUSTMENU_9', macroName: 'CustMenu9', defaultLabel: 'カスタムメニュー9' },
  { webId: 'cust-menu-10', code: 31510, enumName: 'F_CUSTMENU_10', macroName: 'CustMenu10', defaultLabel: 'カスタムメニュー10' },
  { webId: 'cust-menu-11', code: 31511, enumName: 'F_CUSTMENU_11', macroName: 'CustMenu11', defaultLabel: 'カスタムメニュー11' },
  { webId: 'cust-menu-12', code: 31512, enumName: 'F_CUSTMENU_12', macroName: 'CustMenu12', defaultLabel: 'カスタムメニュー12' },
  { webId: 'cust-menu-13', code: 31513, enumName: 'F_CUSTMENU_13', macroName: 'CustMenu13', defaultLabel: 'カスタムメニュー13' },
  { webId: 'cust-menu-14', code: 31514, enumName: 'F_CUSTMENU_14', macroName: 'CustMenu14', defaultLabel: 'カスタムメニュー14' },
  { webId: 'cust-menu-15', code: 31515, enumName: 'F_CUSTMENU_15', macroName: 'CustMenu15', defaultLabel: 'カスタムメニュー15' },
  { webId: 'cust-menu-16', code: 31516, enumName: 'F_CUSTMENU_16', macroName: 'CustMenu16', defaultLabel: 'カスタムメニュー16' },
  { webId: 'cust-menu-17', code: 31517, enumName: 'F_CUSTMENU_17', macroName: 'CustMenu17', defaultLabel: 'カスタムメニュー17' },
  { webId: 'cust-menu-18', code: 31518, enumName: 'F_CUSTMENU_18', macroName: 'CustMenu18', defaultLabel: 'カスタムメニュー18' },
  { webId: 'cust-menu-19', code: 31519, enumName: 'F_CUSTMENU_19', macroName: 'CustMenu19', defaultLabel: 'カスタムメニュー19' },
  { webId: 'cust-menu-20', code: 31520, enumName: 'F_CUSTMENU_20', macroName: 'CustMenu20', defaultLabel: 'カスタムメニュー20' },
  { webId: 'cust-menu-21', code: 31521, enumName: 'F_CUSTMENU_21', macroName: 'CustMenu21', defaultLabel: 'カスタムメニュー21' },
  { webId: 'cust-menu-22', code: 31522, enumName: 'F_CUSTMENU_22', macroName: 'CustMenu22', defaultLabel: 'カスタムメニュー22' },
  { webId: 'cust-menu-23', code: 31523, enumName: 'F_CUSTMENU_23', macroName: 'CustMenu23', defaultLabel: 'カスタムメニュー23' },
  { webId: 'cust-menu-24', code: 31524, enumName: 'F_CUSTMENU_24', macroName: 'CustMenu24', defaultLabel: 'カスタムメニュー24' },
  { webId: 'prev-tab', code: 31341, enumName: 'F_PREVWINDOW', macroName: 'PrevWindow', defaultLabel: '前のウィンドウ(P)' },
  { webId: 'split-v', aliases: ['win-vsplit', 'split-v-toggle'], code: 31310, enumName: 'F_SPLIT_V', macroName: 'SplitWinV', defaultLabel: '上下に分割(H)' },
  { webId: 'split-h', aliases: ['win-hsplit', 'split-h-toggle'], code: 31311, enumName: 'F_SPLIT_H', macroName: 'SplitWinH', defaultLabel: '左右に分割(V)' },
  { webId: 'split-vh', aliases: ['split-quad'], code: 31312, enumName: 'F_SPLIT_VH', macroName: 'SplitWinVH', defaultLabel: '縦横に分割(T)' },
  { webId: 'tile-v', code: 31331, enumName: 'F_TILE_V', macroName: 'TileWinV', defaultLabel: '上下に並べて表示' },
  { webId: 'tile-h', code: 31332, enumName: 'F_TILE_H', macroName: 'TileWinH', defaultLabel: '左右に並べて表示' },
  { webId: 'split-clear', aliases: ['win-close-split'], code: 60011, enumName: 'F_SPLIT_CLEAR', macroName: 'SplitClear', defaultLabel: '分割解除', isWebOnly: true },
  { webId: 'command-list', code: 60012, enumName: 'F_COMMANDLIST', macroName: 'CommandList', defaultLabel: 'コマンド一覧', isWebOnly: true },
  { webId: 'about', code: 31455, enumName: 'F_ABOUT', macroName: 'About', defaultLabel: 'バージョン情報' },
];

const BY_WEB_ID = new Map<string, SakuraFunctionEntry>();
const BY_CODE = new Map<number, SakuraFunctionEntry>();
const BY_ENUM_UPPER = new Map<string, SakuraFunctionEntry>();
const BY_MACRO_LOWER = new Map<string, SakuraFunctionEntry>();

for (const entry of SAKURA_FUNCTION_TABLE) {
  BY_WEB_ID.set(entry.webId.toLowerCase(), entry);
  if (entry.aliases) {
    for (const alias of entry.aliases) {
      BY_WEB_ID.set(alias.toLowerCase(), entry);
    }
  }
  BY_CODE.set(entry.code, entry);
  BY_ENUM_UPPER.set(entry.enumName.toUpperCase(), entry);
  BY_MACRO_LOWER.set(entry.macroName.toLowerCase(), entry);
}

export function webIdToSakuraEntry(webId: string): SakuraFunctionEntry | undefined {
  return BY_WEB_ID.get((webId || '').trim().toLowerCase());
}

export function sakuraTokenToWebEntry(token: string | number): SakuraFunctionEntry | undefined {
  if (typeof token === 'number') {
    return BY_CODE.get(token);
  }
  const trimmed = (token || '').trim();
  if (!trimmed || trimmed === '0') return undefined;
  if (/^\d+$/.test(trimmed)) {
    return BY_CODE.get(parseInt(trimmed, 10));
  }
  const byEnum = BY_ENUM_UPPER.get(trimmed.toUpperCase());
  if (byEnum) return byEnum;
  const byMacro = BY_MACRO_LOWER.get(trimmed.toLowerCase());
  if (byMacro) return byMacro;
  return BY_WEB_ID.get(trimmed.toLowerCase());
}

/**
 * メニューラベルからアクセスキー1文字を抽出 (例: "ファイル(F)" -> "F", "&File" -> "F")
 */
export function extractMenuAccessKey(label: string): string {
  const paren = label.match(/\(([A-Za-z0-9])\)/);
  if (paren) return paren[1].toUpperCase();
  const amp = label.match(/&([A-Za-z0-9])/);
  if (amp) return amp[1].toUpperCase();
  return '';
}

/**
 * Win32 仮想キーコード <-> キー名称マッピング (.key ファイル Ver2 用)
 */
const VK_NAME_TO_CODE: Record<string, number> = {
  BACKSPACE: 0x0008,
  BKSP: 0x0008,
  TAB: 0x0009,
  ENTER: 0x000d,
  RETURN: 0x000d,
  ESC: 0x001b,
  ESCAPE: 0x001b,
  SPACE: 0x0020,
  PAGEUP: 0x0021,
  PGUP: 0x0021,
  PAGEDOWN: 0x0022,
  PGDN: 0x0022,
  END: 0x0023,
  HOME: 0x0024,
  LEFT: 0x0025,
  UP: 0x0026,
  RIGHT: 0x0027,
  DOWN: 0x0028,
  INSERT: 0x002d,
  INS: 0x002d,
  DELETE: 0x002e,
  DEL: 0x002e,
  F1: 0x0070, F2: 0x0071, F3: 0x0072, F4: 0x0073,
  F5: 0x0074, F6: 0x0075, F7: 0x0076, F8: 0x0077,
  F9: 0x0078, F10: 0x0079, F11: 0x007a, F12: 0x007b,
  // 日本語 106/109 キーボード配列準拠の Win32 OEM 仮想キーコード
  ':': 0x00ba,
  ';': 0x00bb,
  ',': 0x00bc,
  '-': 0x00bd,
  '.': 0x00be,
  '/': 0x00bf,
  '@': 0x00c0,
  '[': 0x00db,
  '\\': 0x00dc,
  ']': 0x00dd,
  '^': 0x00de,
  '\\_': 0x00e2,
};

/**
 * 日本語 106/109 キーボードで Shift と組み合わせて入力される記号（'-' 等との 0x00BD 衝突を防止）
 */
const SHIFTED_OEM_KEY_TO_VK: Record<string, number> = {
  '=': 0x00bd, // Shift + '-'
  '+': 0x00bb, // Shift + ';'
  '~': 0x00de, // Shift + '^'
  '`': 0x00c0, // Shift + '@'
};

const VK_CODE_TO_LABEL: Record<number, string> = {
  0x0008: 'BkSp',
  0x0009: 'Tab',
  0x000d: 'Enter',
  0x001b: 'Esc',
  0x0020: 'Space',
  0x0021: 'PgUp',
  0x0022: 'PgDn',
  0x0023: 'End',
  0x0024: 'Home',
  0x0025: 'Left',
  0x0026: 'Up',
  0x0027: 'Right',
  0x0028: 'Down',
  0x002d: 'Ins',
  0x002e: 'Del',
  0x0070: 'F1', 0x0071: 'F2', 0x0072: 'F3', 0x0073: 'F4',
  0x0074: 'F5', 0x0075: 'F6', 0x0076: 'F7', 0x0077: 'F8',
  0x0078: 'F9', 0x0079: 'F10', 0x007a: 'F11', 0x007b: 'F12',
  // 日本語 106/109 OEM 記号キー
  0x00ba: ':',
  0x00bb: ';',
  0x00bc: ',',
  0x00bd: '-',
  0x00be: '.',
  0x00bf: '/',
  0x00c0: '@',
  0x00db: '[',
  0x00dc: '\\',
  0x00dd: ']',
  0x00de: '^',
  0x00e2: '\\_',
};

export interface ParsedShortcut {
  vkCode: number;
  keyLabel: string;
  /** 本家 Ver2 の 8 修飾スロット index: bit0=Shift(1), bit1=Ctrl(2), bit2=Alt(4) -> 0..7 */
  modIndex: number;
}

export function parseShortcutToSakuraVk(shortcut: string): ParsedShortcut | null {
  const raw = (shortcut || '').trim();
  if (!raw) return null;

  let parts: string[];
  if (raw === '+') {
    parts = ['+'];
  } else if (/\+\s*\+$/.test(raw)) {
    const lastPlusIdx = raw.lastIndexOf('+');
    parts = raw
      .slice(0, lastPlusIdx)
      .split('+')
      .map((p) => p.trim())
      .filter(Boolean);
    parts.push('+');
  } else {
    parts = raw
      .split('+')
      .map((p) => p.trim())
      .filter(Boolean);
  }
  if (parts.length === 0) return null;

  let shift = false;
  let ctrl = false;
  let alt = false;
  let keyToken = '';

  for (const part of parts) {
    const up = part.toUpperCase();
    if (up === 'SHIFT') shift = true;
    else if (up === 'CTRL' || up === 'CONTROL') ctrl = true;
    else if (up === 'ALT') alt = true;
    else keyToken = part;
  }

  if (!keyToken) return null;
  const upKey = keyToken.toUpperCase();

  let vkCode: number | undefined;
  let keyLabel = keyToken;

  if (upKey.length === 1 && /^[A-Z0-9]$/.test(upKey)) {
    vkCode = upKey.charCodeAt(0);
    keyLabel = upKey;
  } else if (VK_NAME_TO_CODE[upKey] !== undefined) {
    vkCode = VK_NAME_TO_CODE[upKey];
    keyLabel = VK_CODE_TO_LABEL[vkCode] || keyToken;
  } else if (SHIFTED_OEM_KEY_TO_VK[keyToken] !== undefined) {
    vkCode = SHIFTED_OEM_KEY_TO_VK[keyToken];
    shift = true;
    keyLabel = VK_CODE_TO_LABEL[vkCode] || keyToken;
  }

  if (vkCode === undefined) return null;
  const modIndex = (shift ? 1 : 0) | (ctrl ? 2 : 0) | (alt ? 4 : 0);
  return { vkCode, keyLabel, modIndex };
}

export function sakuraVkToShortcutString(vkCode: number, modIndex: number, fallbackLabel?: string): string | null {
  let keyName: string | undefined;
  if ((vkCode >= 0x30 && vkCode <= 0x39) || (vkCode >= 0x41 && vkCode <= 0x5a)) {
    keyName = String.fromCharCode(vkCode);
  } else {
    keyName = VK_CODE_TO_LABEL[vkCode] || (fallbackLabel && fallbackLabel.trim() ? fallbackLabel.trim() : undefined);
  }
  if (!keyName) return null;

  const mods: string[] = [];
  if (modIndex & 1) mods.push('Shift');
  if (modIndex & 2) mods.push('Ctrl');
  if (modIndex & 4) mods.push('Alt');
  mods.push(keyName);
  return mods.join('+');
}

/**
 * ショートカット表記の修飾キー順（Shift+Ctrl+S vs Ctrl+Shift+S 等）を正規化して比較可能にする
 */
export function normalizeShortcutCombo(shortcut: string): string {
  const parts = (shortcut || '')
    .split('+')
    .map((p) => p.trim().toUpperCase())
    .filter(Boolean);
  if (parts.length === 0) return '';
  let ctrl = false;
  let alt = false;
  let shift = false;
  let key = '';
  for (const p of parts) {
    if (p === 'CTRL' || p === 'CONTROL') ctrl = true;
    else if (p === 'ALT') alt = true;
    else if (p === 'SHIFT') shift = true;
    else if (p === 'ESCAPE') key = 'ESC';
    else if (p === 'INS') key = 'INSERT';
    else if (p === 'DEL') key = 'DELETE';
    else key = p;
  }
  const out: string[] = [];
  if (ctrl) out.push('CTRL');
  if (alt) out.push('ALT');
  if (shift) out.push('SHIFT');
  if (key) out.push(key);
  return out.join('+');
}
