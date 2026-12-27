"use client";

import { Download, Pencil, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { Button, IconButton, buttonClass } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { DocumentBadge } from "@/components/ui/status";
import { useUpload } from "@/lib/upload";
import { useBusy } from "@/lib/use-busy";
import { useActions, useCan, useWorkspace } from "@/lib/workspace";
import { daysBetween, fileSize, formatDate, isoDate, plural } from "@/lib/format";
import { documentStatus, fullAddress, propertyOf, shiftMonths } from "@/lib/selectors";
import { DOCUMENT_CATEGORIES, type DocumentCategory, type PropertyDocument } from "@/lib/types";

export function UploadModal({ file, remaining = 0, propertyId: fixed, category: fixedCategory, usualMonths, onNext }: { file: File; remaining?: number; propertyId?: string; category?: DocumentCategory; usualMonths?: number; onNext: () => void }) {
  const s = useWorkspace();
  const actions = useActions();
  const formId = useId();
  const [name, setName] = useState(file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
  const [propertyId, setPropertyId] = useState(fixed ?? "");
  const [category, setCategory] = useState<DocumentCategory | "">(fixedCategory ?? "");
  const [expires, setExpires] = useState(usualMonths ? shiftMonths(isoDate(s.now), usualMonths) : "");
  const [share, setShare] = useState({ tenant: false, contractors: false });
  const [tried, setTried] = useState(false);
  const [busy, run] = useBusy();
  const upload = useUpload();
  const bad = !name.trim() || !propertyId || !category;
  return (
    <Modal
      title="Add document"
      description={`${file.name}, ${fileSize(file.size / 1024)}${remaining ? `. ${remaining} more to add` : ""}`}
      size="sm"
      onClose={onNext}
      footer={
        <>
          <Button onClick={onNext}>{remaining ? "Skip" : "Cancel"}</Button>
          <Button type="submit" form={formId} variant="primary" disabled={busy}>
            {busy ? "Adding" : "Add document"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (bad) return;
          void run(async () => {
            const result = await upload(file, { purpose: "document", org: s.account.id, property: propertyId, name: name.trim(), category, expiresAt: expires, sharedWithTenant: String(share.tenant), sharedWithContractors: String(share.contractors) });
            if (!result) return;
            if (result.patch) actions.apply(result.patch);
            if (result.message) actions.toast(result.message);
            onNext();
          });
        }}
      >
        <Field label="Document name" error={tried && !name.trim() ? "Enter a name" : undefined}>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Property" error={tried && !propertyId ? "Choose a property" : undefined}>
          {(p) => (
            <Select {...p} value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
              <option value="">Choose a property</option>
              {s.properties.map((x) => (
                <option key={x.id} value={x.id}>
                  {fullAddress(x)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Category" error={tried && !category ? "Choose a category" : undefined}>
          {(p) => (
            <Select {...p} value={category} onChange={(e) => setCategory(e.target.value as DocumentCategory)}>
              <option value="">Choose a category</option>
              {DOCUMENT_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Expiry date" optional hint={usualMonths ? "Check this against the date on the record." : "Leave blank if the document does not expire."}>
          {(p) => <Input {...p} type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />}
        </Field>
        <Sharing value={share} onChange={setShare} />
      </form>
    </Modal>
  );
}

export function DocumentModal({ doc, onClose }: { doc: PropertyDocument; onClose: () => void }) {
  const s = useWorkspace();
  const actions = useActions();
  const canWork = useCan("work");
  const [editing, setEditing] = useState(false);
  const status = documentStatus(doc, s.now, s.documents);
  const left = doc.expiresAt ? daysBetween(s.now, doc.expiresAt) : 0;
  const rows = [
    ["Property", fullAddress(propertyOf(s, doc.propertyId))],
    ["Category", doc.category],
    ["Uploaded", formatDate(doc.uploadedAt)],
    ["Expires", doc.expiresAt ? `${formatDate(doc.expiresAt)} (${left < 0 ? `${plural(-left, "day")} ago` : left === 0 ? "today" : `in ${plural(left, "day")}`})` : "Does not expire"],
    ...(doc.url ? [["Size", fileSize(doc.sizeKb)]] : []),
    ["Who can see it", ["Your team", doc.sharedWithTenant && "the tenant", doc.sharedWithContractors && "contractors working there"].filter(Boolean).join(", ")],
  ];
  if (editing) return <EditModal doc={doc} onClose={() => setEditing(false)} />;
  return (
    <Modal
      title={doc.name}
      size="sm"
      onClose={onClose}
      footer={
        <>
          {canWork ? (
            <>
              <IconButton label="Delete document" className="mr-auto text-danger! hover:bg-danger-tint!" onClick={() => void actions.removeDocument(doc.id).then((x) => x?.ok && onClose())}>
                <Trash2 className="size-4.5" strokeWidth={1.75} />
              </IconButton>
              <Button onClick={() => setEditing(true)}>
                <Pencil className="size-4" aria-hidden />
                Edit
              </Button>
            </>
          ) : null}
          {doc.url ? (
            <a href={doc.url} download className={buttonClass("primary")}>
              <Download className="size-4" aria-hidden />
              Download
            </a>
          ) : (
            <Button onClick={onClose}>Close</Button>
          )}
        </>
      }
    >
      {doc.url && doc.mime?.startsWith("image/") ? (
        // eslint-disable-next-line @next/next/no-img-element -- private files are served by our own route
        <img src={doc.url} alt={doc.name} className="mb-4 max-h-56 w-full rounded-md border border-line bg-canvas object-contain" />
      ) : null}
      <DocumentBadge status={status} />
      <dl className="mt-3 space-y-2.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right text-ink">{v}</dd>
          </div>
        ))}
      </dl>
{!doc.url ? <p className="mt-4 rounded-md bg-canvas px-3 py-2.5 text-[13px]">This is a sample record, so there is no file behind it.</p> : null}
    </Modal>
  );
}

function Sharing({ value, onChange }: { value: { tenant: boolean; contractors: boolean }; onChange: (v: { tenant: boolean; contractors: boolean }) => void }) {
  const row = "flex min-h-8 items-center gap-2.5 text-sm text-ink";
  return (
    <fieldset>
      <legend className="mb-1 text-[13px] font-medium text-ink">Who else can see it</legend>
      <label className={row}>
        <input type="checkbox" className="size-4 accent-accent" checked={value.tenant} onChange={(e) => onChange({ ...value, tenant: e.target.checked })} />
        Tenants at this property
      </label>
      <label className={row}>
        <input type="checkbox" className="size-4 accent-accent" checked={value.contractors} onChange={(e) => onChange({ ...value, contractors: e.target.checked })} />
        Contractors with a job at this property
      </label>
    </fieldset>
  );
}

function EditModal({ doc, onClose }: { doc: PropertyDocument; onClose: () => void }) {
  const actions = useActions();
  const formId = useId();
  const [busy, run] = useBusy();
  const [name, setName] = useState(doc.name);
  const [category, setCategory] = useState(doc.category);
  const [expires, setExpires] = useState(doc.expiresAt ? isoDate(doc.expiresAt) : "");
  const [share, setShare] = useState({ tenant: doc.sharedWithTenant, contractors: doc.sharedWithContractors });
  return (
    <Modal
      title="Edit document"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={formId} variant="primary" disabled={busy || !name.trim()}>
            Save changes
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const result = await actions.editDocument(doc.id, { name: name.trim(), category, expiresAt: expires || undefined, sharedWithTenant: share.tenant, sharedWithContractors: share.contractors });
            if (result?.ok) onClose();
          });
        }}
      >
        <Field label="Document name" error={name.trim() ? undefined : "Enter a name"}>
          {(p) => <Input {...p} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Category">
          {(p) => (
            <Select {...p} value={category} onChange={(e) => setCategory(e.target.value as DocumentCategory)}>
              {DOCUMENT_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Expiry date" optional>
          {(p) => <Input {...p} type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />}
        </Field>
        <Sharing value={share} onChange={setShare} />
      </form>
    </Modal>
  );
}
