"use client";

import { Check, Copy, Plus } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { Badge } from "@/components/ui/status";
import { useActions } from "@/lib/workspace";
import { draftReply, type TriageResult } from "@/lib/triage";
import { Section, TriageDetails } from "./triage-details";

/** Follow-up questions with tick boxes. The draft reply contains the ticked ones. */
export function Questions({ questions, chosen, onChange }: { questions: string[]; chosen: string[]; onChange: (list: string[]) => void }) {
  return (
    <ul className="mt-1.5">
      {questions.map((q) => (
        <li key={q}>
          <label className="flex min-h-9 cursor-pointer items-start gap-2.5 py-1.5 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-accent" checked={chosen.includes(q)} onChange={(e) => onChange(questions.filter((x) => (x === q ? e.target.checked : chosen.includes(x))))} />
            {q}
          </label>
        </li>
      ))}
    </ul>
  );
}

export function AnalysisResult({
  text,
  answers,
  result,
  onCreate,
  onAnswer,
}: {
  text: string;
  answers: string[];
  result: TriageResult;
  onCreate: () => void;
  onAnswer: (answer: string) => void;
}) {
  const actions = useActions();
  const answerId = useId();
  const [copied, setCopied] = useState(false);
  const [answer, setAnswer] = useState("");
  const [chosen, setChosen] = useState(() => result.questions.slice(0, 3));
  const reply = draftReply(result, chosen.filter((q) => result.questions.includes(q)));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reply);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      actions.toast("Copying is blocked in this browser. Select the text instead.");
    }
  };
  return (
    <article aria-label="Analysis" className="enter-rise overflow-hidden rounded-lg border border-line">
      <div className="border-b border-line bg-canvas px-4 py-3 text-sm text-ink">
        <p>&ldquo;{text}&rdquo;</p>
        {answers.map((a, i) => (
          <p key={i} className="mt-1.5 border-l-2 border-accent-soft pl-2.5">
            <span className="text-muted">Tenant&apos;s answer:</span> {a}
          </p>
        ))}
        <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <Badge>For you to check</Badge> {result.match} match with the keyword rules
        </p>
      </div>
      <TriageDetails result={result}>
        {result.questions.length ? (
          <Section title={result.emergency ? "Questions for your call" : "Follow-up questions"}>
            {result.emergency ? (
              <ul className="mt-1.5 list-disc space-y-1 pl-4.5 marker:text-navy-300">
                {result.questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            ) : (
              <>
                <p className="mt-0.5 text-[13px] text-muted">Tick the ones to include in the reply.</p>
                <Questions questions={result.questions} chosen={chosen} onChange={setChosen} />
              </>
            )}
          </Section>
        ) : null}
        <Section title="Draft reply">
          <p className="mt-1.5 rounded-md bg-canvas px-3 py-2.5 leading-relaxed whitespace-pre-line text-ink">{reply}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="primary" onClick={onCreate}>
              <Plus className="size-4" aria-hidden />
              Create case
            </Button>
            <Button onClick={copy}>
              {copied ? <Check className="size-4 text-ok-mark" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied ? "Copied" : "Copy reply"}
            </Button>
          </div>
        </Section>
        <form
          className="border-t border-line pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!answer.trim()) return;
            onAnswer(answer.trim());
            setAnswer("");
          }}
        >
          <label htmlFor={answerId} className="text-sm font-semibold text-ink">
            Add the tenant&apos;s answer
          </label>
          <p className="mt-0.5 text-[13px] text-muted">The analysis updates with the new detail. For example: &ldquo;It started this morning and is getting worse. I&apos;m home any time.&rdquo;</p>
          <Textarea id={answerId} className="mt-2 min-h-18!" value={answer} maxLength={400} onChange={(e) => setAnswer(e.target.value)} />
          <Button type="submit" size="sm" className="mt-2" disabled={!answer.trim()}>
            Update analysis
          </Button>
        </form>
      </TriageDetails>
    </article>
  );
}
