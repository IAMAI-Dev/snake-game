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

  // 上一次推进游戏逻辑的时间戳（毫秒），供主循环计时使用
  let lastTickTime = 0;

  // ---------- 订阅游戏事件 ----------
  // 注意：必须在创建 SnakeGame 之前订阅，因为游戏构造时就会触发一次 'reset'

  events.on('reset', (state) => {
    ui.updateScore(state.score);
    ui.showOverlay('贪吃蛇', '按 空格键 或 方向键 开始', '开始游戏');
  });

  events.on('start', () => {
    ui.hideOverlay();
    lastTickTime = performance.now(); // 从开始时刻重新计时，避免第一步来得太快
  });

  events.on('eat', (state) => {
    ui.updateScore(state.score);
  });

  events.on('gameover', (state) => {
    const title = state.reason === 'win' ? '你赢了！' : '游戏结束';
    ui.showOverlay(title, `本局得分：${state.score}`, '重新开始');
  });

  // ---------- 创建核心模块 ----------
  const canvas = document.getElementById('game-canvas');
  const game = new SnakeGame(CONFIG, events);
  const renderer = new Renderer(canvas, CONFIG);

  // ---------- 绑定输入 ----------
  const keyboard = bindKeyboard({
    onDirection(direction) {
      // 准备状态下按方向键可直接开始游戏
      if (game.status === GAME_STATUS.READY) {
        game.start();
      }
      game.setDirection(direction);
      return game.status === GAME_STATUS.RUNNING;
    },
    onConfirm() {
      game.start(); // 游戏进行中时调用无效果；结束后调用会自动重置并开始
    },
  });
  events.on('gameover', keyboard.clearHeldKeys);

  ui.onStartClick(() => game.start());

  // ---------- 主循环 ----------
  // requestAnimationFrame 负责每帧绘制；每帧按当前按键状态选择移动间隔。
  function loop(now) {
    const tickInterval = keyboard.isBoosting(game.direction, now)
      ? Math.min(CONFIG.tickInterval, CONFIG.boostTickInterval)
      : CONFIG.tickInterval;
    if (now - lastTickTime >= tickInterval) {
      game.update();
      lastTickTime = now;
    }
    renderer.draw(game.getState());
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
