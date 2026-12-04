# 银花对白：私有预览
本模块仅用于取得授权的原作资源；不要发布 dist-dialogue，也不要将资源包提交到任何仓库。默认构建不包含入口、原图或语音。原线上博客无需本模块即可完整浏览。

在 rebuild 目录、使用本项目要求的 Node 版本：
1. node scripts/build-dialogue-pack.mjs <私有素材仓库> <仓库外的新目录>
2. 设置 GINKA_DIALOGUE_PACK 为上一步的绝对路径，运行 npx astro build --config astro.dialogue.config.mjs
3. npx astro preview --config astro.dialogue.config.mjs --host 127.0.0.1，访问首页、归档或文章末尾的「银花对白」。
4. 可运行 node scripts/test-dialogue-browser.mjs；可选 CHROME_PATH 指定 Chrome，GINKA_TEST_OUT 指定保存截图的现有目录。

原作层顺序来自中尺寸 PBD 行序和 SINFO；固定坐标构图，双缓冲提交原图，不插入过渡。场景快照并非画面可见性或整个动作时序的证明。只使用精选原作台词与同条原声，不再包含原创对白。优先保留读者主动打开、主动播放；没有悬浮唤醒。
已有 620 组唯一场景快照、12 个服装/造型定义（包括成年诅咒常服；共 9 组只在调试器展示的资源定义，未接入对白）、20 条可按同条记录配对的候选语音，本版保留 7 条；排除纯反应、剧情指代过强和诅咒片段等。其他语音编号不等同于已解析音频文件，先不扩充。原作眨眼与语音口型时序、特效触发条件尚未验证，因此不添加模拟。精选片段不代表完整剧情，不跨服装替换对白。
