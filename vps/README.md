# GINKA VPS 后台

这是单实例的博客服务：原 GitHub Pages 成品作为只读基线，新稿件、发布版本、会话及评论使用 **SQLite**，管理员上传的图片使用独立数据目录。不会改写原文章、文章 URL、音频服务和角色语音；也不要求在 VPS 运行原站 Astro 构建。

## 先准备只读网站成品

已验收的 GitHub Pages 基线为 `4e9b4f498732f8fbdb09c32ef193f5890d6b71dd`，它对应的 Astro 源码提交为 `509487999c1b59e9c159ec25340a8b70307646b6`。导出时用固定提交，不要直接用会前移的分支名。更新基线时，先用新提交重新跑集成与浏览器验收。不要把研究仓库、整个工作树、凭据或私有构建包送到服务器：

    git fetch origin refs/heads/gh-pages
    python vps/export-base.py 4e9b4f498732f8fbdb09c32ef193f5890d6b71dd /srv/ginka/base

Windows 上把最后一个参数换成新的本地文件夹位置，上传该目录到 VPS。脚本只导出公共 Web 文件；不导出旧语音备份，银花语音从独立的 [ginka-voice-data](https://github.com/Zhouhang9527/ginka-voice-data) 仓库按固定提交加载。初次迁移需要用相同域名保留历史链接，也可先在测试域名看完整页面。

## 安装与运行

在服务器准备 Node.js 22.13+（建议受维护的 22 最新补丁），把本目录的代码置于只读的应用目录。应用用户只需要读取代码及基线、写入私有数据目录，不需要 root 权限。

    npm --prefix vps ci --omit=dev --ignore-scripts
    read -rsp '新的后台密码：' GINKA_SETUP_PASSWORD; echo
    printf '%s' "$GINKA_SETUP_PASSWORD" | node vps/server.mjs hash-password
    unset GINKA_SETUP_PASSWORD

将打印的哈希放在仅管理员可读取的环境文件中，不是把明文密码写到 Git：

    GINKA_BASE=/srv/ginka/base
    GINKA_DATA=/var/lib/ginka
    GINKA_ORIGIN=https://www.mm9527.top
    GINKA_ADMIN_HASH=替换为上一步生成的哈希
    GINKA_LOCAL_COMMENTS=1
    GINKA_TRUST_PROXY=1
    PORT=4176

GINKA_ORIGIN 必须和浏览器地址完全一致，无末尾斜杠。HTTPS 站点使用 Secure cookie。服务默认只监听 127.0.0.1，建议由同主机的 Nginx 或 OpenResty 转发全部路径，再在外层设置 HTTPS。若面板的 OpenResty 放在容器内，请先让它能够访问宿主机的监听地址；不要为打通容器而直接向公网暴露 4176。生产后台建议再通过 VPN 或可信 IP 白名单访问。管理员通过 /admin/ 登录；公开评论无需账号，提交后默认进审核队列。

反代参考片段（放在已配置 HTTPS 的 server 内）：

    client_max_body_size 7m;
    location / {
      proxy_pass http://127.0.0.1:4176;
      proxy_set_header Host $host;
      proxy_set_header X-Real-IP $remote_addr;
    }

关闭代理/CDN 对 /admin/、/api/ 和动态页面的强制缓存。只有反代会覆盖 X-Real-IP、且应用不对外暴露时才启用 GINKA_TRUST_PROXY。在 Cloudflare 前置的情况下，先在反代里正确配置可信的真实 IP，切勿直接信任客户端自带的转发头。此设置不会修改音乐服务的反代。使用 1Panel 管 HTTPS、反代和服务，文章与评论在博客自己的 /admin/ 管理。

systemd 服务可使用下面内容，实际路径按安装位置替换：

    [Unit]
    Description=GINKA blog backend
    After=network.target

    [Service]
    User=ginka
    Group=ginka
    EnvironmentFile=/etc/ginka/environment
    ExecStart=/usr/bin/node /srv/ginka/app/vps/server.mjs
    Restart=on-failure
    NoNewPrivileges=true
    PrivateTmp=true
    ProtectSystem=strict
    ProtectHome=true
    ReadWritePaths=/var/lib/ginka
    UMask=0077

    [Install]
    WantedBy=multi-user.target

先创建服务用户和私有数据目录，再启服务。检查 /api/health、首页、已有文章、/admin/。测试域名成功后再切正式 DNS。

## 内容、回滚和备份

- 管理台：新建 Markdown 草稿、保存、预览、插入图片、发布。草稿图片只有管理员能读取；随文章发布后才公开。地址首次保存后锁定；新文章走 /notes/，会加入首页、归档、全文搜索和站点地图。
- 旧文章继续由发布成品原样提供，不会从静态 HTML 擅自反转为 Markdown；后台只编辑由后台创建的稿件。
- 发布前生成文章并验证，把版本与切换操作放在同一个数据库事务；回滚只切版本，不删草稿、评论和上传的图片。
- GINKA_LOCAL_COMMENTS=1 时，文章和关于页的新评论写 VPS。历史 Giscus 讨论不自动导入，原评论入口保留为旧评论链接。禁用开关即可沿用原 Giscus。音乐仍使用已有 VPS 接口，银花语音仍从 GitHub 加载。
- 备份至少包括只读基线的提交号、环境配置和 GINKA_DATA。要复制整个数据目录，先停当前单实例再复制，或者用 SQLite 一致性备份另加上传目录；运行中不要只复制 blog.sqlite 而遗漏 WAL。迁机时先完整恢复到测试目录并验收，再切换流量。无需复制 node_modules。

## 验收

    npm --prefix vps ci --ignore-scripts
    npm --prefix vps test

可设置 GINKA_TEST_BASE 指向真实 Pages 导出目录，同时检验历史链接、现有音乐、角色语音引用及本地评论。执行 node vps/smoke-browser.mjs 跑实际后台操作；需安装 Playwright Chromium 或设置 CHROME_PATH 来用本机 Chrome。测试使用临时数据库，绝不写线上评论或修改 DNS。
