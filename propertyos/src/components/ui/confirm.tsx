"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "./button";
import { Input } from "./form";
import { Modal } from "./modal";

export interface Confirmation {
  title: string;
  body: string;
  button: string;
  danger?: boolean;
}

export function ConfirmModal({ title, body, button, danger, onAnswer }: Confirmation & { onAnswer: (yes: boolean) => void }) {
  return (
    <Modal
      title={title}
      size="sm"
      onClose={() => onAnswer(false)}
      footer={
        <>
          <Button onClick={() => onAnswer(false)}>Not now</Button>
          <Button variant={danger ? "danger" : "primary"} onClick={() => onAnswer(true)}>
            {button}
          </Button>
        </>
      }
    >
      <p className="text-sm">{body}</p>
    </Modal>
  );
}

export function CopyField({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-2">
      <Input readOnly aria-label={label} value={value} onFocus={(e) => e.target.select()} />
      <Button
        onClick={() =>
          navigator.clipboard.writeText(value).then(
            () => setCopied(true),
            () => setCopied(false),
          )
        }
      >
        {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

export function LinkModal({ url, message, onClose }: { url: string; message: string; onClose: () => void }) {
  return (
    <Modal title="Invitation" size="sm" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <div className="space-y-3 text-sm">
        <p className="text-ink">{message}</p>
        <CopyField value={url} label="Invitation link" />
        <p className="text-[13px] text-muted">The link works once, for 14 days, and only for the email address it was made for. It is not shown again.</p>
      </div>
    </Modal>
  );
}
