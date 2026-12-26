# Agent system

Code: `server/sable/` — `runs.js` (queue), `worker.js` (loop), `tools.js` (tools and levels), `agents.js` (who may use what),
`approvals.js`, `usage.js` (spending limits), `sandbox.js`.

## Life of a task

1. You (or an automation you approved) create a run. It is stored in `agent_runs`, so nothing is lost if the browser closes.
   - Every agent except Drafting uses Claude, so its cost is agreed first. If you start it on a page, you are asked there and then. If the assistant or a schedule starts it, it is saved and waits in Approvals.
2. The worker claims it with a lease, asks Claude, checks and runs the requested tools, and saves a checkpoint after every step.
3. If the server stops, the run continues from the checkpoint. A tool call that already finished is never repeated. After three interruptions the run is marked failed.
4. The finished result is checked (for example: cited pages must be ones the agent really opened; code must pass its tests) and shown with its cost, sources and event log.

States: `queued → running → completed`, with `waiting_input`, `waiting_approval`, `paused`, `failed`, `cancelled`. **Stop agents** in the top bar stops everything at once.

## Agents

All of these use Claude and ask before spending, except Drafting.

| Agent | Does | Tools |
|---|---|---|
| Drafting | First drafts of ideas, plans, scripts and summaries. **Free: it uses the local AI on this computer.** It can't search the web, and its result says that nothing was looked up | none |
| Coordinator | Splits a goal between the others and combines their results | none of its own |
| Business research | Finds and scores opportunities, with evidence (web) | opportunities, tasks, notes |
| Market intelligence | Competitors, prices, news, with dates and sources (web) | market subjects, tasks, notes |
| Game design | Original games, research and design documents (web) | studio projects, tasks, notes |
| Video and content | Ideas, scripts, storyboards, plans (web) | content, tasks, notes |
| Software development | Writes code in one isolated workspace | workspace files, checks, publish |
| Quality assurance | Runs and adds tests, reports defects | workspace files, checks, tasks |
| Financial analysis | Reads your recorded figures, prepares draft invoices | figures, calculator, draft invoice |
| Trading research | Market analysis, news and backtests; pretend money only (web) | price data, analysis, risk, strategies, backtests, journal |
| Operations | Tasks, reminders, calendar, drafts, schedules | planning tools |

## Permission levels

The level belongs to the tool in `tools.js`. The model cannot see or change it.

- **Level 1, runs on its own:** research, drafts, internal records, code in an isolated workspace.
- **Level 2, needs your approval of that exact action:** publishing a studio project, adding an event to Google Calendar, repeating a task on a schedule.
- **Level 3, does not exist:** payments, live trades, sending messages, shell access, other accounts. There is no tool for any of these.

An approval stores the exact action and a hash of it. It is checked again when it runs, works once, and expires after 24 hours. Only a signed-in person can decide it; there is no tool for approving.

## Limits

Each run has a step limit and a budget (£2 unless changed). A coordinated task and its steps share one budget. Requests reserve their worst-case cost first, so several at once can't slip past a limit. The daily (£5) and monthly (£30) limits apply on top. See `COSTS.md`.

- **Agreeing to a cost** covers that one task, up to its budget (`agent_runs.paid_ok`). Raising the budget asks again.
- **Scheduled tasks** ask every time, in Approvals. You can turn that off in AI & costs → Spending; it only works when "Claude API" or "Automatic hybrid" is chosen.
- **No Claude credit left:** the task is paused, not lost. Resume it when you like.
- **Local AI not running:** a Drafting task waits and starts by itself when the local AI is back.
- **No Claude key:** the other agents say they aren't set up. Drafting still works.

## Adding a tool or agent

Add the tool to `TOOLS` with a strict schema and a level, add its name to the agents that may use it, and add a test to `test/sable.test.js`. Anything that spends money, publishes, or reaches another person must be level 2 or not exist.
