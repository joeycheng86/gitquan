# Git圈

**本项目是对小Git书（bigww41/xiaogit）的二次开发创作。** 原项目：https://github.com/bigww41/xiaogit
本项目受小Git书启发并在其形态基础上二次开发；实现代码全部原创重写，未复制小Git书任何源码。许可同为 MIT。

像刷信息流一样发现 GitHub 开源项目：瀑布流发现页、分类、热榜、中文解读、收藏关注。纯静态单页应用，无构建步骤，浏览器直连 GitHub REST API，不依赖任何后端。

## 功能

- **发现页**：瀑布流卡片，分类浏览（代理工具、AI 与大模型、开发工具、前端、后端、自托管、安全、学习资源、游戏），支持自定义标签
- **代理工具分类**：topic 组合搜索覆盖 Clash / v2ray / sing-box / shadowsocks 等生态
- **热榜**：近期新建（近 30 天高星新项目）、精选 Star 榜
- **搜索**：关键词搜索，或 `#topic` 精确标签搜索（如 `#clash`）；点卡片上的标签也可跳转
- **详情六段**：它是什么 / 能做什么 / 不能做什么·边界 / 适合谁 / 安装方式 / 活跃度判断
  - 无模型 key 时：用仓库元数据拼基础版
  - 有模型 key 时：调你配置的 OpenAI 兼容接口生成中文深读，本地缓存 7 天
- **点赞 / 收藏 / 关注作者**：保存在浏览器 localStorage，收藏页与关注页可回看
- **中文 / 原文切换**：中文模式显示已缓存的模型翻译简介

## 运行方式

### 网页版（GitHub Pages）

把本仓库推到 GitHub 后，在仓库 Settings → Pages 里选择从 `main` 分支根目录发布即可。无构建步骤，`index.html` 即入口。

### Docker

```bash
docker compose up -d
# 打开 http://localhost:8080
```

或不用 compose：

```bash
docker build -t gitquan .
docker run -d -p 8080:80 gitquan
```

适合 NAS、自己的服务器或局域网自托管。

### 本地运行

克隆后用任意静态服务器打开（直接双击 `index.html` 也可，API 请求不受影响）：

```bash
git clone <仓库地址>
cd gitquan
python3 -m http.server 8000
# 打开 http://localhost:8000
```

## Key 与隐私说明

- **GitHub token（可选）**：不填时 GitHub API 未认证限流约 60 次/小时，重度使用会触发限流提示；填入自己的 token 后约 5000 次/小时。在 GitHub → Settings → Developer settings 创建，只读公开仓库权限即可。
- **模型 key（可选）**：中文翻译与深读需要 OpenAI 兼容接口（地址 + key + 模型名）。浏览器直连你填写的接口，接口需允许跨域（CORS）。
- **存储位置**：token、key、收藏、关注、翻译缓存全部只存在你当前浏览器的 localStorage，**不上传任何服务器**（模型 key 只发给你自己填写的接口地址）。
- **风险提示**：只填你信任的接口地址；不要在公共电脑上保存 key；key 泄露风险自负，建议用有额度上限的子 key。

## 目录结构

```
index.html          入口页面
src/app.js          全部前端逻辑（原生 JS，无依赖）
src/style.css       样式
Dockerfile          nginx 静态镜像
docker-compose.yml  compose 示例
docs/过程记录.md     开发过程记录
```

## Summary (English)

GitQuan is a static single-page app for discovering GitHub open-source projects in a feed-style UI: category browsing (including a proxy-tools category covering Clash/v2ray/sing-box), trending lists, keyword and `#topic` search, six-section project deep-dives, and local likes/favorites/follows. It runs entirely in the browser against the GitHub REST API — deploy on GitHub Pages, via Docker (nginx), or any static server. Optional Chinese translation and deep-read are powered by a user-supplied OpenAI-compatible API key, cached locally for 7 days; all keys and data stay in localStorage. GitQuan is a derivative work inspired by [xiaogit](https://github.com/bigww41/xiaogit), rewritten from scratch under the MIT license.
