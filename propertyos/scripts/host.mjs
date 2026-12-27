// Starts PropertyOS on a host that offers one web process and nothing else, such as a free plan:
// updates the database, starts the server, and runs the daily job from here because there is no scheduler.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

await import("./migrate.mjs");

const port = process.env.PORT || "3000";
const env = {
  ...process.env,
  PORT: port,
  HOSTNAME: "0.0.0.0",
  // Render tells the app its own address.
  APP_URL: process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`,
  // Only this process calls the job, so the secret can be new each time.
  CRON_SECRET: process.env.CRON_SECRET || randomBytes(32).toString("hex"),
};
const child = spawn(process.execPath, ["server.js"], { stdio: "inherit", cwd: path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), env });
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => child.kill(s));
child.on("exit", (code) => process.exit(code ?? 1));

// A sleeping free server misses fixed times, so this asks often and the app runs the job only when it is due.
const daily = async () => {
  try {
    await (await fetch(`http://127.0.0.1:${port}/api/cron/daily?when=due`, { method: "POST", headers: { Authorization: `Bearer ${env.CRON_SECRET}` } })).text();
  } catch (e) {
    console.error(JSON.stringify({ level: "error", where: "daily.call", message: String(e?.message ?? e) }));
  }
};
setTimeout(daily, 30_000);
setInterval(daily, 3_600_000);
