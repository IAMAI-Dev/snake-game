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
  OVER: 'over', // 已结束
});

// 方向输入缓冲的最大长度：允许在一次移动间隔内连续按两个方向键（如快速“上 → 左”）
const MAX_DIRECTION_QUEUE = 2;

/** 判断两个格子坐标是否相同 */
function isSameCell(a, b) {
  return a.x === b.x && a.y === b.y;
}

class SnakeGame {
  /**
   * @param {object} config 配置对象（见 config.js）
   * @param {EventBus} events 事件总线（见 events.js）
   * @param {object} [options] 可选的规则扩展
   * @param {() => boolean} [options.consumeWallProtection] 成功消耗一次撞墙保护时返回 true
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
    this.food = this.spawnFood();

    this.events.emit('reset', this.getState());
  }

  /** 开始游戏；如果游戏已结束，则先重置再开始 */
  start() {
    if (this.status === GAME_STATUS.RUNNING) return;
    if (this.status === GAME_STATUS.OVER) {
      this.reset();
    }
    this.status = GAME_STATUS.RUNNING;
    this.events.emit('start', this.getState());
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

  /** 推进一步：由主循环按 config.tickInterval 定时调用 */
  update() {
    if (this.status !== GAME_STATUS.RUNNING) return;

    // 1. 取出缓冲中的下一个方向
    if (this.directionQueue.length > 0) {
      this.direction = this.directionQueue.shift();
    }

    // 2. 计算蛇头的下一个位置
    let nextHead = this.getNextHead();

    // 3. 碰撞检测
    // 扩展点：实现“穿墙模式”时，可在这里把越界坐标取模，而不是直接结束游戏
    if (this.isOutOfBounds(nextHead)) {
      if (!this.consumeWallProtection?.()) {
        this.endGame('wall');
        return;
      }

      // 保护只处理边缘碰撞，另一侧落点仍按通常规则处理。
      const { gridCols, gridRows } = this.config;
      nextHead = {
        x: (nextHead.x + gridCols) % gridCols,
        y: (nextHead.y + gridRows) % gridRows,
      };
    }
    const willEat = this.food !== null && isSameCell(nextHead, this.food);
    if (this.hitsSelf(nextHead, willEat)) {
      this.endGame('self');
      return;
    }

    // 4. 移动：在头部加一节；没吃到食物就去掉尾部一节，吃到则保留（即增长）
    this.snake.unshift(nextHead);
    if (willEat) {
      this.score += this.config.scorePerFood;
      this.food = this.spawnFood();
      this.events.emit('eat', this.getState());

      // 地图已被蛇占满，无处放置食物，视为胜利
      if (this.food === null) {
        this.endGame('win');
      }
    } else {
      this.snake.pop();
    }
  }

  /** 根据当前方向计算蛇头下一步的位置 */
  getNextHead() {
    const head = this.snake[0];
    const step = DIRECTIONS[this.direction];
    return { x: head.x + step.x, y: head.y + step.y };
  }

  /** 是否超出地图边界 */
  isOutOfBounds(cell) {
    const { gridCols, gridRows } = this.config;
    return cell.x < 0 || cell.y < 0 || cell.x >= gridCols || cell.y >= gridRows;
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

  /**
   * 格子是否被占用（食物不能生成在被占用的格子上）
   * 扩展点：加入“障碍物”后，应在这里把障碍物也视为占用
   */
  isOccupied(cell) {
    return this.snake.some((segment) => isSameCell(segment, cell));
  }

  /**
   * 在随机空格子上生成食物
   * @returns {{x: number, y: number} | null} 没有空格子时返回 null
   */
  spawnFood() {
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
   * 结束游戏
   * @param {'wall' | 'self' | 'win'} reason 结束原因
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
      direction: this.direction,
      score: this.score,
      status: this.status,
    };
  }
}
