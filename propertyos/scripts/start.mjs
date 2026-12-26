// Starts the production server built by `npm run build`, with the static files it needs beside it.
import { spawn } from "node:child_process";
import { cpSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = path.join(root, ".next/standalone");
if (!existsSync(path.join(app, "server.js"))) {
  console.error("Run npm run build first.");
  process.exit(1);
}
cpSync(path.join(root, ".next/static"), path.join(app, ".next/static"), { recursive: true });
if (existsSync(path.join(root, "public"))) cpSync(path.join(root, "public"), path.join(app, "public"), { recursive: true });
const env = { ...process.env, NODE_ENV: "production", STORAGE_DIR: path.resolve(root, process.env.STORAGE_DIR ?? "./storage") };
const child = spawn(process.execPath, [`--env-file-if-exists=${path.join(root, ".env")}`, path.join(app, "server.js")], { stdio: "inherit", cwd: app, env });
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => child.kill(s));
child.on("exit", (code) => process.exit(code ?? 1));
