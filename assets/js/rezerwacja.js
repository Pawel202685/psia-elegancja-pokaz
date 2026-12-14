// Formularz rezerwacji: cztery kroki, kalendarz wolnych terminów i wysłanie prośby.
// Cenę, czas i dostępność zawsze sprawdza jeszcze raz serwer.
(() => {
  'use strict';

  const { exact, price, minutes, combobox } = globalThis.SalonRasy;
  const $ = (id) => document.getElementById(id);
  const data = JSON.parse($('dane-rezerwacji').textContent);
  const form = $('formularz');
  const steps = [...form.querySelectorAll('.step')];
  const marks = [...form.querySelectorAll('.progress li')];
  const fields = form.elements;
  const last = steps.length - 1;
  const TERM = 2;
  let current = 0;

  const value = (name) => String(new FormData(form).get(name) ?? '').trim();
  const isCat = () => value('species') === 'cat';
  const listed = () => (isCat() ? null : exact(data.breeds, value('breed')));
  const phrase = `Zadzwoń do salonu: ${data.phone}.`;

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  // ---------- Błędy przy polach ----------

  const setError = (name, text) => {
    const box = form.querySelector(`[data-field="${name}"]`);
    if (!box) return;
    $(`blad-${name}`).textContent = text;
    box.classList.toggle('has-error', text !== '');
    box.querySelectorAll('input:not([type="hidden"]), textarea').forEach((input) => {
      if (text) {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', `blad-${name}`);
      } else {
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
      }
    });
  };

  const showProblem = (text) => {
    $('blad-ogolny').textContent = text;
    $('blad-ogolny').hidden = text === '';
  };

  const checks = [
    () => ({
      pet_name: value('pet_name') ? '' : 'Wpisz imię pupila.',
      breed: isCat() || value('breed') ? '' : 'Wpisz rasę albo „mieszaniec”.',
      weight: value('weight')
        ? (/^\d{1,3}([.,]\d{1,2})?( ?kg)?$/i.test(value('weight')) ? '' : 'Podaj wagę w kilogramach, np. 6,5.')
        : (isCat() || (value('breed') && !listed()) ? 'Podaj wagę. Jest potrzebna do wyceny indywidualnej.' : ''),
    }),
    () => Object.fromEntries(['matting', 'last_groom', 'behaviour']
      .map((name) => [name, value(name) ? '' : 'Wybierz jedną z odpowiedzi.'])),
    () => ({
      date: value('date') ? '' : 'Wybierz dzień.',
      time: !value('date') || value('time') ? '' : 'Wybierz godzinę.',
    }),
    () => ({
      owner_name: value('owner_name') ? '' : 'Wpisz swoje imię i nazwisko.',
      phone: /^\+?\d{9,15}$/.test(value('phone').replace(/[\s().-]/g, '')) ? '' : 'Wpisz numer telefonu, np. 500 600 700.',
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value('email')) ? '' : 'Wpisz poprawny adres e-mail. Wyślemy na niego odpowiedź.',
      accept: value('accept') ? '' : 'Zaznacz to pole, żeby wysłać prośbę.',
    }),
  ];

  const focusFirstError = () => {
    const box = steps[current].querySelector('.has-error');
    const input = box && [...box.querySelectorAll('input:not([type="hidden"]), textarea, button')]
      .find((node) => !node.disabled && node.getClientRects().length > 0);
    if (input) input.focus();
  };

  const isValid = () => {
    const errors = checks[current]();
    Object.entries(errors).forEach(([name, text]) => setError(name, text));
    focusFirstError();
    return Object.values(errors).every((text) => text === '');
  };

  // ---------- Kroki ----------

  const show = (index) => {
    current = index;
    steps.forEach((step, i) => { step.hidden = i !== index; });
    marks.forEach((mark, i) => {
      mark.classList.toggle('done', i < index);
      if (i === index) mark.setAttribute('aria-current', 'step');
      else mark.removeAttribute('aria-current');
    });
    $('wstecz').hidden = index === 0;
    $('dalej').textContent = index === last ? 'Wyślij prośbę' : 'Dalej';
    if (index === TERM) openCalendar();
  };

  const go = (index) => {
    showProblem('');
    show(index);
    form.scrollIntoView({ block: 'start', behavior: 'instant' });
    steps[index].querySelector('legend').focus({ preventScroll: true });
  };

  // ---------- Podsumowanie ----------

  const dateText = (date, options) => {
    const [year, month, day] = date.split('-').map(Number);
    return new Intl.DateTimeFormat('pl', options).format(new Date(year, month - 1, day));
  };

  let serverMinutes = null;
  const summarize = () => {
    const breed = listed();
    const known = breed !== null;
    const individual = isCat() || (value('breed') !== '' && !known);
    const name = value('pet_name');
    const kind = isCat() ? (value('breed') || 'kot') : value('breed');
    $('p-pupil').textContent = [name, kind].filter(Boolean).join(', ') || '–';
    $('p-cena').textContent = known || individual ? price(known ? breed.price : null) : '–';
    $('p-cena').classList.toggle('is-text', !known);
    const time = known ? breed.minutes : serverMinutes;
    $('p-czas').textContent = time && (known || individual) ? `ok. ${minutes(time)}` : '–';
    $('p-termin').textContent = value('date')
      ? [dateText(value('date'), { weekday: 'long', day: 'numeric', month: 'long' }), value('time')].filter(Boolean).join(', ')
      : '–';
    $('waga-opcja').hidden = individual;
  };

  const switchSpecies = () => {
    const cat = isCat();
    $('rasa-psa').hidden = cat;
    $('rasa').disabled = cat;
    $('rasa-kota').hidden = !cat;
    $('rasa-kot').disabled = !cat;
    setError('breed', '');
    setError('weight', '');
    summarize();
  };

  // ---------- Kalendarz ----------

  let month = data.firstMonth;
  let days = {};
  let loadedFor = '';
  let request = 0;

  const petKey = () => [value('species'), value('breed'), value('weight')].join('|');

  const moveMonth = (text, step) => {
    const [year, number] = text.split('-').map(Number);
    const moved = new Date(year, number - 1 + step, 1);
    return `${moved.getFullYear()}-${String(moved.getMonth() + 1).padStart(2, '0')}`;
  };

  const renderTimes = () => {
    const date = value('date');
    const chosen = value('time');
    const box = $('godziny');
    box.hidden = !date;
    if (!date) {
      box.replaceChildren();
      return;
    }
    const options = element('div', 'options');
    (days[date] || []).forEach((time) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'time';
      input.value = time;
      input.checked = time === chosen;
      label.append(input, element('span', '', time));
      options.append(label);
    });
    box.replaceChildren(element('h3', '', dateText(date, { weekday: 'long', day: 'numeric', month: 'long' })), options);
  };

  const renderMonth = () => {
    const [year, number] = month.split('-').map(Number);
    const count = new Date(year, number, 0).getDate();
    const offset = (new Date(year, number - 1, 1).getDay() + 6) % 7; // tydzień od poniedziałku
    const cells = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'].map((name) => element('span', 'dow', name));
    for (let i = 0; i < offset; i++) cells.push(element('span'));
    for (let day = 1; day <= count; day++) {
      const date = `${month}-${String(day).padStart(2, '0')}`;
      if (!days[date]) {
        cells.push(element('span', 'off', String(day)));
        continue;
      }
      const button = element('button', '', String(day));
      button.type = 'button';
      button.setAttribute('aria-pressed', String(fields.date.value === date));
      button.setAttribute('aria-label', dateText(date, { weekday: 'long', day: 'numeric', month: 'long' }));
      button.addEventListener('click', () => {
        if (fields.date.value !== date) {
          fields.date.value = date;
          $('godziny').replaceChildren(); // poprzednio wybrana godzina dotyczyła innego dnia
        }
        $('dni').querySelectorAll('button').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
        setError('date', '');
        setError('time', '');
        renderTimes();
        summarize();
        $('godziny').scrollIntoView({ block: 'nearest' });
      });
      cells.push(button);
    }
    $('dni').replaceChildren(...cells);
    const title = new Intl.DateTimeFormat('pl', { month: 'long', year: 'numeric' }).format(new Date(year, number - 1, 1));
    $('miesiac').textContent = title;
    $('poprzedni').disabled = month <= data.firstMonth;
    $('nastepny').disabled = month >= data.lastMonth;
  };

  // search: gdy w miesiącu nie ma wolnych dni, sprawdza następne.
  const load = async (search = false) => {
    const ticket = ++request;
    const key = petKey();
    days = {};
    renderMonth();
    $('ponow').hidden = true;
    $('stan').textContent = 'Sprawdzam wolne terminy…';
    try {
      const query = new URLSearchParams({ miesiac: month, gatunek: value('species'), rasa: value('breed'), waga: value('weight') });
      const response = await fetch(`${data.slotsUrl}?${query}`);
      if (!response.ok) throw new Error();
      const answer = await response.json();
      if (ticket !== request) return; // w międzyczasie wybrano inny miesiąc
      days = answer.days;
      serverMinutes = answer.minutes;
      loadedFor = key;
      if (search && Object.keys(days).length === 0 && month < data.lastMonth) {
        month = moveMonth(month, 1);
        load(true);
        return;
      }
      renderMonth();
      if (fields.date.value.startsWith(month)) {
        const times = days[fields.date.value] || [];
        if (!times.includes(value('time'))) {
          $('godziny').replaceChildren();
          if (times.length === 0) fields.date.value = '';
          renderMonth();
        }
        renderTimes();
      }
      $('stan').textContent = Object.keys(days).length
        ? 'Wybierz dzień z ramką, a potem godzinę.'
        : `W tym miesiącu nie ma już wolnych terminów. Wybierz inny miesiąc. ${phrase}`;
      summarize();
    } catch {
      if (ticket !== request) return;
      $('stan').textContent = `Nie udało się wczytać terminów. Sprawdź internet i spróbuj ponownie. ${phrase}`;
      $('ponow').hidden = false;
    }
  };

  const openCalendar = () => {
    if (loadedFor === petKey()) return;
    if (loadedFor !== '') { // zmienił się pupil, więc wizyta może trwać inaczej i stary termin nie musi pasować
      fields.date.value = '';
      renderTimes();
      summarize();
    }
    month = data.firstMonth;
    load(true);
  };

  $('poprzedni').addEventListener('click', () => { month = moveMonth(month, -1); load(); });
  $('nastepny').addEventListener('click', () => { month = moveMonth(month, 1); load(); });
  $('ponow').addEventListener('click', () => load());

  // ---------- Wysyłanie ----------

  const done = (answer) => {
    const card = element('div', 'done-card');
    const title = element('h1', '', 'Prośba jest wysłana');
    title.tabIndex = -1;
    const facts = element('dl', 'facts');
    answer.rows.forEach(([label, text]) => {
      const row = document.createElement('div');
      row.append(element('dt', '', label), element('dd', '', text));
      facts.append(row);
    });
    const actions = element('div', 'done-actions');
    const manage = element('a', 'btn btn-ink', 'Zobacz swoją prośbę');
    manage.href = answer.manageUrl;
    const home = element('a', 'btn btn-quiet', 'Wróć na stronę główną');
    home.href = data.homeUrl;
    actions.append(manage, home);
    const guide = element('a', '', 'Zobacz, jak przygotować pupila do wizyty');
    guide.href = data.guideUrl;
    const tip = document.createElement('p');
    tip.append(guide);
    card.append(
      title,
      element('p', '', `Wizyta nie jest jeszcze umówiona. Odpowiedź salonu przyjdzie na adres ${answer.email}. Jeśli jej nie widzisz, sprawdź folder ze spamem.`),
      facts,
      element('p', '', 'Cena jest orientacyjna i może ulec zmianie. Zależy od stanu sierści, wielkości pupila i jego indywidualnych potrzeb.'),
      actions,
      tip,
    );
    $('rezerwacja').replaceChildren(card);
    window.scrollTo({ top: 0, behavior: 'instant' });
    title.focus({ preventScroll: true });
  };

  const showServerErrors = (errors) => {
    const names = Object.keys(errors);
    const broken = steps.findIndex((step) => names.some((name) => step.querySelector(`[data-field="${name}"]`)));
    if (broken >= 0) go(broken);
    names.forEach((name) => setError(name, errors[name]));
    if (errors.time) {
      fields.date.value = '';
      renderTimes();
      summarize();
      load();
    }
    showProblem(errors.time || 'Popraw zaznaczone pola i wyślij prośbę jeszcze raz.');
    focusFirstError();
  };

  // Ten sam klucz przy ponownym wysłaniu tych samych danych: jeśli pierwsza odpowiedź nie dotarła,
  // serwer rozpozna powtórzenie i nie utworzy drugiej prośby.
  let sentData = '';
  let requestKey = '';
  const payload = () => {
    const body = new URLSearchParams(new FormData(form));
    if (body.toString() !== sentData) {
      sentData = body.toString();
      requestKey = [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    }
    body.set('request_key', requestKey);
    return body;
  };

  const send = async () => {
    const button = $('dalej');
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 45000);
    button.disabled = true;
    button.textContent = 'Wysyłam…';
    showProblem('');
    try {
      const response = await fetch(form.action, { method: 'POST', body: payload(), signal: abort.signal });
      const answer = await response.json();
      if (response.status === 201) {
        done(answer);
        return;
      }
      if (answer.errors) showServerErrors(answer.errors);
      else showProblem(answer.message);
    } catch {
      showProblem(`Nie mamy odpowiedzi z serwera. Sprawdź internet i kliknij jeszcze raz. Nie utworzysz w ten sposób drugiej prośby. ${phrase}`);
    } finally {
      clearTimeout(timer);
    }
    button.disabled = false;
    show(current);
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if ($('dalej').disabled || !isValid()) return;
    if (current < last) go(current + 1);
    else send();
  });
  $('wstecz').addEventListener('click', () => go(current - 1));

  form.addEventListener('input', (event) => {
    if (event.target.name) setError(event.target.name, '');
    summarize();
  });
  form.addEventListener('change', (event) => {
    if (event.target.name === 'species') switchSpecies();
    summarize();
  });

  combobox({ input: $('rasa'), list: $('lista-ras'), breeds: data.breeds, onPick: () => { setError('breed', ''); summarize(); } });
  $('kroki').hidden = false;
  switchSpecies();
  show(0);
})();
