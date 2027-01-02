/**
 * 保存入口の統一コーディネーター
 *
 * 保存先ハンドル（fileHandle）未取得の文書の初回保存は、
 * すべての入口から共通の SaveAsDialog（経路 A 主経路＋経路 B フォールバック）へ誘導する。
 * ハンドル取得済み文書の通常上書き保存のみダイアログなしで直接保存する。
 */

export interface SaveTargetLike {
  id: string;
  title: string;
  isModified: boolean;
  fileHandle?: unknown;
}

export function requiresSaveAsDialog(doc: Pick<SaveTargetLike, 'fileHandle'>): boolean {
  return !doc.fileHandle;
}

export interface SaveEntryDeps<T extends SaveTargetLike> {
  /** ハンドル未取得文書用: SaveAsDialog を開いて保存完了(true) / 中止・失敗(false)を返す */
  promptSaveAsDialog: (doc: T) => Promise<boolean>;
  /** ハンドル取得済み文書用: ダイアログなしで直接上書き保存する */
  overwriteDirectly: (doc: T) => Promise<boolean>;
  /** 対象タブを前面に切り替える（未取得文書のダイアログ表示前など） */
  focusTab?: (tabId: string) => void;
}

/**
 * 単一文書の保存入口（Ctrl+S、上書き保存、保存して閉じる、タブ右クリック保存、マクロ FileSave 等）。
 * ハンドル未取得なら SaveAsDialog へ誘導し、取得済みなら直接上書きする。
 */
export async function saveDocumentWithEntryRouting<T extends SaveTargetLike>(
  doc: T,
  deps: SaveEntryDeps<T>
): Promise<boolean> {
  if (requiresSaveAsDialog(doc)) {
    deps.focusTab?.(doc.id);
    return deps.promptSaveAsDialog(doc);
  }
  return deps.overwriteDirectly(doc);
}

export interface SaveAllResult {
  completed: boolean;
  savedTabIds: string[];
  stoppedAtTabId?: string;
  stoppedAtTitle?: string;
}

/**
 * 「すべて上書き保存」の入口。
 * タブ順に未保存文書を処理し、ハンドル未取得文書は前面切替して SaveAsDialog を順に開く。
 * 途中まで保存済みの文書はそのまま確定させ、キャンセルまたは失敗した文書で中断して残りは未保存のまま維持する。
 */
export async function saveAllWithEntryRouting<T extends SaveTargetLike>(
  tabs: T[],
  deps: SaveEntryDeps<T> & {
    onInterrupted?: (doc: T) => void;
  }
): Promise<SaveAllResult> {
  const savedTabIds: string[] = [];
  for (const tab of tabs) {
    if (!tab.isModified) continue;
    const ok = await saveDocumentWithEntryRouting(tab, deps);
    if (!ok) {
      deps.onInterrupted?.(tab);
      return {
        completed: false,
        savedTabIds,
        stoppedAtTabId: tab.id,
        stoppedAtTitle: tab.title,
      };
    }
    savedTabIds.push(tab.id);
  }
  return { completed: true, savedTabIds };
}
