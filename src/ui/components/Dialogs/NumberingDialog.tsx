import React, { useState } from 'react';
import { TextTransform } from '../../../core/transform/TextTransform';

interface NumberingDialogProps {
  isOpen: boolean;
  selectedLineCount: number;
  onClose: () => void;
  onInsert: (sequence: string[]) => void;
}

export const NumberingDialog: React.FC<NumberingDialogProps> = ({
  isOpen,
  selectedLineCount,
  onClose,
  onInsert,
}) => {
  const [startNum, setStartNum] = useState(1);
  const [stepNum, setStepNum] = useState(1);
  const [count, setCount] = useState(Math.max(1, selectedLineCount));
  const [zeroPad, setZeroPad] = useState(0);

  const [prevSync, setPrevSync] = useState({ isOpen, selectedLineCount });
  if (prevSync.isOpen !== isOpen || prevSync.selectedLineCount !== selectedLineCount) {
    setPrevSync({ isOpen, selectedLineCount });
    if (isOpen) {
      setCount(Math.max(1, selectedLineCount));
    }
  }

  if (!isOpen) return null;

  const handleApply = () => {
    const seq = TextTransform.generateSequence(Math.max(1, Math.min(10000, count)), startNum, stepNum, zeroPad);
    onInsert(seq);
    onClose();
  };

  return (
    <div className="sakura-dialog-overlay" onClick={onClose}>
      <div className="sakura-dialog-window" onClick={(e) => e.stopPropagation()} style={{ width: '340px' }}>
        <div className="sakura-dialog-titlebar">
          <span>連番挿入</span>
          <span style={{ cursor: 'pointer', padding: '0 4px' }} onClick={onClose}>✕</span>
        </div>

        <div className="sakura-dialog-body">
          <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: '8px', marginBottom: '12px' }}>
            <label>初期値(S):</label>
            <input
              type="number"
              value={startNum}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                setStartNum(Number.isNaN(v) ? 0 : v);
              }}
              style={{ padding: '2px 4px' }}
            />

            <label>増分(I):</label>
            <input
              type="number"
              value={stepNum}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                setStepNum(Number.isNaN(v) ? 0 : v);
              }}
              style={{ padding: '2px 4px' }}
            />

            <label>個数(C):</label>
            <input
              type="number"
              min={1}
              max={10000}
              value={count}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                setCount(Number.isNaN(v) ? 1 : Math.max(1, Math.min(10000, v)));
              }}
              style={{ padding: '2px 4px' }}
            />

            <label>桁揃え(0埋め):</label>
            <select
              value={zeroPad}
              onChange={(e) => setZeroPad(parseInt(e.target.value, 10))}
              style={{ padding: '2px 4px' }}
            >
              <option value={0}>揃えない (1, 2, ...)</option>
              <option value={2}>2桁 (01, 02, ...)</option>
              <option value={3}>3桁 (001, 002, ...)</option>
              <option value={4}>4桁 (0001, 0002, ...)</option>
            </select>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
            <button className="sakura-dialog-btn primary" onClick={handleApply}>
              挿入(O)
            </button>
            <button className="sakura-dialog-btn" onClick={onClose}>
              キャンセル
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
