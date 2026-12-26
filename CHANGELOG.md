# Changelog

## 7.3.0 Release Candidate 1 — 26 December 2026: free by default

A release candidate is meant for real use and testing. What is finished and what isn't is in [`FEATURE_REGISTER.md`](FEATURE_REGISTER.md) and [`KNOWN_LIMITATIONS.md`](KNOWN_LIMITATIONS.md).

- **No API key is needed.** SABLE starts straight away. The keys window no longer opens first; it is in the tray menu if you want it.
- **Free AI on your own computer.** Everyday conversation, ideas, briefings, summaries, drafts, proposals and text documents run on a model on this computer, through a free program called Ollama. SABLE looks at your computer, suggests a model that suits it, downloads it when you ask, and measures how fast it really is.
- **AI & costs** is a new page: who answers you, spending, and what runs where.
- **You choose who answers:** Local AI (the default), Automatic hybrid, or Claude API. No choice lets SABLE switch to Claude by itself.
- **Claude asks first.** Every paid request shows what it is for and the most it can cost, and waits. One yes covers one request. The server checks this, not only the page.
- **Two new limits:** £5 a day for all Claude use, and your own amount below which SABLE needn't ask (£0 to start with). The £30 a month and £2 per task limits stay.
- **Background tasks started by a schedule or by the assistant wait in Approvals** until you agree to their cost. A new Drafting agent works in the background for free.
- **Cloud voices, paid transcription and paid memory search are off** until you allow them.
- **"Hey SABLE" works as a wake word**, as well as "Hey JARVIS". Settings → Wake word & laptop lets you choose, and has a check to try it with your own voice.
- Each reply says who wrote it and what it cost.
- The free AI can't make up a weather or price figure: SABLE words those answers itself, from its own data, and says how old a price is.
- If you update: your data and keys are kept, and Local AI is selected. Until you choose a local model, SABLE offers Claude for each message if you have a key. If ElevenLabs was your "Automatic" voice, the free voice is used until you allow paid voices.
- Database: one new migration, `014_paid_permission.sql`.
- **Claude as the main assistant:** choose the Claude model for conversation and for bigger work in AI & costs. Set a daily amount and you can talk to Claude without being asked each time; research, agents and files still ask.
- **A more natural free voice:** Kokoro, with four speakers. "George" is chosen by itself on a computer with 12 GB of memory or more. The earlier voice, Piper, steps in when it is loading, late or missing. Both run on your computer.
- **Liquid Glass** for the top bar, the sidebar and the cards at the sides: the glass bends what is behind it at the edges and catches the light. The colours and the layout are the same.
- "Remind me in 30 minutes to turn the oven off" and other plain requests need no AI at all. They work before any AI is set up.
- If the Windows app stops unexpectedly, its server stops too.
- The local AI can only change something (calendar, tasks, notes, reminders) when you asked for it. A small model tried in testing put a football match in the calendar when asked for a game idea.
- Your own bank figures are always worded by SABLE from the real data. A small model tried in testing made up a balance; such an answer is no longer shown.
- Fixed: a click on a menu entry was lost if the menu was still sliding open.
- Fixed: a question typed as soon as the Conversation page opened could vanish from the screen, with its answer, on a slow computer.
- Fixed: signing a device out now ends its open connection at once, and stops its notifications.
- "Delete everything" now also deletes projects, video plans, research files and trips.
- **Tried with a real local model** for the first time. Real Claude is still untested: no key was available.

## 7.2 — 26 December 2026: the directive

- **Start-up:** dark, the core, light trails, the name, then five steps that report real checks. It opens by itself in about 2 seconds; optional services finish behind it. No percentages. Skip and reduced motion work.
- **Trading Lab:** Bitcoin and GBP/USD history from Coinbase and the European Central Bank refreshes itself, says how old it is, is always labelled historical, and is kept when a source fails. Latest prices are called live only when they are. New: market analysis with sources and limits, the risk of a pretend trade, a daily briefing.
- **Content Studio** and a content agent: ideas, scripts, storyboards, calendar, export, projects.
- **Game Studio:** a game design agent, design documents, PC and mobile starters.
- Opportunities, Game Studio, Content Studio and Trading each have a box to ask SABLE directly.
- **The name is SABLE** in the program, installer, shortcuts, files you download and messages. Your data from JARVIS versions stays where it is and is used.
- Fixed: new data arriving could wipe a form you were filling in; conversation search results were squashed; saving a script could lose a date just typed.
- Fixed in the Windows app: the bundled Node was too old to run Creation Studio's tests. Now 22.24, and the test sandbox refuses to run if its network guard is missing.
- CI installs the real installer on Windows, both on a clean computer and over 6.9, and can't publish until that passes.
- Database: two new migrations: `012_markets_and_content.sql` (price freshness, latest quotes, content) and `013_startup_opens.sql` (accounts from earlier versions also open without a tap; Settings → Startup can change it back).
- **Computers without a graphics card.** SABLE used to draw 3D and live blur on the processor there, which could hold up the whole program for a minute or freeze the start screen. It now notices from the first frame and uses the 2D core, solid panels and a still start picture. A quality chosen in Settings → Performance is always respected, and nothing changes on a computer with a graphics card.
- **Small windows.** Between 901 and 1,240 pixels wide the menu showed only icons, and the pages inside its groups could not be reached. Clicking an icon now slides the menu open with its names and pages.
- A main window that is only busy is no longer reloaded after five seconds; it is reloaded if it is still stuck after 45.
- Prices: after a failed refresh SABLE tries again in 5 minutes, and at once when it starts, instead of waiting 25.
- The start-up line about your microphone could stay unfinished if the wake word was still loading. It now waits for the real answer.
- Opening the Play tab just as an update arrived could restart a game you had begun.

## 7.1 — 26 December 2026: SABLE OS interface

- New bright glass interface over a sunrise landscape: floating sidebar with sub-sections, top navigation, dock, new AI core with a look for each real state.
- Home cards can be dragged, folded, opened larger, hidden and reset.
- Bank card on Home, using the existing read-only connection; it offers to connect when there is none.
- New pages from existing data: Business Overview, Ideas, Finance (transactions, spending, income, savings), Trading (overview, watchlist, ideas).
- Game Studio cards with cover art, genre, stage and progress.
- The name is now SABLE. New app icons.
- Fixed: journal dates in the Trading Lab; typing in the flight search was wiped by live updates.
- Settings: a plain privacy notice.
- Installer: each speech-model file is now checked, because the publisher re-uploaded the archive.
- Security: `ws` updated in the Windows app.
- No change to the database, API, sign-in or connections.

## 7.0 — December 2026: platform

- Agents with a durable queue, permission levels and approvals; metered AI spending with limits.
- Opportunity lab, Revenue Centre, Creation and Game Studio, market intelligence, Trading Lab (simulated only).
- Account recovery codes, named and searchable conversations.
- The idea generator now runs once a day instead of every 30 minutes.

## 6.x and earlier

See `PROJECT_STATUS.md`.
