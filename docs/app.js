const form = document.querySelector('#signup');
const registration = document.querySelector('#registration');
const confirmed = document.querySelector('#confirmed');
const layout = confirmed.closest('.layout');
const introduction = layout.querySelector('.intro');
const closed = document.querySelector('#closed');
const profile = document.querySelector('#profile');
const letter = document.querySelector('#letter');
const profileTab = document.querySelector('#profile-tab');
const letterTab = document.querySelector('#letter-tab');
const fields = document.querySelector('#gift-fields');
const submit = document.querySelector('#submit');
const message = document.querySelector('#form-message');
const checkRegistration = document.querySelector('#check-registration');
const directRegistration = document.querySelector('#direct-registration');
const organizerLink = document.querySelector('#organizer-link');
const googleScript = window.google?.script?.run;
const registrationEndpoint = 'https://novogodnyaya-sueta.resourcefuldoor4.chatgpt.site/api/registration';
const registrationPageSubmit = 'https://novogodnyaya-sueta.resourcefuldoor4.chatgpt.site/registration';
const storageKey = 'novogodnyaya-sueta';
let session = readSession();
let submitting = false;
let refreshing = false;
let checking = false;
let canSubmit = true;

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

function showPanel(panel, focus = true) {
  registration.hidden = panel !== registration;
  const showConfirmed = panel === confirmed;
  confirmed.hidden = !showConfirmed;
  closed.hidden = panel !== closed;
  introduction.hidden = showConfirmed;
  layout.classList.toggle('is-confirmed', showConfirmed);
  if (focus) panel.querySelector('h2')?.focus();
}

function telegramHandle(value) {
  if (typeof value !== 'string') return '';
  const text = value.normalize('NFKC').trim();
  const link = text.match(/^(?:https?:\/\/)?t\.me\/([a-z][a-z0-9_]{3,30}[a-z0-9])\/?(?:[?#].*)?$/i);
  return link?.[1] || text.match(/^@?([a-z][a-z0-9_]{3,30}[a-z0-9])$/i)?.[1] || '';
}

function showOrganizer(value) {
  const username = telegramHandle(value);
  if (!username) return;
  organizerLink.href = 'https://t.me/' + username;
  organizerLink.textContent = '@' + username;
}

function request(action, data = {}) {
  if (googleScript) {
    return new Promise((resolve, reject) => {
      googleScript.withSuccessHandler(resolve).withFailureHandler(reject).siteRequest(action, data);
    });
  }
  const payload = action === 'status' ? (data.id ? { action, id: data.id } : null) : data;
  // Fetch sends a string body as text/plain, which avoids a CORS preflight.
  const options = payload ? { method: 'POST', body: JSON.stringify(payload) } : {};
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), action === 'status' ? 18_000 : 33_000);
  return fetch(registrationEndpoint, {
    ...options,
    cache: 'no-store',
    credentials: 'omit',
    signal: controller.signal
  }).then(response => response.json()).finally(() => clearTimeout(timeout));
}

function canRetry(result) {
  return result.code === 'busy' || result.code === 'unavailable';
}

async function requestOrUnavailable(action, data) {
  try {
    return await request(action, data) || { code: 'unavailable' };
  } catch {
    return { code: 'unavailable' };
  }
}

async function confirmPending(result, id) {
  if (result.code !== 'pending') return result;
  submit.textContent = 'Сохраняем в таблицу…';
  await new Promise(resolve => setTimeout(resolve, 1500));
  const checked = await requestOrUnavailable('status', { id });
  return checked.code === 'status' || canRetry(checked) ? result : checked;
}

async function submitWithRecovery(data) {
  const first = await requestOrUnavailable('submit', data);
  if (!canRetry(first) || navigator.onLine === false) return confirmPending(first, data.id);

  submit.textContent = 'Проверяем отправку…';
  const status = await requestOrUnavailable('status', { id: data.id });
  if (status.code === 'accepted') return status;
  if (status.code === 'pending') return confirmPending(status, data.id);
  if (status.code !== 'status') return first;
  if (status.remaining === 0) return { code: 'full', organizer: status.organizer };

  // Retry only after the server reports the previous request has no saved record.
  submit.textContent = 'Повторяем отправку…';
  return confirmPending(await requestOrUnavailable('submit', data), data.id);
}

function showRecovery(visible) {
  checkRegistration.hidden = !visible;
  const directLink = directRegistration.querySelector('a');
  directRegistration.hidden = !visible || Boolean(googleScript) || directLink.origin === location.origin;
}

function profileValid() {
  const fullName = form.elements.fullName;
  const group = form.elements.group;
  const handle = form.elements.handle;
  const name = fullName.value.normalize('NFKC').trim();
  fullName.setCustomValidity(!name || (name.split(/\s+/).length >= 2 && /\p{L}/u.test(name)) ? '' : 'Укажи фамилию и имя.');
  group.setCustomValidity(!group.value || group.value.trim() ? '' : 'Укажи учебную группу.');
  handle.setCustomValidity(!handle.value || telegramHandle(handle.value) ? '' : 'Укажи имя пользователя Telegram или ссылку t.me/username.');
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

function accept(focus) {
  session = { confirmed: true, id: session.id };
  saveSession();
  showRecovery(false);
  showPanel(confirmed, focus);
}

async function refreshStatus() {
  if (layout.hidden || refreshing || submitting || checking) return;
  refreshing = true;
  const sessionAtLookup = session;
  try {
    const result = await request('status', { id: session.id || '' });
    if (submitting || checking || session !== sessionAtLookup) return;
    showOrganizer(result.organizer);
    if (result.code === 'accepted') {
      accept(false);
      return;
    }
    if (result.code === 'pending') {
      announce('Заявка сохраняется в Google Таблицу. Проверь отправку через минуту.');
      showRecovery(true);
      return;
    }
    if (result.code !== 'status' || !Number.isInteger(result.remaining)
      || result.remaining < 0 || result.remaining > 30) throw new Error(result.code);
    if (session.confirmed) {
      session = {};
      saveSession();
      showPanel(registration, false);
    }
    canSubmit = result.remaining > 0;
    submit.disabled = !canSubmit;
    if (!canSubmit) showPanel(closed, false);
    else if (!closed.hidden) showPanel(registration, false);
  } catch {
    // The server can still check availability when the form is submitted.
    if (!submitting && !checking && session === sessionAtLookup && !session.confirmed && !canSubmit) {
      canSubmit = true;
      submit.disabled = false;
      showPanel(registration, false);
    }
  } finally {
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

function submitByNavigation(data) {
  const postForm = document.createElement('form');
  postForm.id = 'registration-navigation';
  postForm.method = 'post';
  postForm.action = registrationPageSubmit;
  postForm.hidden = true;
  const payload = document.createElement('input');
  payload.type = 'hidden';
  payload.name = 'payload';
  payload.value = JSON.stringify(data);
  postForm.append(payload);
  document.body.append(postForm);
  postForm.submit();
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitting || checking || !canSubmit) return;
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
  showRecovery(false);
  let navigating = false;
  try {
    if (registrationPageSubmit) {
      submitByNavigation(data);
      navigating = true;
      return;
    }
    const result = await submitWithRecovery(data);
    showOrganizer(result.organizer);
    if (result.code === 'accepted') {
      form.reset();
      accept(true);
    } else if (result.code === 'full') {
      canSubmit = false;
      showPanel(closed);
    } else if (result.code === 'duplicate') {
      announce('Заявка на это имя и группу уже есть. Если это ошибка, напиши организатору.');
    } else if (result.code === 'invalid') {
      announce('Проверь данные анкеты и попробуй снова.');
    } else if (result.code === 'pending') {
      announce('Заявка сохраняется в Google Таблицу. Проверь отправку через минуту.');
      showRecovery(true);
    } else if (result.code === 'busy') {
      announce('Сервер занят. Через минуту проверь отправку.');
      showRecovery(true);
    } else {
      throw new Error('registration unavailable');
    }
  } catch {
    announce(navigator.onLine === false
      ? 'Нет подключения к интернету. Проверь отправку, когда связь вернётся.'
      : 'Сервер не подтвердил отправку. Проверь заявку или попробуй отправить ещё раз.');
    showRecovery(true);
  } finally {
    if (!navigating) {
      submitting = false;
      submit.disabled = !canSubmit || Boolean(session.confirmed);
      submit.textContent = 'Отправить анкету';
    }
  }
});

checkRegistration.addEventListener('click', async () => {
  if (submitting || checking || !session.id) return;
  checking = true;
  checkRegistration.disabled = true;
  submit.disabled = true;
  announce('Проверяем заявку…');

  try {
    const status = await requestOrUnavailable('status', { id: session.id });
    showOrganizer(status.organizer);
    if (status.code === 'accepted') {
      form.reset();
      accept(true);
    } else if (status.code === 'pending') {
      announce('Google Таблица ещё не подтвердила запись. Проверь отправку через минуту.');
    } else if (status.code === 'status') {
      announce('Заявка ещё не сохранена. Можно отправить её снова.');
    } else if (status.code === 'duplicate') {
      announce('Заявка на это имя и группу уже есть. Если это ошибка, напиши организатору.');
    } else if (status.code === 'invalid') {
      announce('Таблица не приняла данные этой заявки. Напиши организатору.');
    } else {
      announce('Сейчас сервер недоступен. Попробуй проверить заявку позже.');
    }
  } finally {
    checking = false;
    checkRegistration.disabled = false;
    submit.disabled = !canSubmit || Boolean(session.confirmed);
  }
});

document.addEventListener('site:registration', refreshStatus);
window.addEventListener('online', refreshStatus);
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  if (registrationPageSubmit && submitting) {
    document.querySelector('#registration-navigation')?.remove();
    submitting = false;
    submit.disabled = !canSubmit || Boolean(session.confirmed);
    submit.textContent = 'Отправить анкету';
  }
  refreshStatus();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshStatus(); });
function restoreSubmissionDraft(value) {
  const draft = JSON.parse(value);
  for (const name of ['fullName', 'course', 'group', 'handle', 'participates', 'wishes']) {
    form.elements[name].value = draft[name];
  }
  for (const type of fields.querySelectorAll('[name="types"]')) {
    type.checked = draft.types.includes(type.value);
  }
  form.elements.place.value = draft.places[0] || '';
  showStep(letter, false);
}

const { submissionResult, submissionId, submissionDraft } = layout.dataset;
if (submissionResult) {
  session = submissionId ? { id: submissionId } : {};
  saveSession();
  if (submissionResult === 'accepted') {
    accept(false);
  } else if (submissionResult === 'full') {
    canSubmit = false;
  } else {
    if (submissionDraft) restoreSubmissionDraft(submissionDraft);
    if (submissionId && ['pending', 'busy', 'unavailable', 'unconfigured'].includes(submissionResult)) {
      showRecovery(true);
    }
  }
} else if (session.confirmed) {
  accept(false);
}
updateGiftFields();
submit.disabled = !canSubmit || Boolean(session.confirmed);
if (!submissionResult || submissionResult === 'pending') refreshStatus();
