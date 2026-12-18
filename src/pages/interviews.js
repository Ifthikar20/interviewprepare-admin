import { barTable, lineChart } from "../charts.js";
import { h } from "../dom.js";
import * as f from "../format.js";
import { href } from "../router.js";
import { card, field, filters, grid, pageHeader, pager, periodField, select, tiles } from "../ui.js";
import { daysFrom, interviewTable, pageFrom, periodText, PROBLEMS, STATUS_WORDS } from "./common.js";

const RECOMMENDATIONS = { strong_yes: "Strong yes", yes: "Yes", no: "No", strong_no: "Strong no", insufficient_evidence: "Not enough to tell" };

export function summary(node) {
  return node.querySelector(".pager-count")?.textContent || "";
}

async function roleOptions(api, cache) {
  if (!cache.has("roles")) cache.set("roles", api.get("roles").then((d) => d.roles));
  try {
    return await cache.get("roles");
  } catch {
    cache.delete("roles");
    return [];
  }
}

export async function render({ api, params, go, cache }) {
  const days = daysFrom(params);
  const status = STATUS_WORDS[params.get("status")] ? params.get("status") : "";
  const role = (params.get("role") || "").slice(0, 80);
  const q = (params.get("q") || "").slice(0, 200);
  const problems = params.get("problems") === "1";
  const page = pageFrom(params);
  const [stats, list, roles] = await Promise.all([
    api.get("interviews/stats", { days }),
    api.get("interviews", { days, status, role, q, problems: problems ? 1 : "", page }),
    roleOptions(api, cache),
  ]);
  const t = stats.totals;
  const per = stats.perDay;
  const query = { days, status, role, q, problems: problems ? 1 : "" };
  const inPeriod = `in ${days} days`;

  const search = h("input", { type: "search", id: "filter-iq", name: "q", value: q, autocomplete: "off", spellcheck: "false" });
  const searchForm = h(
    "form",
    { role: "search", class: "search", "aria-label": "Interviews" },
    field("filter-iq", "Person or interview", search),
    h("button", { type: "submit", class: "btn btn-secondary", id: "filter-iq-go" }, "Search"),
  );
  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    go("interviews", { ...query, q: search.value.trim(), page: undefined });
  });
  const problemsBox = h("input", { type: "checkbox", id: "filter-problems", checked: problems });
  problemsBox.addEventListener("change", () => go("interviews", { ...query, problems: problemsBox.checked ? 1 : "" }));

  return h(
    "div",
    null,
    pageHeader("Interviews", "Practice interviews only. ", periodText(stats.period)),
    filters(periodField(days, (n) => go("interviews", { ...query, days: n }))),
    tiles([
      { label: "Interviews", value: f.num(t.interviews), sub: `${f.num(t.allTime)} in all` },
      { label: "People", value: f.num(t.people), sub: inPeriod },
      { label: "Graded", value: f.num(t.graded) },
      { label: "With problems", value: f.num(t.withProblems), href: href("interviews", { days, problems: 1 }) },
      { label: "Tailored to a job", value: f.num(t.tailored) },
      { label: "Average score", value: t.avgScore === null ? null : f.score(t.avgScore), sub: "of 4" },
      { label: "Average call", value: f.duration(t.avgCallSecs) },
      { label: "Live now", value: f.num(t.liveNow) },
    ]),
    card(
      "Per day",
      lineChart({
        title: "Started, graded and with problems",
        days: per.map((d) => d.day),
        series: [
          { name: "Started", values: per.map((d) => d.started) },
          { name: "Graded", values: per.map((d) => d.graded) },
          { name: "With problems", values: per.map((d) => d.problems) },
        ],
      }),
    ),
    grid(
      card(
        "By role",
        barTable({
          caption: "Interviews by role",
          showCaption: false,
          labelHeader: "Role",
          valueLabel: "Interviews",
          rows: stats.byRole.map((r) => ({ label: r.role || r.roleId || "Unknown", value: r.count, href: r.roleId ? href("interviews", { ...query, role: r.roleId, page: undefined }) : null, ...r })),
          extra: [
            { label: "Graded", num: true, cell: (r) => f.num(r.graded) },
            { label: "Average score", num: true, cell: (r) => f.score(r.avgScore) },
            { label: "Average call", num: true, cell: (r) => f.duration(r.avgCallSecs) },
          ],
          empty: `No interviews ${inPeriod}.`,
        }),
      ),
      card(
        "By company",
        h("p", { class: "muted" }, "The interview's company: the job's when it was made for a job, else the role's."),
        barTable({
          caption: "Interviews by company",
          showCaption: false,
          labelHeader: "Company",
          valueLabel: "Interviews",
          rows: stats.byCompany.map((r) => ({ label: r.company || "Unknown", value: r.count, ...r })),
          extra: [
            { label: "Graded", num: true, cell: (r) => f.num(r.graded) },
            { label: "Average score", num: true, cell: (r) => f.score(r.avgScore) },
          ],
          empty: `No interviews ${inPeriod}.`,
        }),
      ),
    ),
    grid(
      card(
        "Scores",
        barTable({ caption: "Bands", labelHeader: "Band", valueLabel: "Interviews", rows: stats.bands.map((b) => ({ label: b.band, value: b.count })) }),
        barTable({
          caption: "Overall score",
          labelHeader: "Score",
          valueLabel: "Interviews",
          rows: stats.scores.map((b) => ({ label: `${b.from.toFixed(1)} to ${b.to < 4 ? `under ${b.to.toFixed(1)}` : "4.0"}`, value: b.count })),
        }),
        barTable({
          caption: "Recommendations",
          labelHeader: "Recommendation",
          valueLabel: "Interviews",
          rows: stats.recommendations.map((r) => ({ label: RECOMMENDATIONS[r.recommendation] || f.words(r.recommendation), value: r.count })),
        }),
      ),
      card(
        "Lengths, types and outcomes",
        barTable({ caption: "Call length", labelHeader: "Length", valueLabel: "Interviews", rows: stats.lengths.map((b) => ({ label: b.label, value: b.count })) }),
        barTable({ caption: "Interview type", labelHeader: "Type", valueLabel: "Interviews", rows: stats.byType.map((b) => ({ label: b.type || "Unknown", value: b.count })) }),
        barTable({
          caption: "Status",
          labelHeader: "Status",
          valueLabel: "Interviews",
          rows: stats.statuses.map((b) => ({ label: STATUS_WORDS[b.status] || f.words(b.status), value: b.count, href: href("interviews", { ...query, status: b.status, page: undefined }) })),
        }),
        barTable({
          caption: "Problems",
          labelHeader: "Problem",
          valueLabel: "Interviews",
          rows: stats.problems.map((b) => ({ label: PROBLEMS[b.problem] || f.words(b.problem), value: b.count })),
          empty: `No problems ${inPeriod}.`,
        }),
      ),
    ),
    h(
      "section",
      { class: "card", "aria-labelledby": "interview-list" },
      h("h2", { id: "interview-list" }, "List"),
      filters(
        searchForm,
        field("filter-status", "Status", select("filter-status", [["", "Any status"], ...Object.entries(STATUS_WORDS)], status, (value) => go("interviews", { ...query, status: value, page: undefined }))),
        field(
          "filter-role",
          "Role",
          select("filter-role", [["", "Any role"], ...roles.map((r) => [r.id, `${r.title} (${r.company})`])], role, (value) => go("interviews", { ...query, role: value, page: undefined })),
        ),
        h("div", { class: "check" }, problemsBox, h("label", { for: "filter-problems" }, "Only interviews with problems")),
      ),
      interviewTable(list.rows, { caption: "Interviews", empty: "No interview matches." }),
      pager(list, (n) => href("interviews", { ...query, page: n }), "interview"),
    ),
  );
}
