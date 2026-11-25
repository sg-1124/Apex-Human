/** Calendar date helpers. Weeks start on Monday. Pure (local time). */

export type CalendarView = "week" | "month";

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}

/** Monday of the week that holds `d`. */
export function startOfWeek(d: Date): Date {
  const day = (d.getDay() + 6) % 7; // Monday = 0
  return addDays(startOfDay(d), -day);
}

export function weekDays(d: Date): Date[] {
  const start = startOfWeek(d);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Whole weeks (Monday first) that cover the month of `d`. */
export function monthGrid(d: Date): Date[] {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const start = startOfWeek(first);
  const end = addDays(startOfWeek(last), 6);
  const days: Date[] = [];
  for (let x = start; x <= end; x = addDays(x, 1)) days.push(x);
  return days;
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** "November 2026" for a month; "Nov 23 – 29, 2026" (or across months/years) for a week. */
export function periodLabel(view: CalendarView, d: Date): string {
  if (view === "month") return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  const [a, b] = [startOfWeek(d), addDays(startOfWeek(d), 6)];
  const short = (x: Date) => MONTHS[x.getMonth()].slice(0, 3);
  if (a.getFullYear() !== b.getFullYear()) {
    return `${short(a)} ${a.getDate()}, ${a.getFullYear()} – ${short(b)} ${b.getDate()}, ${b.getFullYear()}`;
  }
  if (a.getMonth() !== b.getMonth()) return `${short(a)} ${a.getDate()} – ${short(b)} ${b.getDate()}, ${b.getFullYear()}`;
  return `${short(a)} ${a.getDate()} – ${b.getDate()}, ${b.getFullYear()}`;
}

/** "8 AM", "12 PM", "3 PM". */
export function hourLabel(h: number): string {
  const suffix = h < 12 ? "AM" : "PM";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr} ${suffix}`;
}
