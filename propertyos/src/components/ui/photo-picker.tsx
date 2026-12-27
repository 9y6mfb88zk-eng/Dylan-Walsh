"use client";

import { Camera, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { MAX_MB, PHOTO_TYPES } from "@/lib/upload";
import { useToasts } from "@/lib/toasts";
import { Button } from "./button";

export const MAX_PHOTOS = 6;

/** Chooses photos before a form is sent. On a phone this offers the camera. */
export function PhotoPicker({ files, onChange, className, label = "Add photos" }: { files: File[]; onChange: (files: File[]) => void; className?: string; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const { toast } = useToasts();
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2">
        {files.map((file, i) => (
          <span key={`${file.name}${file.size}${i}`} className="relative">
            <Preview file={file} />
            <button type="button" aria-label={`Remove ${file.name}`} onClick={() => onChange(files.filter((f) => f !== file))} className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-navy-900 text-white">
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        ))}
        {files.length < MAX_PHOTOS ? (
          <Button onClick={() => input.current?.click()}>
            <Camera className="size-4" aria-hidden />
            {label}
          </Button>
        ) : null}
      </div>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        aria-label={label}
        accept={PHOTO_TYPES}
        onChange={(e) => {
          const chosen = [...(e.target.files ?? [])];
          const good = chosen.filter((f) => f.type.startsWith("image/") && f.size <= MAX_MB * 1024 * 1024);
          if (good.length < chosen.length) toast(`Photos need to be images up to ${MAX_MB} MB.`, "problem");
          onChange([...files, ...good].slice(0, MAX_PHOTOS));
          e.target.value = "";
        }}
      />
    </div>
  );
}

function Preview({ file }: { file: File }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  // eslint-disable-next-line @next/next/no-img-element -- a photo chosen on this device
  return <img ref={ref} alt={file.name} className="h-20 w-24 rounded-md border border-line bg-canvas object-cover" />;
}
