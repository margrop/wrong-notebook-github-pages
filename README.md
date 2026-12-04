# 小马错题本 (PonyNote) · 项目官网

用于介绍和宣传 [margrop/wrong-notebook](https://github.com/margrop/wrong-notebook) 的官方网站，提供简体中文（首页）和英文（`en/`）两个版本，并各有一个下载页（`download/`、`en/download/`）和隐私政策页（`privacy/`、`en/privacy/`）。基于相邻 `../wrong-notebook` 项目的现有功能与真实截图制作。

官网地址：**<https://www.ponynote.com/>**（英文版 <https://www.ponynote.com/en/>，裸域 `ponynote.com` 301 重定向至 `www.ponynote.com`），同时镜像保留 **<https://wrong-notebook.margrop.net/>**（英文版 <https://wrong-notebook.margrop.net/en/>）。推送主分支时，GitHub Actions 会自动同步发布到 GitHub Pages（`wrong-notebook.margrop.net`）与 Cloudflare Pages（`ponynote-website`，绑定 `www.ponynote.com`），并分别为两个域名生成对应的 `canonical`、`og:url` 和 `hreflang` 元数据；原地址 `https://blog.margrop.net/wrong-notebook-github-pages/` 由 GitHub 按原路径 301 跳转到 `wrong-notebook.margrop.net`，旧链接继续可用。构建时的 `SITE_URL` 由工作流传入，域名变化无需改动构建脚本。

纯 HTML、CSS 与原生 JavaScript，无需 npm 安装或前端构建工具，可部署到 GitHub Pages 的根域名、项目子路径及其他静态托管服务。

## 本地预览

需要 Python 3.10+：

```bash
python3 scripts/build.py
python3 scripts/check_site.py dist
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist
```

打开 <http://127.0.0.1:4173>。也可在项目根目录直接启动 HTTP 服务预览源码，修改后刷新页面即可。

## 发布到 GitHub Pages

1. 将本目录作为独立仓库上传到 GitHub，主分支使用 `main` 或 `master`。
2. 进入仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。
3. 推送主分支，或在 **Actions → 发布 GitHub Pages 官网 → Run workflow** 手动运行。
4. 工作流会生成 `dist/`、检查站内链接与资源，再发布。实际访问地址以工作流的 `github-pages` 环境链接为准。

工作流也会对 Pull Request 执行检查，但不会发布。无需部署密钥或第三方服务。Pages 发布时会使用实际站点地址自动生成 canonical、`og:url` 和分享图的完整 HTTPS 地址。自定义域名可在 Pages 设置中配置，随后重新运行工作流。

部署到其他静态服务时，可以通过 `SITE_URL=https://example.com/project python3 scripts/build.py` 生成对应站点元数据。该参数不影响资源的相对路径，仍然兼容项目子目录。

## 页面与交互

- 隐私政策页（`privacy/`、`en/privacy/`）由主项目的 `doc/PRIVACY.md`、`doc/PRIVACY.en.md` 生成：隐私说明改动后运行 `python3 scripts/privacy_pages.py ../wrong-notebook/doc` 并提交生成的页面；官网下载线路的 Geo-IP 与代理说明是本仓库补充的官网特有内容，重新生成后需保留。应用内与商店填写的隐私政策地址均指向此页。
- 中英文首页与下载页提供 Code signing policy 和隐私政策链接；Windows 安装包在启用 SignPath 生产证书签名前如实显示未签名状态。
- 首页主视觉、四步学习流程、功能卡片、六组真实界面预览。
- 截图标签支持方向键、Home / End，图片可点击放大，Esc 关闭。
- 在线演示站入口与演示账号说明。
- Docker / 安装包（Windows、macOS、Linux、飞牛OS）/ npm / 本地源码四种部署方式切换，命令复制与受限环境下的手动复制回退。
- 下载：首页主按钮与下载页自动识别访客的系统与架构（Windows、macOS Apple 芯片 / Intel、Linux x86_64 / arm64、安卓手机 / 平板、iPhone / iPad），通过 GitHub API 读取最新正式版并直接链接到对应安装包、显示文件大小；下载页完整列出全部系统与架构的安装包。识别优先使用浏览器的 UA Client Hints，Safari / Firefox 上的 Mac 依据 WebGL 显卡名称区分芯片，无法确定时按 Apple 芯片处理并提示。下载线路默认调用 Geo-IP 服务识别国家/地区；中国大陆会并行测速 ghfast.top、gh-proxy.net、gs.llkk.cc，并选取通过 CORS 与内容校验且延迟最低的线路，全部不可用时回退 GitHub 原版。页面也提供 GitHub 原版和每条第三方线路的手动选择，选择保存在当前浏览器。脚本未运行或 GitHub 接口不可用时，按钮回退到 Releases 页面。
- 常见问题折叠面板、手机导航、当前章节高亮。
- 深色模式：页头的主题按钮在「自动（跟随系统）→ 浅色 → 深色」之间切换，默认自动，选择只保存在本浏览器（localStorage）。首屏由 `<head>` 中的内联脚本设置主题，避免闪烁。深色样式由 `python3 scripts/dark_css.py` 根据 `styles.css` 自动换算生成，修改 `styles.css` 后需重新运行；换算不理想的地方写在脚本的 `MANUAL` 中。
- 手机、平板与桌面布局，减少动态效果偏好、语义化标签与键盘操作。
- 页头和页脚可切换中英文，发布时自动生成 `hreflang` 语言版本声明；两个页面共用样式与脚本，脚本按 `<html lang>` 选择提示文字。
- 本地图标、WebP 截图、分享图、搜索引擎描述，无外部字体、统计或 CDN 脚本。

## 文件结构

```text
index.html                  中文页面内容与语义结构
en/index.html               英文页面（资源以 ../assets/ 引用）
download/index.html         中文下载页
en/download/index.html      英文下载页（资源以 ../../assets/ 引用）
assets/styles.css           布局、视觉与响应式样式
assets/dark.css             深色模式样式（由 scripts/dark_css.py 生成，勿直接修改）
assets/theme.js             深色模式切换
assets/site.js              预览、弹窗、标签、导航与复制
assets/download.js          系统与架构识别、最新版本安装包链接（首页与下载页共用）
assets/images/              已脱敏的真实界面与分享图
assets/icons/               原项目应用图标
scripts/build.py            生成 dist 发布文件
scripts/check_site.py       资源、锚点、ARIA 与子路径检查
scripts/dark_css.py         由 styles.css 生成 dark.css；加 --check 检查是否同步
.github/workflows/pages.yml GitHub Pages 检查及发布
```

## 内容与素材维护

功能说明以原项目的 README 和实现为依据。修改页面内容时，中文和英文页面需同步更新。更新页面时，先核对实际能力，避免把示意题目、AI 评估或界面中的个人统计表述为产品效果承诺。

截图于 2026-10-22 采集于原应用，均为浅色模式；中文页使用中文界面截图，英文页使用 `assets/images/en/` 下以英文题目、答案、解析、知识点、动画和试卷内容重新拍摄的截图。英文用户及作答记录为独立的演示数据。本官网将 PNG 转为 WebP，并复用了应用图标。具体来源与更新方式见 [ASSETS.md](ASSETS.md)。

项目应用基于 [wttwins/wrong-notebook](https://github.com/wttwins/wrong-notebook) 扩展，官网页脚保留了上游致谢。
