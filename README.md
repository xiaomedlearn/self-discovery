# 医学学习工具（GitHub Pages 独立网站）

- 循证康复：`kangfu/` → https://haihuong1424-cyber.github.io/muse/kangfu/
- 影像智学：`yingxiang/` → https://haihuong1424-cyber.github.io/muse/yingxiang/
- 根目录 `index.html` 为双入口页。

## 开启 Pages

仓库已包含 `.github/workflows/pages.yml`，推送到 `main` 后会自动部署并尝试自动开启 Pages。
若自动开启失败，手动开启一次即可：仓库 **Settings → Pages → Build and deployment → Source 选 “GitHub Actions”**，然后到 **Actions** 页运行 “Deploy GitHub Pages”。

## 说明

媒体文件（图片/视频）以 base64 文本（`*.b64.txt`）存放，页面加载器按需解码显示；内容与原静态站一致。
