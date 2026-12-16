/** 同一组设置在宽屏作为侧栏，在窄屏作为模态抽屉。 */
function setupLayout(game) {
  const desktop = window.matchMedia('(min-width: 900px)');
  const app = document.querySelector('.app');
  const stage = document.querySelector('.stage');
  const sidebar = document.getElementById('sidebar');
  const toggle = document.getElementById('sidebar-toggle');
  const close = document.getElementById('drawer-close');
  const backdrop = document.getElementById('drawer-backdrop');
  const key = 'snake.sidebar.collapsed';
  let collapsed = false;
  let drawerOpen = false;
  try {
    collapsed = localStorage.getItem(key) === 'true';
  } catch {
    // file:// 可能禁止本地存储，此时只记住本次选择。
  }

  function syncLayout() {
    const visible = desktop.matches ? !collapsed : drawerOpen;
    app.classList.toggle('is-collapsed', collapsed);
    app.classList.toggle('drawer-open', drawerOpen);
    toggle.setAttribute('aria-expanded', String(visible));
    toggle.title = visible ? '收起设置' : '展开设置';
    sidebar.inert = !visible;
    stage.inert = drawerOpen;
    backdrop.hidden = !drawerOpen;
    // 仅模态抽屉拦截游戏快捷键，常驻侧栏不能影响键盘游戏。
    sidebar.toggleAttribute('data-ignore-keys', drawerOpen);
    if (drawerOpen) {
      sidebar.setAttribute('role', 'dialog');
      sidebar.setAttribute('aria-modal', 'true');
    } else {
      sidebar.removeAttribute('role');
      sidebar.removeAttribute('aria-modal');
    }
  }

  function closeDrawer() {
    // 关抽屉不恢复对局，留给玩家主动继续或重新开始。
    drawerOpen = false;
    syncLayout();
    toggle.focus({ preventScroll: true });
  }

  toggle.addEventListener('click', () => {
    if (desktop.matches) {
      collapsed = !collapsed;
      syncLayout();
      try {
        localStorage.setItem(key, String(collapsed));
      } catch {
        // 不影响当前页面折叠。
      }
      return;
    }
    if (game.status === GAME_STATUS.RUNNING) game.pause();
    drawerOpen = true;
    syncLayout();
    close.focus();
  });

  close.addEventListener('click', closeDrawer);
  backdrop.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (event) => {
    if (!drawerOpen || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation(); // 避免同一次 Esc 在 window 上继续游戏。
    closeDrawer();
  });
  desktop.addEventListener('change', () => {
    if (drawerOpen || sidebar.contains(document.activeElement)) closeDrawer();
    else syncLayout();
  });
  syncLayout();
}
