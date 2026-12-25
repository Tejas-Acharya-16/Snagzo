import { site } from "@/config/site";

const DAY_MS = 86_400_000;
const IST_MS = 330 * 60_000;

/** The next drop day (YYYY-MM-DD, India time) on or after `now`, never before the first drop. */
export function nextDrop(now: number = Date.now()): string {
  const d = site.drops;
  const today = new Date(now + IST_MS).toISOString().slice(0, 10);
  let day = today < d.first ? d.first : today;
  for (let i = 0; i < 7; i++) {
    if (new Date(day + "T00:00:00Z").getUTCDay() === d.weekday) return day;
    day = new Date(new Date(day + "T00:00:00Z").getTime() + DAY_MS).toISOString().slice(0, 10);
  }
  return day;
}

/** "Next drop: Friday 1 Jan", or "New drop today" on a drop day. */
export function dropLine(now: number = Date.now()): string {
  const day = nextDrop(now);
  const today = new Date(now + IST_MS).toISOString().slice(0, 10);
  if (day === today) return "New drop today";
  const [, m, dd] = day.split("-").map(Number);
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][(m ?? 1) - 1];
  return `Next drop: ${site.drops.dayName} ${dd} ${month}`;
}
