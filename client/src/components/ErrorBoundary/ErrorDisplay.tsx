import { useAppStore } from '../../store/useAppStore';

export function ErrorDisplay() {
  const error = useAppStore((s) => s.error);
  const setError = useAppStore((s) => s.setError);
  const setComputeMode = useAppStore((s) => s.setComputeMode);
  const computeMode = useAppStore((s) => s.computeMode);
  const uploadFile = useAppStore((s) => s.uploadFile);

  if (!error) return null;

  const isRetryable = error.includes('超时') || error.includes('失败') || error.includes('网络');
  const suggestLocalMode = error.includes('云端') && computeMode === 'cloud';

  return (
    <div className="film-card p-4 border-red-400/30 bg-red-50/50 dark:bg-red-950/20 animate-slide-up">
      <div className="flex items-start gap-3">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-red-500 mt-0.5 shrink-0">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        <div className="flex-1 min-w-0">
          <p className="text-sm text-red-700 dark:text-red-300 mb-2">{error}</p>
          <div className="flex gap-2 flex-wrap">
            {isRetryable && uploadFile && (
              <button
                onClick={() => {
                  setError(null);
                  // 触发重新处理 — 通过切换computeMode再切回来
                  setComputeMode(computeMode);
                }}
                className="text-xs px-3 py-1.5 border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 rounded-sm hover:bg-red-100 dark:hover:bg-red-950/40 transition-colors"
              >
                重试
              </button>
            )}
            {suggestLocalMode && (
              <button
                onClick={() => {
                  setError(null);
                  setComputeMode('local');
                }}
                className="text-xs px-3 py-1.5 border border-accent/30 text-accent rounded-sm hover:bg-accent/10 transition-colors"
              >
                切换本地运算模式
              </button>
            )}
            <button
              onClick={() => setError(null)}
              className="text-xs px-3 py-1.5 text-muted-light dark:text-muted-dark hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
