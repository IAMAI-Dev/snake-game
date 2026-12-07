/** 将皮肤选择器接到渲染器，选择结果随当前页面保留。 */
function setupSkinPicker(picker, renderer) {
  const choices = Array.from(picker.querySelectorAll('[data-skin]'));

  for (const choice of choices) {
    const skin = choice.dataset.skin;
    renderer.drawSkinPreview(choice.querySelector('canvas'), skin);

    choice.addEventListener('click', () => {
      renderer.skin = skin;
      for (const option of choices) {
        option.setAttribute('aria-pressed', String(option === choice));
      }
    });

    choice.addEventListener('keydown', (event) => {
      // 保留按钮默认的键盘点击，同时避免选皮肤时意外开始游戏。
      if (CONFIRM_KEYS.includes(event.code)) event.stopPropagation();
    });
  }
}
