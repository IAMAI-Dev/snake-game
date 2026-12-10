/**
 * Canvas 渲染器
 *
 * 只负责把游戏状态“画出来”，不修改任何游戏数据。
 * 颜色从 CSS 变量读取（见 css/style.css 的 :root），实现样式与逻辑分离。
 */
class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas 画布元素
   * @param {object} config 配置对象（见 config.js）
   */
  constructor(canvas, config) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.config = config;
    this.skin = 'classic';

    this.resize();
    this.loadTheme();
  }

  /**
   * 根据配置设置画布尺寸
   * 同时适配高分辨率屏幕（devicePixelRatio），避免画面模糊
   */
  resize() {
    const { gridCols, gridRows, cellSize } = this.config;
    const width = gridCols * cellSize;
    const height = gridRows * cellSize;
    const ratio = window.devicePixelRatio || 1;

    this.canvas.width = width * ratio;
    this.canvas.height = height * ratio;
    this.canvas.style.width = `${width}px`;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  /**
   * 从 CSS 变量读取配色
   * 切换主题（修改 CSS 变量）后，调用此方法即可让画布使用新颜色
   */
  loadTheme() {
    const styles = getComputedStyle(document.documentElement);
    const read = (name) => styles.getPropertyValue(name).trim();

    this.colors = {
      board: read('--color-board'),
      grid: read('--color-grid'),
      food: read('--color-food'),
      bonusFood: read('--color-bonus-food'),
      obstacle: read('--color-obstacle'),
      speedFood: read('--color-speed-food'),
      shrinkFood: read('--color-shrink-food'),
      specialMark: read('--color-special-mark'),
    };

    this.skinColors = {
      classic: { body: read('--color-snake'), head: read('--color-snake-head') },
      neon: {
        body: read('--color-neon-body'),
        head: read('--color-neon-head'),
        detail: read('--color-neon-detail'),
        eye: read('--color-neon-eye'),
      },
      bamboo: {
        body: read('--color-bamboo-body'),
        head: read('--color-bamboo-head'),
        detail: read('--color-bamboo-detail'),
        eye: read('--color-bamboo-eye'),
      },
      pixel: {
        body: read('--color-pixel-body'),
        head: read('--color-pixel-head'),
        detail: read('--color-pixel-detail'),
        eye: read('--color-pixel-eye'),
      },
      amber: {
        body: read('--color-amber-body'),
        head: read('--color-amber-head'),
        detail: read('--color-amber-detail'),
        eye: read('--color-amber-eye'),
      },
      ice: {
        body: read('--color-ice-body'),
        head: read('--color-ice-head'),
        detail: read('--color-ice-detail'),
        eye: read('--color-ice-eye'),
      },
    };
  }

  /** 绘制一帧 */
  draw(state) {
    this.drawBoard();
    // 障碍物画在食物和蛇下面，避免挡住蛇头
    this.drawObstacles(state.obstacles);
    if (state.food) {
      this.drawFood(state.food);
    }
    if (state.bonusFood) {
      this.drawBonusFood(state.bonusFood);
    }
    if (state.specialFood) {
      this.drawSpecialFood(state.specialFood);
    }
    this.drawSnake(this.ctx, state.snake, state.direction, this.config.cellSize, this.skin);
  }

  /** 用同一绘制逻辑画出预览，确保小样和游戏中的皮肤一致。 */
  drawSkinPreview(canvas, skin) {
    const cellSize = this.config.skinPreviewCellSize;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = 4 * cellSize * ratio;
    canvas.height = 2 * cellSize * ratio;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const sample = [{ x: 3, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
    this.drawSnake(ctx, sample, 'right', cellSize, skin);
  }

  /** 绘制障碍物：用与蛇身不同的深色圆角方块表示 */
  drawObstacles(obstacles) {
    if (!obstacles || obstacles.length === 0) return;
    obstacles.forEach((obstacle) => this.drawCell(obstacle, this.colors.obstacle));
  }

  /** 在指定格子内绘制一个带内边距的圆角方块（障碍物等静态元素使用） */
  drawCell(cell, color) {
    const { ctx } = this;
    const { cellSize } = this.config;
    const padding = 1.5;
    const x = cell.x * cellSize + padding;
    const y = cell.y * cellSize + padding;
    const size = cellSize - padding * 2;

    ctx.fillStyle = color;
    this.fillRoundRect(ctx, x, y, size, size, cellSize * 0.25);
  }

  /** 绘制背景与网格线 */
  drawBoard() {
    const { ctx } = this;
    const { gridCols, gridRows, cellSize } = this.config;
    const width = gridCols * cellSize;
    const height = gridRows * cellSize;

    ctx.fillStyle = this.colors.board;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = this.colors.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    // +0.5 让 1px 线条对齐像素，显示更清晰
    for (let x = 1; x < gridCols; x++) {
      ctx.moveTo(x * cellSize + 0.5, 0);
      ctx.lineTo(x * cellSize + 0.5, height);
    }
    for (let y = 1; y < gridRows; y++) {
      ctx.moveTo(0, y * cellSize + 0.5);
      ctx.lineTo(width, y * cellSize + 0.5);
    }
    ctx.stroke();
  }

  /** 绘制食物（圆点） */
  drawFood(food) {
    const { ctx } = this;
    const { cellSize } = this.config;
    const centerX = food.x * cellSize + cellSize / 2;
    const centerY = food.y * cellSize + cellSize / 2;

    ctx.fillStyle = this.colors.food;
    ctx.beginPath();
    ctx.arc(centerX, centerY, cellSize * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * 绘制高分食物（金苹果）：外圈光晕 + 实心五角星
   * 全部用 Canvas 绘制，不引入任何图片素材
   */
  drawBonusFood(bonusFood) {
    const { ctx } = this;
    const { cellSize } = this.config;
    const centerX = bonusFood.x * cellSize + cellSize / 2;
    const centerY = bonusFood.y * cellSize + cellSize / 2;

    // 1. 光晕：淡色大圆，让金苹果在网格中更醒目
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = this.colors.bonusFood;
    ctx.beginPath();
    ctx.arc(centerX, centerY, cellSize * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // 2. 五角星：外顶点与外顶点之间插入一个内顶点
    // 星形的可见面积远小于外接圆，半径要比普通食物更大才够醒目，同时不超出格子
    const outerRadius = cellSize * 0.46;
    const innerRadius = cellSize * 0.19;
    const spikes = 5;

    ctx.fillStyle = this.colors.bonusFood;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const radius = i % 2 === 0 ? outerRadius : innerRadius;
      // 减 Math.PI / 2 让第一个顶点朝正上方，星星才是正立的
      const angle = (Math.PI / spikes) * i - Math.PI / 2;
      const x = centerX + Math.cos(angle) * radius;
      const y = centerY + Math.sin(angle) * radius;
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.closePath();
    ctx.fill();
  }

  /**
   * 绘制特殊果实：蓝色圆底 + 白色闪电表示加速，紫色圆底 + 白色减号表示缩短
   * 全部用 Canvas 绘制，不引入图片素材
   */
  drawSpecialFood(food) {
    const { ctx } = this;
    const { cellSize } = this.config;
    const centerX = food.x * cellSize + cellSize / 2;
    const centerY = food.y * cellSize + cellSize / 2;
    const isSpeed = food.type === FOOD_TYPE.SPEED;

    ctx.fillStyle = isSpeed ? this.colors.speedFood : this.colors.shrinkFood;
    ctx.beginPath();
    ctx.arc(centerX, centerY, cellSize * 0.34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = this.colors.specialMark;
    if (isSpeed) {
      // 闪电图案
      const s = cellSize;
      ctx.beginPath();
      ctx.moveTo(centerX + s * 0.04, centerY - s * 0.2);
      ctx.lineTo(centerX - s * 0.12, centerY + s * 0.02);
      ctx.lineTo(centerX - s * 0.01, centerY + s * 0.02);
      ctx.lineTo(centerX - s * 0.05, centerY + s * 0.2);
      ctx.lineTo(centerX + s * 0.14, centerY - s * 0.03);
      ctx.lineTo(centerX + s * 0.03, centerY - s * 0.03);
      ctx.closePath();
      ctx.fill();
    } else {
      // 减号图案
      const width = cellSize * 0.32;
      const height = cellSize * 0.09;
      this.fillRoundRect(ctx, centerX - width / 2, centerY - height / 2, width, height, height / 2);
    }
  }

  /** 在游戏或预览画布上绘制同一套蛇身造型。 */
  drawSnake(ctx, snake, direction, cellSize, skin) {
    const colors = this.skinColors[skin];
    const size = cellSize * 0.875;
    const padding = (cellSize - size) / 2;

    // 倒序绘制，保证蛇头画在最上层
    for (let i = snake.length - 1; i >= 0; i--) {
      const { x, y } = snake[i];
      this.drawSkinCell(ctx, x * cellSize + padding, y * cellSize + padding, size, skin, colors, i);
    }

    if (colors.eye && snake.length > 0) {
      const head = snake[0];
      this.drawEyes(ctx, (head.x + 0.5) * cellSize, (head.y + 0.5) * cellSize, size, direction, colors.eye, skin);
    }
  }

  drawSkinCell(ctx, x, y, size, skin, colors, index) {
    ctx.fillStyle = index === 0 ? colors.head : colors.body;
    if (skin === 'pixel') {
      if (index % 2 === 0 && index > 0) ctx.fillStyle = colors.detail;
      ctx.fillRect(x, y, size, size);
      return;
    }

    this.fillRoundRect(ctx, x, y, size, size, size * 2 / 7);

    if (skin === 'neon' || skin === 'ice') {
      // 用内外两层配色保留清晰的轮廓，小尺寸预览中也能辨认。
      const inset = size * 0.1;
      ctx.fillStyle = colors.detail;
      this.fillRoundRect(ctx, x + inset, y + inset, size - 2 * inset, size - 2 * inset, size * 0.19);
    }

    if ((skin === 'bamboo' || skin === 'amber') && index > 0) {
      ctx.fillStyle = colors.detail;
      ctx.fillRect(x, y + size * 0.42, size, size * 0.16);
    }
  }

  drawEyes(ctx, centerX, centerY, size, direction, color, skin) {
    const step = DIRECTIONS[direction];
    const forward = size * 0.18;
    const spread = size * 0.21;
    const radius = size * 0.105;
    ctx.fillStyle = color;

    // 根据前进方向旋转两只眼睛的位置，转弯后也能看出朝向。
    for (const side of [-1, 1]) {
      const x = centerX + step.x * forward - step.y * spread * side;
      const y = centerY + step.y * forward + step.x * spread * side;
      if (skin === 'pixel') {
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      } else {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** 绘制填充圆角矩形（兼容不支持 ctx.roundRect 的旧浏览器） */
  fillRoundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, width, height, radius);
    } else {
      ctx.rect(x, y, width, height);
    }
    ctx.fill();
  }
}
