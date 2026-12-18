import { lineChart } from "../charts.js";
import { h } from "../dom.js";
import * as f from "../format.js";
import { href } from "../router.js";
import { card, filters, grid, pageHeader, periodField, table, tiles } from "../ui.js";
import { daysFrom, interviewTable, periodText, personLink } from "./common.js";

export async function render({ api, params, go }) {
  const days = daysFrom(params);
  const data = await api.get("overview", { days });
  const t = data.totals;
  const per = data.perDay;
  const dayList = per.map((d) => d.day);
  const counts = data.accounts;
  const inPeriod = `in ${days} days`;

  return h(
    "div",
    null,
    pageHeader("Overview", periodText(data.period)),
    filters(periodField(days, (n) => go("", { days: n }))),
    tiles([
      { label: "Accounts", value: f.num(t.accounts), sub: `${f.num(t.newAccounts)} new ${inPeriod}`, href: href("accounts") },
      { label: "Interviews", value: f.num(t.newInterviews), sub: `${f.num(t.interviews)} in all`, href: href("interviews", { days }) },
      { label: "Graded", value: f.num(t.gradedInterviews), sub: inPeriod },
      { label: "With problems", value: f.num(t.problemInterviews), sub: inPeriod, href: href("interviews", { days, problems: 1 }) },
      { label: "Live now", value: f.num(t.liveNow), sub: "interviews" },
      { label: "Most people in a day", value: f.num(t.activePeopleMaxDay), sub: "signed in and active" },
      { label: "Most visitors in a day", value: f.num(t.visitorsMaxDay), sub: "signed in or not" },
      { label: "Resumes", value: f.num(t.resumes), href: href("jobs") },
      { label: "Prep jobs", value: f.num(t.prepJobs), sub: "active", href: href("jobs") },
      { label: "Job applications", value: f.num(t.applications), href: href("jobs") },
      { label: "Companies", value: f.num(t.companies), href: href("companies") },
    ]),
    grid(
      card(
        "Sign-ups and interviews",
        lineChart({
          title: "Per day",
          days: dayList,
          series: [
            { name: "Sign-ups", values: per.map((d) => d.signups) },
            { name: "Interviews started", values: per.map((d) => d.interviews) },
          ],
        }),
      ),
      card(
        "People and visitors",
        lineChart({
          title: "Per day",
          days: dayList,
          series: [
            { name: "Active people", values: per.map((d) => d.activePeople) },
            { name: "Visitors", values: per.map((d) => d.visitors) },
          ],
          note: "From the site's usage counts, which are kept per UTC day.",
        }),
      ),
    ),
    grid(
      card(
        "Accounts",
        table({
          caption: "Accounts by kind",
          columns: [
            { label: "Kind", cell: (r) => h("a", { href: href("accounts", { filter: r.filter }) }, r.label) },
            { label: "Accounts", num: true, cell: (r) => f.num(r.count) },
          ],
          rows: [
            { label: "Members", filter: "members", count: counts.members },
            { label: "Staff", filter: "staff", count: counts.staff },
            { label: "Test accounts (@example.invalid)", filter: "test", count: counts.test },
            { label: "Email not checked", filter: "unverified", count: counts.unverified },
            { label: "Welcome not done", filter: "no-welcome", count: counts.noWelcome },
            { label: "Current Terms not accepted", filter: "no-terms", count: counts.noTerms },
            { label: "Company screen candidates", filter: "candidates", count: counts.candidates },
          ],
        }),
      ),
      card(
        "Newest accounts",
        table({
          caption: "Newest accounts",
          columns: [
            { label: "Email", cell: (r) => personLink(r) },
            { label: "Joined", nowrap: true, cell: (r) => f.dateTime(r.joinedAt) },
          ],
          rows: data.recentAccounts,
          empty: "No accounts yet.",
        }),
      ),
    ),
    card(
      "Recent interviews with problems",
      interviewTable(data.recentProblems, { caption: "Recent interviews with problems", empty: `None ${inPeriod}.` }),
      data.recentProblems.length ? h("p", null, h("a", { href: href("interviews", { days, problems: 1 }) }, "All interviews with problems")) : null,
    ),
  );
}
