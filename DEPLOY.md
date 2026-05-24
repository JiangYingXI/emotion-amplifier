# 情绪放大影像 — 部署说明文档

## 项目概述

情绪放大影像（Emotion Amplifier）是一款面向公网分享的图片情绪放大网页工具，核心基于 7 套面部情绪加深 ISP+AI 算法体系。

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端框架 | React 18 + TypeScript |
| 构建工具 | Vite 5 |
| 样式方案 | Tailwind CSS 3 |
| 状态管理 | Zustand |
| AI 引擎 | TensorFlow.js + face-landmarks-detection |
| 图像解码 | Canvas API + heic2any |
| 后端服务 | Express 4 + TypeScript |
| 图片处理 | Sharp |
| 定时任务 | node-cron |

## 快速开始

### 1. 环境要求

- Node.js >= 18.0.0
- npm >= 9.0.0

### 2. 安装依赖

```bash
# 在项目根目录执行
npm run install:all
```

### 3. 配置环境变量

```bash
# 前端配置
cp client/.env.example client/.env

# 后端配置（如需要云端服务）
cp server/.env.example server/.env
```

### 4. 开发模式运行

```bash
# 同时启动前后端
npm run dev

# 或分别启动
npm run dev:client   # 前端 http://localhost:3000
npm run dev:server   # 后端 http://localhost:4000
```

### 5. 生产构建

```bash
# 构建前端
npm run build

# 构建产物在 client/dist/
```

## 部署方案

### 方案 A：纯静态部署（推荐）

前端为纯静态 SPA，可直接部署到任意静态托管服务：

- **Cloudflare Pages** / **Vercel** / **Netlify**
- **Nginx** 静态文件服务
- **阿里云 OSS** / **腾讯云 COS** 静态网站托管

部署步骤：

1. 构建前端：`npm run build`
2. 将 `client/dist/` 目录上传至静态托管服务
3. 配置 SPA 路由回退（所有路径指向 index.html）

Nginx 配置示例：

```nginx
server {
    listen 80;
    server_name your-domain.com;

    root /var/www/emotion-amplifier;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # 静态资源缓存
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # gzip 压缩
    gzip on;
    gzip_types text/css application/javascript image/svg+xml;
}
```

### 方案 B：带云端备用的完整部署

需要部署 Node.js 后端服务的场景：

1. 构建前端并部署静态文件
2. 部署后端服务到支持 Node.js 的云平台

后端部署（PM2）：

```bash
cd server
npm install
npm run build
pm2 start dist/index.js --name emotion-server
```

Docker 部署：

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY server/package*.json ./
RUN npm ci --production
COPY server/dist ./dist
EXPOSE 4000
CMD ["node", "dist/index.js"]
```

### 前端 API 代理配置

纯静态部署时，前端默认使用本地 AI 运算，无需后端。
如需启用云端备用，在前端 `.env` 中配置：

```env
VITE_CLOUD_ENDPOINT=https://your-api-server.com/api/cloud/process
```

## 目录结构

```
emotion-system/
├── client/                          # 前端 React 应用
│   ├── public/                      # 静态资源
│   ├── src/
│   │   ├── algorithms/              # 7 大算法模块 + 处理引擎
│   │   │   ├── faceDetection.ts     # 面部检测与素材分类
│   │   │   ├── microExpression.ts   # 微表情增强
│   │   │   ├── eyeEnhancement.ts    # 眼部情绪强化
│   │   │   ├── lightingReshape.ts   # 光影情绪重塑
│   │   │   ├── colorMapping.ts      # 情绪色彩映射
│   │   │   ├── textureRetention.ts  # 纹理选择性保留
│   │   │   ├── dynamicContrast.ts   # 动态分区对比度
│   │   │   ├── grainOverlay.ts      # 颗粒质感叠加
│   │   │   ├── pqTuning.ts          # PQ 调色策略
│   │   │   └── processEngine.ts     # 主处理流水线
│   │   ├── components/              # React 组件
│   │   ├── store/                   # Zustand 状态管理
│   │   ├── utils/                   # 工具函数
│   │   ├── services/                # API 服务
│   │   ├── types/                   # TypeScript 类型定义
│   │   └── styles/                  # 全局样式
│   └── vite.config.ts
├── server/                          # Express 后端
│   └── src/
│       ├── routes/                  # API 路由
│       ├── middleware/               # 中间件
│       └── services/                # 服务（清理等）
└── DEPLOY.md                        # 本文件
```

## 云端接口对接规范

### POST /api/cloud/process

**请求：**
- Content-Type: multipart/form-data
- 字段: `image` (File, 最大 30MB)

**响应：**
```json
{
  "success": true,
  "processedUrl": "/api/upload/files/processed_xxx.jpg",
  "requestId": "uuid-string",
  "processedAt": 1700000000000
}
```

**对接 GPU 推理服务建议：**
1. 接收图片后存储至临时目录
2. 调用 AI 推理服务（Triton / TorchServe / 自建服务）
3. 返回处理后的图片 URL
4. 24 小时后自动清理

### GET /api/health

**响应：**
```json
{
  "status": "ok",
  "version": "2.0.0"
}
```

## 配置说明

| 环境变量 | 默认值 | 说明 |
|----------|--------|------|
| PORT | 4000 | 后端服务端口 |
| UPLOAD_DIR | ./uploads | 上传文件存储目录 |
| UPLOAD_RETENTION_HOURS | 24 | 文件保留时长（小时） |
| CORS_ORIGIN | * | 允许的跨域来源 |

## 浏览器兼容

| 浏览器 | 最低版本 |
|--------|----------|
| Chrome | 90+ |
| Firefox | 90+ |
| Safari | 15+ |
| Edge | 90+ |

注意：本地 AI 运算依赖 WebGL/WebGPU，部分低配移动设备可能性能不足，建议引导用户使用云端备用模式。

## 性能说明

- 本地 AI 模型首次加载约需 5-15 秒（取决于网络速度）
- TensorFlow.js 模型约 10MB，加载后缓存在浏览器中
- 单张 12MP 图片处理耗时约 3-10 秒（取决于设备性能）
- 推荐输入分辨率不超过 4000px 宽边以确保流畅体验
