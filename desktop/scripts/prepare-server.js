// Prepares what the installer ships so SABLE runs entirely on the laptop:
//   bundle/server-app/  the SABLE backend (server/, public/, production node_modules)
//   bundle/node/        a pinned Node.js 22 runtime (the backend needs node:sqlite, newer than Electron's Node)
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Windows' own tar opens zip files; the one Git Bash puts first does not.
const TAR = process.platform === "win32" ? path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe") : "tar";
const NODE_VERSION = "22.24.0";
const here = path.dirname(fileURLToPath(import.meta.url));
const desktop = path.join(here, "..");
const repo = path.join(desktop, "..");
const bundle = path.join(desktop, "bundle");
const target = process.env.JARVIS_TARGET_PLATFORM || process.platform;   // win32 | linux | darwin

fs.rmSync(bundle, { recursive: true, force: true });
const app = path.join(bundle, "server-app");
fs.mkdirSync(app, { recursive: true });
for (const item of ["server", "public", "package.json", "package-lock.json"]) {
  fs.cpSync(path.join(repo, item), path.join(app, item), { recursive: true });
}
console.log("Installing backend production dependencies…");
execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["ci", "--omit=dev", "--no-audit", "--no-fund"], { cwd: app, stdio: "inherit", shell: process.platform === "win32" });

const archives = { win32: `node-v${NODE_VERSION}-win-x64.zip`, linux: `node-v${NODE_VERSION}-linux-x64.tar.xz`, darwin: `node-v${NODE_VERSION}-darwin-arm64.tar.gz` };
const file = archives[target];
const url = `https://nodejs.org/dist/v${NODE_VERSION}/${file}`;
console.log(`Downloading ${url}`);
const res = await fetch(url);
if (!res.ok) throw new Error(`Node download failed: ${res.status}`);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-node-"));
const archive = path.join(tmp, file);
fs.writeFileSync(archive, Buffer.from(await res.arrayBuffer()));
// Verify against the official checksum list.
const sums = await (await fetch(`https://nodejs.org/dist/v${NODE_VERSION}/SHASUMS256.txt`)).text();
const expected = sums.split("\n").find((l) => l.endsWith(`  ${file}`))?.split(/\s+/)[0];
const actual = (await import("node:crypto")).createHash("sha256").update(fs.readFileSync(archive)).digest("hex");
if (!expected || expected !== actual) throw new Error(`Checksum mismatch for ${file}`);
execFileSync(TAR, ["-xf", archive, "-C", tmp], { stdio: "inherit" });
const extracted = path.join(tmp, file.replace(/\.(zip|tar\.xz|tar\.gz)$/, ""));
const nodeDir = path.join(bundle, "node");
if (target === "win32") { fs.mkdirSync(nodeDir, { recursive: true }); fs.copyFileSync(path.join(extracted, "node.exe"), path.join(nodeDir, "node.exe")); }
else { fs.mkdirSync(path.join(nodeDir, "bin"), { recursive: true }); fs.copyFileSync(path.join(extracted, "bin", "node"), path.join(nodeDir, "bin", "node")); fs.chmodSync(path.join(nodeDir, "bin", "node"), 0o755); }
fs.rmSync(tmp, { recursive: true, force: true });

async function sha256Of(file) {
  const hash = (await import("node:crypto")).createHash("sha256");
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

/**
 * Download to a file while hashing, retrying up to 4 times. After a large download GitHub may have closed the kept-alive
 * connection that the next request would reuse ("other side closed"); a retry opens a fresh one.
 */
async function downloadVerified(url, dest, sha256, what) {
  let last;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${what} download failed: HTTP ${r.status}`);
      const hash = (await import("node:crypto")).createHash("sha256");
      const out = fs.createWriteStream(dest);
      for await (const chunk of r.body) { hash.update(chunk); if (!out.write(chunk)) await new Promise((res) => out.once("drain", res)); }
      await new Promise((res, j) => out.end((e) => (e ? j(e) : res())));
      const got = hash.digest("hex");
      if (sha256 && got !== sha256) throw new Error(`Checksum mismatch for ${what}: received ${fs.statSync(dest).size} of ${r.headers.get("content-length")} bytes (${r.headers.get("content-type")}, last changed ${r.headers.get("last-modified")}) with sha256 ${got}`);
      return;
    } catch (e) {
      last = e;
      if (/Checksum mismatch/.test(e.message) || attempt === 4) break;
      console.warn(`${what}: attempt ${attempt} failed (${e.cause?.message || e.message}); retrying`);
      await new Promise((res) => setTimeout(res, 2000 * attempt));
    }
  }
  throw last;
}

// Local speech recognition model: NVIDIA Parakeet TDT 0.6B v2 (int8), as converted by sherpa-onnx.
// Chosen by measurement (scripts/asr-bench.mjs → docs/asr-benchmark.json): far fewer word errors than Whisper base.en.
// The sherpa-onnx release archive was re-uploaded on 25 December 2026 with a DIFFERENT encoder file. These fingerprints are
// of the files shipped and tested in 6.9. A source is only a place to download from: any file that doesn't match is refused.
const ASR = {
  id: "6fc4426b54aa549a0019b8a75b8dea59164e71790a37ac56a045ad57f915f714",
  sha256: {
    "encoder.int8.onnx": "92a10bd9c23936ea0566c29f963bc57c2a5df4261b6a8921c39abea66557ca8b",
    "decoder.int8.onnx": "4d097bae3bac5c96018d5293ba39f1b657296102b142affda40378f38b020f41",
    "joiner.int8.onnx": "77a29f3e5ac7d37074e0af465391b80f314015d5b97f0f90c6c7767f1d56f428",
    "tokens.txt": "ec182b70dd42113aff6c5372c75cac58c952443eb22322f57bbd7f53977d497d",
  },
  mirror: "https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8/resolve/main",
  // This project's own 6.9 installer contains the same files.
  // "installer-6.9" keeps it once a newer version is published (see ci.yml).
  installer: { urls: ["installer-6.9", "desktop-latest"].map((tag) => `https://github.com/9y6mfb88zk-eng/Dylan-Walsh/releases/download/${tag}/JARVIS-Setup-6.9.exe`), sha256: "9973a62098f6d0cb943b2c3fb89bc4b32757b887f5f65ee2534bf257b388d047" },
};
const asrDir = path.join(bundle, "asr"), asrFiles = Object.keys(ASR.sha256);
const verifyAsr = async (dir) => { for (const f of asrFiles) { const got = await sha256Of(path.join(dir, f)); if (got !== ASR.sha256[f]) throw new Error(`Checksum mismatch for speech model file ${f}: received sha256 ${got}`); } };
async function fetchAsr(dir) {
  try {
    console.log(`Downloading the speech model from ${ASR.mirror}`);
    for (const f of asrFiles) { await downloadVerified(`${ASR.mirror}/${f}`, path.join(dir, f), ASR.sha256[f], f); console.log(`  verified ${f}`); }
    return "mirror";
  } catch (e) { console.warn(`The mirror can't be used: ${e.message}`); }
  console.log("Taking the speech model from the 6.9 installer instead");
  const exe = path.join(dir, "installer.exe");
  const [kept, latest] = ASR.installer.urls, has = await fetch(kept, { method: "HEAD" }).then((r) => r.ok, () => false);
  await downloadVerified(has ? kept : latest, exe, ASR.installer.sha256, "JARVIS-Setup-6.9.exe");
  const { path7za } = createRequire(import.meta.url)("7zip-bin");
  if (process.platform !== "win32") fs.chmodSync(path7za, 0o755);
  // Windows can hold a file this large for a while after it is written (it is scanned first), so try more than once.
  for (let attempt = 1; ; attempt++) {
    try { execFileSync(path7za, ["e", "-y", "-bso0", "-bsp0", `-o${dir}`, exe, ...asrFiles.map((f) => `resources/models/asr/${f}`)], { stdio: ["ignore", "inherit", "inherit"] }); break; }
    catch (e) { if (attempt === 4) throw e; console.warn(`Unpacking attempt ${attempt} failed (exit ${e.status}); trying again`); await new Promise((r) => setTimeout(r, 10_000 * attempt)); }
  }
  return "the 6.9 installer";
}
fs.mkdirSync(asrDir, { recursive: true });
if (asrFiles.every((f) => fs.existsSync(path.join(asrDir, f)))) { await verifyAsr(asrDir); console.log("Speech model already bundled"); }
else {
  const atmp = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-asr-"));
  const from = await fetchAsr(atmp);
  await verifyAsr(atmp);
  for (const f of asrFiles) fs.copyFileSync(path.join(atmp, f), path.join(asrDir, f));   // copy, not rename: the temp folder can be on another drive
  fs.writeFileSync(path.join(asrDir, ".source"), ASR.id);
  fs.rmSync(atmp, { recursive: true, force: true });
  console.log(`Speech model bundled from ${from}; all ${asrFiles.length} files match their fingerprints`);
}
// Local voices, as converted by sherpa-onnx, checksum-pinned. Only the files the voices need are kept (the phonemiser is
// an npm package).
//  - Piper "northern_english_male" (medium): the quick voice. Dataset licence CC-BY-SA 4.0 (OpenSLR 83).
//  - Kokoro 82M v0.19 (Apache 2.0): the natural voices, used first. The full-size model, not the int8 one: int8 is smaller but took
//    about twice as long to speak (docs/voice.md), too slow for conversation. The v1.0 packages were re-uploaded on
//    26 December 2026 and don't match their publisher's own checksum list, so they aren't used.
const VOICES = [
  { archive: "vits-piper-en_GB-northern_english_male-medium", to: "", sha256: "2bb2c1e709f58c11f17c693b3b38f500e110e7f54f2651774ec48b8d41f12c55", files: ["en_GB-northern_english_male-medium.onnx", "tokens.txt", "MODEL_CARD"] },
  { archive: "kokoro-en-v0_19", to: "kokoro", sha256: "912804855a04745fa77a30be545b3f9a5d15c4d66db00b88cbcd4921df605ac7", files: ["model.onnx", "voices.bin", "tokens.txt", "LICENSE"] },
];
async function bundleVoice({ archive, to: folder, sha256, files }) {
  const name = `${archive}.tar.bz2`, url = `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${name}`;
  console.log(`Downloading ${url}`);
  const ttmp = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-tts-"));
  const archivePath = path.join(ttmp, name);
  await downloadVerified(url, archivePath, sha256, name);
  const tars = process.platform === "win32" ? ["C:\\Program Files\\Git\\usr\\bin\\tar.exe", "tar"] : ["tar"];
  const gitPath = (p) => p.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "/$1");
  let ok = false;
  for (const t of tars) {
    const git = process.platform === "win32" && t.includes("Git");
    try { execFileSync(t, ["-xjf", git ? gitPath(archivePath) : archivePath, "-C", git ? gitPath(ttmp) : ttmp, ...files.map((f) => `${archive}/${f}`)], { stdio: "inherit" }); ok = true; break; }
    catch (e) { console.warn(`${t} could not extract: ${e.message}`); }
  }
  if (!ok) throw new Error(`Could not extract ${name}`);
  const dir = path.join(bundle, "tts", folder);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of files) { const from = path.join(ttmp, archive, f), to = path.join(dir, f); try { fs.renameSync(from, to); } catch (e) { if (e.code !== "EXDEV") throw e; fs.copyFileSync(from, to); fs.unlinkSync(from); } }
  fs.writeFileSync(path.join(dir, ".source"), sha256);
  fs.rmSync(ttmp, { recursive: true, force: true });
  console.log(`  verified and bundled ${archive}`);
}
for (const v of VOICES) await bundleVoice(v);
console.log(`Bundled Node ${NODE_VERSION} (${target}), the SABLE server, the Parakeet speech model and the local voices into desktop/bundle/`);
