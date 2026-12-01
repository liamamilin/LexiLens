# Vocab Garden · 英语词汇生长花园

一个持续生长的英语词汇互动项目：以 **RU（可讨论对象）** 为体系主锚点，按 **四大类（RU / SD / FW / Others）× 大词/小词** 组织内容，并用 **4 套“2 分钟玩懂”的可交互网页玩具** 建立直觉记忆。

## 本地预览

无需安装任何依赖，在 `vocab-garden/` 目录下运行：

```bash
python3 scripts/build_content.py
python3 -m http.server 8080
```

然后在浏览器打开 `http://localhost:8080` 即可体验全部交互玩具与 5×25 RU 认知地图。

## 如何让内容持续生长（2 步新增词簇）

1. 在 `content/clusters/` 目录下新建 `<大词>.json`（可复制 `fish.json`、`walk.json`、`but.json` 或 `yes.json` 作为模板）。
2. 运行 `python3 scripts/build_content.py` 校验格式并更新 `content/manifest.json`（推送到 GitHub 后，Actions 也会自动执行校验并发布）。

## 发布到 GitHub Pages

1. 在 GitHub 新建一个仓库，并将 `vocab-garden/` 目录下的全部文件推送到 `main` 分支。
2. 进入仓库 **Settings → Pages → Build and deployment**，将 **Source** 选为 **GitHub Actions**。
3. 每次 `git push` 后，`.github/workflows/deploy.yml` 会自动校验所有词簇并部署静态站。
