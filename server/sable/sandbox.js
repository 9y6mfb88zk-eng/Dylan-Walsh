// Runs a studio project's own test files in a locked-down Node process:
//  - Node's permission model limits it to reading its workspace and writing its own temp folder; it can't start other
//    programs, load native add-ons or start workers;
//  - it gets an empty environment, so no API keys or tokens are visible to it;
//  - time, memory and output are capped;
//  - the network is cut with a separate network namespace where Linux allows it, and otherwise by removing Node's
//    networking modules before the test starts (weaker: see SECURITY.md).
import { spawn, execFile } from "node:child_process";
import nodeModule from "node:module";
import path from "node:path";
import fs from "node:fs";
import { pathToFileURL } from "node:url";

const run = (cmd, args) => new Promise((r) => execFile(cmd, args, { timeout: 8000, env: {} }, (e) => r(!e)));
let caps = null;
export function capabilities() {
  caps ||= (async () => {
    const permission = (await run(process.execPath, ["--permission", "-e", "0"])) ? "--permission" : (await run(process.execPath, ["--experimental-permission", "-e", "0"])) ? "--experimental-permission" : null;
    const netns = process.platform === "linux" && (await run("/usr/bin/unshare", ["-rn", "/bin/true"]));
    // The guard below needs module hooks (Node 22.15 or later). Without them the network could not be cut, so nothing is run.
    return { available: !!permission && typeof nodeModule.registerHooks === "function", permission, network: netns ? "namespace" : "modules" };
  })();
  return caps;
}

const GUARD = `
import { registerHooks, syncBuiltinESMExports } from "node:module";
const NET = /^(node:)?(net|dgram|dns|dns\\/promises|tls|http|https|http2|inspector|inspector\\/promises|child_process|worker_threads|cluster|repl|wasi)$/;
const refuse = () => { throw new Error("Not available in the SABLE test sandbox"); };
if (registerHooks) registerHooks({ resolve(spec, ctx, next) { if (NET.test(spec)) refuse(); return next(spec, ctx); } });
const get = process.getBuiltinModule?.bind(process);
if (get) process.getBuiltinModule = (n) => (NET.test(n) ? refuse() : get(n));
process.binding = refuse; process.dlopen = refuse;
for (const k of ["fetch", "WebSocket", "EventSource", "XMLHttpRequest"]) try { Object.defineProperty(globalThis, k, { value: refuse, configurable: false, writable: false }); } catch {}
syncBuiltinESMExports();
`;

/** Run one file. Resolves { ok, code, ms, output, reason } and never rejects for a failing test. */
export async function runFile(root, file, { timeoutMs = 20_000, signal } = {}) {
  const c = await capabilities();
  if (!c.available) return { ok: false, code: null, ms: 0, output: "", reason: "This Node.js version can't lock a program down (22.15 or later is needed), so SABLE won't run generated code." };
  root = fs.realpathSync(root);
  const tmp = path.join(root, ".sandbox");
  fs.mkdirSync(tmp, { recursive: true });
  const guard = path.join(tmp, "guard.mjs");
  fs.writeFileSync(guard, GUARD);
  const args = [c.permission, `--allow-fs-read=${root}${path.sep}*`, `--allow-fs-write=${path.join(tmp, "out")}${path.sep}*`, "--max-old-space-size=256", "--disable-warning=ExperimentalWarning", "--disable-warning=SecurityWarning", "--import", pathToFileURL(guard).href, path.join(root, file)];
  const [cmd, argv] = c.network === "namespace" ? ["/usr/bin/unshare", ["-rn", process.execPath, ...args]] : [process.execPath, args];
  fs.mkdirSync(path.join(tmp, "out"), { recursive: true });
  return new Promise((resolve) => {
    const t0 = performance.now();
    let output = "", reason = null, done = false;
    // SystemRoot is needed for Node to start on Windows; nothing else is passed.
    const env = process.platform === "win32" ? { SystemRoot: process.env.SystemRoot } : {};
    const p = spawn(cmd, argv, { cwd: root, env: { ...env, NODE_ENV: "test", NO_COLOR: "1" }, stdio: ["ignore", "pipe", "pipe"], windowsHide: true, detached: process.platform !== "win32" });
    const kill = (why) => { reason ||= why; try { process.platform === "win32" ? p.kill("SIGKILL") : process.kill(-p.pid, "SIGKILL"); } catch { p.kill("SIGKILL"); } };
    const add = (d) => { output += d; if (output.length > 200_000) { output = output.slice(0, 200_000); kill("It printed too much output"); } };
    p.stdout.on("data", add); p.stderr.on("data", add);
    const timer = setTimeout(() => kill(`It took longer than ${Math.round(timeoutMs / 1000)} seconds`), timeoutMs);
    const onAbort = () => kill("Stopped");
    signal?.addEventListener("abort", onAbort, { once: true });
    const end = (code, err) => {
      if (done) return; done = true;
      clearTimeout(timer); signal?.removeEventListener("abort", onAbort);
      resolve({ ok: code === 0 && !reason, code, ms: Math.round(performance.now() - t0), output: output.replaceAll(root, "."), reason: reason || err || null });
    };
    p.on("error", (e) => end(null, e.message));
    p.on("close", (code) => end(code));
  });
}
