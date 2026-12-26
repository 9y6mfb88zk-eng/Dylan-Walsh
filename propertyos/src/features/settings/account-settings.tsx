"use client";

import { Download, X } from "lucide-react";
import { useState } from "react";
import { Button, buttonClass, IconButton } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { planOf } from "@/config/plans";
import { Setting } from "@/features/account/profile";
import { fileSize, formatDate, formatShort, formatTime } from "@/lib/format";
import { isVatNumber } from "@/lib/invoice-math";
import { MEMBER_ROLES, type MemberRole } from "@/lib/types";
import { useBusy } from "@/lib/use-busy";
import { useActions, useWorkspace } from "@/lib/workspace";
import type { Settings } from "@/server/settings";

export function AccountDetails({ settings }: { settings: Settings }) {
  const actions = useActions();
  const [busy, run] = useBusy();
  const o = settings.org;
  const [f, setF] = useState({ name: o.name, billingName: o.billingName, address: o.address, email: o.email, phone: o.phone, vatNumber: o.vatNumber });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const badVat = Boolean(f.vatNumber.trim()) && !isVatNumber(f.vatNumber);
  return (
    <Setting title="Account details" body="The name, email and phone are shown to your tenants. The rest is printed as the customer on invoices.">
      <form
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (f.name.trim() && !badVat) void run(() => actions.saveAccount(f));
        }}
      >
        <Field label="Account name" className="sm:col-span-2" error={f.name.trim() ? undefined : "Enter a name"}>
          {(p) => <Input {...p} value={f.name} maxLength={100} onChange={(e) => set({ name: e.target.value })} />}
        </Field>
        <Field label="Contact email" optional>
          {(p) => <Input {...p} type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} />}
        </Field>
        <Field label="Contact phone" optional>
          {(p) => <Input {...p} type="tel" value={f.phone} onChange={(e) => set({ phone: e.target.value })} />}
        </Field>
        <Field label="Name on invoices" optional className="sm:col-span-2" hint="Your own name or your company's, as suppliers should write it.">
          {(p) => <Input {...p} value={f.billingName} maxLength={120} onChange={(e) => set({ billingName: e.target.value })} />}
        </Field>
        <Field label="Address on invoices" optional className="sm:col-span-2">
          {(p) => <Textarea {...p} className="min-h-20!" value={f.address} maxLength={300} onChange={(e) => set({ address: e.target.value })} />}
        </Field>
        <Field label="Your VAT number" optional error={badVat ? "Enter a VAT number, like GB 123 4567 89" : undefined}>
          {(p) => <Input {...p} value={f.vatNumber} maxLength={20} onChange={(e) => set({ vatNumber: e.target.value })} />}
        </Field>
        <div className="sm:col-span-2">
          <Button type="submit" variant="primary" disabled={busy}>
            Save account details
          </Button>
        </div>
      </form>
    </Setting>
  );
}

const ROLE: Record<MemberRole, { label: string; can: string }> = {
  owner: { label: "Owner", can: "Everything, including the plan, team and closing the account" },
  manager: { label: "Manager", can: "Properties, tenants and contractors, and approving quotations and invoices" },
  coordinator: { label: "Coordinator", can: "Day-to-day repairs, visits, messages and documents. No approving or paying" },
  viewer: { label: "Viewer", can: "Look, but not change anything" },
};

export function Team({ settings }: { settings: Settings }) {
  const s = useWorkspace();
  const actions = useActions();
  const [busy, run] = useBusy();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("coordinator");
  const plan = planOf(settings.billing.plan);
  const full = settings.people.length + settings.pending.length >= plan.members;
  return (
    <>
      <Setting title="Your team" body={`${settings.people.length} of ${plan.members} on the ${plan.name} plan.`}>
        <ul className="divide-y divide-line">
          {settings.people.map((p) => {
            const me = p.id === s.me.id;
            return (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0">
                <span className="min-w-0 text-sm">
                  <span className="block font-medium text-ink">
                    {p.name}
                    {me ? " (you)" : ""}
                  </span>
                  <span className="block truncate text-[13px] text-muted">{p.email}</span>
                  <span className="block text-[13px] text-muted">{p.twoFactor ? "Two-step sign-in is on" : "No two-step sign-in"}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <Select aria-label={`Role for ${p.name}`} className="w-auto!" value={p.role} disabled={busy || me} onChange={(e) => void run(() => actions.setMemberRole(p.id, e.target.value as MemberRole))}>
                    {MEMBER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE[r].label}
                      </option>
                    ))}
                  </Select>
                  {me ? null : (
                    <IconButton label={`Remove ${p.name}`} disabled={busy} onClick={() => void run(() => actions.removeMember(p.id))}>
                      <X className="size-4" />
                    </IconButton>
                  )}
                </span>
              </li>
            );
          })}
          {settings.pending.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="min-w-0 text-sm">
                <span className="block truncate font-medium text-ink">{p.email}</span>
                <span className="block text-[13px] text-muted">
                  Invited as {ROLE[p.role].label.toLowerCase()}, until {formatShort(p.expiresAt)}
                </span>
              </span>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => actions.revokeInvite(p.id))}>
                Cancel invitation
              </Button>
            </li>
          ))}
        </ul>
      </Setting>
      <Setting title="Invite someone" body="They get a link that works once, for the address you type here.">
        {full ? (
          <p className="text-sm">
            Your plan covers {plan.members === 1 ? "one person" : `${plan.members} people`}. Move to a larger plan to add more.
          </p>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const x = await actions.inviteMember(email, role);
                if (x?.ok) setEmail("");
              });
            }}
          >
            <Field label="Email address">{(p) => <Input {...p} type="email" required value={email} autoComplete="off" onChange={(e) => setEmail(e.target.value)} />}</Field>
            <Field label="Role" hint={ROLE[role].can}>
              {(p) => (
                <Select {...p} value={role} onChange={(e) => setRole(e.target.value as MemberRole)}>
                  {MEMBER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE[r].label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Button type="submit" variant="primary" disabled={busy || !email.trim()}>
              Send invitation
            </Button>
          </form>
        )}
      </Setting>
    </>
  );
}

export function ExportAccount({ settings }: { settings: Settings }) {
  return (
    <Setting title="Download everything" body={`Your account holds ${fileSize(settings.usage.bytes / 1024)} of files.`}>
      <p className="mb-3 text-sm">A ZIP file with spreadsheets of your properties, repairs and invoices, a complete copy of the records, and your documents and photos.</p>
      <a href="/api/export" download className={buttonClass()}>
        <Download className="size-4" aria-hidden />
        Download account data
      </a>
    </Setting>
  );
}

const months = (n: number) => (n % 12 ? `${n} months` : n === 12 ? "1 year" : `${n / 12} years`);

export function Retention({ settings }: { settings: Settings }) {
  const actions = useActions();
  const [busy, run] = useBusy();
  const [tenants, setTenants] = useState(String(settings.org.keepFormerTenants ?? ""));
  const [photos, setPhotos] = useState(String(settings.org.keepCasePhotos ?? ""));
  const value = (t: string) => (t ? Number(t) : null);
  return (
    <Setting title="How long to keep things" body="Data protection law asks you not to keep personal details longer than you need them.">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => actions.saveRetention({ keepFormerTenants: value(tenants) as 6 | 12 | 24 | 72 | null, keepCasePhotos: value(photos) as 12 | 24 | 72 | null }));
        }}
      >
        <Field label="Contact details of former tenants" hint="Counted from the day they moved out. After that their name, email and phone are removed. Past repairs stay.">
          {(p) => (
            <Select {...p} value={tenants} onChange={(e) => setTenants(e.target.value)}>
              <option value="">Keep until I delete them</option>
              {[6, 12, 24, 72].map((m) => (
                <option key={m} value={m}>
                  {months(m)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Photos on finished repairs" hint="Counted from the day the repair was completed. The photos are then deleted for good.">
          {(p) => (
            <Select {...p} value={photos} onChange={(e) => setPhotos(e.target.value)}>
              <option value="">Keep until I delete them</option>
              {[12, 24, 72].map((m) => (
                <option key={m} value={m}>
                  {months(m)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Button type="submit" variant="primary" disabled={busy}>
          Save
        </Button>
      </form>
    </Setting>
  );
}

const ACTION: Record<string, string> = {
  "account.opened": "Opened the account", "account.updated": "Changed the account details", "retention.updated": "Changed how long data is kept", "sample.added": "Added sample data", "sample.removed": "Removed sample data",
  "property.added": "Added a property", "property.updated": "Changed a property", "property.deleted": "Deleted a property", "tenant.added": "Added a tenant", "tenant.updated": "Changed a tenant's details", "tenant.moved_out": "Moved a tenant out",
  "invoice.approved": "Approved an invoice", "invoice.rejected": "Rejected an invoice", "invoice.recorded": "Recorded an invoice", "invoice.submitted": "Sent an invoice", "payment.recorded": "Recorded a payment", "payment.removed": "Removed a payment",
  "member.role": "Changed someone's role", "member.removed": "Removed someone from the team", "member.left": "Left the team", "export.account": "Downloaded all account data", "billing.checkout": "Opened the payment page", "billing.portal": "Opened the billing page",
};
const describe = (action: string) => ACTION[action] ?? action.replace(/[._]/g, " ").replace(/^./, (c) => c.toUpperCase());

export function ActivityLog({ settings }: { settings: Settings }) {
  const [all, setAll] = useState(false);
  const rows = all ? settings.log : settings.log.slice(0, 8);
  return (
    <Panel className="overflow-hidden">
      <PanelHeader title="Recent activity" description="Important changes, and who made them. Entries can't be edited." />
      <ul className="divide-y divide-line border-t border-line">
        {rows.map((l) => (
          <li key={l.id} className="flex flex-wrap justify-between gap-x-6 gap-y-0.5 px-4 py-2.5 text-sm sm:px-6">
            <span className="min-w-0">
              <span className="font-medium text-ink">{describe(l.action)}</span>
              {l.entity ? <span className="text-body"> {l.entity}</span> : null}
              {l.detail ? <span className="block text-[13px] text-muted">{l.detail}</span> : null}
            </span>
            <span className="text-[13px] text-muted">
              {l.actor}, {formatDate(l.at)} at {formatTime(l.at)}
            </span>
          </li>
        ))}
        {!rows.length ? <li className="px-6 py-6 text-sm text-muted">Nothing yet.</li> : null}
      </ul>
      {settings.log.length > 8 ? (
        <div className="border-t border-line px-4 py-2 sm:px-6">
          <Button size="sm" variant="ghost" className="-ml-3" onClick={() => setAll(!all)}>
            {all ? "Show fewer" : "Show more"}
          </Button>
        </div>
      ) : null}
    </Panel>
  );
}

