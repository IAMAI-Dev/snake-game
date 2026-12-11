/**
 * 程序入口
 */
(function main() {
  const events = new EventBus();
  const ui = new GameUI();

  let lastTickTime = 0;
  let lastFrameTime = 0;

  // ---------- 订阅游戏事件 ----------
  events.on('reset', (state) => {
    ui.updateScore(state.score);
    ui.showOverlay('贪吃蛇大作战', '准备好刷新最高分了吗', '开始游戏');
  });

  events.on('start', () => {
    ui.hideOverlay();
    lastTickTime = performance.now();
  });

  events.on('pause', () => {
    ui.showOverlay('已暂停', '按 P 或 Esc 继续', '继续游戏');
  });

  events.on('resume', () => {
    ui.hideOverlay();
    lastTickTime = performance.now();
  });

  events.on('eat', (state) => {
    ui.updateScore(state.score);
  });

  events.on('gameover', (state) => {
    const titleMap = {
      win: '你赢了！',
      obstacle: '撞到障碍物了',
    };
    const title = titleMap[state.reason] || '游戏结束';
    ui.showOverlay(title, `本局得分：${state.score}`, '重新开始');
  });

  // ---------- 创建核心模块 ----------
  const canvas = document.getElementById('game-canvas');
  setupBestScore(events);
  const effects = createEffects(events, CONFIG);
  const renderer = new Renderer(canvas, CONFIG, effects);
  const showRewardSkins = setupSkinPicker(document.getElementById('skin-picker'), renderer, CONFIG.rewards);
  const consumeWallProtection = setupRewards(events, renderer, showRewardSkins);
  const game = new SnakeGame(CONFIG, events, { consumeWallProtection });

  setupMapSize(game, renderer, CONFIG);
  setupDifficulty(game, CONFIG);
  setupTheme(renderer);

  // ---------- 绑定输入 ----------
  function handleDirection(direction) {
    if (game.status === GAME_STATUS.READY) {
      game.start();
    }
    game.setDirection(direction);
    return game.status === GAME_STATUS.RUNNING; // 返回状态供长按判定使用
  }

  const keyboard = bindKeyboard({
    onDirection(direction) {
      return handleDirection(direction);
    },
    onConfirm() {
      game.start();
    },
    onPause() {
      if (game.status === GAME_STATUS.RUNNING) {
        game.pause();
      } else if (game.status === GAME_STATUS.PAUSED) {
        game.resume();
      }
    },
  });

  // 触控滑动
  const touchSwipe = bindTouch(document.querySelector('.board'), {
    onDirection: handleDirection,
    threshold: CONFIG.swipeThreshold,
  });

  // 虚拟方向键
  const touchPad = bindTouchPad(document.getElementById('touch-pad'), {
    onDirection: handleDirection,
  });

  // 清理各种状态（游戏结束、暂停、重置时）
  const clearAllHeld = () => {
    keyboard.clearHeldKeys();
    touchSwipe.clearHeld();
    touchPad.clearHeld();
  };
  events.on('gameover', clearAllHeld);
  events.on('pause', clearAllHeld);
  events.on('reset', clearAllHeld);

  ui.onStartClick(() => {
    if (game.status === GAME_STATUS.PAUSED) {
      game.resume();
    } else {
      game.start();
    }
  });

  // ---------- 主循环 ----------
  function loop(now) {
    const deltaMs = lastFrameTime === 0 ? 16 : now - lastFrameTime;
    lastFrameTime = now;

    const baseTickInterval = game.getTickInterval();
    // 合并三路输入的加速判定
    const isBoosting = keyboard.isBoosting(game.direction, now) || 
                       touchSwipe.isBoosting(game.direction, now) || 
                       touchPad.isBoosting(game.direction, now);
                       
    const tickInterval = isBoosting
      ? Math.min(baseTickInterval, CONFIG.boostTickInterval)
      : baseTickInterval;
      
    if (now - lastTickTime >= tickInterval) {
      game.update();
      lastTickTime = now;
    }
    const state = game.getState();
    effects.update(deltaMs, { state, isBoosting, now });
    renderer.draw(state, now);
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();