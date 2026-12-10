/**
 * 画布视觉反馈与动效模块
 *
 * 订阅事件总线，管理粒子爆裂、扩散冲击波、得分/效果飘字、加速尾迹与碰撞震动。
 * 只负责维护动画状态和在 Canvas 上叠加绘制，不修改任何游戏核心数据。
 */
function createEffects(events, config) {
  const motionQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  let reducedMotion = motionQuery ? motionQuery.matches : false;
  if (motionQuery) {
    const handleMotionChange = (event) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        particles = [];
        rings = [];
        shake = { elapsed: 0, duration: 0, amplitude: 0 };
      }
    };
    if (typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', handleMotionChange);
    } else if (typeof motionQuery.addListener === 'function') {
      motionQuery.addListener(handleMotionChange);
    }
  }

  let particles = [];
  let rings = [];
  let floatingTexts = [];
  let shake = { elapsed: 0, duration: 0, amplitude: 0 };
  let lastTrailTime = 0;

  const scoreElement = document.getElementById('score');

  /** 将格子坐标转换为画布中心像素坐标 */
  function cellToPixel(cell) {
    const { cellSize } = config;
    return {
      x: (cell.x + 0.5) * cellSize,
      y: (cell.y + 0.5) * cellSize,
    };
  }

  /** 清空所有进行中的画布特效（重置或切地图时调用） */
  function clear() {
    particles = [];
    rings = [];
    floatingTexts = [];
    shake = { elapsed: 0, duration: 0, amplitude: 0 };
  }

  /** 触发顶部计分板数字的轻弹跳动效 */
  function pulseScoreboard(isBonus) {
    if (!scoreElement || reducedMotion) return;
    scoreElement.classList.remove('is-popping', 'is-bonus-pop');
    // 强制重排以重新播放 CSS 关键帧动画
    void scoreElement.offsetWidth;
    scoreElement.classList.add(isBonus ? 'is-bonus-pop' : 'is-popping');
  }

  /** 添加一圈向外扩散的冲击波 */
  function spawnRing(x, y, { colorKey, startRadius, endRadius, duration, lineWidth = 2.5, shape = 'circle' }) {
    if (reducedMotion) return;
    rings.push({
      x,
      y,
      colorKey,
      startRadius,
      endRadius,
      elapsed: 0,
      duration,
      lineWidth,
      shape,
    });
  }

  /** 在指定坐标爆裂一组粒子 */
  function spawnParticles(x, y, count, options) {
    if (reducedMotion) return;
    const {
      colorKeys,
      minSpeed = 48,
      maxSpeed = 135,
      minSize = 2.2,
      maxSize = 4.6,
      duration = 480,
      gravity = 70,
      drag = 0.92,
      shapes = ['circle'],
    } = options;

    for (let i = 0; i < count; i++) {
      // 均匀扇区加随机扰动，避免粒子扎堆在一侧
      const baseAngle = (Math.PI * 2 * i) / count;
      const angle = baseAngle + (Math.random() - 0.5) * (Math.PI * 1.4 / Math.max(count, 1));
      const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: minSize + Math.random() * (maxSize - minSize),
        colorKey: colorKeys[i % colorKeys.length],
        shape: shapes[i % shapes.length],
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 8,
        gravity,
        drag,
        elapsed: 0,
        duration: duration * (0.78 + Math.random() * 0.42),
      });
    }
  }

  /** 添加一条带四边防裁切保护的飘字提示 */
  function spawnFloatingText(x, y, text, { colorKey, large = false }) {
    const { gridCols, gridRows, cellSize } = config;
    const boardWidth = gridCols * cellSize;
    const boardHeight = gridRows * cellSize;
    const fontSize = Math.round(cellSize * (large ? 0.78 : 0.62));
    // 预留最大弹跳缩放（1.14x）与描边宽度，确保上浮终点绝对不被顶边或底边裁切
    const halfHeight = Math.ceil(fontSize * 0.65 * 1.14) + 3;
    const minFinalY = halfHeight + 3;
    const maxY = boardHeight - halfHeight - 3;
    const maxRise = reducedMotion ? 8 : config.effects.floatTextRisePx;
    // 靠近顶边时适当收紧最小上浮距离，既紧贴吃食位置又保留清晰的上浮感
    const minTopRise = Math.min(maxRise, Math.round(cellSize * 0.75));
    const minStartY = minFinalY + minTopRise;
    // 按文案字符估算水平安全边距，避免长中文提示在左右边界被裁切
    const marginX = Math.max(30, Math.ceil(text.length * fontSize * 0.45) + 8);
    const clampedX = Math.min(Math.max(x, marginX), boardWidth - marginX);
    let startY = Math.min(Math.max(y - cellSize * 0.2, minStartY), maxY);

    // 同一落点短时间内连续产生两条飘字（如穿墙同时吃到食物）时，自动错开垂直位置
    const hasOverlap = floatingTexts.some((item) => (
      item.elapsed < 180
      && Math.abs(item.x - clampedX) < fontSize * 2.4
      && Math.abs(item.y - startY) < fontSize * 1.1
    ));
    if (hasOverlap) {
      startY = Math.min(startY + Math.round(fontSize * 1.15), maxY);
    }

    const riseDistance = Math.min(maxRise, Math.max(0, startY - minFinalY));

    floatingTexts.push({
      x: clampedX,
      y: startY,
      minFinalY,
      riseDistance,
      fontSize,
      text,
      colorKey,
      large,
      elapsed: 0,
      duration: config.effects.floatTextDurationMs,
    });
  }

  /** 启动衰减式画布震动 */
  function triggerShake(duration, amplitude) {
    if (reducedMotion) return;
    shake = { elapsed: 0, duration, amplitude };
  }

  /** 触发全图胜利礼花 */
  function spawnWinConfetti() {
    if (reducedMotion) return;
    const { gridCols, gridRows, cellSize } = config;
    const boardWidth = gridCols * cellSize;
    const boardHeight = gridRows * cellSize;
    const origins = [
      { x: boardWidth * 0.25, y: boardHeight * 0.35 },
      { x: boardWidth * 0.5, y: boardHeight * 0.28 },
      { x: boardWidth * 0.75, y: boardHeight * 0.35 },
    ];
    const perOrigin = Math.max(6, Math.round(config.effects.winConfettiCount / origins.length));
    origins.forEach((origin) => {
      spawnParticles(origin.x, origin.y, perOrigin, {
        colorKeys: ['bonusFood', 'food', 'speedFood', 'shrinkFood', 'shield'],
        minSpeed: 65,
        maxSpeed: 180,
        minSize: 3,
        maxSize: 5.5,
        duration: 920,
        gravity: 120,
        drag: 0.94,
        shapes: ['diamond', 'star', 'circle'],
      });
    });
  }

  // ---------- 订阅游戏事件 ----------

  events.on('reset', () => {
    clear();
  });

  events.on('eat', (state) => {
    const head = state.snake && state.snake[0];
    if (!head) return;

    const { x, y } = cellToPixel(head);
    const { cellSize, effects: fx } = config;
    const foodScore = typeof state.foodScore === 'number' ? state.foodScore : 0;

    if (state.foodType === FOOD_TYPE.BONUS) {
      // 金苹果：双层金色冲击波 + 璀璨星尘爆裂 + 加大金色飘字
      spawnRing(x, y, {
        colorKey: 'bonusFood',
        startRadius: cellSize * 0.25,
        endRadius: cellSize * 1.45,
        duration: 460,
        lineWidth: 3,
      });
      spawnRing(x, y, {
        colorKey: 'effectSpark',
        startRadius: cellSize * 0.15,
        endRadius: cellSize * 1.05,
        duration: 340,
        lineWidth: 2,
      });
      spawnParticles(x, y, fx.bonusParticleCount, {
        colorKeys: ['bonusFood', 'effectSpark', 'bonusFood', 'specialMark'],
        minSpeed: 65,
        maxSpeed: 165,
        minSize: 2.8,
        maxSize: 5.2,
        duration: 620,
        gravity: 55,
        shapes: ['star', 'diamond', 'circle'],
      });
      if (foodScore > 0) {
        spawnFloatingText(x, y, `+${foodScore}`, { colorKey: 'bonusFood', large: true });
      }
      pulseScoreboard(true);
      return;
    }

    if (state.foodType === FOOD_TYPE.SPEED) {
      spawnRing(x, y, {
        colorKey: 'speedFood',
        startRadius: cellSize * 0.22,
        endRadius: cellSize * 1.25,
        duration: 380,
        lineWidth: 2.5,
      });
      spawnParticles(x, y, fx.specialParticleCount, {
        colorKeys: ['speedFood', 'shield', 'specialMark'],
        minSpeed: 75,
        maxSpeed: 170,
        minSize: 2.4,
        maxSize: 4.5,
        duration: 460,
        gravity: 25,
        shapes: ['diamond', 'circle'],
      });
      spawnFloatingText(x, y, '加速!', { colorKey: 'speedFood' });
      return;
    }

    if (state.foodType === FOOD_TYPE.SHRINK) {
      spawnRing(x, y, {
        colorKey: 'shrinkFood',
        startRadius: cellSize * 0.95,
        endRadius: cellSize * 0.2,
        duration: 360,
        lineWidth: 2.5,
      });
      spawnParticles(x, y, fx.specialParticleCount, {
        colorKeys: ['shrinkFood', 'effectSpark', 'specialMark'],
        minSpeed: 45,
        maxSpeed: 120,
        minSize: 2.4,
        maxSize: 4.4,
        duration: 480,
        gravity: 35,
        shapes: ['circle', 'diamond'],
      });
      spawnFloatingText(x, y, '缩短!', { colorKey: 'shrinkFood' });
      return;
    }

    // 普通食物：清脆红果涟漪 + 暖色火花 + 分值飘字
    spawnRing(x, y, {
      colorKey: 'food',
      startRadius: cellSize * 0.22,
      endRadius: cellSize * 1.05,
      duration: 340,
      lineWidth: 2,
    });
    spawnParticles(x, y, fx.normalParticleCount, {
      colorKeys: ['food', 'bonusFood', 'specialMark'],
      minSpeed: 45,
      maxSpeed: 120,
      minSize: 2,
      maxSize: 4,
      duration: 440,
      gravity: 65,
      shapes: ['circle', 'diamond'],
    });
    if (foodScore > 0) {
      spawnFloatingText(x, y, `+${foodScore}`, { colorKey: 'food' });
    }
    pulseScoreboard(false);
  });

  events.on('wall-protected', (state) => {
    const targetCell = state.cell || (state.snake && state.snake[0]);
    if (!targetCell) return;

    const { x, y } = cellToPixel(targetCell);
    const { cellSize, effects: fx } = config;
    spawnRing(x, y, {
      colorKey: 'shield',
      startRadius: cellSize * 0.25,
      endRadius: cellSize * 1.4,
      duration: 460,
      lineWidth: 3,
      shape: 'diamond',
    });
    spawnParticles(x, y, fx.shieldParticleCount, {
      colorKeys: ['shield', 'specialMark', 'speedFood'],
      minSpeed: 55,
      maxSpeed: 145,
      minSize: 2.6,
      maxSize: 4.8,
      duration: 540,
      gravity: 30,
      shapes: ['diamond', 'star'],
    });
    spawnFloatingText(x, y, '护盾穿墙!', { colorKey: 'shield' });
    triggerShake(fx.shieldShakeDurationMs, fx.shieldShakeAmplitudePx);
  });

  events.on('gameover', (state) => {
    const { effects: fx, cellSize } = config;
    if (state.reason === 'win') {
      spawnWinConfetti();
      return;
    }

    triggerShake(fx.crashShakeDurationMs, fx.crashShakeAmplitudePx);
    const head = state.snake && state.snake[0];
    if (!head) return;

    const { x, y } = cellToPixel(head);
    const colorKeys = state.reason === 'obstacle'
      ? ['obstacle', 'crash', 'effectSpark']
      : ['crash', 'food', 'effectSpark'];

    spawnRing(x, y, {
      colorKey: 'crash',
      startRadius: cellSize * 0.2,
      endRadius: cellSize * 1.25,
      duration: 380,
      lineWidth: 2.5,
    });
    spawnParticles(x, y, fx.crashParticleCount, {
      colorKeys,
      minSpeed: 60,
      maxSpeed: 165,
      minSize: 2.4,
      maxSize: 4.8,
      duration: 520,
      gravity: 95,
      shapes: ['diamond', 'circle'],
    });
  });

  // ---------- 逐帧更新与绘制 ----------

  /**
   * 推进所有动效帧状态
   * @param {number} deltaMs 距离上一帧的毫秒数
   * @param {object} [frameInfo] 可选上下文（长按加速时在蛇尾生成轻量流光尾迹）
   */
  function update(deltaMs, frameInfo) {
    // 防止切后台返回后单帧跳变过大导致粒子瞬间飞出屏幕
    const dt = Math.min(Math.max(deltaMs, 0), 50);
    const dtSec = dt / 1000;

    if (shake.duration > 0) {
      shake.elapsed += dt;
      if (shake.elapsed >= shake.duration) {
        shake.duration = 0;
        shake.elapsed = 0;
      }
    }

    // 长按加速期间在蛇尾撒出细碎流光，强化速度感
    if (!reducedMotion && frameInfo && frameInfo.isBoosting && frameInfo.state) {
      const { state, now } = frameInfo;
      const tail = state.snake && state.snake[state.snake.length - 1];
      if (state.status === GAME_STATUS.RUNNING && tail && now - lastTrailTime >= config.effects.boostTrailIntervalMs) {
        lastTrailTime = now;
        const { x, y } = cellToPixel(tail);
        const jitter = config.cellSize * 0.24;
        particles.push({
          x: x + (Math.random() - 0.5) * jitter,
          y: y + (Math.random() - 0.5) * jitter,
          vx: (Math.random() - 0.5) * 18,
          vy: (Math.random() - 0.5) * 18,
          size: 2 + Math.random() * 1.8,
          colorKey: 'boostTrail',
          shape: 'circle',
          rotation: 0,
          spin: 0,
          gravity: 0,
          drag: 0.9,
          elapsed: 0,
          duration: 280,
        });
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.elapsed += dt;
      if (p.elapsed >= p.duration) {
        particles.splice(i, 1);
        continue;
      }
      const frameDrag = Math.pow(p.drag, dt / 16.67);
      p.vx *= frameDrag;
      p.vy = p.vy * frameDrag + p.gravity * dtSec;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.rotation += p.spin * dtSec;
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.elapsed += dt;
      if (r.elapsed >= r.duration) {
        rings.splice(i, 1);
      }
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const t = floatingTexts[i];
      t.elapsed += dt;
      if (t.elapsed >= t.duration) {
        floatingTexts.splice(i, 1);
      }
    }
  }

  /** 获取当前帧的画布震动偏移量（像素） */
  function getShakeOffset() {
    if (reducedMotion || shake.duration <= 0) {
      return { x: 0, y: 0 };
    }
    const progress = shake.elapsed / shake.duration;
    // 二次衰减 + 高频正弦交错，既有碰撞冲击力又迅速回稳
    const decay = (1 - progress) * (1 - progress);
    const angle = shake.elapsed * 0.095;
    return {
      x: Math.cos(angle) * shake.amplitude * decay,
      y: Math.sin(angle * 1.35) * shake.amplitude * decay * 0.75,
    };
  }

  /** 绘制微型四角星（金苹果/胜利粒子使用） */
  function drawMiniStar(ctx, radius) {
    const inner = radius * 0.42;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? radius : inner;
      const angle = (Math.PI / 4) * i;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  /** 在 Canvas 顶层叠加绘制冲击波、粒子与飘字 */
  function draw(ctx, colors) {
    if (rings.length === 0 && particles.length === 0 && floatingTexts.length === 0) {
      return;
    }

    ctx.save();

    // 1. 扩散冲击波
    for (const r of rings) {
      const t = r.elapsed / r.duration;
      const eased = 1 - Math.pow(1 - t, 3);
      const radius = r.startRadius + (r.endRadius - r.startRadius) * eased;
      const alpha = (1 - t) * 0.72;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.strokeStyle = colors[r.colorKey] || colors.food;
      ctx.lineWidth = Math.max(0.8, r.lineWidth * (1 - t * 0.55));
      ctx.beginPath();
      if (r.shape === 'diamond') {
        ctx.moveTo(r.x, r.y - radius);
        ctx.lineTo(r.x + radius, r.y);
        ctx.lineTo(r.x, r.y + radius);
        ctx.lineTo(r.x - radius, r.y);
        ctx.closePath();
      } else {
        ctx.arc(r.x, r.y, Math.max(0.5, radius), 0, Math.PI * 2);
      }
      ctx.stroke();
    }

    // 2. 粒子火花
    for (const p of particles) {
      const t = p.elapsed / p.duration;
      const alpha = 1 - t * t;
      const size = p.size * (1 - t * 0.55);
      if (size <= 0.2 || alpha <= 0.02) continue;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = colors[p.colorKey] || colors.food;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.shape === 'star') {
        drawMiniStar(ctx, size * 1.35);
      } else if (p.shape === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(0, -size * 1.15);
        ctx.lineTo(size * 0.85, 0);
        ctx.lineTo(0, size * 1.15);
        ctx.lineTo(-size * 0.85, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. 得分与效果飘字
    for (const item of floatingTexts) {
      const t = item.elapsed / item.duration;
      const easedRise = 1 - Math.pow(1 - t, 2.2);
      const y = Math.max(item.minFinalY, item.y - item.riseDistance * easedRise);

      // 前 22% 弹性放大弹出，后 35% 柔和淡出
      let scale = 1;
      if (!reducedMotion && t < 0.22) {
        const popT = t / 0.22;
        scale = 0.72 + Math.sin(popT * Math.PI * 0.75) * 0.42;
      }
      const alpha = t > 0.62 ? Math.max(0, 1 - (t - 0.62) / 0.38) : 1;
      const fontSize = item.fontSize;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(item.x, y);
      ctx.scale(scale, scale);
      ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // 浅底描边确保飘字在任意壁纸、皮肤或障碍物上都清晰易读
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = colors.floatTextStroke || colors.board;
      ctx.strokeText(item.text, 0, 0);
      ctx.fillStyle = colors[item.colorKey] || colors.food;
      ctx.fillText(item.text, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  return {
    update,
    draw,
    clear,
    getShakeOffset,
    isReducedMotion: () => reducedMotion,
  };
}
