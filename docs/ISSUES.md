# 候选功能清单

以下功能**故意没有在初始版本中实现**，供小组成员认领。组长可将每一项复制为一个 Gitee Issue。

难度：⭐ 入门 · ⭐⭐ 中等 · ⭐⭐⭐ 较难

| # | 功能 | 难度 | 主要涉及文件 | 实现提示 |
| --- | --- | --- | --- | --- |
| 1 | 暂停 / 继续 | ⭐ | `game.js`、`main.js`、`input.js` | 在 `GAME_STATUS` 中新增 `PAUSED`；按 `P` 或 `Esc` 切换；暂停时显示遮罩层 |
| 2 | 最高分记录 | ⭐ | 新建 `js/features/best-score.js`、`index.html` | 订阅 `gameover` 事件，用 `localStorage` 保存，在得分旁显示 |
| 3 | 难度选择 | ⭐ | `config.js`、`index.html`（`#settings`） | 简单 / 普通 / 困难对应不同的 `CONFIG.tickInterval` |
| 4 | 多主题（如深色模式） | ⭐⭐ | `style.css`、新建 `js/features/theme.js` | 新增一组 CSS 变量（如 `[data-theme="dark"]`），切换后调用 `renderer.loadTheme()` |
| 5 | 地图尺寸切换 | ⭐⭐ | `config.js`、`index.html` | 修改 `gridCols` / `gridRows` 后调用 `game.reset()` 和 `renderer.resize()` |
| 6 | 穿墙模式 | ⭐⭐ | `config.js`、`game.js` | 新增 `CONFIG.wrapWalls`；在 `update()` 的扩展点对坐标取模 |
| 7 | 游戏音效 | ⭐⭐ | 新建 `js/features/sound.js` | 用 Web Audio API 合成短音（不得使用音频文件）；订阅 `eat`、`gameover` |
| 8 | 移动端触控 / 滑动操作 | ⭐⭐ | 新建 `js/touch-input.js`、`main.js` | 监听 `touchstart` / `touchend` 计算滑动方向，复用方向回调 |
| 9 | 障碍物 | ⭐⭐⭐ | `game.js`、`renderer.js`、`style.css` | 在 `isOccupied()` 中计入障碍物；`update()` 中增加碰撞判断；新增颜色变量 |
| 10 | 特殊食物 | ⭐⭐⭐ | `game.js`、`renderer.js`、`config.js` | 食物对象增加 `type` 字段，不同类型分值或效果不同，限时消失 |
| 11 | 本地排行榜 | ⭐⭐⭐ | 新建 `js/features/leaderboard.js`、`index.html` | `localStorage` 保存前 N 名成绩，结束后输入昵称 |
| 12 | 蛇头细节 / 动画效果 | ⭐⭐ | `renderer.js` | 根据 `state.direction` 给蛇头画眼睛，或给食物加呼吸动画 |

## 建议

- 八名成员每人至少认领一项，⭐ 难度适合作为第一次提交练手。
- 存在依赖的功能注意顺序：例如 #3、#5 都会在 `#settings` 区域放置控件，后合并者需同步 `main` 并解决冲突。
- 同时修改 `game.js` 的 Issue（#1、#6、#9、#10）建议错开开发或提前在 Issue 中沟通。
