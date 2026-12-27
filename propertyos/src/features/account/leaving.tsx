"use client";

import { Download } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { PasswordInput } from "@/components/ui/password";
import { useBusy } from "@/lib/use-busy";
import { closeAccount, deleteMe, leave } from "@/server/account-actions";
import { Setting, useOutcome } from "./profile";

const go = (to?: string) => window.location.assign(to ?? "/");

export function MyData() {
  return (
    <Setting title="Your data" body="A copy of what PropertyOS holds about you as a person.">
      <a href="/api/export/me" download className={buttonClass()}>
        <Download className="size-4" aria-hidden />
        Download my data
      </a>
    </Setting>
  );
}

function PasswordModal({ title, children, button, confirm, onClose, onSubmit }: { title: string; children: ReactNode; button: string; confirm?: string; onClose: () => void; onSubmit: (password: string, typed: string) => Promise<unknown> }) {
  const id = useId();
  const [busy, run] = useBusy();
  const [password, setPassword] = useState("");
  const [typed, setTyped] = useState("");
  return (
    <Modal
      title={title}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={id} variant="danger" disabled={busy || !password || (confirm !== undefined && typed.trim() !== confirm)}>
            {button}
          </Button>
        </>
      }
    >
      <form
        id={id}
        noValidate
        className="space-y-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => onSubmit(password, typed));
        }}
      >
        {children}
        {confirm === undefined ? null : <Field label={`Type ${confirm} to confirm`}>{(p) => <Input {...p} value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />}</Field>}
        <Field label="Your password">{(p) => <PasswordInput {...p} value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} />}</Field>
      </form>
    </Modal>
  );
}

export function DeleteMe({ note }: { note: string }) {
  const settle = useOutcome();
  const [open, setOpen] = useState(false);
  return (
    <Setting title="Delete your sign-in" body="This can't be undone.">
      <p className="mb-3 text-sm">{note}</p>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Delete my sign-in
      </Button>
      {open ? (
        <PasswordModal title="Delete your sign-in?" button="Delete for good" onClose={() => setOpen(false)} onSubmit={async (password) => { const done = await settle(() => deleteMe(password)); if (done) go(done.to); }}>
          <p>{note}</p>
        </PasswordModal>
      ) : null}
    </Setting>
  );
}

export function CloseAccount({ orgId, name }: { orgId: string; name: string }) {
  const settle = useOutcome();
  const [open, setOpen] = useState(false);
  return (
    <Setting title="Close this account" body="For owners only. This can't be undone.">
      <p className="mb-3 text-sm">Deletes {name} and every property, repair, invoice, document and photo in it. Tenants and contractors lose access. You may need these records for tax, so download a copy first.</p>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Close account
      </Button>
      {open ? (
        <PasswordModal title={`Close ${name}?`} button="Delete everything" confirm={name} onClose={() => setOpen(false)} onSubmit={async (password, typed) => { const done = await settle(() => closeAccount(orgId, typed, password)); if (done) go(done.to); }}>
          <p>Everything in this account is deleted straight away. Backups are overwritten on the schedule in the privacy policy.</p>
        </PasswordModal>
      ) : null}
    </Setting>
  );
}

export function LeaveButton({ kind, id, label, title, body }: { kind: "tenant" | "contractor" | "team"; id: string; label: string; title: string; body: string }) {
  const settle = useOutcome();
  const [open, setOpen] = useState(false);
  const [busy, run] = useBusy();
  return (
    <>
      <Button size="sm" variant="ghost" className="text-danger!" onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open ? (
        <Modal
          title={title}
          size="sm"
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button onClick={() => setOpen(false)}>Cancel</Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const done = await settle(() => leave(kind, id));
                    if (!done) return;
                    if (done.to) go(done.to);
                    else setOpen(false);
                  })
                }
              >
                {label}
              </Button>
            </>
          }
        >
          <p className="text-sm">{body}</p>
        </Modal>
      ) : null}
    </>
  );
}
