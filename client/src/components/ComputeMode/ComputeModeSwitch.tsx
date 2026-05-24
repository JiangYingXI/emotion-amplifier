import { useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { checkCloudHealth } from '../../services/cloudApi';

export function ComputeModeSwitch() {
  const computeMode = useAppStore((s) => s.computeMode);
  const setComputeMode = useAppStore((s) => s.setComputeMode);
  const isProcessing = useAppStore((s) => s.isProcessing);
  const privacyAccepted = useAppStore((s) => s.privacyAccepted);
  const setPrivacyAccepted = useAppStore((s) => s.setPrivacyAccepted);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [checkingCloud, setCheckingCloud] = useState(false);

  const handleSwitchToCloud = async () => {
    if (!privacyAccepted) {
      setShowPrivacyModal(true);
      return;
    }

    // 检查云端可用性
    setCheckingCloud(true);
    const isHealthy = await checkCloudHealth();
    setCheckingCloud(false);

    if (!isHealthy) {
      // 云端不可用，显示警告但允许切换
      console.warn('云端服务可能不可用，但仍可尝试切换');
    }

    setComputeMode('cloud');
  };

  const handleAcceptPrivacy = () => {
    setPrivacyAccepted(true);
    setShowPrivacyModal(false);
    setComputeMode('cloud');
  };

  return (
    <>
      <div className="film-card p-4 animate-fade-in">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
              算力模式
            </p>
            <p className="text-[10px] text-muted-light dark:text-muted-dark mt-0.5">
              {computeMode === 'local'
                ? '浏览器本地运算 · 图片不上传服务器'
                : '云端备用处理 · 图片临时缓存24小时'}
            </p>
          </div>
          <div className="flex items-center gap-1 bg-border-light dark:bg-border-dark rounded-sm p-0.5">
            <button
              onClick={() => setComputeMode('local')}
              disabled={isProcessing}
              className={`px-3 py-1.5 text-xs rounded-sm transition-colors ${
                computeMode === 'local'
                  ? 'bg-paper-light dark:bg-paper-dark text-accent shadow-sm'
                  : 'text-muted-light dark:text-muted-dark hover:text-gray-600 dark:hover:text-gray-300'
              }`}
            >
              本地
            </button>
            <button
              onClick={handleSwitchToCloud}
              disabled={isProcessing || checkingCloud}
              className={`px-3 py-1.5 text-xs rounded-sm transition-colors ${
                computeMode === 'cloud'
                  ? 'bg-paper-light dark:bg-paper-dark text-accent shadow-sm'
                  : 'text-muted-light dark:text-muted-dark hover:text-gray-600 dark:hover:text-gray-300'
              }`}
            >
              {checkingCloud ? '检测中...' : '云端'}
            </button>
          </div>
        </div>
      </div>

      {/* 隐私声明弹窗 */}
      {showPrivacyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="film-card p-6 max-w-md w-full animate-slide-up">
            <h3 className="text-base font-medium text-gray-800 dark:text-gray-200 mb-3">
              云端处理安全声明
            </h3>
            <div className="text-xs text-gray-600 dark:text-gray-400 space-y-2 mb-6 leading-relaxed">
              <p>切换至云端处理模式前，请确认以下声明：</p>
              <ul className="list-disc pl-4 space-y-1">
                <li>图片将上传至云端服务器进行处理</li>
                <li>原始图片与处理结果仅临时缓存 24 小时</li>
                <li>到期后自动删除，不做长期留存</li>
                <li>不同 IP/设备用户数据相互独立，互不干扰</li>
              </ul>
              <p className="text-amber-600 dark:text-amber-400">
                建议优先使用本地运算以保障隐私安全。
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleAcceptPrivacy}
                className="flex-1 ctrl-btn-primary"
              >
                已知悉，继续切换
              </button>
              <button
                onClick={() => setShowPrivacyModal(false)}
                className="flex-1 ctrl-btn"
              >
                取消
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
