/** 将皮肤选择器接到渲染器，选择结果随当前页面保留。 */
function setupSkinPicker(picker, renderer, rewards) {
  const options = picker.querySelector('.skin-options');
  const rewardChoices = rewards.filter((reward) => reward.type === 'skin').map((reward) => {
    const choice = options.firstElementChild.cloneNode(true);
    choice.dataset.skin = reward.id;
    choice.querySelector('span').textContent = reward.name;
    choice.setAttribute('aria-pressed', 'false');
    choice.hidden = true;
    options.append(choice);
    return choice;
  });
  const choices = Array.from(picker.querySelectorAll('[data-skin]'));

  function select(choice) {
    if (choice.hidden) return;
    renderer.skin = choice.dataset.skin;
    for (const option of choices) {
      option.setAttribute('aria-pressed', String(option === choice));
    }
  }

  for (const choice of choices) {
    renderer.drawSkinPreview(choice.querySelector('canvas'), choice.dataset.skin);
    choice.addEventListener('click', () => select(choice));
  }

  return function showRewardSkins(unlockedSkins) {
    for (const choice of rewardChoices) {
      choice.hidden = !unlockedSkins.includes(choice.dataset.skin);
    }
    if (rewardChoices.some((choice) => choice.hidden && choice.dataset.skin === renderer.skin)) {
      select(choices[0]);
    }
  };
}
