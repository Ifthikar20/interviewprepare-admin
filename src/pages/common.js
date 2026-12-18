// What several pages show the same way: people, interviews and their scores, the period.

import { h } from "../dom.js";
import * as f from "../format.js";
import { href } from "../router.js";
import { status, table } from "../ui.js";

const DAY_CHOICES = [7, 14, 30, 90, 365];

export function daysFrom(params, fallback = 30) {
  const n = Number(params.get("days"));
  return DAY_CHOICES.includes(n) ? n : fallback;
}

export function pageFrom(params) {
  const n = Number(params.get("page"));
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** "Last 30 days (Nov 18 to Dec 17, America/Chicago)" from the API's period. */
export function periodText(period) {
  if (!period) return null;
  return `${f.dayLabel(period.from)} to ${f.dayLabel(period.to)}, days in ${period.timeZone}`;
}

export function personLink(user) {
  if (!user) return null;
  return h("a", { href: href(`accounts/${user.id}`), class: "email" }, user.email);
}

export const PROBLEMS = {
  grading_failed: "Grading failed",
  grading_stuck: "Grading stuck",
  not_graded: "Ended, never graded",
  abandoned: "Abandoned",
  expired: "Expired",
};

export const STATUS_WORDS = {
  created: "Not started",
  live: "Live",
  reconnecting: "Reconnecting",
  paused: "Paused",
  ended: "Ended",
  grading: "Being graded",
  graded: "Graded",
  abandoned: "Abandoned",
  expired: "Expired",
};

export function statusCell(row) {
  if (row.problem) return status("critical", PROBLEMS[row.problem] || f.words(row.problem));
  return STATUS_WORDS[row.status] || f.words(row.status);
}

/** "3.25, Hire-ready" when graded; otherwise what the grading is doing. */
export function scoreCell(score) {
  if (!score) return null;
  if (score.state === "done" && score.overall !== null && score.overall !== undefined) return `${f.score(score.overall)}, ${score.band || "no band"}`;
  if (score.state === "failed") return "Grading failed";
  return f.words(score.state);
}

export function lengthCell(row) {
  const call = f.duration(row.callSecs);
  if (!row.minutes) return call;
  return call ? `${call} of ${row.minutes} min` : `${row.minutes} min booked`;
}

export function roleCell(row) {
  if (!row.role) return row.roleId || null;
  return row.tailored ? `${row.role} (tailored)` : row.role;
}

export function interviewTable(rows, { caption, withUser = true, empty = "No interviews here." } = {}) {
  return table({
    caption,
    empty,
    rows,
    columns: [
      { label: "When", nowrap: true, cell: (r) => h("a", { href: href(`interviews/${r.id}`) }, f.dateTime(r.startedAt || r.createdAt)) },
      withUser ? { label: "Person", cell: (r) => personLink(r.user) } : null,
      { label: "Role", cell: roleCell },
      { label: "Company", cell: (r) => r.company },
      { label: "Type", cell: (r) => (r.loop ? `${r.type || "Interview"}, round ${r.loop.round}${r.loop.rounds ? ` of ${r.loop.rounds}` : ""}` : r.type) },
      { label: "Length", nowrap: true, cell: lengthCell },
      { label: "Status", cell: statusCell },
      { label: "Score", nowrap: true, cell: (r) => scoreCell(r.score) },
    ].filter(Boolean),
  });
}

/** An account's flags as one quiet line: "Staff · Test account". */
export function accountTags(row) {
  const tags = [];
  if (row.isSuperuser) tags.push("Superuser");
  else if (row.isStaff) tags.push("Staff");
  if (row.test) tags.push("Test account");
  if (row.demo) tags.push("Demo account");
  if (row.kind && row.kind !== "member") tags.push(f.words(row.kind));
  if (row.isActive === false) tags.push("Switched off");
  return tags.length ? h("span", { class: "tags" }, tags.join(" · ")) : null;
}

export function termsText(row) {
  if (!row.termsAcceptedAt) return "Not accepted";
  return row.termsCurrent ? `Yes, ${f.dateOnly(row.termsAcceptedAt)}` : `Older version (${row.termsVersion || "unknown"})`;
}
