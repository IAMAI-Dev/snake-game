# AGENTS.md

本文件写给 AI 编程助手（Codex、Copilot、Cursor、Claude、Gemini 等）以及使用 AI 的组员。
在修改本项目前，请先完整阅读本文件。

## 项目概况

- 原生 HTML + CSS + JavaScript 实现的极简网页贪吃蛇。
- 这是课程小组的**开源协作练习项目**：可读性、低耦合、小改动优先于功能丰富。
- 运行方式：直接用浏览器打开 `index.html`，没有构建步骤。

## 硬性约束

1. **不要引入**任何第三方框架、库、npm 依赖、CDN 链接、构建工具或后端服务。
2. **不要使用**外部图片、字体、音频文件。图形用 Canvas / CSS 绘制，音效如需实现请用 Web Audio API 合成。
3. **不要使用 ES Module**（`import` / `export`、`type="module"`）。项目需要支持双击 `index.html` 以 `file://` 方式运行，而 ES Module 在该方式下会被浏览器拦截。脚本通过 `<script>` 顺序加载，顶层声明的 `class` / `const` / `function` 在全局可见。
4. **一次只做一个 Issue**，只修改与该 Issue 相关的代码。不要顺手重构、重命名、格式化无关代码，否则会造成其他组员的合并冲突。
5. 不要修改 `LICENSE`。

## 模块职责（修改前先确认放在哪里）

| 文件 | 职责 | 禁止 |
| --- | --- | --- |
| `js/config.js` | 所有可调数值（`CONFIG` 对象） | 写逻辑 |
| `js/events.js` | 事件总线 `EventBus` | 写业务代码 |
| `js/game.js` | 游戏数据与规则：`SnakeGame` 类、`DIRECTIONS`、`GAME_STATUS` | 访问 DOM / Canvas |
| `js/renderer.js` | Canvas 绘制：`Renderer` 类 | 修改游戏状态 |
| `js/ui.js` | Canvas 以外的 DOM：`GameUI` 类 | 写游戏规则 |
| `js/input.js` | 按键映射：`bindKeyboard()` | 直接修改游戏数据 |
| `js/touch-input.js` | 触控映射：`bindTouch()` 滑动手势、`bindTouchPad()` 虚拟方向键 | 直接修改游戏数据 |
| `js/main.js` | 组装模块、订阅事件、主循环 | 堆积大段功能代码 |
| `css/style.css` | 全部样式；`:root` 中的 CSS 变量也是 Canvas 配色来源 | 在 JS 中硬编码颜色 |

## 关键约定

- **坐标**以格子为单位，左上角 `(0, 0)`，`x` 向右、`y` 向下。
- **蛇身** `game.snake` 是数组，下标 `0` 为蛇头。
- **食物** `game.food` 是场上唯一的普通食物，对象形如 `{ x, y, type, score, rewardPoints }`（`type` 取值见 `FOOD_TYPE`）。**分值一律取 `food.score`，跨局积分一律取 `food.rewardPoints`，不要再写 `CONFIG.scorePerFood` / `CONFIG.rewardPointsPerFood`**，否则新增食物类型时会被漏掉。高分食物是独立字段 `game.bonusFood`（没有时为 `null`），剩余存活步数在 `game.bonusFoodTicksLeft`，场上最多同时 1 个；`reset()` 会把两者一起清空。
- **状态** 只有三种：`GAME_STATUS.READY` / `RUNNING` / `OVER`。新增状态（如暂停 `PAUSED`）时，在 `GAME_STATUS` 中添加，并检查 `start()`、`update()`、`setDirection()` 的判断。
- **事件**（payload 均为 `game.getState()`）：
  - `reset`：重置完成
  - `start`：开始游戏
  - `eat`：吃到食物（分数已更新），额外字段 `foodType`（`'normal' | 'bonus' | 'speed' | 'shrink'`）、`foodScore`、`foodRewardPoints`
  - `gameover`：游戏结束，额外字段 `reason`：`'wall' | 'self' | 'win'`
  新增事件请在 `js/events.js` 顶部注释中登记。
- **配置**：`CONFIG.tickInterval` 每帧读取，修改即生效；修改 `gridCols` / `gridRows` / `cellSize` 后需调用 `game.reset()` 与 `renderer.resize()`。
- **触控**：滑动距离阈值在 `CONFIG.swipeThreshold`；键盘、滑动、虚拟方向键在 `main.js` 中共用同一个方向处理函数，因此“准备态直接开始”“禁止掉头”等规则对三种输入方式一致。
- **主题**：Canvas 颜色来自 CSS 变量 `--color-board`、`--color-grid`、`--color-snake`、`--color-snake-head`、`--color-food`、`--color-bonus-food`；修改变量后调用 `renderer.loadTheme()`。

## 预留扩展点

代码中带有 `扩展点` 注释的位置是推荐的修改入口：

- 穿墙模式 → `game.js` 的 `update()` 中越界判断处
- 障碍物 → `game.js` 的 `isOccupied()`（食物不会生成在被占用格子上），并在 `update()` 中加入碰撞判断
- 触控操作 → 新建 `js/touch-input.js`，复用 `main.js` 中的方向回调
- 设置控件（主题 / 难度 / 地图尺寸）→ `index.html` 中预留的 `<section id="settings">`

## 如何新增一个功能（推荐做法）

1. 能用事件实现的，**新建文件**（建议放在 `js/features/`），定义一个顶层函数 `setupXxx(events, ...)`（不要用 `export`），在其中订阅事件。
2. 在 `index.html` 的 `<!-- 新增功能脚本放在这里 -->` 下方加一行 `<script>`（在 `main.js` 之前）。
3. 在 `main.js` 中调用 `setupXxx(events, ...)`，只加一两行。若需要响应 `reset` 事件的初始状态，记得在 `new SnakeGame(...)` 之前调用。
4. 新的可调数值加到 `config.js`，新的颜色加到 `style.css` 的 `:root`。
5. 不得不修改核心文件时，改动尽量集中、少而小。

## 代码风格

- 2 空格缩进、单引号、语句末尾加分号、UTF-8 编码、LF 换行（见 `.editorconfig`）。
- 命名：变量和函数 `camelCase`，类 `PascalCase`，常量 `UPPER_SNAKE_CASE`；CSS 类名用小写短横线 `kebab-case`。
- 使用 `const` / `let`，不用 `var`。
- 关键逻辑写**简洁的中文注释**，说明“为什么”而不只是“做了什么”。
- 函数保持短小；避免过度抽象，不要为单一用途引入设计模式。

## 完成前自检

- [ ] 双击 `index.html` 能正常运行，浏览器控制台无报错
- [ ] 原有功能未被破坏：转向、吃食物、增长、撞墙、撞自己、计分、重新开始
- [ ] 只改动了与本 Issue 相关的文件和代码
- [ ] 新增代码有必要的中文注释，README / 本文件中需要更新的说明已更新
- [ ] 提交信息符合 [CONTRIBUTING.md](CONTRIBUTING.md) 中的规范
