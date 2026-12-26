# Architecture

SABLE is one program: a Node server with a web interface. The Windows app starts that server on the laptop; the iPhone opens
the same interface. There is one owner and one database, so every device shows the same data.

```
 iPhone (PWA) ──HTTPS (Tailscale)──┐
 Browser ──────────────────────────┤      ┌─ SQLite (node:sqlite) + daily backups
 Windows app (Electron) ───────────┴─► server/index.js (Express 5 + ws)
   wake word, alarms, laptop actions       │   ├─ routes/      HTTP API, input checks, rate limits
                                           │   ├─ services/    alarms, tasks, documents, diagnostics, world data …
                                           │   ├─ finance/     bank sync, categories, calculations
                                           │   ├─ sable/       agents, approvals, usage limits, studio, revenue, trading lab
                                           │   ├─ security/    sign-in, sessions, encryption, audit
                                           │   └─ scheduler.js reminders, routines, backups, bank and calendar sync
                                           └─► Claude · Open-Meteo · Monzo · Google Calendar · ElevenLabs/OpenAI voice · public data
```

## Decisions

| Decision | Why | What it costs |
|---|---|---|
| Keep Node + Express + SQLite instead of moving to Next.js/PostgreSQL | It works, is tested end to end, and runs on a laptop with nothing to install or pay for | One server process and one owner; more users would need a different database and account model |
| Plain ES modules, no build step | What is in `public/` is what runs, and the strict content security policy stays simple | No component framework |
| Agent queue inside the database (`agent_runs`) | Survives restarts and closed browsers without another service | One worker process |
| Electron for Windows | Tray, wake word and alarms need a background process | Large installer |

## The interface

- `public/index.html`: the shell (sidebar, top bar, dock, sign-in, dialogs). `public/js/app.js` holds the section list, navigation and routing (`?tab=…&view=…`).
- `public/js/views/*.js`: one module per section, loaded when first opened. A view renders into the element it is given and returns a clean-up function.
- `public/js/widgets.js`: the movable Home cards. Order, folded and hidden cards are kept per device in the browser (`sabel.desk`).
- `public/js/core.js` + `neural.js`: the AI core. `corestate.js` turns real events (listening, thinking, speaking, running a tool, waiting for approval, error, offline) into one state; nothing else can move the core.
- `public/sable-glass.css`: the glass theme. Every rule is limited to `html:not(.mc-mode)`, because Mission Control keeps its own dark look (`goc.css`).
- `public/sw.js`: offline copy of the interface. **Change the cache name whenever a listed file changes.**
- Live updates arrive over one WebSocket; the interface reloads only the affected card.

The 7.1 redesign added views and changed appearance only. Version 7.2 added one migration (012), the content and market analysis routes, and no replacements.

| New page | Where its data comes from |
|---|---|
| Home cards | `/api/home`, `/api/finance`, `/api/diagnostics`, `/api/sable/usage`, `/api/notifications`, `/api/runs` |
| Business Overview | `/api/revenue`, `/api/business/summary`, invoices, tasks |
| Ideas (all kinds) | studio projects, opportunities, creative projects and suggested ideas; saving goes back to the same place |
| Finance: transactions, spending, income, savings | `/api/finance`, `/api/finance/transactions`, savings goals |
| Trading overview, watchlist, ideas | saved price histories, paper accounts, backtests, journal, strategies |

## Files on disk

`JARVIS_DATA_DIR` (on Windows `%APPDATA%\SABLE\data`, or `%APPDATA%\JARVIS\data` if you updated from a JARVIS version; `/data` in Docker) holds `jarvis.db`, `backups/`, `studio/` (workspaces),
documents, sounds and the generated encryption key. 
## Old names kept inside the program

You don't see these. Renaming them would sign you out, lose data or break the update: `JARVIS_…` settings, `jarvis.db`, `jarvis.log`, the app id `com.jarvis.desktop` (Windows uses it to recognise an update), the cookie `jarvis_session`, the header `x-jarvis`, and `window.__jarvis…`. The wake word "Hey JARVIS" is the only one you meet; see `KNOWN_LIMITATIONS.md`.

See also `AGENT_SYSTEM.md`, `DATABASE_SCHEMA.md`, `docs/mission-control.md`, `docs/voice.md`.
