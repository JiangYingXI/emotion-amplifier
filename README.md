# 情绪放大影像 | Emotion Amplifier

基于 ISP+AI 算法的图片情绪增强网页工具，面向公网分享。

## 核心特性

- **7 大 ISP+AI 算法**：微表情增强、眼部情绪强化、光影情绪重塑、情绪色彩映射、纹理选择性保留、动态分区对比度、颗粒质感叠加
- **智能算法路由**：根据素材类型（人像/风景/静物/人文街景）和情绪标签自动选择适配算法组合
- **面部 Mesh 锁死**：基于 TensorFlow.js MediaPipe FaceMesh 的 3D 面部结构感知，禁止五官形变偏移
- **浏览器本地 AI 运算**：优先保护隐私，图片不上传服务器
- **云端备用模式**：低配设备可选云端处理，24 小时自动清理
- **双模式对比**：左原图右效果图分栏 + 滑块拖拽分割线
- **黑白双主题**：纪实摄影质感 UI，胶片边框卡片

## 快速开始

```bash
# 安装依赖
npm run install:all

# 启动开发服务器 (前端 3000 + 后端 4000)
npm run dev

# 生产构建
npm run build
```

## 部署

纯静态部署：将 `client/dist/` 上传至任意静态托管服务（Cloudflare Pages / Vercel / Nginx）。

详见 [DEPLOY.md](./DEPLOY.md)。

## 技术栈

| 层 | 技术 |
|---|------|
| 前端 | React 18 + TypeScript + Vite 5 |
| 样式 | Tailwind CSS 3 |
| 状态 | Zustand |
| AI | TensorFlow.js + face-landmarks-detection |
| 后端 | Express 4 + TypeScript |
| 图像处理 | Canvas API + Sharp |

## 许可证

MIT
