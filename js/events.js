/**
 * 极简事件总线（发布 / 订阅）
 *
 * 游戏逻辑在关键时刻发出事件，其他模块通过订阅事件来响应，
 * 这样新增功能（如音效、最高分记录）时无需修改 game.js。
 *
 * 当前会触发的事件（payload 均为 game.getState() 的返回值）：
 *   - 'reset'    游戏被重置，回到准备状态
 *   - 'start'    游戏开始
 *   - 'pause'    游戏暂停
 *   - 'resume'   游戏继续
 *   - 'eat'      蛇吃到食物（此时分数已经增加），payload 额外带有 foodType 与 foodScore 字段：
 *                'normal'（普通食物）| 'bonus'（高分食物，金苹果）
 *                'speed'（加速果实）| 'shrink'（缩短果实）
 *   - 'wall-protected' 消耗钻石苹果抵挡撞墙并穿墙成功，payload 额外带有 cell 字段
 *   - 'gameover' 游戏结束，payload 额外带有 reason 字段：
 *                'wall' | 'self' | 'win' | 'obstacle'
 */
class EventBus {
  constructor() {
    // 结构：{ 事件名: [处理函数, ...] }
    this.listeners = {};
  }

  /**
   * 订阅事件
   * @param {string} name 事件名
   * @param {Function} handler 处理函数
   * @returns {Function} 调用即可取消订阅
   */
  on(name, handler) {
    if (!this.listeners[name]) {
      this.listeners[name] = [];
    }
    this.listeners[name].push(handler);
    return () => this.off(name, handler);
  }

  /** 取消订阅 */
  off(name, handler) {
    const handlers = this.listeners[name];
    if (!handlers) return;
    this.listeners[name] = handlers.filter((item) => item !== handler);
  }

  /** 触发事件，依次调用所有订阅者 */
  emit(name, payload) {
    const handlers = this.listeners[name] || [];
    handlers.forEach((handler) => handler(payload));
  }
}
