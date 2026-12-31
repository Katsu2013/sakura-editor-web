import type { MenuAction } from '../components/MenuBar';

export interface WindowMenuTabSummary {
  id: string;
  title: string;
  isModified: boolean;
}

export interface BuildWindowMenuParams {
  splitMode: 'none' | 'vertical' | 'horizontal' | 'quad';
  tabs: WindowMenuTabSummary[];
  activeTabId: string;
  isOutputOpen: boolean;
  onToggleSplitHorizontal: () => void;
  onToggleSplitVertical: () => void;
  onToggleSplitQuad: () => void;
  onTileHorizontal: () => void;
  onTileVertical: () => void;
  onCloseActive: () => void;
  onCloseAll: () => void;
  onCloseOthers: () => void;
  onCloseLeft: () => void;
  onCloseRight: () => void;
  onNextTab: () => void;
  onPrevTab: () => void;
  onSelectTab: (tabId: string) => void;
  onOpenWindowListDropdown: () => void;
  onOpenWindowListDialog: () => void;
  onTabCommand: (
    cmd:
      | 'next-group'
      | 'prev-group'
      | 'tab-move-right'
      | 'tab-move-left'
      | 'tab-separate'
      | 'tab-joint-next'
      | 'tab-joint-prev'
  ) => void;
  onRedraw: () => void;
  onToggleOutput: () => void;
}

/**
 * 本家サクラエディタ Ver. 2.4.3「ウィンドウ(W)」メニュー構成。
 * 単一ウィンドウ SPA / ブラウザ制約で再現不可な項目（重ねて表示・常に手前に表示・最大化・最小化）は
 * 見せかけ項目として置かず、実装済み機能と代替動作可能な項目のみを並べる。
 */
export function buildWindowMenuItems(params: BuildWindowMenuParams): MenuAction[] {
  const {
    splitMode,
    tabs,
    activeTabId,
    isOutputOpen,
    onToggleSplitHorizontal,
    onToggleSplitVertical,
    onToggleSplitQuad,
    onTileHorizontal,
    onTileVertical,
    onCloseActive,
    onCloseAll,
    onCloseOthers,
    onCloseLeft,
    onCloseRight,
    onNextTab,
    onPrevTab,
    onSelectTab,
    onOpenWindowListDropdown,
    onOpenWindowListDialog,
    onTabCommand,
    onRedraw,
    onToggleOutput,
  } = params;

  return [
    {
      id: 'split-h-toggle',
      label: '上下に分割(-)',
      shortcut: 'F4',
      checked: splitMode === 'horizontal',
      action: onToggleSplitHorizontal,
    },
    {
      id: 'split-v-toggle',
      label: '左右に分割(I)',
      shortcut: 'Shift+F4',
      checked: splitMode === 'vertical',
      action: onToggleSplitVertical,
    },
    {
      id: 'split-quad',
      label: '縦横に分割(S)',
      shortcut: 'Shift+Ctrl+;',
      checked: splitMode === 'quad',
      action: onToggleSplitQuad,
    },
    { id: 'w-sep1', label: '', separator: true },
    { id: 'close-tab-win', label: '閉じる(C)', shortcut: 'Ctrl+F4', action: onCloseActive },
    { id: 'win-close-all', label: 'すべて閉じる(Q)', action: onCloseAll },
    { id: 'tab-close-other', label: 'このタブ以外を閉じる(O)', action: onCloseOthers },
    { id: 'next-tab', label: '次のウィンドウ(N)', shortcut: 'Ctrl+Tab', action: onNextTab },
    { id: 'prev-tab', label: '前のウィンドウ(P)', shortcut: 'Shift+Ctrl+Tab', action: onPrevTab },
    { id: 'win-list', label: 'ウィンドウ一覧(W)...', action: onOpenWindowListDropdown },
    { id: 'w-sep2', label: '', separator: true },
    { id: 'tile-v', label: '上下に並べて表示(H)', shortcut: 'Ctrl+Alt+H', action: onTileHorizontal },
    { id: 'tile-h', label: '左右に並べて表示(T)', shortcut: 'Ctrl+Alt+T', action: onTileVertical },
    {
      id: 'tab-ops',
      label: 'タブの操作(B)',
      children: [
        { id: 'next-group', label: '次のグループ', action: () => onTabCommand('next-group') },
        { id: 'prev-group', label: '前のグループ', action: () => onTabCommand('prev-group') },
        { id: 'tab-move-right', label: 'タブを右に移動', action: () => onTabCommand('tab-move-right') },
        { id: 'tab-move-left', label: 'タブを左に移動', action: () => onTabCommand('tab-move-left') },
        { id: 'tab-separate', label: '新規グループ', action: () => onTabCommand('tab-separate') },
        { id: 'tab-joint-next', label: '次のグループに移動', action: () => onTabCommand('tab-joint-next') },
        { id: 'tab-joint-prev', label: '前のグループに移動', action: () => onTabCommand('tab-joint-prev') },
        { id: 'tab-ops-sep', label: '', separator: true },
        { id: 'tab-ops-close-other', label: 'このタブ以外を閉じる', action: onCloseOthers },
        { id: 'tab-ops-close-left', label: '左をすべて閉じる', action: onCloseLeft },
        { id: 'tab-ops-close-right', label: '右をすべて閉じる', action: onCloseRight },
      ],
    },
    { id: 'w-sep3', label: '', separator: true },
    { id: 'redraw', label: '再描画(R)', shortcut: 'F5', action: onRedraw },
    { id: 'win-output', label: 'アウトプット(U)', checked: isOutputOpen, action: onToggleOutput },
    { id: 'dlg-win-list', label: 'ウィンドウ一覧表示(D)...', action: onOpenWindowListDialog },
    {
      id: 'win-list-sub',
      label: 'ウィンドウ一覧(A)',
      children: tabs.map((tab, idx) => ({
        id: `w-tab-${tab.id}`,
        label: `${idx + 1}: ${tab.title}${tab.isModified ? ' *' : ''}`,
        checked: tab.id === activeTabId,
        action: () => onSelectTab(tab.id),
      })),
    },
  ];
}
