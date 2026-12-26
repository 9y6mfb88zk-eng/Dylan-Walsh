"use client";

import { ExternalLink, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { Button, IconButton, buttonClass } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { DocumentBadge } from "@/components/ui/status";
import { useActions, useDemo } from "@/lib/demo-context";
import { daysBetween, fileSize, formatDate, fromDateInput, isoDate, plural } from "@/lib/format";
import { documentStatus, fullAddress, propertyOf, shiftMonths } from "@/lib/selectors";
import { DOCUMENT_CATEGORIES, type DocumentCategory, type PropertyDocument } from "@/lib/types";

export function UploadModal({ file, remaining = 0, propertyId: fixed, category: fixedCategory, usualMonths, onNext }: { file: File; remaining?: number; propertyId?: string; category?: DocumentCategory; usualMonths?: number; onNext: () => void }) {
  const s = useDemo();
  const actions = useActions();
  const formId = useId();
  const [name, setName] = useState(file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
  const [propertyId, setPropertyId] = useState(fixed ?? "");
  const [category, setCategory] = useState<DocumentCategory | "">(fixedCategory ?? "");
  const [expires, setExpires] = useState(usualMonths ? shiftMonths(isoDate(s.now), usualMonths) : "");
  const [tried, setTried] = useState(false);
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
          <Button type="submit" form={formId} variant="primary">
            Add document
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
          actions.addDocument({
            name: name.trim(),
            propertyId,
            category: category as DocumentCategory,
            expiresAt: expires ? fromDateInput(expires) : undefined,
            sizeKb: file.size / 1024,
            url: URL.createObjectURL(file),
            mime: file.type,
          });
          onNext();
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
      </form>
    </Modal>
  );
}

export function DocumentModal({ doc, onClose }: { doc: PropertyDocument; onClose: () => void }) {
  const s = useDemo();
  const actions = useActions();
  const status = documentStatus(doc, s.now, s.documents);
  const left = doc.expiresAt ? daysBetween(s.now, doc.expiresAt) : 0;
  const rows = [
    ["Property", fullAddress(propertyOf(s, doc.propertyId))],
    ["Category", doc.category],
    ["Uploaded", formatDate(doc.uploadedAt)],
    ["Expires", doc.expiresAt ? `${formatDate(doc.expiresAt)} (${left < 0 ? `${plural(-left, "day")} ago` : left === 0 ? "today" : `in ${plural(left, "day")}`})` : "Does not expire"],
    ["Size", fileSize(doc.sizeKb)],
  ];
  return (
    <Modal
      title={doc.name}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <IconButton
            label="Remove document"
            className="mr-auto text-danger! hover:bg-danger-tint!"
            onClick={() => {
              actions.removeDocument(doc.id);
              onClose();
            }}
          >
            <Trash2 className="size-4.5" strokeWidth={1.75} />
          </IconButton>
          {doc.url ? (
            <a href={doc.url} target="_blank" rel="noreferrer" className={buttonClass("primary")}>
              <ExternalLink className="size-4" aria-hidden />
              Open file
            </a>
          ) : (
            <Button onClick={onClose}>Close</Button>
          )}
        </>
      }
    >
      {doc.url && doc.mime?.startsWith("image/") ? (
        // eslint-disable-next-line @next/next/no-img-element -- local object URL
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
      {!doc.url ? <p className="mt-4 rounded-md bg-canvas px-3 py-2.5 text-[13px]">There is no file to open. Sample records do not have one, and files you add can only be opened until you refresh the page.</p> : null}
    </Modal>
  );
}
