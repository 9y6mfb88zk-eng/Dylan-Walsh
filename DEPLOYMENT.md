# Deployment

## On your Windows laptop (normal use)

Run `SABEL-Setup-<version>.exe` from the repository's Releases. It installs over an older JARVIS/SABEL version and keeps your data; the database is copied before any upgrade. Then add your Anthropic key in the keys window. The iPhone connects through Tailscale (README §13).

**Right now the published download is still the older version.** The installer build is stopped by a changed speech-model file (`KNOWN_LIMITATIONS.md`), and only the main branch may publish.

## From source

```bash
git clone https://github.com/9y6mfb88zk-eng/Dylan-Walsh && cd Dylan-Walsh
npm ci
cp .env.example .env     # add ANTHROPIC_API_KEY
npm start                # http://localhost:3000 ; the set-up code is printed in the terminal
```

Needs Node 22.13 or newer. There is no build step.

## Cloud (only if you want it on while the laptop is off)

`render.yaml` describes one server with a 1 GB disk, about $7 a month. Nothing is deployed and no account was created. Set `ANTHROPIC_API_KEY`, keep `JARVIS_ENCRYPTION_KEY` unchanged once the bank is connected, and use the generated `JARVIS_SETUP_TOKEN` once. Any Docker host works too:

```bash
docker build -t sabel . && docker run -p 3000:3000 -v sabel-data:/data --env-file .env sabel
```

Always serve it over HTTPS. Run one copy only; SQLite and the agent queue expect a single server.

## Updating, backup and going back

- Backups: daily, last seven kept, in `<data>/backups`. Export: Settings → Your data.
- To go back: stop SABEL, install the older version, copy the backup made before the upgrade over `jarvis.db`, start.
- After changing a file in `public/`, raise the cache name in `public/sw.js`, or installed phones keep the old copy.
