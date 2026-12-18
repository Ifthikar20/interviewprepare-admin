import { barTable, lineChart } from "../charts.js";
import { h } from "../dom.js";
import * as f from "../format.js";
import { card, facts, filters, grid, pageHeader, periodField, table, tiles } from "../ui.js";
import { daysFrom, periodText, personLink } from "./common.js";

export async function render({ api, params, go }) {
  const days = daysFrom(params);
  const [jobs, resumes] = await Promise.all([api.get("jobs", { days }), api.get("resumes", { days })]);
  const apps = jobs.applications;
  const prep = jobs.prep;
  const inPeriod = `in ${days} days`;

  return h(
    "div",
    null,
    pageHeader("Jobs and resumes", periodText(jobs.period)),
    filters(periodField(days, (n) => go("jobs", { days: n }))),
    h("h2", null, "Jobs people track"),
    tiles([
      { label: "Job applications", value: f.num(apps.total), sub: `${f.num(apps.new)} new ${inPeriod}` },
      { label: "People tracking jobs", value: f.num(apps.people) },
      { label: "Prep jobs", value: f.num(prep.active), sub: `${f.num(prep.archived)} archived` },
      { label: "New prep jobs", value: f.num(prep.new), sub: inPeriod },
      { label: "Job alerts", value: f.num(jobs.alerts?.total), sub: `${f.num(jobs.alerts?.people)} people` },
    ]),
    grid(
      card(
        "Applications",
        lineChart({ title: "Added per day", days: apps.perDay.map((d) => d.day), series: [{ name: "Added", values: apps.perDay.map((d) => d.added) }] }),
        barTable({ caption: "By stage", labelHeader: "Stage", valueLabel: "Applications", rows: apps.byStage.map((s) => ({ label: f.words(s.stage), value: s.count })) }),
        barTable({ caption: "Companies applied to most", labelHeader: "Company", valueLabel: "Applications", rows: apps.topCompanies.map((c) => ({ label: c.name, value: c.count })) }),
      ),
      card(
        "Prep jobs",
        barTable({ caption: "Prep builds", labelHeader: "Build", valueLabel: "Builds", rows: prep.builds.map((b) => ({ label: f.words(b.status), value: b.count })), empty: "No prep builds." }),
        barTable({ caption: "Companies", labelHeader: "Company", valueLabel: "Prep jobs", rows: prep.topCompanies.map((c) => ({ label: c.name, value: c.count })) }),
        barTable({ caption: "Roles", labelHeader: "Role", valueLabel: "Prep jobs", rows: prep.topRoles.map((c) => ({ label: c.name, value: c.count })) }),
        h("h3", { class: "subhead" }, "Failed prep builds"),
        table({
          caption: "Failed prep builds",
          empty: "None.",
          rows: prep.failedBuilds,
          columns: [
            { label: "Job", cell: (b) => b.job || b.title },
            { label: "When", nowrap: true, cell: (b) => f.dateTime(b.at || b.finishedAt || b.createdAt) },
            { label: "Error", cell: (b) => (b.error ? h("span", { class: "mono" }, b.error) : null) },
          ],
        }),
      ),
    ),
    grid(
      card(
        "Openings from careers boards",
        facts([
          ["Openings", f.num(jobs.openings.total)],
          ["New", `${f.num(jobs.openings.new)} ${inPeriod}`],
          ["Newest seen", f.dateTime(jobs.openings.newestSeenAt)],
          ["Boards checked", `${f.num(jobs.boards.total)}, ${f.num(jobs.boards.ok)} fine, ${f.num(jobs.boards.failing)} failing`],
          ["Last check", f.dateTime(jobs.boards.lastCheckedAt)],
          ["BLS occupation figures", `${f.num(jobs.occupations.rows)} rows, fetched ${f.dateOnly(jobs.occupations.fetchedAt) || "never"}`],
        ]),
        barTable({ caption: "Openings by board type", labelHeader: "Board", valueLabel: "Openings", rows: jobs.openings.bySource.map((s) => ({ label: f.words(s.source), value: s.count })) }),
      ),
      card(
        "Failing careers boards",
        table({
          caption: "Failing careers boards",
          empty: "None.",
          rows: jobs.boards.failingList,
          columns: [
            { label: "Company", cell: (b) => b.company },
            { label: "Board", cell: (b) => `${f.words(b.source)}: ${b.board}` },
            { label: "Last worked", nowrap: true, cell: (b) => (b.okAt ? f.dateOnly(b.okAt) : "Never") },
            { label: "Error", cell: (b) => (b.error ? h("span", { class: "mono" }, b.error) : null) },
          ],
        }),
      ),
    ),
    h("h2", null, "Resumes"),
    tiles([
      { label: "Resumes", value: f.num(resumes.total), sub: `${f.num(resumes.people)} people` },
      { label: "New", value: f.num(resumes.new), sub: inPeriod },
      { label: "Files kept", value: f.num(resumes.withFileKept), sub: "original files in storage" },
      { label: "Average length", value: resumes.avgChars === null ? null : `${f.num(resumes.avgChars)} characters` },
      { label: "AI cost to read them", value: f.usd(resumes.aiCostUsd), sub: inPeriod },
      { label: "GitHub connected", value: f.num(resumes.links?.github) },
      { label: "LinkedIn connected", value: f.num(resumes.links?.linkedin) },
    ]),
    grid(
      card(
        "Added",
        lineChart({ title: "Resumes added per day", days: resumes.perDay.map((d) => d.day), series: [{ name: "Added", values: resumes.perDay.map((d) => d.uploaded) }] }),
        barTable({ caption: "From", labelHeader: "Source", valueLabel: "Resumes", rows: resumes.bySource.map((s) => ({ label: f.words(s.source), value: s.count })) }),
        barTable({ caption: "Read by", labelHeader: "Reader", valueLabel: "Resumes", rows: resumes.byGenerator.map((s) => ({ label: f.words(s.generator), value: s.count })) }),
      ),
      card(
        "Newest resumes",
        h("p", { class: "muted" }, "What each resume is, never what it says."),
        table({
          caption: "Newest resumes",
          empty: "No resumes.",
          rows: resumes.recent,
          columns: [
            { label: "Person", cell: (r) => personLink(r.user) },
            { label: "Name", cell: (r) => (r.primary ? `${r.name} (main)` : r.name) },
            { label: "Aimed at", cell: (r) => r.targetTitle },
            { label: "Size", num: true, cell: (r) => f.bytes(r.sizeBytes) },
            { label: "Added", nowrap: true, cell: (r) => f.dateOnly(r.createdAt) },
          ],
        }),
      ),
    ),
  );
}
