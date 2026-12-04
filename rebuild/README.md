# GINKA / mm9527：从空白工程重建

此目录是独立的新项目，不导入既有前端。仓库根目录是作为基线保存的原生产静态文件；本站构建产物只在 rebuild/dist，不将根目录或旧运行时代码混进新站。source 下是从 Hexo 源分支取回的原始 Markdown 与附件。

- Node 22.23.5，进入 rebuild 后运行 npm ci、npm run check、npm run build。
- 本机预览：npm run preview -- --host 127.0.0.1 --port 4361。
- data/legacy.json 保存旧路径及 Atom 公布时间，data/media.json 对原附件做哈希比对。配置中的 Giscus 和音乐值是待恢复的原站配置，不代表功能已经接通。
- 当前按线上 mm9527.top 重建首页；对照与选图见 DESIGN.md。阅读页、全文搜索和订阅已可运行，评论、随身听及其他线上交互尚未补齐。未经明确授权不得部署。
