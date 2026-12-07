/** 本地最高分记录 */
function setupBestScore(events) {
  const storageKey = 'snake-best-score';
  const bestScoreElement = document.getElementById('best-score');
  let bestScore = 0;

  try {
    bestScore = Number(localStorage.getItem(storageKey)) || 0;
  } catch (error) {
    // 某些浏览器会限制 file:// 页面的存储，游戏仍可正常运行。
  }

  bestScoreElement.textContent = String(bestScore);

  function saveIfNewRecord(state) {
    if (state.score <= bestScore) return;

    bestScore = state.score;
    bestScoreElement.textContent = String(bestScore);
    try {
      localStorage.setItem(storageKey, String(bestScore));
    } catch (error) {
      // 存储不可用时保留本次页面内的最高分显示。
    }
  }

  events.on('gameover', saveIfNewRecord);
}
