/** 本地最高分记录 */
function setupBestScore(events) {
  const storageKey = 'snake-best-score';
  const bestScoreElement = document.getElementById('best-score');

  function readSavedBestScore() {
    try {
      const score = Number(localStorage.getItem(storageKey));
      return Number.isFinite(score) && score > 0 ? score : 0;
    } catch (error) {
      // 某些浏览器会限制 file:// 页面的存储，游戏仍可正常运行。
      return 0;
    }
  }

  let bestScore = readSavedBestScore();
  bestScoreElement.textContent = String(bestScore);

  function saveIfNewRecord(state) {
    const savedBestScore = readSavedBestScore();
    bestScore = Math.max(bestScore, savedBestScore, state.score);
    bestScoreElement.textContent = String(bestScore);

    if (bestScore <= savedBestScore) return;
    try {
      localStorage.setItem(storageKey, String(bestScore));
    } catch (error) {
      // 存储不可用时保留本次页面内的最高分显示。
    }
  }

  events.on('gameover', saveIfNewRecord);

  // 其他标签页写入新纪录时同步显示；storage 事件不会在写入页自身触发。
  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey && event.key !== null) return;

    bestScore = readSavedBestScore();
    bestScoreElement.textContent = String(bestScore);
  });
}
