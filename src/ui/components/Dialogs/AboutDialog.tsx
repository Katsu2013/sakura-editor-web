import React from 'react';

interface AboutDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AboutDialog: React.FC<AboutDialogProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div className="sakura-dialog-window" onClick={(e) => e.stopPropagation()} style={{ width: '440px' }}>
        <div className="sakura-dialog-titlebar">
          <span>Sakura Editor Web (非公式) について</span>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={onClose}>✕</span>
        </div>

        <div className="sakura-dialog-body" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '36px', marginBottom: '8px' }}>🌸</div>
          <div style={{ fontWeight: 'bold', fontSize: '15px', marginBottom: '4px' }}>
            Sakura Editor Web (非公式 Web クローン)
          </div>
          <div style={{ color: '#555555', marginBottom: '12px', fontSize: '12px' }}>
            Version 2.4.3 (Web Edition / 参考: サクラエディタ 2.4.3.7173)
          </div>

          <div
            style={{
              textAlign: 'left',
              fontSize: '11px',
              color: '#333333',
              border: '1px solid #d0d0d0',
              padding: '8px 10px',
              background: '#ffffff',
              marginBottom: '10px',
              lineHeight: '1.6',
            }}
          >
            <div>・Canvas 2D 仮想スクロール描画エンジン</div>
            <div>・日本語文字コード (Shift_JIS, EUC-JP, ISO-2022-JP, UTF-8, UTF-16) 相互変換</div>
            <div>・全角空白 (□)、タブ (─→)、改行記号 (↲/↓)、[EOF] 記号の可視化</div>
            <div>・Alt+ドラッグによる矩形選択・矩形編集対応</div>
            <div>・File System Access API によるファイル保存 & Grep検索・置換</div>
            <div>・隔離サンドボックスによるマクロ実行 & HTMLプレビュー</div>
          </div>

          <div
            style={{
              textAlign: 'left',
              fontSize: '10.5px',
              color: '#555555',
              border: '1px solid #e0d8c0',
              padding: '7px 10px',
              background: '#fffdf2',
              marginBottom: '14px',
              lineHeight: '1.55',
            }}
          >
            <div>
              <strong>非公式プロジェクト表記:</strong> 本アプリは「サクラエディタ（Sakura-Editor Project）」の操作性・UIを参考に独立してWeb実装した<strong>非公式クローン</strong>であり、本家プロジェクトとは無関係です。
            </div>
            <div style={{ marginTop: '4px' }}>
              <strong>アイコン・ライセンス:</strong> アイコンは Lucide Icons および独自作成の SVG アイコンを使用しており、本家サクラエディタの画像・バイナリ資産は含まれていません（MIT License）。
            </div>
          </div>

          <button className="sakura-dialog-btn primary" onClick={onClose} style={{ minWidth: '90px' }}>
            OK
          </button>
        </div>
      </div>
    </div>
  );
};
