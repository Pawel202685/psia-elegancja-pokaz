// Poradnik: po wybraniu rasy wyróżnia opis jej sierści.
(() => {
  'use strict';

  const { exact, tidy, combobox } = globalThis.SalonRasy;
  const data = JSON.parse(document.getElementById('dane-poradnika').textContent);
  const search = document.getElementById('szukaj-siersci');
  const input = document.getElementById('rasa');
  const status = document.getElementById('dopasowanie');
  const booking = document.createElement('a');
  booking.className = 'btn btn-gold';
  let current = '';

  const clear = () => {
    current = '';
    status.textContent = '';
    booking.remove();
    document.querySelector('.coat.is-current')?.classList.remove('is-current');
  };

  const show = (breed, scroll = true) => {
    if (breed.name === current) return; // rasa z adresu strony: wyjście z pola nie przewija drugi raz
    clear();
    current = breed.name;
    const row = breed.coat ? document.getElementById(breed.coat) : null;
    if (!row) {
      status.textContent = tidy('Tej rasy nie ma jeszcze w poradniku. Porównaj sierść z opisami niżej albo zadzwoń do salonu.');
      return;
    }
    status.textContent = tidy(`${breed.name}: sierść ${data.coats[breed.coat].toLowerCase()}`);
    booking.textContent = tidy(`Umów wizytę: ${breed.name}`);
    booking.href = `${data.bookingUrl}?rasa=${encodeURIComponent(breed.name)}`;
    row.classList.add('is-current');
    row.append(booking);
    if (scroll) row.scrollIntoView({ block: 'center' });
  };

  combobox({ input, list: document.getElementById('lista-ras'), breeds: data.breeds, onPick: show, onType: clear, showPrices: false });
  search.hidden = false;

  // Link z wyceny na stronie głównej, np. /poradnik/?rasa=York#dluga
  const asked = exact(data.breeds, new URLSearchParams(location.search).get('rasa') || '');
  if (asked) {
    input.value = asked.name;
    show(asked, location.hash === '');
  }
})();
