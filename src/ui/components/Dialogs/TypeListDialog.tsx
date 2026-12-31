import React, { useState, useRef } from 'react';
import type { TypeSettingItem } from '../../../core/config/TypeSettingsModel';
import { DEFAULT_TYPE_SETTINGS } from '../../../core/config/TypeSettingsModel';
import { DEFAULT_COMMON_SETTINGS } from '../../../core/config/CommonSettingsModel';
import { SakuraIni } from '../../../core/config/SakuraIni';
import { checkConfigFileSize } from '../../../core/platform/FileLimits';

interface TypeListDialogProps {
  isOpen: boolean;
  typeSettingsList: TypeSettingItem[];
  activeTypeId: string;
  keywordSets?: ReadonlyArray<{ name: string; caseSensitive: boolean; keywords: string[] }>;
  onClose: () => void;
  onSelectType: (id: string) => void;
  onEditType: (typeItem: TypeSettingItem) => void;
  onUpdateList: (newList: TypeSettingItem[]) => void;
  /** タイプ別設定インポート時に同時選択された関連 .kwd ファイルを共通設定の強調キーワードへ反映 */
  onImportKeywordSets?: (
    importedSets: Array<{ name: string; caseSensitive: boolean; keywords: string[] }>
  ) => void;
}

export const TypeListDialog: React.FC<TypeListDialogProps> = ({
  isOpen,
  typeSettingsList,
  activeTypeId,
  keywordSets,
  onClose,
  onSelectType,
  onEditType,
  onUpdateList,
  onImportKeywordSets,
}) => {
  const [selectedId, setSelectedId] = useState<string>(activeTypeId);
  const [openOnDoubleClick, setOpenOnDoubleClick] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ダイアログが開いた際やアクティブタイプ・リスト更新時に選択状態を同期
  const [prevSync, setPrevSync] = useState({ isOpen, activeTypeId, typeSettingsList });
  if (
    prevSync.isOpen !== isOpen ||
    prevSync.activeTypeId !== activeTypeId ||
    prevSync.typeSettingsList !== typeSettingsList
  ) {
    setPrevSync({ isOpen, activeTypeId, typeSettingsList });
    if (isOpen) {
      const exists = typeSettingsList.some((t) => t.id === activeTypeId);
      setSelectedId(exists ? activeTypeId : (typeSettingsList[0]?.id || 'type-base'));
      setIsHelpOpen(false);
    }
  }

  if (!isOpen) return null;

  const selectedItem = typeSettingsList.find((t) => t.id === selectedId) || typeSettingsList[0] || DEFAULT_TYPE_SETTINGS[0];
  const selectedIndex = typeSettingsList.findIndex((t) => t.id === selectedItem.id);

  // 設定変更（App側で一覧を閉じてタイプ別設定を開くため onClose は呼ばない）
  const handleEdit = (target: TypeSettingItem = selectedItem) => {
    onEditType(target);
  };

  // 一時適用
  const handleApply = (targetId: string = selectedItem.id) => {
    onSelectType(targetId);
    onClose();
  };

  // 上へ移動 (↑)
  const handleMoveUp = () => {
    if (selectedIndex <= 0) return;
    const newList = [...typeSettingsList];
    const temp = newList[selectedIndex - 1];
    newList[selectedIndex - 1] = newList[selectedIndex];
    newList[selectedIndex] = temp;
    onUpdateList(newList);
  };

  // 下へ移動 (↓)
  const handleMoveDown = () => {
    if (selectedIndex < 0 || selectedIndex >= typeSettingsList.length - 1) return;
    const newList = [...typeSettingsList];
    const temp = newList[selectedIndex + 1];
    newList[selectedIndex + 1] = newList[selectedIndex];
    newList[selectedIndex] = temp;
    onUpdateList(newList);
  };

  // 複製
  const handleDuplicate = () => {
    const newItem: TypeSettingItem = {
      ...JSON.parse(JSON.stringify(selectedItem)),
      id: `type-${Date.now()}`,
      name: `${selectedItem.name} 2`,
    };
    const newList = [...typeSettingsList, newItem];
    onUpdateList(newList);
    setSelectedId(newItem.id);
  };

  // 初期化
  const handleReset = () => {
    if (window.confirm(`設定「${selectedItem.name}」を初期設定に戻しますか？`)) {
      const defaultMatch = DEFAULT_TYPE_SETTINGS.find((d) => d.id === selectedItem.id || d.name === selectedItem.name);
      const restoredItem = defaultMatch ? JSON.parse(JSON.stringify(defaultMatch)) : {
        ...JSON.parse(JSON.stringify(DEFAULT_TYPE_SETTINGS[0])),
        id: selectedItem.id,
        name: selectedItem.name,
        extensions: selectedItem.extensions,
      };

      const newList = typeSettingsList.map((t) => (t.id === selectedItem.id ? restoredItem : t));
      onUpdateList(newList);
      alert(`「${selectedItem.name}」を工場初期設定に戻しました。`);
    }
  };

  // 追加
  const handleAdd = () => {
    const name = window.prompt('新しいタイプ設定の名前を入力してください:', '新規設定');
    if (!name || !name.trim()) return;
    const baseTemplate = DEFAULT_TYPE_SETTINGS[0];
    const newItem: TypeSettingItem = {
      ...JSON.parse(JSON.stringify(baseTemplate)),
      id: `type-${Date.now()}`,
      name: name.trim(),
      extensions: '',
    };
    const newList = [...typeSettingsList, newItem];
    onUpdateList(newList);
    setSelectedId(newItem.id);
  };

  // 削除
  const handleDelete = () => {
    if (selectedItem.id === 'type-base' || selectedItem.name === '基本') {
      alert('「基本」設定は削除できません。');
      return;
    }
    if (typeSettingsList.length <= 1) {
      alert('これ以上削除できません。');
      return;
    }
    const ok = window.confirm(`設定「${selectedItem.name}」を削除しますか？`);
    if (!ok) return;
    const newList = typeSettingsList.filter((t) => t.id !== selectedItem.id);
    onUpdateList(newList);
    if (selectedItem.id === activeTypeId && newList[0]) {
      onSelectType(newList[0].id);
    }
    setSelectedId(newList[0].id);
  };

  // エクスポート (本家サクラエディタ Ver. 2.4.3.7173 準拠 .ini + 関連 .kwd / UTF-8 BOM + CRLF)
  const handleExport = () => {
    try {
      const effectiveKeywordSets = keywordSets && keywordSets.length > 0
        ? keywordSets
        : DEFAULT_COMMON_SETTINGS.keyword.sets;

      // localStorage にユーザー編集済みキーワードセットがあればマージ
      const mergedKeywordSets = effectiveKeywordSets.map((s) => ({ ...s }));
      try {
        const savedKwd = localStorage.getItem('sakura_keyword_sets_data');
        if (savedKwd) {
          const parsed = JSON.parse(savedKwd) as Record<string, { matchCase?: boolean; keywords?: string[] }>;
          for (const [k, v] of Object.entries(parsed)) {
            const idx = mergedKeywordSets.findIndex((s) => s.name.trim().toLowerCase() === k.trim().toLowerCase());
            if (idx >= 0) {
              mergedKeywordSets[idx] = {
                ...mergedKeywordSets[idx],
                caseSensitive: v.matchCase ?? mergedKeywordSets[idx].caseSensitive,
                keywords: Array.isArray(v.keywords) ? v.keywords : mergedKeywordSets[idx].keywords,
              };
            } else if (Array.isArray(v.keywords)) {
              mergedKeywordSets.push({
                name: k,
                caseSensitive: v.matchCase ?? true,
                keywords: v.keywords,
              });
            }
          }
        }
      } catch {
        // ignore
      }

      const exportData = SakuraIni.exportTypeSettingToIni(selectedItem, {
        typeIndex: selectedIndex >= 0 ? selectedIndex : undefined,
        keywordSets: mergedKeywordSets,
      });
      const blob = SakuraIni.createConfigBlob(exportData);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = SakuraIni.sanitizeConfigFileName(selectedItem.name);
      a.download = `${safeName}.ini`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      // 本家サクラエディタ同様、紐付いている強調キーワードセットの .kwd も自動出力
      const linkedKwds = SakuraIni.exportLinkedKeywordFiles(selectedItem, mergedKeywordSets);
      linkedKwds.forEach((kwdFile, offset) => {
        window.setTimeout(() => {
          const kwdBlob = SakuraIni.createConfigBlob(kwdFile.content);
          const kwdUrl = URL.createObjectURL(kwdBlob);
          const link = document.createElement('a');
          link.href = kwdUrl;
          link.download = kwdFile.fileName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(kwdUrl);
        }, (offset + 1) * 150);
      });

      // ルールファイル (OUTLINE_FILE=12) が設定されている場合は .rule ファイルも同時出力
      const ruleFile = SakuraIni.exportOutlineRuleFile(selectedItem);
      if (ruleFile) {
        window.setTimeout(() => {
          const ruleBlob = SakuraIni.createConfigBlob(ruleFile.content);
          const ruleUrl = URL.createObjectURL(ruleBlob);
          const link = document.createElement('a');
          link.href = ruleUrl;
          link.download = ruleFile.fileName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(ruleUrl);
        }, (linkedKwds.length + 1) * 150);
      }
    } catch (e: any) {
      alert('エクスポートに失敗しました: ' + e.message);
    }
  };

  // インポート (本家 HLP000072 準拠: 選択中のタイプ設定へ上書き適用＋同時選択の関連 .kwd / .rule 取込)
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    if (fileList.length === 0) return;
    for (const f of fileList) {
      if (!checkConfigFileSize(f)) {
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
    }
    try {
      const iniFile =
        fileList.find((f) => /\.ini$/i.test(f.name)) ||
        fileList.find((f) => /\.txt$/i.test(f.name)) ||
        fileList[0];
      const kwdFiles = fileList.filter((f) => /\.kwd$/i.test(f.name));
      const ruleFile = fileList.find((f) => /\.rul(e)?$/i.test(f.name));

      const text = await SakuraIni.readConfigFileText(iniFile);
      const validated = SakuraIni.parseTypeSettingFromIni(text, selectedItem);
      if (!validated) {
        alert('有効なサクラエディタ タイプ別設定ファイル (.ini) ではありません。');
        return;
      }

      const typeExMeta = SakuraIni.parseTypeExKeywordMetadata(text);
      let importedRuleContent = validated.outlineRuleContent;
      let importedRuleFilename = validated.outlineRuleFilename;
      if (ruleFile) {
        importedRuleContent = await SakuraIni.readConfigFileText(ruleFile);
        if (!importedRuleFilename) {
          importedRuleFilename = ruleFile.name;
        }
      }

      // 同時選択された関連 .kwd ファイルを [TypeEx] のメタデータ（CASE 含む）と紐付けて取り込む
      const importedKeywordSets: Array<{ name: string; caseSensitive: boolean; keywords: string[] }> = [];
      for (const kf of kwdFiles) {
        const kwdText = await SakuraIni.readConfigFileText(kf);
        const parsedKwd = SakuraIni.parseKwdFile(kwdText);
        const matchedMeta = typeExMeta.find(
          (m) =>
            (m.fileName && m.fileName.toLowerCase() === kf.name.toLowerCase()) ||
            SakuraIni.sanitizeConfigFileName(m.name).toLowerCase() ===
              kf.name.replace(/\.kwd$/i, '').toLowerCase()
        );
        const setName = matchedMeta?.name || kf.name.replace(/\.kwd$/i, '');
        const caseSensitive =
          parsedKwd.caseSensitive !== undefined
            ? parsedKwd.caseSensitive
            : matchedMeta?.caseSensitive ?? true;
        importedKeywordSets.push({
          name: setName,
          caseSensitive,
          keywords: parsedKwd.keywords,
        });
      }

      if (importedKeywordSets.length > 0 && onImportKeywordSets) {
        onImportKeywordSets(importedKeywordSets);
      }

      // 選択中タイプへ上書き適用（同一 ID を維持し既存タイプより後方に埋もれるのを防止）
      const importedItem: TypeSettingItem = {
        ...validated,
        id: selectedItem.id,
        outlineRuleFilename: importedRuleFilename,
        outlineRuleContent: importedRuleContent,
      };
      const newList = typeSettingsList.map((t) => (t.id === selectedItem.id ? importedItem : t));
      onUpdateList(newList);
      setSelectedId(importedItem.id);

      const extraNotes: string[] = [];
      if (importedKeywordSets.length > 0) {
        extraNotes.push(`関連キーワードファイル (.kwd): ${importedKeywordSets.length}件を取り込みました。`);
      } else if (typeExMeta.length > 0) {
        extraNotes.push(
          `※[TypeEx] に記載された関連 .kwd（${typeExMeta.map((m) => m.fileName || m.name).join(', ')}）も同時に複数選択すると強調キーワードを取り込めます。`
        );
      }
      if (ruleFile) {
        extraNotes.push(`アウトラインルールファイル (${ruleFile.name}) を取り込みました。`);
      }
      const noteText = extraNotes.length > 0 ? `\n\n${extraNotes.join('\n')}` : '';
      alert(`タイプ別設定「${importedItem.name}」を選択中の設定へ適用しました。${noteText}`);
    } catch (err: any) {
      alert('ファイルの読み込みに失敗しました: ' + err.message);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div
        className="sakura-dialog-window"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (selectedIndex > 0) setSelectedId(typeSettingsList[selectedIndex - 1].id);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (selectedIndex >= 0 && selectedIndex < typeSettingsList.length - 1) {
              setSelectedId(typeSettingsList[selectedIndex + 1].id);
            }
          } else if (e.key === 'Enter') {
            e.preventDefault();
            handleEdit();
          }
        }}
        tabIndex={-1}
        style={{
          width: 'min(580px, calc(100vw - 24px))',
          maxHeight: 'calc(100vh - 24px)',
          display: 'flex',
          flexDirection: 'column',
          fontFamily: 'var(--sakura-ui-font)',
          fontSize: '12px',
          outline: 'none',
        }}
      >
        {/* タイトルバー */}
        <div className="sakura-dialog-titlebar">
          <span>タイプ別設定一覧</span>
          <div style={{ display: 'flex', gap: '2px' }}>
            <span
              style={{ cursor: 'pointer', padding: '0 4px', fontSize: '11px' }}
              title="ヘルプ"
              onClick={() => setIsHelpOpen((prev) => !prev)}
            >
              ?
            </span>
            <span style={{ cursor: 'pointer', padding: '0 4px', fontSize: '11px' }} onClick={onClose}>
              ✕
            </span>
          </div>
        </div>

        <div className="sakura-dialog-body" style={{ padding: '8px 10px 10px 10px' }}>
          <div style={{ marginBottom: '6px' }}>下からタイプを選択してください(T):</div>

          <div style={{ display: 'flex', gap: '8px', flex: 1, minHeight: 0 }}>
            {/* 左側: 単一リストボックス (サクラエディタ実機完全準拠) */}
            <div
              style={{
                flex: 1,
                minWidth: 0,
                height: '350px',
                backgroundColor: '#ffffff',
                border: '2px inset #ffffff',
                overflowY: 'auto',
                padding: '1px',
                boxSizing: 'border-box',
              }}
            >
              {typeSettingsList.map((item) => {
                const isSelected = item.id === selectedItem.id;
                const displayText = item.extensions
                  ? `${item.name} ( ${item.extensions} )`
                  : item.name;

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    onDoubleClick={() => {
                      setSelectedId(item.id);
                      if (openOnDoubleClick) {
                        handleEdit(item);
                      } else {
                        handleApply(item.id);
                      }
                    }}
                    style={{
                      padding: '2px 4px',
                      cursor: 'default',
                      whiteSpace: 'nowrap',
                      backgroundColor: isSelected ? '#000080' : 'transparent',
                      color: isSelected ? '#ffffff' : '#000000',
                      lineHeight: '16px',
                      fontSize: '12px',
                      userSelect: 'none',
                    }}
                  >
                    {displayText}
                  </div>
                );
              })}
            </div>

            {/* 右側: 縦並びボタン群 (サクラエディタ実機完全準拠) */}
            <div
              style={{
                width: '155px',
                flexShrink: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: '3px',
                boxSizing: 'border-box',
              }}
            >
              <button
                className="sakura-dialog-btn primary"
                style={{ width: '100%' }}
                onClick={() => handleEdit()}
              >
                設定変更(S)...
              </button>
              <button className="sakura-dialog-btn" style={{ width: '100%' }} onClick={() => handleApply()}>
                一時適用(R)
              </button>
              <button className="sakura-dialog-btn" style={{ width: '100%' }} onClick={onClose}>
                キャンセル(X)
              </button>

              <div style={{ height: '4px' }} />

              <button
                className="sakura-dialog-btn"
                style={{ width: '100%' }}
                onClick={() => fileInputRef.current?.click()}
              >
                インポート(I)
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".ini,.kwd,.rule,.rul,.txt"
                multiple
                style={{ display: 'none' }}
                onChange={handleImportFile}
              />
              <button className="sakura-dialog-btn" style={{ width: '100%' }} onClick={handleExport}>
                エクスポート(E)
              </button>
              <button className="sakura-dialog-btn" style={{ width: '100%' }} onClick={handleReset}>
                初期化(N)
              </button>
              <button className="sakura-dialog-btn" style={{ width: '100%' }} onClick={handleDuplicate}>
                複製(C)
              </button>
              <button
                className="sakura-dialog-btn"
                style={{ width: '100%' }}
                onClick={handleMoveUp}
                disabled={selectedIndex <= 0}
              >
                ↑ (U)
              </button>
              <button
                className="sakura-dialog-btn"
                style={{ width: '100%' }}
                onClick={handleMoveDown}
                disabled={selectedIndex >= typeSettingsList.length - 1}
              >
                ↓ (O)
              </button>
              <button className="sakura-dialog-btn" style={{ width: '100%' }} onClick={handleAdd}>
                追加(A)
              </button>
              <button
                className="sakura-dialog-btn"
                style={{ width: '100%' }}
                onClick={handleDelete}
                disabled={selectedItem.id === 'type-base' || selectedItem.name === '基本'}
              >
                削除(D)
              </button>

              <div style={{ height: '4px' }} />

              <label
                style={{
                  fontSize: '11px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '2px',
                  color: '#888888',
                  whiteSpace: 'nowrap',
                }}
                title="Web環境ではWindowsシェル拡張（レジストリ）は利用できません"
              >
                <input type="checkbox" disabled checked={false} />
                右クリックメニューに追加
              </label>

              <label
                style={{
                  fontSize: '11px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '2px',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <input
                  type="checkbox"
                  checked={openOnDoubleClick}
                  onChange={(e) => setOpenOnDoubleClick(e.target.checked)}
                />
                ダブルクリックで開く
              </label>

              <div style={{ height: '4px' }} />

              <button
                className="sakura-dialog-btn"
                style={{ width: '100%' }}
                onClick={() => setIsHelpOpen((prev) => !prev)}
              >
                ヘルプ(H)
              </button>
            </div>
          </div>

          {/* ヘルプ情報パネル */}
          {isHelpOpen && (
            <div
              style={{
                marginTop: '8px',
                padding: '8px 10px',
                backgroundColor: '#ffffef',
                border: '1px solid #d0d090',
                borderRadius: '2px',
                fontSize: '11px',
                lineHeight: '1.4',
                maxHeight: '120px',
                overflowY: 'auto',
              }}
            >
              <b>【タイプ別設定一覧 ヘルプ (F_TYPE_LIST)】</b><br />
              ・<b>設定変更(S)</b>: 選択中のファイルタイプ（C/C++、HTML、Java等）のフォント、カラー、支援機能などを編集します。<br />
              ・<b>一時適用(R)</b>: 現在編集中のウィンドウに、選択したタイプ設定を一時的に反映します。<br />
              ・<b>インポート(I) / エクスポート(E)</b>: 独自に設定したタイプ設定を外部ファイルとして読み書きします。<br />
              ・<b>初期化(N)</b>: 選択タイプの設定を出荷時の初期値に戻します。<br />
              ・<b>複製(C) / 追加(A) / 削除(D)</b>: 新規ファイルタイプを作成、複製、または削除します。<br />
              ・<b>↑(U) / ↓(W)</b>: 拡張子マッチング時の優先順位を上下に変更します。
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
