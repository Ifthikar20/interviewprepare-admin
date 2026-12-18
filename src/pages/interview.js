import { ApiError } from "../api.js";
import { announce, h } from "../dom.js";
import * as f from "../format.js";
import { href } from "../router.js";
import { button, card, confirmAction, errorBox, facts, grid, pageHeader, status, table, yesNo } from "../ui.js";
import { lengthCell, personLink, PROBLEMS, roleCell, scoreCell, STATUS_WORDS } from "./common.js";

const END_REASONS = { agent_end: "The interviewer ended it", user_end: "The candidate ended it", cancelled_early: "Cancelled before it began", failed_to_connect: "The call never connected" };

export async function render({ api, id, staff, reload }) {
  let r;
  try {
    r = await api.get(`interviews/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return h("div", null, pageHeader("No such interview"), h("p", null, "Only practice interviews are shown here. ", h("a", { href: href("interviews") }, "Back to interviews")));
    throw error;
  }
  const g = r.grading;
  const problems = h("div");
  const regrade =
    staff.isSuperuser && r.canRegrade
      ? button(
          "Grade it again",
          async () => {
            const ok = await confirmAction({
              title: "Grade this interview again?",
              lines: ["It goes back in the grading queue now. Grading costs an AI call."],
              tick: "Grade it again.",
              confirmLabel: "Grade again",
            });
            if (!ok) return;
            try {
              await api.post(`interviews/${r.id}/regrade`);
              announce("Back in the grading queue.");
              reload();
            } catch (error) {
              problems.replaceChildren(errorBox(error));
            }
          },
          { kind: "primary" },
        )
      : null;
  const title = [roleCell(r) || "Interview", r.company ? `at ${r.company}` : null].filter(Boolean).join(" ");

  return h(
    "div",
    null,
    h("p", { class: "muted" }, h("a", { href: href("interviews") }, "Interviews")),
    pageHeader(title, f.dateTime(r.startedAt || r.createdAt)),
    problems,
    r.problem ? h("p", null, status("critical", PROBLEMS[r.problem] || f.words(r.problem))) : null,
    regrade ? h("div", { class: "actions" }, regrade) : null,
    grid(
      card(
        "Interview",
        facts([
          ["Person", personLink(r.user)],
          ["Status", STATUS_WORDS[r.status] || f.words(r.status)],
          ["How it ended", END_REASONS[r.endReason] || f.words(r.endReason)],
          ["Type", r.type],
          ["Booked", r.minutes ? `${r.minutes} min` : null],
          ["Call time", lengthCell(r)],
          ["Sittings", f.num(r.sittings)],
          ["Reconnects", f.num(r.reconnects)],
          ["Coached", yesNo(r.coached)],
          ["Loop", r.loop ? `Round ${r.loop.round}${r.loop.rounds ? ` of ${r.loop.rounds}` : ""}` : "No"],
          ["Credits", f.num(r.credits)],
          ["Made", f.dateTime(r.createdAt)],
          ["Started", f.dateTime(r.startedAt)],
          ["Ended", f.dateTime(r.endedAt)],
          r.pausedAt ? ["Paused", `${f.dateTime(r.pausedAt)}${r.pauseReason ? `, ${f.words(r.pauseReason)}` : ""}`] : null,
          ["Transcript deleted", r.transcriptsDeletedAt ? f.dateTime(r.transcriptsDeletedAt) : "Not yet"],
          ["Questions", h("span", { class: "mono" }, `${r.paperId} ${r.paperVersion || ""}`.trim())],
          ["Interview id", h("span", { class: "mono" }, r.id)],
        ]),
      ),
      card(
        "Grading",
        g
          ? facts([
              ["Result", scoreCell(r.score)],
              ["Recommendation", f.words(g.recommendation)],
              ["Coverage", g.coverage === null || g.coverage === undefined ? null : `${Math.round(g.coverage * 100)}%`],
              ["State", f.words(g.state)],
              ["Attempts", f.num(g.attempts)],
              ["Can be retried", yesNo(g.retryable)],
              ["Model", g.model],
              ["Grader version", g.version],
              ["AI cost", f.usd(g.costUsd)],
              ["Queued", f.dateTime(g.createdAt)],
              ["Started", f.dateTime(g.startedAt)],
              ["Finished", f.dateTime(g.finishedAt)],
              g.nextAttemptAt ? ["Next try", f.dateTime(g.nextAttemptAt)] : null,
              ["Seen by them", g.seenAt ? f.dateTime(g.seenAt) : "Not yet"],
              g.error ? ["Error", h("span", { class: "mono" }, g.error)] : null,
            ])
          : h("p", { class: "empty" }, "Not graded."),
      ),
    ),
    grid(
      card(
        "Calls",
        table({
          caption: "Calls",
          empty: "No calls recorded.",
          rows: r.calls || [],
          columns: [
            { label: "Call", cell: (c) => `Call ${c.seq}` },
            { label: "Started", nowrap: true, cell: (c) => f.dateTime(c.startedAt) },
            { label: "Ended", nowrap: true, cell: (c) => f.dateTime(c.endedAt) },
            { label: "Length", num: true, cell: (c) => f.duration(c.secs) },
            { label: "Transcript from", cell: (c) => f.words(c.transcript) },
            { label: "Cost", num: true, cell: (c) => f.usd(c.costUsd) },
          ],
        }),
      ),
      card(
        "What happened",
        table({
          caption: "Events, by kind",
          empty: "No events.",
          rows: Object.entries(r.events || {}),
          columns: [
            { label: "Event", cell: ([k]) => h("span", { class: "mono" }, k) },
            { label: "Times", num: true, cell: ([, n]) => f.num(n) },
          ],
        }),
      ),
    ),
  );
}
