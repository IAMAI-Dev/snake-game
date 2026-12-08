/**
 * 多主题切换功能 (feat: theme)
 * 对应 Issue: #IL11ME (feat(UI): 新增多主题切换（浅色 / 深色模式）)
 *
 * 职责：
 *   1. 在 #settings 区域插入主题下拉选择器
 *   2. 监听选择变动，设置 document.documentElement 的 data-theme 属性
 *   3. 调用 renderer.loadTheme() 刷新 Canvas 配色
 *   4. 使用 localStorage 持久化用户的偏好设置
 */
function setupTheme(renderer) {
  const settingsEl = document.getElementById('settings');
  if (!settingsEl) return;

  // 保证设置容器可见
  settingsEl.hidden = false;

  const THEMES = [
    { value: 'light', label: '浅色模式' },
    { value: 'dark', label: '深色模式' },
    { value: 'green', label: '护眼模式' }
  ];

  const storageKey = 'snake_theme';
  let selectedTheme = 'light';
  try {
    const savedTheme = localStorage.getItem(storageKey);
    if (THEMES.some((theme) => theme.value === savedTheme)) {
      selectedTheme = savedTheme;
    }
  } catch (error) {
    // 某些浏览器会限制 file:// 页面的存储，仍可切换当前页面的主题。
  }

  // 创建选择框组件
  const container = document.createElement('div');
  container.className = 'settings-item';
  container.innerHTML = `
    <label for="theme-select">主题：</label>
    <select id="theme-select" class="theme-select">
      ${THEMES.map((theme) => `<option value="${theme.value}">${theme.label}</option>`).join('')}
    </select>
  `;

  settingsEl.appendChild(container);

  const selectEl = container.querySelector('#theme-select');
  selectEl.value = selectedTheme;

  // 应用主题函数
  function applyTheme(theme) {
    if (theme === 'light') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
    renderer.loadTheme();
  }

  // 初始化应用已保存主题
  applyTheme(selectedTheme);

  // 监听用户切换
  selectEl.addEventListener('change', () => {
    applyTheme(selectEl.value);
    try {
      localStorage.setItem(storageKey, selectEl.value);
    } catch (error) {
      // 存储不可用时，主题仍在当前页面生效。
    }
  });
}
