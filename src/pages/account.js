import { ApiError } from "../api.js";
import { announce, h } from "../dom.js";
import * as f from "../format.js";
import { href } from "../router.js";
import { button, card, confirmAction, errorBox, facts, formDialog, grid, notice, pageHeader, showSecretOnce, table, yesNo } from "../ui.js";
import { accountTags, interviewTable, termsText } from "./common.js";

const TWO_FACTOR = { totp: "Authenticator app", recovery_codes: "Recovery codes", webauthn: "Security key or passkey" };

function actionsFor(account, { api, staff, reload, go }) {
  if (!staff.isSuperuser) return null;
  const problems = h("div");
  const fail = (error) => {
    problems.replaceChildren(errorBox(error));
    problems.querySelector("[role=alert]")?.focus?.();
  };
  const run = async (work, done) => {
    try {
      const result = await work();
      if (done) announce(typeof done === "function" ? done(result) : done);
      reload();
    } catch (error) {
      fail(error);
    }
  };
  const credits = button("Add or take away credits", async () => {
    const result = await formDialog({
      title: "Credits",
      intro: `${account.email} has ${f.plural(account.credits, "credit")}. A negative number takes credits away.`,
      fields: [
        { name: "delta", label: "Credits to add", type: "number", min: -1000, max: 1000, required: true, hint: "From -1,000 to 1,000, not 0." },
        { name: "reason", label: "Reason", required: true, maxlength: 200, hint: "Kept in the account's ledger, after \"staff:\"." },
      ],
      submitLabel: "Save",
      submit: (values) => api.post(`accounts/${account.id}/credits`, { delta: Number(values.delta), reason: values.reason }),
    });
    if (result) {
      announce(`Credits now ${f.num(result.credits)}.`);
      reload();
    }
  });
  const list = [credits];
  if (!account.emailVerified) {
    list.push(
      button("Mark email checked", async () => {
        const ok = await confirmAction({
          title: "Mark the email checked?",
          lines: [`${account.email} will count as checked, as if its owner had clicked the link we sent.`],
          tick: "I know this address belongs to its owner.",
          confirmLabel: "Mark checked",
        });
        if (ok) run(() => api.post(`accounts/${account.id}/verify-email`), "Email marked checked.");
      }),
    );
  }
  list.push(
    button("Sign out everywhere", async () => {
      const ok = await confirmAction({
        title: "Sign this account out everywhere?",
        lines: [`Every open sign-in of ${account.email} ends now, on every device. They can sign in again.`],
        tick: "Sign them out.",
        confirmLabel: "Sign out everywhere",
        danger: true,
      });
      if (ok) run(() => api.post(`accounts/${account.id}/sign-out`), (r) => (r?.ended ? `Ended ${f.plural(r.ended, "open sign-in")}.` : "It had no open sign-ins."));
    }),
  );
  if (account.test) {
    list.push(
      button("New password", async () => {
        const ok = await confirmAction({
          title: "Give this test account a new password?",
          lines: [`The old password of ${account.email} stops working, and its open sign-ins end.`],
          tick: "Make a new password.",
          confirmLabel: "Make a new password",
        });
        if (!ok) return;
        try {
          const made = await api.post(`accounts/${account.id}/password`);
          await showSecretOnce({
            title: "New password",
            lines: [`Copy it now: this is the only time it is shown, and it isn't kept anywhere.`],
            label: `Password for ${account.email}`,
            secret: made.password,
          });
        } catch (error) {
          fail(error);
        }
      }),
      button(
        "Delete test account",
        async () => {
          const ok = await confirmAction({
            title: "Delete this test account?",
            lines: [`${account.email} and everything in it go for good: ${f.plural(account.interviews, "interview")}, ${f.plural(account.resumes, "resume")}, its credits and jobs. This can't be undone.`],
            tick: `Delete ${account.email} for good.`,
            confirmLabel: "Delete for good",
            danger: true,
          });
          if (!ok) return;
          try {
            const result = await api.del(`accounts/${account.id}`);
            announce(`Deleted ${result.email}.`);
            go("accounts", { filter: "test" });
          } catch (error) {
            fail(error);
          }
        },
        { kind: "danger" },
      ),
    );
  }
  return h("div", null, problems, h("div", { class: "actions" }, list));
}

export async function render(ctx) {
  const { api, id } = ctx;
  let a;
  try {
    a = await api.get(`accounts/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return h("div", null, pageHeader("No such account"), h("p", null, h("a", { href: href("accounts") }, "Back to accounts")));
    throw error;
  }
  const signIns = a.signIns || {};
  const billing = a.billing || {};
  const learning = a.learning || {};
  const loops = Object.entries(a.loops || {});
  const apps = Object.entries(a.applications || {});

  return h(
    "div",
    null,
    h("p", { class: "muted" }, h("a", { href: href("accounts") }, "Accounts")),
    pageHeader(h("span", { class: "email" }, a.email), [a.firstName, accountTags(a)?.textContent].filter(Boolean).join(" · ")),
    actionsFor(a, ctx),
    a.test ? notice("A test account: only test accounts can be given a password or deleted here.") : null,
    card(
      "Account",
      facts([
        ["Joined", f.dateTime(a.joinedAt)],
        ["Email checked", yesNo(a.emailVerified)],
        ["Last sign-in", a.lastSignInAt ? f.dateTime(a.lastSignInAt) : "Never"],
        ["Last seen", a.lastSeenAt ? f.dateTime(a.lastSeenAt) : null],
        ["Welcome done", a.welcomeDoneAt ? f.dateTime(a.welcomeDoneAt) : "Not done"],
        ["Terms", termsText(a)],
        ["Open sign-ins", f.num(signIns.open)],
        ["Two-factor", (signIns.twoFactor || []).map((t) => TWO_FACTOR[t] || f.words(t)).join(", ") || "None"],
        ["Signs in with", (signIns.providers || []).map((p) => f.words(p)).join(", ") || "Email and password"],
        ["GitHub", a.links?.github ? `Connected (${a.links.github})` : "Not connected"],
        ["LinkedIn", a.links?.linkedin ? "Connected" : "Not connected"],
        ["Credits", f.num(a.credits)],
        ["Interviews", f.num(a.interviews)],
        ["Resumes", f.num(a.resumes)],
        ["Account id", h("span", { class: "mono" }, a.id)],
      ]),
    ),
    card("Interviews", interviewTable(a.interviewList || [], { caption: `Interviews of ${a.email}`, withUser: false, empty: "No interviews yet." }), loops.length ? h("p", { class: "muted" }, `Interview loops: ${loops.map(([k, n]) => `${f.words(k)} ${n}`).join(", ")}.`) : null),
    grid(
      card(
        "Credits and plan",
        facts([
          ["Standing credits", f.num(billing.standing)],
          ["Plan", billing.subscription ? `${f.words(billing.subscription.plan)} (${billing.subscription.interval}), ${billing.subscription.status}` : "None"],
          billing.subscription ? ["Plan renews or ends", `${f.dateOnly(billing.subscription.periodEnd)}${billing.subscription.cancelAtPeriodEnd ? ", cancelled" : ""}`] : null,
          ...(billing.periods || []).map((p) => [`Plan credits until ${f.dateOnly(p.to)}`, f.num(p.left)]),
        ]),
        table({
          caption: "Ledger, newest first",
          captionVisible: true,
          empty: "No credit changes.",
          rows: billing.ledger || [],
          columns: [
            { label: "When", nowrap: true, cell: (r) => f.dateTime(r.at) },
            { label: "Change", num: true, cell: (r) => f.signed(r.delta) },
            { label: "Kind", cell: (r) => f.words(r.kind) },
            { label: "Pool", cell: (r) => f.words(r.pool) },
            { label: "Reason", cell: (r) => (r.sessionId ? h("a", { href: href(`interviews/${r.sessionId}`) }, r.reason || "interview") : r.reason) },
          ],
        }),
      ),
      card(
        "Resumes",
        h("p", { class: "muted" }, "What each resume is, never what it says."),
        table({
          caption: "Resumes",
          empty: "No resumes.",
          rows: a.resumeList || [],
          columns: [
            { label: "Name", cell: (r) => (r.primary ? `${r.name} (main)` : r.name) },
            { label: "Aimed at", cell: (r) => r.targetTitle },
            { label: "From", cell: (r) => f.words(r.source) },
            { label: "Size", num: true, cell: (r) => f.bytes(r.sizeBytes) },
            { label: "Read by", cell: (r) => f.words(r.generator) },
            { label: "Added", nowrap: true, cell: (r) => f.dateOnly(r.createdAt) },
          ],
        }),
      ),
    ),
    grid(
      card(
        "Jobs",
        table({
          caption: "Prep jobs",
          captionVisible: true,
          empty: "No prep jobs.",
          rows: a.prepJobs || [],
          columns: [
            { label: "Job", cell: (r) => r.title },
            { label: "Company", cell: (r) => r.company },
            { label: "Added", nowrap: true, cell: (r) => f.dateOnly(r.createdAt) },
            { label: "Prep build", cell: (r) => f.words(r.build) },
            { label: "Archived", cell: (r) => (r.archivedAt ? f.dateOnly(r.archivedAt) : "No") },
          ],
        }),
        facts([
          ["Job applications", apps.length ? apps.map(([stage, n]) => `${f.words(stage)} ${n}`).join(", ") : "None"],
          ["Job alerts", f.num(a.alerts)],
        ]),
      ),
      card(
        "Learning and companies",
        facts([
          ["Guides read", f.num(learning.guidesRead)],
          ["Questions tracked", f.num(learning.questionsTracked)],
          ["Check-ins", f.num(learning.checkIns)],
          ["Companies", (a.companies || []).map((c) => `${c.org} (${f.words(c.role)})`).join(", ") || "None"],
        ]),
      ),
    ),
  );
}
