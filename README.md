# 影像智学 · 循证康复

两个医学学习工具的静态网站，部署在 GitHub Pages：

- 首页（双入口）：https://xiaomedlearn.github.io/self-discovery/
- 影像智学：https://xiaomedlearn.github.io/self-discovery/yingxiang/
- 循证康复：https://xiaomedlearn.github.io/self-discovery/kangfu/

## 开启 GitHub Pages（首次只需做一次）

仓库 **Settings → Pages → Build and deployment**：

- Source 选择 **Deploy from a branch**
- Branch 选择 **main**，目录选择 **/ (root)**，点 **Save**

等 1–2 分钟，打开 https://xiaomedlearn.github.io/self-discovery/ 即可。
之后每次推送到 `main` 分支都会自动更新网站。

## 结构

- `index.html` — 根目录双入口首页
- `yingxiang/` — 影像智学（`index.html` + `assets/` + `sw.js` + `assets-manifest.json`）
- `kangfu/` — 循证康复（`index.html` + `assets/`）

图片、视频、音频、3D 模型等二进制资源以 base64 文本（`assets/*.b64`，
大文件分片为 `*.b64.001` 等）存放在仓库中；页面内的 Service Worker
（`yingxiang/sw.js`）在浏览器端流式解码还原为原始文件，并支持
Range 请求（视频/音频拖动播放）。页面零境外资源依赖，全部相对路径，
适配 GitHub Pages 子路径；整页锁宽，手机上不会左右移位。
