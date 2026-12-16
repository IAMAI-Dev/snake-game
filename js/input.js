/**
 * 键盘输入
 *
 * 把按键转换为“方向”或“确认”两类动作，再交给 main.js 处理。
 * 使用 event.code（物理按键），不受中文输入法和大小写影响。
 * 扩展点：实现移动端触控 / 滑动操作时，可新建 touch-input.js，调用同样的回调。
 */

// 按键 → 方向
const KEY_DIRECTION_MAP = Object.freeze({
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
});

// 用于“开始 / 重新开始”的按键
const CONFIRM_KEYS = Object.freeze(['Space', 'Enter']);
const PAUSE_KEYS = Object.freeze(['KeyP', 'Escape']);

/**
 * 绑定键盘事件
 * @param {object} handlers
 * @param {(direction: string) => boolean} handlers.onDirection 按下方向键时调用，返回是否正在游戏中
 * @param {() => void} handlers.onConfirm 按下确认键时调用
 * @param {() => void} handlers.onPause 按下暂停键时调用
 */
function bindKeyboard({ onDirection, onConfirm, onPause }) {
  const heldKeys = new Map();
  const clearHeldKeys = () => heldKeys.clear();

  window.addEventListener('keydown', (event) => {
    // 焦点在带 data-ignore-keys 的面板内（例如填写排行榜昵称），或该面板正打开时，
    // 都不当作游戏操作；否则面板打开后按 P 会让游戏在面板背后继续跑。
    const openPanel = document.querySelector('[data-ignore-keys]:not(.is-hidden)');
    if (openPanel) return;
    if (event.target && typeof event.target.closest === 'function' && event.target.closest('[data-ignore-keys]')) {
      return;
    }

    // 下拉框保留原生方向键和确认键，WASD 仍交给游戏。
    if (event.target instanceof HTMLSelectElement &&
      (event.code.startsWith('Arrow') || CONFIRM_KEYS.includes(event.code))) return;

    const direction = KEY_DIRECTION_MAP[event.code];
    if (direction) {
      event.preventDefault(); // 阻止方向键滚动页面
      // 系统自动重复不改变转向队列，也不重置长按计时。
      if (!event.repeat && onDirection(direction)) {
        heldKeys.set(event.code, performance.now());
      }
      return;
    }

    if (CONFIRM_KEYS.includes(event.code)) {
      // 设置区的按钮和折叠面板使用自己的原生键盘操作。
      if (event.target.closest?.('#sidebar, .header button')) return;
      event.preventDefault(); // 阻止空格滚动页面 / 重复触发按钮点击
      onConfirm();
      return;
    }

    if (PAUSE_KEYS.includes(event.code)) {
      event.preventDefault();
      if (event.repeat) return; // 长按产生的重复 keydown 不应反复切换暂停状态
      onPause();
    }
  });

  window.addEventListener('keyup', (event) => heldKeys.delete(event.code));
  window.addEventListener('blur', clearHeldKeys);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearHeldKeys();
  });

  return {
    clearHeldKeys,
    isBoosting(direction, now) {
      for (const [code, pressedAt] of heldKeys) {
        if (KEY_DIRECTION_MAP[code] === direction && now - pressedAt >= CONFIG.boostHoldMs) {
          return true;
        }
      }
      return false;
    },
  };
}
