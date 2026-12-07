/**
 * 页面界面（DOM）控制
 *
 * 负责 Canvas 以外的界面元素：得分显示、开始 / 结束遮罩层。
 * 只提供“显示什么”的方法，何时调用由 main.js 决定。
 */
class GameUI {
  constructor() {
    this.scoreElement = document.getElementById('score');
    this.overlayElement = document.getElementById('overlay');
    this.overlayTitleElement = document.getElementById('overlay-title');
    this.overlayMessageElement = document.getElementById('overlay-message');
    this.startButton = document.getElementById('start-button');
  }

  /** 更新得分显示 */
  updateScore(score) {
    this.scoreElement.textContent = String(score);
  }

  /**
   * 显示遮罩层
   * @param {string} title 标题
   * @param {string} message 提示文字
   * @param {string} buttonText 按钮文字
   * @param {object} [options] 显示选项
   * @param {boolean} [options.showBoard] 将提示移到上方，露出棋盘中央
   */
  showOverlay(title, message, buttonText, { showBoard = false } = {}) {
    this.overlayTitleElement.textContent = title;
    this.overlayMessageElement.textContent = message;
    this.startButton.textContent = buttonText;
    this.overlayElement.classList.toggle('overlay--show-board', showBoard);
    this.overlayElement.classList.remove('is-hidden');
  }

  /** 隐藏遮罩层 */
  hideOverlay() {
    this.overlayElement.classList.add('is-hidden');
  }

  /** 绑定“开始 / 重新开始”按钮的点击事件 */
  onStartClick(handler) {
    this.startButton.addEventListener('click', handler);
  }
}
