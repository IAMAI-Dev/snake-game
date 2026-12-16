/**
 * 程序入口
 *
 * 负责把各模块“组装”起来：
 *   1. 创建事件总线、界面、游戏、渲染器
 *   2. 订阅游戏事件来更新界面
 *   3. 绑定输入
 *   4. 启动主循环
 */
(function main() {
  const events = new EventBus();
  const ui = new GameUI();

  // 获取顶部的通用暂停按钮
  const pauseButton = document.getElementById('pause-button');

  // 统一更新暂停按钮 UI 状态的函数
  function updatePauseButton(status) {
    if (!pauseButton) return;
    if (status === GAME_STATUS.RUNNING) {
      pauseButton.disabled = false;
      pauseButton.textContent = '暂停';
      pauseButton.classList.remove('active');
    } else if (status === GAME_STATUS.PAUSED) {
      pauseButton.disabled = false;
      pauseButton.textContent = '继续';
      pauseButton.classList.add('active');
    } else {
      // READY 或 OVER 状态
      pauseButton.disabled = true;
      pauseButton.textContent = '暂停';
      pauseButton.classList.remove('active');
    }
  }

  // 上一次推进游戏逻辑的时间戳与上一渲染帧时间戳（毫秒），供主循环计时使用
  let lastTickTime = 0;
  let lastFrameTime = 0;

  // ---------- 订阅游戏事件 ----------
  // 注意：必须在创建 SnakeGame 之前订阅，因为游戏构造时就会触发一次 'reset'

  events.on('reset', (state) => {
    ui.updateScore(state.score);
    ui.showOverlay('贪吃蛇大作战', '准备好刷新最高分了吗？', '开始游戏', true);
    updatePauseButton(state.status); // ★ 新增：同步按钮状态
  });

  events.on('start', () => {
    ui.hideOverlay();
    lastTickTime = performance.now(); // 从开始时刻重新计时，避免第一步来得太快
    updatePauseButton(GAME_STATUS.RUNNING); // ★ 新增：同步按钮状态
  });

  events.on('pause', () => {
    ui.showOverlay('已暂停', '准备好后，点击继续游戏', '继续游戏');
    updatePauseButton(GAME_STATUS.PAUSED); // ★ 新增：同步按钮状态
  });

  events.on('resume', () => {
    ui.hideOverlay();
    lastTickTime = performance.now(); // 恢复时重新计时，避免暂停时间造成连续移动
    updatePauseButton(GAME_STATUS.RUNNING); // ★ 新增：同步按钮状态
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
    updatePauseButton(state.status); // ★ 新增：同步按钮状态
  });

  // ---------- 创建核心模块 ----------
  const canvas = document.getElementById('game-canvas');
  setupBestScore(events); // 必须在创建 SnakeGame 之前订阅，游戏构造时会触发一次 'reset'
  const effects = createEffects(events, CONFIG);
  const renderer = new Renderer(canvas, CONFIG, effects);
  const showRewardSkins = setupSkinPicker(document.getElementById('skin-picker'), renderer, CONFIG.rewards);
  const consumeWallProtection = setupRewards(events, renderer, showRewardSkins);
  const game = new SnakeGame(CONFIG, events, { consumeWallProtection });

  // ---------- 新增功能模块 ----------
  // 在 game 创建后接入：getGame 可以直接取得实例，面板暂停 / 恢复时无需延迟读取
  setupLeaderboard(events, { getGame: () => game });

  // ---------- 设置：地图尺寸切换（小 / 中 / 大） ----------
  setupMapSize(game, renderer, CONFIG);

  // ---------- 设置：游戏难度（低等 / 中等 / 高等） ----------
  setupDifficulty(game, CONFIG);
    // 主题选择在运行时读取 CSS 变量，必须在渲染器创建之后初始化
  setupTheme(renderer);

  // ---------- 设置：音效开关（音效本身通过订阅事件播放） ----------
  setupSound(events, CONFIG);
  setupLayout(game);

  // ---------- 绑定输入 ----------
  // 键盘、滑动、虚拟方向键共用同一个方向处理函数，
  // 保证三种输入方式在“准备态直接开始”“禁止掉头”等规则上完全一致
  function handleDirection(direction) {
    // 准备状态下按方向键可直接开始游戏
    if (game.status === GAME_STATUS.READY) {
      game.start();
    }
    game.setDirection(direction);
    return game.status === GAME_STATUS.RUNNING; // 返回 1(true) 表示开始长按计时
  }

  const keyboard = bindKeyboard({
    onDirection(direction) {
      return handleDirection(direction);
    },
    onConfirm() {
      game.start(); // 游戏进行中时调用无效果；结束后调用会自动重置并开始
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
    // ★ 新增：只有 RUNNING 状态才允许滑动，防误触开局
    isActive: () => game.status === GAME_STATUS.RUNNING,
  });

  // 虚拟方向键
  const touchPad = bindTouchPad(document.getElementById('touch-pad'), {
    onDirection: handleDirection,
    // ★ 新增：只有 RUNNING 状态才允许按键，防止在菜单遮罩显示时误点方向键直接开局
    isActive: () => game.status === GAME_STATUS.RUNNING,
  });

   // 清理各种状态（游戏结束、暂停、重置时），同时清空键盘、触控滑动、虚拟方向键三路的按住状态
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

  // ★ 新增：绑定顶部通用暂停按钮的点击事件
  if (pauseButton) {
    pauseButton.addEventListener('click', () => {
      if (game.status === GAME_STATUS.RUNNING) {
        game.pause();
      } else if (game.status === GAME_STATUS.PAUSED) {
        game.resume();
      }
    });
  }

  // ---------- 主循环 ----------
  // requestAnimationFrame 负责每帧绘制；基础间隔来自本局状态，长按方向键时临时加速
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
