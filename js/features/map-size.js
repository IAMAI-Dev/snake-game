/**
 * 地图尺寸切换（小 / 中 / 大）
 *
 * 在设置区生成三个按钮，点击后把 MAP_SIZE_PRESETS 中对应预设的
 * 列数 / 行数写入 CONFIG，再重置游戏并同步画布尺寸。
 *
 * 当前生效的尺寸不再单独存一份状态，而是由 CONFIG.gridCols / gridRows
 * 反推，避免“按钮高亮”和“真实地图大小”不一致。
 */
function setupMapSize(game, renderer, config) {
  const container = document.getElementById('settings');
  const options = document.getElementById('map-size-options');
  if (!container || !options) return;

  // 棋盘元素：把当前尺寸写到 data-map-size 上，CSS 据此调整开始 / 结束菜单
  const board = document.querySelector('.board');

  // { small: <button>, medium: <button>, ... }
  const buttons = {};

  // 按 config.js 里的预设生成按钮，新增尺寸不需要改这里
  Object.entries(MAP_SIZE_PRESETS).forEach(([key, preset]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'segmented-button';
    button.textContent = preset.label;
    button.title = `地图 ${preset.gridCols} × ${preset.gridRows}`;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => applyMapSize(key));

    options.append(button);
    buttons[key] = button;
  });

  /** 找出与当前格子数匹配的尺寸名（配置被改坏时退回第一个预设） */
  function findActiveKey() {
    const keys = Object.keys(MAP_SIZE_PRESETS);
    const activeKey = keys.find((key) => {
      const preset = MAP_SIZE_PRESETS[key];
      return preset.gridCols === config.gridCols && preset.gridRows === config.gridRows;
    });
    return activeKey || keys[0];
  }

  /** 高亮当前生效的尺寸，并同步给棋盘，供 CSS 适配菜单大小 */
  function syncActiveButton() {
    const activeKey = findActiveKey();
    Object.entries(buttons).forEach(([key, button]) => {
      const isActive = key === activeKey;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });
    if (board) {
      board.dataset.mapSize = activeKey;
    }
  }

  /** 切换到指定尺寸 */
  function applyMapSize(key) {
    const preset = MAP_SIZE_PRESETS[key];
    if (!preset) return;
    // 点的就是当前尺寸：不做任何事，避免误触把正在进行的一局重置掉
    if (preset.gridCols === config.gridCols && preset.gridRows === config.gridRows) {
      return;
    }

    config.gridCols = preset.gridCols;
    config.gridRows = preset.gridRows;

    // 地图变小后蛇身旧坐标可能越界，直接重开一局最安全
    game.reset();
    renderer.resize();
    syncActiveButton();
  }

  syncActiveButton();
  // 控件生成完毕后再显示，避免页面加载时出现空白的设置行
  container.hidden = false;
}
