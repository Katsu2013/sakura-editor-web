import type { Position } from '../core/buffer/types';
import { normalizeShortcutCombo } from '../core/config/SakuraFunctionCodes';

export interface InputBridgeHandlers {
  onInsertText: (text: string) => void;
  onDeleteChar: (direction: 'backspace' | 'delete') => void;
  onDeleteWord?: (direction: 'left' | 'right') => void;
  onMoveCursor: (deltaLine: number, deltaCol: number, select: boolean, isBoxSelect: boolean) => void;
  onSetCursor: (pos: Position, select: boolean, isBoxSelect: boolean) => void;
  onBoxDrag: (startLine: number, endLine: number, startCol: number, endCol: number) => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: (text: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onScroll: (deltaX: number, deltaY: number) => void;
  onBookmarkToggle?: () => void;
  onBookmarkNext?: () => void;
  onBookmarkPrev?: () => void;
  onBracketJump?: () => void;
  onEscape?: () => void;
  onNavigateHome?: (select: boolean, isFileTop: boolean) => void;
  onNavigateEnd?: (select: boolean, isFileBottom: boolean) => void;
  onNavigatePage?: (direction: 'up' | 'down', select: boolean) => void;
  onNavigateWord?: (direction: 'left' | 'right', select: boolean) => void;
  onToggleOverstrike?: () => void;
  onZoomWheel?: (direction: number) => void;
  onWordComplete?: () => void;
  onIncrementalSearch?: (backward: boolean) => void;
  onCompositionChange?: (text: string | null) => void;
  onSelectAll?: () => void;
  onSave?: () => void;
  onFind?: () => void;
  onFindNext?: () => void;
  onFindPrev?: () => void;
  onReplace?: () => void;
  onJump?: () => void;
  onIndent?: () => void;
  onUnindent?: () => void;
  onDeleteSelection?: () => void;
  /** 共通設定のカスタムキー割り当て取得（指定キーが上書きされている場合はグローバル側へ委譲） */
  getCustomKeyBindings?: () => Record<string, string> | undefined;
  /** 共通設定の複数キー割り当て取得（1コマンド複数キー時のグローバル委譲用） */
  getMultiKeyBindings?: () => Record<string, string[]> | undefined;
  /** 共通設定で明示解除されたキー一覧（既定ショートカットの復活抑止用） */
  getUnboundKeys?: () => string[] | undefined;
  /** 共通設定のホイール動作設定取得 */
  getWheelConfig?: () => { scrollLines: number; pageModifier: string; horizModifier: string } | undefined;
}

export class InputBridge {
  private container: HTMLElement;
  private hiddenTextarea: HTMLTextAreaElement;
  private handlers: InputBridgeHandlers;
  private isComposing: boolean = false;
  private justComposed: boolean = false;
  private readOnly: boolean = false;
  private onWheelBound: (e: WheelEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;

  constructor(container: HTMLElement, handlers: InputBridgeHandlers) {
    this.container = container;
    this.handlers = handlers;

    // 不可視 Textarea の生成
    const textarea = document.createElement('textarea');
    textarea.setAttribute('autocapitalize', 'off');
    textarea.setAttribute('autocomplete', 'off');
    textarea.setAttribute('autocorrect', 'off');
    textarea.setAttribute('spellcheck', 'false');
    textarea.setAttribute('tabindex', '0');
    textarea.setAttribute('role', 'textbox');
    textarea.setAttribute('aria-label', 'サクラエディタ本文');
    textarea.setAttribute('aria-multiline', 'true');
    textarea.style.position = 'absolute';
    textarea.style.top = '0px';
    textarea.style.left = '0px';
    textarea.style.width = '1px';
    textarea.style.height = '1px';
    textarea.style.opacity = '0';
    textarea.style.color = 'transparent';
    textarea.style.background = 'transparent';
    textarea.style.border = 'none';
    textarea.style.outline = 'none';
    textarea.style.resize = 'none';
    textarea.style.overflow = 'hidden';
    textarea.style.whiteSpace = 'pre';
    textarea.style.padding = '0';
    textarea.style.margin = '0';
    textarea.style.pointerEvents = 'none';
    textarea.style.zIndex = '0';

    container.appendChild(textarea);
    this.hiddenTextarea = textarea;

    this.onWheelBound = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey && !e.shiftKey && !e.altKey) {
        this.handlers.onZoomWheel?.(-Math.sign(e.deltaY));
        return;
      }
      const wheelCfg = this.handlers.getWheelConfig?.();
      const scrollLines = wheelCfg?.scrollLines ?? 3;
      const matchesMod = (modStr: string | undefined): boolean => {
        if (!modStr || modStr === '組み合わせなし') return false;
        const upper = modStr.toUpperCase();
        const needCtrl = upper.includes('CTRL');
        const needShift = upper.includes('SHIFT');
        const needAlt = upper.includes('ALT');
        return e.ctrlKey === needCtrl && e.shiftKey === needShift && e.altKey === needAlt;
      };

      if (matchesMod(wheelCfg?.pageModifier)) {
        this.handlers.onNavigatePage?.(e.deltaY >= 0 ? 'down' : 'up', false);
        return;
      }
      const linePx = 20;
      const pagePx = Math.max(200, this.container.clientHeight || 400);
      const deltaFactor = e.deltaMode === 1 ? linePx : e.deltaMode === 2 ? pagePx : 1;
      const normDeltaX = e.deltaX * deltaFactor;
      const normDeltaY = e.deltaY * deltaFactor;
      if (e.shiftKey || matchesMod(wheelCfg?.horizModifier)) {
        const horizDelta = Math.abs(normDeltaX) > Math.abs(normDeltaY) ? normDeltaX : normDeltaY;
        this.handlers.onScroll(horizDelta, 0);
        return;
      }
      const scale = Math.max(1, scrollLines) / 3;
      this.handlers.onScroll(normDeltaX, normDeltaY * scale);
    };

    this.onMouseDownBound = () => {
      this.focus();
    };

    this.attachEventListeners();
  }

  public focus(): void {
    if (this.hiddenTextarea) {
      try {
        this.hiddenTextarea.focus({ preventScroll: true });
      } catch {
        this.hiddenTextarea.focus();
      }
    }
  }

  public blur(): void {
    if (this.hiddenTextarea) {
      this.hiddenTextarea.value = '';
      this.hiddenTextarea.blur();
    }
  }

  public isFocused(): boolean {
    return document.activeElement === this.hiddenTextarea;
  }

  public setHandlers(handlers: InputBridgeHandlers): void {
    this.handlers = handlers;
  }

  public setReadOnly(readOnly: boolean): void {
    this.readOnly = readOnly;
    this.hiddenTextarea.readOnly = readOnly;
  }

  /**
   * カーソル位置に合わせて透明Textareaの座標を更新（IMEウィンドウ位置の追従）
   */
  public updateCursorPosition(x: number, y: number): void {
    this.hiddenTextarea.style.top = `${Math.max(0, y)}px`;
    this.hiddenTextarea.style.left = `${Math.max(0, x)}px`;
  }

  private attachEventListeners(): void {
    const ta = this.hiddenTextarea;

    // 1. IME 変換イベント
    ta.addEventListener('compositionstart', () => {
      if (document.body.dataset.sakuraMenuOpen === 'true' || this.readOnly || ta.readOnly) {
        ta.value = '';
        if (document.body.dataset.sakuraMenuOpen === 'true') {
          ta.blur();
        }
        return;
      }
      this.isComposing = true;
      this.justComposed = false;
      this.handlers.onDeleteSelection?.();
      this.handlers.onCompositionChange?.('');
    });

    ta.addEventListener('compositionupdate', (e) => {
      if (document.body.dataset.sakuraMenuOpen === 'true' || this.readOnly || ta.readOnly) {
        ta.value = '';
        return;
      }
      this.handlers.onCompositionChange?.(e.data || '');
    });

    ta.addEventListener('compositionend', (e) => {
      this.isComposing = false;
      this.handlers.onCompositionChange?.(null);
      if (document.body.dataset.sakuraMenuOpen === 'true' || this.readOnly || ta.readOnly) {
        ta.value = '';
        return;
      }
      const text = e.data;
      if (text) {
        this.handlers.onInsertText(text);
      }
      ta.value = '';
      // ブラウザによっては compositionend 後に重複 input が発火するため、同一タスク内のみ抑止
      this.justComposed = true;
      setTimeout(() => {
        this.justComposed = false;
      }, 0);
    });

    // 2. 通常の入力イベント
    ta.addEventListener('input', (e) => {
      if (document.body.dataset.sakuraMenuOpen === 'true') {
        ta.value = '';
        return;
      }
      if (this.isComposing) return;
      if (this.justComposed) {
        this.justComposed = false;
        ta.value = '';
        return;
      }
      const inputEvent = e as InputEvent;
      if (inputEvent.inputType === 'insertCompositionText') {
        ta.value = '';
        return;
      }
      const text = inputEvent.data ?? ta.value;
      if (text) {
        this.handlers.onInsertText(text);
      }
      ta.value = '';
    });

    // 3. キーダウン（ショートカット & ナビゲーション）
    ta.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) return;
      if (document.body.dataset.sakuraMenuOpen === 'true') return;
      const isCtrl = e.ctrlKey || e.metaKey;
      const isShift = e.shiftKey;
      const isAlt = e.altKey;

      if (this.isComposing || e.isComposing || e.keyCode === 229) return;

      // 共通設定のカスタムキー割り当てで上書きまたは明示解除されているキー組み合わせを判定
      const customBinds = this.handlers.getCustomKeyBindings?.();
      const multiBinds = this.handlers.getMultiKeyBindings?.();
      const unboundKeys = this.handlers.getUnboundKeys?.();
      if (
        (customBinds || multiBinds || unboundKeys) &&
        (isCtrl || isAlt || /^F\d+$|^Escape$|^Insert$|^Delete$/i.test(e.key))
      ) {
        const parts: string[] = [];
        if (isCtrl) parts.push('Ctrl');
        if (isAlt) parts.push('Alt');
        if (isShift) parts.push('Shift');
        let keyToken = e.key;
        if (keyToken === 'Escape') keyToken = 'Esc';
        else if (keyToken === ' ') keyToken = 'Space';
        else if (keyToken.length === 1) keyToken = keyToken.toUpperCase();
        parts.push(keyToken);
        const comboUpper = normalizeShortcutCombo(parts.join('+'));
        if (multiBinds) {
          for (const list of Object.values(multiBinds)) {
            if (list.some((sc) => sc && normalizeShortcutCombo(sc) === comboUpper)) {
              return;
            }
          }
        }
        if (customBinds) {
          for (const boundVal of Object.values(customBinds)) {
            if (boundVal && normalizeShortcutCombo(boundVal) === comboUpper) {
              // App.tsx のグローバルキーバインドで実行させるためここでは横取りしない
              return;
            }
          }
        }
        if (
          unboundKeys &&
          unboundKeys.some((sc) => sc && normalizeShortcutCombo(sc) === comboUpper)
        ) {
          // 明示解除（0）されたキーは内蔵デフォルトを発火させない
          e.preventDefault();
          return;
        }
      }

      // Undo / Redo (本家標準 Alt+Backspace も Undo 対応)
      if ((isCtrl && !isShift && e.key.toLowerCase() === 'z') || (isAlt && !isCtrl && !isShift && e.key === 'Backspace')) {
        e.preventDefault();
        this.handlers.onUndo();
        return;
      }
      if ((isCtrl && e.key.toLowerCase() === 'y') || (isCtrl && isShift && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        this.handlers.onRedo();
        return;
      }

      // すべて選択 Ctrl+A
      if (isCtrl && !isShift && !isAlt && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        this.handlers.onSelectAll?.();
        return;
      }

      // 保存 Ctrl+S
      if (isCtrl && !isShift && !isAlt && e.key.toLowerCase() === 's') {
        e.preventDefault();
        this.handlers.onSave?.();
        return;
      }

      // 検索 Ctrl+F
      if (isCtrl && !isShift && !isAlt && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        this.handlers.onFind?.();
        return;
      }

      // 置換 Ctrl+R
      if (isCtrl && !isShift && !isAlt && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        this.handlers.onReplace?.();
        return;
      }

      // 指定行ジャンプ Ctrl+J
      if (isCtrl && !isShift && !isAlt && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        this.handlers.onJump?.();
        return;
      }

      // 次を検索 / 前を検索 F3 / Shift+F3
      if (e.key === 'F3') {
        e.preventDefault();
        if (isShift) {
          this.handlers.onFindPrev?.();
        } else {
          this.handlers.onFindNext?.();
        }
        return;
      }

      // ブックマーク設定/解除 Ctrl+F2 (F11 はアウトライン解析のためグローバル側で処理)
      if (isCtrl && e.key === 'F2') {
        e.preventDefault();
        this.handlers.onBookmarkToggle?.();
        return;
      }
      // ブックマーク移動 F2 / Shift+F2
      if (e.key === 'F2') {
        e.preventDefault();
        if (isShift) {
          this.handlers.onBookmarkPrev?.();
        } else {
          this.handlers.onBookmarkNext?.();
        }
        return;
      }
      // 対括弧ジャンプ Ctrl+[
      if (isCtrl && (e.key === '[' || e.key === 'bracketleft')) {
        e.preventDefault();
        this.handlers.onBracketJump?.();
        return;
      }
      // Escape
      if (e.key === 'Escape') {
        e.preventDefault();
        this.handlers.onEscape?.();
        return;
      }

      // 単語補完 Ctrl+Space (または Ctrl+/)
      if (isCtrl && (e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar' || e.key === '/')) {
        e.preventDefault();
        this.handlers.onWordComplete?.();
        return;
      }

      // インクリメンタルサーチ Ctrl+I
      if (isCtrl && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        this.handlers.onIncrementalSearch?.(isShift);
        return;
      }

      // クリップボード (Ctrl+C / Ctrl+X および Win32/サクラ CUA 標準 Ctrl+Insert / Shift+Insert / Shift+Delete)
      if (isCtrl && !isShift && !isAlt && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        this.handlers.onCopy();
        return;
      }
      if (isCtrl && !isShift && !isAlt && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        this.handlers.onCut();
        return;
      }
      if (isCtrl && !isShift && !isAlt && e.key === 'Insert') {
        e.preventDefault();
        this.handlers.onCopy();
        return;
      }
      if (isShift && !isCtrl && !isAlt && e.key === 'Insert') {
        e.preventDefault();
        navigator.clipboard?.readText?.().then((text) => {
          if (text) this.handlers.onPaste(text);
        }).catch(() => {});
        return;
      }
      if (isShift && !isCtrl && !isAlt && e.key === 'Delete') {
        e.preventDefault();
        this.handlers.onCut();
        return;
      }

      // エンターキー（改行）
      if (e.key === 'Enter') {
        e.preventDefault();
        this.handlers.onInsertText('\n');
        return;
      }

      // 単語単位削除 (Ctrl+Backspace / Ctrl+Delete)
      if (isCtrl && !isAlt && e.key === 'Backspace') {
        e.preventDefault();
        this.handlers.onDeleteWord?.('left');
        return;
      }
      if (isCtrl && !isAlt && e.key === 'Delete') {
        e.preventDefault();
        this.handlers.onDeleteWord?.('right');
        return;
      }

      // バックスペース
      if (e.key === 'Backspace') {
        e.preventDefault();
        this.handlers.onDeleteChar('backspace');
        return;
      }

      // Delete
      if (e.key === 'Delete') {
        e.preventDefault();
        this.handlers.onDeleteChar('delete');
        return;
      }

      // タブ文字 & インデント / 逆インデント
      if (e.key === 'Tab') {
        e.preventDefault();
        if (isShift) {
          this.handlers.onUnindent?.();
        } else {
          if (this.handlers.onIndent) {
            this.handlers.onIndent();
          } else {
            this.handlers.onInsertText('\t');
          }
        }
        return;
      }

      // Insert (上書き/挿入トグル)
      if (e.key === 'Insert') {
        e.preventDefault();
        this.handlers.onToggleOverstrike?.();
        return;
      }

      // Home / End / PageUp / PageDown
      if (e.key === 'Home') {
        e.preventDefault();
        this.handlers.onNavigateHome?.(isShift, isCtrl);
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        this.handlers.onNavigateEnd?.(isShift, isCtrl);
        return;
      }
      if (e.key === 'PageUp') {
        e.preventDefault();
        this.handlers.onNavigatePage?.('up', isShift);
        return;
      }
      if (e.key === 'PageDown') {
        e.preventDefault();
        this.handlers.onNavigatePage?.('down', isShift);
        return;
      }

      // 矢印キー移動 (Ctrlキーで単語単位移動)
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.handlers.onMoveCursor(-1, 0, isShift, isAlt);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.handlers.onMoveCursor(1, 0, isShift, isAlt);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (isCtrl) {
          this.handlers.onNavigateWord?.('left', isShift);
        } else {
          this.handlers.onMoveCursor(0, -1, isShift, isAlt);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (isCtrl) {
          this.handlers.onNavigateWord?.('right', isShift);
        } else {
          this.handlers.onMoveCursor(0, 1, isShift, isAlt);
        }
      }
    });

    // 4. ペーストイベント
    ta.addEventListener('paste', (e) => {
      e.preventDefault();
      const text = e.clipboardData?.getData('text/plain');
      if (text) {
        this.handlers.onPaste(text);
      }
    });

    // 5. マウス & スクロールイベント (コンテナ)
    this.container.addEventListener('wheel', this.onWheelBound, { passive: false });
    this.container.addEventListener('mousedown', this.onMouseDownBound);
  }

  public destroy(): void {
    this.container.removeEventListener('wheel', this.onWheelBound);
    this.container.removeEventListener('mousedown', this.onMouseDownBound);
    if (this.hiddenTextarea.parentElement) {
      this.hiddenTextarea.parentElement.removeChild(this.hiddenTextarea);
    }
  }
}
