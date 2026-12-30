# マクロ API 対応一覧（本家 Ver. 2.4.3 比較）

- 一次情報: `sakura-editor/sakura` タグ `v2.4.3` / `sakura_core/macro/CSMacroMgr.cpp`
- 抽出定義数（英字・`_` 始まり）: **383** 名（同名実装: **144** 名 / **37.6%**、未実装: **239** 名）
- 分母注記: 数字始まりの旧名称 **6** 名（`1PageUp`, `1PageDown`, `1PageUp_Sel`, `1PageDown_Sel`, `1PageUp_BoxSel`, `1PageDown_BoxSel`）を含めた場合は **389** 名（同名実装 **144/389 = 37.0%**）。本表は JS 識別子として有効な **383** 名を基準分母としています（前回 `124` 時点では `124/383 = 32.4%`、`124/389 = 31.9%`）。
- セキュリティ方針: マクロは隔離 iframe + CSP + Web Worker 内で実行。累積文字数増加上限（1,000,000 文字）および操作回数上限（10,000 回）を適用。
- 注記: `ChangeWrapColumn` / `ChangeWrapColm` はアクティブなタイプ別設定の `wrapConfig.wrapColumn` を更新するため、設定保存時は恒久反映されます。`StatusMsg` は既存のステータスバー通知（`showStatusNotification`）をそのまま利用し、一定時間で自動消去されます。

## 凡例
- `実装済み`: `src/core/macro/MacroEngine.ts` に同名ハンドラが存在
- `未実装`: 今後段階的に拡充候補（優先度 A/B）
- `未対応(C: ...)`: ブラウザ・セキュリティ制約のため見送り（見せかけの成功は返さない）

| 本家 API 名 | 機能コード (`F_*`) | 状態 |
| :--- | :--- | :--- |
| `FileNew` | `F_FILENEW` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileOpen` | `F_FILEOPEN` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileSave` | `F_FILESAVE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileSaveAll` | `F_FILESAVEALL` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileSaveAsDialog` | `F_FILESAVEAS_DIALOG` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileSaveAs` | `F_FILESAVEAS` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileClose` | `F_FILECLOSE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileCloseOpen` | `F_FILECLOSE_OPEN` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileReopen` | `F_FILE_REOPEN` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileReopenSJIS` | `F_FILE_REOPEN_SJIS` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileReopenJIS` | `F_FILE_REOPEN_JIS` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileReopenEUC` | `F_FILE_REOPEN_EUC` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileReopenLatin1` | `F_FILE_REOPEN_LATIN1` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileReopenUNICODE` | `F_FILE_REOPEN_UNICODE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileReopenUNICODEBE` | `F_FILE_REOPEN_UNICODEBE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileReopenUTF8` | `F_FILE_REOPEN_UTF8` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileReopenCESU8` | `F_FILE_REOPEN_CESU8` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileReopenUTF7` | `F_FILE_REOPEN_UTF7` | 未対応(C: ブラウザ/セキュリティ制約) |
| `Print` | `F_PRINT` | 未対応(C: ブラウザ/セキュリティ制約) |
| `PrintDialog` | `F_PRINT_DIALOG` | 未対応(C: ブラウザ/セキュリティ制約) |
| `PrintPreview` | `F_PRINT_PREVIEW` | 未対応(C: ブラウザ/セキュリティ制約) |
| `PrintPageSetup` | `F_PRINT_PAGESETUP` | 未対応(C: ブラウザ/セキュリティ制約) |
| `OpenHfromtoC` | `F_OPEN_HfromtoC` | 未対応(C: ブラウザ/セキュリティ制約) |
| `OpenHHpp` | `F_OPEN_HHPP` | 未対応(C: ブラウザ/セキュリティ制約) |
| `OpenCCpp` | `F_OPEN_CCPP` | 未対応(C: ブラウザ/セキュリティ制約) |
| `ActivateSQLPLUS` | `F_ACTIVATE_SQLPLUS` | 未対応(C: ブラウザ/セキュリティ制約) |
| `ExecSQLPLUS` | `F_PLSQL_COMPILE_ON_SQLPLUS` | 未対応(C: ブラウザ/セキュリティ制約) |
| `Browse` | `F_BROWSE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `ViewMode` | `F_VIEWMODE` | 未実装 |
| `ReadOnly` | `F_VIEWMODE` | 未実装 |
| `PropertyFile` | `F_PROPERTY_FILE` | 未実装 |
| `ExitAllEditors` | `F_EXITALLEDITORS` | 未対応(C: ブラウザ/セキュリティ制約) |
| `ExitAll` | `F_EXITALL` | 未対応(C: ブラウザ/セキュリティ制約) |
| `PutFile` | `F_PUTFILE` | 未実装 |
| `InsFile` | `F_INSFILE` | 未実装 |
| `Char` | `F_WCHAR` | 実装済み |
| `CharIme` | `F_IME_CHAR` | 実装済み |
| `Undo` | `F_UNDO` | 実装済み |
| `Redo` | `F_REDO` | 実装済み |
| `Delete` | `F_DELETE` | 実装済み |
| `DeleteBack` | `F_DELETE_BACK` | 実装済み |
| `WordDeleteToStart` | `F_WordDeleteToStart` | 実装済み |
| `WordDeleteToEnd` | `F_WordDeleteToEnd` | 実装済み |
| `WordCut` | `F_WordCut` | 実装済み |
| `WordDelete` | `F_WordDelete` | 実装済み |
| `LineCutToStart` | `F_LineCutToStart` | 実装済み |
| `LineCutToEnd` | `F_LineCutToEnd` | 実装済み |
| `LineDeleteToStart` | `F_LineDeleteToStart` | 実装済み |
| `LineDeleteToEnd` | `F_LineDeleteToEnd` | 実装済み |
| `CutLine` | `F_CUT_LINE` | 実装済み |
| `DeleteLine` | `F_DELETE_LINE` | 実装済み |
| `DuplicateLine` | `F_DUPLICATELINE` | 実装済み |
| `IndentTab` | `F_INDENT_TAB` | 実装済み |
| `UnindentTab` | `F_UNINDENT_TAB` | 実装済み |
| `IndentSpace` | `F_INDENT_SPACE` | 実装済み |
| `UnindentSpace` | `F_UNINDENT_SPACE` | 実装済み |
| `WordReference` | `F_WORDSREFERENCE` | 未実装 |
| `LTrim` | `F_LTRIM` | 実装済み |
| `RTrim` | `F_RTRIM` | 実装済み |
| `SortAsc` | `F_SORT_ASC` | 実装済み |
| `SortDesc` | `F_SORT_DESC` | 実装済み |
| `Merge` | `F_MERGE` | 実装済み |
| `Up` | `F_UP` | 実装済み |
| `Down` | `F_DOWN` | 実装済み |
| `Left` | `F_LEFT` | 実装済み |
| `Right` | `F_RIGHT` | 実装済み |
| `Up2` | `F_UP2` | 実装済み |
| `Down2` | `F_DOWN2` | 実装済み |
| `WordLeft` | `F_WORDLEFT` | 実装済み |
| `WordRight` | `F_WORDRIGHT` | 実装済み |
| `GoLineTop` | `F_GOLINETOP` | 実装済み |
| `GoLineEnd` | `F_GOLINEEND` | 実装済み |
| `HalfPageUp` | `F_HalfPageUp` | 実装済み |
| `HalfPageDown` | `F_HalfPageDown` | 実装済み |
| `PageUp` | `F_1PageUp` | 実装済み |
| `PageDown` | `F_1PageDown` | 実装済み |
| `GoFileTop` | `F_GOFILETOP` | 実装済み |
| `GoFileEnd` | `F_GOFILEEND` | 実装済み |
| `CurLineCenter` | `F_CURLINECENTER` | 実装済み |
| `CurLineTop` | `F_CURLINETOP` | 実装済み |
| `CurLineBottom` | `F_CURLINEBOTTOM` | 実装済み |
| `MoveHistPrev` | `F_JUMPHIST_PREV` | 未実装 |
| `MoveHistNext` | `F_JUMPHIST_NEXT` | 未実装 |
| `MoveHistSet` | `F_JUMPHIST_SET` | 未実装 |
| `F_WndScrollDown` | `F_WndScrollDown` | 未実装 |
| `F_WndScrollUp` | `F_WndScrollUp` | 未実装 |
| `GoNextParagraph` | `F_GONEXTPARAGRAPH` | 実装済み |
| `GoPrevParagraph` | `F_GOPREVPARAGRAPH` | 実装済み |
| `GoModifyLineNext` | `F_MODIFYLINE_NEXT` | 未実装 |
| `GoModifyLinePrev` | `F_MODIFYLINE_PREV` | 未実装 |
| `MoveCursor` | `F_MOVECURSOR` | 実装済み |
| `MoveCursorLayout` | `F_MOVECURSORLAYOUT` | 未実装 |
| `WheelUp` | `F_WHEELUP` | 未実装 |
| `WheelDown` | `F_WHEELDOWN` | 未実装 |
| `WheelLeft` | `F_WHEELLEFT` | 未実装 |
| `WheelRight` | `F_WHEELRIGHT` | 未実装 |
| `WheelPageUp` | `F_WHEELPAGEUP` | 未実装 |
| `WheelPageDown` | `F_WHEELPAGEDOWN` | 未実装 |
| `WheelPageLeft` | `F_WHEELPAGELEFT` | 未実装 |
| `WheelPageRight` | `F_WHEELPAGERIGHT` | 未実装 |
| `SelectWord` | `F_SELECTWORD` | 実装済み |
| `SelectAll` | `F_SELECTALL` | 実装済み |
| `SelectLine` | `F_SELECTLINE` | 実装済み |
| `BeginSelect` | `F_BEGIN_SEL` | 実装済み |
| `Up_Sel` | `F_UP_SEL` | 実装済み |
| `Down_Sel` | `F_DOWN_SEL` | 実装済み |
| `Left_Sel` | `F_LEFT_SEL` | 実装済み |
| `Right_Sel` | `F_RIGHT_SEL` | 実装済み |
| `Up2_Sel` | `F_UP2_SEL` | 実装済み |
| `Down2_Sel` | `F_DOWN2_SEL` | 実装済み |
| `WordLeft_Sel` | `F_WORDLEFT_SEL` | 実装済み |
| `WordRight_Sel` | `F_WORDRIGHT_SEL` | 実装済み |
| `GoLineTop_Sel` | `F_GOLINETOP_SEL` | 実装済み |
| `GoLineEnd_Sel` | `F_GOLINEEND_SEL` | 実装済み |
| `HalfPageUp_Sel` | `F_HalfPageUp_Sel` | 実装済み |
| `HalfPageDown_Sel` | `F_HalfPageDown_Sel` | 実装済み |
| `PageUp_Sel` | `F_1PageUp_Sel` | 実装済み |
| `PageDown_Sel` | `F_1PageDown_Sel` | 実装済み |
| `GoFileTop_Sel` | `F_GOFILETOP_SEL` | 実装済み |
| `GoFileEnd_Sel` | `F_GOFILEEND_SEL` | 実装済み |
| `GoNextParagraph_Sel` | `F_GONEXTPARAGRAPH_SEL` | 実装済み |
| `GoPrevParagraph_Sel` | `F_GOPREVPARAGRAPH_SEL` | 実装済み |
| `GoModifyLineNext_Sel` | `F_MODIFYLINE_NEXT_SEL` | 未実装 |
| `GoModifyLinePrev_Sel` | `F_MODIFYLINE_PREV_SEL` | 未実装 |
| `BeginBoxSelect` | `F_BEGIN_BOX` | 実装済み |
| `Up_BoxSel` | `F_UP_BOX` | 未実装 |
| `Down_BoxSel` | `F_DOWN_BOX` | 未実装 |
| `Left_BoxSel` | `F_LEFT_BOX` | 未実装 |
| `Right_BoxSel` | `F_RIGHT_BOX` | 未実装 |
| `Up2_BoxSel` | `F_UP2_BOX` | 未実装 |
| `Down2_BoxSel` | `F_DOWN2_BOX` | 未実装 |
| `WordLeft_BoxSel` | `F_WORDLEFT_BOX` | 未実装 |
| `WordRight_BoxSel` | `F_WORDRIGHT_BOX` | 未実装 |
| `GoLogicalLineTop_BoxSel` | `F_GOLOGICALLINETOP_BOX` | 未実装 |
| `GoLineTop_BoxSel` | `F_GOLINETOP_BOX` | 未実装 |
| `GoLineEnd_BoxSel` | `F_GOLINEEND_BOX` | 未実装 |
| `HalfPageUp_BoxSel` | `F_HalfPageUp_BOX` | 未実装 |
| `HalfPageDown_BoxSel` | `F_HalfPageDown_BOX` | 未実装 |
| `PageUp_BoxSel` | `F_1PageUp_BOX` | 未実装 |
| `PageDown_BoxSel` | `F_1PageDown_BOX` | 未実装 |
| `GoFileTop_BoxSel` | `F_GOFILETOP_BOX` | 未実装 |
| `GoFileEnd_BoxSel` | `F_GOFILEEND_BOX` | 未実装 |
| `Cut` | `F_CUT` | 実装済み |
| `Copy` | `F_COPY` | 実装済み |
| `Paste` | `F_PASTE` | 実装済み |
| `CopyAddCRLF` | `F_COPY_ADDCRLF` | 実装済み |
| `CopyCRLF` | `F_COPY_CRLF` | 実装済み |
| `PasteBox` | `F_PASTEBOX` | 未実装 |
| `InsBoxText` | `F_INSBOXTEXT` | 未実装 |
| `InsText` | `F_INSTEXT_W` | 実装済み |
| `AddTail` | `F_ADDTAIL_W` | 実装済み |
| `CopyLines` | `F_COPYLINES` | 実装済み |
| `CopyLinesAsPassage` | `F_COPYLINESASPASSAGE` | 実装済み |
| `CopyLinesWithLineNumber` | `F_COPYLINESWITHLINENUMBER` | 実装済み |
| `CopyColorHtml` | `F_COPY_COLOR_HTML` | 未実装 |
| `CopyColorHtmlWithLineNumber` | `F_COPY_COLOR_HTML_LINENUMBER` | 未実装 |
| `CopyPath` | `F_COPYPATH` | 未対応(C: ブラウザ/File System Access APIではOSフルパス非公開・ファイル名のみの部分実装は意味不一致のため見送り) |
| `CopyDirPath` | `F_COPYDIRPATH` | 未対応(C: ブラウザ/File System Access APIではOS親ディレクトリパス非公開のため見送り) |
| `CopyFilename` | `F_COPYFNAME` | 実装済み |
| `CopyTag` | `F_COPYTAG` | 未実装 |
| `CopyKeyBindList` | `F_CREATEKEYBINDLIST` | 未実装 |
| `InsertDate` | `F_INS_DATE` | 実装済み |
| `InsertTime` | `F_INS_TIME` | 実装済み |
| `CtrlCodeDialog` | `F_CTRL_CODE_DIALOG` | 未実装 |
| `CtrlCode` | `F_CTRL_CODE` | 未実装 |
| `InsertFileUsedRecently` | `F_INS_FILE_USED_RECENTLY` | 未実装 |
| `InsertFolderUsedRecently` | `F_INS_FOLDER_USED_RECENTLY` | 未実装 |
| `ToLower` | `F_TOLOWER` | 実装済み |
| `ToUpper` | `F_TOUPPER` | 実装済み |
| `ToHankaku` | `F_TOHANKAKU` | 実装済み |
| `ToHankata` | `F_TOHANKATA` | 実装済み |
| `ToZenEi` | `F_TOZENEI` | 実装済み |
| `ToHanEi` | `F_TOHANEI` | 実装済み |
| `ToZenKata` | `F_TOZENKAKUKATA` | 実装済み |
| `ToZenHira` | `F_TOZENKAKUHIRA` | 実装済み |
| `HanKataToZenKata` | `F_HANKATATOZENKATA` | 実装済み |
| `HanKataToZenHira` | `F_HANKATATOZENHIRA` | 実装済み |
| `TABToSPACE` | `F_TABTOSPACE` | 実装済み |
| `SPACEToTAB` | `F_SPACETOTAB` | 実装済み |
| `AutoToSJIS` | `F_CODECNV_AUTO2SJIS` | 未実装 |
| `JIStoSJIS` | `F_CODECNV_EMAIL` | 未実装 |
| `EUCtoSJIS` | `F_CODECNV_EUC2SJIS` | 未実装 |
| `CodeCnvUNICODEtoSJIS` | `F_CODECNV_UNICODE2SJIS` | 未実装 |
| `CodeCnvUNICODEBEtoSJIS` | `F_CODECNV_UNICODEBE2SJIS` | 未実装 |
| `UTF8toSJIS` | `F_CODECNV_UTF82SJIS` | 未実装 |
| `UTF7toSJIS` | `F_CODECNV_UTF72SJIS` | 未実装 |
| `SJIStoJIS` | `F_CODECNV_SJIS2JIS` | 未実装 |
| `SJIStoEUC` | `F_CODECNV_SJIS2EUC` | 未実装 |
| `SJIStoUTF8` | `F_CODECNV_SJIS2UTF8` | 未実装 |
| `SJIStoUTF7` | `F_CODECNV_SJIS2UTF7` | 未実装 |
| `Base64Decode` | `F_BASE64DECODE` | 未実装 |
| `Uudecode` | `F_UUDECODE` | 未実装 |
| `SearchDialog` | `F_SEARCH_DIALOG` | 未実装 |
| `SearchNext` | `F_SEARCH_NEXT` | 実装済み |
| `SearchPrev` | `F_SEARCH_PREV` | 実装済み |
| `ReplaceDialog` | `F_REPLACE_DIALOG` | 未実装 |
| `Replace` | `F_REPLACE` | 実装済み |
| `ReplaceAll` | `F_REPLACE_ALL` | 実装済み |
| `SearchClearMark` | `F_SEARCH_CLEARMARK` | 実装済み |
| `SearchStartPos` | `F_JUMP_SRCHSTARTPOS` | 未実装 |
| `Grep` | `F_GREP` | 未対応(C: ブラウザ/セキュリティ制約) |
| `GrepReplace` | `F_GREP_REPLACE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `Jump` | `F_JUMP` | 実装済み |
| `Outline` | `F_OUTLINE` | 未実装 |
| `TagJump` | `F_TAGJUMP` | 未実装 |
| `TagJumpBack` | `F_TAGJUMPBACK` | 未実装 |
| `TagMake` | `F_TAGS_MAKE` | 未実装 |
| `DirectTagJump` | `F_DIRECT_TAGJUMP` | 未実装 |
| `KeywordTagJump` | `F_TAGJUMP_KEYWORD` | 未実装 |
| `Compare` | `F_COMPARE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `DiffDialog` | `F_DIFF_DIALOG` | 未対応(C: ブラウザ/セキュリティ制約) |
| `Diff` | `F_DIFF` | 未対応(C: ブラウザ/セキュリティ制約) |
| `DiffNext` | `F_DIFF_NEXT` | 未対応(C: ブラウザ/セキュリティ制約) |
| `DiffPrev` | `F_DIFF_PREV` | 未対応(C: ブラウザ/セキュリティ制約) |
| `DiffReset` | `F_DIFF_RESET` | 未対応(C: ブラウザ/セキュリティ制約) |
| `BracketPair` | `F_BRACKETPAIR` | 実装済み |
| `BookmarkSet` | `F_BOOKMARK_SET` | 実装済み |
| `BookmarkNext` | `F_BOOKMARK_NEXT` | 実装済み |
| `BookmarkPrev` | `F_BOOKMARK_PREV` | 実装済み |
| `BookmarkReset` | `F_BOOKMARK_RESET` | 実装済み |
| `BookmarkView` | `F_BOOKMARK_VIEW` | 未実装 |
| `BookmarkPattern` | `F_BOOKMARK_PATTERN` | 未実装 |
| `FuncListNext` | `F_FUNCLIST_NEXT` | 未実装 |
| `FuncListPrev` | `F_FUNCLIST_PREV` | 未実装 |
| `ChgmodINS` | `F_CHGMOD_INS` | 未実装 |
| `ChgCharSet` | `F_CHG_CHARSET` | 未実装 |
| `ChgmodEOL` | `F_CHGMOD_EOL` | 未実装 |
| `CancelMode` | `F_CANCEL_MODE` | 実装済み |
| `ExecExternalMacro` | `F_EXECEXTMACRO` | 未対応(C: ブラウザ/セキュリティ制約) |
| `ShowToolbar` | `F_SHOWTOOLBAR` | 未実装 |
| `ShowFunckey` | `F_SHOWFUNCKEY` | 未実装 |
| `ShowTab` | `F_SHOWTAB` | 未実装 |
| `ShowStatusbar` | `F_SHOWSTATUSBAR` | 未実装 |
| `ShowMiniMap` | `F_SHOWMINIMAP` | 未実装 |
| `TypeList` | `F_TYPE_LIST` | 未対応(C: ブラウザ/セキュリティ制約) |
| `ChangeType` | `F_CHANGETYPE` | 未実装 |
| `OptionType` | `F_OPTION_TYPE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `OptionCommon` | `F_OPTION` | 未対応(C: ブラウザ/セキュリティ制約) |
| `SelectFont` | `F_FONT` | 未対応(C: ブラウザ/セキュリティ制約) |
| `SetFontSize` | `F_SETFONTSIZE` | 未実装 |
| `WrapWindowWidth` | `F_WRAPWINDOWWIDTH` | 未実装 |
| `OptionFavorite` | `F_FAVORITE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `SetMsgQuoteStr` | `F_SET_QUOTESTRING` | 未対応(C: ブラウザ/セキュリティ制約) |
| `TextWrapMethod` | `F_TEXTWRAPMETHOD` | 未実装 |
| `SelectCountMode` | `F_SELECT_COUNT_MODE` | 未実装 |
| `ExecCommand` | `F_EXECMD` | 未対応(C: ブラウザ/セキュリティ制約) |
| `ExecCommandDialog` | `F_EXECMD_DIALOG` | 未対応(C: ブラウザ/セキュリティ制約) |
| `RMenu` | `F_MENU_RBUTTON` | 未実装 |
| `CustMenu1` | `F_CUSTMENU_1` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu2` | `F_CUSTMENU_2` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu3` | `F_CUSTMENU_3` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu4` | `F_CUSTMENU_4` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu5` | `F_CUSTMENU_5` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu6` | `F_CUSTMENU_6` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu7` | `F_CUSTMENU_7` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu8` | `F_CUSTMENU_8` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu9` | `F_CUSTMENU_9` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu10` | `F_CUSTMENU_10` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu11` | `F_CUSTMENU_11` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu12` | `F_CUSTMENU_12` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu13` | `F_CUSTMENU_13` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu14` | `F_CUSTMENU_14` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu15` | `F_CUSTMENU_15` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu16` | `F_CUSTMENU_16` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu17` | `F_CUSTMENU_17` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu18` | `F_CUSTMENU_18` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu19` | `F_CUSTMENU_19` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu20` | `F_CUSTMENU_20` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu21` | `F_CUSTMENU_21` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu22` | `F_CUSTMENU_22` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu23` | `F_CUSTMENU_23` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CustMenu24` | `F_CUSTMENU_24` | 未対応(C: ブラウザ/セキュリティ制約) |
| `SplitWinV` | `F_SPLIT_V` | 未実装 |
| `SplitWinH` | `F_SPLIT_H` | 未実装 |
| `SplitWinVH` | `F_SPLIT_VH` | 未実装 |
| `WinMaximize` | `F_WINMAXIMIZE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `WinMinimize` | `F_WINMINIMIZE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `WinRestore` | `F_WINRESTORE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `WinClose` | `F_WINCLOSE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `WinCloseAll` | `F_WIN_CLOSEALL` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CascadeWin` | `F_CASCADE` | 未実装 |
| `TileWinV` | `F_TILE_V` | 未実装 |
| `TileWinH` | `F_TILE_H` | 未実装 |
| `NextWindow` | `F_NEXTWINDOW` | 未実装 |
| `PrevWindow` | `F_PREVWINDOW` | 未実装 |
| `WindowList` | `F_WINLIST` | 未対応(C: ブラウザ/セキュリティ制約) |
| `MaximizeV` | `F_MAXIMIZE_V` | 未対応(C: ブラウザ/セキュリティ制約) |
| `MaximizeH` | `F_MAXIMIZE_H` | 未対応(C: ブラウザ/セキュリティ制約) |
| `MinimizeAll` | `F_MINIMIZE_ALL` | 未対応(C: ブラウザ/セキュリティ制約) |
| `ReDraw` | `F_REDRAW` | 実装済み |
| `ActivateWinOutput` | `F_WIN_OUTPUT` | 未対応(C: ブラウザ/セキュリティ制約) |
| `TraceOut` | `F_TRACEOUT` | 実装済み |
| `WindowTopMost` | `F_TOPMOST` | 未対応(C: ブラウザ/セキュリティ制約) |
| `GroupClose` | `F_GROUPCLOSE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `NextGroup` | `F_NEXTGROUP` | 未実装 |
| `PrevGroup` | `F_PREVGROUP` | 未実装 |
| `TabMoveRight` | `F_TAB_MOVERIGHT` | 未対応(C: ブラウザ/セキュリティ制約) |
| `TabMoveLeft` | `F_TAB_MOVELEFT` | 未対応(C: ブラウザ/セキュリティ制約) |
| `TabSeparate` | `F_TAB_SEPARATE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `TabJointNext` | `F_TAB_JOINTNEXT` | 未対応(C: ブラウザ/セキュリティ制約) |
| `TabJointPrev` | `F_TAB_JOINTPREV` | 未対応(C: ブラウザ/セキュリティ制約) |
| `TabCloseOther` | `F_TAB_CLOSEOTHER` | 未対応(C: ブラウザ/セキュリティ制約) |
| `TabCloseLeft` | `F_TAB_CLOSELEFT` | 未対応(C: ブラウザ/セキュリティ制約) |
| `TabCloseRight` | `F_TAB_CLOSERIGHT` | 未対応(C: ブラウザ/セキュリティ制約) |
| `Complete` | `F_HOKAN` | 未対応(C: ブラウザ/セキュリティ制約) |
| `ToggleKeyHelpSearch` | `F_TOGGLE_KEY_SEARCH` | 未実装 |
| `HelpContents` | `F_HELP_CONTENTS` | 未対応(C: ブラウザ/セキュリティ制約) |
| `HelpSearch` | `F_HELP_SEARCH` | 未対応(C: ブラウザ/セキュリティ制約) |
| `CommandList` | `F_MENU_ALLFUNC` | 未対応(C: ブラウザ/セキュリティ制約) |
| `ExtHelp1` | `F_EXTHELP1` | 未対応(C: ブラウザ/セキュリティ制約) |
| `ExtHtmlHelp` | `F_EXTHTMLHELP` | 未対応(C: ブラウザ/セキュリティ制約) |
| `About` | `F_ABOUT` | 未実装 |
| `StatusMsg` | `F_STATUSMSG` | 実装済み |
| `MsgBeep` | `F_MSGBEEP` | 未対応(C: 自動再生ポリシー・隔離iframe制約によりWin32ビープ音を再現保証できないため見送り) |
| `CommitUndoBuffer` | `F_COMMITUNDOBUFFER` | 未対応(C: ブラウザ/セキュリティ制約) |
| `AddRefUndoBuffer` | `F_ADDREFUNDOBUFFER` | 未実装 |
| `SetUndoBuffer` | `F_SETUNDOBUFFER` | 未実装 |
| `AppendUndoBufferCursor` | `F_APPENDUNDOBUFFERCURSOR` | 未実装 |
| `ClipboardEmpty` | `F_CLIPBOARDEMPTY` | 未対応(C: 権限のない環境からOSクリップボード消去を確実に保証できないため見送り) |
| `SetViewTop` | `F_SETVIEWTOP` | 未実装 |
| `SetViewLeft` | `F_SETVIEWLEFT` | 未実装 |
| `GetFilename` | `F_GETFILENAME` | 実装済み |
| `GetSaveFilename` | `F_GETSAVEFILENAME` | 未実装 |
| `GetSelectedString` | `F_GETSELECTED` | 実装済み |
| `ExpandParameter` | `F_EXPANDPARAMETER` | 実装済み |
| `GetLineStr` | `F_GETLINESTR` | 実装済み |
| `GetLineCount` | `F_GETLINECOUNT` | 実装済み |
| `ChangeTabWidth` | `F_CHGTABWIDTH` | 実装済み |
| `IsTextSelected` | `F_ISTEXTSELECTED` | 実装済み |
| `GetSelectLineFrom` | `F_GETSELLINEFROM` | 実装済み |
| `GetSelectColmFrom` | `F_GETSELCOLUMNFROM` | 実装済み |
| `GetSelectColumnFrom` | `F_GETSELCOLUMNFROM` | 実装済み |
| `GetSelectLineTo` | `F_GETSELLINETO` | 実装済み |
| `GetSelectColmTo` | `F_GETSELCOLUMNTO` | 実装済み |
| `GetSelectColumnTo` | `F_GETSELCOLUMNTO` | 実装済み |
| `IsInsMode` | `F_ISINSMODE` | 実装済み |
| `GetCharCode` | `F_GETCHARCODE` | 実装済み |
| `GetLineCode` | `F_GETLINECODE` | 実装済み |
| `IsPossibleUndo` | `F_ISPOSSIBLEUNDO` | 実装済み |
| `IsPossibleRedo` | `F_ISPOSSIBLEREDO` | 実装済み |
| `ChangeWrapColm` | `F_CHGWRAPCOLUMN` | 実装済み |
| `ChangeWrapColumn` | `F_CHGWRAPCOLUMN` | 実装済み |
| `IsCurTypeExt` | `F_ISCURTYPEEXT` | 未実装 |
| `IsSameTypeExt` | `F_ISSAMETYPEEXT` | 未実装 |
| `InputBox` | `F_INPUTBOX` | 未対応(C: ブラウザ/セキュリティ制約) |
| `MessageBox` | `F_MESSAGEBOX` | 実装済み |
| `ErrorMsg` | `F_ERRORMSG` | 実装済み |
| `WarnMsg` | `F_WARNMSG` | 実装済み |
| `InfoMsg` | `F_INFOMSG` | 実装済み |
| `OkCancelBox` | `F_OKCANCELBOX` | 未実装 |
| `YesNoBox` | `F_YESNOBOX` | 未実装 |
| `CompareVersion` | `F_COMPAREVERSION` | 未対応(C: ブラウザ/セキュリティ制約) |
| `Sleep` | `F_MACROSLEEP` | 未対応(C: Worker同期待機がCPU消費・5秒タイムアウトと競合するため見送り) |
| `FileOpenDialog` | `F_FILEOPENDIALOG` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FileSaveDialog` | `F_FILESAVEDIALOG` | 未対応(C: ブラウザ/セキュリティ制約) |
| `FolderDialog` | `F_FOLDERDIALOG` | 未実装 |
| `GetClipboard` | `F_GETCLIPBOARD` | 実装済み |
| `SetClipboard` | `F_SETCLIPBOARD` | 実装済み |
| `LayoutToLogicLineNum` | `F_LAYOUTTOLOGICLINENUM` | 未実装 |
| `LogicToLayoutLineNum` | `F_LOGICTOLAYOUTLINENUM` | 未実装 |
| `LineColumnToIndex` | `F_LINECOLUMNTOINDEX` | 実装済み |
| `LineIndexToColumn` | `F_LINEINDEXTOCOLUMN` | 実装済み |
| `GetCookie` | `F_GETCOOKIE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `GetCookieDefault` | `F_GETCOOKIEDEFAULT` | 未対応(C: ブラウザ/セキュリティ制約) |
| `SetCookie` | `F_SETCOOKIE` | 未実装 |
| `DeleteCookie` | `F_DELETECOOKIE` | 未対応(C: ブラウザ/セキュリティ制約) |
| `GetCookieNames` | `F_GETCOOKIENAMES` | 未対応(C: ブラウザ/セキュリティ制約) |
| `SetDrawSwitch` | `F_SETDRAWSWITCH` | 未実装 |
| `GetDrawSwitch` | `F_GETDRAWSWITCH` | 未実装 |
| `IsShownStatus` | `F_ISSHOWNSTATUS` | 未実装 |
| `GetStrWidth` | `F_GETSTRWIDTH` | 実装済み |
| `GetStrLayoutLength` | `F_GETSTRLAYOUTLENGTH` | 実装済み |
| `GetDefaultCharLength` | `F_GETDEFAULTCHARLENGTH` | 未実装 |
| `IsIncludeClipboardFormat` | `F_ISINCLUDECLIPBOARDFORMAT` | 未実装 |
| `GetClipboardByFormat` | `F_GETCLIPBOARDBYFORMAT` | 未実装 |
| `SetClipboardByFormat` | `F_SETCLIPBOARDBYFORMAT` | 未実装 |
| `GetLineAttribute` | `F_GETLINEATTRIBUTE` | 未実装 |
| `IsTextSelectingLock` | `F_ISTEXTSELECTINGLOCK` | 未実装 |
| `GetViewLines` | `F_GETVIEWLINES` | 実装済み |
| `GetViewColumns` | `F_GETVIEWCOLUMNS` | 実装済み |
| `CreateMenu` | `F_CREATEMENU` | 未対応(C: ブラウザ/セキュリティ制約) |
| `GetViewTop` | `F_GETVIEWTOP` | 実装済み |
| `ChangeInsertSpace` | `F_CHGINSSPACE` | 未実装 |
