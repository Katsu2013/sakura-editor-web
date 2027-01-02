import React, { useRef, useState } from 'react';
import { SearchEngine, type SearchOptions } from '../../../core/search/SearchEngine';
import {
  compileGrepFileFilter,
  replaceTextForGrep,
  searchLinesForGrep,
  type CompiledGrepFileFilter,
} from '../../../core/search/GrepEngine';
import { CharEncoding } from '../../../core/encoding/CharEncoding';
import { MAX_GREP_FILE_SIZE_BYTES } from '../../../core/platform/FileLimits';
import { PlatformService } from '../../../core/platform/PlatformService';
import { writeFileHandleAtomically } from '../../../core/platform/SafeSavePipeline';

export interface GrepExecuteParams {
  query: string;
  replaceText?: string;
  isReplaceMode?: boolean;
  filePattern: string;
  targetScope: 'all-tabs' | 'current-tab' | 'folder';
  isRegex: boolean;
  matchCase: boolean;
  matchWholeWord: boolean;
  subFolders: boolean;
}

export interface GrepResultItem {
  fileName: string;
  filePath: string;
  line: number;
  column: number;
  encoding?: string;
  lineText: string;
  /** C07: 検索元のタブ固有 ID（タブ検索時） */
  tabId?: string;
  /** C07: フォルダ検索時のファイルハンドル（未オープン時のオープン・同名識別用） */
  fileHandle?: FileSystemFileHandle;
}

export interface GrepFolderSummary {
  results: GrepResultItem[];
  replacedCount: number;
  modifiedFileCount: number;
  skippedFileCount: number;
  encodingSkippedFiles: string[];
  backedUpFileCount: number;
}

interface GrepDialogProps {
  isOpen: boolean;
  isReplaceMode?: boolean;
  currentFileName: string;
  maxBackupGenerations?: number;
  initialQuery?: string;
  defaultMatchCase?: boolean;
  defaultMatchWholeWord?: boolean;
  defaultIsRegex?: boolean;
  defaultSubFolders?: boolean;
  searchHistoryMax?: number;
  replaceHistoryMax?: number;
  onClose: () => void;
  onExecuteGrep: (
    params: GrepExecuteParams,
    folderResults?: GrepResultItem[],
    folderSummary?: GrepFolderSummary
  ) => void;
}

export const GrepDialog: React.FC<GrepDialogProps> = ({
  isOpen,
  isReplaceMode = false,
  currentFileName,
  maxBackupGenerations = 5,
  initialQuery,
  defaultMatchCase = false,
  defaultMatchWholeWord = false,
  defaultIsRegex = false,
  defaultSubFolders = true,
  searchHistoryMax = 20,
  replaceHistoryMax = 20,
  onClose,
  onExecuteGrep,
}) => {
  const [query, setQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [filePattern, setFilePattern] = useState('*.*');
  const [targetScope, setTargetScope] = useState<'all-tabs' | 'current-tab' | 'folder'>('all-tabs');
  const [folderPath, setFolderPath] = useState('(フォルダ選択ダイアログで指定)');
  const [isRegex, setIsRegex] = useState(defaultIsRegex);
  const [matchCase, setMatchCase] = useState(defaultMatchCase);
  const [matchWholeWord, setMatchWholeWord] = useState(defaultMatchWholeWord);
  const [subFolders, setSubFolders] = useState(defaultSubFolders);
  const [isSearching, setIsSearching] = useState(false);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [replaceHistory, setReplaceHistory] = useState<string[]>([]);
  const selectedDirHandleRef = useRef<any>(null);

  const [prevSync, setPrevSync] = useState({
    isOpen,
    initialQuery,
    defaultMatchCase,
    defaultMatchWholeWord,
    defaultIsRegex,
    defaultSubFolders,
  });
  if (
    prevSync.isOpen !== isOpen ||
    prevSync.initialQuery !== initialQuery ||
    prevSync.defaultMatchCase !== defaultMatchCase ||
    prevSync.defaultMatchWholeWord !== defaultMatchWholeWord ||
    prevSync.defaultIsRegex !== defaultIsRegex ||
    prevSync.defaultSubFolders !== defaultSubFolders
  ) {
    setPrevSync({
      isOpen,
      initialQuery,
      defaultMatchCase,
      defaultMatchWholeWord,
      defaultIsRegex,
      defaultSubFolders,
    });
    if (isOpen) {
      if (initialQuery) setQuery(initialQuery);
      setMatchCase(defaultMatchCase);
      setMatchWholeWord(defaultMatchWholeWord);
      setIsRegex(defaultIsRegex);
      setSubFolders(defaultSubFolders);
      try {
        const sh = localStorage.getItem('sakura_search_history');
        setSearchHistory(sh ? JSON.parse(sh) : []);
        const rh = localStorage.getItem('sakura_replace_history');
        setReplaceHistory(rh ? JSON.parse(rh) : []);
      } catch {}
    }
  }

  if (!isOpen) return null;

  const saveGrepHistory = (q: string, r?: string) => {
    try {
      if (q) {
        const nextSh = [q, ...searchHistory.filter((x) => x !== q)].slice(0, Math.max(1, searchHistoryMax || 20));
        setSearchHistory(nextSh);
        localStorage.setItem('sakura_search_history', JSON.stringify(nextSh));
      }
      if (isReplaceMode && r !== undefined && r !== '') {
        const nextRh = [r, ...replaceHistory.filter((x) => x !== r)].slice(0, Math.max(1, replaceHistoryMax || 20));
        setReplaceHistory(nextRh);
        localStorage.setItem('sakura_replace_history', JSON.stringify(nextRh));
      }
    } catch {}
  };

  const handleSearch = async () => {
    if (!query) {
      alert('検索条件を入力してください。');
      return;
    }
    saveGrepHistory(query, replaceText);

    const searchOptions: SearchOptions = {
      query,
      isRegex,
      matchCase,
      matchWholeWord,
    };

    const { regex, error } = SearchEngine.buildRegexWithError(searchOptions, '');
    if (!regex) {
      alert(error || '無効な検索条件です。');
      return;
    }

    if (targetScope === 'folder') {
      if ('showDirectoryPicker' in window) {
        try {
          const mode = isReplaceMode ? 'readwrite' : 'read';
          let dirHandle = selectedDirHandleRef.current;

          if (!dirHandle) {
            dirHandle = await (window as any).showDirectoryPicker({ mode });
            selectedDirHandleRef.current = dirHandle;
            setFolderPath(dirHandle.name);
          } else if (isReplaceMode && typeof dirHandle.queryPermission === 'function') {
            let perm = await dirHandle.queryPermission({ mode: 'readwrite' });
            if (perm !== 'granted') {
              perm = await dirHandle.requestPermission({ mode: 'readwrite' });
            }
            if (perm !== 'granted') {
              alert('フォルダへの書き込み権限が許可されなかったため、Grep置換を中止しました。');
              return;
            }
          }

          if (isReplaceMode) {
            const ok = window.confirm(
              `フォルダ「${dirHandle.name}」内の対象ファイル（${filePattern || '*.*'}）を直接書き換えて置換します。\n` +
                `・置換前の内容はブラウザ内バックアップへ自動退避を試みます（25万文字以内）。\n` +
                `・元の文字コードで表現できない文字が含まれるファイルは文字化け防止のためスキップされます。\n\n` +
                `実行しますか？`
            );
            if (!ok) return;
          }

          setIsSearching(true);
          const summary: GrepFolderSummary = {
            results: [],
            replacedCount: 0,
            modifiedFileCount: 0,
            skippedFileCount: 0,
            encodingSkippedFiles: [],
            backedUpFileCount: 0,
          };

          // C34: 選択フォルダーをフォルダー履歴へ記録
          try {
            const rawFolders = localStorage.getItem('sakura_recent_folders');
            const prevFolders: string[] = rawFolders ? JSON.parse(rawFolders) : [];
            const nextFolders = [dirHandle.name, ...prevFolders.filter((f) => f !== dirHandle.name)].slice(0, 20);
            localStorage.setItem('sakura_recent_folders', JSON.stringify(nextFolders));
          } catch {}

          // C09 / P10: パターンを検索開始時に 1 回だけ解析・コンパイルして再利用
          const compiledFilter = compileGrepFileFilter(filePattern);
          await scanDirectory(dirHandle, dirHandle.name, searchOptions, summary, compiledFilter);
          setIsSearching(false);
          onClose();
          onExecuteGrep(
            {
              query,
              replaceText,
              isReplaceMode,
              filePattern,
              targetScope,
              isRegex,
              matchCase,
              matchWholeWord,
              subFolders,
            },
            summary.results,
            summary
          );
        } catch (err: any) {
          setIsSearching(false);
          if (err?.name !== 'AbortError') {
            console.error(err);
            alert(`フォルダGrep処理中にエラーが発生しました: ${err?.message || err}`);
          }
        }
      } else {
        alert('お使いのブラウザではフォルダ選択APIがサポートされていません。開いているファイルから検索します。');
        onClose();
        onExecuteGrep({
          query,
          replaceText,
          isReplaceMode,
          filePattern,
          targetScope: 'all-tabs',
          isRegex,
          matchCase,
          matchWholeWord,
          subFolders,
        });
      }
    } else {
      onClose();
      onExecuteGrep({
        query,
        replaceText,
        isReplaceMode,
        filePattern,
        targetScope,
        isRegex,
        matchCase,
        matchWholeWord,
        subFolders,
      });
    }
  };

  const scanDirectory = async (
    dirHandle: any,
    currentPath: string,
    options: SearchOptions,
    summary: GrepFolderSummary,
    compiledFilter: CompiledGrepFileFilter
  ) => {
    for await (const entry of dirHandle.values()) {
      if (summary.results.length >= 2000 && !isReplaceMode) return;

      if (entry.kind === 'file') {
        const entryRelPath = `${currentPath}\\${entry.name}`;
        if (!compiledFilter.matchesFile(entryRelPath)) continue;
        try {
          const file: File = await entry.getFile();
          if (file.size > MAX_GREP_FILE_SIZE_BYTES) {
            summary.skippedFileCount++;
            continue;
          }
          const arrayBuffer = await file.arrayBuffer();
          const rawBytes = new Uint8Array(arrayBuffer);
          if (CharEncoding.checkHasNullBytes(rawBytes)) {
            summary.skippedFileCount++;
            continue;
          }
          await CharEncoding.ensureLoaded();
          const decoded = CharEncoding.decode(rawBytes);

          if (isReplaceMode) {
            const repRes = replaceTextForGrep(decoded.text, options, replaceText);
            if (repRes.replacedCount > 0 && repRes.newText !== decoded.text) {
              // Shift_JIS / EUC-JP / ISO-2022-JP 等で変換不能文字による文字化けが発生する場合は上書きを中止
              if (!CharEncoding.canEncodeLosslessly(repRes.newText, decoded.encoding)) {
                summary.encodingSkippedFiles.push(`${entryRelPath} (${decoded.encoding})`);
                summary.skippedFileCount++;
                continue;
              }

              // 上書き前にブラウザ内バックアップへ退避（サイズ上限内）
              const backupKey = await PlatformService.saveBackup(
                entry.name,
                decoded.text,
                'datetime',
                '.bak',
                '',
                maxBackupGenerations
              );
              if (backupKey) {
                summary.backedUpFileCount++;
              }

              // S10: UTF-16 BOM 無しファイルの BOM 有無を保持してエンコード
              const encoded = CharEncoding.encode(repRes.newText, decoded.encoding, { bom: decoded.hasBom });
              await writeFileHandleAtomically(entry, encoded);

              summary.replacedCount += repRes.replacedCount;
              summary.modifiedFileCount++;
              for (const m of repRes.matches) {
                if (summary.results.length >= 2000) break;
                summary.results.push({
                  fileName: entry.name,
                  filePath: entryRelPath,
                  line: m.line,
                  column: m.column,
                  encoding: decoded.encoding,
                  lineText: m.lineText.trim(),
                  fileHandle: entry,
                });
              }
            }
          } else {
            const lines = decoded.text.split(/\r\n|\r|\n/);
            const { matches } = searchLinesForGrep(lines, options, 2000 - summary.results.length);
            for (const m of matches) {
              summary.results.push({
                fileName: entry.name,
                filePath: entryRelPath,
                line: m.line,
                column: m.column,
                encoding: decoded.encoding,
                lineText: m.lineText.trim(),
                fileHandle: entry,
              });
              if (summary.results.length >= 2000) return;
            }
          }
        } catch {
          summary.skippedFileCount++;
        }
      } else if (
        entry.kind === 'directory' &&
        subFolders &&
        !entry.name.startsWith('.') &&
        entry.name !== 'node_modules' &&
        !compiledFilter.isFolderExcluded(entry.name)
      ) {
        await scanDirectory(entry, `${currentPath}\\${entry.name}`, options, summary, compiledFilter);
      }
    }
  };

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div
        className="sakura-dialog-window"
        onClick={(e) => e.stopPropagation()}
        style={{ width: '540px', fontFamily: 'var(--sakura-ui-font)', fontSize: '12px' }}
      >
        <div className="sakura-dialog-titlebar">
          <span>{isReplaceMode ? 'Grep 置換' : 'Grep 検索'}</span>
          <button className="sakura-dialog-close" onClick={onClose}>✕</button>
        </div>

        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {/* 条件 */}
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <label style={{ width: '80px' }}>条件(N):</label>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              placeholder="検索する文字列または正規表現"
              autoFocus
              list="sakura-grep-search-history"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSearch();
              }}
              style={{ flex: 1, padding: '3px 6px', border: '1px solid #7f9db9', backgroundColor: '#ffffff' }}
            />
            <datalist id="sakura-grep-search-history">
              {searchHistory.map((item, idx) => (
                <option key={idx} value={item} />
              ))}
            </datalist>
          </div>

          {/* 置換後文字列 (置換モード時) */}
          {isReplaceMode && (
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <label style={{ width: '80px' }}>置換後(P):</label>
              <input
                type="text"
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
                placeholder="置換後の文字列"
                list="sakura-grep-replace-history"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSearch();
                }}
                style={{ flex: 1, padding: '3px 6px', border: '1px solid #7f9db9', backgroundColor: '#ffffff' }}
              />
              <datalist id="sakura-grep-replace-history">
                {replaceHistory.map((item, idx) => (
                  <option key={idx} value={item} />
                ))}
              </datalist>
            </div>
          )}

          {/* ファイル */}
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <label style={{ width: '80px' }}>ファイル(F):</label>
            <input
              type="text"
              value={filePattern}
              onChange={(e) => setFilePattern(e.target.value)}
              style={{ flex: 1, padding: '3px 6px', border: '1px solid #7f9db9', backgroundColor: '#ffffff' }}
            />
          </div>

          {/* 検索対象スコープ */}
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <label style={{ width: '80px' }}>対象(T):</label>
            <div style={{ display: 'flex', gap: '12px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '3px', cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="scope"
                  checked={targetScope === 'all-tabs'}
                  onChange={() => setTargetScope('all-tabs')}
                />
                開いている全ファイル
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '3px', cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="scope"
                  checked={targetScope === 'current-tab'}
                  onChange={() => setTargetScope('current-tab')}
                />
                現在のファイル ({currentFileName})
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '3px', cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="scope"
                  checked={targetScope === 'folder'}
                  onChange={() => setTargetScope('folder')}
                />
                フォルダ指定
              </label>
            </div>
          </div>

          {/* フォルダ */}
          {targetScope === 'folder' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <label style={{ width: '80px' }}>フォルダ(D):</label>
              <input
                type="text"
                value={folderPath}
                readOnly
                placeholder="フォルダを選択してください"
                style={{ flex: 1, padding: '3px 6px', border: '1px solid #7f9db9', backgroundColor: '#f9f9f9' }}
              />
              <button
                type="button"
                className="sakura-dialog-btn"
                onClick={async () => {
                  if ('showDirectoryPicker' in window) {
                    try {
                      const dirHandle = await (window as any).showDirectoryPicker({
                        mode: isReplaceMode ? 'readwrite' : 'read',
                      });
                      selectedDirHandleRef.current = dirHandle;
                      setFolderPath(dirHandle.name);
                    } catch {}
                  } else {
                    alert('お使いのブラウザではフォルダ選択APIがサポートされていません。');
                  }
                }}
              >
                参照...
              </button>
            </div>
          )}

          {/* オプション チェックボックス */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '6px',
              padding: '8px',
              backgroundColor: '#f5f5f5',
              border: '1px solid #d4d0c8',
              marginTop: '4px',
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={matchCase}
                onChange={(e) => setMatchCase(e.target.checked)}
              />
              大文字/小文字を区別する(C)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={isRegex}
                onChange={(e) => setIsRegex(e.target.checked)}
              />
              正規表現(E)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={matchWholeWord}
                onChange={(e) => setMatchWholeWord(e.target.checked)}
              />
              単語単位で探す(W)
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={subFolders}
                onChange={(e) => setSubFolders(e.target.checked)}
                disabled={targetScope !== 'folder'}
              />
              サブフォルダからも検索(U)
            </label>
          </div>

          {/* アクションボタン */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
            <button
              className="sakura-btn primary"
              onClick={handleSearch}
              disabled={isSearching}
              style={{ fontWeight: 'bold', minWidth: '90px' }}
            >
              {isSearching ? '処理中...' : isReplaceMode ? '置換実行(R)' : '検索(S)'}
            </button>
            <button className="sakura-btn" onClick={onClose} style={{ minWidth: '80px' }}>
              キャンセル
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
