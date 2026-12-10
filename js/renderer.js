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
  constructor(canvas, config, effects = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.config = config;
    this.effects = effects;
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
      foodLeaf: read('--color-food-leaf'),
      bonusFood: read('--color-bonus-food'),
      obstacle: read('--color-obstacle'),
      speedFood: read('--color-speed-food'),
      shrinkFood: read('--color-shrink-food'),
      specialMark: read('--color-special-mark'),
      tongue: read('--color-snake-tongue'),
      shield: read('--color-diamond'),
      effectSpark: read('--color-effect-spark'),
      crash: read('--color-effect-crash'),
      boostTrail: read('--color-effect-boost'),
      floatTextStroke: read('--color-float-stroke'),
    };

    this.skinColors = {
      classic: {
        body: read('--color-snake'),
        head: read('--color-snake-head'),
        eye: read('--color-snake-eye'),
        pupil: read('--color-snake-pupil'),
      },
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
  draw(state, now = performance.now()) {
    const { ctx } = this;
    const reducedMotion = this.effects ? this.effects.isReducedMotion() : false;
    const shakeOffset = this.effects ? this.effects.getShakeOffset() : { x: 0, y: 0 };
    const hasShake = shakeOffset.x !== 0 || shakeOffset.y !== 0;

    if (hasShake) {
      // 先铺满棋盘底色，避免震动偏移时边缘露出空白缝隙
      const { gridCols, gridRows, cellSize } = this.config;
      ctx.fillStyle = this.colors.board;
      ctx.fillRect(0, 0, gridCols * cellSize, gridRows * cellSize);
      ctx.save();
      ctx.translate(shakeOffset.x, shakeOffset.y);
    }

    this.drawBoard();
    // 障碍物画在食物和蛇下面，避免挡住蛇头
    this.drawObstacles(state.obstacles);
    if (state.food) {
      this.drawFood(state.food, now, reducedMotion);
    }
    if (state.bonusFood) {
      this.drawBonusFood(state.bonusFood, state.bonusFoodTicksLeft, now, reducedMotion);
    }
    if (state.specialFood) {
      this.drawSpecialFood(state.specialFood, now, reducedMotion);
    }
    this.drawSnake(this.ctx, state.snake, state.direction, this.config.cellSize, this.skin, {
      now,
      state,
      showTongue: !reducedMotion && state.status === GAME_STATUS.RUNNING,
    });

    if (this.effects) {
      this.effects.draw(ctx, this.colors);
    }

    if (hasShake) {
      ctx.restore();
    }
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

  /** 绘制食物（带柔和呼吸光晕、高光与小绿叶的苹果） */
  drawFood(food, now = 0, reducedMotion = false) {
    const { ctx } = this;
    const { cellSize, effects: fx } = this.config;
    const centerX = food.x * cellSize + cellSize / 2;
    const centerY = food.y * cellSize + cellSize / 2;
    const pulse = reducedMotion ? 0 : Math.sin((now / fx.foodPulsePeriodMs) * Math.PI * 2);

    // 1. 柔和呼吸外光晕（最大半径不超过 0.46 格，不遮挡邻格）
    ctx.save();
    ctx.globalAlpha = 0.14 + pulse * 0.06;
    ctx.fillStyle = this.colors.food;
    ctx.beginPath();
    ctx.arc(centerX, centerY, cellSize * (0.41 + pulse * 0.045), 0, Math.PI * 2);
    ctx.fill();

    // 2. 苹果本体（轻微呼吸缩放）
    const bodyRadius = cellSize * (0.315 + pulse * 0.022);
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.colors.food;
    ctx.beginPath();
    ctx.arc(centerX, centerY + cellSize * 0.02, bodyRadius, 0, Math.PI * 2);
    ctx.fill();

    // 3. 左上角镜面高光点，让圆点更有晶莹质感
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = this.colors.specialMark;
    ctx.beginPath();
    ctx.arc(
      centerX - bodyRadius * 0.34,
      centerY - bodyRadius * 0.28,
      bodyRadius * 0.22,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    // 4. 顶部极简小绿叶
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = this.colors.foodLeaf;
    ctx.beginPath();
    ctx.ellipse(
      centerX + bodyRadius * 0.18,
      centerY - bodyRadius * 0.92,
      bodyRadius * 0.34,
      bodyRadius * 0.16,
      -Math.PI / 5,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }

  /**
   * 绘制高分食物（金苹果）：呼吸双层光晕 + 轻柔摇摆的实心五角星
   * 剩余步数不多时切换为急促脉动闪烁，提示玩家抓紧抢食
   */
  drawBonusFood(bonusFood, ticksLeft = 0, now = 0, reducedMotion = false) {
    const { ctx } = this;
    const { cellSize, effects: fx } = this.config;
    const centerX = bonusFood.x * cellSize + cellSize / 2;
    const centerY = bonusFood.y * cellSize + cellSize / 2;
    const isUrgent = ticksLeft > 0 && ticksLeft <= fx.bonusUrgentTicks;
    const period = isUrgent ? 320 : fx.bonusPulsePeriodMs;
    const pulse = reducedMotion ? 0 : Math.sin((now / period) * Math.PI * 2);
    const swayAngle = reducedMotion ? 0 : Math.sin(now / 680) * 0.22;

    ctx.save();
    ctx.translate(centerX, centerY);

    // 1. 双层光晕：外层扩散脉动 + 内层柔光，临近消失时更明显地闪动
    ctx.globalAlpha = isUrgent ? 0.24 + pulse * 0.14 : 0.18 + pulse * 0.08;
    ctx.fillStyle = this.colors.bonusFood;
    ctx.beginPath();
    ctx.arc(0, 0, cellSize * (0.45 + pulse * 0.045), 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.26 + pulse * 0.08;
    ctx.fillStyle = this.colors.effectSpark;
    ctx.beginPath();
    ctx.arc(0, 0, cellSize * (0.31 + pulse * 0.03), 0, Math.PI * 2);
    ctx.fill();

    // 2. 五角星本体（优雅微幅摇摆 + 轻呼吸缩放）
    ctx.rotate(swayAngle);
    const scale = 1 + pulse * (isUrgent ? 0.09 : 0.055);
    const outerRadius = cellSize * 0.43 * scale;
    const innerRadius = cellSize * 0.185 * scale;
    const spikes = 5;

    ctx.globalAlpha = isUrgent ? 0.8 + pulse * 0.2 : 1;
    ctx.fillStyle = this.colors.bonusFood;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const radius = i % 2 === 0 ? outerRadius : innerRadius;
      // 减 Math.PI / 2 让第一个顶点朝正上方，星星才是正立的
      const angle = (Math.PI / spikes) * i - Math.PI / 2;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.closePath();
    ctx.fill();

    // 3. 星心微光，提升金色层次
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = this.colors.effectSpark;
    ctx.beginPath();
    ctx.arc(0, 0, cellSize * 0.095, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * 绘制特殊果实：蓝色圆底 + 白色闪电表示加速，紫色圆底 + 白色减号表示缩短
   * 全部用 Canvas 绘制，不引入图片素材
   */
  drawSpecialFood(food, now = 0, reducedMotion = false) {
    const { ctx } = this;
    const { cellSize, effects: fx } = this.config;
    const centerX = food.x * cellSize + cellSize / 2;
    const centerY = food.y * cellSize + cellSize / 2;
    const isSpeed = food.type === FOOD_TYPE.SPEED;
    const baseColor = isSpeed ? this.colors.speedFood : this.colors.shrinkFood;
    const pulse = reducedMotion ? 0 : Math.sin((now / fx.specialPulsePeriodMs) * Math.PI * 2);

    ctx.save();

    // 1. 能量波纹环：加速向外扩散、缩短向内聚拢，严格限制在单格内
    if (!reducedMotion) {
      const cycle = (now % fx.specialPulsePeriodMs) / fx.specialPulsePeriodMs;
      const progress = isSpeed ? cycle : 1 - cycle;
      const ringRadius = cellSize * (0.31 + progress * 0.16);
      ctx.globalAlpha = (1 - Math.abs(cycle - 0.5) * 1.8) * 0.55;
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(centerX, centerY, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. 果实圆底
    ctx.globalAlpha = 1;
    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.arc(centerX, centerY, cellSize * (0.335 + pulse * 0.025), 0, Math.PI * 2);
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
    ctx.restore();
  }

  /** 判断蛇头附近是否存在食物，用于让吐信在接近美食时更活跃 */
  isNearAnyFood(state) {
    if (!state || !state.snake || state.snake.length === 0) return false;
    const head = state.snake[0];
    const limit = this.config.effects.tongueNearDistance;
    const targets = [state.food, state.bonusFood, state.specialFood];
    return targets.some((item) => (
      item && Math.abs(head.x - item.x) + Math.abs(head.y - item.y) <= limit
    ));
  }

  /** 在游戏或预览画布上绘制同一套蛇身造型。 */
  drawSnake(ctx, snake, direction, cellSize, skin, animOptions = null) {
    const colors = this.skinColors[skin];
    const size = cellSize * 0.875;
    const padding = (cellSize - size) / 2;

    // 仅在游戏进行中绘制周期性吐信（先画在蛇头下方，让舌根自然从嘴部伸出）
    if (animOptions && animOptions.showTongue && snake.length > 0) {
      this.drawTongue(ctx, snake[0], direction, cellSize, animOptions.now, this.isNearAnyFood(animOptions.state));
    }

    // 倒序绘制，保证蛇头画在最上层
    for (let i = snake.length - 1; i >= 0; i--) {
      const { x, y } = snake[i];
      this.drawSkinCell(ctx, x * cellSize + padding, y * cellSize + padding, size, skin, colors, i);
    }

    if (colors.eye && snake.length > 0) {
      const head = snake[0];
      this.drawEyes(ctx, (head.x + 0.5) * cellSize, (head.y + 0.5) * cellSize, size, direction, colors, skin);
    }
  }

  /** 绘制蛇头周期性分叉吐信动画 */
  drawTongue(ctx, head, direction, cellSize, now, isNearFood) {
    const { tongueCycleMs, tongueDurationMs } = this.config.effects;
    const cycle = isNearFood ? tongueCycleMs * 0.45 : tongueCycleMs;
    const phase = now % cycle;
    if (phase > tongueDurationMs) return;

    const progress = phase / tongueDurationMs;
    // 正弦曲线控制伸出与收回，流畅自然
    const extend = Math.sin(progress * Math.PI);
    if (extend <= 0.05) return;

    const step = DIRECTIONS[direction];
    const centerX = (head.x + 0.5) * cellSize;
    const centerY = (head.y + 0.5) * cellSize;
    const baseOffset = cellSize * 0.38;
    const length = cellSize * 0.3 * extend;
    const forkLen = cellSize * 0.12 * extend;
    const forkSpread = cellSize * 0.1 * extend;
    // 尖端极轻微颤动，更有生物活感
    const wiggle = Math.sin(progress * Math.PI * 5) * cellSize * 0.025;

    const startX = centerX + step.x * baseOffset;
    const startY = centerY + step.y * baseOffset;
    const tipX = startX + step.x * length - step.y * wiggle;
    const tipY = startY + step.y * length + step.x * wiggle;

    ctx.save();
    ctx.strokeStyle = this.colors.tongue;
    ctx.lineWidth = Math.max(1.4, cellSize * 0.065);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(tipX, tipY);
    // 两侧小分叉
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(
      tipX + step.x * forkLen - step.y * forkSpread,
      tipY + step.y * forkLen + step.x * forkSpread,
    );
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(
      tipX + step.x * forkLen + step.y * forkSpread,
      tipY + step.y * forkLen - step.x * forkSpread,
    );
    ctx.stroke();
    ctx.restore();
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

  drawEyes(ctx, centerX, centerY, size, direction, colors, skin) {
    const step = DIRECTIONS[direction];
    const forward = size * 0.18;
    const spread = size * 0.21;
    const radius = skin === 'classic' ? size * 0.135 : size * 0.105;

    // 根据前进方向旋转两只眼睛的位置，转弯后也能看出朝向。
    for (const side of [-1, 1]) {
      const x = centerX + step.x * forward - step.y * spread * side;
      const y = centerY + step.y * forward + step.x * spread * side;
      ctx.fillStyle = colors.eye;
      if (skin === 'pixel') {
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      } else {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 经典皮肤绘制带方向偏置的深色瞳孔，让蛇头更有神
      if (colors.pupil) {
        const pupilRadius = radius * 0.52;
        const pupilShift = radius * 0.28;
        ctx.fillStyle = colors.pupil;
        ctx.beginPath();
        ctx.arc(
          x + step.x * pupilShift,
          y + step.y * pupilShift,
          pupilRadius,
          0,
          Math.PI * 2,
        );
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
