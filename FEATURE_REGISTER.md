# Feature register

Version 7.3.0 Release Candidate 1, 26 December 2026. Every feature asked for in the specification, the redesign and the additional directive.

| Status | Meaning here |
|---|---|
| VERIFIED | A test that exercises the feature itself has passed (not just that its page opens) |
| TESTING | It works from start to finish with a stand-in for Claude or for the local AI. How good the real answers are has not been measured, unless the row says so |
| IMPLEMENTED | Built, but no test covers it fully |
| IN DEVELOPMENT | Partly there; the gap is named |
| REQUIRES EXTERNAL CONNECTION | Built, and needs an account, key or service of yours to be tried for real |
| BLOCKED | Can't go on without a decision from you |
| NOT STARTED | Doesn't exist |

**Tests:** S = server tests (`npm test`), J = whole journey (`test/journey.js`), W = the same journey in the installed Windows app (`desktop/test/windows-installed-e2e.js`), U = interface checks (`test/ui-check.js`), D = desktop tests, E = the packaged app on a test computer (`desktop/test/electron-local-e2e.js`). Results are in [`TEST_REPORT.md`](TEST_REPORT.md).
**"Claude key" under Needs** means a paid Claude request: SABLE asks first and shows the most it can cost. **"Local AI"** means the free AI on your own computer.
**Where:** pages are in `public/js/views/`, server parts in `server/sable/` or `server/services/`, tables in `DATABASE_SCHEMA.md`.

## Start-up and interface

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Start-up sequence: dark, core, light trails, name, five steps, glass into the Command Centre | `startup.js` | `services/boot.js` | settings | — | S, U, W | VERIFIED | Smoothness on a real graphics card not measured |
| Its five steps are real checks; no percentages; skip; reduced motion; a slow service never blocks it | `startup.js` | `services/boot.js` | — | — | S, U | VERIFIED | — |
| Glass interface, sidebar, dock, movable Home cards | `app.js`, `home.js` | — | per device | — | U | VERIFIED | Card positions don't follow you to another device |
| Phone layout | all | — | — | — | U | VERIFIED | Emulated phone only; not a real iPhone |
| Mission Control | `mission.js` | `services/ops` | op_records | public sources | S, U | VERIFIED | — |

## AI and costs

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Starts and works with no API key | `keys.html` (tray only) | `routes/auth.js`, desktop | — | — | E: "with no API key at all, SABLE opens without asking for one" | VERIFIED | — |
| Local AI: conversation, ideas, tasks by asking, briefings, summaries, proposals, text documents | `talk.js`, `usage.js` | `ai/assistant.js`, `ai/ollama.js` | settings, conversations | Ollama and a downloaded model | S: `local-ai.test.js`, J, W, E | TESTING | Tried with real models too (`test/local-model.js`, results in `docs/local-model-results.json`). Quality and speed on your computer are not measured until you run the speed test |
| Weather and price figures come from SABLE's own data, never from the model | `talk.js` | `ai/assistant.js` | market_series | — | S: "a price or forecast the model makes up is not passed on"; "a Bitcoin price is answered on this computer from the stored figure, with its date" | VERIFIED | It covers weather, Bitcoin and pounds to dollars. The model can still be wrong about other facts |
| Choosing who answers: Local AI, Automatic hybrid, Claude API | `usage.js` | `ai/policy.js` | settings | — | S: "hybrid answers locally, and offers Claude for harder questions without using it", J | VERIFIED | — |
| Claude as the main assistant: choose its model; a daily amount for conversation without being asked | `usage.js` | `ai/policy.js`, `config.js` | settings, ai_permits | Claude key | S: "with Claude chosen, conversation can flow up to a daily amount…", "the Claude model is chosen in the app…" | TESTING | Tested with a stand-in for Claude |
| Plain requests without any AI: reminders, to-dos, alarms, notes, reading the list | `talk.js` | `ai/plain.js` | as each module | — | S: `plain.test.js`, "a plain request is done at once, without asking the model" | VERIFIED | English only |
| Never switches to Claude by itself, also when the local AI stops | `talk.js` | `ai/policy.js` | — | — | S: "when the local AI stops, SABLE says so, offers Claude and waits" | VERIFIED | — |
| Permission before every paid request, with the most it can cost | `paid.js` | `ai/policy.js`, `sable/usage.js` | ai_permits | — | S: "Claude is asked for by name, priced first, and only used after a yes"; "an approval can't be moved to another request, another device, or approved after a no"; J | VERIFIED | — |
| Scheduled tasks and tasks started by the assistant wait for a yes | `approvals.js` | `sable/service.js`, `approvals.js` | agent_runs, approvals | — | S: "web research and agents ask first; the assistant and schedules can only leave them waiting" | VERIFIED | — |
| Limits: £5 a day, £30 a month, £2 a task; your own amount for asking | `usage.js` | `sable/usage.js` | settings, ai_usage | — | S: "daily and monthly budgets stop Claude even after a yes; local AI carries on"; "choosing Claude still asks every time, unless the user sets an amount" | VERIFIED | Claude only. Cloud voices are billed separately and not counted |
| Claude credit runs out: says so, answers locally, never buys more | `usage.js` | `brain.js` | kv | — | S: "running out of Claude credit: said plainly, answered locally, and never topped up" | VERIFIED | — |
| Check of this computer, suggested model, download, speed test | `usage.js` | `ai/hardware.js` | kv | Ollama for the download and the speed test | S: "the hardware check, download and speed test work and pick something sensible", J, W | TESTING | The suggestion comes from memory, processor and graphics figures, not from tries on many computers. Reading a graphics card on Windows isn't tested |
| Free background drafting | `agents.js` | `sable/worker.js` | agent_runs | Local AI | S: "free drafting works in the background, and waits by itself when the local AI is off", `final-work.test.js` | TESTING | Several steps, no web. Slow on a weak computer; quality only lightly tried with a real model |
| Cloud voices and paid memory search off until allowed | `usage.js` | `voice.js`, `services/memory.js` | settings | — | S: "cloud voices and paid memory search stay off until they are turned on" | VERIFIED | Picking a cloud voice by name isn't enough |
| What runs where, and what must be switched on | `usage.js` | `routes/ai.js` | — | — | — | IMPLEMENTED | No test of the page's contents |

## Assistant

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Conversation, kept, named, searched, continued | `talk.js` | `brain.js`, `ai/assistant.js` | conversations, messages | Local AI, or Claude key | S, J, W, U | TESTING | Real answers not measured |
| Uses tools: tasks, reminders, alarms, calendar, notes, weather, money, prices, saved ideas | `talk.js` | `ai/assistant.js`, `brain.js` | as each module | Local AI, or Claude key | S, J | TESTING | As above |
| Research from conversation | `talk.js` | `brain.js` | research | Claude key | S | TESTING | As above |
| Remembers only what was saved; asks first | `memory.js` | `services/memory.js` | memories | — | S | VERIFIED | — |
| Project context and earlier work | `projects.js` | `brain.js` | projects | Claude key | S | TESTING | — |
| Hands work to specialist agents | `agents.js` | `sable/agents.js`, `worker.js` | agent_runs | Claude key | S, J, W | TESTING | — |
| Analyse uploaded files | `documents.js` | `routes/upgrade.js` | documents | Local AI for text; Claude key for PDFs | S | TESTING | The local AI reads long documents in part, and says so |
| Voice: speech recognition and speaking on the laptop | `talk.js` | `local-asr.js`, `local-tts.js` | — | — | S, D, U | VERIFIED | Tested with recorded speech, not a person in a room |
| Natural free voices (Kokoro: George, Lewis, Emma, Isabella), with Piper stepping in | `settings.js` | `local-tts.js`, `voice.js` | settings | — | S: `rc-voice.test.js` | TESTING | Works and is understood by SABLE's own recogniser. No person has judged how natural it sounds |
| Wake word "Hey JARVIS" | Windows app | desktop | — | — | D | VERIFIED | — |
| Wake word "Hey SABLE" | Windows app; check under Settings → Wake word & laptop | desktop | — | — | `desktop/test/electron-hey-sable.js` (computer-made voices) | IMPLEMENTED | Measured with computer-made voices only, not yet with your voice. Figures: `docs/voice.md` |
| ElevenLabs voice (paid) | `settings.js` | `voice.js` | — | ElevenLabs key | S (stand-in) | REQUIRES EXTERNAL CONNECTION | — |

## Business ideas and opportunities

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Ask for ideas; industry, competitors, problems, demand, pricing, start-up cost, revenue models, risks | `opportunities.js` | agent `business_research` | opportunities, run_sources | Claude key | S, J, W | TESTING | Quality of real research not measured |
| Claims need a source; one without is marked unverified | `opportunities.js` | `tools.js` | run_sources | — | S, J, W | VERIFIED | — |
| Scoring with fixed weights | `opportunities.js` | `opportunities.js` | opportunities | — | S | VERIFIED | Scores are judgements, not predictions |
| Save, compare side by side, record tests with customers | `opportunities.js` | `opportunities.js` | opportunity_validation | — | S, J, W | VERIFIED | — |
| Turn into a project with a working site | `opportunities.js` | `opportunities.js` | projects, studio_projects | — | S, J, W | VERIFIED | — |

## Game Studio

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Original ideas; genre, audience and competitor research (quick ideas are free in conversation) | `studio.js` | agent `game_design` | studio_projects | Claude key | S, J, W | TESTING | — |
| Design document: mechanics, loops, progression, story, characters, world, levels, monetisation | `studio.js` | `game_design`, `studio.js` | studio_projects | Claude key | S, J, W | TESTING | — |
| Browser game: playable from the first minute | `studio.js` | `templates.js`, `studio.js` | studio_commits | — | S, J, W | VERIFIED | The test plays it with the arrow keys to a score |
| PC and mobile game | `studio.js` | `templates.js` | studio_commits | — | S | IN DEVELOPMENT | They run in a browser. Packaging for Steam or the app stores isn't built |
| Roblox | `studio.js` | `templates.js` | studio_commits | Roblox Studio | S | REQUIRES EXTERNAL CONNECTION | Project files and scripts are produced; they have never been run in Roblox, so don't call them playable yet |
| Code changes by the developer agent, with checks in a sandbox | `studio.js` | `developer`, `sandbox.js` | studio_checks | Claude key | S, J, W | TESTING | — |
| Publishing after your approval | `studio.js` | `approvals.js` | approvals | — | S, J, W | VERIFIED | Publishes on SABLE's own address, not a store |

## Video and Content Studio

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Ideas (quick ones are free in conversation) with audience, originality, competition, difficulty, potential | `content.js` | agent `content` | content_items | Claude key | S, J, W | TESTING | No promise of views or income is made |
| Titles, thumbnail idea, outline, script, storyboard, production plan, search text | `content.js` | `content.js` | content_items | Claude key | S, J, W | TESTING | Thumbnails are described, not drawn |
| Calendar, export, turn into a project | `content.js` | `content.js` | content_items | — | S, J, W | VERIFIED | — |
| Trend and niche research | `content.js` | agent `content` | run_sources | Claude key | S | TESTING | — |
| Performance of your channel | — | — | — | YouTube sign-in | — | NOT STARTED | Plan: read-only YouTube Analytics connection, then a results tab per video |

## Trading Lab (research and pretend money only)

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Bitcoin and other crypto, daily history | `trading.js` | `trading.js` | market_series | Coinbase, no key | S, J, W | VERIFIED | — |
| GBP/USD and other currencies, daily history | `trading.js` | `trading.js` | market_series | European Central Bank, no key | S, J, W | VERIFIED | One rate per working day |
| Refreshes itself; says up to date or outdated; keeps old prices if a source fails | `marketview.js` | `trading.js` | market_series | — | S, J, W | VERIFIED | — |
| Latest price, marked live only when it is | `marketview.js` | `trading.js` | market_quotes | Coinbase | S, J, W | VERIFIED | Currencies have no live price, only the daily rate |
| Analysis: trend, averages, RSI, volatility, levels, similar past periods, with source, time, assumptions and limits | `marketview.js` | `analysis.js` | — | — | S, J, W | VERIFIED | — |
| Risk of a pretend trade; position size | `marketview.js` | `analysis.js` | — | — | S, J, W | VERIFIED | — |
| Backtests on unseen data, strategies compared | `tradingviews.js` | `trading.js` | backtests, strategies | — | S, J, W | VERIFIED | Daily prices only |
| Paper trading and journal | `trading.js` | `trading.js` | paper_accounts, trading_journal | — | S, J, W | VERIFIED | — |
| Daily market briefing, economic news, written analysis | `marketview.js` | agent `trading` | run_sources | Claude key | S, J, W | TESTING | — |
| Real trades | — | — | — | — | S (no such tool exists) | NOT STARTED | On purpose. It would be a separate project with its own safeguards |

## Background work

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Queue, progress, log, cancel, spending per task | `agents.js` | `runs.js`, `worker.js` | agent_runs, run_events | — | S, J, W | VERIFIED | — |
| Goes on with the window closed | Windows app | bundled server | — | — | D | VERIFIED | — |
| Survives a crash or restart without repeating work | `agents.js` | `worker.js` | agent_runs | — | S, J, W | VERIFIED | — |
| Emergency stop | `agents.js` | `runs.js` | kv | — | S, J, W | VERIFIED | — |
| Repeating tasks, with the most a month could cost shown first | `automations.js` | `automations.js` | routines | — | S, J, W | VERIFIED | — |
| **Works while the laptop is off** | — | `render.yaml`, `Dockerfile` | — | A hosted server | — | REQUIRES EXTERNAL CONNECTION | The server is ready to be hosted (about $7 a month). Nothing is hosted. Until then work waits and continues when the laptop is on |
| Longest time a task may run, set by you | `agents.js` | `runs.js`, `worker.js` | agent_runs | — | S: `final-work.test.js` | VERIFIED | Time asleep is not counted |
| Working hours for background work, and Run now | `agents.js` | `runs.js` | settings, agent_runs | — | S: `final-work.test.js` | VERIFIED | The computer has to be on |
| While you were away: what finished, stopped or waits for you | `agents.js`, `home.js` | `runs.js` | agent_runs, kv | — | S: `final-work.test.js` | VERIFIED | — |
| Where each task runs, whether it needs the internet, and what it costs | `agents.js` | `agents.js` | agent_runs | — | S: `final-work.test.js` | VERIFIED | — |
| Prompt for Claude, written from a project | `studio.js` | `studio.js` | studio_projects | — | S: `final-work.test.js` | VERIFIED | You copy it; nothing is sent |

## Automation

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Scheduled and spoken routines, background reports | `automations.js` | `automations.js` | routines, briefings | — | S | VERIFIED | — |
| Conditional triggers ("when this happens, do that") | — | watchlists only | op_records | — | S (watchlists) | IN DEVELOPMENT | World-event watchlists and a warning at 80% of the month's AI limit exist. A general rule builder doesn't |
| Smart home | `smarthome.js` | `smarthome.js` | smart_devices | Home Assistant | S (stand-in) | REQUIRES EXTERNAL CONNECTION | — |

## Personal

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Tasks, projects, goals, habits, notes, focus | several | `work.js`, `records.js` | tasks, projects… | — | S, U | VERIFIED | — |
| Reminders and alarms; alarms wake the laptop | `alarms.js` | `alarms.js`, desktop | alarms | — | S, U, D | VERIFIED | Waking a real sleeping laptop not tested, only that Windows accepts the task |
| Notifications, also to the phone | `notifications.js` | `notify.js` | notifications | — | S, U | VERIFIED | Real iPhone not tested |
| Calendar | `calendar.js` | `calendar.js` | events | Google account | S (stand-in) | REQUIRES EXTERNAL CONNECTION | Local calendar works without it |
| Preferences | `settings.js` | `db.js` | settings | — | S, W | VERIFIED | — |
| Phone paired with the laptop | `settings.js` | `security/auth.js` | devices | Tailscale | S, U | VERIFIED | Through Tailscale on a real phone not tested |

## Business creation and customers

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Websites, web apps, digital products, automation tools: starting files, versions, preview, checks | `studio.js` | `studio.js`, `templates.js` | studio_* | — | S, J, W | VERIFIED | — |
| SaaS and AI products | `studio.js` | `templates.js` | studio_* | — | S | IN DEVELOPMENT | Working prototypes in the browser. Customer accounts, payments and hosting for them aren't built |
| Customers, pipeline, proposals | `business.js` | `records.js` | clients, proposals | — | S, J, W | VERIFIED | Nothing is ever sent to a customer for you |

## Revenue Centre

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Income, expenses, profit, recurring revenue, subscriptions, next payments, project budgets, where each figure came from | `revenue.js`, `money.js` | `revenue.js`, `finance/` | income, subscriptions, projects… | — | S: `final-money.test.js`, J, W | VERIFIED | — |
| Invoices and payment status | `business.js` | `revenue.js` | invoices | — | S, J, W | VERIFIED | You mark them paid. No card payments; not tax advice |
| AI spending, with limits | `usage.js` | `usage.js` | ai_usage | — | S, J, W | VERIFIED | See "AI and costs" above |
| Bank balance and transactions, read only | `money.js` | `finance` | fin_* | Monzo sign-in | S (stand-in) | REQUIRES EXTERNAL CONNECTION | — |
| Taking payments | — | — | — | Payment provider | — | BLOCKED | Needs your decision on a provider and its costs |

## Market intelligence

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Watch competitors and prices, with history of what changed | `market.js` | `market.js` | market_subjects, market_snapshots | Claude key | S | TESTING | — |
| Industry and trend research | `market.js` | agent `market_intelligence` | run_sources | Claude key | S | TESTING | — |
| Customer feedback analysis | `market.js` | agent `market_intelligence` | market_snapshots | Claude key | — | IMPLEMENTED | You can ask an agent; there's no import of reviews and no test of its own |

## Security and data

| Feature | Page | Server | Data | Needs | Tests | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| Sign-in, devices, lock-out after wrong passwords | `settings.js` | `security/auth.js` | users, sessions | — | S, W | VERIFIED | — |
| Every address refuses strangers and other websites | — | `security/` | — | — | S, W | VERIFIED | — |
| Permission levels; approval of one exact action, once | `approvals.js` | `approvals.js` | approvals | — | S, J, W | VERIFIED | — |
| Hostile web pages can't give an agent tools or approvals | — | `tools.js` | — | — | S | VERIFIED | Tested with scripted attacks, not against real Claude |
| Account recovery codes, account deletion, export | `settings.js` | `security/` | recovery_codes | — | S: `final-security.test.js`, J | VERIFIED | Keys saved by the Windows app stay until you remove them |
| An outside service is away or answers badly: clear message, your data is kept | — | `integrations/ask.js` | — | — | S: `final-security.test.js` | VERIFIED | Weather, Monzo and Google; tested with stand-ins |
| Audit log | `diagnostics.js` | `security/` | audit_log | — | S | VERIFIED | — |
| No paid request without permission | — | `ai/policy.js` | ai_permits | — | S: `local-ai.test.js` | VERIFIED | — |
| Keys kept on the server, encrypted by Windows | keys window | desktop | — | — | D, W | VERIFIED | — |
| Two-factor sign-in | — | — | — | — | — | NOT STARTED | Plan: codes from an authenticator app |
| How long data is kept, set by you | — | fixed clean-up of diagnostics (14 to 30 days) | — | — | — | NOT STARTED | Plan: a period per kind of data in Settings |
| Signed installer | — | — | — | A code-signing certificate | — | BLOCKED | Costs money every year; until then Windows shows a warning |
| Up-to-date Electron | — | desktop | — | — | D, E: `electron-security.js`, W | VERIFIED | Electron 45.8.2. Not yet used on a real laptop |

## The installed Windows app

| Feature | Tests | Status | Outstanding |
|---|---|---|---|
| Installs, opens, uses its own server and database | W | TESTING | — |
| Updates version 6.9 and keeps the account and data | W | TESTING | — |
| Called SABLE everywhere you see it | W, U | TESTING | Names inside the program listed in `ARCHITECTURE.md` |
| Laptop actions: open programs, folders, screenshots | D | VERIFIED | — |
