import { h } from "../dom.js";
import * as f from "../format.js";
import { card, facts, grid, notice, onOff, pageHeader, table, tiles } from "../ui.js";

const counts = (obj) =>
  Object.entries(obj || {})
    .map(([k, n]) => `${f.words(k)} ${f.num(n)}`)
    .join(", ") || null;

export async function render({ api }) {
  const c = await api.get("companies");
  return h(
    "div",
    null,
    pageHeader("Companies", "Company hiring: companies interviewing their own candidates."),
    c.switches.companyHiring ? null : notice("Company hiring is switched off on the site (COMPANY_HIRING), so every company page answers 404 there. What exists is still listed."),
    tiles([
      { label: "Companies", value: f.num(c.totals.orgs) },
      { label: "Jobs", value: f.num(c.totals.jobs) },
      { label: "Invites", value: f.num(c.totals.invites) },
      { label: "Screens", value: f.num(c.totals.screens), sub: "candidates' interviews, counted only" },
    ]),
    card(
      "Switches",
      facts([
        ["Company hiring", onOff(c.switches.companyHiring)],
        ["Company sign-ups open", onOff(c.switches.companySignupsOpen)],
      ]),
    ),
    card(
      "Companies",
      table({
        caption: "Companies",
        empty: "No companies yet.",
        rows: c.orgs,
        columns: [
          { label: "Company", cell: (o) => [o.name, o.website ? h("span", { class: "tags" }, o.website) : null] },
          { label: "Status", cell: (o) => f.words(o.status) },
          { label: "Joined", nowrap: true, cell: (o) => f.dateOnly(o.createdAt) },
          { label: "Members", num: true, cell: (o) => f.num(o.members) },
          { label: "Jobs", num: true, cell: (o) => `${f.num(o.openJobs)} open of ${f.num(o.jobs)}` },
          { label: "Invites", cell: (o) => counts(o.invites) },
          { label: "Screens", cell: (o) => counts(o.screens) },
          { label: "Last invite", nowrap: true, cell: (o) => f.dateOnly(o.lastInviteAt) },
          { label: "Interviews a month", num: true, cell: (o) => f.num(o.interviewsPerMonth) },
        ],
      }),
    ),
    grid(
      card(
        "Demo requests",
        table({
          caption: "Demo requests",
          empty: "No demo requests.",
          rows: c.demoRequests,
          columns: [
            { label: "Company", cell: (d) => d.company },
            { label: "Who", cell: (d) => [d.name, h("span", { class: "tags email" }, d.email)] },
            { label: "Roles", cell: (d) => d.roles },
            { label: "Volume", cell: (d) => d.hiringVolume },
            { label: "Region", cell: (d) => d.region },
            { label: "Status", cell: (d) => f.words(d.status) },
            { label: "When", nowrap: true, cell: (d) => f.dateOnly(d.createdAt) },
          ],
        }),
      ),
      card(
        "Company emails",
        table({
          caption: "Company emails by status",
          captionVisible: true,
          empty: "No company emails.",
          rows: c.emails.byStatus,
          columns: [
            { label: "Status", cell: (r) => f.words(r.status) },
            { label: "Emails", num: true, cell: (r) => f.num(r.count) },
          ],
        }),
        table({
          caption: "Emails that failed",
          captionVisible: true,
          empty: "None failed.",
          rows: c.emails.failed,
          columns: [
            { label: "Kind", cell: (e) => f.words(e.kind) },
            { label: "Tries", num: true, cell: (e) => f.num(e.attempts) },
            { label: "When", nowrap: true, cell: (e) => f.dateTime(e.createdAt) },
            { label: "Error", cell: (e) => (e.error ? h("span", { class: "mono" }, e.error) : null) },
          ],
        }),
      ),
    ),
  );
}
