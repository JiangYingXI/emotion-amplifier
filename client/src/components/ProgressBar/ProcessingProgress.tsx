import { useAppStore } from '../../store/useAppStore';

const STAGE_LABELS: Record<string, string> = {
  emotion_recognition: '情绪识别',
  algorithm_rendering: '算法渲染',
  color_grading: '调色叠加',
  finalizing: '完成输出',
};

export function ProcessingProgress() {
  const progress = useAppStore((s) => s.progress);
  const isProcessing = useAppStore((s) => s.isProcessing);

  if (!isProcessing && !progress) return null;

  const pct = progress?.percent ?? 0;
  const message = progress?.message ?? '准备中...';
  const stage = progress?.stage ?? 'idle';
  const stageLabel = STAGE_LABELS[stage] || '';

  return (
    <div className="film-card p-5 animate-slide-up">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-muted-light dark:text-muted-dark">
          {stageLabel}
        </span>
        <span className="text-xs font-mono text-accent">{pct}%</span>
      </div>

      <div className="progress-track">
        <div
          className="progress-fill"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="flex items-center gap-2 mt-3">
        {stage !== 'completed' && stage !== 'error' && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="animate-spin text-accent shrink-0">
            <circle cx="12" cy="12" r="10" strokeDasharray="32" strokeDashoffset="32" />
          </svg>
        )}
        {stage === 'completed' && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-green-500 shrink-0">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        )}
        <p className="text-xs text-gray-600 dark:text-gray-400 animate-breathe">
          {message}
        </p>
      </div>

      {/* 阶段指示器 */}
      <div className="flex gap-3 mt-3">
        {['emotion_recognition', 'algorithm_rendering', 'color_grading', 'finalizing'].map((s, i) => {
          const isDone = (progress?.percent ?? 0) >= [30, 80, 93, 98][i];
          const isCurrent = stage === s;
          return (
            <div
              key={s}
              className={`flex-1 h-0.5 rounded-full transition-colors duration-500 ${
                isDone ? 'bg-accent' : isCurrent ? 'bg-accent/40 animate-shimmer' : 'bg-border-light dark:bg-border-dark'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
