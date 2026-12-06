const form = document.querySelector('#signup');
const registration = document.querySelector('#registration');
const confirmed = document.querySelector('#confirmed');
const layout = confirmed.closest('.layout');
const introduction = layout.querySelector('.intro');
const closed = document.querySelector('#closed');
const capacity = document.querySelector('#capacity');
const seatCount = document.querySelector('#seat-count');
const profile = document.querySelector('#profile');
const letter = document.querySelector('#letter');
const profileTab = document.querySelector('#profile-tab');
const letterTab = document.querySelector('#letter-tab');
const fields = document.querySelector('#gift-fields');
const submit = document.querySelector('#submit');
const retry = document.querySelector('#retry');
const message = document.querySelector('#form-message');
const telegram = document.querySelector('#telegram');
const organizerLink = document.querySelector('#organizer-link');
const organizerNote = document.querySelector('#organizer-note');
const googleScript = window.google?.script?.run;
const storageKey = 'novogodnyaya-sueta';
let session = readSession();
let submitting = false;
let refreshing = false;
let canSubmit = false;

function readSession() {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey)) || {};
  } catch {
    return {};
  }
}

function saveSession() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(session));
  } catch {
    // Registration still works when browser storage is disabled.
  }
}

function announce(text = '') {
  message.textContent = text;
  message.hidden = !text;
}

function updateSeats(remaining) {
  seatCount.textContent = remaining + ' из 30';
  capacity.hidden = false;
}

function showPanel(panel, focus = true) {
  registration.hidden = panel !== registration;
  const showConfirmed = panel === confirmed;
  confirmed.hidden = !showConfirmed;
  closed.hidden = panel !== closed;
  introduction.hidden = showConfirmed;
  layout.classList.toggle('is-confirmed', showConfirmed);
  if (showConfirmed) capacity.hidden = true;
  if (focus) panel.querySelector('h2')?.focus();
}

function telegramHandle(value) {
  return typeof value === 'string'
    ? value.trim().match(/^(?:@|https?:\/\/t\.me\/|t\.me\/)([a-z][a-z0-9_]{3,30}[a-z0-9])\/?$/i)?.[1] || ''
    : '';
}

function showOrganizer(value) {
  const username = telegramHandle(value);
  if (!username) return;
  organizerLink.href = 'https://t.me/' + username;
  organizerLink.textContent = '@' + username;
  organizerLink.hidden = false;
  organizerNote.hidden = true;
}

function showConfirmation(url, focus = true, redirect = false) {
  const validUrl = typeof url === 'string' && /^https:\/\/t\.me\/(?:\+[\w-]+|joinchat\/[\w-]+|[\w]+)\/?$/.test(url);
  if (validUrl) {
    telegram.href = url;
    telegram.hidden = false;
  }
  showPanel(confirmed, focus);
  if (validUrl && redirect && !googleScript) window.location.assign(url);
}

function request(action, data = {}) {
  if (googleScript) {
    return new Promise((resolve, reject) => {
      googleScript.withSuccessHandler(resolve).withFailureHandler(reject).siteRequest(action, data);
    });
  }
  const options = action === 'status' ? { headers: data.id ? { 'X-Registration-Id': data.id } : {} } : {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(data)
  };
  return fetch('https://novogodnyaya-sueta.resourcefuldoor4.chatgpt.site/api/registration', { ...options, cache: 'no-store' }).then(response => response.json());
}

function profileValid() {
  const fullName = form.elements.fullName;
  const group = form.elements.group;
  const handle = form.elements.handle;
  const name = fullName.value.normalize('NFKC').trim();
  fullName.setCustomValidity(!name || (name.split(/\s+/).length >= 2 && /\p{L}/u.test(name)) ? '' : 'Укажи фамилию и имя.');
  group.setCustomValidity(!group.value || group.value.trim() ? '' : 'Укажи учебную группу.');
  handle.setCustomValidity(!handle.value || telegramHandle(handle.value) ? '' : 'Укажи @username или ссылку t.me/username.');
  return [fullName, form.elements.course, group, handle].find(field => !field.validity.valid);
}

function showStep(step, focus = true) {
  const isLetter = step === letter;
  profile.hidden = isLetter;
  letter.hidden = !isLetter;
  const active = isLetter ? letterTab : profileTab;
  const inactive = isLetter ? profileTab : letterTab;
  active.setAttribute('aria-current', 'step');
  inactive.removeAttribute('aria-current');
  if (focus) step.querySelector('h2').focus();
}

function openLetter() {
  const invalid = profileValid();
  if (invalid) {
    showStep(profile, false);
    invalid.reportValidity();
    return;
  }
  showStep(letter);
}

function updateGiftFields() {
  const visible = form.elements.participates.value === 'yes';
  fields.hidden = !visible;
  fields.querySelectorAll('input, select, textarea').forEach(field => { field.disabled = !visible; });
}

function accept(result, focus, redirect = false) {
  session = { confirmed: true, id: session.id, telegram: result.telegram };
  saveSession();
  showConfirmation(result.telegram, focus, redirect);
}

async function refresh(focus = false) {
  if (refreshing || submitting) return;
  refreshing = true;
  retry.disabled = true;
  try {
    const result = await request('status', { id: session.id || '' });
    showOrganizer(result.organizer);
    if (result.code === 'accepted') {
      accept(result, focus);
      return;
    }
    if (session.confirmed) return;
    if (result.code !== 'status') throw new Error(result.code);
    announce();
    retry.hidden = true;
    updateSeats(result.remaining);
    canSubmit = result.remaining > 0;
    submit.disabled = !canSubmit;
    if (!canSubmit) showPanel(closed, focus);
  } catch (error) {
    if (session.confirmed) return;
    canSubmit = false;
    submit.disabled = true;
    announce(error.message === 'unconfigured'
      ? 'Регистрация ещё не открылась.'
      : 'Не удалось проверить свободные места. Попробуй обновить статус.');
    retry.hidden = false;
  } finally {
    retry.disabled = false;
    refreshing = false;
  }
}

function newId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5');
}

profileTab.addEventListener('click', () => showStep(profile));
letterTab.addEventListener('click', openLetter);
document.querySelector('#next').addEventListener('click', openLetter);
document.querySelector('#back').addEventListener('click', () => showStep(profile));
form.addEventListener('change', event => {
  if (event.target.name === 'participates') updateGiftFields();
});
form.addEventListener('input', event => event.target.setCustomValidity?.(''));
profile.addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.isComposing) {
    event.preventDefault();
    openLetter();
  }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitting || !canSubmit) return;
  const invalid = profileValid();
  if (invalid) {
    showStep(profile, false);
    invalid.reportValidity();
    return;
  }
  const values = new FormData(form);
  const wantsGift = values.get('participates') === 'yes';
  const types = values.getAll('types');
  const place = values.get('place');
  if (wantsGift && !types.length) {
    announce('Выбери хотя бы один вид подарка.');
    fields.querySelector('[name="types"]').focus();
    return;
  }
  if (!session.id) {
    session.id = newId();
    saveSession();
  }
  const data = {
    id: session.id,
    fullName: values.get('fullName'),
    course: values.get('course'),
    group: values.get('group'),
    handle: '@' + telegramHandle(values.get('handle')),
    participates: values.get('participates'),
    types,
    wishes: values.get('wishes') || '',
    budget: wantsGift ? '500–700 ₽' : '',
    places: wantsGift && place ? [place] : []
  };
  submitting = true;
  submit.disabled = true;
  submit.textContent = 'Отправляем…';
  announce();

  try {
    const result = await request('submit', data);
    showOrganizer(result.organizer);
    if (result.code === 'accepted') {
      form.reset();
      accept(result, true, true);
    } else if (result.code === 'full') {
      canSubmit = false;
      updateSeats(0);
      showPanel(closed);
    } else if (result.code === 'duplicate') {
      announce('Заявка на это имя и группу уже есть. Если это ошибка, напиши организатору.');
    } else if (result.code === 'invalid') {
      announce('Проверь данные анкеты и попробуй снова.');
    } else {
      throw new Error('registration unavailable');
    }
  } catch {
    announce('Не удалось подтвердить отправку. Попробуй ещё раз: повторная отправка не создаст вторую заявку.');
  } finally {
    submitting = false;
    submit.disabled = !canSubmit || Boolean(session.confirmed);
    submit.textContent = 'Отправить анкету';
  }
});

retry.addEventListener('click', () => refresh(true));
updateGiftFields();
if (session.confirmed) showConfirmation(session.telegram, false);
refresh();
