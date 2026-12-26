"use client";

import clsx from "clsx";
import { ArrowLeft, Camera, CheckCircle2, Droplets, Flame, Hammer, KeyRound, Home, Plug, Wind, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { EmptyState, Panel } from "@/components/ui/panel";
import { useActions } from "@/lib/demo-context";
import { analyseReport, makeTitle } from "@/lib/triage";
import type { Category, Photo } from "@/lib/types";
import { useTenantHome } from "./tenant-shell";

const KINDS: { category: Category; label: string; icon: LucideIcon }[] = [
  { category: "Plumbing", label: "Water or drains", icon: Droplets },
  { category: "Heating", label: "Heating or hot water", icon: Flame },
  { category: "Electrical", label: "Electrics", icon: Plug },
  { category: "Locks and security", label: "Doors or locks", icon: KeyRound },
  { category: "Damp and ventilation", label: "Damp or mould", icon: Wind },
  { category: "Roofing", label: "Roof or gutters", icon: Home },
  { category: "General repairs", label: "Something else", icon: Hammer },
];
const MAX_PHOTOS = 4;

export function ReportForm() {
  const home = useTenantHome();
  const actions = useActions();
  const [category, setCategory] = useState<Category>();
  const [description, setDescription] = useState("");
  const [access, setAccess] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [photoError, setPhotoError] = useState("");
  const [tried, setTried] = useState(false);
  const [doneId, setDoneId] = useState<string>();
  const file = useRef<HTMLInputElement>(null);

  // Free the previews if the tenant leaves without sending. Sent photos live on in the case.
  const unsent = useRef<Photo[]>([]);
  useEffect(() => {
    unsent.current = doneId ? [] : photos;
  });
  useEffect(() => () => unsent.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  if (!home) {
    return (
      <Panel>
        <EmptyState icon={Home} title="No tenants yet" body="Add a tenant to a property in the landlord view first." />
      </Panel>
    );
  }

  if (doneId) {
    return (
      <div className="pt-6 text-center">
        <CheckCircle2 className="mx-auto size-12 text-ok-mark" strokeWidth={1.5} aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold">Report sent</h1>
        <p className="mx-auto mt-2 max-w-sm text-[15px]">
          Your landlord can see it now. Your reference is <span className="font-semibold text-ink">{doneId}</span>.
        </p>
        <div className="mx-auto mt-6 flex max-w-xs flex-col gap-2.5">
          <ButtonLink href={`/tenant/reports/${doneId}`} variant="primary" size="lg">
            Track this report
          </ButtonLink>
          <ButtonLink href="/tenant" size="lg">
            Back to my home
          </ButtonLink>
        </div>
        <p className="mx-auto mt-8 max-w-sm border-t border-line pt-4 text-[13px] text-muted">
          Demo tip: the report is also in the{" "}
          <Link href={`/app/maintenance/${doneId}`} className="font-medium text-accent underline">
            landlord&apos;s maintenance list
          </Link>
          .
        </p>
      </div>
    );
  }

  const short = description.trim().length < 10;
  const note = analyseReport(description).emergencyNote;

  const addPhotos = (list: FileList | null) => {
    const files = [...(list ?? [])].filter((f) => /^image\/(?!svg)/.test(f.type));
    const room = MAX_PHOTOS - photos.length;
    setPhotoError((list?.length ?? 0) > files.length ? "Only photos can be added here." : files.length > room ? `You can add up to ${MAX_PHOTOS} photos.` : "");
    setPhotos([...photos, ...files.slice(0, room).map((f) => ({ id: crypto.randomUUID?.() ?? `${f.name}-${f.size}-${Date.now()}`, name: f.name, url: URL.createObjectURL(f) }))]);
  };

  return (
    <>
      <Link href="/tenant" className="mb-4 inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden />
        My home
      </Link>
      <h1 className="text-2xl font-semibold tracking-[-0.01em]">Report a problem</h1>
      <p className="mt-1 text-[15px]">Tell us what is wrong and we will let you know what happens next.</p>

      <form
        noValidate
        className="mt-6 space-y-7"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!category || short) {
            document.getElementById(category ? "report-details" : "report-kind")?.scrollIntoView({ block: "center" });
            return;
          }
          const text = description.trim();
          const triage = analyseReport(text);
          const id = actions.addCase({
            title: makeTitle(text),
            description: text,
            propertyId: home.id,
            category,
            priority: triage.priority,
            reportedBy: "tenant",
            access: access.trim() || undefined,
            photos,
          });
          setDoneId(id);
          window.scrollTo({ top: 0 });
        }}
      >
        <fieldset id="report-kind">
          <legend className="mb-2.5 text-base font-semibold text-ink">What is the problem with?</legend>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {KINDS.map(({ category: c, label, icon: Icon }) => (
              <label
                key={c}
                className={clsx(
                  "flex min-h-14 cursor-pointer items-center gap-2.5 rounded-lg border bg-surface px-3 py-2.5 text-[15px] leading-snug text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent",
                  category === c ? "border-accent bg-accent-tint ring-1 ring-accent" : "border-line-strong hover:border-navy-300",
                )}
              >
                <input type="radio" name="kind" className="sr-only" checked={category === c} onChange={() => setCategory(c)} />
                <Icon className={clsx("size-5 shrink-0", category === c ? "text-accent" : "text-muted")} strokeWidth={1.75} aria-hidden />
                {label}
              </label>
            ))}
          </div>
          {tried && !category ? <p className="mt-2 text-sm text-danger">Choose the closest match</p> : null}
        </fieldset>

        <div id="report-details">
          <Field label="What has happened?" hint="Say which room it is in and when it started." error={tried && short ? "Add a sentence or two so we know what to look for" : undefined}>
            {(p) => <Textarea {...p} className="min-h-32! text-base!" value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} />}
          </Field>
          {note ? <p className="mt-3 rounded-md bg-warn-tint px-3 py-2.5 text-sm text-warn">{note}</p> : null}
        </div>

        <div>
          <p className="mb-1.5 text-[13px] font-medium text-ink">
            Photos <span className="font-normal text-muted">(optional)</span>
          </p>
          <div className="flex flex-wrap gap-2.5">
            {photos.map((p) => (
              <div key={p.id} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
                <img src={p.url} alt={p.name} className="size-24 rounded-lg border border-line object-cover" />
                <button
                  type="button"
                  aria-label={`Remove ${p.name}`}
                  className="absolute -top-2 -right-2 flex size-8 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-raise"
                  onClick={() => {
                    URL.revokeObjectURL(p.url);
                    setPhotos(photos.filter((x) => x.id !== p.id));
                    setPhotoError("");
                  }}
                >
                  <X className="size-4" />
                </button>
              </div>
            ))}
            {photos.length < MAX_PHOTOS ? (
              <button type="button" onClick={() => file.current?.click()} className="flex size-24 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong bg-surface text-sm text-body hover:border-accent hover:text-accent">
                <Camera className="size-5" strokeWidth={1.75} aria-hidden />
                Add photo
              </button>
            ) : null}
          </div>
          <input
            ref={file}
            type="file"
            accept="image/*"
            multiple
            hidden
            aria-label="Add photos"
            onChange={(e) => {
              addPhotos(e.target.files);
              e.target.value = "";
            }}
          />
          <p role="alert" className="mt-1.5 text-sm text-danger empty:hidden">
            {photoError}
          </p>
        </div>

        <Field label="When can someone visit?" optional>
          {(p) => <Input {...p} className="h-12! text-base!" value={access} placeholder="Weekday mornings are best" onChange={(e) => setAccess(e.target.value)} />}
        </Field>

        <Button type="submit" variant="primary" size="lg" className="w-full">
          Send report
        </Button>
      </form>
    </>
  );
}
