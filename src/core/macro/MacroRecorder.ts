/**
 * 本家サクラエディタ .mac 形式のシングルクォート文字列リテラルへエスケープ変換する
 */
export function formatSakuraMacroString(text: string): string {
  const escaped = text
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t');
  return `'${escaped}'`;
}

/**
 * マクロ記録レコーダ
 * 本家サクラエディタ Ver. 2.4.3 の .mac 形式 (//キーボードマクロのファイル + S_* コマンド + S_ReDraw(0);) で記録する
 */
export class MacroRecorder {
  private isRecording: boolean = false;
  private recordedCommands: string[] = [];

  public start(): void {
    this.isRecording = true;
    this.recordedCommands = [];
  }

  public stop(): string {
    this.isRecording = false;
    return this.getMacroScript();
  }

  public getIsRecording(): boolean {
    return this.isRecording;
  }

  public record(command: string): void {
    if (!this.isRecording) return;
    this.recordedCommands.push(command);
  }

  public getMacroScript(): string {
    if (this.recordedCommands.length === 0) return '';
    return [
      '//キーボードマクロのファイル',
      ...this.recordedCommands,
      'S_ReDraw(0);',
    ].join('\r\n');
  }

  public hasRecorded(): boolean {
    return this.recordedCommands.length > 0;
  }
}
