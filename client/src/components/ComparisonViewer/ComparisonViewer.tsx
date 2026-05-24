import { useCallback, useRef, useState, useEffect } from 'react';
import { useAppStore } from '../../store/useAppStore';

export function ComparisonViewer() {
  const compareMode = useAppStore((s) => s.compareMode);
  const setCompareMode = useAppStore((s) => s.setCompareMode);
  const sliderPosition = useAppStore((s) => s.sliderPosition);
  const setSliderPosition = useAppStore((s) => s.setSliderPosition);
  const originalDataUrl = useAppStore((s) => s.originalDataUrl);
  const processedDataUrl = useAppStore((s) => s.processedDataUrl);

  if (!originalDataUrl || !processedDataUrl) return null;

  return (
    <div className="film-card overflow-hidden animate-fade-in">
      <div className="flex items-center border-b border-border-light dark:border-border-dark">
        <button
          onClick={() => setCompareMode('side_by_side')}
          className={`flex-1 py-2.5 text-xs font-medium transition-colors ${
            compareMode === 'side_by_side'
              ? 'text-accent border-b border-accent'
              : 'text-muted-light dark:text-muted-dark hover:text-gray-600 dark:hover:text-gray-300'
          }`}
        >
          左原图 · 右效果图
        </button>
        <div className="w-px h-6 bg-border-light dark:bg-border-dark" />
        <button
          onClick={() => setCompareMode('slider')}
          className={`flex-1 py-2.5 text-xs font-medium transition-colors ${
            compareMode === 'slider'
              ? 'text-accent border-b border-accent'
              : 'text-muted-light dark:text-muted-dark hover:text-gray-600 dark:hover:text-gray-300'
          }`}
        >
          拖拽分割线对比
        </button>
      </div>

      <div className="relative bg-[#e8e8e8] dark:bg-[#1a1a1a]">
        {compareMode === 'side_by_side' ? (
          <SideBySideView original={originalDataUrl} processed={processedDataUrl} />
        ) : (
          <SliderView
            original={originalDataUrl}
            processed={processedDataUrl}
            position={sliderPosition}
            onPositionChange={setSliderPosition}
          />
        )}
      </div>
    </div>
  );
}

/* ═══════ 分栏对比 ═══════ */
function SideBySideView({ original, processed }: { original: string; processed: string }) {
  return (
    <div className="flex flex-col sm:flex-row">
      <div className="flex-1 relative">
        <img src={original} alt="原图" className="w-full h-auto block" draggable={false} />
        <span className="absolute top-2 left-2 px-2 py-0.5 text-[10px] bg-black/50 text-white rounded-sm backdrop-blur-sm">原图</span>
      </div>
      <div className="w-px bg-white/30 dark:bg-white/10" />
      <div className="flex-1 relative">
        <img src={processed} alt="效果图" className="w-full h-auto block" draggable={false} />
        <span className="absolute top-2 right-2 px-2 py-0.5 text-[10px] bg-accent/80 text-white rounded-sm backdrop-blur-sm">情绪增强</span>
      </div>
    </div>
  );
}

/* ═══════ 滑块对比 ═══════ */
function SliderView({
  original,
  processed,
  position,
  onPositionChange,
}: {
  original: string;
  processed: string;
  position: number;
  onPositionChange: (pos: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [containerW, setContainerW] = useState(0);

  // 监测容器宽度
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setContainerW(el.offsetWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleMove = useCallback(
    (clientX: number) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const x = clientX - rect.left;
      const pct = Math.max(5, Math.min(95, (x / rect.width) * 100));
      onPositionChange(pct);
    },
    [onPositionChange]
  );

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: MouseEvent) => { e.preventDefault(); handleMove(e.clientX); };
    const onUp = () => setIsDragging(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isDragging, handleMove]);

  return (
    <div
      ref={containerRef}
      className="relative select-none overflow-hidden"
      onMouseDown={(e) => { e.preventDefault(); setIsDragging(true); handleMove(e.clientX); }}
      onTouchStart={() => setIsDragging(true)}
      onTouchMove={(e) => { if (e.touches.length === 1) handleMove(e.touches[0].clientX); }}
      onTouchEnd={() => setIsDragging(false)}
      style={{ cursor: 'ew-resize' }}
    >
      {/* 底层：效果图 — 完整显示 */}
      <img
        src={processed}
        alt="效果图"
        className="w-full h-auto block"
        draggable={false}
      />

      {/* 上层：原图 — 从左侧裁剪到分割线位置 */}
      <div
        className="absolute top-0 left-0 h-full overflow-hidden"
        style={{ width: `${position}%` }}
      >
        <img
          src={original}
          alt="原图"
          className="block"
          style={{ width: containerW || '100%', maxWidth: 'none', height: 'auto' }}
          draggable={false}
        />
        <span className="absolute top-2 left-2 px-2 py-0.5 text-[10px] bg-black/50 text-white rounded-sm">
          原图
        </span>
      </div>

      {/* 效果图标签 */}
      <span className="absolute top-2 right-2 px-2 py-0.5 text-[10px] bg-accent/80 text-white rounded-sm pointer-events-none">
        情绪增强
      </span>

      {/* 分割线 + 手柄 */}
      <div
        className="absolute top-0 bottom-0 w-0.5 bg-white shadow-md pointer-events-none"
        style={{ left: `${position}%` }}
      >
        <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white shadow-lg flex items-center justify-center border-2 border-accent">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-accent">
            <line x1="8" y1="5" x2="15" y2="12" />
            <line x1="15" y1="5" x2="8" y2="12" />
          </svg>
        </div>
      </div>
    </div>
  );
}
