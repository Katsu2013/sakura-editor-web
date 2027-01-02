/**
 * 保存入口の統一コーディネーター
 *
 * - 個別文書の初回保存（Ctrl+S、上書き保存、保存して閉じる、タブを閉じる保存確認、マクロ FileSave 等）:
 *   保存先ハンドル（fileHandle）未取得の場合は共通の SaveAsDialog（経路 A 主経路＋経路 B フォールバック）へ誘導する。
 * - 「すべて上書き保存」（FileSaveAll / save-all）および「静かに上書き保存」（F_FILESAVE_QUIET / save-quiet）:
 *   本家仕様互換として保存先未確定（fileHandle 未取得／無題）の文書はスキップし、ダイアログを開かずに通知する。
 * - ハンドル取得済み文書の通常上書き保存はダイアログなしで直接保存する（writeFileHandleAtomically）。
 */

export interface SaveTargetLike {
  id: string;
  title: string;
  isModified: boolean;
  isReadOnly?: boolean;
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

export interface SaveQuietResult {
  saved: boolean;
  skippedUntitled: boolean;
  skippedReadOnly: boolean;
}

/**
 * 「静かに上書き保存」（F_FILESAVE_QUIET / save-quiet）。
 * 保存先未確定（fileHandle 未取得／無題）またはビューモード（読み取り専用）の文書は
 * 保存ダイアログを開かずにスキップして通知する。
 * 取得済み文書の安全確認（欠落検知・バックアップ・保存時マクロ）は省略しない。
 */
export async function saveQuietWithEntryRouting<T extends SaveTargetLike>(
  doc: T,
  deps: {
    overwriteDirectly: (doc: T) => Promise<boolean>;
    onSkippedUntitled?: (doc: T) => void;
    onSkippedReadOnly?: (doc: T) => void;
  }
): Promise<SaveQuietResult> {
  if (requiresSaveAsDialog(doc)) {
    deps.onSkippedUntitled?.(doc);
    return { saved: false, skippedUntitled: true, skippedReadOnly: false };
  }
  if (doc.isReadOnly) {
    deps.onSkippedReadOnly?.(doc);
    return { saved: false, skippedUntitled: false, skippedReadOnly: true };
  }
  const saved = await deps.overwriteDirectly(doc);
  return { saved, skippedUntitled: false, skippedReadOnly: false };
}

export interface SaveAllResult {
  completed: boolean;
  savedTabIds: string[];
  skippedUntitledTabIds: string[];
  skippedReadOnlyTabIds: string[];
  stoppedAtTabId?: string;
  stoppedAtTitle?: string;
}

/**
 * 「すべて上書き保存」（FileSaveAll / save-all）。
 * 本家仕様に合わせ、保存先未確定（fileHandle 未取得／無題）およびビューモード（読み取り専用）の文書は
 * 保存ダイアログを開かずにスキップし、完了時にスキップ件数を通知する。
 */
export async function saveAllWithEntryRouting<T extends SaveTargetLike>(
  tabs: T[],
  deps: {
    overwriteDirectly: (doc: T) => Promise<boolean>;
    onInterrupted?: (doc: T, result: SaveAllResult) => void;
    onComplete?: (result: SaveAllResult) => void;
  }
): Promise<SaveAllResult> {
  const savedTabIds: string[] = [];
  const skippedUntitledTabIds: string[] = [];
  const skippedReadOnlyTabIds: string[] = [];

  for (const tab of tabs) {
    if (!tab.isModified) continue;
    if (requiresSaveAsDialog(tab)) {
      skippedUntitledTabIds.push(tab.id);
      continue;
    }
    if (tab.isReadOnly) {
      skippedReadOnlyTabIds.push(tab.id);
      continue;
    }
    const ok = await deps.overwriteDirectly(tab);
    if (!ok) {
      const partial: SaveAllResult = {
        completed: false,
        savedTabIds,
        skippedUntitledTabIds,
        skippedReadOnlyTabIds,
        stoppedAtTabId: tab.id,
        stoppedAtTitle: tab.title,
      };
      deps.onInterrupted?.(tab, partial);
      return partial;
    }
    savedTabIds.push(tab.id);
  }

  const finalResult: SaveAllResult = {
    completed: true,
    savedTabIds,
    skippedUntitledTabIds,
    skippedReadOnlyTabIds,
  };
  deps.onComplete?.(finalResult);
  return finalResult;
}

/**
 * 保存待ち Promise（pendingSaveAsResolveRef）の安全な終了処理。
 * 背景クリック・Esc・×・キャンセルの全経路から共通で呼び出し、二重解決や未解決ロックを防ぐ。
 */
export function createPendingSaveResolver() {
  let pending: ((ok: boolean) => void) | null = null;
  return {
    isPending: () => pending !== null,
    begin: (resolve: (ok: boolean) => void) => {
      pending = resolve;
    },
    resolve: (ok: boolean) => {
      const fn = pending;
      pending = null;
      if (fn) fn(ok);
    },
  };
}
