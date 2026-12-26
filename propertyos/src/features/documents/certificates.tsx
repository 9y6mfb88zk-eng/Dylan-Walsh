"use client";

import clsx from "clsx";
import { CircleAlert, CircleCheck, CircleDashed, CircleMinus, Clock, FileText, Upload, Wrench } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { PropertyPicture } from "@/components/brand/property-picture";
import { Button, ButtonLink } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Panel, PanelHeader, Stat, StatStrip } from "@/components/ui/panel";
import { allCertificates, certificate, CERTIFICATES, certificatesFor, type Certificate, type CertificateState } from "@/lib/certificates";
import { suggestContractor } from "@/lib/contractors";
import { DOCUMENT_TYPES } from "@/lib/upload";
import { useActions, useCan, useWorkspace } from "@/lib/workspace";
import { formatDate, plural } from "@/lib/format";
import type { DocumentCategory, Property } from "@/lib/types";
import { DocumentModal, UploadModal } from "./document-modals";

const LOOK: Record<CertificateState, { icon: typeof Clock; mark: string; cell: string }> = {
  Current: { icon: CircleCheck, mark: "text-ok-mark", cell: "" },
  "Expiring soon": { icon: Clock, mark: "text-warn-mark", cell: "bg-warn-tint" },
  Expired: { icon: CircleAlert, mark: "text-danger-mark", cell: "bg-danger-tint" },
  "No record": { icon: CircleDashed, mark: "text-muted", cell: "" },
  "Not needed": { icon: CircleMinus, mark: "text-navy-300", cell: "" },
};

const when = (c: Certificate) => {
  if (c.state === "No record" || c.state === "Not needed") return undefined;
  if (c.left! < 0) return `${plural(-c.left!, "day")} ago`;
  return c.left === 0 ? "today" : c.left! <= 60 ? `in ${plural(c.left!, "day")}` : formatDate(c.document!.expiresAt!);
};
const TITLE: Record<CertificateState, string> = { Current: "In date", "Expiring soon": "Expires", Expired: "Expired", "No record": "No record", "Not needed": "Not needed" };

function Cell({ c, showLabel, onOpen }: { c: Certificate; showLabel?: boolean; onOpen: () => void }) {
  const { icon: Icon, mark, cell } = LOOK[c.state];
  const date = when(c);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${c.type.label}, ${c.property.address}: ${TITLE[c.state].toLowerCase()}${date ? ` ${c.state === "Current" ? "until " : ""}${date}` : ""}${c.renewal ? ", renewal under way" : ""}`}
      className={clsx("flex h-full min-h-15 w-full items-start gap-2 px-3 py-2.5 text-left hover:bg-sunken focus-visible:-outline-offset-2", cell)}
    >
      <Icon className={clsx("mt-0.5 size-4 shrink-0", mark)} aria-hidden />
      <span className="min-w-0 text-[13px] leading-snug">
        {showLabel ? <span className="block font-medium text-ink">{c.type.label}</span> : null}
        <span className={clsx("block", c.state === "Not needed" || c.state === "No record" ? "text-muted" : showLabel ? "" : "font-medium text-ink")}>{TITLE[c.state]}</span>
        {date ? <span className="block text-body">{date}</span> : null}
        {c.renewal ? <span className="mt-0.5 block font-medium text-accent">Renewal under way</span> : null}
      </span>
    </button>
  );
}

/** Which homes have which records in date. */
export function CertificateBoard({ focus }: { focus?: string }) {
  const s = useWorkspace();
  const [open, setOpen] = useState<{ property: Property; kind: DocumentCategory }>();
  const all = allCertificates(s);
  const count = (state: CertificateState) => all.filter((c) => c.state === state).length;
  const needed = all.length - count("Not needed");
  return (
    <div className="space-y-5">
      <StatStrip className="grid-cols-2 lg:grid-cols-4">
        <Stat label="In date" value={`${count("Current") + count("Expiring soon")} of ${needed}`} detail="Records you need to hold" />
        <Stat label="Expired" value={count("Expired")} detail={count("Expired") ? "Renew these first" : "None"} />
        <Stat label="Expiring soon" value={count("Expiring soon")} detail="Within 60 days" />
        <Stat label="No record" value={count("No record")} detail="Not on file" />
      </StatStrip>
      <Panel className="overflow-hidden">
        <PanelHeader title="Certificates by property" description="Select one to renew it, add a new record or mark it as not needed" />
        <table className="hidden w-full table-fixed border-t border-line text-left md:table">
          <thead>
            <tr className="border-b border-line bg-canvas text-xs font-medium text-muted">
              <th scope="col" className="w-[28%] px-5 py-2.5 font-medium">
                Property
              </th>
              {CERTIFICATES.map((t) => (
                <th key={t.kind} scope="col" className="border-l border-line px-3 py-2.5 font-medium">
                  {t.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {s.properties.map((p) => (
              <tr key={p.id} className={clsx("h-px", focus === p.id && "bg-accent-tint")}>
                <th scope="row" className="px-5 py-2.5 font-normal">
                  <Link href={`/app/properties/${p.id}?tab=documents`} className="block truncate text-sm font-medium text-ink hover:text-accent hover:underline">
                    {p.address}
                  </Link>
                  <span className="text-[13px] text-muted">{p.city}</span>
                </th>
                {certificatesFor(s, p).map((c) => (
                  <td key={c.type.kind} className="h-px border-l border-line p-0">
                    <Cell c={c} onOpen={() => setOpen({ property: p, kind: c.type.kind })} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="divide-y divide-line border-t border-line md:hidden">
          {[...s.properties].sort((a, b) => Number(b.id === focus) - Number(a.id === focus)).map((p) => (
            <li key={p.id}>
              <div className={clsx("flex items-center gap-3 px-4 pt-3.5 pb-3", focus === p.id && "bg-accent-tint")}>
                <PropertyPicture property={p} className="h-9 w-13 shrink-0 rounded-sm" />
                <Link href={`/app/properties/${p.id}?tab=documents`} className="min-w-0 truncate text-sm font-medium text-ink">
                  {p.address}
                  <span className="block text-[13px] font-normal text-muted">{p.city}</span>
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-px border-t border-line bg-line [&>*]:bg-surface">
                {certificatesFor(s, p).map((c) => (
                  <div key={c.type.kind}>
                    <Cell c={c} showLabel onOpen={() => setOpen({ property: p, kind: c.type.kind })} />
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <p className="border-t border-line px-4 py-3 text-[13px] text-muted sm:px-5">This tracks the dates on your records. What each property needs depends on the property and tenancy, so check the current rules.</p>
      </Panel>
      {open ? <CertificateModal property={open.property} kind={open.kind} onClose={() => setOpen(undefined)} /> : null}
    </div>
  );
}

function CertificateModal({ property, kind, onClose }: { property: Property; kind: DocumentCategory; onClose: () => void }) {
  const s = useWorkspace();
  const actions = useActions();
  const canWork = useCan("work");
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [viewing, setViewing] = useState(false);
  const c = certificate(s, s.properties.find((p) => p.id === property.id) ?? property, CERTIFICATES.find((t) => t.kind === kind)!);
  const due = c.state !== "Not needed" && !c.renewal && c.state !== "Current";
  const suggestion = c.type.work && due ? suggestContractor(s, { category: c.type.work, propertyId: property.id }) : undefined;
  const off = c.state === "Not needed";

  if (file) return <UploadModal file={file} propertyId={property.id} category={kind} usualMonths={c.type.usualMonths} onNext={onClose} />;
  if (viewing && c.document) return <DocumentModal doc={c.document} onClose={onClose} />;
  return (
    <Modal title={c.type.label} description={`${property.address}, ${property.city}`} size="sm" onClose={onClose}>
      <p className="text-[15px] font-medium text-ink">
        {off ? "You marked this as not needed" : c.document ? `${c.state === "Expired" ? "Expired" : "Expires"} ${formatDate(c.document.expiresAt!)}` : "There is no record on file"}
      </p>
      {c.document && !off ? <p className="mt-0.5 text-[13px] text-muted">{c.left! < 0 ? `${plural(-c.left!, "day")} ago` : c.left === 0 ? "That is today" : `${plural(c.left!, "day")} from now`}</p> : null}
      <div className="mt-5 space-y-2.5">
        {c.renewal ? (
          <ButtonLink href={`/app/maintenance/${c.renewal.id}`} variant="primary" className="w-full">
            <Wrench className="size-4" aria-hidden />
            Open the renewal case
          </ButtonLink>
        ) : null}
        {suggestion && canWork ? (
          <div className="rounded-lg bg-canvas px-3.5 py-3">
            <p className="text-[13px]">{suggestion.reason}</p>
            <Button
              variant="primary"
              className="mt-2.5 w-full"
              onClick={() => void actions.renewCertificate(property.id, kind, suggestion.contractor.id).then((x) => x?.ok && onClose())}
            >
              <Wrench className="size-4" aria-hidden />
              Ask {suggestion.contractor.company}
            </Button>
          </div>
        ) : null}
        {!off && canWork ? (
          <Button className="w-full" onClick={() => input.current?.click()}>
            <Upload className="size-4" aria-hidden />
            Add a new record
          </Button>
        ) : null}
        {c.document ? (
          <Button className="w-full" onClick={() => setViewing(true)}>
            <FileText className="size-4" aria-hidden />
            View the current record
          </Button>
        ) : null}
        <Button
          variant="ghost"
          className="w-full"
          disabled={!canWork}
          onClick={() => void actions.toggleCertificate(property.id, kind).then((x) => x?.ok && onClose())}
        >
          {off ? "This property does need it" : "Not needed for this property"}
        </Button>
      </div>
      <input ref={input} type="file" hidden aria-label={`Choose a ${c.type.noun}`} accept={DOCUMENT_TYPES} onChange={(e) => setFile(e.target.files?.[0])} />
    </Modal>
  );
}
