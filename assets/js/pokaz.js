// Wersja pokazowa: udaje serwer rezerwacji. Niczego nie wysyła ani nie zapisuje.
(() => {
  'use strict';

  const DAY = 86400000;
  const DAYS_AHEAD = 60;
  const HOLIDAYS = ['01-01', '01-06', '05-01', '05-03', '08-15', '11-01', '11-11', '12-24', '12-25', '12-26'];
  const two = (number) => String(number).padStart(2, '0');
  const monthOf = (date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}`;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const message = (title, text) => {
    const box = document.createElement('p');
    box.className = 'notice';
    box.setAttribute('role', 'status');
    const strong = document.createElement('strong');
    strong.textContent = title;
    box.append(strong, text);
    return box;
  };

  // Przycisk „Odwołaj wizytę” na przykładowej stronie wizyty.
  document.querySelectorAll('.cancel-box').forEach((form) => {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      form.replaceChildren(message('To wersja pokazowa.', 'Na prawdziwej stronie ten przycisk odwoła wizytę i wyśle maile do klienta i salonu.'));
    });
  });

  const node = document.getElementById('dane-rezerwacji');
  if (!node) return;

  // Strona pokazu powstała wcześniej, więc kalendarz ustawiamy od bieżącego miesiąca.
  const data = JSON.parse(node.textContent);
  data.firstMonth = monthOf(today);
  data.lastMonth = monthOf(new Date(today.getTime() + DAYS_AHEAD * DAY));
  node.textContent = JSON.stringify(data);

  // Rasę z adresu, np. ?rasa=York, na prawdziwej stronie wpisuje do formularza serwer.
  document.getElementById('rasa').value = (new URLSearchParams(location.search).get('rasa') || '').slice(0, 80);

  const quote = (species, breed, weight) => {
    if (species === 'cat') return { name: breed || 'Kot', price: null, minutes: 120 };
    const found = globalThis.SalonRasy.exact(data.breeds, breed);
    if (found) return found;
    const kg = Number(String(weight).replace(',', '.'));
    return { name: breed, price: null, minutes: kg > 0 && kg <= 10 ? 150 : kg > 0 && kg <= 25 ? 180 : 240 };
  };

  // Przykładowe wolne godziny: dni robocze od 9:00 do 17:00. Część jest zajęta, zawsze ta sama tego samego dnia.
  const freeDays = (month, minutes) => {
    const days = {};
    const [year, number] = month.split('-').map(Number);
    for (const date = new Date(year, number - 1, 1); date.getMonth() === number - 1; date.setDate(date.getDate() + 1)) {
      const ahead = Math.round((date - today) / DAY);
      const shortDate = `${two(number)}-${two(date.getDate())}`;
      if (ahead < 2 || ahead > DAYS_AHEAD || [0, 6].includes(date.getDay()) || HOLIDAYS.includes(shortDate)) continue;
      const times = [];
      for (let start = 540; start + minutes <= 1020; start += 30) {
        if ((date.getDate() + start / 30) % 3 !== 0) times.push(`${two(Math.floor(start / 60))}:${two(start % 60)}`);
      }
      if (times.length) days[`${year}-${shortDate}`] = times;
    }
    return days;
  };

  const answerRequest = (form) => {
    const pet = quote(form.get('species'), form.get('breed') || '', form.get('weight') || '');
    const [year, month, day] = form.get('date').split('-').map(Number);
    const date = new Intl.DateTimeFormat('pl', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(year, month - 1, day));
    return {
      manageUrl: `${data.homeUrl}wizyta/`,
      email: form.get('email'),
      rows: [
        ['Pupil', form.get('pet_name')],
        ['Rasa', pet.name],
        ['Termin', `${date}, ${form.get('time')}`],
        ['Czas wizyty', `ok. ${globalThis.SalonRasy.minutes(pet.minutes)}`],
        ['Cena', globalThis.SalonRasy.price(pet.price)],
      ],
    };
  };

  const reply = (status, body) => new Promise((resolve) => {
    setTimeout(() => resolve(new Response(JSON.stringify(body), { status })), 350);
  });
  window.fetch = (address, options = {}) => {
    const url = new URL(address, location.href);
    if (url.pathname.endsWith('/api/terminy/')) {
      const ask = (name) => url.searchParams.get(name) || '';
      const { minutes } = quote(ask('gatunek'), ask('rasa'), ask('waga'));
      return reply(200, { minutes, days: freeDays(ask('miesiac'), minutes) });
    }
    if (url.pathname.endsWith('/api/rezerwacja/')) return reply(201, answerRequest(new URLSearchParams(options.body)));
    return Promise.reject(new TypeError('Wersja pokazowa nie łączy się z serwerem.'));
  };

  // Po wysłaniu formularza nikt nie może pomyśleć, że naprawdę umówił wizytę.
  new MutationObserver((changes, observer) => {
    const card = document.querySelector('.done-card');
    if (!card) return;
    observer.disconnect();
    const title = card.querySelector('h1');
    title.textContent = 'Tak wygląda wysłana prośba';
    title.nextElementSibling.replaceWith(message('To wersja pokazowa.', 'Prośba nie trafiła do salonu i nie zajęła terminu. Na prawdziwej stronie odpowiedź przyjdzie mailem.'));
    card.querySelector('.done-actions a').textContent = 'Zobacz przykładową wizytę';
  }).observe(document.getElementById('rezerwacja'), { childList: true });
})();
