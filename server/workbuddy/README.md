# WorkBuddy 词单导入

本服务只接收词单文本。网页负责核对和保存到当前浏览器的词书。草稿可领取两天，授权后的连接没有闲置到期时间。

## 本地运行

从项目根目录运行 `yarn start` 或 `yarn dev`，同时启动网页和 `127.0.0.1:8787` 上的词单接收服务。如果已配置 `VITE_WORKBUDDY_RELAY_URL`，网页使用配置的接收服务。已有授权的用户继续使用原来的网页地址和浏览器。

本机接收服务需要 Node.js 22.12.0 或更新版。首次启动时，npm 会自动安装固定版本的 Wrangler。

打开「导入单词 → WorkBuddy」，点击「授权」，然后下载并安装个人 Skill 包。安装包首次运行时会领取连接权限，之后可以直接从 WorkBuddy 发图导入。网页和 WorkBuddy 桌面端均需能访问接收服务。

个人安装包内含一份仅供一处使用的提交许可，须在下载后七天内首次使用。过期后从页面重新下载即可。登录后可核对保存已收到的词单。只在对话里整理词单时可以直接识图。

## 更新手动安装的 Skill

从「导入单词 → WorkBuddy」下载新版个人 ZIP，在「专家·技能·连接器 → 技能 → 添加技能 → 上传技能」导入。若 WorkBuddy 提示同名冲突，可从「已安装」中卸载旧版本，再上传新版。更新后开启新任务，避免沿用旧会话已加载的指令。词书和导入授权分别由浏览器和 Skill 目录外的连接文件保存，更新 Skill 时无需清理它们。

## GitHub Pages 部署

1. 登录 Cloudflare，在仓库根目录运行 `npm exec --yes --package=wrangler@4.170.0 -- wrangler deploy --config server/workbuddy/wrangler.toml`。Worker 配置默认允许 `https://caiyufei88.github.io`，其他站点需同时配置 `BROWSER_ORIGIN` 和 `BROWSER_URL`。
2. 将部署返回的 HTTPS Worker 地址加上 `/api/workbuddy`，填为 GitHub 仓库的 Actions 变量 `VITE_WORKBUDDY_RELAY_URL`，然后重新运行 Deploy to GitHub Pages。Skill 压缩包和接收服务地址一同随站点部署。若变更 GitHub Pages 站点路径，也需更新 Skill 脚本内的 `SITE_CONFIG`。
3. 如修改 Skill，从 `skills` 目录运行 `zip -q -r -FS ../public/workbuddy-word-import.zip workbuddy-word-import` 更新下载包。
