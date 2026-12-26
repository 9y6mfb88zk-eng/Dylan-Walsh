# Deployment

## On your Windows laptop (normal use)

Run `SABLE-Setup-<version>.exe` from the repository's Releases. It installs over an older JARVIS/SABLE version and keeps your data; the database is copied before any upgrade. No key is needed. For the free AI, install Ollama and choose a model in AI & costs (README §2). The iPhone connects through Tailscale (README §13).

**Where the 7.3.0 installer is.** GitHub → Actions → the latest green run of "SABLE checks and Windows installer" on this branch → Artifacts → `SABLE-Windows-Installer` (a zip with the `SABLE-Setup-….exe` inside; you must be signed in to GitHub). The Releases page still offers 6.9: only the main branch publishes there, so merging this branch replaces it, after the installed app has passed its tests.

Windows may warn that the publisher is unknown, because the installer isn't code-signed: More info → Run anyway.

## From source

```bash
git clone https://github.com/9y6mfb88zk-eng/Dylan-Walsh && cd Dylan-Walsh
npm ci
cp .env.example .env     # every key is optional; add ANTHROPIC_API_KEY only if you want Claude
npm start                # http://localhost:3000 ; the set-up code is printed in the terminal
```

Needs Node 22.15 or newer. There is no build step.

For the free AI, install Ollama on the same computer. SABLE looks for it at `http://127.0.0.1:11434`. If yours uses another port, set `SABLE_LOCAL_AI_URL`. It has to be an address on the same computer; anything else is ignored.

## Cloud (only if you want it on while the laptop is off)

`render.yaml` describes one server with a 1 GB disk, about $7 a month. Nothing is deployed and no account was created. Check the price before buying.

**What changes on a server.** Reminders, schedules and Claude's background tasks run with your laptop off. The free AI runs only on the machine SABLE is installed on, and a server of this size can't run a useful model. So conversation there would need Claude, and SABLE would still ask before each paid request.

Set `ANTHROPIC_API_KEY`, keep `JARVIS_ENCRYPTION_KEY` unchanged once the bank is connected, and use the generated `JARVIS_SETUP_TOKEN` once. Any Docker host works too:

```bash
docker build -t sable . && docker run -p 3000:3000 -v sable-data:/data --env-file .env sable
```

Always serve it over HTTPS. Run one copy only; SQLite and the agent queue expect a single server.

## Updating, backup and going back

- Backups: daily, last seven kept, in `<data>/backups`. Export: Settings → Your data.
- To go back: stop SABLE, install the older version, copy the backup made before the upgrade over `jarvis.db`, start.
- After changing a file in `public/`, raise the cache name in `public/sw.js`, or installed phones keep the old copy.
