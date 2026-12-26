"use client";

import { Check, Copy, Phone, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { PriorityLabel } from "@/components/ui/status";
import { useActions } from "@/lib/demo-context";
import type { TriageResult } from "@/lib/triage";

const Cell = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="px-4 py-3">
    <dt className="text-[13px] text-muted">{label}</dt>
    <dd className="mt-0.5 text-sm font-semibold text-ink">{children}</dd>
  </div>
);

export function AnalysisResult({ text, result, onCreate }: { text: string; result: TriageResult; onCreate: () => void }) {
  const actions = useActions();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(result.tenantReply);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      actions.toast("Copying is blocked in this browser. Select the text instead.");
    }
  };
  return (
    <article className="enter-rise overflow-hidden rounded-lg border border-line">
      <p className="border-b border-line bg-canvas px-4 py-3 text-sm text-ink">&ldquo;{text}&rdquo;</p>
      <dl className="grid gap-px bg-line sm:grid-cols-3 [&>*]:bg-surface">
        <Cell label="Urgency">
          <PriorityLabel priority={result.priority} />
        </Cell>
        <Cell label="Category">{result.category}</Cell>
        <Cell label="Suggested trade">{result.trade}</Cell>
      </dl>
      <div className="space-y-4 border-t border-line px-4 py-4 text-sm">
        {result.emergencyNote ? (
          <p className="flex gap-2.5 rounded-md bg-warn-tint px-3 py-2.5 text-warn">
            <Phone className="mt-0.5 size-4 shrink-0" aria-hidden />
            {result.emergencyNote}
          </p>
        ) : null}
        <div>
          <h3 className="font-semibold">Summary</h3>
          <p className="mt-1 max-w-[68ch] leading-relaxed">{result.summary}</p>
          <p className="mt-1 max-w-[68ch] text-[13px] text-muted">Urgency: {result.priorityReason}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="font-semibold">Suggested next steps</h3>
            <ol className="mt-1 list-decimal space-y-1 pl-4.5 marker:text-muted">
              {result.nextSteps.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ol>
          </div>
          <div>
            <h3 className="font-semibold">Questions for the tenant</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4.5 marker:text-navy-300">
              {result.questions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </div>
        </div>
        <div>
          <h3 className="font-semibold">Draft reply</h3>
          <p className="mt-1.5 rounded-md bg-canvas px-3 py-2.5 leading-relaxed text-ink">{result.tenantReply}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={onCreate}>
            <Plus className="size-4" aria-hidden />
            Create case
          </Button>
          <Button onClick={copy}>
            {copied ? <Check className="size-4 text-ok-mark" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {copied ? "Copied" : "Copy reply"}
          </Button>
        </div>
      </div>
    </article>
  );
}
