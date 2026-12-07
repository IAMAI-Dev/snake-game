# 贡献指南

欢迎参与！本项目是课程小组的开源协作练习，请按以下流程工作，让每个人的贡献都留下清晰的 Git 记录。

## 一、整体流程

```text
认领 Issue → 同步 main → 新建分支 → 开发 & 提交 → 推送 → 发起 PR → Code Review → 合并 → 关闭 Issue
```

## 二、Issue

- 每个功能或 Bug 对应一个 Issue，候选功能见 [docs/ISSUES.md](docs/ISSUES.md)。
- 认领时在 Issue 下评论“我来做”，并由组长将 Issue 指派（负责人）给你。
- 动手前在 Issue 中简单写出实现思路和计划修改的文件，便于其他人提前发现冲突。
- 一个 Issue 尽量小：1～3 天能完成。太大请拆分。

## 三、分支

`main` 分支始终保持可运行，**禁止直接向 `main` 推送代码**。

分支命名：`类型/Issue编号-简短英文描述`

| 示例 | 用途 |
| --- | --- |
| `feature/3-pause` | 新功能 |
| `fix/7-reverse-bug` | 修复 Bug |
| `docs/9-readme` | 文档 |
| `style/5-dark-theme` | 纯样式调整 |

```bash
# 1. 首次获取代码
git clone <仓库地址>
cd snake-game

# 2. 每次开始新任务前，先同步最新的 main
git checkout main
git pull origin main

# 3. 新建并切换到自己的分支
git checkout -b feature/3-pause
```

## 四、Commit 提交规范（Conventional Commits）

本项目遵循 [Conventional Commits（约定式提交）](https://www.conventionalcommits.org/zh-hans/) 规范，格式如下：

```text
<type>(<scope>): <简短描述> (#Issue编号)
```

- `type`（必填）：改动类型
- `scope`（推荐填写）：影响范围 / 模块名，用英文括号包裹，例如 `UI`、`game`、`renderer`、`input`、`config`、`sound`、`docs`；涉及全局或杂项时可省略
- `简短描述`（必填）：中文动词开头，简明说明做了什么，**冒号后留一个英文空格**，末尾不加句号
- `(#Issue编号)`（关联 Issue 时填写）：便于在 Gitee 中自动关联记录

### 常用 type

| type | 含义 |
| --- | --- |
| `feat` | 新增功能 |
| `fix` | 修复 Bug |
| `docs` | 仅修改文档（如 README、CONTRIBUTING） |
| `style` | 样式调整或代码格式修改（不影响逻辑） |
| `refactor` | 代码重构（既不是新功能也不是修 Bug） |
| `perf` | 性能优化 |
| `chore` | 杂项（配置、模板、合并冲突等） |

### 推荐 scope（对应本项目模块）

| scope | 对应范围 |
| --- | --- |
| `game` | 核心玩法逻辑（`js/game.js`） |
| `UI` | 界面布局、样式、主题、设置控件（`index.html`、`css/style.css`、`js/ui.js`） |
| `renderer` | Canvas 绘制与动画（`js/renderer.js`） |
| `input` | 键盘 / 触控输入（`js/input.js`、`js/touch-input.js`） |
| `config` | 配置参数（`js/config.js`） |
| `sound` | 音效模块（`js/features/sound.js`） |
| `docs` | 项目文档与模板（`README.md`、`docs/`、`.gitee/`） |

### 示例

```text
feat(UI): 添加主题和皮肤切换 (#4)
feat(game): 增加空格键暂停与继续功能 (#1)
fix(game): 修复快速连按方向键导致掉头的问题 (#7)
fix(UI): 修复小屏下画布边框溢出问题 (#8)
docs(readme): 补充操作说明与运行方式 (#9)
chore: 合并 main 并解决冲突
```

要求：

- **小步提交**：每完成一个可运行的小步骤就提交一次，不要攒成一个巨大的提交。
- 一个提交只做一件事；描述说清楚“做了什么”。
- 提交前用 `git status` / `git diff` 检查，不要提交无关文件。

```bash
git add js/features/theme.js css/style.css index.html
git commit -m "feat(UI): 添加主题和皮肤切换 (#4)"
git push origin feature/4-theme
```

## 五、Pull Request

1. 推送分支后，在 Gitee 上发起 PR：**源分支** 为你的功能分支，**目标分支** 为 `main`。
2. 标题与提交信息格式一致；描述中写明 `关联 Issue：#3`，并按模板说明改动内容和测试方式，最好附截图或 GIF。
3. 指定至少 **1 名其他组员** 作为审查人。
4. 根据 Review 意见，在**同一分支**上继续提交修改并推送，PR 会自动更新。
5. 审查通过后由组长（或审查人）合并，合并后删除功能分支，并关闭对应 Issue。

## 六、Code Review 要点

审查他人 PR 时，请在 Gitee 上留下具体评论，重点检查：

- [ ] 能否正常运行？原有功能是否被破坏？
- [ ] 是否只改动了与 Issue 相关的内容？
- [ ] 代码是否放在了正确的模块中（见 [AGENTS.md](AGENTS.md) 的模块职责表）？
- [ ] 命名是否清晰，关键逻辑是否有中文注释？
- [ ] 是否引入了外部依赖或素材（不允许）？

评论请友善、具体，例如“这里的 `100` 建议放到 `config.js` 中”，而不是“写得不好”。

## 七、同步与解决冲突

开发期间如果 `main` 有了新的合并，请及时同步，越早同步冲突越小：

```bash
git checkout main
git pull origin main
git checkout feature/3-pause
git merge main
# 如有冲突：打开冲突文件，保留双方需要的代码，删除 <<<<<<< ======= >>>>>>> 标记
git add <冲突文件>
git commit -m "chore: 合并 main 并解决冲突"
git push origin feature/3-pause
```

减少冲突的小技巧：

- 新功能优先**新建文件**并通过事件接入，少改核心文件。
- 在 `index.html`、`config.js` 等公共文件中新增内容时，**各自新起一行**，不要改动别人的行。
- 不要格式化、重排整份文件。

## 八、代码规范

- 原生 HTML / CSS / JavaScript，不引入任何第三方库、框架、构建工具或外部素材。
- 2 空格缩进、单引号、语句加分号、UTF-8、LF 换行（`.editorconfig` 已配置，推荐编辑器安装 EditorConfig 插件）。
- 命名：变量 / 函数 `camelCase`，类 `PascalCase`，常量 `UPPER_SNAKE_CASE`，CSS 类名 `kebab-case`。
- 可调数值放 `js/config.js`，颜色放 `css/style.css` 的 `:root`。
- 关键逻辑写简洁的中文注释。

## 九、使用 AI 辅助开发

欢迎使用 AI 编程助手，但请注意：

- 让 AI 先阅读 `AGENTS.md`，并把 Issue 内容完整告诉它。
- 提交前**自己读懂** AI 生成的每一行代码，能在 Review 时解释它。
- 拒绝 AI 对无关代码的“顺手优化”，保持改动范围最小。
