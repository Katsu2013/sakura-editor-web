/**
 * PlatformService: ブラウザ環境 (Web SPA) とデスクトップ環境 (Tauri) の両対応ファイルアクセス・ストレージ抽象化レイヤー
 *
 * - ブラウザ時: File System Access API, <input type="file">, IndexedDB / localStorage 仮想ストレージで動作
 * - Tauri時: Tauri Rust ネイティブプラグイン (@tauri-apps/plugin-fs, @tauri-apps/plugin-dialog, @tauri-apps/plugin-shell) を呼び出し可能
 */

import { VALID_LINE_ENDINGS as ALL_LINE_ENDINGS, type CharacterEncoding, type LineEnding } from '../buffer/types';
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
  docId?: string;
  isRawBytes?: boolean;
}

export interface BackupSaveOptions {
  backupType?: 'fixed_ext' | 'datetime' | 'serial';
  ext?: string;
  maxGenerations?: number;
  now?: number;
}

export interface AutoSaveSaveOptions {
  docId?: string;
  encoding?: CharacterEncoding;
  lineEnding?: LineEnding;
  hasBom?: boolean;
  now?: number;
}

export interface AutoSaveEntryInput {
  docId: string;
  fileName: string;
  content: string;
  encoding?: CharacterEncoding;
  lineEnding?: LineEnding;
  hasBom?: boolean;
  timestamp?: number;
}

export interface StoredAutoSaveItem {
  key: string;
  docId?: string;
  title: string;
  fileName: string;
  text: string;
  content: string;
  encoding: CharacterEncoding;
  lineEnding: LineEnding;
  hasBom?: boolean;
  savedAt: number;
  timestamp: number;
}

/** 自動保存・バックアップの容量上限と保持期限（localStorage 約5MB 枠内に収まるよう管理） */
export const AUTOSAVE_PREFIX = 'sakura_autosave_';
export const AUTOSAVE_V2_PREFIX = 'sakura_autosave_v2_';
export const BACKUP_PREFIX = 'sakura_backup_';
export const AUTOSAVE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7日
export const BACKUP_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30日
export const MAX_STORAGE_ENTRY_CHARS = 250_000; // 1件あたり最大25万文字 (UTF-16 約500KB)
export const MAX_AUTOSAVE_ENTRIES = 10;
export const MAX_TOTAL_AUTOSAVE_CHARS = 1_000_000; // 合計100万文字 (UTF-16 約2MB)
export const MAX_TOTAL_BACKUPS = 20;
export const MAX_TOTAL_BACKUP_CHARS = 1_000_000; // 合計100万文字 (UTF-16 約2MB)

interface AutoSaveEnvelopeV1 {
  v: 1;
  savedAt: number;
  text: string;
}

interface AutoSaveEnvelopeV2 {
  v: 2;
  docId: string;
  fileName: string;
  content: string;
  encoding: CharacterEncoding;
  lineEnding: LineEnding;
  hasBom?: boolean;
  timestamp: number;
}

interface BackupRawBytesEnvelope {
  v: 2;
  kind: 'raw_bytes';
  docId: string;
  fileName: string;
  timestamp: number;
  byteLength: number;
  base64: string;
}

interface BackupTextEnvelope {
  v: 2;
  kind: 'text';
  docId: string;
  fileName: string;
  timestamp: number;
  text: string;
}

type BackupEnvelopeV2 = BackupRawBytesEnvelope | BackupTextEnvelope;

interface InternalBackupRecord {
  key: string;
  filename: string;
  groupKey: string;
  timestamp: number;
  size: number;
  docId?: string;
  isRawBytes?: boolean;
}

const VALID_ENCODINGS = new Set<CharacterEncoding>([
  'Shift_JIS',
  'UTF-8',
  'UTF-8-BOM',
  'EUC-JP',
  'ISO-2022-JP',
  'UTF-16LE',
  'UTF-16BE',
  'UTF-7',
  'CESU-8',
  'Latin1',
]);

const VALID_LINE_ENDINGS = new Set<LineEnding>(ALL_LINE_ENDINGS);

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const end = Math.min(bytes.length, i + chunkSize);
    let chunk = '';
    for (let j = i; j < end; j++) {
      chunk += String.fromCharCode(bytes[j]);
    }
    parts.push(chunk);
  }
  const binary = parts.join('');
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  // Fallback for environments without global btoa
  const bufCtor = (globalThis as { Buffer?: { from(s: string, enc: string): { toString(enc: string): string } } }).Buffer;
  if (bufCtor) {
    return bufCtor.from(binary, 'binary').toString('base64');
  }
  throw new Error('Base64 encoding is not supported in this environment');
}

function base64ToUint8Array(base64: string): Uint8Array {
  let binary: string;
  if (typeof atob === 'function') {
    binary = atob(base64);
  } else {
    const bufCtor = (globalThis as { Buffer?: { from(s: string, enc: string): { toString(enc: string): string } } }).Buffer;
    if (!bufCtor) {
      throw new Error('Base64 decoding is not supported in this environment');
    }
    binary = bufCtor.from(base64, 'base64').toString('binary');
  }
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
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

function parseBackupEnvelopeV2(raw: string): BackupEnvelopeV2 | null {
  if (!raw || raw.charCodeAt(0) !== 123 /* '{' */) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.v !== 2) return null;
    if (
      parsed.kind === 'raw_bytes' &&
      typeof parsed.docId === 'string' &&
      typeof parsed.fileName === 'string' &&
      typeof parsed.base64 === 'string' &&
      typeof parsed.timestamp === 'number'
    ) {
      return parsed as BackupRawBytesEnvelope;
    }
    if (
      parsed.kind === 'text' &&
      typeof parsed.docId === 'string' &&
      typeof parsed.fileName === 'string' &&
      typeof parsed.text === 'string' &&
      typeof parsed.timestamp === 'number'
    ) {
      return parsed as BackupTextEnvelope;
    }
  } catch {
    // プレーンテキストの JSON 等の場合はレガシー本文として扱う
  }
  return null;
}

function formatBackupSuffix(
  backupType: 'fixed_ext' | 'datetime' | 'serial',
  ext: string,
  now: number,
  existingGroupCount: number
): string {
  const normalizedExt = ext.startsWith('.') ? ext : `.${ext}`;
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
    return `_${yyyymmdd}${normalizedExt}`;
  }
  if (backupType === 'serial') {
    const serial = String((existingGroupCount % 999) + 1).padStart(3, '0');
    return `_${serial}${normalizedExt}`;
  }
  return normalizedExt;
}

/**
 * formattedDate を初回参照時まで遅延計算する BackupItem を生成 (P22)
 */
function toBackupItem(rec: InternalBackupRecord): BackupItem {
  let cachedFormattedDate: string | undefined;
  const item: BackupItem = {
    key: rec.key,
    filename: rec.filename,
    timestamp: rec.timestamp,
    size: rec.size,
    formattedDate: '',
  };
  if (rec.docId !== undefined) item.docId = rec.docId;
  if (rec.isRawBytes !== undefined) item.isRawBytes = rec.isRawBytes;

  Object.defineProperty(item, 'formattedDate', {
    enumerable: true,
    configurable: true,
    get() {
      if (cachedFormattedDate === undefined) {
        cachedFormattedDate =
          rec.timestamp > 0 ? new Date(rec.timestamp).toLocaleString('ja-JP') : '不明';
      }
      return cachedFormattedDate;
    },
  });

  return item;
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

      let settled = false;
      let focusTimer: ReturnType<typeof setTimeout> | null = null;

      const cleanup = () => {
        if (focusTimer !== null) {
          clearTimeout(focusTimer);
          focusTimer = null;
        }
        window.removeEventListener('focus', onWindowFocus);
        input.removeEventListener('cancel', onCancel);
        input.onchange = null;
      };

      const finish = (result: PickedFileResult | null) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      };

      const onCancel = () => {
        finish(null);
      };

      const onWindowFocus = () => {
        if (focusTimer !== null) {
          clearTimeout(focusTimer);
        }
        focusTimer = setTimeout(() => {
          focusTimer = null;
          if (!settled && (!input.files || input.files.length === 0)) {
            finish(null);
          }
        }, 500);
      };

      input.onchange = (e) => {
        if (focusTimer !== null) {
          clearTimeout(focusTimer);
          focusTimer = null;
        }
        window.removeEventListener('focus', onWindowFocus);
        input.removeEventListener('cancel', onCancel);

        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) {
          finish(null);
          return;
        }
        if (file.size > maxBytes) {
          checkConfigFileSize({ name: file.name, size: file.size });
          finish(null);
          return;
        }

        const reader = new FileReader();
        reader.onload = async (event) => {
          const arrayBuf = event.target?.result as ArrayBuffer;
          if (!arrayBuf) {
            finish(null);
            return;
          }
          await CharEncoding.ensureLoaded();
          const rawBytes = new Uint8Array(arrayBuf);
          const decoded = CharEncoding.decode(rawBytes);
          finish({
            name: file.name,
            path: `(選択済み) ${file.name}`,
            content: decoded.text,
            size: file.size,
            encoding: decoded.encoding,
          });
        };
        reader.onerror = () => finish(null);
        reader.readAsArrayBuffer(file);
      };

      // キャンセル検知（標準 cancel イベント + window focus フォールバック）
      input.addEventListener('cancel', onCancel, { once: true });
      window.addEventListener('focus', onWindowFocus, { once: true });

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
   * localStorage 上の全バックアップを1回だけ走査する内部ヘルパー（toLocaleString を呼ばない・P22）
   */
  private static scanBackupRecords(): InternalBackupRecord[] {
    const records: InternalBackupRecord[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(BACKUP_PREFIX)) continue;
        const val = localStorage.getItem(key) || '';
        const env = parseBackupEnvelopeV2(val);
        if (env) {
          records.push({
            key,
            filename: env.fileName || getBackupBaseName(key) || key,
            groupKey: `doc:${env.docId}`,
            timestamp: env.timestamp || getBackupTimestamp(key),
            size: val.length,
            docId: env.docId,
            isRawBytes: env.kind === 'raw_bytes',
          });
        } else {
          records.push({
            key,
            filename: getBackupBaseName(key) || key,
            groupKey: getBackupGroupName(key),
            timestamp: getBackupTimestamp(key),
            size: val.length,
          });
        }
      }
    } catch {}
    return records.sort((a, b) => b.timestamp - a.timestamp);
  }

  /**
   * 走査済みレコード配列に対して TTL・世代上限・総件数/総容量上限を適用する（追加走査ゼロ・P22）
   * reserve を指定すると、これから保存する1件分の枠を事前に空ける
   */
  private static pruneBackupRecords(
    records: InternalBackupRecord[],
    now: number,
    maxGenerationsPerFile?: number,
    reserve?: { groupKey: string; size: number; replaceKey?: string }
  ): { removed: number; kept: InternalBackupRecord[] } {
    let removed = 0;
    const validAfterTtl: InternalBackupRecord[] = [];

    // 1. 保持期限 (30日) 切れを削除
    for (const rec of records) {
      if (reserve?.replaceKey && rec.key === reserve.replaceKey) {
        continue;
      }
      if (rec.timestamp > 0 && now - rec.timestamp > BACKUP_TTL_MS) {
        try {
          localStorage.removeItem(rec.key);
        } catch {}
        removed++;
      } else {
        validAfterTtl.push(rec);
      }
    }

    // 2. ファイル / docId ごとの世代上限を適用（指定時のみ、新しい順）
    let afterGenCap: InternalBackupRecord[];
    if (maxGenerationsPerFile !== undefined) {
      const clampedMaxGen = Math.max(1, Math.min(50, Math.floor(maxGenerationsPerFile)));
      const perFileCounts = new Map<string, number>();
      if (reserve) {
        perFileCounts.set(reserve.groupKey, 1);
      }
      afterGenCap = [];
      for (const rec of validAfterTtl) {
        const count = perFileCounts.get(rec.groupKey) || 0;
        if (count >= clampedMaxGen) {
          try {
            localStorage.removeItem(rec.key);
          } catch {}
          removed++;
        } else {
          perFileCounts.set(rec.groupKey, count + 1);
          afterGenCap.push(rec);
        }
      }
    } else {
      afterGenCap = validAfterTtl;
    }

    // 3. 全体件数・全体容量上限を適用（新しい順に残し、古いものを削除）
    let totalCount = reserve ? 1 : 0;
    let totalChars = reserve ? reserve.size : 0;
    const kept: InternalBackupRecord[] = [];

    for (const rec of afterGenCap) {
      if (totalCount >= MAX_TOTAL_BACKUPS || totalChars + rec.size > MAX_TOTAL_BACKUP_CHARS) {
        try {
          localStorage.removeItem(rec.key);
        } catch {}
        removed++;
      } else {
        totalCount++;
        totalChars += rec.size;
        kept.push(rec);
      }
    }

    return { removed, kept };
  }

  /**
   * 上書き保存前に保存先の原バイト列を docId 単位で同期退避する (S02)
   * 保存失敗（容量超過・localStorage 制限等）時は false を返し、呼び出し側で上書きを中止できる。
   */
  public static saveBackupBytes(
    docId: string,
    fileName: string,
    originalBytes: Uint8Array,
    options?: BackupSaveOptions
  ): boolean {
    return this.saveBackupOriginal(docId, fileName, originalBytes, options).ok;
  }

  /**
   * 上書き保存前に原本（Uint8Array 生バイト列または文字列）を docId 単位で同期退避する (S02)
   */
  public static saveBackupOriginal(
    docId: string,
    fileName: string,
    originalTextOrBytes: string | Uint8Array,
    options?: BackupSaveOptions
  ): { ok: boolean; key: string } {
    const cleanDocId = (docId || '').trim();
    const cleanFileName = (fileName || '').trim();
    if (!cleanDocId || !cleanFileName) {
      return { ok: false, key: '' };
    }

    const now = options?.now ?? Date.now();
    const backupType = options?.backupType ?? 'fixed_ext';
    const ext = options?.ext ?? '.bak';
    const clampedMaxGen = Math.max(1, Math.min(50, Math.floor(options?.maxGenerations ?? 5)));

    let serialized: string;
    try {
      if (originalTextOrBytes instanceof Uint8Array) {
        // Base64 変換前におおよそのサイズ超過を即時判定
        const approxBase64Len = Math.ceil(originalTextOrBytes.byteLength / 3) * 4;
        if (approxBase64Len + 256 > MAX_STORAGE_ENTRY_CHARS) {
          console.warn(
            `Backup skipped: "${cleanFileName}" raw bytes exceed ${MAX_STORAGE_ENTRY_CHARS} chars limit.`
          );
          return { ok: false, key: '' };
        }
        const env: BackupRawBytesEnvelope = {
          v: 2,
          kind: 'raw_bytes',
          docId: cleanDocId,
          fileName: cleanFileName,
          timestamp: now,
          byteLength: originalTextOrBytes.byteLength,
          base64: uint8ArrayToBase64(originalTextOrBytes),
        };
        serialized = JSON.stringify(env);
      } else {
        if (originalTextOrBytes.length + 256 > MAX_STORAGE_ENTRY_CHARS) {
          console.warn(
            `Backup skipped: "${cleanFileName}" exceeds ${MAX_STORAGE_ENTRY_CHARS} chars limit.`
          );
          return { ok: false, key: '' };
        }
        const env: BackupTextEnvelope = {
          v: 2,
          kind: 'text',
          docId: cleanDocId,
          fileName: cleanFileName,
          timestamp: now,
          text: originalTextOrBytes,
        };
        serialized = JSON.stringify(env);
      }
    } catch (e) {
      console.warn('Backup serialization error:', e);
      return { ok: false, key: '' };
    }

    if (serialized.length > MAX_STORAGE_ENTRY_CHARS) {
      console.warn(
        `Backup skipped: "${cleanFileName}" payload exceeds ${MAX_STORAGE_ENTRY_CHARS} chars limit.`
      );
      return { ok: false, key: '' };
    }

    const groupKey = `doc:${cleanDocId}`;
    // localStorage 走査は 1 回のみ (P22)
    const records = this.scanBackupRecords();
    const existingGroupCount =
      backupType === 'serial' ? records.filter((r) => r.groupKey === groupKey).length : 0;
    const finalExt = formatBackupSuffix(backupType, ext, now, existingGroupCount);
    const storageKey = `${BACKUP_PREFIX}${cleanFileName}${finalExt}_${now}`;

    try {
      this.pruneBackupRecords(records, now, clampedMaxGen, {
        groupKey,
        size: serialized.length,
        replaceKey: storageKey,
      });
      localStorage.setItem(storageKey, serialized);
      return { ok: true, key: storageKey };
    } catch (e) {
      console.warn('Backup storage error (localStorage full?):', e);
      return { ok: false, key: '' };
    }
  }

  /**
   * バックアップの保存（世代上限・総数上限・サイズ上限・TTL を 1 回の localStorage 走査で強制・P22）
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
    const normalizedExt = ext.startsWith('.') ? ext : `.${ext}`;
    const groupTarget = `${filename}${normalizedExt}`;

    // localStorage 走査は保存あたり 1 回のみ (P22)
    const records = this.scanBackupRecords();
    const existingGroupCount =
      backupType === 'serial' ? records.filter((r) => r.groupKey === groupTarget).length : 0;
    const finalExt = formatBackupSuffix(backupType, normalizedExt, now, existingGroupCount);
    const storageKey = `${BACKUP_PREFIX}${filename}${finalExt}_${now}`;
    const groupKey = getBackupGroupName(storageKey);

    try {
      this.pruneBackupRecords(records, now, clampedMaxGen, {
        groupKey,
        size: content.length,
        replaceKey: storageKey,
      });
      localStorage.setItem(storageKey, content);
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
    try {
      const records = this.scanBackupRecords();
      return this.pruneBackupRecords(records, now, maxGenerationsPerFile).removed;
    } catch {
      return 0;
    }
  }

  /**
   * 保存済みバックアップ一覧の取得（1 回の走査で整理後に返し、formattedDate は遅延計算・P22）
   */
  public static listBackups(now: number = Date.now(), maxGenerationsPerFile?: number): BackupItem[] {
    try {
      const records = this.scanBackupRecords();
      const { kept } = this.pruneBackupRecords(records, now, maxGenerationsPerFile);
      return kept.map(toBackupItem);
    } catch {
      return [];
    }
  }

  /**
   * 特定バックアップの原バイト列を取得（saveBackupBytes で保存したエントリ用・S02）
   */
  public static getBackupBytes(key: string): Uint8Array | null {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return null;
      const env = parseBackupEnvelopeV2(raw);
      if (env && env.kind === 'raw_bytes') {
        return base64ToUint8Array(env.base64);
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * 特定バックアップ内容の取得（v2 エンベロープおよび旧プレーンテキスト両対応）
   */
  public static getBackupContent(key: string): string | null {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return null;
      const env = parseBackupEnvelopeV2(raw);
      if (!env) return raw;
      if (env.kind === 'text') return env.text;
      const bytes = base64ToUint8Array(env.base64);
      return CharEncoding.decode(bytes).text;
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

  private static writeAutoSaveWithQuotaRetry(
    key: string,
    serialized: string,
    now: number
  ): boolean {
    try {
      this.pruneAutoSaves(now);
      localStorage.setItem(key, serialized);
      this.pruneAutoSaves(now);
      return true;
    } catch {
      // QuotaExceededError 等: 最も古い自動保存エントリを退避して 1 回だけ再試行する
      try {
        const existing = this.listAutoSaves(now).filter((it) => it.key !== key);
        if (existing.length > 0) {
          const oldest = existing[existing.length - 1];
          localStorage.removeItem(oldest.key);
          localStorage.setItem(key, serialized);
          this.pruneAutoSaves(now);
          return true;
        }
      } catch {
        // 退避後の再試行でも失敗
      }
      return false;
    }
  }

  /**
   * 文書固有 ID (`docId`) でキー付けした自動保存データの保存 (S05)
   * 同名ファイルが別タブに存在しても上書き衝突せず、文字コード・改行コード・BOM を保持する。
   */
  public static saveAutoSaveEntry(entry: AutoSaveEntryInput): boolean {
    const cleanDocId = (entry.docId || '').trim();
    const cleanFileName = (entry.fileName || '').trim();
    if (!cleanDocId || !cleanFileName || entry.content.length > MAX_STORAGE_ENTRY_CHARS) {
      return false;
    }
    const now = entry.timestamp ?? Date.now();
    const encoding: CharacterEncoding =
      entry.encoding && VALID_ENCODINGS.has(entry.encoding) ? entry.encoding : 'UTF-8';
    const lineEnding: LineEnding =
      entry.lineEnding && VALID_LINE_ENDINGS.has(entry.lineEnding) ? entry.lineEnding : 'CRLF';

    const envelope: AutoSaveEnvelopeV2 = {
      v: 2,
      docId: cleanDocId,
      fileName: cleanFileName,
      content: entry.content,
      encoding,
      lineEnding,
      timestamp: now,
    };
    if (typeof entry.hasBom === 'boolean') {
      envelope.hasBom = entry.hasBom;
    }

    const key = `${AUTOSAVE_V2_PREFIX}${cleanDocId}`;
    return this.writeAutoSaveWithQuotaRetry(key, JSON.stringify(envelope), now);
  }

  /**
   * 自動保存データの保存（TTL 7日・件数上限・サイズ上限付き）
   * 第3引数に AutoSaveSaveOptions（docId 付き）を渡すと S05 の v2 形式で保存、
   * 数値タイムスタンプまたは省略時は既存互換の v1 形式で保存する。
   */
  public static saveAutoSave(
    title: string,
    text: string,
    nowOrOptions: number | AutoSaveSaveOptions = Date.now()
  ): boolean {
    if (typeof nowOrOptions === 'object' && nowOrOptions !== null) {
      if (nowOrOptions.docId) {
        return this.saveAutoSaveEntry({
          docId: nowOrOptions.docId,
          fileName: title,
          content: text,
          encoding: nowOrOptions.encoding,
          lineEnding: nowOrOptions.lineEnding,
          hasBom: nowOrOptions.hasBom,
          timestamp: nowOrOptions.now,
        });
      }
      const now = nowOrOptions.now ?? Date.now();
      return this.saveAutoSaveLegacyV1(title, text, now);
    }
    return this.saveAutoSaveLegacyV1(title, text, nowOrOptions);
  }

  private static saveAutoSaveLegacyV1(title: string, text: string, now: number): boolean {
    if (!title || text.length > MAX_STORAGE_ENTRY_CHARS) {
      return false;
    }
    const key = `${AUTOSAVE_PREFIX}${title}`;
    const envelope: AutoSaveEnvelopeV1 = { v: 1, savedAt: now, text };
    return this.writeAutoSaveWithQuotaRetry(key, JSON.stringify(envelope), now);
  }

  /**
   * 自動保存データ一覧の取得（v2 docId 形式 + 旧 v1/平文形式を後方互換読み取りし、期限切れを自動削除）
   */
  public static listAutoSaves(now: number = Date.now()): StoredAutoSaveItem[] {
    const items: StoredAutoSaveItem[] = [];
    const expiredKeys: string[] = [];

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(AUTOSAVE_PREFIX)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) {
          expiredKeys.push(key);
          continue;
        }

        if (key.startsWith(AUTOSAVE_V2_PREFIX)) {
          try {
            const parsed = JSON.parse(raw) as Partial<AutoSaveEnvelopeV2>;
            if (
              parsed &&
              typeof parsed === 'object' &&
              parsed.v === 2 &&
              typeof parsed.docId === 'string' &&
              typeof parsed.fileName === 'string' &&
              typeof parsed.content === 'string' &&
              typeof parsed.timestamp === 'number'
            ) {
              if (!parsed.content || now - parsed.timestamp > AUTOSAVE_TTL_MS) {
                expiredKeys.push(key);
              } else {
                const encoding: CharacterEncoding =
                  parsed.encoding && VALID_ENCODINGS.has(parsed.encoding)
                    ? parsed.encoding
                    : 'UTF-8';
                const lineEnding: LineEnding =
                  parsed.lineEnding && VALID_LINE_ENDINGS.has(parsed.lineEnding)
                    ? parsed.lineEnding
                    : 'CRLF';
                const item: StoredAutoSaveItem = {
                  key,
                  docId: parsed.docId,
                  title: parsed.fileName,
                  fileName: parsed.fileName,
                  text: parsed.content,
                  content: parsed.content,
                  encoding,
                  lineEnding,
                  savedAt: parsed.timestamp,
                  timestamp: parsed.timestamp,
                };
                if (typeof parsed.hasBom === 'boolean') {
                  item.hasBom = parsed.hasBom;
                }
                items.push(item);
              }
              continue;
            }
          } catch {
            // 破損した v2 エントリは削除対象とする
          }
          expiredKeys.push(key);
          continue;
        }

        // 旧形式 (v1 JSON / 平文文字列)
        const title = key.slice(AUTOSAVE_PREFIX.length);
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
              const migrated: AutoSaveEnvelopeV1 = { v: 1, savedAt, text };
              localStorage.setItem(key, JSON.stringify(migrated));
            } catch {}
          }
          items.push({
            key,
            title,
            fileName: title,
            text,
            content: text,
            encoding: 'UTF-8',
            lineEnding: 'CRLF',
            savedAt,
            timestamp: savedAt,
          });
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
   * 指定された docId / フルキー / 旧形式ファイル名に一致する自動保存エントリのみを削除する (S05)。
   * 同名 fileName を持つ別タブの v2 エントリは誤削除しない。
   */
  public static clearAutoSave(docIdOrFileName: string): void {
    if (!docIdOrFileName) return;
    try {
      if (docIdOrFileName.startsWith(AUTOSAVE_PREFIX)) {
        localStorage.removeItem(docIdOrFileName);
        return;
      }
      const v2Key = `${AUTOSAVE_V2_PREFIX}${docIdOrFileName}`;
      if (localStorage.getItem(v2Key) !== null) {
        localStorage.removeItem(v2Key);
        return;
      }
      // 旧形式キーのみ削除（他タブの v2_<otherDocId> へは一切干渉しない）
      localStorage.removeItem(`${AUTOSAVE_PREFIX}${docIdOrFileName}`);
    } catch {}
  }

  /**
   * 指定タイトル・docId・またはキーの自動保存データを削除する（既存呼び出し元互換エイリアス）
   */
  public static removeAutoSave(titleOrKey: string): void {
    this.clearAutoSave(titleOrKey);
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
