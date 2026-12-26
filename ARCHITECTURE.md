# Architecture

SABLE is one program: a Node server with a web interface. The Windows app starts that server on the laptop; the iPhone opens
the same interface. There is one owner and one database, so every device shows the same data.

```
 iPhone (PWA) ──HTTPS (Tailscale)──┐
 Browser ──────────────────────────┤      ┌─ SQLite (node:sqlite) + daily backups
 Windows app (Electron) ───────────┴─► server/index.js (Express 5 + ws)
   wake word, alarms, laptop actions       │   ├─ routes/      HTTP API, input checks, rate limits
                                           │   ├─ services/    alarms, tasks, documents, diagnostics, world data …
                                           │   ├─ ai/          who answers, the local AI, permission to spend
                                           │   ├─ finance/     bank sync, categories, calculations
                                           │   ├─ sable/       agents, approvals, usage limits, studio, revenue, trading lab
                                           │   ├─ security/    sign-in, sessions, encryption, audit
                                           │   └─ scheduler.js reminders, routines, backups, bank and calendar sync
                                           ├─► Ollama on the same computer (127.0.0.1:11434): the free AI
                                           └─► Claude (optional, asks first) · Open-Meteo · Monzo · Google Calendar · ElevenLabs/OpenAI voice · public data
```

## Who answers: `server/ai/`

| File | Does |
|---|---|
| `policy.js` | Decides which AI does a piece of work, and holds the permission check for paid requests |
| `assistant.js` | One conversation turn with the local model: a short brief, 13 tools, and dates worked out by SABLE instead of the model |
| `ollama.js` | Talks to Ollama. It only uses an address on this computer and refuses models that run on Ollama's own servers |
| `hardware.js` | Looks at the computer, suggests a model, runs the speed test |

- **Three choices:** `local` (default), `hybrid`, `claude`. In `hybrid` the local AI answers and SABLE may show a button offering Claude. If the local AI isn't running, SABLE says so and offers Claude. It never switches by itself.
- **What the local AI does:** conversation, tasks and reminders by asking, summaries, briefings, the daily idea, background drafts, proposals, text documents, trip plans, situation report summaries.
- **What needs Claude:** PDFs, web research and dossiers, and the specialist agents. The list is `FEATURES` in `policy.js`; the page "What runs where" is made from it.
- **The local model can't claim work it didn't do.** SABLE writes the confirmation itself, from the real result. Weather and price figures are worded by SABLE too, and a figure the model makes up for either is not passed on.
- **Permission to spend:** every Claude request goes through `metered()` in `server/sable/usage.js`. That checks the limits, then calls `authorise()` in `policy.js`. Without permission the server answers `402`, the page (`public/js/paid.js`) shows the price and asks, and the same request is sent again with the permission. See `API_DOCUMENTATION.md` and `SECURITY.md`.

### What has to be switched on

| Feature | Where it runs | What must be on |
|---|---|---|
| Local AI: everything in the list above | The computer Ollama is on | That computer |
| Claude: research, agents, PDFs | Anthropic's servers, started by SABLE | The computer or server SABLE is installed on, and the internet |
| Speech recognition and the free voice | The machine SABLE is installed on | That machine |
| Tasks, reminders, alarms, records, schedules | SABLE's own database | That machine |
| Prices, weather, flights, maps | Free public services | That machine, and the internet |

SABLE is normally installed on the laptop, so the laptop must be on. If SABLE were installed on a server, schedules and Claude's background tasks would run with the laptop off. The local AI would then need a model on that server.

## Decisions

| Decision | Why | What it costs |
|---|---|---|
| Keep Node + Express + SQLite instead of moving to Next.js/PostgreSQL | It works, is tested end to end, and runs on a laptop with nothing to install or pay for | One server process and one owner; more users would need a different database and account model |
| Plain ES modules, no build step | What is in `public/` is what runs, and the strict content security policy stays simple | No component framework |
| Agent queue inside the database (`agent_runs`) | Survives restarts and closed browsers without another service | One worker process |
| Free AI on the same computer as the everyday assistant | No cost, and your words stay at home | Smaller model: weaker on facts, no web search |
| Ollama as a separate program | It is free, looked after by others, and works with many computers and graphics cards | One extra thing for the owner to install |
| Electron for Windows | Tray, wake word and alarms need a background process | Large installer |

## The interface

- `public/index.html`: the shell (sidebar, top bar, dock, sign-in, dialogs). `public/js/app.js` holds the section list, navigation and routing (`?tab=…&view=…`).
- `public/js/views/*.js`: one module per section, loaded when first opened. A view renders into the element it is given and returns a clean-up function.
- `public/js/widgets.js`: the movable Home cards. Order, folded and hidden cards are kept per device in the browser (`sabel.desk`).
- `public/js/core.js` + `neural.js`: the AI core. `corestate.js` turns real events (listening, thinking, speaking, running a tool, waiting for approval, error, offline) into one state; nothing else can move the core.
- `public/sable-glass.css`: the glass theme. Every rule is limited to `html:not(.mc-mode)`, because Mission Control keeps its own dark look (`goc.css`).
- `public/sw.js`: offline copy of the interface. **Change the cache name whenever a listed file changes.**
- Live updates arrive over one WebSocket; the interface reloads only the affected card.

The 7.1 redesign added views and changed appearance only. Version 7.2 added migrations 012 and 013, the content and market analysis routes, and no replacements. Version 7.3 added `server/ai/`, `server/routes/ai.js`, migration 014, and the page `views/usage.js` (AI & costs) in place of Usage & costs.

| New page | Where its data comes from |
|---|---|
| Home cards | `/api/home`, `/api/finance`, `/api/diagnostics`, `/api/sable/usage`, `/api/notifications`, `/api/runs` |
| Business Overview | `/api/revenue`, `/api/business/summary`, invoices, tasks |
| Ideas (all kinds) | studio projects, opportunities, creative projects and suggested ideas; saving goes back to the same place |
| Finance: transactions, spending, income, savings | `/api/finance`, `/api/finance/transactions`, savings goals |
| Trading overview, watchlist, ideas | saved price histories, paper accounts, backtests, journal, strategies |

## Files on disk

`JARVIS_DATA_DIR` (on Windows `%APPDATA%\SABLE\data`, or `%APPDATA%\JARVIS\data` if you updated from a JARVIS version; `/data` in Docker) holds `jarvis.db`, `backups/`, `studio/` (workspaces),
documents, sounds and the generated encryption key. Local AI models are kept by Ollama in its own folder, not here.

## Old names kept inside the program

You don't see these. Renaming them would sign you out, lose data or break the update: `JARVIS_…` settings, `jarvis.db`, `jarvis.log`, the app id `com.jarvis.desktop` (Windows uses it to recognise an update), the cookie `jarvis_session`, the header `x-jarvis`, and `window.__jarvis…`. The wake word "Hey JARVIS" is the only one you meet. It still works, beside "Hey SABLE".

See also `AGENT_SYSTEM.md`, `DATABASE_SCHEMA.md`, `docs/mission-control.md`, `docs/voice.md`.
