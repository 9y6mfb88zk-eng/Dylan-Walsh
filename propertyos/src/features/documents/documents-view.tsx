"use client";

import clsx from "clsx";
import { FileText, FileX2, UploadCloud } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FilterSelect, SearchInput } from "@/components/ui/form";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { DocumentBadge } from "@/components/ui/status";
import { Table, Tbody, Td, Th } from "@/components/ui/table";
import { useDemo } from "@/lib/demo-context";
import { fileSize, formatDate, plural } from "@/lib/format";
import { documentStatus, fullAddress, propertyOf } from "@/lib/selectors";
import { DOCUMENT_CATEGORIES } from "@/lib/types";
import { DocumentModal, UploadModal } from "./document-modals";

const STATUSES = ["Current", "Expiring soon", "Expired", "No expiry"] as const;
const MAX_MB = 20;

export function DocumentsView() {
  const params = useSearchParams();
  return <Documents key={params.toString()} params={params} />;
}

function Documents({ params }: { params: URLSearchParams }) {
  const s = useDemo();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [propertyId, setPropertyId] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [viewing, setViewing] = useState<string>();

  const all = s.documents.map((d) => ({ d, status: documentStatus(d, s.now) }));
  const attention = all.filter((x) => x.status === "Expired" || x.status === "Expiring soon").length;
  const rows = all
    .filter(({ d, status: st }) => {
      if (category && d.category !== category) return false;
      if (status && st !== status) return false;
      if (propertyId && d.propertyId !== propertyId) return false;
      const text = `${d.name} ${d.category} ${fullAddress(propertyOf(s, d.propertyId))}`.toLowerCase();
      return query.toLowerCase().split(/\s+/).every((w) => text.includes(w));
    })
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.d.uploadedAt.localeCompare(a.d.uploadedAt));
  const clear = () => {
    setQuery("");
    setCategory("");
    setStatus("");
    setPropertyId("");
  };
  const doc = s.documents.find((d) => d.id === viewing);

  return (
    <>
      <PageHeader title="Documents" description={attention ? `${plural(attention, "document")} expired or expiring within 60 days.` : "No documents are close to expiry."} />
      <DropZone onFiles={setFiles} />
      <div className="mt-5 mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Search documents" className="w-full sm:w-64" />
        <FilterSelect label="Category" all="Any category" value={category} options={DOCUMENT_CATEGORIES} onChange={setCategory} className="grow basis-[45%] sm:grow-0 sm:basis-auto" />
        <FilterSelect label="Status" all="Any status" value={status} options={STATUSES} onChange={setStatus} className="grow basis-[45%] sm:grow-0 sm:basis-auto" />
        <FilterSelect label="Property" all="Any property" value={propertyId} options={s.properties.map((p) => ({ value: p.id, label: p.address }))} onChange={setPropertyId} className="grow basis-[45%] sm:grow-0 sm:basis-auto" />
        {query || category || status || propertyId ? (
          <Button variant="ghost" onClick={clear}>
            Clear
          </Button>
        ) : null}
      </div>
      <Panel className="overflow-hidden">
        {rows.length ? (
          <Table label="Documents" className="[&_th]:border-t-0">
            <thead className="hidden md:table-header-group">
              <tr>
                <Th>Document</Th>
                <Th>Property</Th>
                <Th className="hidden lg:table-cell">Category</Th>
                <Th className="hidden lg:table-cell">Uploaded</Th>
                <Th>Expires</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <Tbody>
              {rows.map(({ d, status: st }) => {
                const p = propertyOf(s, d.propertyId);
                return (
                  <tr key={d.id} className="cursor-pointer hover:bg-canvas" onClick={() => setViewing(d.id)}>
                    <Td>
                      <div className="flex items-start gap-3">
                        <FileText className="mt-0.5 size-4.5 shrink-0 text-navy-300" strokeWidth={1.5} aria-hidden />
                        <div className="min-w-0">
                          <button
                            type="button"
                            className="text-left font-medium text-ink hover:text-accent hover:underline"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewing(d.id);
                            }}
                          >
                            {d.name}
                          </button>
                          <p className="text-[13px] text-muted">
                            <span className="md:hidden">{p?.address}</span>
                            <span className="hidden md:inline">{fileSize(d.sizeKb)}</span>
                          </p>
                          {d.expiresAt ? <p className="text-[13px] text-muted md:hidden">Expires {formatDate(d.expiresAt)}</p> : null}
                        </div>
                      </div>
                    </Td>
                    <Td className="hidden md:table-cell">
                      <span className="text-ink">{p?.address}</span>
                      <span className="block text-[13px] text-muted">{p?.city}</span>
                    </Td>
                    <Td className="hidden lg:table-cell">{d.category}</Td>
                    <Td className="hidden whitespace-nowrap lg:table-cell">{formatDate(d.uploadedAt)}</Td>
                    <Td className="hidden whitespace-nowrap md:table-cell">{d.expiresAt ? formatDate(d.expiresAt) : <span className="text-muted">Does not expire</span>}</Td>
                    <Td className="text-right md:text-left">
                      <DocumentBadge status={st} />
                    </Td>
                  </tr>
                );
              })}
            </Tbody>
          </Table>
        ) : (
          <EmptyState icon={FileX2} title="No documents match" body="Try another category, or clear the filters to see everything." action={<Button onClick={clear}>Clear filters</Button>} />
        )}
      </Panel>
      {files.length ? <UploadModal key={`${files[0].name}-${files.length}`} file={files[0]} remaining={files.length - 1} onNext={() => setFiles(files.slice(1))} /> : null}
      {doc ? <DocumentModal doc={doc} onClose={() => setViewing(undefined)} /> : null}
    </>
  );
}

const STATUS_ORDER = { Expired: 0, "Expiring soon": 1, Current: 2, "No expiry": 2 };

function DropZone({ onFiles }: { onFiles: (files: File[]) => void }) {
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const take = (list: FileList | null) => {
    const files = [...(list ?? [])];
    const good = files.filter((f) => f.size <= MAX_MB * 1024 * 1024 && (/^image\/(?!svg)/.test(f.type) || /\.(pdf|docx?)$/i.test(f.name)));
    setError(good.length < files.length ? `Some files were skipped. Use a PDF, Word document or image up to ${MAX_MB} MB.` : "");
    if (good.length) onFiles(good);
  };
  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files);
        }}
        className={clsx(
          "flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-dashed px-4 py-4 transition-colors duration-100 sm:px-5",
          over ? "border-accent bg-accent-tint" : "border-line-strong bg-surface",
        )}
      >
        <UploadCloud className="size-6 shrink-0 text-accent" strokeWidth={1.5} aria-hidden />
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-sm font-medium text-ink">Drop files here to add them</p>
          <p className="text-[13px] text-muted">PDF, Word or image, up to {MAX_MB} MB. Demo files stay in this browser tab and are not uploaded anywhere.</p>
        </div>
        <Button variant="primary" onClick={() => input.current?.click()}>
          Choose files
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          aria-label="Choose documents to add"
          accept=".pdf,.doc,.docx,image/*"
          onChange={(e) => {
            take(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      <p role="alert" className="mt-1.5 text-[13px] text-danger empty:hidden">
        {error}
      </p>
    </div>
  );
}
