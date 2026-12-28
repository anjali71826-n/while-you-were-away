import { picture } from './art.js';
import { icon, logo, mark } from './icons.js';
import { createStore, needsYou, nextRun, readRequest, SITUATIONS } from './store.js';
import { createTools } from './tools.js';
import { NAMES, speaker } from './words.js';

const query = new URLSearchParams(location.search);
const saved = (key) => { try { return localStorage.getItem(`away:${key}`); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem(`away:${key}`, value); } catch { /* private windows keep nothing */ } };

const store = createStore(query.get('show') in SITUATIONS ? query.get('show') : 'morning');
// `at` is the open screen: home, chat, new, browser or wallet. `step` is where a new schedule stands.
const view = {
  locale: (query.get('lang') ?? saved('lang')) === 'ar' ? 'ar' : 'en',
  theme: query.get('theme') ?? saved('theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
  at: 'home', id: null, step: 'edit', guessed: false, settings: false,
};
let voice = speaker(view.locale);

const $ = (selector) => document.querySelector(selector);
const screen = $('#screen');
const sheet = $('#sheet');
const options = $('#options');
const chat = $('aiconnect-chat');
const wide = matchMedia('(min-width: 1240px)');

// h('button.primary', { onclick }, 'Text', node): a small way to build nodes with no HTML strings.
function h(tag, props, ...children) {
  const [name, ...classes] = tag.split('.');
  const node = document.createElement(name);
  node.className = classes.join(' ');
  for (const [key, value] of Object.entries(props ?? {})) {
    if (key.startsWith('on')) {
      node.addEventListener(key.slice(2), value);
    } else if (value !== undefined && value !== null && value !== false) {
      node.setAttribute(key, value === true ? '' : value);
    }
  }
  node.append(...children.flat(3).filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

const say = (...args) => voice.say(...args);
const account = (id) => store.state.accounts[id];
const next = (task) => voice.when(nextRun(task, store.state.now));
const face = (id, size = '') => h(`img.face${size}`, { src: picture(id), alt: '' });
const button = (label, onclick, kind = 'primary', props = {}) => h(`button.${kind}`, { type: 'button', onclick, ...props }, label);
const round = (name, label, onclick, kind = 'round') => h(`button.${kind}`, { type: 'button', 'aria-label': label, onclick }, icon(name));
const announce = (message) => { $('#live').textContent = message; };
const on = (id) => h('span.chip', {}, mark(id), say('on', { account: account(id).name }));

function go(at, id = null) {
  Object.assign(view, { at, id });
  draw();
  screen.querySelector('h1, h2')?.focus({ preventScroll: true });
}

const reasonOf = (task) => {
  const { name, back } = account(task.account);
  return say(task.reason, { account: name, back: back && voice.time(back), time: voice.time(450) });
};

function fix(task) {
  if (store.start(task.id)) {
    announce(`${voice.title(task)}. ${say('running')}`);
    setTimeout(() => {
      store.finish(task.id);
      announce(`${voice.title(task)}. ${voice.answer(task)}`);
    }, 1300);
  }
}

function fixButton(task) {
  const step = store.fixFor(task);
  return step && button(say(step.kind, { account: account(step.account)?.name }), () => fix(task), 'primary.small');
}

const statusOf = (task) => ({
  done: () => say(task.once ? 'once' : task.late ? 'ranLate' : 'onTime'),
  empty: () => say('noAnswer'), missed: () => say('didNot'), running: () => say('running'), waiting: () => (task.paused ? say('paused') : say('next', { when: next(task) })),
}[task.state]());

/* Home: the app's own Agents screen, with what happened while you were away on top. */

function usage() {
  return h('div.usage', {}, Object.entries(store.state.accounts).map(([id, { name, used, back }]) => h(`span.account${used >= 100 ? '.full' : ''}`, {},
    mark(id), h('span', {}, name, h('small', {}, used >= 100 ? say('full', { back: voice.time(back) }) : say('used', { used }))))),
  h('span.add', { 'aria-hidden': 'true' }, icon('plus')));
}

function away(tasks) {
  const { left, now } = store.state;
  const ran = tasks.filter((task) => task.ran !== undefined || task.state === 'running').sort((a, b) => a.ran - b.ran);
  if (left === null || !ran.length) {
    return null;
  }
  const missed = ran.filter((task) => task.state !== 'done').length;
  const done = ran.length - missed;
  const tally = missed ? say('tally', { done, missed }) : say(ran.some((task) => task.late) ? 'nowDone' : 'allDone', { done });
  return h('section.card.away', { 'aria-labelledby': 'away' },
    h('h2', { id: 'away' }, say('away')),
    h('p', {}, say('since2', { time: voice.time(left), tally })),
    h('div.night', { 'aria-hidden': 'true' }, h('span', {}, voice.time(left)),
      h('ol', {}, ran.map((task) => h(`li.${task.state}`, {}))), h('span', {}, voice.time(now))),
    button(say('q1'), openChat, 'quiet'));
}

function card(task) {
  const wrong = needsYou(task) || task.state === 'running';
  return h(`li.card.agent.${task.state}`, { 'data-task': task.id },
    h('button.open', { type: 'button', onclick: () => go('chat', task.id) }, face(task.id),
      h('span.words', {}, h('span.line', {}, h('strong', {}, voice.title(task)), h('time', {}, voice.time(task.ran ?? task.time))),
        h('span.status', {}, statusOf(task)),
        task.state !== 'running' && task.state !== 'waiting' && h(`span.preview${wrong ? '.whole' : ''}`, {}, needsYou(task) ? reasonOf(task) : voice.answer(task)),
        h('span.chips', {}, on(task.account), !task.once && task.state !== 'waiting' && h('span.next', {}, task.paused ? say('paused') : say('next', { when: next(task) }))))),
    fixButton(task));
}

// A request that could not be set is one card, however often it was tried, so a retry never leaves a second agent.
function unset(draft) {
  return h('li.card.agent.missed', { 'data-task': 'draft' }, h('button.open', { type: 'button', onclick: () => { view.step = 'failed'; go('new'); } }, face('own'),
    h('span.words', {}, h('span.line', {}, h('strong', {}, voice.title(draft)), h('time', {}, voice.time(store.state.now))),
      h('span.status', {}, say('failed')),
      h('span.preview.whole', {}, say('failedText', { time: voice.time(draft.time) })),
      h('span.chips', {}, h('span.next', {}, triedText(draft))))),
  button(say('tryAgain'), () => { go('new'); setIt(); }, 'primary.small'));
}

const triedText = ({ tries }) => say(tries > 1 ? 'tried' : 'triedOnce', { count: tries, time: voice.time(store.state.now) });

function empty() {
  return h('section.card.empty', {}, h('h2', {}, say('empty')), h('p', {}, say('emptyText')),
    [['tip', 'ex1'], ['dinner', 'ex2'], ['story', 'ex3']].map(([id, key]) => h('button.example', { type: 'button', onclick: () => plan(say(key)) }, face(id, '.little'), say(key))));
}

function composer(placeholder, account_, onsend, extra) {
  const field = h('input', { type: 'text', autocomplete: 'off', placeholder, 'aria-label': placeholder });
  return h('form.composer', { onsubmit: (event) => { event.preventDefault(); if (field.value.trim()) onsend(field.value.trim()); } },
    h('span.ring', { 'aria-hidden': 'true' }, account_ && mark(account_)), h('span.box', {}, extra, field,
      h('button.go', { type: 'submit', 'aria-label': say('send') }, icon('arrow'))));
}

function tabs() {
  return h('nav.tabs', { 'aria-label': 'TensorPass' }, [['home', 'agents', 'app'], ['browser', 'browser', 'browser'], ['wallet', 'wallet', 'wallet']].map(([at, name, label]) => h('button', {
    type: 'button', 'aria-current': view.at === at ? 'page' : null, onclick: () => go(at),
  }, icon(name), say(label))));
}

const top = (title) => [
  h('header.brand', {}, logo(), h('span', {}, 'TensorPass'), round('person', say('settings'), openSettings)),
  h('h1', { tabindex: -1 }, title),
];

function home() {
  const { tasks, draft, schedules } = store.state;
  const need = tasks.filter((task) => needsYou(task) || task.state === 'running');
  const soon = tasks.filter((task) => task.state === 'waiting');
  const done = tasks.filter((task) => task.state === 'done');
  const list = (name, items) => items.length > 0 && h('section', { 'aria-labelledby': name }, h('h2.minor', { id: name }, say(name)), h('ul.cards', {}, items));
  const grouped = need.length > 0 || (done.length > 0 && soon.length > 0);
  return [h('div.scroll', {}, top(say('app')), usage(),
    !schedules && tasks.some((task) => !task.once) && h('section.card.off', {}, h('div', {}, h('strong', {}, say('offTitle')), h('span', {}, say('offText'))),
      button(say('turnOn'), () => store.turn('schedules', true), 'primary.small')),
    away(tasks),
    !tasks.length && !draft?.failed && empty(),
    grouped ? [list('needYou', [draft?.failed && unset(draft), ...need.map(card)].filter(Boolean)), list('finished', done.map(card)), list('soon', soon.map(card))]
      : h('ul.cards', {}, draft?.failed && unset(draft), [...done, ...soon].map(card))),
  h('div.dock', {}, composer(say('newAsk'), store.readyAccount(), plan), tabs())];
}

/* A chat with one agent. */

const bubble = (text) => h('p.mine', {}, text);
const from = (id) => h('span.chip.from', {}, mark(id), account(id).name);

function chatTop(id, title, line) {
  return h('header.with', {}, round('back', say('back'), () => { const last = view.id ?? 'draft'; go('home'); screen.querySelector(`[data-task="${last}"] .open`)?.focus({ preventScroll: true }); }, 'plain'), face(id, '.mid'),
    h('div', {}, h('h1', { tabindex: -1 }, title), h('p', {}, line)), h('span.round', { 'aria-hidden': 'true' }, icon('more')));
}

function receipt(task) {
  const worked = task.state === 'done';
  return h('ol.receipt', { 'aria-label': say('check') }, [['started', task.state !== 'missed'], ['worked', worked], ['saved', worked]].map(([key, ok]) => h(`li${ok ? '.ok' : ''}`, {},
    icon(ok ? 'tick' : 'close'), say(key), h('span.unseen', {}, `: ${say(ok ? 'yes' : 'no')}`))));
}

function agentChat() {
  const task = store.find(view.id);
  const asked = task.once ? say('askDinner') : task.text ?? say(`${task.id}Q`);
  return [chatTop(task.id, voice.title(task), NAMES[task.id] ?? NAMES.own),
    h('div.scroll.talk', {},
      !task.once && h('div.plan', {}, icon('clock'), h('span', {}, h('strong', {}, `${say(task.days ?? 'every')}, ${voice.time(task.time)}`),
        h('span', {}, task.paused ? say('paused') : say('next', { when: next(task) }))),
      button(say(task.paused ? 'resume' : 'pause'), () => store.toggle(task.id, 'paused'), 'quiet.small')),
      bubble(asked),
      h('div.reply', {}, from(task.account),
        needsYou(task) && h('section.card.notice', {}, h('h2', {}, say(task.state === 'empty' ? 'noAnswer' : 'didNot')), h('p', {}, reasonOf(task)), receipt(task), fixButton(task)),
        task.state === 'running' && h('p.thinking', {}, say('running')),
        task.state === 'waiting' && h('p', {}, say('isSetText', { when: next(task) })),
        task.state === 'done' && [h('p', {}, voice.answer(task)), h('p.meta', {}, `${statusOf(task)}, ${voice.time(task.ran)}`)]),
      task.movedFrom && task.state === 'done' && h('label.card.always', {},
        h('input', { type: 'checkbox', role: 'switch', checked: task.autoMove, onchange: () => store.toggle(task.id, 'autoMove') }),
        h('span', {}, say('autoMove', { account: account(task.movedFrom).name, other: account(task.account).name }))),
      (task.log ?? []).map(({ text, time }) => [bubble(text), h('div.reply', {}, from(task.account),
        h('p', {}, time === null ? say('hint') : say('moved', { time: voice.time(time), when: next({ ...task, time }) })))])),
    h('div.dock', {}, composer(say('message', { name: NAMES[task.id] ?? NAMES.own }), task.account, (text) => {
      store.answerIn(task.id, text, task.once ? null : readRequest(text).time);
      screen.querySelector('.scroll').scrollTop = 1e6;
      screen.querySelector('.composer input').focus();
    }, h('span.clip', { 'aria-hidden': 'true' }, icon('clip'))))];
}

/* A new schedule, set inside the chat that asked for it. */

function plan(text) {
  const { time, days } = readRequest(text);
  Object.assign(view, { at: 'new', id: null, step: 'edit', guessed: time === null });
  store.keepDraft({ text, time: time ?? 480, days });
  screen.querySelector('h1').focus({ preventScroll: true });
}

const clockValue = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

function choices(name, values, current, onpick) {
  return h('div.choices', { role: 'radiogroup', 'aria-label': say(name) }, values.map(([value, label]) => h('label', {},
    h('input', { type: 'radio', name, value, checked: value === current, onchange: () => onpick(value) }), h('span', {}, label))));
}

function fields(draft) {
  const change = (part) => store.keepDraft({ ...store.state.draft, ...part });
  return [
    h('label.field', {}, say('when'), h('input', { type: 'time', value: clockValue(draft.time), onchange: ({ target }) => {
      if (target.value) { view.guessed = false; change({ time: readRequest(target.value).time }); }
    } })),
    view.guessed && h('p.meta', {}, say('noTime')),
    choices('days', [['every', say('every')], ['weekdays', say('weekdays')]], draft.days, (days) => change({ days })),
  ];
}

function newChat() {
  const { draft, tasks } = store.state;
  const id = store.readyAccount();
  const failed = view.step === 'failed';
  const busy = view.step === 'busy';
  const off = store.blockers();
  const task = draft ? null : tasks.at(-1);
  const lead = task ? [h('h2', {}, say('isSet')), h('p', {}, say('isSetText', { when: next(task) })), button(say('done'), () => go('home'))]
    : failed ? [h('h2', {}, say('failed')), h('p', {}, say('failedText', { time: voice.time(draft.time) })),
      h('div.checked', {}, h('h3', {}, say('checked')),
        h('ul', {}, [say('schedulesOn'), say('notificationsOn'), say('accountOn', { account: account(id).name })].map((line) => h('li', {}, icon('tick'), line))),
        h('p', {}, say('ours'))),
      button(say('tryAgain'), setIt, 'primary.finish'), button(say('keep'), () => go('home'), 'quiet'), h('p.meta', {}, triedText(draft))]
      : [h('h2', {}, say('setTitle')), fields(draft),
        off.length > 0 && h('div.needs', {}, h('h3', {}, say(off.length > 1 ? 'needs' : 'needsOne')), off.map((name) => h('div.need', {},
          h('div', {}, h('strong', {}, say(name)), h('span', {}, say(`${name}Why`))),
          button(say('turnOn'), () => { store.turn(name, true); screen.querySelector('.need button, .finish')?.focus(); }, 'primary.small')))),
        h('p.meta', {}, say('firstRun', { when: next(draft) })),
        button(busy ? say('setting') : say('set'), setIt, 'primary.finish', { disabled: off.length > 0 || busy })];
  return [chatTop('own', say('newAgent'), NAMES.own),
    h('div.scroll.talk', {}, bubble((task ?? draft).text), h('div.reply', {}, from(id), h(`section.card.${failed ? 'notice' : 'ask'}`, {}, lead))),
    h('div.dock', {}, composer(say('message', { name: NAMES.own }), id, (text) => plan(text), h('span.clip', { 'aria-hidden': 'true' }, icon('clip'))))];
}

function setIt() {
  const { draft } = store.state;
  view.step = 'busy';
  draw();
  setTimeout(() => {
    const result = store.setSchedule(draft);
    view.step = result === 'failed' ? 'failed' : 'edit';
    draw();
    announce(result === 'set' ? say('isSet') : say('failed'));
  }, 900);
}

/* The other tabs, and the settings where the real app keeps its Schedules switch. */

const wallet = () => [h('div.scroll', {}, top(say('walletTitle')), h('h2.minor', {}, say('accounts')),
  h('ul.cards', {}, Object.entries(store.state.accounts).map(([id, { name, used, back }]) => h('li.card.holder', {}, mark(id), h('strong', {}, name),
    h('span', {}, used >= 100 ? say('full', { back: voice.time(back) }) : say('used', { used })))))), h('div.dock', {}, tabs())];

const browser = () => [h('div.scroll', {}, top(say('browser')), h('p.meta', {}, say('outside'))), h('div.dock', {}, tabs())];

function settings() {
  const setting = (name) => h('label.card.setting', {}, h('span', {}, h('strong', {}, say(name)), h('span', {}, say(`${name}Text`))),
    h('input', { type: 'checkbox', role: 'switch', checked: store.state[name], onchange: ({ target }) => { store.turn(name, target.checked); sheet.querySelectorAll('input')[name === 'schedules' ? 0 : 1].focus(); } }));
  return [h('header', {}, h('h2', { tabindex: -1, id: 'sheet-title' }, say('walletTitle')), round('close', say('close'), closeSettings)),
    h('h3.big-title', {}, say('settings')), setting('schedules'), setting('notifications'),
    h('section.card.wallets', {}, h('strong', {}, say('wallets')), h('div', {}, say('walletOne'), h('span.good', {}, say('inUse'))))];
}

function openSettings() {
  view.settings = true;
  draw();
  sheet.querySelector('h2').focus();
}

function closeSettings() {
  view.settings = false;
  draw();
  screen.querySelector('.brand .round')?.focus();
}

/* Around the phone. */

function controls() {
  const group = (name, node) => h('div.group', {}, h('h3', {}, say(name)), node);
  return h('div.controls', {},
    group('situation', choices('situation', Object.keys(SITUATIONS).map((name) => [name, say(name)]), store.state.situation, (name) => { options.close(); start(name); })),
    group('look', choices('look', [['light', say('light')], ['dark', say('dark')]], view.theme, (theme) => { view.theme = theme; save('theme', theme); dress(); })),
    group('language', choices('language', [['en', 'English'], ['ar', 'العربية']], view.locale, (locale) => { view.locale = locale; save('lang', locale); voice = speaker(locale); dress(); draw(); })));
}

function start(name) {
  Object.assign(view, { at: 'home', id: null, step: 'edit', settings: false });
  store.reset(name);
  if (name === 'fails') {
    plan(say('ex1'));
  }
}

function draw() {
  const place = view.at + view.id;
  const old = screen.dataset.place === place ? screen.querySelector('.scroll')?.scrollTop ?? 0 : 0;
  const held = document.activeElement?.closest?.('[data-task]')?.dataset.task;
  if (view.at === 'chat' && !store.find(view.id)) {
    view.at = 'home';
  }
  if (view.at === 'new' && !store.state.draft && !store.state.tasks.length) {
    view.at = 'home';
  }
  screen.dataset.place = place;
  screen.replaceChildren(...{ home, chat: agentChat, new: newChat, browser, wallet }[view.at]().flat());
  screen.querySelector('.scroll').scrollTop = old;
  if (held) {
    screen.querySelector(`[data-task="${held}"] .open`)?.focus({ preventScroll: true });
  }
  $('#clock').textContent = voice.time(store.state.now).replace(/\s.*/, '');
  $('#phone').classList.toggle('covered', view.settings);
  screen.inert = view.settings;
  sheet.hidden = !view.settings;
  if (view.settings) {
    sheet.replaceChildren(...settings());
  }
  $('#controls').replaceChildren(controls());
}

function openChat() {
  if (wide.matches) {
    chat.querySelector('textarea, input')?.focus();
  } else {
    chat.show();
  }
}

// The words, the direction and the theme of everything around the phone, the chat's included.
function dress() {
  const root = document.documentElement;
  root.lang = view.locale;
  root.dir = view.locale === 'ar' ? 'rtl' : 'ltr';
  root.dataset.theme = view.theme;
  root.dataset.aicTheme = view.theme;
  const name = view.locale === 'ar' ? 'أنجالي سريفاستافا' : 'Anjali Srivastava';
  for (const [id, words] of Object.entries({
    'about-title': say('aboutTitle'), 'about-text': say('aboutText'), concept: say('concept', { name }), strip: say('strip', { name }),
    'open-options': say('options'), 'close-options': say('done'), 'system-link': say('system'), 'compare-link': say('compare'), 'study-link': say('study'),
  })) {
    $(`#${id}`).textContent = words;
  }
  for (const [key, value] of Object.entries({
    locale: view.locale, heading: say('chat'), intro: say('chatIntro'), placeholder: say('chatPlaceholder'),
    suggestions: JSON.stringify([say('q1'), say('q2'), say('q3')]),
  })) {
    chat.setAttribute(key, value);
  }
}

const placeChat = () => chat.setAttribute('variant', wide.matches ? 'inline' : 'panel');

// On a phone the app fills the screen, so what surrounds it moves into a dialog.
$('#open-options').addEventListener('click', () => { $('#options-body').append($('#around')); options.showModal(); });
options.addEventListener('close', () => $('#about').append($('#around')));
$('#close-options').addEventListener('click', () => options.close());
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && view.settings) {
    closeSettings();
  }
});

chat.tools = createTools(store, () => voice);
wide.addEventListener('change', placeChat);
store.subscribe(draw);
placeChat();
dress();
start(store.state.situation);
