# Deployment

## On your Windows laptop (normal use)

Run `SABLE-Setup-<version>.exe` from the repository's Releases. It installs over an older JARVIS/SABLE version and keeps your data; the database is copied before any upgrade. Then add your Anthropic key in the keys window. The iPhone connects through Tailscale (README §13).

**Where the 7.2 installer is.** GitHub → Actions → the latest green run of "SABLE checks and Windows installer" on this branch → Artifacts → `SABLE-Windows-Installer` (a zip with `SABLE-Setup-7.2.exe`; you must be signed in to GitHub). The Releases page still offers 6.9: only the main branch publishes there, so merging this branch replaces it, after the installed app has passed its tests.

Windows may warn that the publisher is unknown, because the installer isn't code-signed: More info → Run anyway.

## From source

```bash
git clone https://github.com/9y6mfb88zk-eng/Dylan-Walsh && cd Dylan-Walsh
npm ci
cp .env.example .env     # add ANTHROPIC_API_KEY
npm start                # http://localhost:3000 ; the set-up code is printed in the terminal
```

Needs Node 22.15 or newer. There is no build step.

## Cloud (only if you want it on while the laptop is off)

`render.yaml` describes one server with a 1 GB disk, about $7 a month. Nothing is deployed and no account was created. Set `ANTHROPIC_API_KEY`, keep `JARVIS_ENCRYPTION_KEY` unchanged once the bank is connected, and use the generated `JARVIS_SETUP_TOKEN` once. Any Docker host works too:

```bash
docker build -t sable . && docker run -p 3000:3000 -v sable-data:/data --env-file .env sable
```

Always serve it over HTTPS. Run one copy only; SQLite and the agent queue expect a single server.

## Updating, backup and going back

- Backups: daily, last seven kept, in `<data>/backups`. Export: Settings → Your data.
- To go back: stop SABLE, install the older version, copy the backup made before the upgrade over `jarvis.db`, start.
- After changing a file in `public/`, raise the cache name in `public/sw.js`, or installed phones keep the old copy.
