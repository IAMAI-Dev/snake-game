/**
 * 游戏配置参数
 *
 * 所有可调整的数值都集中在这里，其他模块只读取、不硬编码。
 * 后续实现“难度选择”“地图尺寸切换”等功能时，修改这里的字段即可：
 *   - tickInterval 每帧都会被重新读取，修改后立即生效；
 *   - gridCols / gridRows / cellSize 修改后需调用 game.reset() 和 renderer.resize()。
 */
const CONFIG = {
  // 地图的列数与行数（单位：格）
  gridCols: 20,
  gridRows: 20,

  // 每个格子的边长（单位：像素）
  cellSize: 24,

  // 蛇每移动一格的时间间隔（单位：毫秒），数值越小速度越快
  tickInterval: 120,

  // 蛇的初始长度与初始方向（可选值：up / down / left / right）
  initialLength: 3,
  initialDirection: 'right',

  // 吃到一个食物获得的分数
  scorePerFood: 10,

  // ---------- 高分食物（金苹果） ----------

  // 吃到金苹果一次性获得的分数（约为普通食物的 5 倍）
  bonusFoodScore: 50,

  // 每吃够多少个普通食物，就尝试放出一个金苹果
  bonusFoodEvery: 5,

  // 达到上面条件时，金苹果真正出现的概率（0 ~ 1）
  bonusFoodChance: 0.6,

  // 金苹果的存在时长，单位是“步”而不用毫秒：
  // 这样它与游戏节奏同步，以后暂停游戏时也不会偷偷倒计时
  bonusFoodLifeTicks: 20,

  // 皮肤预览中每个格子的边长（单位：像素）
  skinPreviewCellSize: 16,

  rewards: [
    { id: 'amber', type: 'skin', name: '琥珀', cost: 100 },
    { id: 'ice', type: 'skin', name: '冰晶', cost: 200 },
    { id: 'diamond-apple', type: 'diamondApple', name: '钻石苹果', cost: 50 },
    { id: 'starlight', type: 'wallpaper', name: '星夜', cost: 150 },
  ],

  // 钻石苹果消耗提示的显示时长（单位：毫秒）
  wallProtectionNoticeDuration: 4500,
};
