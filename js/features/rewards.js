const REWARD_STORAGE_KEY = 'snake.rewards.v1';
const REWARD_DATABASE_NAME = 'snake-rewards';
const REWARD_STORE_NAME = 'progress';

/** 新存档建立前，读取旧版余额、道具和已解锁奖励。 */
function readLegacyRewardProgress() {
  let record;
  try {
    record = JSON.parse(localStorage.getItem(REWARD_STORAGE_KEY));
  } catch {
    record = null;
  }

  // 兼容改名前的库存，下一次保存时写入新的字段。
  const diamondApples = record?.diamondApples ?? record?.goldenApples;
  return {
    points: Number.isSafeInteger(record?.points) && record.points >= 0 ? record.points : 0,
    unlockedRewards: Array.isArray(record?.unlockedRewards)
      ? record.unlockedRewards.filter((id) => typeof id === 'string')
      : [],
    diamondApples: Number.isSafeInteger(diamondApples) && diamondApples >= 0 ? diamondApples : 0,
    wallpaper: typeof record?.wallpaper === 'string' ? record.wallpaper : null,
  };
}

function openRewardDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(REWARD_DATABASE_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(REWARD_STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function readOrUpdateRewardProgress(database, change, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const transaction = database.transaction(REWARD_STORE_NAME, change ? 'readwrite' : 'readonly');
    const store = transaction.objectStore(REWARD_STORE_NAME);
    const request = store.get(REWARD_STORAGE_KEY);
    let progress;

    const abort = () => {
      try {
        transaction.abort();
      } catch {
        // 事务可能已提交，不能撤销。
      }
    };
    signal?.addEventListener('abort', abort, { once: true });
    transaction.onabort = () => {
      signal?.removeEventListener('abort', abort);
      reject(transaction.error ?? signal?.reason ?? new Error('奖励存档事务已取消'));
    };
    transaction.oncomplete = () => {
      signal?.removeEventListener('abort', abort);
      resolve(progress);
    };
    request.onsuccess = () => {
      // 在同一个 IndexedDB 事务里读取最新状态、扣除库存并保存。
      progress = request.result ?? readLegacyRewardProgress();
      if (change?.(progress)) store.put(progress, REWARD_STORAGE_KEY);
    };
  });
}

function createRewardCard(template, reward, renderer) {
  const card = template.content.firstElementChild.cloneNode(true);
  const art = card.querySelector('.reward-art');
  const title = reward.type === 'skin' ? `${reward.name}皮肤`
    : reward.type === 'wallpaper' ? `${reward.name}壁纸` : reward.name;
  card.dataset.reward = reward.id;
  card.querySelector('.reward-name').textContent = title;
  card.querySelector('.reward-price').textContent = `${reward.cost} 积分`;

  if (reward.type === 'skin') {
    const preview = document.createElement('canvas');
    preview.className = 'skin-preview';
    renderer.drawSkinPreview(preview, reward.id);
    art.append(preview);
  } else if (reward.type === 'diamondApple') {
    const apple = document.createElement('span');
    apple.className = 'reward-diamond-apple';
    art.append(apple);
    const description = card.querySelector('.reward-description');
    description.textContent = '自动挡一次撞墙';
    description.hidden = false;
  } else {
    art.classList.add('reward-art--wallpaper');
  }

  return { card, title, button: card.querySelector('button'), reward };
}

function setupRewards(events, renderer, showRewardSkins) {
  const list = document.querySelector('#reward-shop .reward-list');
  const template = document.getElementById('reward-card-template');
  const pointsLabel = document.getElementById('reward-points');
  const diamondAppleLabel = document.getElementById('diamond-apple-count');
  const feedback = document.getElementById('reward-message');
  const notice = document.getElementById('wall-protection-notice');
  const wallpaperSelect = document.getElementById('wallpaper');
  const defaultWallpaper = wallpaperSelect.value;
  const cards = CONFIG.rewards.map((reward) => createRewardCard(template, reward, renderer));
  const database = openRewardDatabase();
  const changes = typeof BroadcastChannel === 'function' ? new BroadcastChannel(REWARD_STORAGE_KEY) : null;
  let pendingUpdate = Promise.resolve();
  let progress;
  let lastScore = 0;
  let pendingPoints = 0;
  let noticeTimer;

  function showFeedback(message) {
    feedback.hidden = !message;
    feedback.textContent = message;
  }

  function updateProgress(change, signal) {
    // 同一标签页按请求顺序更新待入账积分和界面。
    pendingUpdate = pendingUpdate.then(async () => {
      try {
        let savedPoints = 0;
        let changed = false;
        const next = await readOrUpdateRewardProgress(await database, (next) => {
          savedPoints = pendingPoints;
          next.points += savedPoints;
          changed = change?.(next) ?? false;
          return changed || savedPoints > 0;
        }, signal);
        pendingPoints -= savedPoints;
        showFeedback('');
        renderProgress(next);
        if (changed || savedPoints > 0) changes?.postMessage(null);
        return changed;
      } catch {
        if (!signal?.aborted) showFeedback('本地积分暂时无法保存。');
        return false;
      }
    });
    return pendingUpdate;
  }

  function refreshProgress() {
    pendingUpdate = pendingUpdate.then(async () => {
      try {
        renderProgress(await readOrUpdateRewardProgress(await database));
      } catch {
        showFeedback('本地积分暂时无法读取。');
      }
    });
  }

  function renderProgress(next) {
    progress = next;
    pointsLabel.textContent = String(progress.points);
    diamondAppleLabel.textContent = String(progress.diamondApples);
    showRewardSkins(progress.unlockedRewards);
    for (const option of wallpaperSelect.querySelectorAll('[data-reward]')) {
      option.disabled = !progress.unlockedRewards.includes(option.dataset.reward);
    }
    // 记录只可恢复仍然存在且已经解锁的壁纸。
    const wallpaper = Array.from(wallpaperSelect.options).find((option) =>
      option.value === progress.wallpaper && !option.disabled);
    wallpaperSelect.value = wallpaper?.value ?? defaultWallpaper;
    document.documentElement.dataset.wallpaper = wallpaperSelect.value;
    for (const { title, button, reward } of cards) {
      const owned = progress.unlockedRewards.includes(reward.id);
      const missingPoints = reward.cost - progress.points;
      button.disabled = owned || missingPoints > 0;
      button.textContent = owned ? '已兑换' : missingPoints > 0 ? `还差 ${missingPoints} 积分` : '兑换';
      button.setAttribute('aria-label', `${title} ${button.textContent}`);
    }
  }

  for (const { card, title, button, reward } of cards) {
    list.append(card);
    button.disabled = true;
    button.textContent = '兑换';
    button.addEventListener('click', async () => {
      const redeemed = await updateProgress((next) => {
        if (next.points < reward.cost || next.unlockedRewards.includes(reward.id)) return false;

        next.points -= reward.cost;
        if (reward.type === 'diamondApple') next.diamondApples++;
        else next.unlockedRewards.push(reward.id);
        return true;
      });
      if (!redeemed) return;
      showFeedback(`已兑换${title}`);
      // 新补充的钻石苹果会让上一次“下次撞墙”提示失效。
      if (reward.type === 'diamondApple') {
        clearTimeout(noticeTimer);
        notice.hidden = true;
      }
    });
  }

  wallpaperSelect.addEventListener('change', async () => {
    const option = wallpaperSelect.selectedOptions[0];
    if (!option || option.disabled || !await updateProgress((next) => {
      if (option.dataset.reward && !next.unlockedRewards.includes(option.dataset.reward)) return false;
      next.wallpaper = option.value;
      return true;
    })) {
      wallpaperSelect.value = document.documentElement.dataset.wallpaper;
    }
  });

  events.on('reset', ({ score }) => {
    lastScore = score;
    clearTimeout(noticeTimer);
    notice.hidden = true;
  });
  events.on('eat', ({ score, foodRewardPoints }) => {
    // 新版本食物自带 rewardPoints，积分不随难度分值膨胀；旧食物对象回退到分数差
    const earned = Number.isFinite(foodRewardPoints)
      ? foodRewardPoints
      : score - lastScore;
    pendingPoints += Math.max(0, earned);
    lastScore = score;
    updateProgress();
  });
  changes?.addEventListener('message', refreshProgress);
  window.addEventListener('focus', refreshProgress);
  refreshProgress();

  return async function consumeWallProtection(signal) {
    const consumed = await updateProgress((next) => {
      if (next.diamondApples === 0) return false;
      next.diamondApples--;
      return true;
    }, signal);
    if (!consumed || signal?.aborted) return false;

    notice.textContent = progress.diamondApples > 0
      ? `钻石苹果已消耗，还剩 ${progress.diamondApples} 个`
      : '钻石苹果已消耗，下次撞墙将结束游戏';
    notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice.hidden = true; }, CONFIG.wallProtectionNoticeDuration);
    return true;
  };
}
