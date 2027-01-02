# 群友 QunyouPet 展示网站

Svelte 5 + Vite + TypeScript 编写的纯静态产品落地页，部署在 GitHub Pages 项目页：
<https://wurenrumian.github.io/qunyou-pet/>。

站点只包含展示内容：无后端、无分析脚本、无外部 CDN / 字体 / 图片请求，字体使用系统字体栈，构建产物自包含。

## 本地开发

需要 Node.js 22。

```bash
cd site
npm ci
npm run dev       # 本地开发服务器
npm run build     # 构建静态站点到 site/dist
npm run preview   # 本地预览构建产物（与 GitHub Pages 子路径一致）
npm run check     # svelte-check 类型检查
```

`vite.config.ts` 中 `base: '/qunyou-pet/'` 对应 GitHub Pages 项目页子路径，因此本地预览地址为
`http://localhost:4173/qunyou-pet/`（`npm run preview` 会直接打印实际地址）。如果仓库改名，需要同步修改 `base`。

## 结构

```text
site/
  index.html                入口 HTML
  vite.config.ts            Vite 配置（base: /qunyou-pet/）
  public/favicon.png        站点图标
  src/
    main.ts                 挂载应用、读取主题偏好
    app.css                 设计令牌（浅 / 深主题）、基础样式与滚动进入动画
    App.svelte              页面骨架
    lib/content.ts          功能（含猪圈切磋卡）、17 种长按玩法、5 款试戴饰品 + 9 款名称、25 首曲目、平台等文案数据
    lib/reveal.ts           IntersectionObserver 滚动进入 action
    components/
      Header.svelte         顶部导航、主题切换
      Hero.svelte           首屏与小猪主视觉
      Features.svelte       功能卡片与 9 档称号
      LongPress.svelte      17 种长按玩法交互展示（ASCII 示意图）
      Accessories.svelte    饰品试穿预览（5 款 SVG 可试戴，其余 9 款列名）
      Music.svelte          25 首曲目筛选与彩蛋详情
      Download.svelte       三端下载区与版本说明
      Footer.svelte         许可与素材声明
      Pig.svelte            内联小猪 SVG（待机眨眼与饰品图层）
      AsciiArt.svelte       文本着色 ASCII 示意图渲染
```

## 部署（GitHub Pages）

工作流：`.github/workflows/pages.yml`。

- 触发：推送到 `main` 且改动包含 `site/**` 或 `.github/workflows/pages.yml`；也支持手动 `workflow_dispatch`。
- 构建：Node 22 + `npm ci` + `npm run build`，上传 `site/dist` 为 Pages artifact。
- 部署：`actions/deploy-pages@v4`，environment 为 `github-pages`。
- 首次使用需在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
- 工作流权限需要 `pages: write` 与 `id-token: write`（已在 workflow 中声明）。

## 内容与许可

- 页面只介绍已发布版本（当前 `v3.6.5`）的内容，不提前写入 `main` 上尚未发版的功能；下载以 Releases 为准。
- 源码与文档采用 PolyForm Noncommercial License 1.0.0；第三方表情包、动图与内置音乐仅限个人非商业演示（见仓库 `ASSETS-LICENSE.md`）。
- 主题色的基础侧身猪图形来自 Google Noto Emoji（Copyright 2013 Google, Inc.，Apache License 2.0），内联在 `src/components/Pig.svelte`，饰品与动画为本项目新增。
