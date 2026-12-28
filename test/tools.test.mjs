import assert from 'node:assert/strict';
import test from 'node:test';
import { createStore } from '../store.js';
import { createTools } from '../tools.js';
import { speaker } from '../words.js';

const open = (situation) => {
  const store = createStore(situation);
  return { store, tools: createTools(store, () => speaker('en')) };
};

test('the chat reads a run with no answer as different from one that never started', async () => {
  const { tasks } = JSON.parse(await open().tools.callTool('list_tasks'));
  const state = Object.fromEntries(tasks.map((task) => [task.id, task.state]));
  assert.equal(state.weather, 'finished, but with no answer');
  assert.equal(state.spanish, 'did not run');
  assert.equal(state.story, 'ran');
});

test('a schedule that could not be saved reaches the chat as a failed call', async () => {
  const { store, tools } = open('fails');
  const request = { task: 'One tip', time: '08:00', days: 'every' };
  await assert.rejects(tools.callTool('set_schedule', request), /"set":false/);
  await assert.rejects(tools.callTool('set_schedule', request));
  assert.equal(store.state.draft.failed, true);
  assert.equal(JSON.parse(await tools.callTool('set_schedule', request)).set, true);
});

test('a task that ran once has no next run', async () => {
  const [dinner] = JSON.parse(await open('fails').tools.callTool('list_tasks')).tasks;
  assert.equal(dinner.next, undefined);
});
