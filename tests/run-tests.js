/**
 * 零依赖核心逻辑自动化测试套件
 *
 * 仅使用 Node.js 内置模块，无需 package.json 或任何 npm 依赖。
 * 在独立 vm 上下文中按 index.html 的 <script> 顺序加载业务脚本，
 * 真实还原全局脚本环境，同时对项目硬性工程规范执行静态校验。
 *
 * 运行方式（在项目根目录执行）：
 *   node tests/run-tests.js
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT_DIR = path.resolve(__dirname, '..');

/**
 * 创建隔离的全局脚本运行时环境
 * @param {object} [options]
 * @param {string[]} [options.scripts] 需要按顺序加载的脚本路径（相对项目根目录）
 * @param {Function} [options.random] 可选确定性随机数发生器，避免测试偶发波动
 * @param {object} [options.globals] 追加到沙箱里的全局对象，可覆盖默认的 window / document 等桩对象
 */
function createRuntime(options = {}) {
  const {
    scripts = ['js/config.js', 'js/events.js', 'js/game.js'],
    random = null,
    globals = {},
  } = options;

  const customMath = random
    ? Object.create(Math, { random: { value: random } })
    : Math;

  const sandbox = {
    console,
    Math: customMath,
    Date,
    AbortController,
    performance: { now: () => 0 },
    window: {
      matchMedia: () => ({
        matches: false,
        addEventListener() {},
      }),
    },
    document: {
      getElementById: () => null,
    },
    ...globals,
  };

  vm.createContext(sandbox);
  for (const relativePath of scripts) {
    const absolutePath = path.join(ROOT_DIR, relativePath);
    const code = fs.readFileSync(absolutePath, 'utf8');
    vm.runInContext(code, sandbox, { filename: relativePath });
  }

  // 按实际加载的脚本导出顶层声明，未加载的模块不导出，避免引用不存在的名字
  const exportNames = [];
  if (scripts.includes('js/config.js')) exportNames.push('MAP_SIZE_PRESETS', 'DIFFICULTY_PRESETS', 'CONFIG');
  if (scripts.includes('js/events.js')) exportNames.push('EventBus');
  if (scripts.includes('js/game.js')) {
    exportNames.push(
      'DIRECTIONS', 'OPPOSITE_DIRECTIONS', 'GAME_STATUS', 'FOOD_TYPE',
      'MAX_DIRECTION_QUEUE', 'OBSTACLE_SAFE_AHEAD', 'SnakeGame',
    );
  }
  if (scripts.includes('js/features/effects.js')) exportNames.push('createEffects');
  if (scripts.includes('js/features/sound.js')) exportNames.push('setupSound');

  return vm.runInContext(`({ ${exportNames.join(', ')} })`, sandbox);
}

/** 构造浅拷贝的配置对象，避免单测修改配置影响其他用例 */
function makeConfig(runtime, overrides = {}) {
  return {
    ...runtime.CONFIG,
    effects: { ...runtime.CONFIG.effects },
    ...overrides,
  };
}

/** 将 vm 沙箱内的纯数据对象转为宿主原型，便于 strict deepEqual 比较 */
function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

/** 递归收集目录下所有指定后缀的文件 */
function collectFiles(dirPath, extension) {
  const results = [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, extension));
    } else if (entry.name.endsWith(extension)) {
      results.push(fullPath);
    }
  }
  return results;
}

// ============================================================================
// 极简测试注册器（支持同步与异步用例、按分组输出报告）
// ============================================================================

const suites = [];
let currentSuite = null;

function describe(name, defineTests) {
  const suite = { name, tests: [] };
  suites.push(suite);
  currentSuite = suite;
  defineTests();
  currentSuite = null;
}

function test(name, fn) {
  currentSuite.tests.push({ name, fn });
}

// ============================================================================
// 1. EventBus 事件总线
// ============================================================================

describe('EventBus 事件总线', () => {
  test('支持多订阅者按注册顺序接收 payload', () => {
    const { EventBus } = createRuntime({ scripts: ['js/config.js', 'js/events.js', 'js/game.js'] });
    const bus = new EventBus();
    const received = [];

    bus.on('eat', (payload) => received.push(`A:${payload.score}`));
    bus.on('eat', (payload) => received.push(`B:${payload.score}`));
    bus.emit('eat', { score: 20 });

    assert.deepEqual(received, ['A:20', 'B:20']);
  });

  test('通过返回函数或 off() 取消订阅后不再收到通知', () => {
    const { EventBus } = createRuntime();
    const bus = new EventBus();
    let countA = 0;
    let countB = 0;

    const unsubscribeA = bus.on('start', () => { countA += 1; });
    const handlerB = () => { countB += 1; };
    bus.on('start', handlerB);

    bus.emit('start');
    unsubscribeA();
    bus.off('start', handlerB);
    bus.emit('start');

    assert.equal(countA, 1);
    assert.equal(countB, 1);
  });

  test('触发无订阅者的事件不会抛出异常', () => {
    const { EventBus } = createRuntime();
    const bus = new EventBus();
    assert.doesNotThrow(() => bus.emit('unknown-event', { ok: true }));
    assert.doesNotThrow(() => bus.off('unknown-event', () => {}));
  });
});

// ============================================================================
// 2. 游戏状态流转与基础移动
// ============================================================================

describe('游戏状态流转与基础移动', () => {
  test('初始化处于 READY 状态、蛇居中排布并触发一次 reset 事件', () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    const resetStates = [];
    events.on('reset', (state) => resetStates.push(state));

    const config = makeConfig(rt);
    const game = new rt.SnakeGame(config, events);
    const state = game.getState();

    assert.equal(resetStates.length, 1);
    assert.equal(state.status, rt.GAME_STATUS.READY);
    assert.equal(state.score, 0);
    assert.equal(state.direction, config.initialDirection);
    assert.equal(state.snake.length, config.initialLength);
    assert.deepEqual(plain(state.snake[0]), { x: 10, y: 10 });
    assert.deepEqual(plain(state.snake[1]), { x: 9, y: 10 });
    assert.deepEqual(plain(state.snake[2]), { x: 8, y: 10 });
    assert.ok(state.food !== null);
  });

  test('READY / PAUSED / OVER 状态下 update() 不推进蛇身', () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    const game = new rt.SnakeGame(makeConfig(rt), events);

    const initialHead = plain(game.snake[0]);
    game.update();
    assert.deepEqual(plain(game.snake[0]), initialHead);

    game.start();
    game.pause();
    assert.equal(game.status, rt.GAME_STATUS.PAUSED);
    game.update();
    assert.deepEqual(plain(game.snake[0]), initialHead);

    game.endGame('wall');
    assert.equal(game.status, rt.GAME_STATUS.OVER);
    game.update();
    assert.deepEqual(plain(game.snake[0]), initialHead);
  });

  test('支持 start -> pause -> resume -> gameover -> start 自动重置全流程', () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    const log = [];
    for (const name of ['reset', 'start', 'pause', 'resume', 'gameover']) {
      events.on(name, () => log.push(name));
    }

    const game = new rt.SnakeGame(makeConfig(rt), events);
    game.start();
    game.pause();
    game.pause(); // 重复暂停应无副作用
    game.resume();
    game.resume(); // 重复继续应无副作用
    game.endGame('wall');
    game.start(); // 结束后重新开始应先 reset 再 start

    assert.equal(game.status, rt.GAME_STATUS.RUNNING);
    assert.deepEqual(log, ['reset', 'start', 'pause', 'resume', 'gameover', 'reset', 'start']);
  });

  test('运行中每调用一次 update() 蛇头按方向前进一步且不吃食物时长度不变', () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    const game = new rt.SnakeGame(makeConfig(rt), events);
    // 把食物移到远离路径的角落，避免偶发吃食影响长度断言
    game.food = { x: 0, y: 0, type: rt.FOOD_TYPE.NORMAL, score: 10 };

    game.start();
    game.update();

    assert.deepEqual(plain(game.snake), [
      { x: 11, y: 10 },
      { x: 10, y: 10 },
      { x: 9, y: 10 },
    ]);
  });
});

// ============================================================================
// 3. 方向输入与防掉头缓冲队列
// ============================================================================

describe('方向输入与防掉头缓冲', () => {
  test('禁止 180 度直接掉头，且忽略同方向、非法方向与非运行态输入', () => {
    const rt = createRuntime();
    const game = new rt.SnakeGame(makeConfig(rt), new rt.EventBus());

    // READY 状态输入应忽略
    game.setDirection('up');
    assert.equal(game.directionQueue.length, 0);

    game.start();
    game.setDirection('left'); // 向右时直接向左应被拒绝
    game.setDirection('right'); // 与当前方向相同应被拒绝
    game.setDirection('diagonal'); // 非法方向应被拒绝
    assert.equal(game.directionQueue.length, 0);
  });

  test('单步内连续输入两个垂直方向可顺序生效，且不会绕过防掉头规则', () => {
    const rt = createRuntime();
    const game = new rt.SnakeGame(makeConfig(rt), new rt.EventBus());
    game.food = { x: 0, y: 0, type: rt.FOOD_TYPE.NORMAL, score: 10 };
    game.start();

    // 当前向右：快速连按 上 -> 左，合法；再按 下 超出队列上限应丢弃
    game.setDirection('up');
    game.setDirection('left');
    game.setDirection('down');

    assert.equal(game.directionQueue.length, rt.MAX_DIRECTION_QUEUE);
    assert.deepEqual(plain(game.directionQueue), ['up', 'left']);

    game.update();
    assert.equal(game.direction, 'up');
    assert.deepEqual(plain(game.snake[0]), { x: 10, y: 9 });

    game.update();
    assert.equal(game.direction, 'left');
    assert.deepEqual(plain(game.snake[0]), { x: 9, y: 9 });
    assert.equal(game.status, rt.GAME_STATUS.RUNNING);
  });
});

// ============================================================================
// 4. 食物、金苹果与地狱特殊果实
// ============================================================================

describe('食物、金苹果与特殊果实', () => {
  test('吃普通食物按 food.score 计分、增长 1 节并透传 eat 事件字段', () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    const eatPayloads = [];
    events.on('eat', (payload) => eatPayloads.push(payload));

    const game = new rt.SnakeGame(makeConfig(rt), events);
    // 故意设置自定义分值 25，验证计分读取 food.score 而非写死 scorePerFood
    game.food = { x: 11, y: 10, type: rt.FOOD_TYPE.NORMAL, score: 25 };
    game.start();
    game.update();

    assert.equal(game.score, 25);
    assert.equal(game.snake.length, 4);
    assert.equal(eatPayloads.length, 1);
    assert.equal(eatPayloads[0].foodType, rt.FOOD_TYPE.NORMAL);
    assert.equal(eatPayloads[0].foodScore, 25);
    assert.ok(game.food !== null);
  });

  test('吃满指定数量普通食物触发金苹果，金苹果按步倒计时消失且暂停不扣步', () => {
    // 确定性随机数始终返回 0，确保 bonusFoodChance 必然命中
    const rt = createRuntime({ random: () => 0 });
    const events = new rt.EventBus();
    const config = makeConfig(rt, {
      bonusFoodEvery: 2,
      bonusFoodChance: 0.6,
      bonusFoodLifeTicks: 3,
    });
    const game = new rt.SnakeGame(config, events);
    game.start();

    // 连续吃 2 个普通食物，第 2 个吃完应生成金苹果
    game.food = { x: 11, y: 10, type: rt.FOOD_TYPE.NORMAL, score: 10 };
    game.update();
    assert.equal(game.bonusFood, null);

    game.food = { x: 12, y: 10, type: rt.FOOD_TYPE.NORMAL, score: 10 };
    game.update();
    assert.ok(game.bonusFood !== null);
    assert.equal(game.bonusFoodTicksLeft, 3);

    // 暂停期间 update 不扣减金苹果剩余步数
    game.pause();
    game.update();
    assert.equal(game.bonusFoodTicksLeft, 3);

    // 恢复运行后走 3 步，金苹果归零消失（把食物与金苹果移出前路）
    game.resume();
    game.food = { x: 0, y: 0, type: rt.FOOD_TYPE.NORMAL, score: 10 };
    game.bonusFood = { x: 0, y: 1, type: rt.FOOD_TYPE.BONUS, score: 50 };
    game.update();
    assert.equal(game.bonusFoodTicksLeft, 2);
    game.update();
    assert.equal(game.bonusFoodTicksLeft, 1);
    game.update();
    assert.equal(game.bonusFood, null);
    assert.equal(game.bonusFoodTicksLeft, 0);
  });

  test('吃到金苹果获得高分、增长 1 节并清空金苹果', () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    let lastEat = null;
    events.on('eat', (payload) => { lastEat = payload; });

    const game = new rt.SnakeGame(makeConfig(rt), events);
    game.food = { x: 0, y: 0, type: rt.FOOD_TYPE.NORMAL, score: 10 };
    game.bonusFood = { x: 11, y: 10, type: rt.FOOD_TYPE.BONUS, score: 50 };
    game.bonusFoodTicksLeft = 10;

    game.start();
    game.update();

    assert.equal(game.score, 50);
    assert.equal(game.snake.length, 4);
    assert.equal(game.bonusFood, null);
    assert.equal(game.bonusFoodTicksLeft, 0);
    assert.equal(lastEat.foodType, rt.FOOD_TYPE.BONUS);
    assert.equal(lastEat.foodScore, 50);
  });

  test('吃掉地图上最后一个空格的食物时触发胜利（reason: win）', () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    let reason = null;
    events.on('gameover', (state) => { reason = state.reason; });

    const config = makeConfig(rt, { gridCols: 4, gridRows: 1, initialLength: 3 });
    const game = new rt.SnakeGame(config, events);
    game.snake = [{ x: 2, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }];
    game.direction = 'right';
    game.food = { x: 3, y: 0, type: rt.FOOD_TYPE.NORMAL, score: 10 };

    game.start();
    game.update();

    assert.equal(game.status, rt.GAME_STATUS.OVER);
    assert.equal(reason, 'win');
    assert.equal(game.snake.length, 4);
  });

  test('地狱模式速度果实加快移动间隔且不低于 minTickInterval，不增加蛇长', () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    const config = makeConfig(rt, {
      ...rt.DIFFICULTY_PRESETS.hell,
      tickInterval: 70,
      speedBoostPerFruit: 20,
      minTickInterval: 60,
    });
    const game = new rt.SnakeGame(config, events);
    game.obstacles = [];
    game.food = { x: 0, y: 0, type: rt.FOOD_TYPE.NORMAL, score: 10 };
    game.specialFood = { x: 11, y: 10, type: rt.FOOD_TYPE.SPEED, score: 0 };

    const lengthBefore = game.snake.length;
    game.start();
    game.update();

    assert.equal(game.snake.length, lengthBefore);
    assert.equal(game.getTickInterval(), 60);
    assert.equal(game.specialFood, null);
  });

  test('地狱模式缩短果实减少 1 节蛇身，且长度为 1 时不会减为空数组', () => {
    const rt = createRuntime();
    const config = makeConfig(rt, { ...rt.DIFFICULTY_PRESETS.hell });
    const game = new rt.SnakeGame(config, new rt.EventBus());
    game.obstacles = [];
    game.food = { x: 0, y: 0, type: rt.FOOD_TYPE.NORMAL, score: 10 };
    game.specialFood = { x: 11, y: 10, type: rt.FOOD_TYPE.SHRINK, score: 0 };

    game.start();
    game.update();
    assert.equal(game.snake.length, 2);

    // 长度已经为 1 时再吃缩短果实，保持长度至少为 1
    game.snake = [{ x: 11, y: 10 }];
    game.specialFood = { x: 12, y: 10, type: rt.FOOD_TYPE.SHRINK, score: 0 };
    game.update();
    assert.equal(game.snake.length, 1);
  });

  test('地狱模式吃普通食物后重排障碍物，且新障碍物不与蛇身或食物重叠', () => {
    const rt = createRuntime();
    const config = makeConfig(rt, { ...rt.DIFFICULTY_PRESETS.hell, obstacleCount: 15 });
    const game = new rt.SnakeGame(config, new rt.EventBus());
    game.obstacles = [{ x: 0, y: 0 }];
    game.food = { x: 11, y: 10, type: rt.FOOD_TYPE.NORMAL, score: 10 };

    game.start();
    game.update();

    assert.ok(game.obstacles.length > 0);
    const obstacleKeys = new Set(game.obstacles.map((o) => `${o.x},${o.y}`));
    for (const seg of game.snake) {
      assert.equal(obstacleKeys.has(`${seg.x},${seg.y}`), false);
    }
    if (game.food) {
      assert.equal(obstacleKeys.has(`${game.food.x},${game.food.y}`), false);
    }
  });
});

// ============================================================================
// 5. 难度计分与奖励积分
// ============================================================================

describe('难度计分与奖励积分', () => {
  test('四档难度预设分值递增，默认配置使用中等难度分值', () => {
    const rt = createRuntime();
    const difficulties = ['low', 'medium', 'high', 'hell'];

    assert.deepEqual(
      difficulties.map((key) => rt.DIFFICULTY_PRESETS[key].scorePerFood),
      [10, 15, 20, 30],
    );
    assert.deepEqual(
      difficulties.map((key) => rt.DIFFICULTY_PRESETS[key].bonusFoodScore),
      [50, 75, 100, 150],
    );
    assert.equal(rt.CONFIG.scorePerFood, rt.DIFFICULTY_PRESETS.medium.scorePerFood);
    assert.equal(rt.CONFIG.bonusFoodScore, rt.DIFFICULTY_PRESETS.medium.bonusFoodScore);
    assert.equal(rt.CONFIG.rewardPointsPerFood, 10);
    assert.equal(rt.CONFIG.rewardPointsPerBonusFood, 50);
  });

  test('生成食物时按当前配置写入分值与固定奖励积分', () => {
    const rt = createRuntime();
    const config = makeConfig(rt, {
      scorePerFood: 30,
      bonusFoodScore: 150,
      rewardPointsPerFood: 10,
      rewardPointsPerBonusFood: 50,
    });
    const game = new rt.SnakeGame(config, new rt.EventBus());

    const food = game.spawnFood();
    assert.ok(food !== null);
    assert.equal(food.score, 30);
    assert.equal(food.rewardPoints, 10);

    const bonus = game.spawnBonusFood();
    assert.ok(bonus !== null);
    assert.equal(bonus.score, 150);
    assert.equal(bonus.rewardPoints, 50);

    const special = game.spawnSpecialFood();
    assert.ok(special !== null);
    assert.equal(special.score, 0);
    assert.equal(special.rewardPoints, 0);
  });

  test('吃普通食物与金苹果时透传固定奖励积分，特殊果实为 0', () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    const eatPayloads = [];
    events.on('eat', (payload) => eatPayloads.push(payload));

    const game = new rt.SnakeGame(makeConfig(rt), events);
    game.food = {
      x: 11,
      y: 10,
      type: rt.FOOD_TYPE.NORMAL,
      score: 15,
      rewardPoints: 10,
    };
    game.start();
    game.update();

    assert.equal(game.score, 15);
    assert.equal(eatPayloads[0].foodRewardPoints, 10);

    // 下一步吃到金苹果，分数按金苹果分值累加，奖励积分仍固定为 50
    game.food = { x: 0, y: 0, type: rt.FOOD_TYPE.NORMAL, score: 15, rewardPoints: 10 };
    game.bonusFood = { x: 12, y: 10, type: rt.FOOD_TYPE.BONUS, score: 75, rewardPoints: 50 };
    game.bonusFoodTicksLeft = 10;
    game.update();

    assert.equal(game.score, 90);
    assert.equal(eatPayloads[1].foodRewardPoints, 50);

    // 特殊果实不加分、不加积分
    game.food = { x: 0, y: 0, type: rt.FOOD_TYPE.NORMAL, score: 15, rewardPoints: 10 };
    game.specialFood = { x: 13, y: 10, type: rt.FOOD_TYPE.SPEED, score: 0, rewardPoints: 0 };
    game.update();

    assert.equal(eatPayloads[2].foodRewardPoints, 0);
  });
});

// ============================================================================
// 6. 碰撞检测、穿墙模式与钻石苹果保护
// ============================================================================

describe('碰撞检测、穿墙与钻石苹果保护', () => {
  test('中等难度撞墙触发 wall 失败，低等穿墙难度映射到对侧继续运行', () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    let reason = null;
    events.on('gameover', (state) => { reason = state.reason; });

    // 中等难度撞右墙
    const mediumGame = new rt.SnakeGame(makeConfig(rt, { wrapWalls: false }), events);
    mediumGame.snake = [{ x: 19, y: 5 }, { x: 18, y: 5 }, { x: 17, y: 5 }];
    mediumGame.direction = 'right';
    mediumGame.start();
    mediumGame.update();
    assert.equal(mediumGame.status, rt.GAME_STATUS.OVER);
    assert.equal(reason, 'wall');

    // 低等难度允许穿墙：从最右越界穿到 x=0
    const wrapGame = new rt.SnakeGame(makeConfig(rt, { wrapWalls: true }), new rt.EventBus());
    wrapGame.food = { x: 5, y: 5, type: rt.FOOD_TYPE.NORMAL, score: 10 };
    wrapGame.snake = [{ x: 19, y: 5 }, { x: 18, y: 5 }, { x: 17, y: 5 }];
    wrapGame.direction = 'right';
    wrapGame.start();
    wrapGame.update();
    assert.equal(wrapGame.status, rt.GAME_STATUS.RUNNING);
    assert.deepEqual(plain(wrapGame.snake[0]), { x: 0, y: 5 });
  });

  test('撞自身判 self 失败，但不增长时进入当前蛇尾格是合法的', () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    let reason = null;
    events.on('gameover', (state) => { reason = state.reason; });

    const game = new rt.SnakeGame(makeConfig(rt), events);
    game.food = { x: 0, y: 0, type: rt.FOOD_TYPE.NORMAL, score: 10 };
    // 2x2 闭环蛇身：蛇头在 (5,5) 向下进入当前蛇尾 (5,6)，不增长时合法
    game.snake = [
      { x: 5, y: 5 },
      { x: 6, y: 5 },
      { x: 6, y: 6 },
      { x: 5, y: 6 },
    ];
    game.direction = 'down';
    game.start();
    game.update();
    assert.equal(game.status, rt.GAME_STATUS.RUNNING);
    assert.deepEqual(plain(game.snake[0]), { x: 5, y: 6 });

    // 蛇头撞向非蛇尾身体格应判 self 失败
    game.snake = [
      { x: 5, y: 5 },
      { x: 6, y: 5 },
      { x: 6, y: 6 },
      { x: 5, y: 6 },
      { x: 4, y: 6 },
    ];
    game.direction = 'down';
    game.update();
    assert.equal(game.status, rt.GAME_STATUS.OVER);
    assert.equal(reason, 'self');
  });

  test('撞障碍物触发 obstacle 失败', () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    let reason = null;
    events.on('gameover', (state) => { reason = state.reason; });

    const game = new rt.SnakeGame(makeConfig(rt, { obstaclesEnabled: true }), events);
    game.obstacles = [{ x: 11, y: 10 }];
    game.food = { x: 0, y: 0, type: rt.FOOD_TYPE.NORMAL, score: 10 };
    game.start();
    game.update();

    assert.equal(game.status, rt.GAME_STATUS.OVER);
    assert.equal(reason, 'obstacle');
  });

  test('持有钻石苹果且出口安全时成功穿墙并触发 wall-protected 事件', async () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    const shieldEvents = [];
    events.on('wall-protected', (payload) => shieldEvents.push(payload));

    const game = new rt.SnakeGame(makeConfig(rt, { wrapWalls: false }), events, {
      consumeWallProtection: async () => true,
    });
    game.food = { x: 5, y: 5, type: rt.FOOD_TYPE.NORMAL, score: 10 };
    game.snake = [{ x: 19, y: 4 }, { x: 18, y: 4 }, { x: 17, y: 4 }];
    game.direction = 'right';
    game.start();

    await game.update();

    assert.equal(game.status, rt.GAME_STATUS.RUNNING);
    assert.deepEqual(plain(game.snake[0]), { x: 0, y: 4 });
    assert.equal(shieldEvents.length, 1);
    assert.deepEqual(plain(shieldEvents[0].cell), { x: 0, y: 4 });
  });

  test('持有钻石苹果但穿墙出口有障碍物时判 obstacle 失败且不误触发 wall-protected', async () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    let wallProtectedCount = 0;
    let reason = null;
    events.on('wall-protected', () => { wallProtectedCount += 1; });
    events.on('gameover', (state) => { reason = state.reason; });

    const game = new rt.SnakeGame(makeConfig(rt, { wrapWalls: false, obstaclesEnabled: true }), events, {
      consumeWallProtection: async () => true,
    });
    game.obstacles = [{ x: 0, y: 4 }];
    game.snake = [{ x: 19, y: 4 }, { x: 18, y: 4 }, { x: 17, y: 4 }];
    game.direction = 'right';
    game.start();

    await game.update();

    assert.equal(game.status, rt.GAME_STATUS.OVER);
    assert.equal(reason, 'obstacle');
    assert.equal(wallProtectedCount, 0);
  });

  test('钻石苹果库存为 0 或异常时按普通撞墙结束，且重置会取消进行中的异步校验', async () => {
    const rt = createRuntime();
    const events = new rt.EventBus();
    let reason = null;
    events.on('gameover', (state) => { reason = state.reason; });

    // 库存不足返回 false
    const gameNoStock = new rt.SnakeGame(makeConfig(rt), events, {
      consumeWallProtection: async () => false,
    });
    gameNoStock.snake = [{ x: 19, y: 4 }, { x: 18, y: 4 }, { x: 17, y: 4 }];
    gameNoStock.direction = 'right';
    gameNoStock.start();
    await gameNoStock.update();
    assert.equal(gameNoStock.status, rt.GAME_STATUS.OVER);
    assert.equal(reason, 'wall');

    // 异步确认期间 reset()，应中止旧回调不污染新局
    let resolvePending;
    let aborted = false;
    const gameAbort = new rt.SnakeGame(makeConfig(rt), new rt.EventBus(), {
      consumeWallProtection: (signal) => new Promise((resolve) => {
        signal.addEventListener('abort', () => { aborted = true; });
        resolvePending = resolve;
      }),
    });
    gameAbort.snake = [{ x: 19, y: 4 }, { x: 18, y: 4 }, { x: 17, y: 4 }];
    gameAbort.direction = 'right';
    gameAbort.start();

    const pendingTask = gameAbort.update();
    gameAbort.reset();
    resolvePending(true);
    await pendingTask;

    assert.equal(aborted, true);
    assert.equal(gameAbort.status, rt.GAME_STATUS.READY);
    assert.deepEqual(plain(gameAbort.snake[0]), { x: 10, y: 10 });
  });
});

// ============================================================================
// 7. 生成合法性与动效边界回归
// ============================================================================

describe('生成合法性与动效边界回归', () => {
  test('三种地图尺寸下障碍物与食物均不重叠且避开蛇头前方安全区', () => {
    const rt = createRuntime();

    for (const preset of Object.values(rt.MAP_SIZE_PRESETS)) {
      const config = makeConfig(rt, {
        gridCols: preset.gridCols,
        gridRows: preset.gridRows,
        obstaclesEnabled: true,
        obstacleCount: 20,
      });

      for (let round = 0; round < 10; round++) {
        const game = new rt.SnakeGame(config, new rt.EventBus());
        const head = game.snake[0];
        const step = rt.DIRECTIONS[game.direction];

        const obstacleKeys = new Set(game.obstacles.map((o) => `${o.x},${o.y}`));
        // 障碍物内部不应重复
        assert.equal(obstacleKeys.size, game.obstacles.length);

        // 障碍物不与蛇身重叠
        for (const seg of game.snake) {
          assert.equal(obstacleKeys.has(`${seg.x},${seg.y}`), false);
        }

        // 障碍物不占用蛇头正前方安全通道
        for (let i = 1; i <= rt.OBSTACLE_SAFE_AHEAD; i++) {
          const safeKey = `${head.x + step.x * i},${head.y + step.y * i}`;
          assert.equal(obstacleKeys.has(safeKey), false);
        }

        // 食物不与蛇身或障碍物重叠
        assert.ok(game.food !== null);
        const foodKey = `${game.food.x},${game.food.y}`;
        assert.equal(obstacleKeys.has(foodKey), false);
        assert.equal(game.snake.some((s) => `${s.x},${s.y}` === foodKey), false);
      }
    }
  });

  test('地图没有空格子时 pickFreeCell() 安全返回 null', () => {
    const rt = createRuntime();
    const config = makeConfig(rt, { gridCols: 2, gridRows: 1, initialLength: 2 });
    const game = new rt.SnakeGame(config, new rt.EventBus());
    game.snake = [{ x: 1, y: 0 }, { x: 0, y: 0 }];
    game.food = null;
    assert.equal(game.pickFreeCell(), null);
  });

  test('视觉特效模块在首行吃食时飘字不被顶边裁切，且 reset 自动清空残留', () => {
    const rt = createRuntime({
      scripts: ['js/config.js', 'js/events.js', 'js/game.js', 'js/features/effects.js'],
    });
    const events = new rt.EventBus();
    const config = makeConfig(rt);
    const effects = rt.createEffects(events, config);

    for (const [foodType, foodScore] of [
      [rt.FOOD_TYPE.NORMAL, 10],
      [rt.FOOD_TYPE.BONUS, 50],
    ]) {
      events.emit('reset', { score: 0 });
      events.emit('eat', { snake: [{ x: 4, y: 0 }], foodType, foodScore });

      for (let frame = 0; frame < 12; frame++) {
        effects.update(frame === 0 ? 0 : 60);
        const drawnTexts = [];
        let transform = { x: 0, y: 0, sx: 1, sy: 1 };
        const stack = [];
        const mockCtx = {
          save() { stack.push({ ...transform }); },
          restore() { transform = stack.pop() || transform; },
          translate(x, y) { transform.x += x; transform.y += y; },
          scale(sx, sy) { transform.sx *= sx; transform.sy *= sy; },
          rotate() {},
          beginPath() {},
          arc() {},
          moveTo() {},
          lineTo() {},
          closePath() {},
          stroke() {},
          fill() {},
          strokeText(text) { drawnTexts.push({ text, ...transform, font: this.font }); },
          fillText() {},
        };
        effects.draw(mockCtx, { food: '#f00', bonusFood: '#fa0', board: '#fff' });

        for (const item of drawnTexts) {
          const size = parseInt(item.font.match(/(\d+)px/)[1], 10);
          const topEdge = item.y - (size * 0.55 * item.sy + 2);
          assert.ok(topEdge >= 1, `飘字 "${item.text}" 顶部超出画布：topEdge=${topEdge}`);
        }
      }
    }

    // 触发重置后所有进行中飘字和粒子应被清空
    events.emit('eat', { snake: [{ x: 5, y: 5 }], foodType: rt.FOOD_TYPE.NORMAL, foodScore: 10 });
    events.emit('reset', { score: 0 });
    let drawCalled = false;
    effects.draw({
      save() { drawCalled = true; },
      restore() {},
    }, { food: '#f00', board: '#fff' });
    assert.equal(drawCalled, false);
  });
});

// ============================================================================
// 8. 项目架构与 AGENTS.md 硬性规范静态检查
// ============================================================================

describe('项目架构与硬性规范静态检查', () => {
  test('所有业务 JS 文件语法有效且不使用 ES Module（import/export）或 var', () => {
    const jsFiles = collectFiles(path.join(ROOT_DIR, 'js'), '.js');
    assert.ok(jsFiles.length >= 6, '应检测到项目中的核心 JS 脚本');

    for (const filePath of jsFiles) {
      const rel = path.relative(ROOT_DIR, filePath);
      const code = fs.readFileSync(filePath, 'utf8');

      // 语法检查：使用 vm.Script 解析，不执行
      assert.doesNotThrow(() => new vm.Script(code, { filename: rel }), `${rel} 存在语法错误`);
      // 硬性约束：禁用 ES Module（保证 file:// 直接打开运行）
      assert.equal(/^\s*(import|export)\s/m.test(code), false, `${rel} 不得使用 import/export`);
      // 代码规范：禁用 var
      assert.equal(/^\s*var\s+/m.test(code), false, `${rel} 不得使用 var 声明`);
    }
  });

  test('index.html 无外部 CDN、无 type="module"，且引用脚本真实存在并以 main.js 结尾', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');

    assert.equal(/type\s*=\s*["']module["']/i.test(html), false, 'index.html 不得使用 type="module"');
    assert.equal(/<(script|link)[^>]+(src|href)\s*=\s*["']https?:\/\//i.test(html), false, 'index.html 不得引入外部 CDN 资源');

    const scriptSrcs = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(scriptSrcs.length > 0, 'index.html 应引入游戏脚本');
    assert.equal(scriptSrcs[scriptSrcs.length - 1], 'js/main.js', 'js/main.js 必须是最后一个加载的脚本');

    for (const src of scriptSrcs) {
      const fullPath = path.join(ROOT_DIR, src);
      assert.equal(fs.existsSync(fullPath), true, `index.html 引用的脚本不存在：${src}`);
    }

    const linkHrefs = [...html.matchAll(/<link[^>]+href="([^"]+)"/g)].map((m) => m[1]);
    for (const href of linkHrefs) {
      const fullPath = path.join(ROOT_DIR, href);
      assert.equal(fs.existsSync(fullPath), true, `index.html 引用的样式文件不存在：${href}`);
    }
  });

  test('仓库保持零外部依赖（无 package.json / node_modules）且保留 LICENSE', () => {
    assert.equal(fs.existsSync(path.join(ROOT_DIR, 'package.json')), false, '项目要求零 npm 依赖，不应提交 package.json');
    assert.equal(fs.existsSync(path.join(ROOT_DIR, 'node_modules')), false, '不应存在 node_modules 目录');
    assert.equal(fs.existsSync(path.join(ROOT_DIR, 'LICENSE')), true, '必须保留 LICENSE 文件');
  });
});

// ============================================================================
// 8. 音效模块（Web Audio 合成）
// ============================================================================

describe('音效模块', () => {
  /**
   * 构造音效模块的运行环境：假的 localStorage、假的复选框与假的 AudioContext
   * @param {object} [options]
   * @param {boolean} [options.hasAudioContext] 浏览器是否提供 AudioContext
   * @param {string|null} [options.savedMuted] 本地存储里已有的静音记录
   * @param {string} [options.savedKey] 静音记录所在的键名（默认新键名）
   * @param {string} [options.initialState] 音频上下文创建后的状态
   * @param {boolean} [options.resumeFails] resume() 是否失败
   */
  function createSoundRuntime({
    hasAudioContext = true,
    savedMuted = null,
    savedKey = 'snake.sound.muted',
    initialState = 'running',
    resumeFails = false,
  } = {}) {
    const storage = new Map();
    if (savedMuted !== null) storage.set(savedKey, savedMuted);

    const oscillators = [];
    const gains = [];
    const contexts = [];

    const toggle = {
      checked: true,
      listeners: {},
      blurred: 0,
      addEventListener(name, handler) {
        this.listeners[name] = handler;
      },
      blur() {
        this.blurred += 1;
      },
    };

    class FakeAudioContext {
      constructor() {
        contexts.push(this);
        this.state = initialState;
        this.currentTime = 1;
        this.destination = {};
        this.resumeCalls = 0;
        this.pendingResumes = [];
      }

      resume() {
        this.resumeCalls += 1;
        if (resumeFails) return Promise.reject(new Error('blocked'));
        // 由测试手动放行，模拟“恢复需要一点时间”
        return new Promise((resolve) => {
          this.pendingResumes.push(() => {
            this.state = 'running';
            resolve();
          });
        });
      }

      createOscillator() {
        const oscillator = {
          type: 'sine',
          freq: null,
          stoppedAt: null,
          onended: null,
          frequency: { setValueAtTime: (freq) => { oscillator.freq = freq; } },
          connect() {},
          start() {},
          stop(when) { oscillator.stoppedAt = when; },
        };
        oscillators.push(oscillator);
        return oscillator;
      }

      createGain() {
        const gain = {
          cancelled: 0,
          fadedTo: null,
          gain: {
            setValueAtTime() {},
            linearRampToValueAtTime() {},
            exponentialRampToValueAtTime() {},
            cancelScheduledValues() { gain.cancelled += 1; },
            setTargetAtTime(value) { gain.fadedTo = value; },
          },
          connect() {},
        };
        gains.push(gain);
        return gain;
      }
    }

    const runtime = createRuntime({
      scripts: ['js/config.js', 'js/events.js', 'js/features/sound.js'],
      globals: {
        localStorage: {
          getItem: (key) => (storage.has(key) ? storage.get(key) : null),
          setItem: (key, value) => storage.set(key, value),
          removeItem: (key) => storage.delete(key),
        },
        document: { getElementById: (id) => (id === 'sound-toggle' ? toggle : null) },
        window: hasAudioContext ? { AudioContext: FakeAudioContext } : {},
      },
    });

    const events = new runtime.EventBus();
    const sound = runtime.setupSound(events, runtime.CONFIG);

    return {
      runtime,
      events,
      sound,
      toggle,
      oscillators,
      gains,
      contexts,
      storage,
      getCreatedContexts: () => contexts.length,
      /** 放行所有等待中的 resume()，模拟上下文恢复完成 */
      flushResume() {
        for (const context of contexts) {
          const pending = context.pendingResumes;
          context.pendingResumes = [];
          pending.forEach((resolve) => resolve());
        }
      },
    };
  }

  test('开启音效时按事件播放对应提示音，且全程复用同一个音频上下文', () => {
    const { runtime, events, oscillators, getCreatedContexts } = createSoundRuntime();
    const { tones } = runtime.CONFIG.sound;
    // 配置来自 vm 沙箱，用 plain() 转成宿主对象后再做严格比较
    const expected = (name) => plain(tones[name].map((note) => note.freq));

    // 每次触发前清空记录，只比较“这一声”播放的音符
    let lastOscillators = [];
    const played = () => {
      lastOscillators = oscillators.slice();
      oscillators.length = 0;
      return lastOscillators.map((item) => item.freq);
    };

    events.emit('start', {});
    assert.deepEqual(played(), expected('start'));

    events.emit('eat', { foodType: 'normal' });
    assert.deepEqual(played(), expected('eatNormal'));

    events.emit('eat', { foodType: 'bonus' });
    assert.deepEqual(played(), expected('eatBonus'));

    // 特殊果实与暂停 / 继续的映射同样要守住，改 config 时才不会悄悄失效
    events.emit('eat', { foodType: 'speed' });
    assert.deepEqual(played(), expected('eatSpeed'));

    events.emit('eat', { foodType: 'shrink' });
    assert.deepEqual(played(), expected('eatShrink'));

    events.emit('pause', {});
    assert.deepEqual(played(), expected('pause'));

    events.emit('resume', {});
    assert.deepEqual(played(), expected('resume'));

    events.emit('wall-protected', { cell: { x: 0, y: 0 } });
    assert.deepEqual(played(), expected('shield'));

    // 撞墙用更“电子”的方波，覆盖默认波形
    events.emit('gameover', { reason: 'wall' });
    assert.deepEqual(played(), expected('crashWall'));
    assert.ok(lastOscillators.every((item) => item.type === 'square'), '撞墙提示音应使用配置里的 square 波形');

    events.emit('gameover', { reason: 'self' });
    assert.deepEqual(played(), expected('crashSelf'));

    events.emit('gameover', { reason: 'obstacle' });
    assert.deepEqual(played(), expected('crashObstacle'));

    events.emit('gameover', { reason: 'win' });
    assert.deepEqual(played(), expected('win'));

    // 未知的 foodType / reason 找不到提示音时安静跳过，不抛异常
    events.emit('eat', { foodType: 'unknown' });
    events.emit('gameover', { reason: 'unknown' });
    assert.deepEqual(played(), [], '找不到对应提示音时不应发声');

    assert.equal(getCreatedContexts(), 1, '音频上下文应只创建一次并被复用');
  });

  test('静音或浏览器不支持 Web Audio 时不创建振荡器，游戏事件不抛异常', () => {
    // 已保存“静音”：即使浏览器支持也不发声
    const muted = createSoundRuntime({ savedMuted: 'true' });
    assert.equal(muted.sound.isMuted(), true);
    assert.equal(muted.toggle.checked, false, '复选框应反映已保存的静音状态');

    muted.events.emit('start', {});
    muted.events.emit('eat', { foodType: 'normal' });
    muted.events.emit('gameover', { reason: 'self' });
    assert.equal(muted.oscillators.length, 0, '静音时不应创建任何振荡器');
    assert.equal(muted.getCreatedContexts(), 0, '静音时不应创建音频上下文');

    // 浏览器不支持 Web Audio：未静音也不发声，但订阅的事件照常处理
    const unsupported = createSoundRuntime({ hasAudioContext: false });
    unsupported.events.emit('start', {});
    unsupported.events.emit('eat', { foodType: 'bonus' });
    unsupported.events.emit('pause', {});
    unsupported.events.emit('resume', {});
    unsupported.events.emit('gameover', { reason: 'obstacle' });
    assert.equal(unsupported.oscillators.length, 0);
    assert.equal(unsupported.getCreatedContexts(), 0);
  });

  test('静音开关记住选择、兼容旧键名，鼠标点击后失焦以免空格键误触发', () => {
    const { events, sound, toggle, oscillators, storage } = createSoundRuntime();

    // 鼠标点击：取消勾选 → 静音并写入本地存储，同时让复选框失焦
    toggle.listeners.pointerdown();
    toggle.checked = false;
    toggle.listeners.change();
    assert.equal(sound.isMuted(), true);
    assert.equal(storage.get('snake.sound.muted'), 'true');
    assert.equal(toggle.blurred, 1, '鼠标操作后应失焦，避免之后按空格重复切换');

    events.emit('eat', { foodType: 'normal' });
    assert.equal(oscillators.length, 0, '静音后不应再发声');

    // 键盘操作（Tab + 空格）：重新勾选 → 恢复发声，但保留焦点
    toggle.checked = true;
    toggle.listeners.change();
    assert.equal(sound.isMuted(), false);
    assert.equal(storage.get('snake.sound.muted'), 'false');
    assert.equal(toggle.blurred, 1, '键盘操作时不应抢走焦点');

    events.emit('eat', { foodType: 'normal' });
    assert.equal(oscillators.length, 1, '恢复后应重新发声');

    // 旧键名仍能读到静音状态；下一次保存会写入新键并清掉旧键
    const legacy = createSoundRuntime({ savedMuted: 'true', savedKey: 'snake-sound-muted' });
    assert.equal(legacy.sound.isMuted(), true, '应兼容旧键名的静音记录');
    assert.equal(legacy.toggle.checked, false);
    legacy.toggle.checked = true;
    legacy.toggle.listeners.change();
    assert.equal(legacy.storage.get('snake.sound.muted'), 'false');
    assert.equal(legacy.storage.has('snake-sound-muted'), false, '迁移后应清掉旧键，避免两套键并存');
  });

  test('静音会立刻掐掉正在响的音符，而不只是拦住后续发声', () => {
    const { events, toggle, oscillators, gains } = createSoundRuntime();

    events.emit('gameover', { reason: 'wall' });
    assert.equal(oscillators.length, 2, '撞墙提示音应先排两个音符');

    toggle.checked = false;
    toggle.listeners.change();

    assert.ok(oscillators.every((item) => item.stoppedAt !== null), '正在响的音符应被停止');
    assert.ok(gains.every((item) => item.cancelled > 0 && item.fadedTo === 0.0001), '停止前应取消原包络并淡出');

    // 掐掉之后不再排新的音符
    events.emit('start', {});
    assert.equal(oscillators.length, 2, '静音后不应再排新音符');
  });

  test('上下文挂起时等 resume() 完成再排音符，恢复期间与恢复失败都不堆积声音', async () => {
    const { runtime, events, oscillators, contexts, flushResume } = createSoundRuntime({ initialState: 'suspended' });
    const { tones } = runtime.CONFIG.sound;
    const expected = (name) => plain(tones[name].map((note) => note.freq));

    events.emit('start', {});
    assert.equal(oscillators.length, 0, '上下文挂起时不应立刻排音符');
    assert.equal(contexts[0].resumeCalls, 1, '应发起一次恢复');

    // 恢复期间到来的提示音直接丢弃：否则它们会挤在恢复后的同一瞬间一起响
    events.emit('eat', { foodType: 'normal' });
    assert.equal(contexts[0].resumeCalls, 1, '恢复期间不应重复发起恢复');

    flushResume();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.deepEqual(oscillators.map((item) => item.freq), expected('start'), '恢复完成后只播放最先那一声');
    assert.equal(contexts[0].state, 'running');

    // 恢复之后回到同步播放
    oscillators.length = 0;
    events.emit('pause', {});
    assert.deepEqual(oscillators.map((item) => item.freq), expected('pause'));

    // resume() 失败时放弃这一声，并且不会卡住后续的重试
    const failed = createSoundRuntime({ initialState: 'suspended', resumeFails: true });
    failed.events.emit('start', {});
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(failed.oscillators.length, 0, '恢复失败时应放弃这一声');

    failed.events.emit('pause', {});
    assert.equal(failed.contexts[0].resumeCalls, 2, '恢复失败后应允许再次尝试');
  });
});

// ============================================================================
// 执行全部测试并输出结果汇总
// ============================================================================

async function runAll() {
  const startTime = Date.now();
  let passed = 0;
  let failed = 0;
  const failures = [];

  for (const suite of suites) {
    console.log(`\n=== ${suite.name} ===`);
    for (const item of suite.tests) {
      try {
        await item.fn();
        passed += 1;
        console.log(`  [PASS] ${item.name}`);
      } catch (error) {
        failed += 1;
        failures.push({ suite: suite.name, test: item.name, error });
        console.error(`  [FAIL] ${item.name}`);
        console.error(`         ${error.message}`);
      }
    }
  }

  const durationMs = Date.now() - startTime;
  console.log('\n----------------------------------------');
  console.log(`测试汇总：共 ${passed + failed} 项，通过 ${passed} 项，失败 ${failed} 项（耗时 ${durationMs} ms）`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

runAll();
