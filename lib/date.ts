import type { Bucket, PeriodId, PeriodRange } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const pad = (n: number) => String(n).padStart(2, "0");

/** Dates are local "YYYY-MM-DD" strings so they sort and compare as text. */
export const toISODate = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const parseISODate = (s: string): Date => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const todayISO = (): string => toISODate(new Date());

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const firstOfMonth = (d: Date, shift = 0) => new Date(d.getFullYear(), d.getMonth() + shift, 1);
const lastOfMonth = (d: Date, shift = 0) => new Date(d.getFullYear(), d.getMonth() + shift + 1, 0);
const startOfWeek = (d: Date) => addDays(d, -((d.getDay() + 6) % 7)); // Monday

const shortDate = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]}`;
const monthYear = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

interface RawRange {
  start: Date;
  end: Date;
  label: string;
  buckets: Bucket[];
}

const weekRange = (now: Date, offset: number): RawRange => {
  const start = addDays(startOfWeek(now), offset * 7);
  const end = addDays(start, 6);
  const buckets = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(start, i);
    const iso = toISODate(day);
    return { key: iso, label: DAYS[day.getDay()].slice(0, 2), start: iso, end: iso };
  });
  return { start, end, label: `${shortDate(start)} – ${shortDate(end)}`, buckets };
};

const monthRange = (now: Date, offset: number): RawRange => {
  const start = firstOfMonth(now, offset);
  const end = lastOfMonth(now, offset);
  const buckets: Bucket[] = [];
  for (let day = 1; day <= end.getDate(); day += 7) {
    const bStart = new Date(start.getFullYear(), start.getMonth(), day);
    const bEnd = new Date(start.getFullYear(), start.getMonth(), Math.min(day + 6, end.getDate()));
    buckets.push({
      key: toISODate(bStart),
      label: `${bStart.getDate()}-${bEnd.getDate()}`,
      start: toISODate(bStart),
      end: toISODate(bEnd),
    });
  }
  return { start, end, label: monthYear(start), buckets };
};

const multiMonthRange = (now: Date, offset: number, months: number): RawRange => {
  const endShift = offset * months;
  const start = firstOfMonth(now, endShift - (months - 1));
  const end = lastOfMonth(now, endShift);
  const buckets = Array.from({ length: months }, (_, i) => {
    const mStart = firstOfMonth(start, i);
    return {
      key: toISODate(mStart),
      label: MONTHS[mStart.getMonth()].slice(0, months > 6 ? 1 : 3),
      start: toISODate(mStart),
      end: toISODate(lastOfMonth(start, i)),
    };
  });
  const label =
    start.getFullYear() === end.getFullYear()
      ? `${MONTHS[start.getMonth()]} – ${monthYear(end)}`
      : `${monthYear(start)} – ${monthYear(end)}`;
  return { start, end, label, buckets };
};

const MONTH_COUNTS: Partial<Record<PeriodId, number>> = { "3m": 3, "6m": 6, "1y": 12 };

/** Calendar range for a period. offset 0 = current, -1 = previous, etc. */
export const getPeriodRange = (period: PeriodId, offset = 0, now = new Date()): PeriodRange => {
  let range: RawRange;
  if (period === "week") range = weekRange(now, offset);
  else if (period === "month") range = monthRange(now, offset);
  else {
    const months = MONTH_COUNTS[period];
    if (!months) throw new Error(`Unknown period "${period}"`);
    range = multiMonthRange(now, offset, months);
  }
  return { ...range, start: toISODate(range.start), end: toISODate(range.end) };
};

export const isInRange = (iso: string, { start, end }: { start: string; end: string }) =>
  iso >= start && iso <= end;

export const formatDayHeading = (iso: string, now = new Date()): string => {
  if (iso === toISODate(now)) return "Today";
  if (iso === toISODate(addDays(now, -1))) return "Yesterday";
  const d = parseISODate(iso);
  const sameYear = d.getFullYear() === now.getFullYear();
  return `${DAYS[d.getDay()]}, ${shortDate(d)}${sameYear ? "" : ` ${d.getFullYear()}`}`;
};
