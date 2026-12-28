# While you were away

A phone-first concept for scheduled agents in the TensorPass app: set a task, know whether it is really set, and see what ran, what didn't and why. Built with [AI Connect](https://github.com/tensorpass/aiconnect). An independent concept, not made by TensorPass. It is drawn inside the app's own look, measured on my screenshots, and the agents' pictures are my own. The tasks and answers in it are made up.

[Open the prototype](https://anjali71826-n.github.io/while-you-were-away/) · [Case study](https://anjali71826-n.github.io/while-you-were-away/case-study.html) · [Before and after](https://anjali71826-n.github.io/while-you-were-away/compare.html)

The case study has the research, the decisions and how I used AI.

## The problem

I asked the TensorPass app on my iPhone for one design tip a day. It refused 4 times out of 4, with Schedules on. It gave no reason I could act on, and the Agents list showed the failed agents exactly like the one that worked. That is one person on one phone on one evening, and I don't know the cause.

## The spec

**When** I give an agent a task for later, **I want** to know that it is set and what came of it, **so that** I don't wait for an answer that never comes.

| The task | What the person sees | What they can do |
|---|---|---|
| Can't be set, a setting is off | Which setting, and what it does | Turn it on in the same chat |
| Can't be set, their side is fine | "This isn't set. Nothing will run at 8:00 AM", and the checks already made | Try again, or keep it |
| Is set | The first run, with day and time | Pause it |
| Ran and left an answer | The answer | Open it |
| Finished with no answer | "No answer", and what was skipped | Run it again |
| Never started | "Didn't run", and why | One fix, named on the button |

Rules:

1. Nothing says "set" until it is saved.
2. "Ran" needs an answer. A run that started and left nothing is shown as "No answer".
3. One request is one card. A retry never adds another agent.
4. The request is never typed twice.
5. In the chat, every change waits for approval.

Out of scope: why the real app refused, sharing tasks, and tasks that react to events instead of a time.

## What I assumed

A used-up account or a locked wallet stopping a run is my reading of the app's public pages. I never saw a scheduled run, because I couldn't set one.

## Run it

```bash
npm test
npm start
```

`?show=morning|calm|first|fails`, `?lang=ar` and `?theme=dark` open a state. [Before and after](compare.html) sets the screens beside my screenshots of the real app. The [design system](system.html) has the colours, their contrast, the states and the controls.

`store.js` holds the state and the rules, `words.js` every word in English and Arabic, `tools.js` the three chat tools, `app.js` the screens, and `icons.js` and `art.js` the drawings. The account marks are from Simple Icons, and the fonts are under the OFL. TensorPass's logo and the account marks belong to their owners.

The Arabic needs a native speaker's check. The chat has been tested with a simulated AI account only.
