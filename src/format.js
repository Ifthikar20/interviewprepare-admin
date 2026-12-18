// Numbers, dates and lengths as the app shows them. Times are shown in the staff time zone the
// site names (America/Chicago unless STAFF_TIME_ZONE says otherwise).

let zone = "America/Chicago";

export function setZone(name) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: name });
    zone = name;
  } catch {
    // an unknown zone keeps the default
  }
}

export function getZone() {
  return zone;
}

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const compactFmt = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export function num(n) {
  return n === null || n === undefined || Number.isNaN(Number(n)) ? null : whole.format(Number(n));
}

/** 1,284 / 12.9K / 4.2M: for stat tiles and axis ticks from 10,000 up. */
export function compact(n) {
  if (n === null || n === undefined) return null;
  return Math.abs(n) < 10000 ? whole.format(n) : compactFmt.format(n);
}

export function signed(n) {
  if (n === null || n === undefined) return null;
  return n > 0 ? `+${whole.format(n)}` : whole.format(n);
}

function parse(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatter(options) {
  return new Intl.DateTimeFormat("en-US", { timeZone: zone, ...options });
}

/** Dec 17, 2026, 8:47 PM */
export function dateTime(iso) {
  const d = parse(iso);
  return d ? formatter({ dateStyle: "medium", timeStyle: "short" }).format(d) : null;
}

/** Dec 17, 2026 */
export function dateOnly(iso) {
  const d = parse(iso);
  return d ? formatter({ dateStyle: "medium" }).format(d) : null;
}

/** 8:47 PM */
export function timeOnly(iso) {
  const d = parse(iso);
  return d ? formatter({ timeStyle: "short" }).format(d) : null;
}

/** "2026-12-17" (a day the API already counted in its zone) as Dec 17. */
export function dayLabel(day) {
  const d = parse(`${day}T12:00:00Z`);
  return d ? new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(d) : day;
}

/** "2026-12-17" as Wed, Dec 17, 2026. */
export function dayLong(day) {
  const d = parse(`${day}T12:00:00Z`);
  return d ? new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(d) : day;
}

/** How long ago, in words: "just now", "5 min ago", "3 h ago", "2 days ago", then the date. */
export function ago(iso, now = Date.now()) {
  const d = parse(iso);
  if (!d) return null;
  const secs = Math.round((now - d.getTime()) / 1000);
  if (secs < 0) return dateTime(iso);
  if (secs < 45) return "just now";
  if (secs < 3600) return `${Math.max(1, Math.round(secs / 60))} min ago`;
  if (secs < 86400) return `${Math.round(secs / 3600)} h ago`;
  const days = Math.round(secs / 86400);
  if (days < 31) return `${days} day${days === 1 ? "" : "s"} ago`;
  return dateOnly(iso);
}

/** Seconds as 45 s / 12 min / 1 h 5 min. */
export function duration(secs) {
  if (secs === null || secs === undefined || Number.isNaN(Number(secs))) return null;
  const total = Math.max(0, Math.round(Number(secs)));
  if (total < 60) return `${total} s`;
  const minutes = Math.round(total / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** Seconds since something, as words ("11 s ago"). */
export function secsAgo(secs) {
  if (secs === null || secs === undefined) return null;
  return secs < 60 ? `${secs} s ago` : `${duration(secs)} ago`;
}

/** US dollars from a dollar amount: $0.42, under a cent "<$0.01". */
export function usd(amount) {
  if (amount === null || amount === undefined) return null;
  const n = Number(amount);
  if (n > 0 && n < 0.01) return "<$0.01";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

/** US dollars from cents. */
export function cents(amount) {
  return amount === null || amount === undefined ? null : usd(Number(amount) / 100);
}

export function score(x) {
  return x === null || x === undefined ? null : Number(x).toFixed(2);
}

export function bytes(n) {
  if (n === null || n === undefined) return null;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function plural(n, word, many = `${word}s`) {
  return `${num(n)} ${n === 1 ? word : many}`;
}

/** Sentence case for the API's lowercase words: "grading_failed" → "Grading failed". */
export function words(value) {
  if (value === null || value === undefined || value === "") return null;
  const text = String(value).replace(/[_-]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
