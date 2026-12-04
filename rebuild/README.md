# GINKA 博客：Astro 迁移

默认目标是截至 2026-12-04 线上版的 1:1 迁移，不套用之前的重设计。现在由 Astro 从原站的 site-source/pages.json、页面片段和共用模板生成 65 个页面（含 15 篇文章），并重新生成原站的搜索索引、文章索引及站点版本号。构建不调用原来的 Python 页面生成器，也不复制已经生成的文章 HTML。

## 运行

在此目录使用 Node 22.23.5：

    npm ci --ignore-scripts
    npm run check
    npm run build
    npm run preview -- --host 127.0.0.1

默认产物是 dist-live/。本地 npm run dev 会先构建再预览完整站点，重新编辑后需要重跑构建。原站的 HTML 片段、布局、样式和交互脚本仍是维护源码。项目没有改写原站文章、变更文章路径或替换评论仓库与音乐服务。Atom、站点地图、404 页面和已有静态资源沿用原站内容。

## 验收

- npm run verify:baseline 检查当前迁移产物与目前保存的线上原版是否相同。日常改版后不要求它继续等于旧快照。
- npm run verify:live 进行实际浏览器对照；需要可用的 Playwright Chromium（或设置 EDITORIAL_TEST_CHROME）和 Python HTTP 测试服务器。CI 使用 --offline，不依赖线上响应。移动端目录与图片、代码展开/换行/复制、站内换页时保留同一播放器也有自动化回归；播放回归使用静音测试音源。
- [EXACT-PREVIEW.md](EXACT-PREVIEW.md) 说明如何导出原始发布文件做独立参考。它不是本项目的 Astro 产物。
- 早期实验性的重设计仍可用 npm run build:editorial 单独生成到 dist/，不是迁移产物。
- 迁移分支不会自动部署或修改现有域名；未经明确授权不发布。


### Optional section artwork for the private dialogue preview

The full-window section backgrounds can use five selected WebP pairs from
`GINKA_DIALOGUE_PACK/backdrops/`. Export each approved scene at 960 pixels
wide and at the width listed below, preserving the original aspect ratio.
Only these named derivatives are copied to the preview; do not commit original
game assets or the rest of the pack. If either size is missing, that section
uses a distinct existing blog image.

| Section | Filename stem | Game visual index | Large width |
| --- | --- | --- | --- |
| Archives | `archive-ferry` | `bgimage2-001` | 1600 |
| Categories | `category-waterfall` | `bgimage2-076` | 1600 |
| Tags | `tag-windchime` | `bgimage-005` | 1280 |
| Links | `links-town` | `bgimage2-006` | 1600 |
| About | `about-summer` | `cr_event-003` | 1280 |

Use the filename pattern `<stem>-<width>.webp`. The home illustration,
article reading backdrop, and standalone 404 are independent of these files.
