/**
 * 游戏核心逻辑
 *
 * 本文件只负责“数据与规则”：蛇的移动、转向、吃食物、碰撞、计分、状态切换。
 * 不操作 DOM，也不绘制 Canvas（绘制见 renderer.js，界面见 ui.js）。
 *
 * 坐标系：以格子为单位，左上角为 (0, 0)，x 向右增大，y 向下增大。
 */

// 四个方向对应的坐标增量
const DIRECTIONS = Object.freeze({
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
});

// 每个方向的反方向，用于禁止蛇直接掉头
const OPPOSITE_DIRECTIONS = Object.freeze({
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
});

// 游戏状态
const GAME_STATUS = Object.freeze({
  READY: 'ready', // 准备中，等待开始
  RUNNING: 'running', // 进行中
  PAUSED: 'paused', // 暂停中
  OVER: 'over', // 已结束
});

// 食物类型：普通食物与高分食物（金苹果），分值不同
const FOOD_TYPE = Object.freeze({
  NORMAL: 'normal', // 普通食物，吃掉得当前难度的 scorePerFood 分
  BONUS: 'bonus', // 高分食物，吃掉得当前难度的 bonusFoodScore 分，限时消失
  SPEED: 'speed', // 特殊果实：吃掉后本局移动速度加快
  SHRINK: 'shrink', // 特殊果实：吃掉后蛇身缩短 1 节
});

// 方向输入缓冲的最大长度：允许在一次移动间隔内连续按两个方向键（如快速“上 → 左”）
const MAX_DIRECTION_QUEUE = 2;

// 生成障碍物时，蛇头正前方预留的安全格数，避免一开局就无路可走
const OBSTACLE_SAFE_AHEAD = 4;

/** 判断两个格子坐标是否相同 */
function isSameCell(a, b) {
  return a.x === b.x && a.y === b.y;
}

class SnakeGame {
  /**
   * @param {object} config 配置对象（见 config.js）
   * @param {EventBus} events 事件总线（见 events.js）
   * @param {object} [options] 可选的规则扩展
   * @param {(signal: AbortSignal) => boolean | Promise<boolean>} [options.consumeWallProtection] 成功消耗一次撞墙保护时返回 true
   */
  constructor(config, events, { consumeWallProtection } = {}) {
    this.config = config;
    this.events = events;
    this.consumeWallProtection = consumeWallProtection;
    this.reset();
  }

  /** 重置游戏到初始状态 */
  reset() {
    const { gridCols, gridRows, initialLength, initialDirection } = this.config;
    const startX = Math.floor(gridCols / 2);
    const startY = Math.floor(gridRows / 2);
    const step = DIRECTIONS[initialDirection];

    // 蛇身数组：下标 0 是蛇头，最后一个元素是蛇尾
    // 蛇头位于地图中央，身体沿初始方向的反方向依次排开
    this.snake = [];
    for (let i = 0; i < initialLength; i++) {
      this.snake.push({ x: startX - step.x * i, y: startY - step.y * i });
    }

    this.direction = initialDirection;
    this.directionQueue = [];
    this.score = 0;
    this.status = GAME_STATUS.READY;
    this.wallProtectionCheck?.abort();
    this.wallProtectionCheck = null;
    // 本局实际移动间隔；速度果实会在此基础上加快，重开一局自动恢复
    this.tickInterval = this.config.tickInterval;

    // 本局已吃掉的普通食物数量，用来判断何时尝试放出金苹果
    this.eatenFoodCount = 0;

    // 高分食物：场上最多同时存在 1 个，没有时为 null；
    // bonusFoodTicksLeft 是它的剩余存活步数，与本局节奏同步
    this.bonusFood = null;
    this.bonusFoodTicksLeft = 0;

    // 地狱难度的特殊果实：场上最多同时存在 1 个
    this.specialFood = null;

    // 先清空上一局的食物，避免它被当成新障碍物或新食物的占用格
    this.food = null;

    // 障碍物要在食物之前生成，食物通过 isOccupied 自动避开障碍物
    this.obstacles = this.generateObstacles();
    this.food = this.spawnFood();

    // 地狱难度开局先放一个特殊果实，让玩家能立刻看到新机制
    if (this.config.specialFoodEnabled) {
      this.specialFood = this.spawnSpecialFood();
    }

    this.events.emit('reset', this.getState());
  }

  /** 开始游戏；如果游戏已结束，则先重置再开始 */
  start() {
    if (this.status === GAME_STATUS.RUNNING || this.status === GAME_STATUS.PAUSED) return;
    if (this.status === GAME_STATUS.OVER) {
      this.reset();
    }
    this.status = GAME_STATUS.RUNNING;
    this.events.emit('start', this.getState());
  }

  /** 暂停当前游戏 */
  pause() {
    if (this.status !== GAME_STATUS.RUNNING) return;
    this.status = GAME_STATUS.PAUSED;
    this.events.emit('pause', this.getState());
  }

  /** 继续暂停中的游戏 */
  resume() {
    if (this.status !== GAME_STATUS.PAUSED) return;
    this.status = GAME_STATUS.RUNNING;
    this.events.emit('resume', this.getState());
  }

  /**
   * 请求改变方向（真正生效在下一次 update 时）
   * @param {string} name 方向名：up / down / left / right
   */
  setDirection(name) {
    if (this.status !== GAME_STATUS.RUNNING) return;
    if (!DIRECTIONS[name]) return;
    if (this.directionQueue.length >= MAX_DIRECTION_QUEUE) return;

    // 与“最后一次将要生效的方向”比较，而不是与当前方向比较，
    // 避免在一个移动间隔内快速按两次键导致蛇掉头撞到自己
    const lastDirection = this.directionQueue.length > 0
      ? this.directionQueue[this.directionQueue.length - 1]
      : this.direction;

    if (name === lastDirection || name === OPPOSITE_DIRECTIONS[lastDirection]) return;
    this.directionQueue.push(name);
  }

  /** 推进一步：由主循环按本局实际移动间隔定时调用 */
  update() {
    if (this.status !== GAME_STATUS.RUNNING || this.wallProtectionCheck) return;

    // 1. 高分食物按“步”倒计时：先扣一步，剩余步数归零就从场上消失
    this.countDownBonusFood();

    // 2. 取出缓冲中的下一个方向
    if (this.directionQueue.length > 0) {
      this.direction = this.directionQueue.shift();
    }

    // 3. 计算蛇头下一步的原始位置
    const nextHead = this.getNextHead();

    // 4. 撞墙：低等难度直接穿到对面（不消耗道具）；
    //    其他难度先尝试消耗钻石苹果，都没有才结束游戏
    if (this.isOutOfBounds(nextHead)) {
      if (this.config.wrapWalls) {
        this.moveTo(this.wrapCell(nextHead));
        return;
      }
      if (!this.consumeWallProtection) {
        this.endGame('wall');
        return;
      }
      // 钻石苹果要等存档确认扣除后才穿墙，所以走异步分支
      return this.resolveWallCollision(nextHead);
    }
    this.moveTo(nextHead);
  }

  /**
   * 撞墙保护：先确认扣除钻石苹果库存，再按配对侧落点继续这一步。
   * 等待存档期间跳过额外的游戏步，避免同一帧内重复结算。
   */
  async resolveWallCollision(nextHead) {
    const check = new AbortController();
    this.wallProtectionCheck = check;

    let protectedByReward = false;
    try {
      protectedByReward = await this.consumeWallProtection(check.signal);
    } catch {
      // 存档操作失败时按普通撞墙结算。
    }
    if (this.wallProtectionCheck !== check) return;
    this.wallProtectionCheck = null;

    if (!protectedByReward) {
      this.endGame('wall');
      return;
    }
    const wrapped = this.wrapCell(nextHead);
    // 只有穿墙落点未立即碰撞结束时，才触发护盾穿墙视觉反馈
    if (this.moveTo(wrapped)) {
      this.events.emit('wall-protected', { ...this.getState(), cell: wrapped });
    }
  }

  /**
   * 移动到指定格子：统一结算障碍物、自身碰撞与各类食物
   * @returns {boolean} 是否成功落脚（撞障碍物或自身导致失败时返回 false）
   */
  moveTo(nextHead) {
    // 5. 判断这一步会吃到哪个食物（穿墙后按最终落点判断）
    const eatenNormal = this.food !== null && isSameCell(nextHead, this.food);
    const eatenBonus = this.bonusFood !== null && isSameCell(nextHead, this.bonusFood);
    const eatenSpecial = this.specialFood !== null && isSameCell(nextHead, this.specialFood);
    // 特殊果实不增加长度，判断撞尾时按“不增长”处理
    const willGrow = eatenNormal || eatenBonus;

    // 6. 障碍物 / 自身碰撞
    if (this.hitsObstacle(nextHead)) {
      this.endGame('obstacle');
      return false;
    }
    if (this.hitsSelf(nextHead, willGrow)) {
      this.endGame('self');
      return false;
    }

    // 7. 移动：先加头；普通 / 金苹果会增长，特殊果实不会
    this.snake.unshift(nextHead);

    // 特殊果实：不增长，吃掉后立即结算效果
    if (eatenSpecial) {
      const special = this.specialFood;
      this.specialFood = null;
      if (this.snake.length > 1) {
        this.snake.pop();
      }
      this.applySpecialFood(special);
      this.events.emit('eat', {
        ...this.getState(),
        foodType: special.type,
        foodScore: special.score,
        foodRewardPoints: special.rewardPoints,
      });
      return true;
    }

    let foodEaten = null;
    if (eatenNormal) {
      foodEaten = this.food;
      this.food = this.spawnFood();
    }
    if (eatenBonus) {
      foodEaten = this.bonusFood;
      this.bonusFood = null;
      this.bonusFoodTicksLeft = 0;
    }

    if (foodEaten === null) {
      this.snake.pop();
      return true;
    }

    // 8. 结算：普通 / 金苹果都只让蛇增长 1 节，区别只在分值
    this.score += foodEaten.score;
    if (eatenNormal) {
      this.eatenFoodCount += 1;
    }

    // 地狱难度：每吃一个普通苹果，障碍物换位置，并补充特殊果实
    if (eatenNormal && this.config.moveObstaclesOnEat) {
      this.moveObstacles();
    }
    if (eatenNormal && this.config.specialFoodEnabled) {
      this.trySpawnSpecialFood();
    }

    this.events.emit('eat', {
      ...this.getState(),
      foodType: foodEaten.type,
      foodScore: foodEaten.score,
      foodRewardPoints: foodEaten.rewardPoints,
    });

    // 地图已被蛇占满，无处放置食物，视为胜利
    if (this.food === null) {
      this.endGame('win');
      return true;
    }

    // 9. 吃够数量的普通食物后，尝试放出一个金苹果
    if (eatenNormal && this.eatenFoodCount % this.config.bonusFoodEvery === 0) {
      this.trySpawnBonusFood();
    }
    return true;
  }

  /**
   * 高分食物的倒计时
   * 用“步数”而不是定时器：暂停游戏时 update 不再被调用，倒计时自然也会停下
   */
  countDownBonusFood() {
    if (this.bonusFood === null) return;

    this.bonusFoodTicksLeft -= 1;
    if (this.bonusFoodTicksLeft <= 0) {
      this.bonusFood = null;
      this.bonusFoodTicksLeft = 0;
    }
  }

  /** 达到出现条件时尝试放出金苹果；场上已有、概率未命中或没有空格子时都不生成 */
  trySpawnBonusFood() {
    if (this.bonusFood !== null) return;
    if (Math.random() >= this.config.bonusFoodChance) return;

    const bonusFood = this.spawnBonusFood();
    if (bonusFood === null) return;

    this.bonusFood = bonusFood;
    this.bonusFoodTicksLeft = this.config.bonusFoodLifeTicks;
  }

  /** 根据当前方向计算蛇头下一步的位置 */
  getNextHead() {
    const head = this.snake[0];
    const step = DIRECTIONS[this.direction];
    return { x: head.x + step.x, y: head.y + step.y };
  }

  /**
   * 生成障碍物坐标
   * 必须避开蛇身和蛇头正前方若干格，否则开局就会被障碍物堵死
   * @returns {{x: number, y: number}[]} 障碍物坐标数组
   */
  generateObstacles() {
    if (!this.config.obstaclesEnabled) return [];

    const { gridCols, gridRows, obstacleCount } = this.config;
    const blocked = new Set();
    const toKey = (cell) => `${cell.x},${cell.y}`;

    // 蛇身所在的格子不能放障碍物
    this.snake.forEach((segment) => blocked.add(toKey(segment)));

    // 食物 / 金苹果 / 特殊果实所在格也不能放障碍物，避免生成后互相重叠
    [this.food, this.bonusFood, this.specialFood].forEach((food) => {
      if (food) blocked.add(toKey(food));
    });

    // 蛇头正前方留出一段安全通道，给玩家反应时间
    const head = this.snake[0];
    const step = DIRECTIONS[this.direction];
    for (let i = 1; i <= OBSTACLE_SAFE_AHEAD; i++) {
      const x = head.x + step.x * i;
      const y = head.y + step.y * i;
      if (x >= 0 && y >= 0 && x < gridCols && y < gridRows) {
        blocked.add(`${x},${y}`);
      }
    }

    const obstacles = [];
    // 随机撒点；地图太小、空格不够时，允许少于配置的数量
    const maxAttempts = gridCols * gridRows * 2;
    for (let attempt = 0; attempt < maxAttempts && obstacles.length < obstacleCount; attempt++) {
      const x = Math.floor(Math.random() * gridCols);
      const y = Math.floor(Math.random() * gridRows);
      const key = `${x},${y}`;
      if (blocked.has(key)) continue;

      blocked.add(key);
      obstacles.push({ x, y });
    }
    return obstacles;
  }

  /** 地狱难度：吃掉普通苹果后，重新随机障碍物的位置 */
  moveObstacles() {
    this.obstacles = this.generateObstacles();
  }

  /** 本局实际移动间隔；速度果实会在此基础上继续加快 */
  getTickInterval() {
    return this.tickInterval;
  }

  /** 是否超出地图边界 */
  isOutOfBounds(cell) {
    const { gridCols, gridRows } = this.config;
    return cell.x < 0 || cell.y < 0 || cell.x >= gridCols || cell.y >= gridRows;
  }

  /** 把越界坐标映射到地图另一侧（低等难度的穿墙模式） */
  wrapCell(cell) {
    const { gridCols, gridRows } = this.config;
    return {
      x: (cell.x + gridCols) % gridCols,
      y: (cell.y + gridRows) % gridRows,
    };
  }

  /**
   * 是否撞到自己
   * @param {object} cell 蛇头将要到达的格子
   * @param {boolean} willGrow 本步是否会增长
   */
  hitsSelf(cell, willGrow) {
    // 不增长时，蛇尾会在本步移走，所以蛇头可以进入当前蛇尾所在的格子
    const body = willGrow ? this.snake : this.snake.slice(0, -1);
    return body.some((segment) => isSameCell(segment, cell));
  }

  /** 是否撞到障碍物 */
  hitsObstacle(cell) {
    return this.obstacles.some((obstacle) => isSameCell(obstacle, cell));
  }

  /**
   * 格子是否被占用（蛇身、普通食物、金苹果、障碍物都不能再生成新东西）
   */
  isOccupied(cell) {
    if (this.snake.some((segment) => isSameCell(segment, cell))) return true;
    if (this.food && isSameCell(this.food, cell)) return true;
    if (this.bonusFood && isSameCell(this.bonusFood, cell)) return true;
    if (this.specialFood && isSameCell(this.specialFood, cell)) return true;
    if (this.obstacles.some((obstacle) => isSameCell(obstacle, cell))) return true;
    return false;
  }

  /**
   * 在随机空格子上挑一个格子
   * @returns {{x: number, y: number} | null} 没有空格子时返回 null
   */
  pickFreeCell() {
    const { gridCols, gridRows } = this.config;
    const freeCells = [];
    for (let y = 0; y < gridRows; y++) {
      for (let x = 0; x < gridCols; x++) {
        const cell = { x, y };
        if (!this.isOccupied(cell)) {
          freeCells.push(cell);
        }
      }
    }
    if (freeCells.length === 0) return null;
    return freeCells[Math.floor(Math.random() * freeCells.length)];
  }

  /**
   * 生成普通食物
   * @returns {{x: number, y: number, type: string, score: number, rewardPoints: number} | null} 没有空格子时返回 null
   */
  spawnFood() {
    const cell = this.pickFreeCell();
    if (cell === null) return null;
    return {
      ...cell,
      type: FOOD_TYPE.NORMAL,
      score: this.config.scorePerFood,
      rewardPoints: this.config.rewardPointsPerFood,
    };
  }

  /**
   * 生成高分食物（金苹果）
   * @returns {{x: number, y: number, type: string, score: number, rewardPoints: number} | null} 没有空格子时返回 null
   */
  spawnBonusFood() {
    const cell = this.pickFreeCell();
    if (cell === null) return null;
    return {
      ...cell,
      type: FOOD_TYPE.BONUS,
      score: this.config.bonusFoodScore,
      rewardPoints: this.config.rewardPointsPerBonusFood,
    };
  }

  /**
   * 生成特殊果实：加速果实或缩短果实，场上最多同时 1 个
   * @returns {{x: number, y: number, type: string, score: number, rewardPoints: number} | null}
   */
  spawnSpecialFood() {
    const cell = this.pickFreeCell();
    if (cell === null) return null;
    const type = Math.random() < 0.5 ? FOOD_TYPE.SPEED : FOOD_TYPE.SHRINK;
    return { ...cell, type, score: 0, rewardPoints: 0 };
  }

  /** 特殊果实被吃掉后，吃普通苹果时按概率补充下一个 */
  trySpawnSpecialFood() {
    if (this.specialFood !== null) return;
    if (Math.random() >= this.config.specialFoodChance) return;
    this.specialFood = this.spawnSpecialFood();
  }

  /** 结算特殊果实效果：加速 / 缩短蛇身 */
  applySpecialFood(food) {
    if (food.type === FOOD_TYPE.SPEED) {
      this.tickInterval = Math.max(
        this.config.minTickInterval,
        this.tickInterval - this.config.speedBoostPerFruit,
      );
      return;
    }
    if (food.type === FOOD_TYPE.SHRINK && this.snake.length > 1) {
      this.snake.pop();
    }
  }

  /**
   * 结束游戏
   * @param {'wall' | 'self' | 'win' | 'obstacle'} reason 结束原因
   */
  endGame(reason) {
    this.status = GAME_STATUS.OVER;
    this.events.emit('gameover', { ...this.getState(), reason });
  }

  /** 获取当前状态快照，供渲染和界面使用（外部模块请只读，不要修改） */
  getState() {
    return {
      snake: this.snake,
      food: this.food,
      // 金苹果：没有时为 null，渲染器据此决定是否绘制
      bonusFood: this.bonusFood,
      bonusFoodTicksLeft: this.bonusFoodTicksLeft,
      // 特殊果实：没有时为 null，渲染器据此决定是否绘制
      specialFood: this.specialFood,
      // 障碍物：未开启时是空数组，渲染器据此决定是否绘制
      obstacles: this.obstacles,
      direction: this.direction,
      score: this.score,
      status: this.status,
    };
  }
}
