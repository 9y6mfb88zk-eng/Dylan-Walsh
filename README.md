# SABLE 7.3.0 — Release Candidate 1

SABLE is your personal assistant. It runs **on your own Windows laptop**, with no cloud server and no hosting bill.
- **It is free to use.** Everyday conversation is answered by an AI on your own computer. Claude is optional, costs money, and is never used without your permission.
- **On the laptop** it listens for **"Hey SABLE"** or **"Hey JARVIS"**, keeps the conversation going without the wake word, rings alarms even with the window closed, and sits in the system tray.
- **On your iPhone** you reach it privately through **Tailscale**. Phone and laptop share one account: conversations, alarms, tasks, money, projects and memory.

This is a **release candidate**: ready to install and use, with the gaps named. What is finished and what isn't is in [`FEATURE_REGISTER.md`](FEATURE_REGISTER.md). Real Claude has not been tried with it, because no key was available; it was tested with a stand-in. What was tested, and how, is in [`TEST_REPORT.md`](TEST_REPORT.md).

![Command Centre](docs/screenshots/laptop-home.png)

## Your first day

1. **Install it.** Run `SABLE-Setup-….exe`. Windows will warn you, because the installer isn't signed. Choose **More info → Run anyway**.
2. **Make your account.** Choose a password of at least 10 characters. It is stored only on this laptop. No key and no email address is needed.
3. **Look round.** Tasks, reminders, alarms, calendar, notes, projects, invoices and Bitcoin and currency prices work at once, without any AI.
4. **Set up the free AI** (once; most of the time is waiting for a download):
   1. Open **System → AI & costs**.
   2. Press **Get Ollama**. Install it from its own website (ollama.com). It is free, with no account.
   3. Back in SABLE, press **I've installed it**, then **Check this computer**. If SABLE says Ollama isn't running, press **Start it**. SABLE suggests a model that suits your laptop.
   4. Press **Download** beside it. The files are 1.4 to 9.3 GB. SABLE then measures how fast it is on your laptop.
   5. If it says the model is too slow, take the smaller one it offers.
5. **Talk to it.** Any of these works:
   - Type in the box under the core, or in **AI Core → Conversation**.
   - Press **Ctrl+Shift+Space** and speak.
   - Click the core and speak.
   - Say **"Hey SABLE"** or **"Hey JARVIS"**, then your request.
6. **Check the wake word with your voice:** Settings → **Wake word & laptop** → "Check it with your voice". "Hey SABLE" was measured with computer-made voices only, not yet with yours.
7. **Try:** "Give me three business ideas I could start with £200." "Give me an idea for a horror game." "Remind me to call the garage tomorrow at nine." "Save that idea."

**Claude is optional.** Add a key only if you want web research, the specialist agents, PDF reading or fuller answers. Right-click the tray icon → **API keys & AI model…**. SABLE still answers with the free AI, and asks before each paid request, with the most it can cost.

If the free AI isn't set up, SABLE says so. With a Claude key it offers Claude for each message and waits for your answer.

```
                Windows laptop (SABLE-Setup.exe)
 ┌───────────────────────────────────────────────────────────────────┐
 │ SABLE app (tray)                                                  │
 │  ├─ wake word + speech recognition + voice (on the laptop)         │
 │  ├─ background agent: alarms, laptop actions (works window-closed) │
 │  ├─ Windows Task Scheduler task: wakes the laptop for alarms       │
 │  └─ SABLE server (bundled, 127.0.0.1 only) ── SQLite + backups    │──► prices, weather, maps (free)
 │       └─ Ollama: the free AI (you install it once)                 │──► Monzo, Google, Home Assistant (optional)
 └───────────────┬───────────────────────────────────────────────────┘──► Claude, cloud voices (optional, paid)
                 │ Tailscale (free, private, HTTPS)
             iPhone home-screen app
```

**What it costs.** Nothing, unless you choose otherwise.
- **Free:** the program, the AI on your computer, speech recognition, SABLE's own voice, the wake word, weather, prices and maps.
- **Claude:** charged by Anthropic for each request. SABLE asks first. Limits to start with: **£5 a day, £30 a month, £2 for one task**. You can change them.
- **Cloud voices** (ElevenLabs, OpenAI): off until you allow them. They aren't counted in those limits.
- Every cost is listed in [`COSTS.md`](COSTS.md).

**What has to be switched on.** Your laptop. If it is asleep or off, work stops, is kept, and carries on when it is back. AI & costs → **What runs where** shows this for every feature. To have schedules and Claude's background tasks run with the laptop off, SABLE would have to be on a hosted server (about $7 a month). The free AI always needs the computer it runs on.

## What's new in 7.3.0

Free AI on your own computer, permission before anything is paid for, no key needed to start, and "Hey SABLE". The full list is in [`CHANGELOG.md`](CHANGELOG.md).

**The published Windows download is still version 6.9** until this branch is merged; see [`DEPLOYMENT.md`](DEPLOYMENT.md) for where the 7.3.0 installer is.

SABLE used to be called JARVIS. The `JARVIS_…` setting names are unchanged. If you update from a JARVIS version, your data stays in `%APPDATA%\JARVIS`; a new install uses `%APPDATA%\SABLE`.

## Documents

| For | Read |
|---|---|
| How it is built | [`ARCHITECTURE.md`](ARCHITECTURE.md), [`DATABASE_SCHEMA.md`](DATABASE_SCHEMA.md), [`API_DOCUMENTATION.md`](API_DOCUMENTATION.md) |
| Agents and approvals | [`AGENT_SYSTEM.md`](AGENT_SYSTEM.md) |
| Safety and money | [`SECURITY.md`](SECURITY.md), [`COSTS.md`](COSTS.md) |
| Installing and testing | [`DEPLOYMENT.md`](DEPLOYMENT.md), [`TESTING.md`](TESTING.md) |
| Every feature and its status | [`FEATURE_REGISTER.md`](FEATURE_REGISTER.md), [`TEST_REPORT.md`](TEST_REPORT.md) |
| What's left | [`KNOWN_LIMITATIONS.md`](KNOWN_LIMITATIONS.md), [`ROADMAP.md`](ROADMAP.md) |
| Mission Control, voice, performance | [`docs/`](docs) |

## The 15 things to know

### 1. Install or update
Download **`SABLE-Setup-….exe`** from **[Releases → "SABLE for Windows (latest)"](https://github.com/9y6mfb88zk-eng/Dylan-Walsh/releases/tag/desktop-latest)** and run it.
- **Where 7.3.0 is until then:** see [`DEPLOYMENT.md`](DEPLOYMENT.md). The Releases page still offers 6.9.
- **Updating from an older version:** your data, keys and settings are kept.
  - Before the database is upgraded, SABLE saves a full copy to the `data\backups` folder (`pre-migration-….db`).
  - Local AI is selected after the update. Until you choose a model, SABLE asks before answering with Claude.
- **SmartScreen or Smart App Control** may block the unsigned installer:
  - SmartScreen: choose **More info → Run anyway**.
  - Smart App Control: it has to be turned off in Windows Security → App & browser control.

### 2. Launch SABLE
- **First run:** choose a password and you are in. No key and no setup code is needed.
- **Free AI:** set it up once in **System → AI & costs** ("Your first day" above).
- **After that:** SABLE starts with Windows (in the tray), and the Command Centre opens when you click the tray icon.
- **Microphone:** allow it when asked. If Windows blocks it, go to Settings → Privacy & security → Microphone → **Let desktop apps access your microphone**.

### 3. Background services (what keeps running)
- **Closing the window** keeps SABLE running in the tray, along with:
  - the server
  - the wake word
  - the background agent (alarms and laptop actions)
  - the scheduler (reminders, routines, briefings, backups, diagnostics)
- **Tray → Exit SABLE** stops everything except the next-alarm wake-up task in Windows Task Scheduler (see §8).
- **Start with Windows** is on by default (tray menu checkbox).

### 4. "Hey SABLE"
- **Say it:** "Hey SABLE", "Hey JARVIS" or just "JARVIS", then your request, in one breath. For example: "Hey SABLE, what's the weather tomorrow?"
- **Without your voice:** **Ctrl+Shift+Space** (push-to-talk), or click the core.
- **Mute:** **Ctrl+Shift+M**, or the mic button in the top bar or the tray.
- **Where it runs:** wake-word detection and speech recognition run on the laptop. Idle audio never leaves it.
- **Choosing and tuning:** Settings → **Wake word & laptop** (which phrase, a check with your own voice, strictness, microphone).
- **Honest note:** "Hey SABLE" was measured with computer-made voices only. If it doesn't hear you well, use "Hey JARVIS" or the shortcut. Details: [`docs/voice.md`](docs/voice.md).

### 5. Continuous conversation
After the first answer, SABLE keeps listening for a follow-up. No wake word is needed.
- **It returns to standby** after the silence timeout (default 8 s, set in Settings → **Voice & conversation**), or when you say "End conversation", "Stop listening", "Go back to standby" or "That's all".
- **"Stay with me"** keeps listening for 2 minutes. **"Listen again"** restarts listening.
- **"Repeat that"** replays the last answer. **"Stop speaking"** (or saying "Hey SABLE" or "JARVIS" while it talks) interrupts.
- **When the microphone is on:** only after a wake word, a key press or a tap. It is never recording while idle. Turn continuous mode off in Settings → Voice & conversation if you prefer single questions.

### 5a. What SABLE knows about you, voice commands and Mission Control
- **Your personal profile:** **Memory & Notes → Memory → Profile** shows everything SABLE knows about you, grouped by category (career, ambitions, businesses, creative projects, preferences…).
  - It starts with only the facts you gave. Edit, pin, delete or add anything there.
  - **Memory** at the top of that page sets the mode: *Ask before remembering* (default), *Automatic* or *Off*.
  - SABLE asks "Would you like me to remember that for future conversations, Sir?" before saving anything new.
  - Passwords, PINs and bank details are never stored.
- **Instant commands** (handled on the laptop, no AI round trip):
  - "Activate Mission Control" / "Deactivate Mission Control" (also the **Mission Control** button in the top bar, or Esc to leave). See below.
  - "Switch to cinematic / concise / professional / focus / standard mode".
  - "Run a full system diagnostic", or a quick, voice, AI, network, security, performance, hardware or integration diagnostic.
  - "Status report".
  - Every spoken diagnostic line comes from a real check.
- **Command macros:** "Start my working session" and "Prepare my morning" come ready-made. Create your own in **Automations** (When → *Only when asked*, plus a voice trigger). Steps that change your laptop or home ask for a spoken yes first.
- **Microphone:** **Settings → Microphone & speech** offers:
  - microphone choice and a live level meter
  - a background-noise test
  - a calibration sentence that shows how accurately you were understood
  - sensitivity and pause settings
- **Session history:** **Memory & Notes → Session history** is one searchable timeline of conversations, commands, completed tasks, diagnostics, errors, automations and decisions.

### 5b. Mission Control
Mission Control is a second operating mode of SABLE, not a separate app. Say **"Hey SABLE, activate Mission Control"** or press the **Mission Control** button in the top bar.

**How it switches on:**
1. **Activating:** the screen dims, the core brightens and turns violet, an energy pulse goes out, and the banner reads "ACTIVATING MISSION CONTROL".
2. **Transformation:** the panels move away and the sidebar becomes Mission Control navigation. The same living core travels into the centre, the architecture diagram unfolds, diagnostics slide in and the map expands.
3. **Initialisation:** real checks run and are shown as they finish: system architecture, AI core, voice interface, local connections, **public flight data**, **global events** and operational overview. A line only turns green if that check actually passed.
4. **Active:** SABLE says "Mission Control is online, Sir. Global operations interface ready." — or, if something didn't start, which services need attention.

**Global Operations (6.5)** is the first screen: the living core on the left with live system readings, a world map in the centre (public civil flights, event markers, satellite/terrain/relief/radar layers, a 3D globe), the Global Events feed on the right, and six status panels below. Everything comes from free public sources — ADSB.lol, OpenSky, GDACS, USGS, GDELT, and ReliefWeb/UCDP once you add their free credentials in **Settings → Global Operations**. Full details, limits and licences: [`docs/global-operations.md`](docs/global-operations.md).
- **Flight tracking:** search by callsign, ICAO24 or registration; filter by type, altitude and region; select an aircraft for its card (freshness, source, trail); follow it. Coverage is incomplete (volunteer receivers), and aircraft flagged military, LADD or privacy are never shown.
- **Global Events:** conflicts, attacks, unrest, disasters, humanitarian emergencies, diplomacy and ceasefires — each with its source link, dates, location accuracy and a verification label. Filter by category, country, region, date, source and verification.
- **Voice:** "Show me aircraft around Cyprus", "Zoom out to the worldwide air traffic map", "Select the nearest visible aircraft", "Find flight BA123", "Hide flight tracking", "Show me conflicts".

**Operations (6.6)** are modules inside Mission Control: they share the core, the map, the data and the voice. Full details: [`docs/operations.md`](docs/operations.md).
- **Blackbox:** sourced research dossiers. The web research uses Claude and asks first; free reference sources work without it. Every finding cites its numbered source; AI interpretation is labelled; PDF export.
- **Wayfinder:** trip and expedition planning with the real forecast, FCDO advice, airports, routes, a labelled AI-drafted itinerary, checklists and check-in reminders.
- **Sentinel:** watchlists that alert on new matching reports, extra official sources (NASA EONET, FAA), and verified public webcams.
- **Orbit:** satellites and the ISS (calculated positions, ground tracks, 3D orbits), space weather and launches.
- **Global Situation Report:** one briefing from all of the above; every line says whether it's live, reported, forecast, calculated or scheduled, with its source.
- **Voice examples:** "Initiate Operation Wayfinder", "Plan a five-day trip to Iceland", "Track the International Space Station", "Show current space weather", "Show available public city webcams", "Generate a situation report".

**Sections:**
- **Global Operations, World Explorer, Global Events, Flight Tracking:** the operations display in its four modes.
- **Operational Overview:** all ten areas on one screen.
- **System Architecture:** a live diagram of every component, with test buttons.
- **Diagnostics:** every check, plus the spoken diagnostic levels.
- **Active Processes:** your laptop's programs (Windows app only), SABLE's background services, and what's running right now.
- **Intelligence:** research and briefings.
- **Communications:** notifications, connected devices and the latest conversation.
- **Projects:** progress and next tasks.
- **Personal Operations:** tasks you can tick off, today's events, reminders, alarms and focus.

You can say "show system architecture" (or any section name) while Mission Control is open. Buttons inside sections open the full normal page.

**What Mission Control never invents:** threat levels, incidents, locations, activity, network traffic or system health. If something isn't available, it says so.

**What carries on as normal:** alarms ring over it, conversations carry on, and background services aren't touched.

**Switching off:** say **"Hey SABLE, deactivate Mission Control"**, press the button or Esc, or use **Exit** in the sidebar. The transformation runs in reverse back to the Command Centre.

With "reduce motion" on (Windows setting or Settings → Appearance), the same stages and checks run without the movement.

### 5c. Startup
Every time you launch SABLE it opens on a dark start screen: the core forms, the name appears, and five lines show what is really happening. Each line stands for real checks:

1. **Initialising intelligence:** the AI that will answer you, and your saved memories. It says "Local AI ready", "Claude ready" or "Not set up yet".
2. **Connecting to services:** weather, calendar, notifications, speech recognition, voice and maps.
3. **Restoring workspace:** the database, storage and your tasks.
4. **Checking background agents.**
5. **Loading personal environment:** settings, microphone and the core.

It opens by itself in about 2 seconds. Anything slower finishes behind it. Nothing is padded and no percentage is made up. Any problem is listed in plain words under **System → Diagnostics**. The sounds are generated on your laptop, with nothing downloaded or paid for.

Change any of this in **Settings → Startup**:
- Cinematic, Minimal or Off
- Skip animation (the checks still run)
- Show every check
- Open automatically
- Startup sounds, silent startup, reduced audio and volume, with a Test sound button
- Start with Windows

**Settings → Diagnostics** shows the last startup report.

**Performance** settings (**Settings → Performance**):
- graphics quality: Auto, High, Medium, Low or 2D
- particle density
- bloom intensity (0 turns it off)
- animation quality
- background update frequency
- map quality

### 6. Talking and typing
- **Typing:** use the box under the core, or the **Conversation** section (history follows you between laptop and phone).
- **Ctrl+K** finds anything or runs an action. Anything else you type there is sent to SABLE.
- **Things SABLE does for you:** "Wake me at seven on weekdays", "I just spent £12.50 on food", "What time is it in Tokyo?", "Start a 25-minute focus session", "Tick off reading", "Draft an invoice for Sea View Villas", "Take a note: …", "Run my evening review", "Take a screenshot".

### 7. The Command Centre
Everything on it is real and live.
- **Status line:** says "All available systems are ready" only when diagnostics find no problems. Otherwise it says how many systems need attention.
- **Quick commands:** each one performs a real action.

### 8. Alarms: test them
1. Open **Alarm Centre** and press **Test alarm**.
   - A full-screen alarm appears and plays sound, and SABLE checks that audio is actually playing.
   - The Reliability panel then shows "Alarm audio verified".
   - If it says it couldn't confirm sound, check the Windows volume and output device.
2. Set a real alarm 2 minutes ahead, close the SABLE window, and wait. It rings.
3. **Sleep test:** set an alarm, put the laptop to sleep (not shut down) and leave it plugged in.
   - SABLE registers a Windows Task Scheduler task called **"SABLE NextAlarm"** with "wake the computer to run this task".
   - Windows must allow wake timers: Control Panel → Power Options → Change plan settings → Change advanced power settings → **Sleep → Allow wake timers → Enable**. This is on by default when plugged in; turn it on for battery too if you want.
4. **Limits (honest):**
   - No software alarm can ring if the laptop is **shut down, hibernating or out of battery**. Your phone still gets the alarm notification if it's connected.
   - If SABLE was off and an alarm is more than 15 minutes late, it is recorded as **missed** instead of ringing late.
   - Unanswered alarms snooze themselves after 10 minutes.

### 9. Briefings and automations
- **Built-in routines:** **Automations** has Morning briefing (07:00 daily), Evening review (21:00) and Weekly review (Sunday 18:00). Switch them on or off, change the times, or **Run now**.
- **Briefings:** read aloud and pushed to your phone. Change what goes into them under **Briefings**.
- **Your own routines:** combine briefing, notify, speak, sync, backup and focus steps.

### 10. Google Calendar (optional)
1. In console.cloud.google.com, create a project and enable the **Google Calendar API**.
2. Set the **OAuth consent screen** to External and add yourself as a test user.
3. Under **Credentials**, create an OAuth client ID (Web application). Use the redirect URI shown in the keys window (`http://localhost:47823/oauth/google/callback`).
4. Paste the ID and secret in tray → **API keys & AI model**.
5. Go to **Calendar → Connect Google Calendar**. Sign-in opens in your normal browser; when it says "connected", go back to SABLE.

SABLE always asks before changing or deleting anything in Google Calendar.

### 11. Monzo (read-only, optional): finding your client ID and secret
1. Go to **developers.monzo.com** and sign in with your Monzo email. Monzo emails you a login link: open it, then **approve the login in the Monzo app**.
2. Click **Clients → New OAuth Client** and fill in:
   - **Name:** SABLE
   - **Logo URL:** leave blank
   - **Redirect URLs:** `http://localhost:47823/oauth/monzo/callback` (the keys window shows the exact address)
   - **Description:** anything
   - **Confidentiality:** **Confidential**
3. Click **Submit**. The client page shows the **Client ID** (starts with `oauth2client_`) and the **Client secret**.
4. In SABLE, open tray → **API keys & AI model**, paste both into the Monzo fields and press **Save**.
5. Go to **Finance → Connect Monzo**.
   1. Monzo's sign-in opens in your browser; enter your email and open the link Monzo sends.
   2. The browser shows "Nearly there". **Approve SABLE in the Monzo app.**
   3. Back in SABLE, press **Sync now**.

**What SABLE can and can't do with Monzo.** SABLE never sees your password, PIN or card, and it can never move money.
- **"Disconnect"** revokes access and deletes the stored bank data.
- **Monzo's limit:** after the first 5 minutes of a connection, Monzo only returns the last 90 days of transactions.

### 12. Smart home (optional, Home Assistant)
1. In Home Assistant, go to your profile → Security → **Long-lived access tokens** → Create.
2. Paste the token and the address (e.g. `http://homeassistant.local:8123`) in **API keys**.
3. Go to **Smart Home → Find devices**, then allow only the devices SABLE may control.

Locks and doors ask for confirmation every time. SABLE reads each device's state back from Home Assistant before saying it's done.

### 13. Your iPhone
There's no App Store download. Apple only allows downloadable iPhone apps through the App Store, which needs a paid Apple developer account and a Mac to build. Instead, SABLE installs straight from Safari onto your Home Screen. It gets its own icon, opens full-screen like an app, and can send notifications. It's the same SABLE, connected to your laptop, with all your data.

**One-time setup (about 5 minutes):**
1. **Laptop:** install **Tailscale** (tailscale.com, free) and sign in.
2. **Laptop, in SABLE:** **Settings → Devices & pairing → Turn on iPhone access**. You can also press **Ctrl+K** and choose "Set up SABLE on my iPhone".
3. **iPhone:** install **Tailscale** from the App Store and sign in with the **same account**. Leave it connected.
4. **Laptop:** press **Show pairing code**.
5. **iPhone:** point the **Camera** at the code and tap the link. It opens SABLE in Safari, already signed in.
6. **iPhone:** SABLE shows how to install itself: tap **Share** at the bottom of Safari, then **Add to Home Screen**, then **Add**.
7. **iPhone:** open **SABLE from the new icon**. It offers to turn on **notifications**; tap **Turn on**. Apple only allows notifications for apps on the Home Screen.

**On the iPhone:**
- **What works:** everything except the wake word. That covers the Command Centre, Mission Control, voice (tap the core or the mic), alarms, reminders, money, projects, memory and every other section.
- **Wake word:** iPhones don't let any app listen in the background, so tap to talk instead.
- **The free AI** answers there too. It runs on the laptop.
- **Speech recognition** runs on your laptop, the same as at the desk.
- **Speed:** the phone reaches SABLE only while the laptop is **on and awake**. If it isn't, the app opens offline, queues what you type, and sends it when the laptop is back.

### 14. Diagnostics and troubleshooting
- **Diagnostics** shows every check with when it ran. **Test** makes a real request; history and logs (errors, API calls, security audit) are at the bottom. On the laptop you can also test the **microphone** and **speakers**.
- **Log files:** in `%APPDATA%\SABLE\`: `jarvis.log` (app, wake word, alarms), `server.log` (server), `actions.log` (laptop actions).

### 15. Backups, your data and updating
- **Daily backups:** kept in `%APPDATA%\SABLE\data\backups` (last 7).
  - A copy is also made before every database upgrade and before any "Delete" in **Settings → Your data**.
- **Export:** **Settings → Your data → Download my data** (JSON). It never contains passwords or bank tokens.
- **Restore:**
  1. Exit SABLE.
  2. Copy a backup over `%APPDATA%\SABLE\data\jarvis.db`.
  3. Start SABLE again.
- **Updating:** download the newest `SABLE-Setup-<version>.exe` from Releases and run it over the top. Data, keys and settings are kept, and the database upgrades itself (with a backup first).

## Credentials

All are entered in the app's keys window (tray → API keys & AI model). **Every one is optional.** They're encrypted with your Windows account (DPAPI). The setup code and the bank/calendar token encryption key are generated automatically.

| Key | Needed for | Where |
|---|---|---|
| `ANTHROPIC_API_KEY` | Claude, paid for each request, asks first: web research, specialist agents, PDFs, fuller answers | console.anthropic.com → API Keys |
| `ELEVENLABS_API_KEY` | A paid cloud voice (British butler). Used only if you allow paid cloud voices in AI & costs | elevenlabs.io → API keys |
| `OPENAI_API_KEY` | Paid backup speech recognition, voice and memory search. Used only if you allow paid voices, or pick its voice by name | platform.openai.com |
| `MONZO_CLIENT_ID` / `MONZO_CLIENT_SECRET` | Monzo (read-only) | §11 |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google Calendar | §10 |
| `HOME_ASSISTANT_URL` / `HOME_ASSISTANT_TOKEN` | Smart home | §12 |

## Security

- **Your money.** Every paid request needs your permission, and the server checks it. Limits apply even after a yes.
- **Your account and devices.**
  - One owner account (scrypt-hashed password); every device has its own revocable session.
  - Session tokens are stored only as hashes, rotated daily and expire after 30 idle days.
  - CSRF protection, rate limits, a strict CSP and an audit log.
- **Bank and calendar access.** Tokens are encrypted with AES-256-GCM and never sent to devices. Finance is read-only, and SABLE can't make payments.
- **Laptop actions.**
  - Only a fixed allowlist is possible, validated on the server and again on the laptop.
  - **No shell, no deleting files, no installing, no settings changes.** Closing a window asks first.
  - Window control uses fixed scripts; the window name is passed as data, never as code.
- **What leaves the laptop.**
  - The free AI sends nothing: your words and records stay on the laptop.
  - Claude receives only the requests you agreed to, with the records needed to answer them.
  - Documents are read only when you press Analyse or ask a question. Text documents are read by the free AI; a PDF goes to Claude, after you agree.
  - Screenshots stay on the laptop.
  - Idle microphone audio is never sent anywhere.
- **Smart home:** devices are allowlisted, and security devices need a "yes" every time.

## Tests

```bash
npm ci && npm test                  # the server, against stand-ins for every outside service
cd desktop && npm ci && npm test    # wake word and laptop actions
```

How to run every other suite is in [`TESTING.md`](TESTING.md). The latest results are in [`TEST_REPORT.md`](TEST_REPORT.md).

## Limitations (honest list)

- **Not yet run with a real local model, or with your accounts, voice or microphone.** Every external service was exercised against stand-ins. How good and how quick the real AI is on your laptop is unknown until you try it.
- **The free AI is a small model.** It has no web search, can be wrong about facts, and can't read PDFs or run the specialist agents.
- **The installer isn't signed,** so Windows warns before it runs.
- **Windows-specific behaviour is verified by CI, not on your laptop.** That covers: the installer build, the Task Scheduler wake task being accepted, always-on-top and window control. Real wake-from-sleep depends on your power settings, so **test it once (§8)**.
- **No software alarm rings when the laptop is off, hibernating or flat.**
- **The phone needs the laptop awake.** Alarm and reminder notifications reach the phone only while the laptop is online.
- **Speech recognition:** live transcription uses the on-device model, so partial text appears in steps every 1.5 s rather than word by word. Barge-in uses the wake word, "Wait" or "Hold on", not any sound, so SABLE's own voice can't interrupt itself.
- **Monzo's API** is personal-use and limited to 90 days of history after the first 5 minutes.
- **Single-user design.** One owner, one SQLite database.

## Project layout

```
server/            Backend (Node 22, Express 5, SQLite via node:sqlite, WebSocket hub)
  migrations/      Numbered SQL migrations (automatic backup before upgrading an existing database)
  services/        alarms, notify (notification centre), automations, briefings, diagnostics, money, records
                   (notes, business, goals, habits, focus…), smarthome, calendar, work, memory, computer…
  routes/          core, auth, finance, calendar, upgrade (all new sections + /api/chat/stream SSE)
  ai/              Who answers, the local AI, the hardware check, permission to spend
  sable/           Agents, approvals, spending limits, studios, revenue, trading lab
  brain.js         Conversation, tools, streaming replies, research, briefings
public/            Web app / iPhone PWA
  js/core3d.js     Three.js core (vendored in public/vendor/three) · js/core.js 2D fallback · js/corestate.js state machine
  js/conversation.js  Streaming + continuous conversation · js/views/  the sections
  sounds/          Built-in alarm sounds (generated by scripts/make-sounds.js)
desktop/           Windows app (Electron): tray, bundled server, wake word, agent.js (alarms, actions, Task Scheduler),
                   alarm/ (full-screen alarm window), windows-control.js, keys window, Tailscale
test/, desktop/test/  Automated tests
```
