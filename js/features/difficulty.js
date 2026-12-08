/**
 * 游戏难度切换（简单 / 普通 / 困难）
 *
 * 三个难度只对应不同的 tickInterval：蛇每移动一格的时间间隔。
 * 主循环每帧都会读取 CONFIG.tickInterval，所以切换后立即生效，不需要重置游戏。
 *
 * 与地图尺寸一样，当前难度不单独保存，而是由 tickInterval 反推，
 * 避免“按钮高亮”和“真实速度”不一致。
 */
function setupDifficulty(config) {
  const container = document.getElementById('settings');
  const options = document.getElementById('difficulty-options');
  if (!container || !options) return;

  // { easy: <button>, normal: <button>, ... }
  const buttons = {};

  // 按 config.js 里的预设生成按钮，新增难度不需要改这里
  Object.entries(DIFFICULTY_PRESETS).forEach(([key, preset]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'segmented-button';
    button.textContent = preset.label;
    button.title = `每格 ${preset.tickInterval} 毫秒`;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => applyDifficulty(key));

    options.append(button);
    buttons[key] = button;
  });

  /** 找出与当前 tickInterval 匹配的难度名（配置被改坏时退回第一个预设） */
  function findActiveKey() {
    const keys = Object.keys(DIFFICULTY_PRESETS);
    const activeKey = keys.find(
      (key) => DIFFICULTY_PRESETS[key].tickInterval === config.tickInterval,
    );
    return activeKey || keys[0];
  }

  /** 高亮当前生效的难度 */
  function syncActiveButton() {
    const activeKey = findActiveKey();
    Object.entries(buttons).forEach(([key, button]) => {
      const isActive = key === activeKey;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });
  }

  /** 切换到指定难度 */
  function applyDifficulty(key) {
    const preset = DIFFICULTY_PRESETS[key];
    if (!preset) return;
    // 点的就是当前难度：不做任何事，也避免正在进行的一局被无谓打断
    if (preset.tickInterval === config.tickInterval) {
      return;
    }

    // 主循环每帧读取 tickInterval，所以这里改完立即生效，不需要 game.reset()
    config.tickInterval = preset.tickInterval;
    syncActiveButton();
  }

  syncActiveButton();
  // 控件生成完毕后再显示，避免页面加载时出现空白的设置行
  container.hidden = false;
}
