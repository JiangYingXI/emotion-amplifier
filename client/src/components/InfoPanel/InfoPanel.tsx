import { useMemo, useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { buildProcessingInfo, formatFileSize, formatTime } from '../../utils/imageUtils';

export function InfoPanel() {
  const result = useAppStore((s) => s.result);
  const uploadFile = useAppStore((s) => s.uploadFile);
  const [copied, setCopied] = useState(false);

  const info = useMemo(() => {
    if (!result) return null;
    return buildProcessingInfo(result);
  }, [result]);

  if (!info || !result) return null;

  const handleCopy = async () => {
    const lines = [
      '════════════════════════════════',
      '  情绪放大影像 · 处理信息报告',
      '════════════════════════════════',
      '',
      `素材类型：${info.materialLabel}`,
      `情绪/氛围标签：${info.emotionLabel}`,
      `处理耗时：${info.processingTime}`,
      `内存占用估算：${info.memoryEstimate}`,
      '',
      '── 启用算法模块 ──',
      ...info.enabledModules.map((m, i) => `  ${i + 1}. ${m}`),
      '',
      '── 关键参数 ──',
      ...Object.entries(info.keyParams).map(([k, v]) => `  · ${k}：${v}`),
      '',
      '── 全局 PQ 参数 ──',
      ...Object.entries(info.pqParams).map(([k, v]) => `  · ${k}：${v}`),
    ];

    if (info.nonPortraitNotes) {
      lines.push('', '── 非人像素材算法裁剪说明 ──', `  ${info.nonPortraitNotes}`);
    }

    lines.push('', '════════════════════════════════');

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
      const textarea = document.createElement('textarea');
      textarea.value = lines.join('\n');
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="film-card p-5 animate-slide-up">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-gray-800 dark:text-gray-200">
          处理信息
        </h3>
        <button
          onClick={handleCopy}
          className={`text-xs px-3 py-1 rounded-sm border transition-colors ${
            copied
              ? 'border-green-400/30 bg-green-50 dark:bg-green-950/20 text-green-600 dark:text-green-400'
              : 'border-border-light dark:border-border-dark text-muted-light dark:text-muted-dark hover:text-accent'
          }`}
        >
          {copied ? '已复制' : '复制报告'}
        </button>
      </div>

      <div className="space-y-2 text-xs">
        <InfoRow label="素材类型" value={info.materialLabel} />
        <InfoRow label="情绪标签" value={info.emotionLabel} highlight />
        <InfoRow label="处理耗时" value={info.processingTime} mono />
        <InfoRow label="内存占用" value={info.memoryEstimate} mono />

        <div className="pt-2 border-t border-border-light dark:border-border-dark">
          <p className="text-muted-light dark:text-muted-dark mb-1 text-[10px] uppercase tracking-wider">
            启用算法
          </p>
          <div className="flex flex-wrap gap-1">
            {info.enabledModules.map((mod) => (
              <span key={mod} className="tag text-[10px]">{mod}</span>
            ))}
          </div>
        </div>

        {info.nonPortraitNotes && (
          <div className="pt-2 border-t border-border-light dark:border-border-dark">
            <p className="text-[10px] text-muted-light dark:text-muted-dark leading-relaxed">
              {info.nonPortraitNotes}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoRow({
  label,
  value,
  highlight = false,
  mono = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  mono?: boolean;
}) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-muted-light dark:text-muted-dark">{label}</span>
      <span className={`${highlight ? 'text-accent font-medium' : ''} ${mono ? 'font-mono' : ''} text-gray-700 dark:text-gray-300`}>
        {value}
      </span>
    </div>
  );
}
