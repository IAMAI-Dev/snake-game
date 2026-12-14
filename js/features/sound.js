/**
 * 游戏音效
 *
 * 用 Web Audio API 实时合成短音，不使用任何音频文件（见 AGENTS.md 硬性约束）。
 * 只订阅游戏事件并播放提示音，不修改游戏数据，也不关心游戏规则。
 *
 * 浏览器要求“用户手势”之后才允许发声，所以音频上下文推迟到第一次开始游戏时创建，
 * 之后的吃食、碰撞等事件都发生在主循环里，直接复用同一个上下文。
 */

// 静音选择在本地存储里的键名：与 snake.rewards.v1 一样用点号分层，避免各模块撞名
const SOUND_STORAGE_KEY = 'snake.sound.muted';

// 上一版用过的键名：读取时兼容，写入后顺手清掉，避免两套键长期并存
const SOUND_LEGACY_STORAGE_KEY = 'snake-sound-muted';

// eat 事件的 foodType → 提示音名
const SOUND_EAT_TONES = Object.freeze({
  normal: 'eatNormal',
  bonus: 'eatBonus',
  speed: 'eatSpeed',
  shrink: 'eatShrink',
});

// gameover 事件的 reason → 提示音名
const SOUND_OVER_TONES = Object.freeze({
  wall: 'crashWall',
  self: 'crashSelf',
  obstacle: 'crashObstacle',
  win: 'win',
});

/**
 * 初始化音效
 * @param {EventBus} events 事件总线（见 events.js）
 * @param {object} config 配置对象，读取其中的 config.sound
 * @returns {{ isMuted: () => boolean }} 供调试与测试读取当前是否静音
 */
function setupSound(events, config) {
  const settings = config.sound;
  const toggle = document.getElementById('sound-toggle');
  let context = null;
  // 正在发声的音符；静音时靠它把声音立刻掐掉，而不是等它自己响完
  const playing = new Set();
  // 上下文挂起时同一时刻只等一次恢复，期间到来的提示音直接丢弃
  let resuming = false;

  /** 读取上次的静音选择；存储不可用时按“开启音效”处理 */
  function readMuted() {
    try {
      const saved = localStorage.getItem(SOUND_STORAGE_KEY) ?? localStorage.getItem(SOUND_LEGACY_STORAGE_KEY);
      return saved === 'true';
    } catch (error) {
      // 某些浏览器会限制 file:// 页面的存储，音效仍在当前页面可用。
      return false;
    }
  }

  let muted = readMuted();

  function saveMuted() {
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, String(muted));
      localStorage.removeItem(SOUND_LEGACY_STORAGE_KEY);
    } catch (error) {
      // 存储不可用时只在当前页面生效。
    }
  }

  /** 取得音频上下文；浏览器不支持或创建失败时返回 null，游戏照常运行 */
  function getContext() {
    if (context) return context;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    try {
      context = new AudioContextClass();
    } catch (error) {
      context = null;
    }
    return context;
  }

  /**
   * 尝试恢复被挂起的上下文（标签页切到后台再回来、或被系统打断时会出现）
   * @returns {Promise<boolean>} 恢复完成后上下文是否处于运行状态
   */
  function resumeContext(audio) {
    try {
      const resumed = audio.resume();
      // 旧版 Safari 的 resume() 不返回 Promise，只能按“已恢复”处理
      if (!resumed || typeof resumed.then !== 'function') return Promise.resolve(true);
      return resumed.then(() => audio.state === 'running', () => false);
    } catch (error) {
      return Promise.resolve(false);
    }
  }

  /**
   * 播放一个音符：振荡器 + 音量包络
   * 包络让音量从接近 0 快速升到主音量再衰减回 0，避免首尾出现“咔哒”爆音
   */
  function playNote(audio, note, startAt) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const endAt = startAt + note.seconds;
    // 音符很短时缩短起音时间，保证起音结束不晚于音符结束
    const attack = Math.min(settings.attackSeconds, note.seconds / 2);

    oscillator.type = note.wave || settings.defaultWave;
    oscillator.frequency.setValueAtTime(note.freq, startAt);

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(settings.volume, startAt + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, endAt);

    oscillator.connect(gain);
    gain.connect(audio.destination);

    // 记下正在发声的音符，播完由 onended 移除；静音时据此掐掉
    const voice = { oscillator, gain };
    playing.add(voice);
    oscillator.onended = () => playing.delete(voice);

    oscillator.start(startAt);
    oscillator.stop(endAt + 0.02);
  }

  /** 掐掉所有正在发声的音符：先快速淡出再停止，避免直接切断产生爆音 */
  function stopAll() {
    if (!context || playing.size === 0) return;
    const now = context.currentTime;
    for (const { oscillator, gain } of playing) {
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, settings.muteFadeSeconds);
        oscillator.stop(now + settings.muteFadeSeconds * 4);
      } catch (error) {
        // 已经播完或尚未开始的音符会抛错，忽略即可。
      }
    }
    playing.clear();
  }

  /** 在上下文运行状态下把一个提示音序列排进时间线 */
  function schedule(audio, notes) {
    if (muted) return;
    let startAt = audio.currentTime;
    for (const note of notes) {
      playNote(audio, note, startAt);
      startAt += note.seconds + settings.noteGapSeconds;
    }
  }

  /** 播放配置里的一个提示音序列；静音、不支持或没有对应配置时直接返回 */
  function play(name) {
    if (muted) return;
    const notes = settings.tones[name];
    if (!notes || notes.length === 0) return;

    const audio = getContext();
    if (!audio) return;

    // 上下文挂起时 currentTime 是冻结的：此时排的音符会全部挤在恢复后的同一瞬间。
    // 所以先等 resume() 完成再排；恢复期间到来的提示音直接丢弃，恢复失败也放弃这一声。
    if (audio.state !== 'running') {
      if (resuming) return;
      resuming = true;
      resumeContext(audio).then((resumed) => {
        resuming = false;
        if (resumed) schedule(audio, notes);
      });
      return;
    }
    schedule(audio, notes);
  }

  events.on('start', () => play('start'));
  events.on('pause', () => play('pause'));
  events.on('resume', () => play('resume'));
  events.on('eat', (state) => play(SOUND_EAT_TONES[state.foodType]));
  events.on('wall-protected', () => play('shield'));
  events.on('gameover', (state) => play(SOUND_OVER_TONES[state.reason]));

  if (toggle) {
    toggle.checked = !muted;

    // 鼠标 / 触摸点过开关后立刻让它失焦：否则焦点留在复选框上，
    // 之后按空格本想开始游戏，却会再次切换音效开关。
    // 键盘（Tab + 空格）操作时保留焦点，不影响无障碍使用。
    let usedPointer = false;
    toggle.addEventListener('pointerdown', () => {
      usedPointer = true;
    });
    toggle.addEventListener('change', () => {
      muted = !toggle.checked;
      saveMuted();
      // 静音要立刻生效：正在响的那一声也要掐掉，而不只是拦住后续发声
      if (muted) stopAll();
      if (usedPointer) {
        toggle.blur();
        usedPointer = false;
      }
    });
  }

  return { isMuted: () => muted };
}
