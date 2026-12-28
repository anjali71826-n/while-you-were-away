// What the prototype knows: the tasks, the accounts they run on, and why a task did not run. No screen code here, so
// the page and the chat's tools change the same state through the same functions, and the tests need no browser.

const DAY = 1440;
const at = (hours, minutes = 0) => hours * 60 + minutes;

// The clock of the prototype: a Tuesday morning, except where a situation sets its own.
export const NOW = at(8, 12);
export const LEFT = at(20, 40) - DAY;

const ACCOUNTS = {
  chatgpt: { name: 'ChatGPT', used: 100, back: at(11), signedIn: true },
  claude: { name: 'Claude', used: 18, signedIn: true },
  gemini: { name: 'Gemini', used: 28, signedIn: true },
};

// A run can go wrong in two ways: it never started ('missed'), or it finished with nothing to show ('empty').
// `ran` is the minute of the last run, counted from today's midnight, so last night is negative.
const TASKS = [
  { id: 'story', time: at(21), account: 'gemini', ran: at(21) - DAY, state: 'done' },
  { id: 'weather', time: at(6), account: 'gemini', ran: at(6), state: 'empty', reason: 'nothing' },
  { id: 'spanish', time: at(6, 30), account: 'chatgpt', ran: at(6, 30), state: 'missed', reason: 'limit' },
  { id: 'dinner', time: at(7), account: 'claude', ran: at(7), state: 'done' },
  { id: 'tip', time: at(7, 45), account: 'gemini', ran: at(7, 45), state: 'missed', reason: 'locked' },
];

const calm = () => TASKS.map(({ reason, ...task }) => ({ ...task, account: 'gemini', state: 'done' }));

export const SITUATIONS = {
  morning: () => ({ tasks: TASKS.map((task) => ({ ...task })), locked: true, schedules: true, notifications: true }),
  calm: () => ({ tasks: calm(), locked: false, schedules: true, notifications: true }),
  first: () => ({ tasks: [], locked: false, schedules: false, notifications: false }),
  // The evening of the test on the real app: one task that ran at once, one account, and a schedule that is refused.
  fails: () => ({
    tasks: [{ id: 'dinner', once: true, account: 'chatgpt', ran: at(17, 56), state: 'done' }],
    accounts: { chatgpt: { name: 'ChatGPT', used: 4, signedIn: true } },
    locked: false, schedules: true, notifications: true, saveFails: 2, now: at(18, 2), left: null,
  }),
};

export const needsYou = (task) => task.state === 'missed' || task.state === 'empty';

export function createStore(situation = 'morning') {
  const listeners = new Set();
  let state;

  const changed = () => listeners.forEach((listener) => listener(state));
  const find = (id) => state.tasks.find((task) => task.id === id);

  function reset(name) {
    state = {
      saveFails: 0,
      now: NOW,
      left: LEFT,
      accounts: Object.fromEntries(Object.entries(ACCOUNTS).map(([id, account]) => [id, { ...account }])),
      draft: null,
      ...SITUATIONS[name](),
      situation: name,
    };
    changed();
  }

  // The account with the most room left, which is also what the app's own "Auto" picks.
  function readyAccount() {
    return Object.keys(state.accounts)
      .filter((id) => state.accounts[id].signedIn && state.accounts[id].used < 100)
      .sort((a, b) => state.accounts[a].used - state.accounts[b].used)[0];
  }

  // What stands between a request and a schedule that runs, in the order a person fixes it.
  const blockers = () => ['schedules', 'notifications'].filter((name) => !state[name]);

  // The one step that lets a missed task run now.
  function fixFor(task) {
    if (!needsYou(task)) {
      return null;
    }
    return {
      limit: { kind: 'move', account: readyAccount() },
      nothing: { kind: 'again' },
      locked: { kind: 'unlock' },
    }[task.reason];
  }

  function start(id) {
    const task = find(id);
    const fix = task && fixFor(task);
    if (!fix) {
      return false;
    }
    if (fix.kind === 'move') {
      Object.assign(task, { account: fix.account, movedFrom: task.account });
    }
    // Every fix opens the wallet, since an account answers only from an open one.
    state.locked = false;
    task.state = 'running';
    changed();
    return true;
  }

  function finish(id) {
    const task = find(id);
    if (task?.state === 'running') {
      Object.assign(task, { state: 'done', reason: undefined, ran: state.now, late: true });
      changed();
    }
  }

  // A schedule is set only when this returns 'set'. Every other result keeps the request as a draft.
  function setSchedule({ text, time, days = 'every' }) {
    state.draft = { text, time, days, tries: (state.draft?.tries ?? 0) + 1 };
    let result = 'set';
    if (blockers().length) {
      state.draft.tries -= 1;
      result = 'blocked';
    } else if (state.saveFails > 0) {
      state.saveFails -= 1;
      state.draft.failed = true;
      result = 'failed';
    } else {
      state.tasks.push({
        id: `own-${state.tasks.length}`, text, time, days, account: readyAccount(), state: 'waiting',
      });
      state.draft = null;
    }
    changed();
    return result;
  }

  function turn(name, on) {
    state[name] = on;
    changed();
  }

  // A new time for a task, with the words that asked for it kept in its chat.
  function answerIn(id, text, time) {
    const task = find(id);
    if (time !== null) {
      task.time = time;
    }
    task.log = [...(task.log ?? []), { text, time }];
    changed();
  }

  function toggle(id, key) {
    const task = find(id);
    task[key] = !task[key];
    changed();
  }

  reset(situation);
  return {
    get state() { return state; },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    reset, find, blockers, fixFor, start, finish, setSchedule, turn, toggle, answerIn, readyAccount,
    keepDraft(draft) { state.draft = draft; changed(); },
  };
}

// Minutes until the next run, for a task that runs every day or on weekdays. Today is a Tuesday.
export function nextRun({ time, days = 'every' }, now = NOW) {
  let day = time > now ? 0 : 1;
  const weekday = 2;
  while (days === 'weekdays' && [0, 6].includes((weekday + day) % 7)) {
    day += 1;
  }
  return { day, time };
}

// Reads a time out of a request such as "Every day at 8 AM, give me one design tip". Null when it names none.
export function readRequest(text) {
  const latin = text.replace(/[٠-٩]/g, (digit) => '٠١٢٣٤٥٦٧٨٩'.indexOf(digit));
  const match = latin.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|صباح\S*|مساء\S*|ص|م)?(?=$|[\s,.،])/i);
  let hours = match ? Number(match[1]) : NaN;
  const minutes = match?.[2] ? Number(match[2]) : 0;
  const evening = /^(p|م)/i.test(match?.[3] ?? '') || (!match?.[3] && /evening|tonight|night|المساء|مساءً|الليل/i.test(latin));
  if (evening && hours < 12) {
    hours += 12;
  } else if (match?.[3] && !evening && hours === 12) {
    hours = 0;
  }
  const days = /weekday|week day|أيام العمل/i.test(latin) ? 'weekdays' : 'every';
  return { text: text.trim(), time: hours < 24 && minutes < 60 ? at(hours, minutes) : null, days };
}

// A short name for a task, from the request without its time, its days and the words that ask: "Schedule a product tip
// daily at 2:00PM" is "Product tip". A name given in the request wins.
export function taskName(text) {
  const given = text.match(/(?:title|call|name) it ["“]?([^."”]+)/i);
  if (given) {
    return given[1].trim();
  }
  let name = text
    .replace(/\b(?:(?:on )?(?:every|each)\s*(?:day|weekday|week day|morning|evening|night)|everyday|daily|(?:on )?weekdays)\b/gi, ' ')
    .replace(/(?:\b(?:at|around|by)\s+)?\b\d{1,2}(?::\d{2})?\s*(?:[ap]m\b|[ap]\.m\.)/gi, ' ')
    .replace(/\bat\s+\d{1,2}(?::\d{2})?\b(?:\s+in the (?:morning|evening|afternoon))?/gi, ' ')
    .replace(/كل (?:يوم|صباح|مساء)|يومي[ًا]*|أيام العمل/g, ' ')
    .replace(/(?:الساعة\s*)?[\d٠-٩]{1,2}(?::[\d٠-٩]{2})?\s*(?:صباح\S*|مساء\S*)/g, ' ')
    .replace(/\s+/g, ' ').replace(/\s+([,.،])/g, '$1').replace(/^[\s,.،]+|[\s,.،]+$/g, '');
  const ask = /^(?:please|(?:can|could) you|schedule|remind me to|set up|(?:give|send|tell|show) me|suggest|tell|give|send|أعطني|أرسل لي|اقترح|احكِ|an?|the|one|1)\s+/i;
  while (ask.test(name)) {
    name = name.replace(ask, '');
  }
  return name ? name[0].toUpperCase() + name.slice(1) : text;
}
