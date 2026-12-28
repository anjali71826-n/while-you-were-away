// The chat's tools. They read and change the same state as the screen, in the page. The two that change something wait
// for the visitor's approval in the chat, and answer with what happened rather than with what was asked.
import { needsYou, nextRun, readRequest } from './store.js';

// The chat element takes a string, and an error thrown here reaches the model as a failed call.
const text = (value, isError = false) => {
  const answer = JSON.stringify(value);
  if (isError) {
    throw new Error(answer);
  }
  return answer;
};

export function createTools(store, voice) {
  const v = voice;
  const describe = (task) => {
    const fix = store.fixFor(task);
    const account = store.state.accounts[task.account];
    return {
      id: task.id,
      task: v().title(task),
      state: { done: 'ran', missed: 'did not run', empty: 'finished, but with no answer', running: 'running', waiting: 'not run yet' }[task.state],
      ...(task.once ? { planned: 'once, at once' } : { planned: v().time(task.time), next: v().when(nextRun(task, store.state.now)) }),
      account: account.name,
      ...(task.state === 'done' ? { answer: v().answer(task) } : {}),
      ...(needsYou(task) ? {
        why: v().say(task.reason, { account: account.name, back: account.back && v().time(account.back), time: v().time(450) }),
        fix: v().say(fix.kind, { account: store.state.accounts[fix.account]?.name }),
      } : {}),
    };
  };

  const TOOLS = [
    {
      name: 'list_tasks',
      title: 'Read your tasks',
      description: 'Every scheduled task: whether it ran, whether it left an answer, why not, the one step that fixes it, and its next run.',
      annotations: { readOnlyHint: true },
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      run: () => text({ tasks: store.state.tasks.map(describe), off: store.blockers() }),
    },
    {
      name: 'fix_task',
      title: 'Fix a task and run it now',
      description: 'Takes the fix that list_tasks names for one task that did not run or left no answer, then runs it. Call it once per task.',
      inputSchema: {
        type: 'object',
        properties: { task: { type: 'string', description: 'The id of the task.' }, step: { type: 'string', description: 'The fix, copied from list_tasks.' } },
        required: ['task', 'step'],
        additionalProperties: false,
      },
      run: ({ task: id }) => {
        if (!store.start(id)) {
          return text({ error: 'This task has nothing to fix. Read the tasks again.' }, true);
        }
        store.finish(id);
        return text({ ran: true, ...describe(store.find(id)) });
      },
    },
    {
      name: 'set_schedule',
      title: 'Set a schedule',
      description: 'Sets a task that runs at a time every day or every weekday. The answer says whether it is set. When it is not, nothing will run.',
      inputSchema: {
        type: 'object',
        properties: {
          task: { type: 'string', description: 'What the agent does, in a few words.' },
          time: { type: 'string', description: 'The time as HH:MM, from 00:00 to 23:59.' },
          days: { type: 'string', enum: ['every', 'weekdays'] },
        },
        required: ['task', 'time', 'days'],
        additionalProperties: false,
      },
      run: ({ task, time, days }) => {
        const minutes = /^\d{1,2}:\d{2}$/.test(time) ? readRequest(time).time : null;
        if (minutes === null) {
          return text({ set: false, error: 'The time must be HH:MM.' }, true);
        }
        const result = store.setSchedule({ text: task, time: minutes, days });
        return {
          set: () => text({ set: true, next: v().when(nextRun({ time: minutes, days }, store.state.now)) }),
          blocked: () => text({ set: false, why: `Off: ${store.blockers().join(', ')}. The person turns these on in Settings.` }, true),
          failed: () => text({ set: false, why: 'TensorPass could not save it. The request is kept, so it can be tried again.' }, true),
        }[result]();
      },
    },
  ];

  return {
    listTools: async () => TOOLS.map(({ run, ...tool }) => tool),
    async callTool(name, args) {
      const tool = TOOLS.find((one) => one.name === name);
      return tool ? tool.run(args ?? {}) : text({ error: `No tool named ${name}.` }, true);
    },
  };
}
