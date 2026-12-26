"use client";

import clsx from "clsx";
import { Input } from "@/components/ui/form";
import { useDemo } from "@/lib/demo-context";
import { addDays, formatShort, formatWeekday, isoDate } from "@/lib/format";
import type { Availability } from "@/lib/types";

const PARTS = ["Morning", "Afternoon"] as const;

/** The next five weekdays. */
function nextWeekdays(now: string) {
  const out: string[] = [];
  for (let i = 1; out.length < 5; i++) {
    const day = `${isoDate(addDays(now, i))}T12:00:00.000Z`;
    if (![0, 6].includes(new Date(day).getUTCDay())) out.push(day);
  }
  return out;
}

export const NO_TIMES: Availability = { anyTime: false, slots: [] };
export const hasTimes = (a: Availability) => a.anyTime || a.slots.length > 0;

/** Tap-to-pick times for a visit, with large targets for phones. */
export function AvailabilityPicker({ value, onChange }: { value: Availability; onChange: (a: Availability) => void }) {
  const { now } = useDemo();
  const on = (date: string, part: string) => value.slots.some((x) => isoDate(x.date) === isoDate(date) && x.part === part);
  const pill = (active: boolean) =>
    clsx(
      "flex min-h-12 items-center justify-center rounded-lg border px-2 text-[15px] transition-colors duration-100",
      active ? "border-accent bg-accent-tint font-medium text-ink ring-1 ring-accent" : "border-line-strong bg-surface text-body hover:border-navy-300",
    );
  return (
    <div>
      <button type="button" aria-pressed={value.anyTime} onClick={() => onChange({ ...value, anyTime: !value.anyTime, slots: [] })} className={clsx(pill(value.anyTime), "w-full")}>
        Any weekday is fine
      </button>
      <ul className="mt-3 space-y-2">
        {nextWeekdays(now).map((date) => (
          <li key={date} className="grid grid-cols-[76px_1fr_1fr] items-center gap-2">
            <span className="text-[15px] leading-tight text-ink">
              {formatWeekday(date)}
              <span className="block text-[13px] text-muted">{formatShort(date)}</span>
            </span>
            {PARTS.map((part) => {
              const active = on(date, part);
              return (
                <button
                  key={part}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${formatWeekday(date)} ${formatShort(date)}, ${part.toLowerCase()}`}
                  className={pill(active)}
                  onClick={() =>
                    onChange({
                      ...value,
                      anyTime: false,
                      slots: active ? value.slots.filter((x) => !(isoDate(x.date) === isoDate(date) && x.part === part)) : [...value.slots, { date, part }].sort((a, b) => `${a.date}${a.part === "Morning" ? 0 : 1}`.localeCompare(`${b.date}${b.part === "Morning" ? 0 : 1}`)),
                    })
                  }
                >
                  {part}
                </button>
              );
            })}
          </li>
        ))}
      </ul>
      <label className="mt-4 block text-[13px] font-medium text-ink">
        Anything we should know? <span className="font-normal text-muted">(optional)</span>
        <Input className="mt-1.5 h-12! text-base! font-normal" value={value.note ?? ""} maxLength={120} placeholder="Please ring first" onChange={(e) => onChange({ ...value, note: e.target.value || undefined })} />
      </label>
    </div>
  );
}
