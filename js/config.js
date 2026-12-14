/**
 * 游戏配置参数
 *
 * 所有可调整的数值都集中在这里，其他模块只读取、不硬编码。
 * 后续实现“难度选择”“地图尺寸切换”等功能时，修改这里的字段即可：
 *   - tickInterval 是当前难度的基础速度，重开一局时生效；
 *   - gridCols / gridRows / cellSize 修改后需调用 game.reset() 和 renderer.resize()。
 *
 * 地图尺寸预设：小 / 中 / 大。只调整列数与行数，格子边长 cellSize 保持不变；
 * 设置区的切换按钮由 js/features/map-size.js 根据这份配置自动生成，
 * 以后想增加“超大”等尺寸，只需在 MAP_SIZE_PRESETS 里补一项。
 *
 * 难度预设：低等 / 中等 / 高等 / 地狱。分别控制速度、是否穿墙、是否出现障碍物和苹果分值，
 * 切换按钮由 js/features/difficulty.js 生成，以后要新增难度只需补一项。
 */
const MAP_SIZE_PRESETS = Object.freeze({
  small: { label: '小', gridCols: 16, gridRows: 16 },
  medium: { label: '中', gridCols: 20, gridRows: 20 },
  large: { label: '大', gridCols: 28, gridRows: 28 },
});

// 低等：速度最慢、可穿墙、无障碍物；中等：撞墙即死、无障碍物；
// 高等：中等速度 + 障碍物；地狱：额外移动障碍物，并出现加速 / 缩短果实。
// 分值也按难度递增：普通苹果 10 / 15 / 20 / 30，金苹果为普通苹果的 5 倍。
const DIFFICULTY_PRESETS = Object.freeze({
  low: {
    label: '低等',
    tickInterval: 180,
    wrapWalls: true,
    obstaclesEnabled: false,
    moveObstaclesOnEat: false,
    specialFoodEnabled: false,
    scorePerFood: 10,
    bonusFoodScore: 50,
  },
  medium: {
    label: '中等',
    tickInterval: 120,
    wrapWalls: false,
    obstaclesEnabled: false,
    moveObstaclesOnEat: false,
    specialFoodEnabled: false,
    scorePerFood: 15,
    bonusFoodScore: 75,
  },
  high: {
    label: '高等',
    tickInterval: 120,
    wrapWalls: false,
    obstaclesEnabled: true,
    moveObstaclesOnEat: false,
    specialFoodEnabled: false,
    scorePerFood: 20,
    bonusFoodScore: 100,
  },
  hell: {
    label: '地狱',
    tickInterval: 120,
    wrapWalls: false,
    obstaclesEnabled: true,
    moveObstaclesOnEat: true,
    specialFoodEnabled: true,
    scorePerFood: 30,
    bonusFoodScore: 150,
  },
});

const CONFIG = {
  // 地图的列数与行数（单位：格），默认使用“中”号地图；其余尺寸见 MAP_SIZE_PRESETS
  gridCols: MAP_SIZE_PRESETS.medium.gridCols,
  gridRows: MAP_SIZE_PRESETS.medium.gridRows,

  // 每个格子的边长（单位：像素）
  cellSize: 24,

  // 当前难度（取值见 DIFFICULTY_PRESETS）；切换时会同步速度、穿墙和障碍物
  difficulty: 'medium',

  // 蛇每移动一格的时间间隔（单位：毫秒），数值越小速度越快；默认“中等”
  tickInterval: DIFFICULTY_PRESETS.medium.tickInterval,

  // 是否允许穿墙：撞到边界后从对面出现（低等难度开启）
  wrapWalls: DIFFICULTY_PRESETS.medium.wrapWalls,

  boostHoldMs: 250, // 方向键按住多久才开始加速
  boostTickInterval: 80, // 加速时的移动间隔（毫秒）

  // 蛇的初始长度与初始方向（可选值：up / down / left / right）
  initialLength: 3,
  initialDirection: 'right',

  // 吃到一个普通食物获得的分数（按当前难度从预设读取）
  scorePerFood: DIFFICULTY_PRESETS.medium.scorePerFood,

  // ---------- 高分食物（金苹果） ----------

  // 吃到金苹果一次性获得的分数（约为普通食物的 5 倍，按当前难度从预设读取）
  bonusFoodScore: DIFFICULTY_PRESETS.medium.bonusFoodScore,

  // 普通食物 / 金苹果固定增加的跨局积分；不随难度变化，避免高难度让商店经济膨胀
  rewardPointsPerFood: 10,
  rewardPointsPerBonusFood: 50,

  // 每吃够多少个普通食物，就尝试放出一个金苹果
  bonusFoodEvery: 5,

  // 达到上面条件时，金苹果真正出现的概率（0 ~ 1）
  bonusFoodChance: 0.6,

  // 金苹果的存在时长，单位是“步”而不用毫秒：
  // 这样它与游戏节奏同步，以后暂停游戏时也不会偷偷倒计时
  bonusFoodLifeTicks: 20,

  // ---------- 障碍物 ----------

  // 是否出现障碍物（高等难度开启；低等 / 中等关闭）
  obstaclesEnabled: DIFFICULTY_PRESETS.medium.obstaclesEnabled,

  // 障碍物数量（单位：格）；地图空格不足时会自动减少
  obstacleCount: 12,

  // ---------- 地狱难度 ----------

  // 每吃一个普通苹果后，是否重新随机障碍物的位置
  moveObstaclesOnEat: DIFFICULTY_PRESETS.medium.moveObstaclesOnEat,

  // 是否出现特殊果实：蓝色加速果、紫色缩短果
  specialFoodEnabled: DIFFICULTY_PRESETS.medium.specialFoodEnabled,

  // 特殊果实被吃掉后，再吃普通苹果时补充的概率（0 ~ 1）
  specialFoodChance: 0.6,

  // 每个加速果实减少的移动间隔（单位：毫秒）
  speedBoostPerFruit: 10,

  // 加速后的最小移动间隔，避免快到无法操作
  minTickInterval: 60,

  // ---------- 触控操作 ----------

  // 手指滑动多远才算一次有效转向（单位：像素）。
  // 太小会把轻点误判成滑动，太大则要划很远才有反应
  swipeThreshold: 24,

  // 排行榜最多展示并保留多少名
  leaderboardSize: 10,

  // ---------- 皮肤与奖励 ----------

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

  // ---------- 视觉反馈与动效 ----------
  effects: {
    // 食物呼吸周期（毫秒）与金苹果临近消失时的闪烁阈值（步数）
    foodPulsePeriodMs: 1400,
    bonusPulsePeriodMs: 950,
    bonusUrgentTicks: 5,
    specialPulsePeriodMs: 1100,

    // 蛇头周期性吐信参数（毫秒）
    tongueCycleMs: 2400,
    tongueDurationMs: 320,
    tongueNearDistance: 3,

    // 吃食粒子与冲击波参数
    normalParticleCount: 10,
    bonusParticleCount: 18,
    specialParticleCount: 14,
    crashParticleCount: 16,
    winConfettiCount: 36,
    shieldParticleCount: 14,
    boostTrailIntervalMs: 55,

    // 飘字持续时长（毫秒）与上浮像素
    floatTextDurationMs: 760,
    floatTextRisePx: 30,

    // 碰撞震动时长（毫秒）与最大偏移幅度（像素）
    crashShakeDurationMs: 260,
    crashShakeAmplitudePx: 5,
    shieldShakeDurationMs: 170,
    shieldShakeAmplitudePx: 2.5,
  },

  // ---------- 音效（Web Audio 合成，不使用音频文件） ----------

  sound: {
    // 主音量（0 ~ 1），所有提示音共用
    volume: 0.18,

    // 单个音符的起音时间（秒）：太慢会发闷，太短会有爆音
    attackSeconds: 0.008,

    // 相邻音符之间的间隔（秒）
    noteGapSeconds: 0.015,

    // 静音时正在响的音符淡出的时间常数（秒）：太小会听到“咔哒”，太大则关不干净
    muteFadeSeconds: 0.01,

    // 默认波形：sine 最柔和，triangle 略带电子感，square 最“8 位机”
    defaultWave: 'triangle',

    // 各提示音的音符序列：freq 是频率（Hz），seconds 是时长（秒），
    // wave 可单独覆盖默认波形。改音高 / 节奏只需要改这里，不用碰 sound.js
    tones: {
      start: [
        { freq: 440, seconds: 0.07 },
        { freq: 660, seconds: 0.1 },
      ],
      eatNormal: [
        { freq: 620, seconds: 0.07 },
      ],
      eatBonus: [
        { freq: 660, seconds: 0.07 },
        { freq: 880, seconds: 0.07 },
        { freq: 1320, seconds: 0.14 },
      ],
      eatSpeed: [
        { freq: 520, seconds: 0.05 },
        { freq: 780, seconds: 0.08 },
      ],
      eatShrink: [
        { freq: 700, seconds: 0.06 },
        { freq: 470, seconds: 0.09 },
      ],
      pause: [
        { freq: 420, seconds: 0.09 },
      ],
      resume: [
        { freq: 520, seconds: 0.09 },
      ],
      shield: [
        { freq: 880, seconds: 0.06 },
        { freq: 1175, seconds: 0.12 },
      ],
      crashWall: [
        { freq: 300, seconds: 0.14, wave: 'square' },
        { freq: 180, seconds: 0.24, wave: 'square' },
      ],
      crashSelf: [
        { freq: 260, seconds: 0.14, wave: 'square' },
        { freq: 150, seconds: 0.24, wave: 'square' },
      ],
      crashObstacle: [
        { freq: 240, seconds: 0.14, wave: 'square' },
        { freq: 140, seconds: 0.24, wave: 'square' },
      ],
      win: [
        { freq: 523, seconds: 0.1 },
        { freq: 659, seconds: 0.1 },
        { freq: 784, seconds: 0.1 },
        { freq: 1047, seconds: 0.2 },
      ],
    },
  },
};
