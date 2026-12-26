"use client";

import type { Patch } from "@/server/workspace";
import { useCallback } from "react";
import { useToasts } from "./toasts";

export type Uploaded = { ok: true; message?: string; patch?: Patch } | { ok: false; message: string };

export const PHOTO_TYPES = "image/jpeg,image/png,image/webp,image/heic,image/heif";
export const DOCUMENT_TYPES = ".pdf,.docx,image/jpeg,image/png,image/webp";
export const MAX_MB = 20;

/** Makes a phone photo smaller before it is sent, which matters on a slow signal. The server checks and cleans it again. */
export async function shrink(file: File, maxSide = 2000): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const image = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

/** Sends one file with a few fields saying where it belongs. Shows a message if it fails. */
export function useUpload() {
  const { track, toast } = useToasts();
  return useCallback(
    async (file: File, fields: Record<string, string>) => {
      const result = await track(async () => {
        const form = new FormData();
        for (const [k, v] of Object.entries(fields)) form.set(k, v);
        const small = await shrink(file);
        form.set("file", small, small.name);
        const res = await fetch("/api/files", { method: "POST", body: form });
        return (await res.json()) as Uploaded;
      });
      if (result && !result.ok) toast(result.message, "problem");
      return result?.ok ? result : undefined;
    },
    [track, toast],
  );
}
