import assert from 'node:assert/strict';
import test from 'node:test';
import { createStore, needsYou, nextRun, NOW, readRequest, taskName } from '../store.js';

test('each task that needs you names one fix, and the fix makes it run', () => {
  const store = createStore();
  const missed = store.state.tasks.filter(needsYou);
  assert.deepEqual(missed.map((task) => store.fixFor(task).kind), ['again', 'move', 'unlock']);
  for (const { id } of missed) {
    assert.equal(store.start(id), true);
    assert.equal(store.find(id).state, 'running');
    store.finish(id);
    assert.equal(store.find(id).state, 'done');
  }
  assert.equal(store.find('spanish').account, 'claude');
});

test('a task that ran has nothing to fix', () => {
  const store = createStore();
  assert.equal(store.start('story'), false);
});

test('a schedule is not set while something blocks it, and the request is kept', () => {
  const store = createStore('first');
  const request = { text: 'One tip', time: 480, days: 'every' };
  assert.equal(store.setSchedule(request), 'blocked');
  assert.deepEqual(store.state.draft, { ...request, tries: 0 });
  assert.equal(store.state.tasks.length, 0);
  store.turn('schedules', true);
  store.turn('notifications', true);
  assert.equal(store.setSchedule(request), 'set');
  assert.equal(store.state.draft, null);
  assert.equal(store.state.tasks.length, 1);
});

test('a save that fails adds no task, keeps the request, and can be tried again', () => {
  const store = createStore('fails');
  const before = store.state.tasks.length;
  const request = { text: 'One tip', time: 480 };
  assert.equal(store.setSchedule(request), 'failed');
  assert.equal(store.state.tasks.length, before);
  assert.equal(store.state.draft.text, 'One tip');
  assert.equal(store.state.draft.failed, true);
  assert.equal(store.setSchedule(request), 'failed');
  assert.equal(store.state.draft.tries, 2);
  assert.equal(store.setSchedule(request), 'set');
  assert.equal(store.state.tasks.length, before + 1);
});

test('reads the time and the days from a request', () => {
  assert.equal(readRequest('Every day at 8 AM, give me one product design tip').time, 480);
  assert.equal(readRequest('Everyday at 6:30 PM give me 1 tip').time, 1110);
  assert.equal(readRequest('Set a schedule that runs every day at 8 in the morning.').time, 480);
  assert.equal(readRequest('كل يوم الساعة ٨ صباحًا أعطني نصيحة').time, 480);
  assert.equal(readRequest('كل يوم الساعة 7 مساءً اقترح عشاء').time, 1140);
  assert.equal(readRequest('Every weekday at 12 am').time, 0);
  assert.equal(readRequest('Every weekday at 7 AM').days, 'weekdays');
  assert.equal(readRequest('Give me a design tip').time, null);
});

test('the next run is today when its time is still ahead', () => {
  assert.equal(nextRun({ time: NOW + 1 }).day, 0);
  assert.equal(nextRun({ time: NOW }).day, 1);
});

test('a new time from the chat moves the task, and words with no time leave it', () => {
  const store = createStore();
  store.answerIn('dinner', 'Make it 9 AM', 540);
  store.answerIn('dinner', 'Thanks', null);
  assert.equal(store.find('dinner').time, 540);
  assert.equal(store.find('dinner').log.length, 2);
});

test('names a task by what it does, without the time or the words that ask', () => {
  assert.equal(taskName('Schedule a product tip daily at 2:00PM'), 'Product tip');
  assert.equal(taskName('Every day at 8 AM, give me one product design tip'), 'Product design tip');
  assert.equal(taskName('Everyday at 8 AM give me one product design tips'), 'Product design tips');
  assert.equal(taskName('Every weekday at 7 PM, suggest a dinner'), 'Dinner');
  assert.equal(taskName('Remind me to drink water every day at 10'), 'Drink water');
  assert.equal(taskName('Teach me 5 Spanish words each morning'), 'Teach me 5 Spanish words');
  assert.equal(taskName('Set a schedule that runs every day at 8 in the morning. It gives one tip. Title it Design tip.'), 'Design tip');
  assert.equal(taskName('كل يوم الساعة 8 صباحًا، أعطني نصيحة في تصميم المنتجات'), 'نصيحة في تصميم المنتجات');
  assert.equal(taskName('كل يوم الساعة 9 مساءً، احكِ قصة قبل النوم'), 'قصة قبل النوم');
  assert.equal(taskName('daily at 8 AM'), 'daily at 8 AM');
});
