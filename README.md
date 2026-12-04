# GINKA

mm9527 的个人技术博客。本分支是独立的 Astro 编辑版，不部署，也不使用旧游戏运行时。

使用 Node.js 22.23.4 或更高版本；CI 使用 astro/.node-version 固定的版本。

```sh
cd astro
npm ci
npm run dev -- --host 127.0.0.1
npm run check
npm run build
npm run preview -- --host 127.0.0.1
```

`source/_posts`、同名附件目录、`source/about` 与 `source/links` 是内容来源。文章 URL、日期和 Giscus pathname 映射保持原样。全文搜索从本地静态构建生成的 Pagefind 索引读取；开发服务器不构建全文索引。原作素材仅限单独的本机预览目录，不提交、不进入 `dist`；未设置本机预览时显示原创封面。详见 [设计记录](DESIGN.md)。

历史 Atom 订阅位于 `/atom.xml`，新订阅也可用 `/rss.xml`。构建后可运行 `python tools/verify-static.py`（Python 3 标准库，CI 同样执行），以纯静态 HTTP 验证历史网址、订阅、站点地图及 404；该检查不部署网站。

首个切换到新版的静态发布包必须保留根目录 `sw.js`。这是旧站 Service Worker 的一次性退出脚本，不缓存新版页面，不清除其他缓存或浏览偏好，也不为新访客安装。可在构建后用 `node tools/editorial-migration-browser.mjs` 在本机模拟升级；需要 Playwright Chromium 或设置 `EDITORIAL_TEST_CHROME` 指向本机 Chrome。

读者体验的跨浏览器检查覆盖目录、搜索、设置和 404。用 `npx playwright install firefox webkit` 安装测试引擎后，可设置 `EDITORIAL_TEST_ENGINE=firefox` 或 `webkit`，运行 `node tools/editorial-<toc|search|settings|404>-browser.mjs`（把括号部分换成一个检查名）。默认测试 Chromium，预览地址默认 `http://127.0.0.1:4357`；可以通过 `EDITORIAL_TEST_URL` 覆盖。

可选无障碍回归：将 `EDITORIAL_AXE_SCRIPT` 指向本机 `axe-core/axe.min.js`，在公开构建的本机预览上运行 `node tools/editorial-a11y-browser.mjs`。检查两种主题的主要页面和交互，以及所有现有技术文章的代码颜色；不向外部工具上传页面，不代替人工无障碍验收。
