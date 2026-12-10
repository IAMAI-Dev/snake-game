/**
 * 多主题切换功能 (feat: theme)
 * 对应 Issue: #IL11ME (feat(UI): 新增多主题切换（浅色 / 深色模式）)
 *
 * 职责：
 *   1. 生成主题下拉选项
 *   2. 监听选择变动，设置 document.documentElement 的 data-theme 属性
 *   3. 调用 renderer.loadTheme() 刷新 Canvas 配色
 *   4. 使用 localStorage 持久化用户的偏好设置
 */
function setupTheme(renderer) {
  const selectEl = document.getElementById('theme-select');
  if (!selectEl) return;
  const classicPreview = document.querySelector('.skin-choice[data-skin="classic"] .skin-preview');

  const THEMES = [
    { value: 'light', label: '浅色模式' },
    { value: 'dark', label: '深色模式' },
    { value: 'green', label: '护眼模式' },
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

  for (const { value, label } of THEMES) {
    selectEl.add(new Option(label, value));
  }
  selectEl.value = selectedTheme;

  // 应用主题函数
  function applyTheme(theme) {
    if (theme === 'light') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
    renderer.loadTheme();
    // 经典皮肤的预览与棋盘上的蛇身共用主题配色。
    if (classicPreview) renderer.drawSkinPreview(classicPreview, 'classic');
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
