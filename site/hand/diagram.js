(() => {
  const section = document.querySelector('#mechanism');
  if (!section) return;
  const buttons = [...section.querySelectorAll('[data-select]')];
  const parts = [...section.querySelectorAll('[data-part]')];
  let selected = null, preview = null;
  function render() {
    const active = preview || selected;
    if (active) section.dataset.active = active;
    else delete section.dataset.active;
    parts.forEach(part => part.classList.toggle('part-active', part.dataset.part === active));
    buttons.forEach(button => {
      button.classList.toggle("part-active", button.dataset.select === active);
      button.setAttribute("aria-pressed", String(button.dataset.select === selected));
    });
  }
  function clear() {
    selected = preview = null;
    render();
  }
  buttons.forEach(button => {
    const key = button.dataset.select;
    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') { preview = key; render(); }
    });
    button.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse') { preview = null; render(); }
    });
    button.addEventListener('focus', () => {
      if (button.matches(':focus-visible')) { preview = key; render(); }
    });
    button.addEventListener('blur', () => { preview = null; render(); });
    button.addEventListener('click', () => {
      selected = selected === key ? null : key;
      preview = null;
      render();
    });
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') clear();
  });
  document.addEventListener('pointerdown', event => {
    if ((selected || preview) && !event.target.closest('[data-select]')) clear();
  });
})();
