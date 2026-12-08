/**
 * 地图尺寸切换（小 / 中 / 大）
 *
 * 在设置区生成下拉框，选择后把 MAP_SIZE_PRESETS 中对应预设的
 * 列数 / 行数写入 CONFIG，再重置游戏并同步画布尺寸。
 *
 * 当前生效的尺寸不单独存状态，而是由 CONFIG.gridCols / gridRows
 * 反推，避免“下拉框显示”和“真实地图大小”不一致。
 */
function setupMapSize(game, renderer, config) {
  const container = document.getElementById('settings');
  const select = document.getElementById('map-size-select');
  if (!container || !select) return;

  // 棋盘元素：把当前尺寸写到 data-map-size 上，CSS 据此调整开始 / 结束菜单
  const board = document.querySelector('.board');

  // 按 config.js 里的预设生成选项，新增尺寸不需要改这里
  Object.entries(MAP_SIZE_PRESETS).forEach(([key, preset]) => {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = preset.label;
    select.append(option);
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

  /** 让下拉框和棋盘 data 属性与当前尺寸保持一致 */
  function syncSelect() {
    const activeKey = findActiveKey();
    select.value = activeKey;
    if (board) {
      board.dataset.mapSize = activeKey;
    }
  }

  /** 切换到指定尺寸 */
  function applyMapSize(key) {
    const preset = MAP_SIZE_PRESETS[key];
    if (!preset) {
      syncSelect();
      return;
    }
    // 选中的就是当前尺寸：不做任何事，避免误触把正在进行的一局重置掉
    if (preset.gridCols === config.gridCols && preset.gridRows === config.gridRows) {
      syncSelect();
      return;
    }

    config.gridCols = preset.gridCols;
    config.gridRows = preset.gridRows;

    // 地图变小后蛇身旧坐标可能越界，直接重开一局最安全
    game.reset();
    renderer.resize();
    syncSelect();
  }

  select.addEventListener('change', () => applyMapSize(select.value));

  syncSelect();
  // 选项生成完毕后再显示，避免页面加载时出现空白的设置行
  container.hidden = false;
}
