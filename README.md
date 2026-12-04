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
