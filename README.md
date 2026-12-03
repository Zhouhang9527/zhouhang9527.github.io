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
