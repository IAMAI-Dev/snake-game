/**
 * 游戏音效
 *
 * 用 Web Audio API 实时合成短音，不使用任何音频文件（见 AGENTS.md 硬性约束）。
 * 只订阅游戏事件并播放提示音，不修改游戏数据，也不关心游戏规则。
 *
 * 浏览器要求“用户手势”之后才允许发声，所以音频上下文推迟到第一次开始游戏时创建，
 * 之后的吃食、碰撞等事件都发生在主循环里，直接复用同一个上下文。
 */

// 静音选择在本地存储里的键名
const SOUND_STORAGE_KEY = 'snake-sound-muted';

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

  /** 读取上次的静音选择；存储不可用时按“开启音效”处理 */
  function readMuted() {
    try {
      return localStorage.getItem(SOUND_STORAGE_KEY) === 'true';
    } catch (error) {
      // 某些浏览器会限制 file:// 页面的存储，音效仍在当前页面可用。
      return false;
    }
  }

  let muted = readMuted();

  function saveMuted() {
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, String(muted));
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

  /** 标签页切到后台再回来时上下文可能被挂起，播放前确保它处于运行状态 */
  function resumeContext(audio) {
    if (audio.state !== 'suspended') return;
    try {
      const resumed = audio.resume();
      // 旧版 Safari 的 resume() 不返回 Promise
      if (resumed && typeof resumed.catch === 'function') resumed.catch(() => {});
    } catch (error) {
      // 恢复失败时这一声不响即可，不影响游戏本身。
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
    oscillator.start(startAt);
    oscillator.stop(endAt + 0.02);
  }

  /** 播放配置里的一个提示音序列；静音、不支持或没有对应配置时直接返回 */
  function play(name) {
    if (muted) return;
    const notes = settings.tones[name];
    if (!notes || notes.length === 0) return;

    const audio = getContext();
    if (!audio) return;
    resumeContext(audio);

    let startAt = audio.currentTime;
    for (const note of notes) {
      playNote(audio, note, startAt);
      startAt += note.seconds + settings.noteGapSeconds;
    }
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
      if (usedPointer) {
        toggle.blur();
        usedPointer = false;
      }
    });
  }

  return { isMuted: () => muted };
}
