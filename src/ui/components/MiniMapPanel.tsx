import React, { useRef, useEffect } from 'react';
import type { TextBuffer } from '../../core/buffer/TextBuffer';
import type { Position } from '../../core/buffer/types';

interface MiniMapPanelProps {
  buffer: TextBuffer;
  cursor: Position;
  onNavigate: (line: number) => void;
}

export const MiniMapPanel: React.FC<MiniMapPanelProps> = React.memo(({
  buffer,
  cursor,
  onNavigate,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // テキスト行レイヤーをオフスクリーンキャンバスへ (buffer, version) 単位でキャッシュし、
  // カーソル移動時はキャッシュ画像を転送してカーソル枠のみ重ね描きする
  const layerCacheRef = useRef<{
    canvas: HTMLCanvasElement | null;
    buffer: TextBuffer | null;
    version: number;
  }>({ canvas: null, buffer: null, version: -1 });

  const totalLines = buffer.getLineCount();
  const bufferVersion = buffer.getVersion();

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const width = canvas.width;
      const height = canvas.height;

      const cache = layerCacheRef.current;
      if (!cache.canvas || cache.buffer !== buffer || cache.version !== bufferVersion) {
        const offscreen = cache.canvas || document.createElement('canvas');
        offscreen.width = width;
        offscreen.height = height;
        const offCtx = offscreen.getContext('2d');
        if (offCtx) {
          offCtx.fillStyle = '#f8fafc';
          offCtx.fillRect(0, 0, width, height);

          const lineHeight = Math.max(1, Math.min(3, height / Math.max(totalLines, 1)));
          const maxVisibleLines = Math.floor(height / lineHeight);
          const step = Math.max(1, Math.ceil(totalLines / maxVisibleLines));

          offCtx.fillStyle = '#94a3b8';
          for (let i = 0; i < totalLines; i += step) {
            const line = buffer.getLine(i);
            if (!line) continue;
            const sample = line.slice(0, 128);
            if (!sample.trim()) continue;
            const y = (i / totalLines) * height;
            const lineWidth = Math.min(width - 8, Math.max(4, line.length * 1.2));
            offCtx.fillRect(4, y, lineWidth, Math.max(1, lineHeight - 0.5));
          }
        }
        layerCacheRef.current = { canvas: offscreen, buffer, version: bufferVersion };
      }

      if (layerCacheRef.current.canvas) {
        ctx.drawImage(layerCacheRef.current.canvas, 0, 0);
      } else {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, width, height);
      }

      // カーソル位置インジケーター (赤いライン + 半透明ボックス)
      const cursorY = (cursor.line / Math.max(totalLines, 1)) * height;
      ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';
      ctx.fillRect(0, Math.max(0, cursorY - 12), width, 24);
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(0, Math.max(0, cursorY - 12), width, 24);

      ctx.fillStyle = '#ef4444';
      ctx.fillRect(0, cursorY, width, 1.5);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [buffer, bufferVersion, cursor.line, totalLines]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickY = e.clientY - rect.top;
    const targetLine = Math.floor((clickY / rect.height) * totalLines);
    onNavigate(Math.max(0, Math.min(totalLines - 1, targetLine)));
  };

  return (
    <div
      style={{
        width: '64px',
        borderLeft: '1px solid #cbd5e1',
        backgroundColor: '#f8fafc',
        height: '100%',
        position: 'relative',
        userSelect: 'none',
        flexShrink: 0,
      }}
    >
      <canvas
        ref={canvasRef}
        width={64}
        height={600}
        onClick={handleClick}
        style={{
          width: '100%',
          height: '100%',
          cursor: 'pointer',
          display: 'block',
        }}
      />
    </div>
  );
});
