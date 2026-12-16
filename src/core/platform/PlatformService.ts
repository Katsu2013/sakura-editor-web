/**
 * PlatformService: ブラウザ環境 (Web SPA) とデスクトップ環境 (Tauri) の両対応ファイルアクセス・ストレージ抽象化レイヤー
 *
 * - ブラウザ時: File System Access API, <input type="file">, IndexedDB / localStorage 仮想ストレージで動作
 * - Tauri時: Tauri Rust ネイティブプラグイン (@tauri-apps/plugin-fs, @tauri-apps/plugin-dialog, @tauri-apps/plugin-shell) を呼び出し可能
 */

import { CharEncoding } from '../encoding/CharEncoding';
import {
  MAX_CONFIG_FILE_SIZE_BYTES,
  checkConfigFileSize,
} from './FileLimits';

export interface PickedFileResult {
  name: string;
  path: string;
  content: string;
  size: number;
  encoding?: string;
}

export interface BackupItem {
  key: string;
  filename: string;
  timestamp: number;
  size: number;
  formattedDate: string;
}

export interface StoredAutoSaveItem {
  key: string;
  title: string;
  text: string;
  savedAt: number;
}

/** 自動保存・バックアップの容量上限と保持期限（localStorage 約5MB 枠内に収まるよう管理） */
export const AUTOSAVE_PREFIX = 'sakura_autosave_';
export const BACKUP_PREFIX = 'sakura_backup_';
export const AUTOSAVE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7日
export const BACKUP_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30日
export const MAX_STORAGE_ENTRY_CHARS = 250_000; // 1件あたり最大25万文字 (UTF-16 約500KB)
export const MAX_AUTOSAVE_ENTRIES = 10;
export const MAX_TOTAL_AUTOSAVE_CHARS = 1_000_000; // 合計100万文字 (UTF-16 約2MB)
export const MAX_TOTAL_BACKUPS = 20;
export const MAX_TOTAL_BACKUP_CHARS = 1_000_000; // 合計100万文字 (UTF-16 約2MB)

interface AutoSaveEnvelope {
  v: 1;
  savedAt: number;
  text: string;
}

function getBackupBaseName(key: string): string {
  // key format: sakura_backup_<filename><ext>_<timestamp>
  const body = key.slice(BACKUP_PREFIX.length);
  const lastUnderscore = body.lastIndexOf('_');
  return lastUnderscore > 0 ? body.slice(0, lastUnderscore) : body;
}

/**
 * 同一元ファイルに属するバックアップ群を厳密にグルーピングするための正規化名
 * (datetime の _YYYYMMDD_HHMMSS や serial の _001 サフィックスのみ除去し、別ファイルとの前方一致衝突を防ぐ)
 */
function getBackupGroupName(key: string): string {
  const baseName = getBackupBaseName(key);
  return baseName
    .replace(/_\d{8}_\d{6}(\.[^.]*)?$/, '$1')
    .replace(/_\d{3}(\.[^.]*)?$/, '$1');
}

function getBackupTimestamp(key: string): number {
  const body = key.slice(BACKUP_PREFIX.length);
  const lastUnderscore = body.lastIndexOf('_');
  if (lastUnderscore < 0) return 0;
  const ts = parseInt(body.slice(lastUnderscore + 1), 10);
  return Number.isFinite(ts) ? ts : 0;
}

export class PlatformService {
  /**
   * 現在の実行環境が Tauri デスクトップ環境かどうかを判定
   */
  public static isTauri(): boolean {
    return (
      typeof window !== 'undefined' &&
      Boolean((window as any).__TAURI_INTERNALS__ || (window as any).__TAURI__)
    );
  }

  /**
   * プラットフォーム詳細情報を取得
   */
  public static getPlatformInfo() {
    const isTauri = this.isTauri();
    return {
      isTauri,
      name: isTauri ? ('tauri' as const) : ('browser' as const),
      label: isTauri ? 'Tauri デスクトップ版' : 'Webブラウザ版 (Web SPA)',
      canAccessLocalFs: isTauri,
      description: isTauri
        ? 'ローカルファイルシステム (C:\\...) への直接アクセスが有効です。'
        : 'ブラウザサンドボックス環境です。ファイル選択・仮想ストレージ(localStorage/IndexedDB)を介して動作します。',
    };
  }

  /**
   * ファイルピッカーを開いてテキストファイルを読み込む
   * (ブラウザ時は <input type="file">、Tauri時はネイティブファイル選択)
   */
  public static async pickFile(options?: {
    accept?: string;
    title?: string;
    maxBytes?: number;
  }): Promise<PickedFileResult | null> {
    if (this.isTauri()) {
      // 将来の Tauri 連携用フックポイント
      try {
        const tauriDialog = (window as any).__TAURI__?.dialog;
        const tauriFs = (window as any).__TAURI__?.fs;
        if (tauriDialog && tauriFs) {
          const selected = await tauriDialog.open({
            multiple: false,
            title: options?.title || 'ファイルを開く',
          });
          if (typeof selected === 'string') {
            const content = await tauriFs.readTextFile(selected);
            const name = selected.split(/[\\/]/).pop() || selected;
            return {
              name,
              path: selected,
              content,
              size: content.length,
            };
          }
        }
      } catch (err) {
        console.warn('Tauri file dialog fallback to web picker:', err);
      }
    }

    // ブラウザ Web File API による選択
    const maxBytes = options?.maxBytes ?? MAX_CONFIG_FILE_SIZE_BYTES;
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      if (options?.accept) input.accept = options.accept;

      input.onchange = (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) {
          resolve(null);
          return;
        }
        if (file.size > maxBytes) {
          checkConfigFileSize({ name: file.name, size: file.size });
          resolve(null);
          return;
        }

        const reader = new FileReader();
        reader.onload = (event) => {
          const arrayBuf = event.target?.result as ArrayBuffer;
          if (!arrayBuf) {
            resolve(null);
            return;
          }
          const rawBytes = new Uint8Array(arrayBuf);
          const decoded = CharEncoding.decode(rawBytes);
          resolve({
            name: file.name,
            path: `(選択済み) ${file.name}`,
            content: decoded.text,
            size: file.size,
            encoding: decoded.encoding,
          });
        };
        reader.onerror = () => resolve(null);
        reader.readAsArrayBuffer(file);
      };

      // キャンセル検知
      window.addEventListener(
        'focus',
        () => {
          setTimeout(() => {
            if (!input.files || input.files.length === 0) {
              // ファイル未選択でダイアログが閉じられた場合
            }
          }, 500);
        },
        { once: true }
      );

      input.click();
    });
  }

  /**
   * フォルダー選択
   */
  public static async pickFolder(options?: { title?: string }): Promise<string | null> {
    if (this.isTauri()) {
      try {
        const tauriDialog = (window as any).__TAURI__?.dialog;
        if (tauriDialog) {
          const selected = await tauriDialog.open({
            directory: true,
            title: options?.title || 'フォルダーの選択',
          });
          if (typeof selected === 'string') return selected;
        }
      } catch (err) {
        console.warn('Tauri folder picker error:', err);
      }
    }

    // ブラウザ環境: File System Access API の showDirectoryPicker が使える場合はフォルダ名を取得
    if (typeof (window as any).showDirectoryPicker === 'function') {
      try {
        const dirHandle = await (window as any).showDirectoryPicker();
        return `(選択フォルダ) ${dirHandle.name}`;
      } catch {
        // キャンセル時は何もしない
        return null;
      }
    }

    return '(ブラウザ内仮想ストレージ)';
  }

  /**
   * バックアップの保存（世代上限・総数上限・サイズ上限・TTL を強制）
   */
  public static async saveBackup(
    filename: string,
    content: string,
    backupType: 'fixed_ext' | 'datetime' | 'serial' = 'fixed_ext',
    ext = '.bak',
    _folder?: string,
    maxGenerations: number = 5,
    now: number = Date.now()
  ): Promise<string> {
    if (content.length > MAX_STORAGE_ENTRY_CHARS) {
      console.warn(`Backup skipped: "${filename}" exceeds ${MAX_STORAGE_ENTRY_CHARS} chars limit.`);
      return '';
    }

    const clampedMaxGen = Math.max(1, Math.min(50, Math.floor(maxGenerations || 5)));
    let finalExt = ext.startsWith('.') ? ext : `.${ext}`;
    if (backupType === 'datetime') {
      const d = new Date(now);
      const yyyymmdd =
        d.getFullYear().toString() +
        String(d.getMonth() + 1).padStart(2, '0') +
        String(d.getDate()).padStart(2, '0') +
        '_' +
        String(d.getHours()).padStart(2, '0') +
        String(d.getMinutes()).padStart(2, '0') +
        String(d.getSeconds()).padStart(2, '0');
      finalExt = `_${yyyymmdd}${finalExt}`;
    } else if (backupType === 'serial') {
      const groupTarget = `${filename}${finalExt}`;
      const existingCount = this.listBackupsRaw().filter(
        (b) => getBackupGroupName(b.key) === groupTarget
      ).length;
      const serial = String((existingCount % 999) + 1).padStart(3, '0');
      finalExt = `_${serial}${finalExt}`;
    }
    const storageKey = `${BACKUP_PREFIX}${filename}${finalExt}_${now}`;

    try {
      this.pruneBackups(now, clampedMaxGen);
      localStorage.setItem(storageKey, content);
      this.pruneBackups(now, clampedMaxGen);
      return storageKey;
    } catch (e) {
      console.warn('Backup storage error (localStorage full?):', e);
      return '';
    }
  }

  /**
   * 期限切れ・世代超過・容量超過のバックアップを古いものから自動削除する。
   * maxGenerationsPerFile を省略した場合は TTL・全体上限のみ適用し、ユーザー設定の世代数を勝手に5世代へ切り詰めない。
   */
  public static pruneBackups(
    now: number = Date.now(),
    maxGenerationsPerFile?: number
  ): number {
    let removed = 0;
    try {
      const items = this.listBackupsRaw();
      const kept: BackupItem[] = [];

      // 1. 保持期限 (30日) 切れを削除
      for (const item of items) {
        if (item.timestamp > 0 && now - item.timestamp > BACKUP_TTL_MS) {
          localStorage.removeItem(item.key);
          removed++;
        } else {
          kept.push(item);
        }
      }

      // 2. ファイルごとの世代上限を適用（指定時のみ、新しい順）
      let afterGenCap: BackupItem[];
      if (maxGenerationsPerFile !== undefined) {
        const clampedMaxGen = Math.max(1, Math.min(50, Math.floor(maxGenerationsPerFile)));
        const perFileCounts = new Map<string, number>();
        afterGenCap = [];
        for (const item of kept) {
          const groupKey = getBackupGroupName(item.key);
          const count = perFileCounts.get(groupKey) || 0;
          if (count >= clampedMaxGen) {
            localStorage.removeItem(item.key);
            removed++;
          } else {
            perFileCounts.set(groupKey, count + 1);
            afterGenCap.push(item);
          }
        }
      } else {
        afterGenCap = kept;
      }

      // 3. 全体件数・全体容量上限を適用（新しい順に残し、古いものを削除）
      let totalChars = 0;
      let totalCount = 0;
      for (const item of afterGenCap) {
        if (totalCount >= MAX_TOTAL_BACKUPS || totalChars + item.size > MAX_TOTAL_BACKUP_CHARS) {
          localStorage.removeItem(item.key);
          removed++;
        } else {
          totalCount++;
          totalChars += item.size;
        }
      }
    } catch {}
    return removed;
  }

  private static listBackupsRaw(): BackupItem[] {
    const results: BackupItem[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(BACKUP_PREFIX)) {
          const val = localStorage.getItem(key) || '';
          const timestamp = getBackupTimestamp(key);
          const originalFilename = getBackupBaseName(key);
          const d = new Date(timestamp);
          results.push({
            key,
            filename: originalFilename || key,
            timestamp,
            size: val.length,
            formattedDate: timestamp > 0 ? d.toLocaleString('ja-JP') : '不明',
          });
        }
      }
    } catch {}
    return results.sort((a, b) => b.timestamp - a.timestamp);
  }

  /**
   * 保存済みバックアップ一覧の取得（設定世代数・期限切れを反映して整理後に返す）
   */
  public static listBackups(now: number = Date.now(), maxGenerationsPerFile?: number): BackupItem[] {
    this.pruneBackups(now, maxGenerationsPerFile);
    return this.listBackupsRaw();
  }

  /**
   * 特定バックアップ内容の取得
   */
  public static getBackupContent(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  /**
   * 特定バックアップの削除
   */
  public static deleteBackup(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {}
  }

  /**
   * すべてのバックアップを削除
   */
  public static clearAllBackups(): void {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(BACKUP_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {}
  }

  /**
   * 自動保存データの保存（TTL 7日・件数上限・サイズ上限付き）
   */
  public static saveAutoSave(title: string, text: string, now: number = Date.now()): boolean {
    if (!title || text.length > MAX_STORAGE_ENTRY_CHARS) {
      return false;
    }
    const key = `${AUTOSAVE_PREFIX}${title}`;
    const envelope: AutoSaveEnvelope = { v: 1, savedAt: now, text };
    try {
      localStorage.setItem(key, JSON.stringify(envelope));
      this.pruneAutoSaves(now);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 自動保存データ一覧の取得（期限切れを自動削除し、旧形式の平文保存も互換読み取りする）
   */
  public static listAutoSaves(now: number = Date.now()): StoredAutoSaveItem[] {
    const items: StoredAutoSaveItem[] = [];
    const expiredKeys: string[] = [];

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(AUTOSAVE_PREFIX)) continue;
        const title = key.slice(AUTOSAVE_PREFIX.length);
        const raw = localStorage.getItem(key);
        if (!raw) {
          expiredKeys.push(key);
          continue;
        }

        let text = raw;
        let savedAt = now;
        let isLegacyPlain = true;
        try {
          const parsed = JSON.parse(raw);
          if (
            parsed &&
            typeof parsed === 'object' &&
            parsed.v === 1 &&
            typeof parsed.text === 'string' &&
            typeof parsed.savedAt === 'number'
          ) {
            text = parsed.text;
            savedAt = parsed.savedAt;
            isLegacyPlain = false;
          }
        } catch {
          // 旧形式（プレーン文字列）
        }

        if (!text || now - savedAt > AUTOSAVE_TTL_MS) {
          expiredKeys.push(key);
        } else {
          // 旧形式の平文自動保存は初回読み取り時にタイムスタンプ付き新形式へ移行し、7日TTLが確実に効くようにする
          if (isLegacyPlain) {
            try {
              const migrated: AutoSaveEnvelope = { v: 1, savedAt, text };
              localStorage.setItem(key, JSON.stringify(migrated));
            } catch {}
          }
          items.push({ key, title, text, savedAt });
        }
      }

      for (const k of expiredKeys) {
        localStorage.removeItem(k);
      }
    } catch {}

    return items.sort((a, b) => b.savedAt - a.savedAt);
  }

  /**
   * 期限切れ・件数超過・総容量超過の自動保存データを整理する
   */
  public static pruneAutoSaves(now: number = Date.now()): number {
    let removed = 0;
    try {
      const items = this.listAutoSaves(now);
      let totalChars = 0;
      let count = 0;
      for (const item of items) {
        if (count >= MAX_AUTOSAVE_ENTRIES || totalChars + item.text.length > MAX_TOTAL_AUTOSAVE_CHARS) {
          localStorage.removeItem(item.key);
          removed++;
        } else {
          count++;
          totalChars += item.text.length;
        }
      }
    } catch {}
    return removed;
  }

  /**
   * 指定タイトルまたはキーの自動保存データを削除する
   */
  public static removeAutoSave(titleOrKey: string): void {
    try {
      const key = titleOrKey.startsWith(AUTOSAVE_PREFIX)
        ? titleOrKey
        : `${AUTOSAVE_PREFIX}${titleOrKey}`;
      localStorage.removeItem(key);
    } catch {}
  }

  /**
   * すべての自動保存データを削除する
   */
  public static clearAllAutoSaves(): void {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(AUTOSAVE_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {}
  }

  /**
   * マクロスクリプトの登録・キャッシュ保存
   */
  public static registerMacroCode(macroId: number, name: string, code: string, path: string): void {
    try {
      localStorage.setItem(`sakura_macro_code_${macroId}`, code);
      localStorage.setItem(
        `sakura_macro_meta_${macroId}`,
        JSON.stringify({ name, path, updatedAt: Date.now() })
      );
    } catch {}
  }

  /**
   * 登録マクロスクリプトの読み出し
   */
  public static getMacroCode(macroId: number): string | null {
    try {
      return localStorage.getItem(`sakura_macro_code_${macroId}`);
    } catch {
      return null;
    }
  }

  /**
   * キーワード辞書ファイルの保存
   */
  public static saveDictWords(dictName: string, words: string[]): void {
    try {
      localStorage.setItem(`sakura_dict_${dictName}`, JSON.stringify(words));
    } catch {}
  }

  /**
   * キーワード辞書ファイルの読み出し
   */
  public static getDictWords(dictName: string): string[] | null {
    try {
      const raw = localStorage.getItem(`sakura_dict_${dictName}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
}
