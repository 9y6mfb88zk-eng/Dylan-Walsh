"use client";

import { ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useEffect, useId, useState } from "react";
import { PasswordInput, passwordProblem } from "@/components/ui/password";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { authClient } from "@/lib/auth-client";
import { useToasts } from "@/lib/toasts";
import { useBusy } from "@/lib/use-busy";
import type { Person } from "./me-type";
import { authProblem, Setting } from "./profile";

export function PasswordSettings() {
  const { track, toast } = useToasts();
  const [busy, run] = useBusy();
  const [now, setNow] = useState("");
  const [next, setNext] = useState("");
  const [tried, setTried] = useState(false);
  const [wrong, setWrong] = useState<string>();
  const problem = passwordProblem(next);
  return (
    <Setting title="Password" body="Changing it signs you out on every other device.">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (problem || !now) return;
          void run(() =>
            track(async () => {
              const { error } = await authClient.changePassword({ currentPassword: now, newPassword: next, revokeOtherSessions: true });
              setWrong(error?.code === "INVALID_PASSWORD" ? "That isn't your current password" : authProblem(error));
              if (error) return;
              setNow("");
              setNext("");
              setTried(false);
              toast("Password changed");
            }),
          );
        }}
      >
        <Field label="Current password" error={wrong ?? (tried && !now ? "Enter your current password" : undefined)}>
          {(p) => (
            <PasswordInput
              {...p}
              value={now}
              autoComplete="current-password"
              onChange={(e) => {
                setNow(e.target.value);
                setWrong(undefined);
              }}
            />
          )}
        </Field>
        <Field label="New password" hint="At least 12 characters. Three or four random words work well." error={tried ? problem : undefined}>
          {(p) => <PasswordInput {...p} value={next} autoComplete="new-password" onChange={(e) => setNext(e.target.value)} />}
        </Field>
        <Button type="submit" variant="primary" disabled={busy}>
          Change password
        </Button>
      </form>
    </Setting>
  );
}

export function TwoStepSettings({ person }: { person: Person }) {
  const [open, setOpen] = useState<"on" | "off">();
  return (
    <Setting title="Two-step sign-in" body="Asks for a code from an app on your phone as well as your password.">
      {person.twoFactor ? (
        <p className="mb-3 flex items-center gap-2 text-sm font-medium text-ok">
          <ShieldCheck className="size-4.5" aria-hidden />
          On
        </p>
      ) : (
        <p className="mb-3 text-sm">Off. We recommend it, especially for account owners. You need an authenticator app, such as the one built into your phone&apos;s password manager.</p>
      )}
      <Button variant={person.twoFactor ? "danger" : "secondary"} onClick={() => setOpen(person.twoFactor ? "off" : "on")}>
        {person.twoFactor ? "Turn off" : "Turn on two-step sign-in"}
      </Button>
      {open === "on" ? <TurnOn onClose={() => setOpen(undefined)} /> : null}
      {open === "off" ? <TurnOff onClose={() => setOpen(undefined)} /> : null}
    </Setting>
  );
}

function TurnOn({ onClose }: { onClose: () => void }) {
  const id = useId();
  const router = useRouter();
  const { track, toast } = useToasts();
  const [busy, run] = useBusy();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<{ uri: string; codes: string[] }>();
  const [picture, setPicture] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string>();
  const secret = setup ? new URL(setup.uri).searchParams.get("secret") : undefined;

  useEffect(() => {
    if (setup) void QRCode.toDataURL(setup.uri, { margin: 1, width: 200 }).then(setPicture);
  }, [setup]);

  const submit = () =>
    track(async () => {
      if (!setup) {
        const { data, error: e } = await authClient.twoFactor.enable({ password });
        if (e || !data || !("totpURI" in data)) return setError(e?.code === "INVALID_PASSWORD" ? "That password isn't right" : (authProblem(e) ?? "That didn't work. Please try again."));
        setError(undefined);
        return setSetup({ uri: data.totpURI, codes: data.backupCodes });
      }
      const { error: e } = await authClient.twoFactor.verifyTotp({ code: code.replace(/\s/g, "") });
      if (e) return setError(e.status === 429 ? authProblem(e) : "That code didn't match. Wait for the next one and try again.");
      setDone(true);
      router.refresh();
    });

  if (done && setup) {
    return (
      <Modal title="Keep your recovery codes" size="sm" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>I have saved them</Button>}>
        <p className="text-sm">Two-step sign-in is on. If you lose your phone, each of these codes gets you in once. We can&apos;t show them again.</p>
        <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-md bg-canvas p-4 font-mono text-sm text-ink">
          {setup.codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <Button className="mt-3" onClick={() => void navigator.clipboard.writeText(setup.codes.join("\n")).then(() => toast("Codes copied"), () => toast("Copying is blocked in this browser. Write the codes down instead.", "problem"))}>
          Copy codes
        </Button>
      </Modal>
    );
  }
  return (
    <Modal
      title="Turn on two-step sign-in"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={id} variant="primary" disabled={busy || !(setup ? code.trim() : password)}>
            {setup ? "Turn on" : "Continue"}
          </Button>
        </>
      }
    >
      <form
        id={id}
        className="space-y-4 text-sm"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void run(submit);
        }}
      >
        {setup ? (
          <>
            <p>Scan this with your authenticator app, then type the 6-digit code it shows.</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- made in the browser */}
            {picture ? <img src={picture} alt="Code to scan with your authenticator app" width={200} height={200} className="mx-auto rounded-md border border-line" /> : null}
            <p className="text-[13px] text-muted">
              Can&apos;t scan it? Type this key in instead: <span className="font-mono break-all text-ink">{secret}</span>
            </p>
            <Field label="6-digit code" error={error}>
              {(p) => <Input key="code" {...p} inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} />}
            </Field>
          </>
        ) : (
          <Field label="Your password" error={error}>
            {(p) => <PasswordInput key="password" {...p} value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} />}
          </Field>
        )}
      </form>
    </Modal>
  );
}

function TurnOff({ onClose }: { onClose: () => void }) {
  const id = useId();
  const router = useRouter();
  const { track, toast } = useToasts();
  const [busy, run] = useBusy();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  return (
    <Modal
      title="Turn off two-step sign-in?"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Keep it on</Button>
          <Button type="submit" form={id} variant="danger" disabled={busy || !password}>
            Turn off
          </Button>
        </>
      }
    >
      <form
        id={id}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void run(() =>
            track(async () => {
              const { error: problem } = await authClient.twoFactor.disable({ password });
              if (problem) return setError(problem.code === "INVALID_PASSWORD" ? "That password isn't right" : authProblem(problem));
              toast("Two-step sign-in is off");
              router.refresh();
              onClose();
            }),
          );
        }}
      >
        <Field label="Your password" error={error} hint="Only your password will protect this account.">
          {(p) => <PasswordInput {...p} value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} />}
        </Field>
      </form>
    </Modal>
  );
}
