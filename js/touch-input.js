/**
 * 触控输入
 */
function bindTouch(element, { onDirection, threshold }) {
  let startX = 0;
  let startY = 0;
  let tracking = false;
  let heldSwipe = null;
  const clearHeld = () => { heldSwipe = null; };

  element.addEventListener('touchstart', (event) => {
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
    if (event.cancelable) {
      event.preventDefault();
    }
    if (!tracking || event.touches.length !== 1) return;

    const deltaX = event.touches[0].clientX - startX;
    const deltaY = event.touches[0].clientY - startY;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    if (Math.max(absX, absY) < threshold) return;

    const direction = absX > absY
      ? (deltaX > 0 ? 'right' : 'left')
      : (deltaY > 0 ? 'down' : 'up');

    const isRunning = onDirection(direction);
    
    const now = performance.now();
    if (isRunning && (!heldSwipe || heldSwipe.direction !== direction)) {
      heldSwipe = { direction, pressedAt: now };
    }

    startX = event.touches[0].clientX;
    startY = event.touches[0].clientY;
  }, { passive: false });

  const stopTracking = () => {
    tracking = false;
    clearHeld();
  };
  element.addEventListener('touchend', stopTracking);
  element.addEventListener('touchcancel', stopTracking);
  window.addEventListener('blur', clearHeld);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearHeld();
  });

  return {
    clearHeld,
    isBoosting(direction, now) {
      return !!(heldSwipe && heldSwipe.direction === direction && now - heldSwipe.pressedAt >= CONFIG.boostHoldMs);
    }
  };
}

function bindTouchPad(pad, { onDirection }) {
  if (!pad) return { clearHeld: () => {}, isBoosting: () => false };

  const heldPointers = new Map();
  const clearHeld = () => heldPointers.clear();

  pad.querySelectorAll('[data-direction]').forEach((button) => {
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      
      const direction = button.dataset.direction;
      const isRunning = onDirection(direction);
      
      if (isRunning) {
        heldPointers.set(event.pointerId, {
          direction: direction,
          pressedAt: performance.now()
        });
      }
    });

    // 注意：释放监听器必须和 pointerdown 平级，不能写在它里面！
    const handleRelease = (event) => {
      heldPointers.delete(event.pointerId);
    };
    button.addEventListener('pointerup', handleRelease);
    button.addEventListener('pointercancel', handleRelease);
    button.addEventListener('lostpointercapture', handleRelease);
  });

  window.addEventListener('blur', clearHeld);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearHeld();
  });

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