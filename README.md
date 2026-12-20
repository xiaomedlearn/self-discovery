# 影像智学 · 循证康复

两个医学学习工具的静态网站，部署在 GitHub Pages：

- 首页（双入口）：https://haihuong1424-cyber.github.io/muse/
- 影像智学：https://haihuong1424-cyber.github.io/muse/yingxiang/
- 循证康复：https://haihuong1424-cyber.github.io/muse/xunzheng/

## 结构

- `index.html` — 根目录双入口首页
- `yingxiang/` — 影像智学（`index.html` + `assets/`）
- `xunzheng/` — 循证康复（`index.html` + `assets/`）
- `.github/workflows/pages.yml` — GitHub Pages 自动部署

图片、视频、音频、3D 模型等二进制资源以 `*.b64`（base64 文本）形式存放在仓库中，
部署时由 GitHub Actions 解码还原为原始文件后发布，页面运行时加载的是正常二进制文件。

## 开启 GitHub Pages（首次需确认）

仓库 Settings → Pages → Build and deployment → Source 选择 **GitHub Actions**。
工作流已配置自动启用（`enablement: true`）；若首次部署提示 Pages 未开启，
按上述步骤手动开启后，在 Actions 页重新运行 “Deploy GitHub Pages” 即可。
之后每次推送到 `main` 分支都会自动重新部署。
