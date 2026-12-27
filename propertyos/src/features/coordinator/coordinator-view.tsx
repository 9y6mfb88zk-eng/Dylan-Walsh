"use client";

import { ArrowRight, FlaskConical, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BarList } from "@/components/charts/charts";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { PageHeader, Panel, PanelHeader, Stat, StatStrip } from "@/components/ui/panel";
import { PriorityIcon, PriorityLabel } from "@/components/ui/status";
import { Table, Tbody, Td, Th } from "@/components/ui/table";
import { CaseFormModal, type CaseDraft } from "@/features/maintenance/case-form";
import { useActions, useWorkspace } from "@/lib/workspace";
import { plural } from "@/lib/format";
import { tasks } from "@/lib/tasks";
import { byNewest, openCases, propertyOf } from "@/lib/selectors";
import { analyseReport, type TriageResult } from "@/lib/triage";
import { CATEGORIES } from "@/lib/types";
import { AnalysisResult } from "./analysis-result";

const EXAMPLES = [
  "Water is coming through the bathroom ceiling and it's getting worse",
  "No hot water since last night and we have a newborn",
  "The back door won't lock properly",
  "There's black mould spreading around the bedroom window",
];

interface Entry {
  id: number;
  text: string;
  answers: string[];
  result: TriageResult;
}

export function CoordinatorView() {
  const s = useWorkspace();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [draft, setDraft] = useState<CaseDraft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const run = (input: string) => {
    const report = input.trim();
    if (!report || busy) return;
    setBusy(report);
    setText("");
    // Short pause so the interaction feels like the real thing will.
    timer.current = setTimeout(() => {
      setEntries((list) => [{ id: Date.now(), text: report, answers: [], result: analyseReport(report) }, ...list]);
      setBusy("");
    }, 700);
  };

  const addAnswer = (id: number, answer: string) =>
    setEntries((list) =>
      list.map((e) => {
        if (e.id !== id) return e;
        const answers = [...e.answers, answer];
        return { ...e, answers, result: analyseReport([e.text, ...answers].join(". ")) };
      }),
    );

  const open = openCases(s);
  const actions = tasks(s).needsYou;
  const byCategory = CATEGORIES.map((c) => ({ key: c, label: c, value: open.filter((x) => x.category === c).length }))
    .filter((c) => c.value)
    .sort((a, b) => b.value - a.value);

  return (
    <>
      <PageHeader title="AI maintenance coordinator" description="Turns a tenant's message into a likely problem, what is missing, what to ask and who to send." />
      <div className="mb-5 flex items-start gap-3 rounded-lg border border-line bg-surface px-4 py-3 text-sm">
        <FlaskConical className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
        <p>
          <span className="font-semibold text-ink">Suggestions for you to check.</span> They come from keyword rules, not from a person or a trained AI model, and nothing is sent until you send it. They are not safety advice and do not replace a qualified professional.
        </p>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <Panel>
            <PanelHeader
              title={
                <span className="flex items-center gap-2">
                  <Sparkles className="size-4 text-accent" aria-hidden />
                  Analyse a report
                </span>
              }
            />
            <div className="px-4 pb-5 sm:px-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(text);
                }}
              >
                <Textarea
                  aria-label="Describe the maintenance problem"
                  placeholder="Paste or type what the tenant told you"
                  value={text}
                  maxLength={600}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      run(text);
                    }
                  }}
                />
                <div className="mt-2.5 flex items-center justify-between gap-3">
                  <p className="text-[13px] text-muted">{entries.length ? "Try another report." : "Or start with an example."}</p>
                  <Button type="submit" variant="primary" disabled={!text.trim() || Boolean(busy)}>
                    Analyse
                  </Button>
                </div>
              </form>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {EXAMPLES.map((e) => (
                  <li key={e}>
                    <button type="button" disabled={Boolean(busy)} onClick={() => run(e)} className="h-full w-full rounded-md border border-line px-3 py-2 text-left text-[13px] leading-snug text-body hover:border-navy-300 hover:text-ink disabled:opacity-60">
                      {e}
                    </button>
                  </li>
                ))}
              </ul>
              <div aria-live="polite" className="space-y-4 [&>*:first-child]:mt-5">
                {busy ? (
                  <div className="overflow-hidden rounded-lg border border-line">
                    <p className="border-b border-line bg-canvas px-4 py-3 text-sm text-ink">&ldquo;{busy}&rdquo;</p>
                    <p className="flex items-center gap-2.5 px-4 py-4 text-sm text-muted">
                      <Sparkles className="size-4 animate-pulse text-accent" aria-hidden />
                      Reading the report
                    </p>
                  </div>
                ) : null}
                {entries.map((e) => (
                  <AnalysisResult
                    key={e.id}
                    text={e.text}
                    answers={e.answers}
                    result={e.result}
                    onAnswer={(answer) => addAnswer(e.id, answer)}
                    onCreate={() => setDraft({ title: e.result.title, description: [e.text, ...e.answers].join("\n"), category: e.result.category, priority: e.result.priority, area: e.result.area })}
                  />
                ))}
              </div>
            </div>
          </Panel>
          <Analysed />
        </div>

        <div className="space-y-5">
          <StatStrip className="grid-cols-2">
            <Stat label="Reports analysed" value={open.length + entries.length} detail="Open cases and this session" />
            <Stat label="Awaiting review" value={open.filter((c) => c.status === "New").length} detail={`${open.filter((c) => c.priority === "Urgent").length} urgent open`} href="/app/maintenance?status=New" />
          </StatStrip>
          <Panel className="overflow-hidden">
            <PanelHeader title="Suggested next actions" description={plural(actions.length, "suggestion")} />
            <ul className="divide-y divide-line border-t border-line">
              {actions.map((i) => (
                <li key={i.id}>
                  <Link href={i.href} className="group block px-4 py-3 hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
                    <p className="text-sm font-medium text-ink">{i.title}</p>
                    <p className="mt-0.5 text-[13px] leading-snug text-muted">
                      {i.place}. {i.hint ?? i.detail}
                    </p>
                    <p className="mt-1.5 flex items-center gap-1 text-[13px] font-medium text-accent group-hover:underline">
                      {i.buttons[0]?.label ?? "Open"}
                      <ArrowRight className="size-3.5" aria-hidden />
                    </p>
                  </Link>
                </li>
              ))}
              {!actions.length ? <li className="px-5 py-8 text-center text-sm text-muted">Nothing to suggest right now.</li> : null}
            </ul>
          </Panel>
          <Panel>
            <PanelHeader title="Open cases by category" />
            <div className="px-4 pb-5 sm:px-5">
              <BarList items={byCategory} format={String} />
            </div>
          </Panel>
        </div>
      </div>
      {draft ? <CaseFormModal draft={draft} onClose={() => setDraft(null)} /> : null}
    </>
  );
}

function Analysed() {
  const s = useWorkspace();
  const actions = useActions();
  const rows = openCases(s)
    .filter((c) => c.reportedBy === "tenant")
    .sort(byNewest)
    .slice(0, 6)
    .map((c) => ({ c, r: analyseReport(`${c.title}. ${c.description}`, { area: c.area, photos: c.photos.length > 0, access: Boolean(c.availability) }) }));
  return (
    <Panel className="overflow-hidden">
      <PanelHeader title="Recent analysed reports" description="Where a suggestion differs from the case, you can apply it." />
      <Table label="Recent analysed reports">
        <thead className="hidden md:table-header-group">
          <tr>
            <Th>Report</Th>
            <Th>Suggested urgency</Th>
            <Th>Category and trade</Th>
          </tr>
        </thead>
        <Tbody>
          {rows.map(({ c, r }) => (
            <tr key={c.id}>
              <Td className="align-top">
                <Link href={`/app/maintenance/${c.id}`} className="font-medium text-ink hover:text-accent hover:underline">
                  {c.title}
                </Link>
                <p className="mt-0.5 line-clamp-2 max-w-[52ch] text-[13px] leading-snug text-muted">
                  {propertyOf(s, c.propertyId)?.address}. {c.description}
                </p>
                <p className="mt-1.5 flex items-center gap-1.5 text-[13px] md:hidden">
                  <PriorityIcon priority={r.priority} />
                  {r.priority}, {r.trade.toLowerCase()}
                </p>
                {r.missing.length ? <p className="mt-1 text-[13px] text-muted">Missing: {r.missing.map((m) => m.label.toLowerCase()).join(", ")}</p> : null}
              </Td>
              <Td className="hidden align-top md:table-cell">
                <PriorityLabel priority={r.priority} className="text-ink" />
                {r.priority !== c.priority ? (
                  <button type="button" onClick={() => void actions.setPriority(c.id, r.priority)} className="mt-0.5 block text-[13px] whitespace-nowrap text-accent hover:underline">
                    Case is {c.priority.toLowerCase()}. Apply
                  </button>
                ) : null}
              </Td>
              <Td className="hidden align-top md:table-cell">
                <span className="text-ink">{r.category}</span>
                <span className="block text-[13px] text-muted">{r.trade}</span>
                {r.category !== c.category ? (
                  <button type="button" onClick={() => void actions.setCategory(c.id, r.category)} className="mt-0.5 block text-left text-[13px] text-accent hover:underline">
                    Case is {c.category.toLowerCase()}. Apply
                  </button>
                ) : null}
              </Td>
            </tr>
          ))}
        </Tbody>
      </Table>
    </Panel>
  );
}
