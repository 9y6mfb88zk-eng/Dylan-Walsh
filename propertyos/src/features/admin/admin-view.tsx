"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { PageHeader, Panel, PanelHeader } from "@/components/ui/panel";
import { Badge } from "@/components/ui/status";
import { useOutcome } from "@/features/account/profile";
import { formatDate, formatTime, plural } from "@/lib/format";
import { useBusy } from "@/lib/use-busy";
import type { AdminData } from "@/server/admin";
import { resolveMessage, retryEmails, setPersonSuspended, setSuspended } from "@/server/admin-actions";

export function AdminView({ data }: { data: AdminData }) {
  const settle = useOutcome();
  const [busy, run] = useBusy();
  const [query, setQuery] = useState("");
  const [person, setPerson] = useState("");
  const [asking, setAsking] = useState<AdminData["accounts"][number]>();
  const accounts = data.accounts.filter((a) => a.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="space-y-5">
      <PageHeader title="Platform admin" description="Accounts, messages and delivery problems. Customers' records can't be opened from here." />
      <Panel>
        <PanelHeader title="Set-up" />
        <ul className="grid gap-x-8 px-4 pb-4 sm:grid-cols-2 sm:px-5">
          {data.setup.map((x) => (
            <li key={x.name} className="flex gap-2.5 border-t border-line py-2.5 text-sm">
              {x.on ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-ok-mark" aria-label="On" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn-mark" aria-label="Not set up" />}
              <span>
                <span className="font-medium text-ink">{x.name}</span>
                <span className="block text-[13px] text-muted">{x.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel className="overflow-hidden">
        <PanelHeader title="Messages" description={data.messages.length ? `${plural(data.messages.length, "message")} waiting` : "Nothing waiting"} />
        <ul className="divide-y divide-line border-t border-line">
          {data.messages.map((m) => (
            <li key={m.id} className="px-4 py-3.5 text-sm sm:px-5">
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-ink">{m.name}</span>
                <a href={`mailto:${m.email}`} className="text-accent hover:underline">
                  {m.email}
                </a>
                <Badge tone={m.topic === "security" || m.topic === "privacy" ? "warn" : "neutral"}>{m.topic}</Badge>
                <span className="text-[13px] text-muted">
                  {formatDate(m.at)} at {formatTime(m.at)}
                </span>
              </p>
              <p className="mt-1.5 max-w-prose whitespace-pre-line">{m.message}</p>
              <Button size="sm" className="mt-2" disabled={busy} onClick={() => void run(() => settle(() => resolveMessage(m.id)))}>
                Dealt with
              </Button>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel className="overflow-hidden">
        <PanelHeader title="Accounts" description={plural(data.accounts.length, "account")} action={<Input aria-label="Find an account" placeholder="Find an account" className="w-52!" value={query} onChange={(e) => setQuery(e.target.value)} />} />
        <ul className="divide-y divide-line border-t border-line">
          {accounts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
              <span>
                <span className="flex items-center gap-2 font-medium text-ink">
                  {a.name}
                  {a.suspended ? <Badge tone="danger">Suspended</Badge> : null}
                </span>
                <span className="text-[13px] text-muted">
                  {a.plan}, {a.status}. {plural(a.properties, "property", "properties")}, {plural(a.people, "person", "people")}. Joined {formatDate(a.createdAt)}
                </span>
              </span>
              <Button size="sm" variant={a.suspended ? "secondary" : "danger"} disabled={busy} onClick={() => (a.suspended ? void run(() => settle(() => setSuspended(a.id, false))) : setAsking(a))}>
                {a.suspended ? "Restore" : "Suspend"}
              </Button>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel className="p-4 sm:p-5">
        <h2 className="text-[15px] font-semibold">Stop one person signing in</h2>
        <form className="mt-3 flex flex-wrap items-end gap-2.5" onSubmit={(e) => e.preventDefault()}>
          <Field label="Their email address" className="min-w-60 flex-1">
            {(p) => <Input {...p} type="email" value={person} onChange={(e) => setPerson(e.target.value)} />}
          </Field>
          <Button variant="danger" disabled={busy || !person.trim()} onClick={() => void run(() => settle(() => setPersonSuspended(person, true)))}>
            Suspend
          </Button>
          <Button disabled={busy || !person.trim()} onClick={() => void run(() => settle(() => setPersonSuspended(person, false)))}>
            Restore
          </Button>
        </form>
      </Panel>
      <Panel className="overflow-hidden">
        <PanelHeader
          title="Emails that haven't gone"
          action={
            <Button size="sm" disabled={busy} onClick={() => void run(() => settle(() => retryEmails()))}>
              Try again
            </Button>
          }
        />
        <ul className="divide-y divide-line border-t border-line">
          {data.failures.map((f) => (
            <li key={f.id} className="flex flex-wrap justify-between gap-x-6 px-4 py-2.5 text-sm sm:px-5">
              <span>
                <span className="font-medium text-ink">{f.subject}</span> to {f.recipient}
                {f.lastError ? <span className="block text-[13px] text-danger">{f.lastError}</span> : null}
              </span>
              <span className="text-[13px] text-muted">
                {f.status === "not_configured" ? "Email not set up" : f.status === "queued" ? "Waiting" : `Failed, ${plural(f.attempts, "attempt")}`}, {formatDate(f.createdAt)}
              </span>
            </li>
          ))}
          {!data.failures.length ? <li className="px-5 py-4 text-sm text-muted">None.</li> : null}
        </ul>
      </Panel>
      <Panel className="overflow-hidden">
        <PanelHeader title="Security log" description="Sign-in and admin events that don't belong to one account" />
        <ul className="divide-y divide-line border-t border-line">
          {data.log.map((l) => (
            <li key={l.id} className="flex flex-wrap justify-between gap-x-6 px-4 py-2 text-[13px] sm:px-5">
              <span className="text-ink">
                {l.action}
                {l.detail ? `, ${l.detail}` : ""}
              </span>
              <span className="text-muted">
                {l.actor}, {formatDate(l.at)} at {formatTime(l.at)}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
      {asking ? (
        <Modal
          title={`Suspend ${asking.name}?`}
          size="sm"
          onClose={() => setAsking(undefined)}
          footer={
            <>
              <Button onClick={() => setAsking(undefined)}>Cancel</Button>
              <Button variant="danger" disabled={busy} onClick={() => void run(async () => (await settle(() => setSuspended(asking.id, true))) && setAsking(undefined))}>
                Suspend account
              </Button>
            </>
          }
        >
          <p className="text-sm">Nobody on the team, and none of its tenants or contractors, can open this account until you restore it. Nothing is deleted.</p>
        </Modal>
      ) : null}
    </div>
  );
}
