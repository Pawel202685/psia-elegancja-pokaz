// Wyszukiwarka cen na stronie głównej.
(() => {
  'use strict';

  const { exact, price, minutes, tidy, combobox } = globalThis.SalonRasy;
  const data = JSON.parse(document.getElementById('dane-cennika').textContent);
  const input = document.getElementById('rasa');
  const hints = document.getElementById('podpowiedzi');
  const result = document.getElementById('wynik');
  const care = document.getElementById('pielegnacja');

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = tidy(text);
    return node;
  };

  // Duży medalion: wisi w nim pies wybranej rasy, jeśli mamy jego zdjęcie, a w pozostałych przypadkach pierwszy portret.
  const medallion = document.querySelector('.m-big');
  const photo = medallion.querySelector('img');
  const first = { src: photo.src, srcset: photo.srcset, alt: photo.alt, position: '' };
  let wanted = first;
  const hang = (portrait) => {
    if (portrait.srcset === wanted.srcset) return;
    wanted = portrait;
    const next = new Image();
    next.sizes = photo.sizes;
    next.srcset = portrait.srcset;
    next.src = portrait.src;
    next.decode().then(() => {
      if (wanted !== portrait) return; // w międzyczasie wybrano inną rasę
      photo.srcset = portrait.srcset;
      photo.src = portrait.src;
      photo.alt = portrait.alt;
      photo.style.objectPosition = portrait.position;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      photo.animate({ opacity: [0, 1] }, { duration: 600, easing: 'ease-out' });
      medallion.animate(
        [{ transform: 'rotate(2.2deg)' }, { transform: 'rotate(-1.1deg)' }, { transform: 'rotate(.4deg)' }, { transform: 'none' }],
        { duration: 1300, easing: 'ease-in-out' },
      );
    }, () => {}); // gdy zdjęcie się nie pobierze, zostaje poprzednie
  };

  const clear = () => {
    result.hidden = true;
    care.hidden = true;
    hints.hidden = false;
    hang(first);
  };

  const showCare = (breed) => {
    const coat = data.coats[breed.coat];
    care.hidden = !coat;
    if (!coat) return;
    const facts = document.createElement('dl');
    [['Wizyta w salonie', coat.salon], ['Czesanie w domu', coat.home]].forEach(([label, text]) => {
      const row = document.createElement('div');
      const value = element('dd', '', text);
      if (data.sampleGuide) value.append(element('span', 'sample', '*'));
      row.append(element('dt', '', label), value);
      facts.append(row);
    });
    const link = element('a', '', 'Jak dbać o tę sierść');
    link.href = `${data.guideUrl}?rasa=${encodeURIComponent(breed.name)}#${breed.coat}`;
    care.replaceChildren(facts, link);
  };

  const show = (breed) => {
    const known = breed.price !== null;
    const info = element('p', 'result-info', known
      ? `W cenie: kąpiel, strzyżenie, pazurki, czyszczenie uszu i perfumowanie. Wizyta trwa ok. ${minutes(breed.minutes)}`
      : 'Tej rasy nie ma w cenniku. Wyślij prośbę o termin i podaj wagę psa, a salon przygotuje wycenę.');
    if (known) {
      if (data.sampleTimes) info.append(element('span', 'sample', '*'));
      info.append('.');
    }

    const link = element('a', 'btn btn-gold', known ? 'Wybierz termin' : 'Poproś o termin i wycenę');
    link.href = `${data.bookingUrl}?rasa=${encodeURIComponent(breed.name)}`;
    const again = element('button', 'link', 'Sprawdź inną rasę');
    again.type = 'button';
    again.addEventListener('click', () => {
      input.value = '';
      clear();
      input.focus();
    });
    const actions = element('div', 'result-actions');
    actions.append(link, again);

    const cost = element('p', known ? 'result-price' : 'result-price result-text', price(breed.price));
    cost.setAttribute('aria-label', `${breed.name}: ${price(breed.price)}`);
    result.replaceChildren(cost, info, actions);
    hints.hidden = true;
    result.hidden = false;
    showCare(breed);
    hang(data.portraits[breed.name] || first);
  };

  const box = combobox({ input, list: document.getElementById('lista-ras'), breeds: data.breeds, onPick: show, onType: clear });
  hints.querySelectorAll('[data-breed]').forEach((button) => {
    button.addEventListener('click', () => box.pick(exact(data.breeds, button.dataset.breed)));
  });
})();
