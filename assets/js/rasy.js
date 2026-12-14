// Wyszukiwarka ras. Korzysta z niej cennik na stronie głównej i formularz rezerwacji.
(() => {
  'use strict';

  // Małe litery, bez polskich znaków. Tak samo porównuje nazwy serwer (Pricing::normalize).
  const fold = (text) => text.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/-/g, ' ').replace(/\s+/g, ' ').trim();

  // Liczba liter, które trzeba zmienić, dodać lub usunąć, żeby z jednego słowa powstało drugie.
  const distance = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) {
        next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      row = next;
    }
    return row[b.length];
  };

  const namesOf = (breed) => [breed.name, ...breed.aliases].map(fold);

  const score = (name, typed) => {
    if (name === typed) return 100;
    if (name.startsWith(typed)) return 80;
    const words = name.split(' ');
    return typed.split(' ').every((part) => words.some((word) => word.startsWith(part))) ? 60 : 0;
  };

  const rank = (breeds, scoreOf) => breeds
    .map((breed) => ({ breed, points: scoreOf(breed) }))
    .filter((item) => item.points > 0)
    .sort((a, b) => b.points - a.points || a.breed.name.localeCompare(b.breed.name, 'pl'))
    .map((item) => item.breed);

  const search = (breeds, text, limit = 6) => {
    const typed = fold(text);
    if (typed === '') return [];
    let found = rank(breeds, (breed) => Math.max(...namesOf(breed).map((name) => score(name, typed))));
    if (found.length === 0 && typed.length >= 4) {
      // Literówka: to tylko podpowiedzi, rasę zawsze wybiera użytkownik.
      const allowed = typed.length >= 6 ? 2 : 1;
      found = rank(breeds, (breed) => allowed + 1 - Math.min(...namesOf(breed).map((name) => distance(name, typed))));
    }
    return found.slice(0, limit);
  };

  const exact = (breeds, text) => {
    const typed = fold(text);
    if (typed === '') return null;
    return breeds.find((breed) => fold(breed.name) === typed)
      || breeds.find((breed) => namesOf(breed).includes(typed)) || null;
  };

  const price = (value) => (value === null ? 'wycena indywidualna' : `ok. ${value} zł`);

  const minutes = (value) => {
    const hours = Math.floor(value / 60);
    const rest = value % 60;
    return [hours ? `${hours} h` : '', rest || !hours ? `${rest} min` : ''].filter(Boolean).join(' ');
  };

  // Twarde spacje po samotnych literach i przed jednostkami, tak jak Typography::text na serwerze.
  const sticks = (word, next) => /^[(„]?[aiouwz]$/i.test(word)
    || (/^ok\.$/i.test(word) && /^\d/.test(next))
    || (/\d$/.test(word) && /^(zł|h|min|kg)(?![a-ząćęłńóśźż])/i.test(next))
    || (word === 'h' && /^\d/.test(next));
  const tidy = (text) => text.split(' ').reduce((line, next, i, words) => line + (sticks(words[i - 1], next) ? '\u00a0' : ' ') + next);

  // Pole z podpowiedziami, w pełni obsługiwane z klawiatury i przez czytniki ekranu.
  // onPick dostaje rasę z cennika albo { name, price: null } dla rasy spoza listy. Tę samą rasę dostaje
  // drugi raz dopiero po zmianie tekstu. Gdyby wynik powstawał od nowa przy wyjściu z pola, klikany
  // właśnie przycisk zniknąłby przed końcem kliknięcia i nic by się nie stało.
  // showPrices: false tam, gdzie obok nie ma informacji, że cena może ulec zmianie.
  const combobox = ({ input, list, breeds, onPick, onType, showPrices = true }) => {
    let options = [];
    let active = -1;
    let picked = '';

    const close = () => {
      list.hidden = true;
      active = -1;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    };

    const highlight = (index) => {
      active = index;
      [...list.children].forEach((item, i) => {
        item.setAttribute('aria-selected', String(i === active));
        if (i === active) {
          input.setAttribute('aria-activedescendant', item.id);
          item.scrollIntoView({ block: 'nearest' });
        }
      });
      if (active < 0) input.removeAttribute('aria-activedescendant');
    };

    const pick = (option) => {
      input.value = option.name;
      picked = option.name;
      close();
      onPick(option);
    };

    // Pełna nazwa wpisana ręcznie działa tak samo jak wybór z listy.
    const settle = () => {
      const found = exact(breeds, input.value);
      close();
      if (found && found.name !== picked) {
        picked = found.name;
        onPick(found);
      }
    };

    const render = () => {
      const text = input.value.trim();
      options = search(breeds, text);
      if (text.length >= 3 && !exact(breeds, text)) {
        options = [...options, { name: text, price: null }];
      }
      list.replaceChildren(...options.map((option, i) => {
        const item = document.createElement('li');
        const name = document.createElement('span');
        item.id = `${list.id}-${i}`;
        item.setAttribute('role', 'option');
        name.textContent = option.price === null ? `Inna rasa: ${option.name}` : option.name;
        item.append(name);
        if (showPrices) {
          const cost = document.createElement('span');
          cost.textContent = price(option.price);
          item.append(cost);
        }
        item.addEventListener('mousedown', (event) => event.preventDefault()); // pole nie traci aktywności przed kliknięciem
        item.addEventListener('click', () => pick(option));
        return item;
      }));
      list.hidden = options.length === 0;
      input.setAttribute('aria-expanded', String(options.length > 0));
      highlight(-1);
    };

    input.addEventListener('input', () => {
      picked = '';
      onType?.();
      render();
    });
    input.addEventListener('focus', () => {
      if (input.value.trim() !== '' && !exact(breeds, input.value)) render();
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (list.hidden) render();
        if (options.length) {
          const step = event.key === 'ArrowDown' ? 1 : -1;
          highlight(active < 0 && step < 0 ? options.length - 1 : (active + step + options.length) % options.length);
        }
      } else if (event.key === 'Enter') {
        const choice = options[active] || exact(breeds, input.value) || (options.length === 1 ? options[0] : null);
        if (!list.hidden || choice) event.preventDefault();
        if (choice) pick(choice);
      } else if (event.key === 'Escape' && !list.hidden) {
        event.preventDefault();
        close();
      } else if (event.key === 'Tab') {
        settle(); // wynik musi być gotowy, zanim zaznaczenie przejdzie do jego przycisku
      }
    });
    input.addEventListener('blur', settle);

    return { pick };
  };

  globalThis.SalonRasy = { search, exact, price, minutes, tidy, combobox };
})();
