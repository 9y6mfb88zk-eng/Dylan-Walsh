# Deployment

Nothing here has been carried out on a public server. The app has not been deployed.

## What it needs

- One container or Node.js 22 process, about 512 MB of memory to start with
- Postgres 16 or newer
- Permanent storage for files: a disk volume, or a private S3-compatible bucket. More than one app server needs the bucket
- HTTPS in front of it
- Something that calls the daily job

## One server, with Docker

This runs the app, Postgres, reminders and HTTPS together.

1. Point your domain's DNS at the server, and open ports 80 and 443 only.
2. Copy `.env.example` to `deploy/.env`. Fill it in, including `SITE_DOMAIN`, `POSTGRES_PASSWORD` and `APP_URL=https://<your domain>`. Leave `DATABASE_URL` out: it is set for you. `POSTGRES_PASSWORD` goes into an address, so use letters and numbers only.
3. From the `propertyos` folder: `docker compose -f deploy/docker-compose.yml up -d --build`

Caddy gets and renews the HTTPS certificate. The database isn't reachable from outside.

## A hosting platform

Build `propertyos/Dockerfile` with `propertyos` as the folder. Set the variables from [CONFIGURATION.md](CONFIGURATION.md). Then:

- Release step, before each new version starts: `node scripts/migrate.mjs`
- Start: `node server.js`, the default. It listens on `PORT`
- Health check: `/api/health`. It returns 503 when the database can't be reached
- Scheduler, once a day: `POST APP_URL/api/cron/daily` with the header `Authorization: Bearer <CRON_SECRET>`, or run `node scripts/daily.mjs`
- Set `CLIENT_IP_HEADER` to the header that platform controls

The root `render.yaml` and `Dockerfile` belong to JARVIS. Don't use them for PropertyOS.

## Free hosting: Render and Neon

For trying PropertyOS out, not for real customers. As of December 2026, a free Render server sleeps after 15 idle minutes and then takes about a minute to wake, has no permanent disk, and blocks email on ports 25, 465 and 587. A free Neon database holds 1 GB. Don't use Render's own free database: it expires after 30 days.

Create a web service from this repository with:

| Setting | Value |
| --- | --- |
| Root directory | `propertyos` |
| Runtime, Dockerfile | Docker, `./Dockerfile` |
| Docker command | `node scripts/host.mjs` |
| Health check | `/api/health` |
| Plan | Free |
| `DATABASE_URL` | From Neon, the direct address rather than the pooled one |
| `BETTER_AUTH_SECRET` | A new random value |
| `STORAGE_DRIVER` | `database` |
| `CLIENT_IP_HEADER` | `cf-connecting-ip` |

`scripts/host.mjs` updates the database, starts the server on the address Render gives it, and runs the daily job itself. While the server sleeps nothing runs, so reminders go out when it next wakes. An email service needs a port that isn't blocked, such as 2525 or 2587.

The root `render.yaml`, and any button that uses it, sets up JARVIS on a paid plan.

## First administrator

Register and confirm your email in the app like anyone else. Then, on the server: `node scripts/admin.mjs grant you@your-company`. The admin area opens at `/admin` once you turn on two-step sign-in. There is no default administrator and no built-in password.

## Updating

1. Take a backup.
2. Build the new version and run `node scripts/migrate.mjs`. Only one can run at a time, and it does nothing when there is nothing to do.
3. Start the new version and check `/api/health`, then sign in.

Keep each image tagged with its commit, so you can go back to it.

## Rolling back

**The app:** start the previous image. Write migrations so that the previous version still works with them: add columns and tables in one release, and remove old ones in a later release.

**The database:** migrations have no automatic undo. If one damages data, stop the app and restore the backup from step 1 into a new database, then point `DATABASE_URL` at it. Anything saved since the backup is lost, so prefer a new migration that corrects the problem.

## Backups

`scripts/backup.sh <folder>` saves the database and any files kept on disk, checks the result and records checksums. It needs `pg_dump` 16 or newer.

```bash
DATABASE_URL=... STORAGE_DIR=... KEEP_DAYS=30 scripts/backup.sh /backups
```

With the Docker set-up, the database is not reachable from the server itself, so run it inside:

```bash
docker compose -f deploy/docker-compose.yml exec -T db pg_dump -U propertyos --format=custom --no-owner propertyos > database.dump
docker compose -f deploy/docker-compose.yml exec -T app tar -cz -C /data/files . > files.tar.gz
```

- Every night at least, plus whatever point-in-time recovery your database host offers.
- Copy them somewhere else, encrypted. A backup on the same server is lost with it.
- With S3 storage, turn on versioning in the bucket, and expire old versions after the same number of days.
- Delete them after the period you state in the privacy policy (`backupDays` in `src/config/legal.ts`). Deleted accounts stay in backups until then.
- Keep `BETTER_AUTH_SECRET` separately. It is not in the backup.

## Restoring

`scripts/restore.sh` only works on an empty database and an empty folder, so it can't overwrite live data.

```bash
createdb propertyos_restored
DATABASE_URL=.../propertyos_restored STORAGE_DIR=/data/files-restored scripts/restore.sh /backups/propertyos-<time>
DATABASE_URL=.../propertyos_restored npm run db:migrate
```

Start the app against the restored copy, sign in, and open a repair, a document and an invoice PDF. Then switch over. Rehearse this every few months. It was rehearsed during development: record counts, access rules and files matched the original.

If you restore a backup from before someone deleted their data, delete it again. The activity log and `/admin` show closures up to the backup only, so keep your own list of deletion requests.

## Monitoring

- **Uptime:** any free monitor on `/api/health`, every minute or so.
- **Errors:** the app writes one line of JSON per problem, with `"level":"error"`, to standard error. It leaves out request contents, passwords and tokens. Send the logs somewhere that alerts you. A service such as Sentry or its open-source equivalent would add detail, but would also handle personal data, so list it in the privacy policy.
- **The daily job:** it returns 500 if any account had a problem. Have your scheduler alert you when it fails or doesn't run.
- **Email:** `/admin` lists messages that didn't go out, and can send them again.
- **Database and disk:** alert at 80% full.
- **Stripe:** its dashboard shows webhooks that failed. It retries for about three days.
