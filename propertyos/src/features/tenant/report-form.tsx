"use client";

import clsx from "clsx";
import {
  ArrowLeft, Bath, BedDouble, Camera, CheckCircle2, CookingPot, DoorOpen, Droplets, Flame, Hammer, House, KeyRound, Phone, Plug, Sofa, Trees, Triangle, Wind, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Panel } from "@/components/ui/panel";
import { AvailabilityPicker, hasTimes, NO_TIMES } from "@/features/maintenance/availability-picker";
import { MAX_MB, PHOTO_TYPES, useUpload } from "@/lib/upload";
import { useBusy } from "@/lib/use-busy";
import { describeAvailability } from "@/lib/selectors";
import { analyseReport, makeTitle } from "@/lib/triage";
import type { Area, Availability, Category } from "@/lib/types";
import { useTenant } from "./tenant-context";

const KINDS: { value: Category; label: string; icon: LucideIcon }[] = [
  { value: "Plumbing", label: "Water or drains", icon: Droplets },
  { value: "Heating", label: "Heating or hot water", icon: Flame },
  { value: "Electrical", label: "Electrics", icon: Plug },
  { value: "Locks and security", label: "Doors or locks", icon: KeyRound },
  { value: "Damp and ventilation", label: "Damp or mould", icon: Wind },
  { value: "Roofing", label: "Roof or gutters", icon: Triangle },
  { value: "General repairs", label: "Something else", icon: Hammer },
];
const PLACES: { value: Area; label: string; icon: LucideIcon }[] = [
  { value: "Kitchen", label: "Kitchen", icon: CookingPot },
  { value: "Bathroom", label: "Bathroom", icon: Bath },
  { value: "Living room", label: "Living room", icon: Sofa },
  { value: "Bedroom", label: "Bedroom", icon: BedDouble },
  { value: "Hall and stairs", label: "Hall and stairs", icon: DoorOpen },
  { value: "Roof or loft", label: "Roof or loft", icon: Triangle },
  { value: "Outside", label: "Outside", icon: Trees },
  { value: "Whole home", label: "Whole home", icon: House },
];
const MAX_PHOTOS = 4;

/** A photo chosen on this phone. It is sent once the report itself has been saved. */
interface Shot {
  id: string;
  name: string;
  url: string;
  file: File;
}
const STEPS = ["The problem", "Where it is", "When we can visit", "Check and send"] as const;

function Tiles<T extends string>({ name, legend, value, options, onChange, error }: { name: string; legend: string; value?: T; options: { value: T; label: string; icon: LucideIcon }[]; onChange: (v: T) => void; error?: string }) {
  return (
    <fieldset>
      <legend className="mb-2.5 text-base font-semibold text-ink">{legend}</legend>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {options.map(({ value: v, label, icon: Icon }) => (
          <label
            key={v}
            className={clsx(
              "flex min-h-14 cursor-pointer items-center gap-2.5 rounded-lg border bg-surface px-3 py-2.5 text-[15px] leading-snug text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent",
              value === v ? "border-accent bg-accent-tint ring-1 ring-accent" : "border-line-strong hover:border-navy-300",
            )}
          >
            <input type="radio" name={name} className="sr-only" checked={value === v} onChange={() => onChange(v)} />
            <Icon className={clsx("size-5 shrink-0", value === v ? "text-accent" : "text-muted")} strokeWidth={1.75} aria-hidden />
            {label}
          </label>
        ))}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

export function ReportForm() {
  const { s, homeId, act } = useTenant();
  const upload = useUpload();
  const [busy, run] = useBusy();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [category, setCategory] = useState<Category>();
  const [description, setDescription] = useState("");
  const [pickedArea, setArea] = useState<Area>();
  const [photos, setPhotos] = useState<Shot[]>([]);
  const [times, setTimes] = useState<Availability>(NO_TIMES);
  const [tried, setTried] = useState(false);
  const [doneId, setDoneId] = useState<string>();
  const [missed, setMissed] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // Start each step at the top, and tell screen readers where they are.
  useEffect(() => {
    if (!moved.current) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, [step, doneId]);

  const text = description.trim();
  const triage = analyseReport(text);
  const area = pickedArea ?? triage.area;
  const short = text.length < 10;
  const kind = KINDS.find((k) => k.value === category)?.label;
  const availability = hasTimes(times) || times.note ? times : undefined;

  const goTo = (to: number) => {
    moved.current = true;
    setTried(false);
    setStep(to);
  };
  const next = () => {
    if ((step === 0 && (!category || short)) || (step === 1 && !area)) return setTried(true);
    if (step < 3) return goTo(step + 1);
    void run(async () => {
      const result = await act("report", { title: makeTitle(text), description: text, category: category!, area: area!, priority: triage.priority, availability });
      if (!result) return;
      const made = result.data as { id: string; key: string };
      let lost = 0;
      for (const p of photos) if (!(await upload(p.file, { purpose: "tenant_photo", home: homeId, case: made.key }))) lost++;
      setMissed(lost);
      moved.current = true;
      setDoneId(made.id);
      router.refresh();
    });
  };

  if (doneId) {
    return (
      <div className="pt-4">
        <div className="text-center">
          <CheckCircle2 className="mx-auto size-12 text-ok-mark" strokeWidth={1.5} aria-hidden />
          <h1 ref={heading} tabIndex={-1} className="mt-4 text-2xl font-semibold outline-none">
            Report sent
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-[15px]">
            Your landlord can see it now. Your reference is <span className="font-semibold text-ink">{doneId}</span>.
          </p>
        </div>
        {missed ? <p className="mt-4 rounded-lg bg-warn-tint px-4 py-3 text-[15px] text-ink">{missed === 1 ? "One photo" : `${missed} photos`} could not be sent. Your report has arrived without {missed === 1 ? "it" : "them"}.</p> : null}
        {triage.emergencyNote ? <Emergency text={triage.emergencyNote} /> : null}
        <Panel className="mt-6 p-4 sm:p-5">
          <h2 className="text-base font-semibold">What happens next</h2>
          <ol className="mt-3 space-y-3 text-[15px]">
            {["Your landlord reads your report.", "They choose a contractor and agree a time with you.", "You can follow every step here, and send a message at any point."].map((t, i) => (
              <li key={t} className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-sunken text-[13px] font-semibold text-ink">{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>
        </Panel>
        <div className="mt-5 flex flex-col gap-2.5">
          <ButtonLink href={`/tenant/reports/${doneId}`} variant="primary" size="lg">
            Track this report
          </ButtonLink>
          <ButtonLink href="/tenant" size="lg">
            Back to my home
          </ButtonLink>
        </div>
      </div>
    );
  }

  const back = "mb-4 inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted hover:text-ink";
  return (
    <>
      {step === 0 ? (
        <Link href="/tenant" className={back}>
          <ArrowLeft className="size-4" aria-hidden />
          My home
        </Link>
      ) : (
        <button type="button" className={back} onClick={() => goTo(step - 1)}>
          <ArrowLeft className="size-4" aria-hidden />
          Back
        </button>
      )}
      <p className="text-sm text-muted">
        Report a problem, step {step + 1} of {STEPS.length}
      </p>
      <h1 ref={heading} tabIndex={-1} className="mt-0.5 text-2xl font-semibold tracking-[-0.01em] outline-none">
        {STEPS[step]}
      </h1>
      <div className="mt-3 flex gap-1" aria-hidden>
        {STEPS.map((x, i) => (
          <span key={x} className={clsx("h-1.5 flex-1 rounded-full", i <= step ? "bg-accent" : "bg-line-strong")} />
        ))}
      </div>

      <form
        noValidate
        className="mt-6 pb-24 sm:pb-0"
        onSubmit={(e) => {
          e.preventDefault();
          next();
        }}
      >
        {step === 0 ? (
          <div className="space-y-6">
            <Tiles name="kind" legend="What is it about?" value={category} options={KINDS} onChange={setCategory} error={tried && !category ? "Choose the closest match" : undefined} />
            <Field label="What has happened?" hint="One or two sentences is enough." error={tried && short ? "Add a sentence or two so we know what to look for" : undefined}>
              {(p) => <Textarea {...p} className="min-h-28! text-base!" value={description} maxLength={1000} placeholder="The kitchen tap has been dripping since Monday" onChange={(e) => setDescription(e.target.value)} />}
            </Field>
            {triage.emergencyNote ? <Emergency text={triage.emergencyNote} /> : null}
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-7">
            <Tiles name="area" legend="Which part of your home?" value={area} options={PLACES} onChange={setArea} error={tried && !area ? "Choose the closest match" : undefined} />
            {!pickedArea && triage.area ? <p className="-mt-4 text-sm text-muted">We picked this from your description. Change it if it is wrong.</p> : null}
            <Photos photos={photos} onChange={setPhotos} />
          </div>
        ) : null}

        {step === 2 ? (
          <>
            <p className="mb-4 text-[15px]">Pick every time that could work. Your landlord will confirm one with you.</p>
            <AvailabilityPicker now={s.now} value={times} onChange={setTimes} />
          </>
        ) : null}

        {step === 3 ? (
          <Panel>
            <dl className="divide-y divide-line">
              <Answer label="Problem" onEdit={() => goTo(0)}>
                <span className="font-medium">{kind}</span>
                <span className="mt-0.5 block whitespace-pre-line">{text}</span>
              </Answer>
              <Answer label="Where" onEdit={() => goTo(1)}>
                {area}
                {photos.length ? (
                  <span className="mt-2 flex flex-wrap gap-2">
                    {photos.map((p) => (
                      // eslint-disable-next-line @next/next/no-img-element -- local object URL
                      <img key={p.id} src={p.url} alt={p.name} className="size-16 rounded-md border border-line object-cover" />
                    ))}
                  </span>
                ) : (
                  <span className="block text-muted">No photos</span>
                )}
              </Answer>
              <Answer label="Visit times" onEdit={() => goTo(2)}>
                {availability ? describeAvailability(availability) : "To be agreed"}
              </Answer>
            </dl>
          </Panel>
        ) : null}

        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface px-4 py-3 sm:static sm:mt-7 sm:border-0 sm:bg-transparent sm:p-0">
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
            {busy ? "Sending" : step === 3 ? "Send report" : step === 2 && !hasTimes(times) ? "Skip for now" : "Continue"}
          </Button>
        </div>
      </form>
    </>
  );
}

const Emergency = ({ text }: { text: string }) => (
  <p role="alert" className="mt-4 flex gap-2.5 rounded-lg bg-warn-tint px-4 py-3 text-[15px] text-warn">
    <Phone className="mt-0.5 size-5 shrink-0" aria-hidden />
    {text}
  </p>
);

const Answer = ({ label, onEdit, children }: { label: string; onEdit: () => void; children: ReactNode }) => (
  <div className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5">
    <div className="min-w-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-[15px] break-words text-ink">{children}</dd>
    </div>
    <button type="button" onClick={onEdit} aria-label={`Change ${label.toLowerCase()}`} className="-my-2 -mr-2 min-h-11 shrink-0 rounded-md px-2 text-[15px] font-medium text-accent hover:underline">
      Change
    </button>
  </div>
);

function Photos({ photos, onChange }: { photos: Shot[]; onChange: Dispatch<SetStateAction<Shot[]>> }) {
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const add = (list: File[]) => {
    const files = list.filter((f) => /^image\/(?!svg)/.test(f.type) && f.size <= MAX_MB * 1024 * 1024);
    const room = MAX_PHOTOS - photos.length;
    setError(list.length > files.length ? `Only photos up to ${MAX_MB} MB can be added here.` : files.length > room ? `You can add up to ${MAX_PHOTOS} photos.` : "");
    const added = files.slice(0, room).map((file, i) => ({ id: `${Date.now()}-${i}-${file.name}`, name: file.name, url: URL.createObjectURL(file), file }));
    onChange((now) => [...now, ...added].slice(0, MAX_PHOTOS));
  };
  return (
    <div>
      <h2 className="text-base font-semibold">
        Photos <span className="text-sm font-normal text-muted">(optional)</span>
      </h2>
      <p className="mt-0.5 mb-3 text-sm text-muted">A photo helps us send the right person first time.</p>
      <div className="flex flex-wrap gap-2.5">
        {photos.map((p) => (
          <div key={p.id} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element -- a photo held in the browser */}
            <img src={p.url} alt={p.name} className="size-24 rounded-lg border border-line object-cover" />
            <button
              type="button"
              aria-label={`Remove ${p.name}`}
              className="absolute -top-2 -right-2 flex size-8 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-raise"
              onClick={() => {
                URL.revokeObjectURL(p.url);
                onChange(photos.filter((x) => x.id !== p.id));
                setError("");
              }}
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS ? (
          <button
            type="button"
            onClick={() => file.current?.click()}
            className={clsx("flex h-24 items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong bg-surface text-[15px] text-body hover:border-accent hover:text-accent", photos.length ? "w-24 flex-col text-sm" : "w-full")}
          >
            <Camera className="size-5" strokeWidth={1.75} aria-hidden />
            Add photo
          </button>
        ) : null}
      </div>
      <input
        ref={file}
        type="file"
        accept={PHOTO_TYPES}
        multiple
        hidden
        aria-label="Add photos"
        onChange={(e) => {
          // Read the list before clearing the input, which empties it.
          const chosen = [...(e.target.files ?? [])];
          e.target.value = "";
          add(chosen);
        }}
      />
      <p role="alert" className="mt-1.5 text-sm text-danger empty:hidden">
        {error}
      </p>
    </div>
  );
}
