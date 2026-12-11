/**
 * 游戏难度切换（低等 / 中等 / 高等 / 地狱）
 *
 * 四个难度分别控制三件事：
 *   - 低等：速度最慢、可以穿墙、没有障碍物；
 *   - 中等：撞墙即死、没有障碍物；
 *   - 高等：中等速度、撞墙即死、场上出现障碍物；
 *   - 地狱：高等基础上，吃苹果会移动障碍物，并出现加速 / 缩短果实。
 *
 * 穿墙、障碍物和特殊果实都会改变本局规则，所以切换难度后直接重开一局。
 */
function setupDifficulty(game, config) {
  const container = document.getElementById('settings');
  const select = document.getElementById('difficulty-select');
  if (!container || !select) return;

  // 根据预设生成选项，以后新增难度不需要改这里
  Object.entries(DIFFICULTY_PRESETS).forEach(([key, preset]) => {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = preset.label;
    select.append(option);
  });

  /** 生成下拉框的悬停提示，说明该难度的规则与分值 */
  function describePreset(preset) {
    const score = `普通苹果 +${preset.scorePerFood} 分，金苹果 +${preset.bonusFoodScore} 分`;
    if (preset.wrapWalls) {
      return `${preset.label}：可穿墙，无障碍物，${score}`;
    }
    const rules = ['撞墙结束', score];
    if (preset.obstaclesEnabled) rules.push('有障碍物');
    if (preset.moveObstaclesOnEat) rules.push('苹果会换障碍物位置');
    if (preset.specialFoodEnabled) rules.push('有加速 / 缩短果实');
    return `${preset.label}：${rules.join('，')}`;
  }

  /** 让下拉框与当前难度保持一致 */
  function syncSelect() {
    select.value = config.difficulty;
    const preset = DIFFICULTY_PRESETS[config.difficulty];
    select.title = preset ? describePreset(preset) : '';
  }

  /** 切换到指定难度，并同步速度 / 穿墙 / 障碍物配置 */
  function applyDifficulty(key) {
    const preset = DIFFICULTY_PRESETS[key];
    if (!preset || config.difficulty === key) {
      syncSelect();
      return;
    }

    config.difficulty = key;
    config.tickInterval = preset.tickInterval;
    config.wrapWalls = preset.wrapWalls;
    config.obstaclesEnabled = preset.obstaclesEnabled;
    config.moveObstaclesOnEat = preset.moveObstaclesOnEat;
    config.specialFoodEnabled = preset.specialFoodEnabled;
    config.scorePerFood = preset.scorePerFood;
    config.bonusFoodScore = preset.bonusFoodScore;

    // 穿墙 / 障碍物 / 特殊果实都会影响本局规则，直接重开一局最安全
    game.reset();
    syncSelect();
  }

  select.addEventListener('change', () => applyDifficulty(select.value));

  syncSelect();
  // 选项生成完毕后再显示，避免页面加载时出现空白的设置行
  container.hidden = false;
}
