import { ErrorBoundary } from './components/ErrorBoundary/ErrorBoundary';
import { Header } from './components/Layout/Header';
import { Footer } from './components/Layout/Footer';
import { UploadZone, UploadedFileInfo } from './components/Upload/UploadZone';
import { ComputeModeSwitch } from './components/ComputeMode/ComputeModeSwitch';
import { ProcessingProgress } from './components/ProgressBar/ProcessingProgress';
import { ProcessingPipeline } from './components/ImageProcessor/ProcessingPipeline';
import { ComparisonViewer } from './components/ComparisonViewer/ComparisonViewer';
import { DownloadPanel } from './components/DownloadPanel/DownloadPanel';
import { InfoPanel } from './components/InfoPanel/InfoPanel';
import { CacheSettings } from './components/CacheSettings/CacheSettings';
import { ErrorDisplay } from './components/ErrorBoundary/ErrorDisplay';
import { useAppStore } from './store/useAppStore';

export default function App() {
  const uploadFile = useAppStore((s) => s.uploadFile);
  const result = useAppStore((s) => s.result);

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-surface-light dark:bg-surface-dark transition-colors duration-300">
        <Header />

        <ProcessingPipeline />

        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
          {/* 错误显示 */}
          <ErrorDisplay />

          {/* 上传区域 */}
          {!uploadFile && <UploadZone />}
          {uploadFile && <UploadedFileInfo />}

          {/* 算力模式切换 */}
          {uploadFile && <ComputeModeSwitch />}

          {/* 处理进度 */}
          <ProcessingProgress />

          {/* 对比视图 */}
          {result && <ComparisonViewer />}

          {/* 下载面板与处理信息 */}
          {result && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <DownloadPanel />
              <InfoPanel />
            </div>
          )}

          {/* 缓存设置 (始终显示) */}
          <CacheSettings />

          {/* 初始状态指引 */}
          {!uploadFile && !result && (
            <div className="text-center py-8">
              <p className="text-sm text-muted-light dark:text-muted-dark mb-2">
                基于 7 套面部情绪加深 ISP+AI 算法
              </p>
              <div className="flex flex-wrap justify-center gap-2 text-[10px] text-muted-light dark:text-muted-dark">
                <span className="tag">微表情增强</span>
                <span className="tag">眼部情绪强化</span>
                <span className="tag">光影情绪重塑</span>
                <span className="tag">情绪色彩映射</span>
                <span className="tag">纹理选择性保留</span>
                <span className="tag">动态分区对比度</span>
                <span className="tag">颗粒质感叠加</span>
                <span className="tag">PQ 调色</span>
              </div>
            </div>
          )}
        </main>

        <Footer />
      </div>
    </ErrorBoundary>
  );
}
