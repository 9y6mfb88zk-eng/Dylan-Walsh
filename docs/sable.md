# SABLE OS — design and workspaces (7.0)

SABLE OS is the new identity of the assistant that was JARVIS. **The intelligence is unchanged.** It uses the same AI provider and
model (`server/config.js`), the same tools, memory, conversation engine, voice pipeline and integrations. The persona text in
`server/brain.js` now introduces it as SABLE, and it still answers to "JARVIS" and wakes on "Hey JARVIS".

## Principles

- **On demand.** SABLE works when asked and stops when the task is done.
  - Nothing in the workspaces or the Trading Lab runs by itself.
  - The old background idea engine is off by default; migration `011` turned it off for existing installs. Settings → Preferences shows it with a note that it uses API credit.
  - Every button that asks the AI says so ("One AI request").
  - Tests check that browsing the workspaces and markets makes no AI requests.
- **No fabricated data.**
  - Market prices come only from the named public sources, with their timestamps.
  - AI-generated figures are marked as estimates. The prompts forbid invented statistics, companies, subscriber counts and sources.
  - Deep research uses web search and lists the sources it actually found.
- **Nothing is executed for you.** The Trading Lab has no exchange or broker connection and no order endpoints; a test asserts they don't exist.

## Visual system

| Piece | Where |
|---|---|
| Tokens, Liquid Glass material, components, Home, workspaces, Trading Lab, AI Core, start-up | `public/sable.css` |
| Environments: two crossfading background layers per room, tone (light or dusk) and accent | `public/js/sable/env.js` |
| Motion: page leave and enter with a stagger, pointer-light on cards, the FLIP card-to-sheet expansion, reveal | `public/js/sable/motion.js` |
| Neural sphere core ("sable" design in the shared core renderer) | `public/js/core3d.js` |

- **Liquid Glass.**
  - Panels, cards, menus, sheets, the dock and the top bar share one material: a translucent gradient tint, backdrop blur and saturation, a masked light rim, and a specular sheen that follows the pointer on `.lift` cards.
  - *Settings → Appearance → Liquid Glass*:
    - **Balanced** (default);
    - **High**: adds SVG-filter refraction where Chromium supports it;
    - **Solid**: no backdrop blur at all, with denser tints, for older graphics.
  - Text contrast is tuned separately for the light Home and the dark workspaces.
- **Colour meaning.** Blue = general, Gold = opportunities and business, Purple = creative, Green = completed or positive, Red = warnings and risks. Cards and sheets pick these up through `tint-*` classes and `data-accent`.
- **Environments.**
  - The six room photographs were generated for this project with OpenArt and are stored in `public/env/`:
    - WebP at 2560 px (140–300 KB);
    - plus a 1600 px copy (60–110 KB) for screens that don't need the large one.
  - Rooms: Home (bright mountain, light tone), Business (gold), Content (purple), Game (blue), Trading (green) and Projects.
  - Each room is a background image in `public/env/` (2560 px, plus a 1600 px version for smaller screens) over a gradient fallback, so a missing image never leaves a blank screen.
  - Only the current room and its neighbour layer are in the DOM.
- **Motion.**
  - WAAPI only, no libraries.
  - Pages fade and blur out in 190 ms, then panels rise in a 38 ms stagger (about 0.6 s in total).
  - Cards lift on hover with a spring; a card grows into its detail sheet and shrinks back on close.
  - Nothing animates continuously except the core.
  - `prefers-reduced-motion`, or *Settings → Appearance → Animation: Reduced/Off*, turns these into simple fades.

## Workspaces

- **Shared framework.** The same code (`public/js/sable/workspace.js`) drives Business Lab, Content Studio and Game Studio.
  - **Studio** has a tool bar, a brief, a platform choice (Content and Game), a result count and Generate.
    - Results appear as glass cards and are stored straight away as drafts, so a refresh never loses them.
    - Save keeps them; Clear drafts removes the rest.
  - **Card detail** (the card expands into a sheet) offers:
    - facts, sections, the next step and SABLE's 0–100 score (labelled as a judgement);
    - **Develop** into any other tool, which produces linked child cards or documents;
    - **Deep research**: web search with cited sources, saved on the card;
    - **Make it a project**: a real project with milestones and tasks;
    - a publish date (Content) and Delete.
  - **Saved**: filter by tool, then tick 2–4 cards and press **Compare** for a side-by-side table with the strongest option per row and a recommendation.
  - **Documents** (business plan, script, storyboard, production plan, GDD, mechanics, development plan, code):
    - Read/Edit modes that autosave;
    - word count and, for scripts, spoken length;
    - Copy and Download (`.md`, or `.lua`/`.gd`/`.html`/… for code).
  - **Calendar** (Content Studio): a month view of saved content by publish date, with unscheduled ideas beside it to date.
- **The assistant can do the same.** Ask "SABLE, give me three documentary ideas about Cyprus". The `workspace` tool creates the cards in Content Studio, opens it on your screen, and SABLE summarises what it made.
- **Server pieces.**
  - `server/services/lab.js` holds the tools, prompts and schemas, and `server/routes/labs.js` the routes. Items live in table `lab_items` (migration `011`).
  - All generation uses `brain.structured()` with the same model as the conversation. Research uses `brain.webResearch()`.
  - AI actions are rate-limited: 30 per 10 minutes, and 8 deep-research runs per 10 minutes.

## Trading Lab

| Data | Source | Refresh |
|---|---|---|
| Crypto prices (GBP and USD), 24 h change, market cap | CoinGecko public API | When the page opens or you press Refresh; cached 60 s |
| Crypto daily history (up to 1 year) | CoinGecko `market_chart` | On selection; cached 15 min |
| Currency pairs | European Central Bank reference rates via Frankfurter (published once per working day) | On selection; cached 30–60 min |

- **Indicators** are calculated in the browser from that history (`public/js/sable/ta.js`, unit-tested in `test/labs.test.js`):
  - simple moving averages (20, 50 and 200 days);
  - Bollinger Bands (20, 2);
  - Wilder's RSI (14) and MACD (12, 26, 9);
  - 30-day annualised volatility;
  - the nearest swing support and resistance;
  - a rule-based trend read-out.
- **Analyse** sends only those computed figures to the AI, in one request. It is told not to add prices or news, not to predict, and not to advise buying or selling.
- **Saved notes** keep the figures that were used. A note can get a separate, explicit **Research recent news** run with cited sources.
- **Verified live on 1 January 2027.**
  - CoinGecko returned BTC £39,070, ETH £1,280.75 and SOL £48.11 with timestamps, 365 daily BTC closes and a working coin search. Search lists ranked coins first, ahead of look-alike tokens.
  - Frankfurter (`api.frankfurter.dev/v1`, its current address) returned the 31 December ECB fixing (GBP/USD 1.2707) and 64 working days of history.
  - The indicators were recomputed independently: 30-day BTC volatility came out at 89.9% both ways.
  - Both sources are free and need no key.

## Start-up

- The same real checks as before, in a new SABLE presentation: the blue mountain environment, the core sphere's reveal, light trails converging on it (a canvas 2D effect that stops by itself after 6.5 s), a glass results panel and an honest summary.
- The dashboard is built underneath, so entering is a fade rather than a reload.

## Performance notes

- The neural sphere reuses the existing Three.js core renderer and canvas; there is no new engine.
- Workspace views are lazy-loaded ES modules. Only the open section is rendered, and the environment layers are two elements.
- Backdrop blur is the main GPU cost. **Solid** glass removes it entirely, and the dock's refraction is only added in **High**.
- Charts are plain SVG, drawn at the element's real size and redrawn only on resize or option changes.
