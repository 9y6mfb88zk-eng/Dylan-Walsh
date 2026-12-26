"use client";

import { Camera, Pencil, UserMinus, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { Badge } from "@/components/ui/status";
import { formatDate, money, plural } from "@/lib/format";
import type { Property, Tenant } from "@/lib/types";
import { PHOTO_TYPES, useUpload } from "@/lib/upload";
import { useBusy } from "@/lib/use-busy";
import { useActions, useCan, useWorkspace } from "@/lib/workspace";

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4">
    <dt className="shrink-0 text-muted">{label}</dt>
    <dd className="min-w-0 text-right break-words text-ink">{children}</dd>
  </div>
);

const ACCESS = { none: "No portal access", invited: "Invitation sent", active: "Uses the portal" } as const;

/** Who lives here, and whether they can report problems themselves. */
export function Tenants({ p }: { p: Property }) {
  const s = useWorkspace();
  const actions = useActions();
  const canManage = useCan("manage");
  const [form, setForm] = useState<{ tenant?: Tenant }>();
  const [busy, run] = useBusy();
  const reports = s.cases.filter((c) => c.propertyId === p.id && c.reportedBy === "tenant").length;
  return (
    <Panel>
      <PanelHeader
        title={p.tenants.length > 1 ? "Tenants" : "Tenant"}
        action={
          canManage && p.tenancy !== "Vacant" ? (
            <Button size="sm" onClick={() => setForm({})}>
              <UserPlus className="size-4" aria-hidden />
              Add
            </Button>
          ) : null
        }
      />
      <div className="px-4 pb-4 sm:px-5">
        {p.tenants.length ? (
          <>
            <ul className="space-y-4">
              {p.tenants.map((t) => (
                <li key={t.id}>
                  <div className="flex items-start gap-3">
                    <Avatar name={t.name} />
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-medium text-ink">{t.name}</p>
                      <p className="truncate text-muted">{t.email ?? "No email added"}</p>
                      <p className="text-muted">{t.phone ?? "No phone added"}</p>
                    </div>
                    {canManage ? (
                      <span className="-mt-1 -mr-2 flex">
                        <IconButton label={`Edit ${t.name}`} onClick={() => setForm({ tenant: t })}>
                          <Pencil className="size-4" strokeWidth={1.75} />
                        </IconButton>
                        <IconButton label={`Remove ${t.name}`} onClick={() => void actions.moveOutTenant(t.id)}>
                          <UserMinus className="size-4" strokeWidth={1.75} />
                        </IconButton>
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 pl-12">
                    <Badge tone={t.access === "active" ? "ok" : t.access === "invited" ? "accent" : "neutral"}>{ACCESS[t.access]}</Badge>
                    {canManage && t.access !== "active" && !p.sample ? (
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => (t.email ? void run(() => actions.inviteTenant(t.id)) : setForm({ tenant: t }))}>
                        {t.email ? (t.access === "invited" ? "Send a new invitation" : "Invite to the portal") : "Add an email to invite them"}
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
              {p.occupants ? <Line label="People living here">{p.occupants}</Line> : null}
              {p.tenancyStart ? <Line label="Tenancy started">{formatDate(p.tenancyStart)}</Line> : null}
              {p.tenancyEnd ? <Line label="Moving out">{formatDate(p.tenancyEnd)}</Line> : null}
              {p.deposit ? <Line label="Deposit held">{money(p.deposit)}</Line> : null}
              <Line label="Problems reported">{reports}</Line>
            </dl>
          </>
        ) : (
          <p className="text-sm text-muted">{p.tenancy === "Vacant" ? "This property is vacant. Edit the property to mark it as let and add a tenant." : "No tenant added yet."}</p>
        )}
      </div>
      {form ? <TenantForm p={p} tenant={form.tenant} onClose={() => setForm(undefined)} /> : null}
    </Panel>
  );
}

function TenantForm({ p, tenant, onClose }: { p: Property; tenant?: Tenant; onClose: () => void }) {
  const actions = useActions();
  const id = useId();
  const [busy, run] = useBusy();
  const [tried, setTried] = useState(false);
  const [f, setF] = useState({ name: tenant?.name ?? "", email: tenant?.email ?? "", phone: tenant?.phone ?? "" });
  const badEmail = Boolean(f.email.trim()) && !/^\S+@\S+\.\S+$/.test(f.email.trim());
  return (
    <Modal
      title={tenant ? "Edit tenant" : "Add a tenant"}
      description={p.address}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={id} variant="primary" disabled={busy}>
            {tenant ? "Save changes" : "Add tenant"}
          </Button>
        </>
      }
    >
      <form
        id={id}
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!f.name.trim() || badEmail) return;
          void run(async () => {
            const result = await actions.saveTenant(p.id, f, tenant?.id);
            if (result?.ok) onClose();
          });
        }}
      >
        <Field label="Name" error={tried && !f.name.trim() ? "Enter the tenant's name" : undefined}>
          {(x) => <Input {...x} value={f.name} maxLength={100} autoComplete="off" onChange={(e) => setF({ ...f, name: e.target.value })} />}
        </Field>
        <Field label="Email" optional error={tried && badEmail ? "Enter a full email address" : undefined} hint={tenant?.access === "active" ? "Changing this does not change the address they sign in with." : "Needed to invite them to report problems online."}>
          {(x) => <Input {...x} type="email" value={f.email} autoComplete="off" onChange={(e) => setF({ ...f, email: e.target.value })} />}
        </Field>
        <Field label="Phone" optional>
          {(x) => <Input {...x} type="tel" value={f.phone} autoComplete="off" onChange={(e) => setF({ ...f, phone: e.target.value })} />}
        </Field>
      </form>
    </Modal>
  );
}

export function PropertyPhotos({ p }: { p: Property }) {
  const s = useWorkspace();
  const actions = useActions();
  const canWork = useCan("work");
  const upload = useUpload();
  const [busy, run] = useBusy();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<string>();
  const photo = p.photos.find((x) => x.id === open);
  return (
    <Panel>
      <PanelHeader
        title="Photos"
        description={p.photos.length ? "The first one is used across the app" : undefined}
        action={
          canWork ? (
            <Button size="sm" disabled={busy} onClick={() => input.current?.click()}>
              <Camera className="size-4" aria-hidden />
              {busy ? "Adding" : "Add"}
            </Button>
          ) : null
        }
      />
      <div className="px-4 pb-4 sm:px-5">
        {p.photos.length ? (
          <ul className="grid grid-cols-3 gap-2">
            {p.photos.map((x) => (
              <li key={x.id}>
                <button type="button" onClick={() => setOpen(x.id)} className="block w-full overflow-hidden rounded-md border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private files are served by our own route */}
                  <img src={x.url} alt={`${p.address}: ${x.name}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Add a photo of the outside, the meters or the stopcock. Only your team can see them.</p>
        )}
      </div>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept={PHOTO_TYPES}
        aria-label="Add photos of this property"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          void run(async () => {
            for (const file of files) {
              const result = await upload(file, { purpose: "property_photo", org: s.account.id, property: p.id });
              if (!result) break;
              if (result.patch) actions.apply(result.patch);
            }
          });
        }}
      />
      {photo ? (
        <Modal title="Photo" description={photo.name} size="lg" onClose={() => setOpen(undefined)} footer={canWork ? <Button variant="danger" onClick={() => void actions.removePhoto(photo.id).then((x) => x?.ok && setOpen(undefined))}>Delete photo</Button> : null}>
          {/* eslint-disable-next-line @next/next/no-img-element -- private files are served by our own route */}
          <img src={photo.url} alt={`Larger view of ${photo.name}`} className="mx-auto max-h-[70dvh] rounded-md" />
        </Modal>
      ) : null}
    </Panel>
  );
}

/** Deleting a property removes its whole history, so the address has to be typed. */
export function DeleteProperty({ p }: { p: Property }) {
  const s = useWorkspace();
  const actions = useActions();
  const router = useRouter();
  const canManage = useCan("manage");
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, run] = useBusy();
  if (!canManage) return null;
  const cases = s.cases.filter((c) => c.propertyId === p.id).length;
  const invoices = [...s.invoices, ...s.rejectedInvoices].filter((i) => i.propertyId === p.id).length;
  const documents = s.documents.filter((d) => d.propertyId === p.id).length;
  const same = typed.trim().toLowerCase() === p.address.toLowerCase();
  return (
    <>
      <Button variant="danger" className="w-full" onClick={() => setOpen(true)}>
        Delete property
      </Button>
      {open ? (
        <Modal
          title={`Delete ${p.address}?`}
          size="sm"
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button onClick={() => setOpen(false)}>Keep it</Button>
              <Button
                variant="danger"
                disabled={!same || busy}
                onClick={() =>
                  void run(async () => {
                    const result = await actions.deleteProperty(p.id, typed);
                    if (result?.ok) router.push("/app/properties");
                  })
                }
              >
                Delete for good
              </Button>
            </>
          }
        >
          <div className="space-y-4 text-sm">
            <p>
              This also deletes {plural(cases, "case")}, {plural(invoices, "invoice")}, {plural(documents, "document")} and every photo. It can&apos;t be undone. You may need these records for tax, so export anything you want to keep first.
            </p>
            <Field label={`Type ${p.address} to confirm`}>{(x) => <Input {...x} value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />}</Field>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
