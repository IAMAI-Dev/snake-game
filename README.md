# Snake · 网页版贪吃蛇

一个使用 **原生 HTML + CSS + JavaScript** 编写的极简贪吃蛇小游戏。

本项目是《开源软件设计与开发》课程小组作业的**初始基底**，目标是让小组成员通过 Issue、分支、Commit、Pull Request、Code Review 完成开源协作，逐步给游戏增加功能。

## 功能

当前版本只实现经典核心玩法：

- 方向键 / WASD 控制方向（禁止直接掉头，支持快速连按）
- 随机生成食物（不会出现在蛇身上）
- 吃到食物后蛇身增长、得分增加
- 自动记录并显示本地最高分
- 每吃 5 个普通食物有机会出现高分「金苹果」（+50 分），限时消失，抢到就能拉开分差
- 撞墙或撞到自己时游戏结束
- 按 P / Esc 暂停或继续游戏
- 本地排行榜 TOP 10：成绩保存在浏览器中，点顶部「排行榜」按钮随时查看，游戏结束时可选择保存本局成绩
- 空格 / 回车 / 按钮 开始或重新开始

进阶功能（主题、难度、音效等）留给小组成员认领，候选列表见 [docs/ISSUES.md](docs/ISSUES.md)。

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

## 项目结构

```text
snake-game/
├── index.html          # 页面结构，按顺序加载脚本
├── css/
│   └── style.css       # 全部样式；颜色等设计变量定义在 :root 中
├── js/
│   ├── config.js       # 配置参数：地图大小、速度、初始长度、分值等
│   ├── events.js       # 事件总线：模块之间通过事件通信
│   ├── game.js         # 游戏核心逻辑：移动、碰撞、食物、计分（不碰 DOM）
│   ├── renderer.js     # Canvas 绘制：网格、蛇、食物（不改游戏数据）
│   ├── ui.js           # DOM 界面：得分、开始 / 结束遮罩层
│   ├── input.js        # 键盘输入：按键 → 方向 / 确认
│   ├── touch-input.js  # 触控输入：滑动手势 / 虚拟方向键 → 方向
│   ├── features/
│   │   ├── best-score.js # 本地最高分记录
│   │   └── leaderboard.js # 本地排行榜 TOP 10
│   └── main.js         # 程序入口：组装模块、订阅事件、主循环
├── docs/
│   └── ISSUES.md       # 候选功能清单（供成员认领）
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
