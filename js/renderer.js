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
    this.colors = {};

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
      snake: read('--color-snake'),
      snakeHead: read('--color-snake-head'),
      food: read('--color-food'),
    };
  }

  /** 绘制一帧 */
  draw(state) {
    this.drawBoard();
    if (state.food) {
      this.drawFood(state.food);
    }
    this.drawSnake(state.snake);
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

  /** 绘制蛇（圆角方块，蛇头颜色更深） */
  drawSnake(snake) {
    // 倒序绘制，保证蛇头画在最上层
    for (let i = snake.length - 1; i >= 0; i--) {
      const color = i === 0 ? this.colors.snakeHead : this.colors.snake;
      this.drawCell(snake[i], color);
    }
  }

  /** 在指定格子内绘制一个带内边距的圆角方块 */
  drawCell(cell, color) {
    const { cellSize } = this.config;
    const padding = 1.5;
    const x = cell.x * cellSize + padding;
    const y = cell.y * cellSize + padding;
    const size = cellSize - padding * 2;

    this.ctx.fillStyle = color;
    this.fillRoundRect(x, y, size, size, cellSize * 0.25);
  }

  /** 绘制填充圆角矩形（兼容不支持 ctx.roundRect 的旧浏览器） */
  fillRoundRect(x, y, width, height, radius) {
    const { ctx } = this;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, width, height, radius);
    } else {
      ctx.rect(x, y, width, height);
    }
    ctx.fill();
  }
}
