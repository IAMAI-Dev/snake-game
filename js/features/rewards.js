const REWARD_STORAGE_KEY = 'snake.rewards.v1';

/** 旧记录缺少字段或内容损坏时，用合法的默认值继续游戏。 */
function readRewardProgress() {
  const saved = localStorage.getItem(REWARD_STORAGE_KEY);
  let record;
  try {
    record = JSON.parse(saved);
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
  let progress;
  let lastScore = 0;
  let pendingPoints = 0;
  let noticeTimer;

  function showFeedback(message) {
    feedback.hidden = !message;
    feedback.textContent = message;
  }

  function updateProgress(change) {
    let changed;
    try {
      const next = readRewardProgress();
      next.points += pendingPoints;
      changed = change?.(next) ?? false;
      if (changed || pendingPoints > 0) {
        // 余额、皮肤和道具一起提交，避免出现已扣分但未发放奖励的记录。
        localStorage.setItem(REWARD_STORAGE_KEY, JSON.stringify(next));
        pendingPoints = 0;
      }
      progress = next;
    } catch {
      showFeedback('本地积分暂时无法保存。');
      return false;
    }

    showFeedback('');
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
    return changed;
  }

  for (const { card, title, button, reward } of cards) {
    list.append(card);
    button.disabled = true;
    button.textContent = '兑换';
    button.addEventListener('click', () => {
      const redeemed = updateProgress((next) => {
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

  wallpaperSelect.addEventListener('change', () => {
    const option = wallpaperSelect.selectedOptions[0];
    if (!option || option.disabled || !updateProgress((next) => {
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
  events.on('eat', ({ score }) => {
    pendingPoints += Math.max(0, score - lastScore);
    lastScore = score;
    updateProgress();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === REWARD_STORAGE_KEY || event.key === null) updateProgress();
  });
  updateProgress();

  return function consumeWallProtection() {
    const consumed = updateProgress((next) => {
      if (next.diamondApples === 0) return false;
      next.diamondApples--;
      return true;
    });
    if (!consumed) return false;

    notice.textContent = progress.diamondApples > 0
      ? `钻石苹果已消耗，还剩 ${progress.diamondApples} 个`
      : '钻石苹果已消耗，下次撞墙将结束游戏';
    notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice.hidden = true; }, CONFIG.wallProtectionNoticeDuration);
    return true;
  };
}
