# Snake · 网页版贪吃蛇

[在线试玩](https://iamai-dev.github.io/snake-game/) · [镜像 CI](https://github.com/IAMAI-Dev/snake-game/actions/workflows/ci.yml) · [Pages 部署记录](https://github.com/IAMAI-Dev/snake-game/actions/workflows/deploy-pages.yml) · [镜像与部署说明](docs/DEPLOY.md)

一个使用 **原生 HTML + CSS + JavaScript** 编写的极简贪吃蛇小游戏。

本项目是《开源软件设计与开发》课程小组作业的**初始基底**，目标是让小组成员通过 Issue、分支、Commit、Pull Request、Code Review 完成开源协作，逐步给游戏增加功能。

## 功能

当前版本包含经典玩法和自定义外观：

- 方向键 / WASD 控制方向（禁止直接掉头，支持快速连按）
- 随机生成食物（不会出现在蛇身上）
- 吃到食物后蛇身增长、得分增加
- 自动记录并显示本地最高分
- 每吃 5 个普通食物有机会出现高分「金苹果」（+50 分），限时消失，抢到就能拉开分差
- 撞墙或撞到自己时游戏结束
- 按 P / Esc 暂停或继续游戏
- 本地排行榜 TOP 10：成绩保存在浏览器中，点顶部「排行榜」按钮随时查看，游戏结束时可选择保存本局成绩
- 空格 / 回车 / 按钮 开始或重新开始
- 经典、霓虹、竹节和像素四款蛇皮肤，可预览并即时切换
- 在主题下拉框切换浅色、深色和护眼模式，浏览器会记住选择
- 吃到食物获得的分数同时计入跨局积分，普通食物加 10 积分，金苹果加 50 积分，可用于兑换专属皮肤、星夜壁纸和钻石苹果
- 页面壁纸可切换，积分、已兑换奖励、剩余钻石苹果和当前壁纸保存在本地
- 视觉反馈与动效：食物呼吸光晕（金苹果临近消失加速闪烁）、蛇头方向双眸与吐信、吃食冲击波/粒子爆裂/得分飘字、碰撞衰减震动，并自动适配系统「减弱动态效果」设置

更多候选功能见 [docs/ISSUES.md](docs/ISSUES.md)。

## 运行方式

无需安装任何依赖，也无需构建。

**方式一：直接打开**

双击 `index.html`，用浏览器（Chrome / Edge / Firefox 等）打开即可。

**方式二：本地服务器（可选）**

```bash
# 任选其一，在项目根目录执行
python -m http.server 8000
npx serve .
```

然后访问 <http://localhost:8000>。VS Code 用户也可以使用 Live Server 插件。

## 运行自动化测试

项目内置了一套零外部依赖的核心逻辑测试与规范检查脚本（仅需 Node.js，无需 `npm install`）：

```bash
node tests/run-tests.js
```

测试通过时退出码为 `0`，建议每次提交 PR 前运行一次自检。

## 操作说明

| 按键 | 作用 |
| --- | --- |
| ↑ ↓ ← → / W A S D | 控制方向（准备状态下按方向键也可以直接开始） |
| 长按当前行进方向键 / WASD | 按住约 0.25 秒后固定加速，松开恢复常速 |
| 空格 / 回车 | 开始 / 重新开始 |
| P / Esc | 暂停 / 继续 |

触屏设备（手机 / 平板）无需键盘：

| 操作 | 作用 |
| --- | --- |
| 在游戏区域上下左右滑动 | 控制方向（准备状态下滑动也可以直接开始） |
| 屏幕上的虚拟方向键 | 控制方向，仅在触屏或窄屏下显示 |

点击页面上方的「排行榜」按钮可随时查看本地 TOP 10。游戏结束且成绩进入前十时，结束界面会多出一个「保存 X 分到排行榜」按钮，点它才会弹出昵称输入框（最多 10 个字符），不会自动弹窗打断重新开始；分数不够进榜时，结束界面会提示第 10 名的门槛分数。排行榜打开时游戏会自动暂停，关闭后继续。

在「蛇的皮肤」中点击预览可即时换装，也可以用 Tab 聚焦皮肤选项，再按空格或回车选择。重新开始游戏时沿用本次页面选定的皮肤。

点击「奖励兑换」可展开兑换面板。琥珀皮肤需要 100 积分，冰晶皮肤需要 200 积分，星夜壁纸需要 150 积分，钻石苹果每个需要 50 积分。兑换皮肤或壁纸后，在对应的选择器里启用。首次打开时使用素色背景，可以直接切换到竹林壁纸。

持有钻石苹果时，撞墙会自动消耗一个，蛇从棋盘另一侧继续移动。棋盘顶部会提示钻石苹果已消耗，并在用完时提示下次撞墙将结束游戏。穿墙后按落点处理吃食物和撞到蛇身。

同一浏览器打开同一页面的多个标签页时，会共享积分和钻石苹果库存。存档使用 IndexedDB 事务处理并发写入，首次读取时兼容旧版 `localStorage` 存档。更换浏览器、页面地址或清除浏览器本地数据会影响读取奖励进度。

## 项目结构

```text
snake-game/
├── index.html          # 页面结构，按顺序加载脚本
├── assets/wallpapers/  # 随项目提供的离线壁纸
├── css/
│   ├── style.css       # 基础样式；默认设计变量定义在 :root 中
│   └── theme.css       # 深色和护眼模式配色、主题选择控件样式
├── js/
│   ├── config.js       # 配置参数：地图大小、速度、初始长度、分值等
│   ├── events.js       # 事件总线：模块之间通过事件通信
│   ├── game.js         # 游戏核心逻辑：移动、碰撞、食物、计分（不碰 DOM）
│   ├── renderer.js     # Canvas 绘制：网格、蛇、食物（不改游戏数据）
│   ├── ui.js           # DOM 界面：得分、开始 / 结束遮罩层
│   ├── input.js        # 键盘输入：按键 → 方向 / 确认
│   ├── touch-input.js  # 触控输入：滑动手势 / 虚拟方向键 → 方向
│   ├── features/
│   │   ├── rewards.js  # 跨局积分、兑换、道具与壁纸设置
│   │   ├── skin.js     # 蛇皮肤预览与选择交互
│   │   ├── best-score.js # 本地最高分记录
│   │   ├── leaderboard.js # 本地排行榜 TOP 10
│   │   ├── effects.js  # 视觉反馈与动效：粒子、冲击波、飘字与震动
│   │   └── theme.js    # 主题切换与偏好保存
│   └── main.js         # 程序入口：组装模块、订阅事件、主循环
├── docs/
│   ├── DEPLOY.md       # GitHub 镜像同步与 Pages 部署
│   └── ISSUES.md       # 候选功能清单（供成员认领）
├── tests/
│   └── run-tests.js    # 零依赖核心逻辑自动化测试与规范检查
├── .github/workflows/  # CI 与 GitHub Pages 工作流
├── .gitee/             # Gitee 的 Issue / PR 模板
├── AGENTS.md           # 给 AI 编程助手看的项目说明
├── CONTRIBUTING.md     # 协作流程与提交规范
├── LICENSE             # MIT 许可证
└── README.md
```

## 架构说明

```text
          ┌──────────── main.js（组装 + 主循环）────────────┐
          │                                                │
 input.js ──方向/确认──▶ game.js ──getState()──▶ renderer.js（Canvas）
                          │
                          └──emit 事件──▶ events.js ──▶ ui.js（得分 / 遮罩）
                                                    └──▶ 你的新功能模块
```

- **配置与逻辑分离**：所有数值放在 `config.js`，修改速度、地图大小不用碰逻辑代码。
- **逻辑与渲染分离**：`game.js` 只管数据和规则，`renderer.js` 只管画。
- **样式与渲染分离**：Canvas 的颜色从 CSS 变量读取，换主题只需改 CSS。
- **事件驱动扩展**：`game.js` 会发出 `reset`、`start`、`eat`、`gameover` 事件。新功能（如音效、最高分）优先**新建文件并订阅事件**，尽量不改动已有文件，减少合并冲突。

例如，新增一个“吃到食物时在控制台打印”的功能，只需新建 `js/features/logger.js`：

```js
// 定义一个初始化函数，由 main.js 把事件总线传进来
function setupLogger(events) {
  events.on('eat', (state) => console.log('当前得分：', state.score));
}
```

然后在 `index.html` 的“新增功能脚本放在这里”处加一行 `<script>`，在 `main.js` 中调用 `setupLogger(events)` 即可。

## 参与贡献

请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。简要流程：

1. 在 Issue 中认领或创建任务
2. 从最新的 `main` 拉出自己的分支（直接用自己名字的拼音命名，如 `zhangsan`）
3. 小步提交，提交信息遵循 Conventional Commits：`type(scope): 描述 (#Issue号)`（如 `feat(UI): 添加深色主题 (#4)`）
4. 推送分支并发起 Pull Request，至少一名组员 Review 通过后合并

使用 AI 编程助手的同学，请让 AI 先阅读 [AGENTS.md](AGENTS.md)。

## 许可证

[MIT](LICENSE)
