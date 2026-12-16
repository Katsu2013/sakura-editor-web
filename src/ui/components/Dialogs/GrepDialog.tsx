import React, { useRef, useState } from 'react';
import { SearchEngine, type SearchOptions } from '../../../core/search/SearchEngine';
import {
  matchesWildcardPattern,
  replaceTextForGrep,
  searchLinesForGrep,
} from '../../../core/search/GrepEngine';
import { CharEncoding } from '../../../core/encoding/CharEncoding';
import { MAX_GREP_FILE_SIZE_BYTES } from '../../../core/platform/FileLimits';
import { PlatformService } from '../../../core/platform/PlatformService';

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
  onClose,
  onExecuteGrep,
}) => {
  const [query, setQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [filePattern, setFilePattern] = useState('*.*');
  const [targetScope, setTargetScope] = useState<'all-tabs' | 'current-tab' | 'folder'>('all-tabs');
  const [folderPath, setFolderPath] = useState('(フォルダ選択ダイアログで指定)');
  const [isRegex, setIsRegex] = useState(false);
  const [matchCase, setMatchCase] = useState(false);
  const [matchWholeWord, setMatchWholeWord] = useState(false);
  const [subFolders, setSubFolders] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const selectedDirHandleRef = useRef<any>(null);

  if (!isOpen) return null;

  const handleSearch = async () => {
    if (!query) {
      alert('検索条件を入力してください。');
      return;
    }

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

          await scanDirectory(dirHandle, dirHandle.name, searchOptions, summary);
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
    summary: GrepFolderSummary
  ) => {
    for await (const entry of dirHandle.values()) {
      if (summary.results.length >= 2000 && !isReplaceMode) return;

      if (entry.kind === 'file') {
        if (!matchesWildcardPattern(entry.name, filePattern)) continue;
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
          const decoded = CharEncoding.decode(rawBytes);

          if (isReplaceMode) {
            const repRes = replaceTextForGrep(decoded.text, options, replaceText);
            if (repRes.replacedCount > 0 && repRes.newText !== decoded.text) {
              // Shift_JIS / EUC-JP / ISO-2022-JP 等で変換不能文字による文字化けが発生する場合は上書きを中止
              if (!CharEncoding.canEncodeLosslessly(repRes.newText, decoded.encoding)) {
                summary.encodingSkippedFiles.push(`${currentPath}\\${entry.name} (${decoded.encoding})`);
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

              const encoded = CharEncoding.encode(repRes.newText, decoded.encoding);
              const writable = await entry.createWritable();
              await writable.write(encoded);
              await writable.close();

              summary.replacedCount += repRes.replacedCount;
              summary.modifiedFileCount++;
              for (const m of repRes.matches) {
                if (summary.results.length >= 2000) break;
                summary.results.push({
                  fileName: entry.name,
                  filePath: `${currentPath}\\${entry.name}`,
                  line: m.line,
                  column: m.column,
                  encoding: decoded.encoding,
                  lineText: m.lineText.trim(),
                });
              }
            }
          } else {
            const lines = decoded.text.split(/\r\n|\r|\n/);
            const { matches } = searchLinesForGrep(lines, options, 2000 - summary.results.length);
            for (const m of matches) {
              summary.results.push({
                fileName: entry.name,
                filePath: `${currentPath}\\${entry.name}`,
                line: m.line,
                column: m.column,
                encoding: decoded.encoding,
                lineText: m.lineText.trim(),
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
        entry.name !== 'node_modules'
      ) {
        await scanDirectory(entry, `${currentPath}\\${entry.name}`, options, summary);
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
              placeholder="検索する文字列または正規表現"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSearch();
              }}
              style={{ flex: 1, padding: '3px 6px', border: '1px solid #7f9db9', backgroundColor: '#ffffff' }}
            />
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
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSearch();
                }}
                style={{ flex: 1, padding: '3px 6px', border: '1px solid #7f9db9', backgroundColor: '#ffffff' }}
              />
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
              サブフォルダからも検索(S)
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
