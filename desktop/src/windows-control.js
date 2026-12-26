// Window management and system status for the allowlisted laptop actions.
// The target (an app or window title) is passed to PowerShell as an environment variable and only ever used as a
// string to compare against — never as code. Fixed scripts only.
import { execFile } from "node:child_process";
import os from "node:os";
import fs from "node:fs";

const ps = (script, env = {}) => new Promise((resolve, reject) => {
  execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script], { windowsHide: true, timeout: 15_000, env: { ...process.env, ...env } }, (err, stdout, stderr) => (err ? reject(new Error((stderr || err.message).trim().slice(0, 200))) : resolve(String(stdout))));
});
const USER32 = `Add-Type -Namespace J -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindowAsync(System.IntPtr h, int n); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr h);';`;
// Find windows whose process name or title contains the target (case-insensitive), excluding SABLE itself.
const FIND = `$t = $env:JARVIS_TARGET.ToLowerInvariant(); $w = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.ProcessName -notmatch '^(JARVIS|electron)$' -and ($_.ProcessName.ToLowerInvariant().Contains($t) -or $_.MainWindowTitle.ToLowerInvariant().Contains($t)) };`;

export function windowsControl(platform = process.platform) {
  if (platform !== "win32") return null;
  return {
    async list() {
      const out = await ps("Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle } | Select-Object ProcessName, MainWindowTitle | ConvertTo-Json -Compress");
      const rows = out.trim() ? [].concat(JSON.parse(out)) : [];
      return rows.filter((r) => !/^(SABLE|JARVIS|electron)$/i.test(r.ProcessName)).map((r) => ({ app: r.ProcessName, title: r.MainWindowTitle }));
    },
    async focus(target) {
      const out = await ps(`${USER32} ${FIND} if (-not $w) { 'none' } else { $p = $w | Select-Object -First 1; [J.W]::ShowWindowAsync($p.MainWindowHandle, 9) | Out-Null; [J.W]::SetForegroundWindow($p.MainWindowHandle) | Out-Null; $p.ProcessName }`, { JARVIS_TARGET: target });
      if (out.trim() === "none") throw new Error(`No open window matches “${target}”.`);
      return { focused: out.trim() };
    },
    async minimize(target) {
      const out = await ps(`${USER32} ${FIND} if (-not $w) { 'none' } else { foreach ($p in $w) { [J.W]::ShowWindowAsync($p.MainWindowHandle, 6) | Out-Null }; ($w | Measure-Object).Count }`, { JARVIS_TARGET: target });
      if (out.trim() === "none") throw new Error(`No open window matches “${target}”.`);
      return { minimised: Number(out.trim()) || 1 };
    },
    async close(target) {
      // CloseMainWindow asks the app to close normally (it can still prompt to save) — never a forced kill.
      const out = await ps(`${FIND} if (-not $w) { 'none' } else { foreach ($p in $w) { $p.CloseMainWindow() | Out-Null }; ($w | Measure-Object).Count }`, { JARVIS_TARGET: target });
      if (out.trim() === "none") throw new Error(`No open window matches “${target}”.`);
      return { closeRequested: Number(out.trim()) || 1 };
    },
  };
}

export async function lockScreen(platform = process.platform) {
  if (platform === "win32") return new Promise((resolve, reject) => execFile("rundll32.exe", ["user32.dll,LockWorkStation"], { windowsHide: true }, (e) => (e ? reject(e) : resolve())));
  if (platform === "linux") return new Promise((resolve, reject) => execFile("loginctl", ["lock-session"], (e) => (e ? reject(new Error("Couldn't lock this session.")) : resolve())));
  throw new Error("Locking isn't supported on this system.");
}

// The programs using the most memory right now (and their total CPU time so far). Fixed script; read-only.
const TOP_PS = "Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 8 @{n='name';e={$_.ProcessName}},@{n='memMb';e={[math]::Round($_.WorkingSet64/1MB)}},@{n='cpuSec';e={[math]::Round($_.CPU,1)}} | ConvertTo-Json -Compress";
export async function topProcesses(platform = process.platform) {
  try {
    if (platform === "win32") return [].concat(JSON.parse((await ps(TOP_PS)).trim() || "[]"));
    const txt = await new Promise((res, rej) => execFile("ps", ["-eo", "comm=,rss=,time=", "--sort=-rss"], { timeout: 5000 }, (e, o) => (e ? rej(e) : res(String(o)))));
    return txt.trim().split("\n").slice(0, 8).map((l) => { const [name, rss, time] = l.trim().split(/\s+/); const [h, m, sec] = time.split(":").map(Number); return { name, memMb: Math.round(+rss / 1024), cpuSec: h * 3600 + m * 60 + sec }; });
  } catch { return null; }
}

export async function systemStatus({ displays = 1, platform = process.platform } = {}) {
  const out = { uptime: `${Math.round(os.uptime() / 3600)} h`, displays, platform: `${os.type()} ${os.release()}` };
  const procs = topProcesses(platform);
  try {
    if (platform === "win32") {
      const j = await ps("Get-CimInstance Win32_Battery | Select-Object EstimatedChargeRemaining, BatteryStatus | ConvertTo-Json -Compress");
      if (j.trim()) { const b = [].concat(JSON.parse(j))[0]; out.battery = b.EstimatedChargeRemaining; out.charging = [2, 6, 7, 8, 9].includes(b.BatteryStatus); }
    } else if (fs.existsSync("/sys/class/power_supply/BAT0/capacity")) {
      out.battery = Number(fs.readFileSync("/sys/class/power_supply/BAT0/capacity", "utf8"));
      out.charging = /Charging|Full/.test(fs.readFileSync("/sys/class/power_supply/BAT0/status", "utf8"));
    }
  } catch {}
  out.topProcesses = await procs;
  out.cpuPct = await cpuPercent();
  out.memory = { usedPct: Math.round((1 - os.freemem() / os.totalmem()) * 100), totalGb: +(os.totalmem() / 1e9).toFixed(1) };
  return out;
}
/** Whole-machine CPU use over a 400 ms sample. */
async function cpuPercent() {
  const snap = () => os.cpus().reduce((a, c) => { const t = c.times; a.idle += t.idle; a.total += t.user + t.nice + t.sys + t.irq + t.idle; return a; }, { idle: 0, total: 0 });
  const a = snap(); await new Promise((r) => setTimeout(r, 400)); const b = snap();
  return b.total > a.total ? Math.round(100 * (1 - (b.idle - a.idle) / (b.total - a.total))) : null;
}
