import type { TypeSettingItem } from './TypeSettingsModel';

function parseBoundedInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined) return fallback;
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export class SakuraIni {
  /**
   * TypeSettingItem をサクラエディタの sakura.ini 形式の文字列へ変換
   */
  public static exportToIni(settings: TypeSettingItem): string {
    const wrapModeNum = settings.wrapConfig.wrapMode === 'column' ? 0 : settings.wrapConfig.wrapMode === 'window' ? 1 : 2;

    const lines: string[] = [
      '; サクラエディタ 設定ファイル (sakura.ini 互換形式)',
      '[Sakura]',
      `nRulerHeight=20`,
      `nFontSize=${settings.fontSize}`,
      `szFontName="${settings.fontFamily}"`,
      `nLineSpace=${settings.lineSpacing || 2}`,
      `bShowRuler=${settings.showRuler ? 1 : 0}`,
      `bShowLineNum=${settings.showLineNumbers ? 1 : 0}`,
      `nLineNumType=${settings.lineNumberType === 'visual' ? 1 : 0}`,
      '',
      '[Type_Current]',
      `szTypeName="${settings.syntaxName}"`,
      `nTabSize=${settings.wrapConfig.tabSize}`,
      `nMaxLineKetas=${settings.wrapConfig.wrapColumn}`,
      `nWrapType=${wrapModeNum}`,
      `bShowFullSpace=${settings.showSymbols.fullSpace ? 1 : 0}`,
      `bShowHalfSpace=${settings.showSymbols.halfSpace ? 1 : 0}`,
      `bShowTab=${settings.showSymbols.tab ? 1 : 0}`,
      `bShowEOL=${settings.showSymbols.lineEnd ? 1 : 0}`,
      `bShowEOF=${settings.showSymbols.eof ? 1 : 0}`,
      '',
      '[Colors]',
      'clrBack=16777215',       // #ffffff
      'clrText=0',              // #000000
      'clrKeyword=16711680',    // #0000ff
      'clrComment=32768',       // #008000
      'clrString=2763429',      // #a52a2a
    ];

    return lines.join('\r\n');
  }

  /**
   * sakura.ini 形式のテキストから TypeSettings を安全に検証しつつ復元
   */
  public static parseFromIni(iniText: string): Partial<TypeSettingItem> {
    const lines = iniText.split(/\r\n|\r|\n/);
    const parsed: Record<string, string> = {};

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith(';') || line.startsWith('[')) continue;
      const idx = line.indexOf('=');
      if (idx !== -1) {
        const key = line.substring(0, idx).trim();
        let val = line.substring(idx + 1).trim();
        if (val.startsWith('"') && val.endsWith('"') && val.length >= 2) {
          val = val.substring(1, val.length - 1);
        }
        parsed[key] = val;
      }
    }

    const wrapMode: 'column' | 'window' | 'none' =
      parsed['nWrapType'] === '1' ? 'window' : parsed['nWrapType'] === '2' ? 'none' : 'column';
    const wrapColumn = parseBoundedInt(parsed['nMaxLineKetas'], 80, 10, 10000);
    const tabSize = parseBoundedInt(parsed['nTabSize'], 4, 1, 32);
    const fontSize = parseBoundedInt(parsed['nFontSize'], 14, 6, 72);
    const fontFamily = (parsed['szFontName'] || "'BIZ UDGothic', 'MS Gothic', monospace").slice(0, 300);
    const lineSpacing = parseBoundedInt(parsed['nLineSpace'], 2, 0, 40);
    const showRuler = parsed['bShowRuler'] !== '0';
    const showLineNumbers = parsed['bShowLineNum'] !== '0';
    const lineNumberType = parsed['nLineNumType'] === '1' ? 'visual' : 'logical';
    const syntaxName = (parsed['szTypeName'] || 'Text').slice(0, 100);

    return {
      fontSize,
      fontFamily,
      lineSpacing,
      showRuler,
      showLineNumbers,
      lineNumberType,
      syntaxName,
      wrapConfig: {
        wrapMode,
        wrapColumn,
        tabSize,
      },
      showSymbols: {
        fullSpace: parsed['bShowFullSpace'] !== '0',
        halfSpace: parsed['bShowHalfSpace'] === '1',
        tab: parsed['bShowTab'] !== '0',
        lineEnd: parsed['bShowEOL'] !== '0',
        eof: parsed['bShowEOF'] !== '0',
      },
    };
  }
}
