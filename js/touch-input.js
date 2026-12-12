/**
 * 触控输入
 *
 * 把手指操作转换成“方向”动作，交给 main.js 中与键盘相同的回调处理，
 * 因此“准备态直接开始”“禁止掉头”等规则对触控与键盘完全一致。
 *
 * 提供两种操作方式：
 *   1. 在游戏区域滑动（bindTouch）
 *   2. 屏幕虚拟方向键（bindTouchPad）
 *
 * 不直接修改游戏数据，方向判定只依赖坐标差。
 */

/**
 * 绑定滑动手势
 *
 * 用 touchstart 记录起点、touchmove 中一旦位移超过阈值就立即触发方向，
 * 并把起点重置到当前位置。这样手指不必抬起就能连续转向（例如划一个 L 形），
 * 比等到 touchend 才判定更跟手。
 *
 * @param {HTMLElement} element 监听滑动的区域（游戏画布容器）
 * @param {object} handlers
 * @param {(direction: string) => boolean} handlers.onDirection 识别出方向时调用，返回是否正在游戏中
 * @param {number} handlers.threshold 触发转向所需的最小滑动距离（像素）
 * @param {() => boolean} handlers.isActive 判断当前是否允许响应手势（仅运行态允许）
 */
function bindTouch(element, { onDirection, threshold, isActive }) {
  let startX = 0;
  let startY = 0;
  let tracking = false;
  // 用于记录滑动长按加速的状态
  let heldSwipe = null;
  const clearHeld = () => { heldSwipe = null; };

  element.addEventListener('touchstart', (event) => {
    // ★ 修复：如果游戏未处于运行状态（如菜单遮罩层显示时），直接忽略触摸事件
    if (!isActive()) return;

    // 多指操作（如双指缩放）不参与方向判定，避免误触
    if (event.touches.length !== 1) {
      tracking = false;
      clearHeld();
      return;
    }
    startX = event.touches[0].clientX;
    startY = event.touches[0].clientY;
    tracking = true;
    clearHeld();
  }, { passive: true });

  element.addEventListener('touchmove', (event) => {
    // ★ 修复：如果游戏未处于运行状态，忽略滑动事件
    if (!isActive()) return;

    // 阻止页面跟随手指滚动；必须在非 passive 监听器里调用才生效
    if (event.cancelable) {
      event.preventDefault();
    }
    if (!tracking || event.touches.length !== 1) return;

    const deltaX = event.touches[0].clientX - startX;
    const deltaY = event.touches[0].clientY - startY;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    // 位移不足阈值视为轻点或抖动，不改变方向
    if (Math.max(absX, absY) < threshold) return;

    // 取位移较大的轴作为滑动方向
    const direction = absX > absY
      ? (deltaX > 0 ? 'right' : 'left')
      : (deltaY > 0 ? 'down' : 'up');

    const isRunning = onDirection(direction);

    // 如果游戏正在进行，记录滑动方向和时间戳用于长按加速判定
    const now = performance.now();
    if (isRunning && (!heldSwipe || heldSwipe.direction !== direction)) {
      heldSwipe = { direction, pressedAt: now };
    }

    // 以当前位置为新起点，让同一次触摸可以继续触发下一次转向
    startX = event.touches[0].clientX;
    startY = event.touches[0].clientY;
  }, { passive: false });

  // 手指离开或被系统打断时结束本次跟踪，下次触摸重新记录起点
  const stopTracking = () => {
    tracking = false;
    clearHeld();
  };
  element.addEventListener('touchend', stopTracking);
  element.addEventListener('touchcancel', stopTracking);
  
  // 切后台或失焦时清理状态
  window.addEventListener('blur', clearHeld);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearHeld();
  });

  // 对外暴露加速查询接口
  return {
    clearHeld,
    isBoosting(direction, now) {
      return !!(heldSwipe && heldSwipe.direction === direction && now - heldSwipe.pressedAt >= CONFIG.boostHoldMs);
    }
  };
}

/**
 * 绑定屏幕虚拟方向键
 *
 * 方向键是普通按钮，用 pointerdown 触发：触屏上比 click 少一段延迟，
 * 鼠标点击和键盘回车也都能正常工作。
 *
 * @param {HTMLElement} pad 虚拟方向键容器（内部按钮带 data-direction）
 * @param {object} handlers
 * @param {(direction: string) => boolean} handlers.onDirection 按下某个方向键时调用，返回是否正在游戏中
 * @param {() => boolean} handlers.isActive 判断当前是否允许响应按键（仅运行态允许）
 */
function bindTouchPad(pad, { onDirection, isActive }) {
  if (!pad) return { clearHeld: () => {}, isBoosting: () => false };

  // 用于记录虚拟按键长按状态
  const heldPointers = new Map();
  const clearHeld = () => heldPointers.clear();

  pad.querySelectorAll('[data-direction]').forEach((button) => {
    button.addEventListener('pointerdown', (event) => {
      // ★ 修复：如果游戏未处于运行状态，虚拟方向键不响应（防止绕过菜单直接开局）
      if (!isActive()) return;

      // 阻止默认行为：避免长按弹出系统菜单、避免按钮获得焦点后被空格键误触发
      event.preventDefault();
      
      const direction = button.dataset.direction;
      // 必须在捕获指针和记录状态之前，先处理方向转向逻辑
      const isRunning = onDirection(direction);

      // 强制让按钮捕获指针，防止鼠标按住按钮拖拽移出后再松开，导致 pointerup 无法触发而卡在加速态
      // 注意：旧版 Safari 或指针失效时可能会抛异常，加入 try-catch 确保不影响基础转向
      if (button.setPointerCapture && event.pointerId !== undefined) {
        try {
          button.setPointerCapture(event.pointerId);
        } catch (e) {
          // 忽略捕获异常，不影响游戏正常运行
        }
      }

      // 记录按下时间和方向用于长按加速判定
      if (isRunning) {
        heldPointers.set(event.pointerId, {
          direction: direction,
          pressedAt: performance.now()
        });
      }
    });

    // 手指抬起、取消、或丢失捕获时清理状态
    const handleRelease = (event) => {
      heldPointers.delete(event.pointerId);
    };
    button.addEventListener('pointerup', handleRelease);
    button.addEventListener('pointercancel', handleRelease);
    button.addEventListener('lostpointercapture', handleRelease);
  });

  // 切后台或失焦时清理状态
  window.addEventListener('blur', clearHeld);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearHeld();
  });

  // 对外暴露加速查询接口
  return {
    clearHeld,
    isBoosting(direction, now) {
      for (const pointer of heldPointers.values()) {
        if (pointer.direction === direction && now - pointer.pressedAt >= CONFIG.boostHoldMs) {
          return true;
        }
      }
      return false;
    }
  };
}
