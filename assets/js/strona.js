// Menu na telefonie, nazwa salonu w nagłówku, galeria i pasek szybkiego kontaktu.
(() => {
  'use strict';

  document.documentElement.classList.add('js');

  const button = document.querySelector('.menu-button');
  const menu = document.getElementById('menu');
  if (button && menu) {
    const toggle = (open) => {
      menu.classList.toggle('open', open);
      button.setAttribute('aria-expanded', String(open));
    };
    button.addEventListener('click', () => toggle(!menu.classList.contains('open')));
    menu.addEventListener('click', (event) => {
      if (event.target.closest('a')) toggle(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menu.classList.contains('open')) {
        toggle(false);
        button.focus();
      }
    });
  }

  // Powiększone zdjęcia. Można je przewijać przyciskami, strzałkami i przesunięciem palca.
  const box = document.querySelector('.lightbox');
  if (box) {
    const image = box.querySelector('img');
    const caption = box.querySelector('figcaption');
    const frames = [...document.querySelectorAll('[data-full]')];
    let current = 0;
    let startX = null;

    const show = (index) => {
      current = (index + frames.length) % frames.length;
      image.src = frames[current].dataset.full;
      caption.textContent = `${frames[current].getAttribute('aria-label').replace('Powiększ zdjęcie: ', '')} (${current + 1}\u00a0z\u00a0${frames.length})`;
      new Image().src = frames[(current + 1) % frames.length].dataset.full; // następne zdjęcie otworzy się od razu
    };

    frames.forEach((frame, index) => {
      frame.addEventListener('click', () => {
        show(index);
        box.showModal();
      });
    });
    box.addEventListener('click', (event) => {
      const step = event.target.closest('[data-step]');
      if (step) show(current + Number(step.dataset.step));
      else if (event.target === box || event.target.closest('[data-close]')) box.close();
    });
    box.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') show(current - 1);
      if (event.key === 'ArrowRight') show(current + 1);
    });
    box.addEventListener('close', () => frames[current].focus());
    image.addEventListener('pointerdown', (event) => {
      startX = event.isPrimary ? event.clientX : null; // dwa palce powiększają zdjęcie, a nie przewijają
    });
    image.addEventListener('pointerup', (event) => {
      const moved = startX === null ? 0 : event.clientX - startX;
      startX = null;
      if (Math.abs(moved) > 45) show(current + (moved < 0 ? 1 : -1));
    });
    image.addEventListener('pointercancel', () => {
      startX = null;
    });
  }

  if (!('IntersectionObserver' in window)) return;

  // Na stronie głównej nagłówek pokazuje telefon, a po przewinięciu dużego napisu nazwę salonu.
  const title = document.querySelector('.hero h1');
  const brand = document.querySelector('.brand');
  const phone = document.querySelector('.top-phone');
  if (title && brand && phone) {
    new IntersectionObserver((entries) => {
      const { isIntersecting, boundingClientRect } = entries[entries.length - 1]; // najnowszy stan po szybkim przewinięciu
      const passed = !isIntersecting && boundingClientRect.top < 0;
      brand.hidden = !passed;
      phone.hidden = passed;
    }).observe(title);
  }

  // Pasek z telefonem i rezerwacją chowa się przy częściach strony, które mają te same przyciski.
  const quick = document.querySelector('.quick');
  if (quick) {
    const visible = new Set();
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => visible[entry.isIntersecting ? 'add' : 'delete'](entry.target));
      quick.hidden = visible.size > 0;
    });
    document.querySelectorAll('[data-quick="off"]').forEach((part) => observer.observe(part));
  }
})();
