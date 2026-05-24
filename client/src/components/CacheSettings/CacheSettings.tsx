import { useAppStore } from '../../store/useAppStore';
import { clearAllCache } from '../../utils/cacheManager';
import type { CacheDuration } from '../../types';

const DURATION_OPTIONS: { value: CacheDuration; label: string }[] = [
  { value: 24, label: '24 小时' },
  { value: 72, label: '3 天' },
  { value: 168, label: '7 天' },
];

export function CacheSettings() {
  const cacheDuration = useAppStore((s) => s.cacheDuration);
  const setCacheDuration = useAppStore((s) => s.setCacheDuration);
  const computeMode = useAppStore((s) => s.computeMode);
  const setPrivacyAccepted = useAppStore((s) => s.setPrivacyAccepted);

  return (
    <div className="film-card p-5 animate-slide-up">
      <h3 className="text-sm font-medium text-gray-800 dark:text-gray-200 mb-4">
        缓存与隐私设置
      </h3>

      {/* 缓存时长 */}
      <div className="mb-4">
        <label className="text-xs text-muted-light dark:text-muted-dark mb-1.5 block">
          本地缓存有效期
        </label>
        <div className="flex gap-2">
          {DURATION_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setCacheDuration(opt.value)}
              className={`flex-1 py-1.5 text-xs rounded-sm border transition-colors ${
                cacheDuration === opt.value
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-border-light dark:border-border-dark text-muted-light dark:text-muted-dark hover:border-accent/30'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-muted-light dark:text-muted-dark mt-1.5">
          到期自动清理，页面刷新或关闭标签后继续留存
        </p>
      </div>

      {/* 清除缓存按钮 */}
      <button
        onClick={clearAllCache}
        className="w-full py-2 text-xs text-muted-light dark:text-muted-dark border border-border-light dark:border-border-dark hover:text-red-500 hover:border-red-300 dark:hover:text-red-400 dark:hover:border-red-800 rounded-sm transition-colors mb-4"
      >
        清除所有本地缓存
      </button>

      {/* 云端隐私声明 */}
      {computeMode === 'cloud' && (
        <div className="p-3 bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/50 dark:border-amber-800/30 rounded-sm">
          <div className="flex items-start gap-2">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
            <div>
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300 mb-1">
                云端处理隐私声明
              </p>
              <p className="text-[10px] text-amber-700 dark:text-amber-400 leading-relaxed">
                图片将上传至云端服务器进行处理，原始图片与处理结果仅临时缓存 24 小时，
                到期自动删除，不做长期留存。不同 IP/设备用户数据相互独立。
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
