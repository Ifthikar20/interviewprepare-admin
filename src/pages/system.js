import { lineChart } from "../charts.js";
import { h } from "../dom.js";
import * as f from "../format.js";
import { href } from "../router.js";
import { card, facts, filters, grid, onOff, pageHeader, periodField, status, table, tiles } from "../ui.js";
import { daysFrom, periodText } from "./common.js";

const SPEND = { grading: "Grading", metrics: "Delivery metrics", tailoring: "Tailored questions", resumes: "Reading resumes", assistant: "Job Bean assistant", coaching: "Coaching notes" };

function stateCounts(states) {
  const entries = Object.entries(states || {});
  if (!entries.length) return "Empty";
  return entries.map(([k, n]) => `${f.words(k)} ${f.num(n)}`).join(", ");
}

function switchValue(value) {
  if (typeof value === "boolean") return onOff(value);
  if (typeof value === "number") return f.num(value);
  return value === null || value === undefined || value === "" ? null : h("span", { class: "mono" }, String(value));
}

export async function render({ api, params, go }) {
  const days = daysFrom(params, 14);
  const sys = await api.get("system", { days });
  const ver = sys.versions;
  const server = ver.server || {};
  const web = ver.webProbe || {};
  const health = sys.health;
  const spend = sys.aiSpend;
  const running = server.running;

  return h(
    "div",
    null,
    pageHeader("System", `As of ${f.dateTime(sys.now)}.`),
    grid(
      card(
        "Health",
        h(
          "p",
          null,
          !health.ok
            ? status("critical", "Something needs a look.")
            : web.ok
              ? status("good", "Everything answers.")
              : status("warning", "The API answers, the web app didn't."),
        ),
        health.problems.length ? h("ul", null, health.problems.map((p) => h("li", null, p))) : null,
        facts([
          ["Database", health.database.ok ? `Answers in ${f.num(health.database.ms)} ms (${health.database.vendor})` : "Doesn't answer"],
          ["Worker last seen", f.secsAgo(health.workerSeenSecsAgo) || "Never"],
          ["Stale-interview sweep last finished", f.secsAgo(health.sweepFinishedSecsAgo) || "Never"],
          ["Web app", web.ok ? `Answers in ${f.num(web.ms)} ms` : `Doesn't answer${web.status ? ` (${web.status})` : ""}`],
        ]),
      ),
      card(
        "Versions",
        facts([
          ["API", ver.api ? h("span", { class: "mono" }, ver.api) : "Not known: the API image doesn't name its tag"],
          ["Web", ver.web ? h("span", { class: "mono" }, ver.web) : "Not known: the web didn't answer"],
          ["Last deployed", ver.deployed?.deployedAt ? f.dateTime(ver.deployed.deployedAt) : server.shared ? "Not written yet" : "Not shared by the server yet"],
          ver.deployed?.api && ver.deployed.api !== ver.api ? ["API tag deployed", h("span", { class: "mono" }, ver.deployed.api)] : null,
          ver.deployed?.web && ver.deployed.web !== ver.web ? ["Web tag deployed", h("span", { class: "mono" }, ver.deployed.web)] : null,
          ["API process", `${sys.process.host}, up since ${f.dateTime(sys.process.since)}`],
          ["Python and Django", `${sys.process.python}, Django ${sys.process.django}${sys.process.debug ? ", development mode" : ""}`],
        ]),
      ),
    ),
    card(
      "Running on the server",
      running === null || running === undefined
        ? h("p", { class: "empty" }, "The server doesn't share this yet (it needs the instance files from this release, docs/staff-api.md).")
        : table({
            caption: "Commands running on the server",
            empty: "Nothing: no deploy, release or manage command is running.",
            rows: running,
            columns: [
              { label: "Command", cell: (r) => r.command },
              { label: "What", cell: (r) => r.detail },
              { label: "Since", nowrap: true, cell: (r) => [f.dateTime(r.startedAt), r.probablyStale ? h("span", { class: "tags" }, "Probably ended without saying so") : null] },
            ],
          }),
      h(
        "p",
        { class: "hint" },
        "Right now: ",
        `${f.num(sys.rightNow.liveCalls)} live calls, ${f.num(sys.rightNow.liveScreens)} company screens live`,
        Object.keys(sys.rightNow.interviews || {}).length ? `, interviews ${stateCounts(sys.rightNow.interviews).toLowerCase()}` : "",
        ".",
      ),
    ),
    grid(
      card(
        "Background worker",
        table({
          caption: "Worker processes",
          captionVisible: true,
          empty: "No worker has reported.",
          rows: sys.workers.processes,
          columns: [
            { label: "Worker", cell: (w) => h("span", { class: "mono" }, w.name) },
            { label: "Last seen", nowrap: true, cell: (w) => f.secsAgo(w.seenSecsAgo) },
            { label: "State", cell: (w) => (w.alive ? status("good", "Alive") : status("warning", "Quiet")) },
          ],
        }),
        sys.workers.pausedQueues.length ? h("p", null, status("warning", `Paused queues: ${sys.workers.pausedQueues.join(", ")}`)) : null,
        table({
          caption: "Queues",
          captionVisible: true,
          rows: sys.queues,
          columns: [
            { label: "Queue", cell: (q) => q.queue },
            { label: "What's in it", cell: (q) => stateCounts(q.states) },
          ],
        }),
      ),
      card(
        "Periodic tasks",
        table({
          caption: "Periodic tasks",
          empty: "No periodic task has run.",
          rows: sys.workers.tasks,
          columns: [
            { label: "Task", cell: (t) => h("span", { class: "mono" }, t.name) },
            { label: "Last run", nowrap: true, cell: (t) => f.ago(t.lastStartedAt) },
            { label: "Result", cell: (t) => (t.running ? status("neutral", "Running") : t.ok ? status("good", "Fine") : status("critical", t.error || "Failed")) },
          ],
        }),
      ),
    ),
    h("h2", null, "AI spend"),
    filters(periodField(days, (n) => go("system", { days: n }))),
    tiles([
      { label: "In all", value: f.usd(spend.total), sub: periodText(spend.period) },
      ...Object.entries(spend.totals).map(([k, amount]) => ({ label: SPEND[k] || f.words(k), value: f.usd(amount) })),
    ]),
    card(
      "AI spend per day",
      lineChart({
        title: "Every AI call, per day",
        days: spend.perDay.map((d) => d.day),
        series: [{ name: "Spend", values: spend.perDay.map((d) => Object.keys(SPEND).reduce((sum, k) => sum + (Number(d[k]) || 0), 0)) }],
        format: (x) => f.usd(x),
        integer: false,
      }),
    ),
    grid(
      card(
        "What failed lately",
        table({
          caption: "Gradings that failed",
          captionVisible: true,
          empty: "None.",
          rows: sys.failures.grading,
          columns: [
            { label: "Interview", cell: (r) => h("a", { href: href(`interviews/${r.sessionId}`) }, f.dateTime(r.at)) },
            { label: "Tries", num: true, cell: (r) => f.num(r.attempts) },
            { label: "Error", cell: (r) => (r.error ? h("span", { class: "mono" }, r.error) : null) },
          ],
        }),
        table({
          caption: "Delivery metrics that failed",
          captionVisible: true,
          empty: "None.",
          rows: sys.failures.metrics,
          columns: [
            { label: "Interview", cell: (r) => h("a", { href: href(`interviews/${r.sessionId}`) }, f.dateTime(r.at)) },
            { label: "Tries", num: true, cell: (r) => f.num(r.attempts) },
            { label: "Error", cell: (r) => (r.error ? h("span", { class: "mono" }, r.error) : null) },
          ],
        }),
        table({
          caption: "Tailored questions that failed",
          captionVisible: true,
          empty: "None.",
          rows: sys.failures.tailoring,
          columns: [
            { label: "When", nowrap: true, cell: (r) => f.dateTime(r.at) },
            { label: "Role", cell: (r) => r.roleId },
            { label: "Error", cell: (r) => (r.error ? h("span", { class: "mono" }, r.error) : null) },
          ],
        }),
        table({
          caption: "Prep builds that failed",
          captionVisible: true,
          empty: "None.",
          rows: sys.failures.prepBuilds,
          columns: [
            { label: "When", nowrap: true, cell: (r) => f.dateTime(r.at) },
            { label: "Job", cell: (r) => r.job },
            { label: "Error", cell: (r) => (r.error ? h("span", { class: "mono" }, r.error) : null) },
          ],
        }),
      ),
      card(
        "Switches",
        table({
          caption: "Switches on the site",
          rows: sys.switches,
          columns: [
            { label: "Switch", cell: (r) => r.name },
            { label: "Set to", cell: (r) => switchValue(r.value) },
          ],
        }),
      ),
    ),
  );
}
