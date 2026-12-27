const TZ = "Europe/London";
const DAY = 86_400_000;

const gbp0 = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const gbp2 = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

export const money = (n: number) => (Number.isInteger(n) ? gbp0.format(n) : gbp2.format(n));

const dateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
const shortFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" });
const longFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
const weekdayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short" });
const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric" });
const monthFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, month: "short" });
const monthYearFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, month: "long", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const isoFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

const d = (iso: string) => new Date(iso);

export const formatDate = (iso: string) => dateFmt.format(d(iso));
export const formatShort = (iso: string) => shortFmt.format(d(iso));
export const formatLong = (iso: string) => longFmt.format(d(iso));
export const formatWeekday = (iso: string) => weekdayFmt.format(d(iso));
export const formatDay = (iso: string) => dayFmt.format(d(iso));
export const formatMonth = (iso: string) => monthFmt.format(d(iso));
export const formatMonthYear = (iso: string) => monthYearFmt.format(d(iso));
export const formatTime = (iso: string) => timeFmt.format(d(iso));

/** Calendar date in London as YYYY-MM-DD, the format date inputs use. */
export const isoDate = (iso: string) => isoFmt.format(d(iso));
/** Calendar month in London as YYYY-MM. */
export const monthKey = (iso: string) => isoDate(iso).slice(0, 7);
/** A date input value as an ISO timestamp at midday UTC, so it never slips a day. */
export const fromDateInput = (value: string) => `${value}T12:00:00.000Z`;

/** Whole calendar days from `from` to `to`. Negative when `to` is earlier. */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(isoDate(to)) - Date.parse(isoDate(from))) / DAY);

export function relativeDay(iso: string, now: string) {
  const diff = daysBetween(now, iso);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff > 1 && diff < 7) return `In ${diff} days`;
  if (diff < 0 && diff > -14) return `${-diff} days ago`;
  return formatShort(iso);
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .filter((_, i, a) => i === 0 || i === a.length - 1)
    .join("")
    .toUpperCase();

export const fileSize = (kb: number) => (kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`);

export function addDays(iso: string, days: number) {
  return new Date(d(iso).getTime() + days * DAY).toISOString();
}
