/**
 * 本地排行榜（记录方向）
 *
 * 把每一局的成绩保存在 localStorage 中，最多展示前 N 名。
 * 只通过事件总线接入：
 *   - start    记录开局时间，用于计算本局用时
 *   - gameover 判断本局是否进入前 N 名：够格给出“保存成绩”入口，
 *              不够格则在遮罩上说明未进榜和当前门槛
 *
 * 游戏结束时不再自动弹出排行榜，避免打断“再来一局”；
 * 玩家点结束遮罩上的“保存成绩”按钮或顶部的“排行榜”按钮时才打开弹窗。
 * 不修改 game.js 的规则，也不碰 Canvas 绘制。
 *
 * 面板打开时会通过 options.getGame() 暂停游戏，关闭时再恢复；
 * main.js 在 game 创建后调用本模块，传的是“取 game 的函数”，避免直接耦合实例。
 *
 * 记录中额外保存本局的 difficulty / mapSize（旧记录可以没有这两个字段）；
 * 用时统计会扣除暂停时间，避免暂停越久成绩越差。
 */

// 存储键带版本号：以后数据结构变化时可以兼容旧数据
const LEADERBOARD_STORAGE_KEY = 'snake.leaderboard.v1';

/**
 * 初始化排行榜
 * @param {EventBus} events 事件总线
 * @param {object} [options]
 * @param {() => SnakeGame | null} [options.getGame] 获取游戏实例的函数
 */
function setupLeaderboard(events, options) {
  const getGame = (options && options.getGame) || (() => null);
  const panel = document.getElementById('leaderboard');
  const titleElement = document.getElementById('leaderboard-title');
  const listElement = document.getElementById('leaderboard-list');
  const emptyElement = document.getElementById('leaderboard-empty');
  const formElement = document.getElementById('record-form');
  const scoreElement = document.getElementById('record-score');
  const nameInput = document.getElementById('record-name');
  const skipButton = document.getElementById('record-skip');
  const openButton = document.getElementById('leaderboard-button');
  const closeButton = document.getElementById('leaderboard-close');
  const clearButton = document.getElementById('leaderboard-clear');
  const startButton = document.getElementById('start-button');
  const saveButton = document.getElementById('leaderboard-save-button');
  const hintElement = document.getElementById('leaderboard-hint');
  const errorElement = document.getElementById('leaderboard-error');
  const mainElement = document.querySelector('main');

  // 任何一个元素缺失都直接返回，避免一个模块报错拖垮整个游戏
  if (!panel || !listElement || !formElement || !nameInput) {
    console.warn('[排行榜] 页面结构不完整，模块未启用');
    return;
  }

  const size = CONFIG.leaderboardSize || 10;

  let records = readRecords();
  let pendingResult = null; // 等待保存的本局成绩
  let startTime = 0; // 本局开始时间（performance.now 的时间戳）
  let currentMode = 'list'; // 'list' 浏览榜单 | 'submit' 填写昵称
  let pausedByPanel = false; // 面板打开时是否由面板暂停了游戏
  let pausedAt = 0; // 当前暂停段的开始时间
  let pausedTotal = 0; // 本局累计暂停时长（毫秒）

  // ---------- 数据读写 ----------

  /** 从 localStorage 读取榜单，数据损坏时回退为空数组 */
  function readRecords() {
    try {
      const raw = localStorage.getItem(LEADERBOARD_STORAGE_KEY);
      if (!raw) return [];
      const data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data
        .filter((item) => item && typeof item.name === 'string' && Number.isFinite(item.score))
        .sort(compareRecords)
        .slice(0, size);
    } catch (error) {
      console.warn('[排行榜] 读取本地记录失败：', error);
      return [];
    }
  }

  /**
   * 写入 localStorage；空榜单直接删除键，避免留下空数组。
   * 返回是否成功：失败时必须让界面提示用户，不能假装已经保存。
   */
  function writeRecords(list) {
    try {
      if (list.length === 0) {
        localStorage.removeItem(LEADERBOARD_STORAGE_KEY);
      } else {
        localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(list));
      }
      return true;
    } catch (error) {
      console.warn('[排行榜] 写入本地记录失败：', error);
      return false;
    }
  }

  /** 分数高的在前；分数相同则先达成的在前 */
  function compareRecords(a, b) {
    if (b.score !== a.score) return b.score - a.score;
    return (a.ts || 0) - (b.ts || 0);
  }

  // ---------- 界面 ----------

  /** 重新渲染列表与空状态 */
  function render() {
    listElement.textContent = '';

    records.forEach((record, index) => {
      const item = document.createElement('li');
      item.className = 'leaderboard-item';

      const rank = document.createElement('span');
      rank.className = 'leaderboard-rank';
      rank.textContent = String(index + 1);

      const name = document.createElement('span');
      name.className = 'leaderboard-name';
      // 用 textContent 而不是 innerHTML，昵称里有 < > 也不会出问题
      name.textContent = record.name;

      const score = document.createElement('span');
      score.className = 'leaderboard-score';
      score.textContent = record.score + ' 分';

      const meta = document.createElement('span');
      meta.className = 'leaderboard-meta';
      const metaParts = [
        '长度 ' + (record.length || 0),
        '用时 ' + formatDuration(record.duration),
      ];
      const modeLabel = formatMode(record);
      if (modeLabel) metaParts.push(modeLabel);
      metaParts.push(formatDate(record.ts));
      meta.textContent = metaParts.join(' · ');

      item.append(rank, name, score, meta);
      listElement.appendChild(item);
    });

    const isEmpty = records.length === 0;
    // 提交昵称时即使榜单还是空的，也不显示“先玩一局”的空态文案
    emptyElement.hidden = !isEmpty || currentMode === 'submit';
    listElement.hidden = isEmpty;
  }

  /** 本局分数不够进榜时，在结束遮罩上说明原因和门槛 */
  function showMissHint(score) {
    if (!hintElement) return;
    if (score <= 0) {
      hintElement.textContent = '本局 0 分，0 分不计入排行榜';
    } else if (records.length >= size) {
      // 平分也不进榜：必须严格超过第 10 名，所以文案要说明“需超过”
      hintElement.textContent = '本局 ' + score + ' 分，需超过第 ' + size +
        ' 名 ' + records[size - 1].score + ' 分才能入榜';
    } else {
      hintElement.textContent = '本局 ' + score + ' 分，未进入 TOP ' + size;
    }
    hintElement.hidden = false;
  }

  /** 收起“未进榜”提示 */
  function hideHint() {
    if (!hintElement) return;
    hintElement.hidden = true;
    hintElement.textContent = '';
  }

  /** 在面板内显示保存失败原因，保留表单让玩家重试 */
  function showError(message) {
    if (!errorElement) return;
    errorElement.textContent = message;
    errorElement.hidden = false;
  }

  /** 收起保存失败提示 */
  function hideError() {
    if (!errorElement) return;
    errorElement.hidden = true;
    errorElement.textContent = '';
  }

  /** 把“保存本局成绩”入口放回结束遮罩（有等待保存的成绩时才显示） */
  function showSaveEntry() {
    if (!saveButton || !pendingResult) return;
    saveButton.textContent = '保存 ' + pendingResult.score + ' 分到排行榜';
    saveButton.hidden = false;
  }

  /** 列表内容超出可视高度时加底部渐隐，提示还能继续滚动 */
  function updateListFade() {
    if (!listElement) return;
    // 空榜单时列表是隐藏的，没有可视高度，渐隐也要一并去掉
    if (listElement.hidden) {
      listElement.classList.remove('is-scrollable');
      return;
    }
    if (listElement.scrollHeight > listElement.clientHeight) {
      listElement.classList.add('is-scrollable');
    } else {
      listElement.classList.remove('is-scrollable');
    }
  }

  /** 面板是模态的：打开时让主页面不可聚焦 / 不可点击，关闭后恢复 */
  function setPageInert(inert) {
    if (mainElement) mainElement.inert = Boolean(inert);
  }

  /** 面板内当前可聚焦的元素，供 Tab 循环使用 */
  function getFocusableElements() {
    const selector = 'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])';
    return Array.from(panel.querySelectorAll(selector)).filter((element) => {
      if (element.disabled) return false;
      if (element.closest('[hidden]')) return false;
      return element.tabIndex !== -1;
    });
  }

  /** 收起面板并清掉提交态；不处理待保存成绩与暂停恢复 */
  function hidePanel() {
    panel.classList.add('is-hidden');
    panel.classList.remove('is-submit');
    formElement.hidden = true;
    currentMode = 'list';
    if (startButton) startButton.disabled = false;
    hideError();
    setPageInert(false);
    releaseFocus();
  }

  /**
   * 打开面板
   * @param {'list' | 'submit'} mode submit 模式会显示昵称输入框
   */
  function openPanel(mode) {
    currentMode = mode;
    pauseGame(); // 浏览榜单时不应该让蛇在背后继续跑
    hideError();
    panel.classList.remove('is-hidden');
    if (mode === 'submit') {
      panel.classList.add('is-submit');
    } else {
      panel.classList.remove('is-submit');
    }
    // 禁用底下的“开始 / 重新开始”按钮；配合 inert 与 Tab 循环，
    // 焦点不会跑到背景设置上，也就不会在填昵称时把游戏重置
    if (startButton) startButton.disabled = true;
    // 面板打开时先把入口收起来；浏览模式关闭后还会放回去，不算放弃成绩
    if (saveButton) saveButton.hidden = true;
    formElement.hidden = mode !== 'submit';
    setPageInert(true);

    if (mode === 'submit' && pendingResult) {
      titleElement.textContent = '本局 ' + pendingResult.score + ' 分，进入 TOP ' + size;
      scoreElement.textContent = String(pendingResult.score);
      nameInput.value = '';
      nameInput.focus();
    } else {
      titleElement.textContent = '排行榜 TOP ' + size;
      panel.focus();
    }

    render();
    updateListFade();
  }

  /**
   * 关闭面板。
   * 从浏览模式关闭不算放弃成绩（只把保存入口放回结束遮罩），
   * 只有在提交昵称时关闭才丢弃本局待保存的成绩。
   */
  function closePanel() {
    const discardPending = currentMode === 'submit';
    hidePanel();
    if (discardPending) {
      pendingResult = null;
      if (saveButton) saveButton.hidden = true;
    } else {
      showSaveEntry();
    }
    resumeGame();
  }

  /** 打开面板时暂停游戏；只在“进行中”生效，游戏结束时不处理 */
  function pauseGame() {
    const game = getGame();
    if (!game || game.status !== GAME_STATUS.RUNNING) return;
    pausedByPanel = true;
    game.pause();
  }

  /** 关闭面板时只恢复“被面板暂停”的游戏，避免误恢复玩家自己按 P 暂停的局 */
  function resumeGame() {
    if (!pausedByPanel) return;
    pausedByPanel = false;
    const game = getGame();
    if (game && game.status === GAME_STATUS.PAUSED) {
      game.resume();
    }
  }

  /** 把焦点从面板移走：否则空格会被“已隐藏的按钮”吃掉，游戏无法重新开始 */
  function releaseFocus() {
    const active = document.activeElement;
    if (!active) return;
    if (active === panel || panel.contains(active)) {
      active.blur();
    }
  }

  /** 本局分数是否够进榜 */
  function canEnter(score) {
    if (score <= 0) return false;
    if (records.length < size) return true;
    return score > records[size - 1].score;
  }

  /** 保存本局成绩 */
  function savePendingResult() {
    if (!pendingResult) return;

    // 按字符（而不是 UTF-16 单元）截断，避免把 emoji 昵称切成半个乱码
    const name = Array.from((nameInput.value || '').trim()).slice(0, 10).join('') || '玩家';

    // 先重新读取，避免另一个标签页在这期间写入的记录被整体覆盖；
    // 写入未成功时回退旧数组，表单和待保存成绩都保留，玩家可以重试
    const previousRecords = records;
    records = readRecords();
    const nextRecords = records.concat({
      name: name,
      score: pendingResult.score,
      length: pendingResult.length,
      duration: pendingResult.duration,
      difficulty: pendingResult.difficulty,
      mapSize: pendingResult.mapSize,
      ts: Date.now(),
    });
    nextRecords.sort(compareRecords);
    const trimmedRecords = nextRecords.slice(0, size);

    if (!writeRecords(trimmedRecords)) {
      records = previousRecords;
      showError('保存失败：本次成绩未能写入本地存储，请检查浏览器存储空间或隐私设置后重试。');
      return;
    }
    records = trimmedRecords;
    hideError();

    pendingResult = null;
    formElement.hidden = true;
    if (saveButton) saveButton.hidden = true;
    panel.classList.remove('is-submit');
    currentMode = 'list';
    titleElement.textContent = '排行榜 TOP ' + size;
    render();
    updateListFade();
    panel.focus();
  }

  /** 秒数 → m:ss */
  function formatDuration(seconds) {
    const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    return minutes + ':' + String(rest).padStart(2, '0');
  }

  /** 难度 / 地图键 → 展示文案；旧记录没有这两个字段时返回空字符串 */
  function formatMode(record) {
    const difficulty = typeof DIFFICULTY_PRESETS !== 'undefined' && record.difficulty
      ? DIFFICULTY_PRESETS[record.difficulty]
      : null;
    const mapSize = typeof MAP_SIZE_PRESETS !== 'undefined' && record.mapSize
      ? MAP_SIZE_PRESETS[record.mapSize]
      : null;
    const parts = [];
    if (difficulty) parts.push(difficulty.label);
    if (mapSize) parts.push(mapSize.label + '地图');
    return parts.join(' · ');
  }

  /** 时间戳 → MM-DD HH:mm；存储里混进坏数据时显示占位符而不是 NaN */
  function formatDate(ts) {
    const date = new Date(ts);
    if (!ts || Number.isNaN(date.getTime())) return '—';
    const pad = (value) => String(value).padStart(2, '0');
    return pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
      ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  // ---------- 事件与交互 ----------

  events.on('reset', () => {
    // 重置（重开、改地图尺寸等）后，上一局的提示和待保存成绩都失效；
    // 面板如果还开着，要一起收起，不能留下一个点保存没反应的提交表单
    pendingResult = null;
    if (saveButton) saveButton.hidden = true;
    startTime = 0;
    pausedAt = 0;
    pausedTotal = 0;
    pausedByPanel = false;
    hideHint();
    hidePanel();
  });

  events.on('start', () => {
    startTime = performance.now();
    pausedAt = 0;
    pausedTotal = 0;
    pausedByPanel = false;
    // 新的一局开始，收起可能还开着的面板并解除背景 inert
    hidePanel();
    pendingResult = null;
    if (saveButton) saveButton.hidden = true;
    hideHint(); // 新一局开始，上一局的“未进榜”提示不能留在遮罩上
  });

  events.on('pause', () => {
    // 记录暂停起点：玩家自己暂停、打开排行榜、浏览器切走都走这个事件
    if (!pausedAt) pausedAt = performance.now();
  });

  events.on('resume', () => {
    // 累加暂停时长，本局用时中扣除
    if (!pausedAt) return;
    pausedTotal += performance.now() - pausedAt;
    pausedAt = 0;
  });

  events.on('gameover', (state) => {
    const now = performance.now();
    const currentPause = pausedAt ? now - pausedAt : 0;
    const duration = startTime > 0
      ? Math.max(0, Math.round((now - startTime - pausedTotal - currentPause) / 1000))
      : 0;
    startTime = 0;
    pausedAt = 0;
    pausedTotal = 0;

    if (!canEnter(state.score)) {
      // 分数不够进榜时也要给反馈，否则玩家会以为保存失败
      pendingResult = null; // 本局没进榜，不能把上一局待保存的成绩留在入口里
      if (saveButton) saveButton.hidden = true;
      showMissHint(state.score);
      return;
    }

    hideHint();
    const board = document.querySelector('.board');
    pendingResult = {
      score: state.score,
      length: state.snake.length,
      duration: duration,
      difficulty: CONFIG.difficulty,
      mapSize: board ? board.dataset.mapSize : 'medium',
    };
    // 不自动打开弹窗：先把“保存成绩”入口挂到结束遮罩上，玩家想看榜单再点顶部按钮
    showSaveEntry();
  });

  openButton.addEventListener('click', () => openPanel('list'));

  if (saveButton) {
    saveButton.addEventListener('click', () => {
      if (!pendingResult) return;
      openPanel('submit');
    });
  }
  closeButton.addEventListener('click', closePanel);

  skipButton.addEventListener('click', () => {
    // 点“跳过”才算主动放弃本局成绩
    pendingResult = null;
    currentMode = 'list';
    hideError();
    formElement.hidden = true;
    panel.classList.remove('is-submit');
    if (saveButton) saveButton.hidden = true;
    titleElement.textContent = '排行榜 TOP ' + size;
    render();
    updateListFade();
    panel.focus();
  });

  formElement.addEventListener('submit', (event) => {
    event.preventDefault(); // 阻止表单默认的页面刷新
    savePendingResult();
  });

  clearButton.addEventListener('click', () => {
    if (records.length === 0) return;
    if (!window.confirm('确定清空全部本地记录吗？')) return;
    // 清空也走同一套写入结果判断：失败时不能把界面先清空成“已清空”
    if (!writeRecords([])) {
      showError('清空失败：浏览器本地存储不可用，请检查浏览器设置后重试。');
      return;
    }
    records = [];
    hideError();
    render();
    updateListFade(); // 清空后列表不再溢出，去掉底部渐隐
    hideHint(); // 门槛已变化，旧的“第 10 名 x 分”不能继续显示
  });

  // 模态焦点循环：Tab / Shift+Tab 只在面板内移动，不能跑到背景下拉框
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const focusables = getFocusableElements();
    if (focusables.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || active === panel) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last) {
      event.preventDefault();
      first.focus();
    }
  });

  // inert 在旧浏览器里可能不生效：焦点被脚本移到面板外时拉回来
  document.addEventListener('focusin', (event) => {
    if (panel.classList.contains('is-hidden')) return;
    if (panel.contains(event.target)) return;
    panel.focus();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.classList.contains('is-hidden')) {
      event.preventDefault();
      // 同一次按键还会冒泡到 window 的 input.js：不拦住的话，面板刚关闭、
      // 游戏刚恢复，Esc 又会被当成暂停键，游戏立刻停住
      event.stopPropagation();
      closePanel();
    }
  });

  render();
}
