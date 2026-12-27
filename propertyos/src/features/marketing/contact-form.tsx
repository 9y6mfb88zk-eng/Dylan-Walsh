"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Problem } from "@/features/auth/card";
import { useBusy } from "@/lib/use-busy";
import { sendMessage } from "@/server/account-actions";

const TOPICS = [
  ["sales", "A question before I sign up"],
  ["support", "Help with my account"],
  ["privacy", "My personal data"],
  ["security", "A security problem"],
] as const;

export function ContactForm({ topic = "sales" }: { topic?: string }) {
  const [busy, run] = useBusy();
  const [f, setF] = useState({ name: "", email: "", topic: TOPICS.some(([t]) => t === topic) ? topic : "sales", message: "", website: "" });
  const [problem, setProblem] = useState<string>();
  const [sent, setSent] = useState(false);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  if (sent) {
    return (
      <p role="status" className="rounded-lg bg-ok-tint px-5 py-4 text-[15px] text-ok">
        Your message has been saved for our team. Any reply will go to {f.email.trim()}.
      </p>
    );
  }
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          setProblem(undefined);
          const x = await sendMessage(f).catch(() => undefined);
          if (x?.ok) setSent(true);
          else setProblem(x?.message ?? "We couldn't reach the server. Check your connection and try again.");
        });
      }}
    >
      <Field label="Your name">{(p) => <Input {...p} required maxLength={100} autoComplete="name" value={f.name} onChange={(e) => set({ name: e.target.value })} />}</Field>
      <Field label="Email address">{(p) => <Input {...p} required type="email" autoComplete="email" value={f.email} onChange={(e) => set({ email: e.target.value })} />}</Field>
      <Field label="What is it about?">
        {(p) => (
          <Select {...p} value={f.topic} onChange={(e) => set({ topic: e.target.value })}>
            {TOPICS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Message">{(p) => <Textarea {...p} required maxLength={4000} className="min-h-36!" value={f.message} onChange={(e) => set({ message: e.target.value })} />}</Field>
      {/* Left empty by people, filled in by automated senders. */}
      <div aria-hidden className="absolute -left-[9999px]">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set({ website: e.target.value })} />
        </label>
      </div>
      <Problem>{problem}</Problem>
      <Button type="submit" variant="primary" size="lg" disabled={busy}>
        Send message
      </Button>
    </form>
  );
}
