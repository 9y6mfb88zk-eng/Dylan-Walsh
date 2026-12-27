"use client";

import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { PhotoPicker } from "@/components/ui/photo-picker";
import { useUpload } from "@/lib/upload";
import { useBusy } from "@/lib/use-busy";
import { useActions, useWorkspace } from "@/lib/workspace";
import type { Result } from "@/server/mutate";
import { fullAddress } from "@/lib/selectors";
import { analyseReport } from "@/lib/triage";
import { AREAS, CATEGORIES, PRIORITIES, type Area, type Category, type Priority } from "@/lib/types";

export interface CaseDraft {
  title?: string;
  description?: string;
  propertyId?: string;
  category?: Category;
  priority?: Priority;
  area?: Area;
  /** The property intelligence finding this case will look into. */
  fromFinding?: string;
}

export function CaseFormModal({ draft, onClose }: { draft?: CaseDraft; onClose: () => void }) {
  const { properties, account } = useWorkspace();
  const [busy, run] = useBusy();
  const upload = useUpload();
  const [photos, setPhotos] = useState<File[]>([]);
  const actions = useActions();
  const router = useRouter();
  const formId = useId();
  const [form, setForm] = useState({
    title: draft?.title ?? "",
    description: draft?.description ?? "",
    propertyId: draft?.propertyId ?? "",
    category: draft?.category ?? ("" as Category | ""),
    priority: draft?.priority ?? ("Medium" as Priority),
    area: draft?.area ?? ("" as Area | ""),
    estimate: "",
  });
  const [tried, setTried] = useState(false);
  const [suggested, setSuggested] = useState<string>();
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const errors = {
    title: form.title.trim() ? undefined : "Enter a short title",
    propertyId: form.propertyId ? undefined : "Choose a property",
    category: form.category ? undefined : "Choose a category",
    area: form.area ? undefined : "Choose an area",
    estimate: form.estimate && !(Number(form.estimate) >= 0) ? "Enter an amount in pounds" : undefined,
  };
  const show = <K extends keyof typeof errors>(k: K) => (tried ? errors[k] : undefined);

  const suggest = () => {
    const r = analyseReport(`${form.title}. ${form.description}`);
    if (!r.recognised) {
      setSuggested("There is not enough detail to suggest a category. Add more to the description and try again.");
      return;
    }
    set({ category: r.category, priority: r.priority, area: r.area ?? form.area, title: form.title.trim() || makeShort(form.description) });
    setSuggested(`Suggested ${r.category.toLowerCase()}, ${r.priority.toLowerCase()} priority. ${r.priorityReason}`);
  };

  return (
    <Modal
      title="New maintenance case"
      description="Log a problem you have found, or one a tenant has reported to you."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={formId} variant="primary" disabled={busy}>
            Create case
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (Object.values(errors).some(Boolean)) return;
          void run(async () => {
            const result = await actions.addCase({
            title: form.title.trim(),
            description: form.description.trim() || "No description added.",
            propertyId: form.propertyId,
            category: form.category as Category,
            priority: form.priority,
            area: form.area as Area,
            fromFinding: draft?.fromFinding,
            estimate: form.estimate ? Number(form.estimate) : undefined,
            });
            if (!result?.ok) return;
            for (const photo of photos) {
              const added = await upload(photo, { purpose: "case_photo", org: account.id, case: caseKey(result) });
              if (added?.patch) actions.apply(added.patch);
            }
            onClose();
            router.push(`/app/maintenance/${result.data}`);
          });
        }}
      >
        <Field label="Property" error={show("propertyId")} className="sm:col-span-2">
          {(p) => (
            <Select {...p} value={form.propertyId} onChange={(e) => set({ propertyId: e.target.value })}>
              <option value="">Choose a property</option>
              {properties.map((x) => (
                <option key={x.id} value={x.id}>
                  {fullAddress(x)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Title" error={show("title")} className="sm:col-span-2">
          {(p) => <Input {...p} value={form.title} maxLength={80} placeholder="Leaking radiator in hallway" onChange={(e) => set({ title: e.target.value })} />}
        </Field>
        <Field label="Description" optional className="sm:col-span-2">
          {(p) => <Textarea {...p} value={form.description} placeholder="What has happened, where, and since when?" onChange={(e) => set({ description: e.target.value })} />}
        </Field>
        <div className="flex flex-col items-start gap-2 sm:col-span-2">
          <Button size="sm" onClick={suggest} disabled={!form.title.trim() && !form.description.trim()}>
            <Sparkles className="size-4 text-accent" aria-hidden />
            Suggest category, area and priority
          </Button>
          <p role="status" className="text-[13px] text-muted">
            {suggested}
          </p>
        </div>
        <Field label="Category" error={show("category")}>
          {(p) => (
            <Select {...p} value={form.category} onChange={(e) => set({ category: e.target.value as Category })}>
              <option value="">Choose a category</option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Area" error={show("area")}>
          {(p) => (
            <Select {...p} value={form.area} onChange={(e) => set({ area: e.target.value as Area })}>
              <option value="">Choose an area</option>
              {AREAS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Priority">
          {(p) => (
            <Select {...p} value={form.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>
              {PRIORITIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Estimated cost (£)" optional error={show("estimate")}>
          {(p) => <Input {...p} inputMode="decimal" value={form.estimate} placeholder="150" onChange={(e) => set({ estimate: e.target.value })} />}
        </Field>
        <PhotoPicker files={photos} onChange={setPhotos} className="sm:col-span-2" />
      </form>
    </Modal>
  );
}

function makeShort(text: string) {
  return text.trim().split(/[.!?\n]/)[0].slice(0, 60);
}

/** The new case comes back with the result, so its key is known before the page has caught up. */
const caseKey = (r: Extract<Result, { ok: true }>) => r.patch?.cases?.[0]?.key ?? "";
