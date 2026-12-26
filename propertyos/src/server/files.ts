import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { AwsClient } from "aws4fetch";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { env } from "./env";
import { explain, UserError } from "./errors";
import { fileDeletions, storedFiles } from "./schema";

/* ── Where files are kept. Never a public address: every download goes through /api/files. ── */

const KEY = /^[0-9a-f-]{36}\/[0-9a-f-]{36}$/;
const onDisk = (key: string) => {
  if (!KEY.test(key)) throw new Error("Bad storage key");
  return path.resolve(/* turbopackIgnore: true */ env().STORAGE_DIR, key);
};
const inDatabase = (key: string) => {
  if (!KEY.test(key)) throw new Error("Bad storage key");
  return eq(storedFiles.key, key);
};
const s3 = async (key: string, init: RequestInit & { method: string }) => {
  if (!KEY.test(key)) throw new Error("Bad storage key");
  const e = env();
  const client = new AwsClient({ accessKeyId: e.S3_ACCESS_KEY_ID!, secretAccessKey: e.S3_SECRET_ACCESS_KEY!, region: e.S3_REGION, service: "s3" });
  return client.fetch(`${e.S3_ENDPOINT!.replace(/\/$/, "")}/${e.S3_BUCKET}/${key}`, init);
};

export const newStorageKey = (orgId: string) => `${orgId}/${randomUUID()}`;

export async function putFile(key: string, body: Buffer) {
  if (env().STORAGE_DRIVER === "disk") {
    const file = onDisk(key);
    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    await writeFile(file, body, { mode: 0o600 });
    return;
  }
  if (env().STORAGE_DRIVER === "database") {
    inDatabase(key);
    await db.insert(storedFiles).values({ key, body });
    return;
  }
  const res = await s3(key, { method: "PUT", body: new Uint8Array(body) });
  if (!res.ok) throw new Error(`Storage refused the file (${res.status})`);
}

export async function getFile(key: string): Promise<Buffer> {
  if (env().STORAGE_DRIVER === "disk") return readFile(onDisk(key));
  if (env().STORAGE_DRIVER === "database") {
    const [file] = await db.select({ body: storedFiles.body }).from(storedFiles).where(inDatabase(key));
    if (!file) throw new Error("Storage has no such file");
    return file.body;
  }
  const res = await s3(key, { method: "GET" });
  if (!res.ok) throw new Error(`Storage could not return the file (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

export async function deleteFile(key: string) {
  if (env().STORAGE_DRIVER === "disk") return rm(onDisk(key), { force: true });
  if (env().STORAGE_DRIVER === "database") return void (await db.delete(storedFiles).where(inDatabase(key)));
  const res = await s3(key, { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`Storage could not delete the file (${res.status})`);
}

/** Deletes stored files once their records have gone. Any that fail are remembered, and the daily job tries them again. */
export async function discardFiles(keys: string[]) {
  const results = await Promise.allSettled(keys.map(deleteFile));
  const failed = keys.filter((_, i) => results[i].status === "rejected");
  if (failed.length) {
    explain(new Error(`${failed.length} stored files could not be deleted yet`), "files.delete");
    await db.insert(fileDeletions).values(failed.map((key) => ({ key }))).onConflictDoNothing();
  }
  return failed.length;
}

export async function retryDeletions() {
  const keys = (await db.select({ key: fileDeletions.key }).from(fileDeletions).limit(500)).map((r) => r.key);
  for (const key of keys) {
    try {
      await deleteFile(key);
      await db.delete(fileDeletions).where(eq(fileDeletions.key, key));
    } catch (e) {
      explain(e, "files.delete-again");
    }
  }
}

/* ── Checks on what people upload ─────────────────────────────────────────────── */

export const MAX_BYTES = 20 * 1024 * 1024;
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Works out what a file is from its contents. The name and the type the browser claims are ignored. */
export function sniff(b: Buffer): "image" | "application/pdf" | typeof DOCX | "heic" | undefined {
  const text = (from: number, to: number) => b.subarray(from, to).toString("latin1");
  if (b.length < 12) return undefined;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image";
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return "image";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image";
  if (text(4, 8) === "ftyp" && /^(hei[cmsx]|hev[cx]|mif1|msf1)/.test(text(8, 12))) return "heic";
  if (text(0, 5) === "%PDF-") return "application/pdf";
  if (text(0, 4) === "PK\x03\x04" && b.includes("word/document.xml") && b.includes("[Content_Types].xml")) return DOCX;
  return undefined;
}

export interface Checked {
  body: Buffer;
  mime: string;
  name: string;
  sha256: string;
  scanned: boolean;
}

const cleanName = (name: string, ext: string) => {
  // Slashes, control characters and anything a file system or header could trip over.
  const base = name.normalize("NFC").replace(/\.[^.]{1,8}$/, "").replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  return `${base || "File"}.${ext}`;
};

/**
 * Accepts photos, PDFs and Word documents. Photos are decoded and saved again as JPEG, which removes
 * the location and device details a phone adds and anything hidden in the file.
 */
export async function checkUpload(body: Buffer, name: string, allow: "photo" | "document"): Promise<Checked> {
  if (!body.length) throw new UserError("That file is empty.");
  if (body.length > MAX_BYTES) throw new UserError("Files can be up to 20 MB.", 413);
  const kind = sniff(body);
  if (kind === "heic") throw new UserError("That photo is in Apple's HEIC format. Choose “Most compatible” in your camera settings, or save it as a JPEG first.");
  if (!kind || (allow === "photo" && kind !== "image")) throw new UserError(allow === "photo" ? "Photos need to be JPEG, PNG or WebP." : "Files need to be a PDF, a Word document (.docx) or a photo.");
  const scanned = await scan(body);
  if (kind === "image") {
    const sharp = (await import("sharp")).default;
    try {
      const out = await sharp(body, { limitInputPixels: 60_000_000, failOn: "error" }).rotate().resize(2000, 2000, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#fff" }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
      return finish(out, "image/jpeg", cleanName(name, "jpg"), scanned);
    } catch {
      throw new UserError("That photo could not be read. It may be damaged.");
    }
  }
  if (kind === DOCX && b64Macro(body)) throw new UserError("Word documents with macros are not accepted.");
  if (kind === "application/pdf" && /\/(JavaScript|JS|Launch|EmbeddedFile)\b/.test(body.toString("latin1"))) throw new UserError("That PDF contains scripts or attachments, so it is not accepted. Print it to a new PDF and try again.");
  return finish(body, kind, cleanName(name, kind === DOCX ? "docx" : "pdf"), scanned);
}

const b64Macro = (b: Buffer) => b.includes("vbaProject") || b.includes("macroEnabled");
const finish = (body: Buffer, mime: string, name: string, scanned: boolean): Checked => ({ body, mime, name, sha256: createHash("sha256").update(body).digest("hex"), scanned });

/** Sends the file to ClamAV when one is set up. Returns false when there is no scanner. */
async function scan(body: Buffer): Promise<boolean> {
  const { CLAMAV_HOST: host, CLAMAV_PORT: port } = env();
  if (!host) return false;
  const reply = await new Promise<string>((resolve, reject) => {
    const socket = net.connect({ host, port, timeout: 20_000 });
    let out = "";
    socket.on("connect", () => {
      const size = Buffer.alloc(4);
      size.writeUInt32BE(body.length);
      socket.write("zINSTREAM\0");
      socket.write(size);
      socket.write(body);
      socket.write(Buffer.alloc(4));
    });
    socket.on("data", (d) => (out += d.toString()));
    socket.on("end", () => resolve(out));
    socket.on("error", reject);
    socket.on("timeout", () => socket.destroy(new Error("Virus scanner did not answer")));
  });
  if (reply.includes("FOUND")) throw new UserError("That file was refused by our virus scanner.");
  if (!reply.includes("OK")) throw new Error("Virus scanner could not check the file");
  return true;
}
