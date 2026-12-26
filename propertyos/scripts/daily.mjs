// Runs the daily job by calling the running app. Put this in a scheduler, once a day.
const { APP_URL = "http://localhost:3000", INTERNAL_URL = APP_URL, CRON_SECRET } = process.env;
if (!CRON_SECRET) {
  console.error("Set CRON_SECRET first, to the same value the app uses.");
  process.exit(1);
}
const response = await fetch(`${INTERNAL_URL.replace(/\/$/, "")}/api/cron/daily`, { method: "POST", headers: { Authorization: `Bearer ${CRON_SECRET}` } });
console.log(response.status, await response.text());
process.exit(response.ok ? 0 : 1);
