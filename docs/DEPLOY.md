# GitHub 镜像与在线试玩部署

小组在 [Gitee 主仓库](https://gitee.com/iiamaii/snake-game)协作，在 [GitHub 镜像](https://github.com/IAMAI-Dev/snake-game)运行 CI 和 Pages。[在线试玩](https://iamai-dev.github.io/snake-game/)支持桌面和触屏操作。

## 同步 main

在本地 Gitee 仓库中执行以下命令。首次同步时添加 GitHub 远程。

```bash
git remote add github https://github.com/IAMAI-Dev/snake-game.git
git fetch origin
git push github refs/remotes/origin/main:refs/heads/main
```

后续同步重复最后两行。可分别用 `git ls-remote origin refs/heads/main` 和 `git ls-remote github refs/heads/main` 核对两边提交 SHA。功能改动先在 Gitee 合并，再同步到镜像。

## 配置 Pages

1. 在 GitHub 镜像的 **Settings → Pages** 中，将 **Source** 设置为 **GitHub Actions**。
2. 在 **Settings → Environments → github-pages** 中允许 `main` 部署。
3. 将含有 `.github/workflows/deploy-pages.yml` 的 `main` 同步到 GitHub，推送会触发部署。也可在 **Actions → Deploy Pages** 手动运行。

工作流先运行 `node tests/run-tests.js`，通过后发布 `index.html`、`css/`、`js/`、`assets/` 和 `.nojekyll`。静态资源使用相对路径，兼容 Pages 的 `/snake-game/` 子路径和本地双击打开。

## 排查

- 测试失败时，在 **Actions → Deploy Pages** 查看测试任务，也可在本地用相同命令复现。
- 发布任务被环境规则拦截时，检查 `github-pages` 是否允许 `main`。
- 页面或资源返回 404 时，确认地址包含 `/snake-game/`，并查看发布任务和浏览器网络面板。
