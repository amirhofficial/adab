/* پنل مدیریت — نمایش فیلدهای نقش در فرم ساخت کاربر */
(() => {
  const form = document.querySelector('[data-role-form]');
  if (!form) return;
  const select = form.querySelector('[data-role-select]');
  const boxes = [...form.querySelectorAll('[data-role-box]')];
  function sync() {
    const role = select?.value;
    boxes.forEach((box) => {
      box.hidden = box.getAttribute('data-role-box') !== role;
    });
  }
  select?.addEventListener('change', sync);
  sync();
})();
