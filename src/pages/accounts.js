import { h } from "../dom.js";
import * as f from "../format.js";
import { href } from "../router.js";
import { button, field, filters, formDialog, pageHeader, pager, select, showSecretOnce, table } from "../ui.js";
import { accountTags, pageFrom, termsText } from "./common.js";

const FILTERS = [
  ["members", "Members"],
  ["all", "Everyone"],
  ["staff", "Staff"],
  ["test", "Test accounts"],
  ["unverified", "Email not checked"],
  ["no-welcome", "Welcome not done"],
  ["no-terms", "Current Terms not accepted"],
  ["candidates", "Company screen candidates"],
];

const COUNT_KEYS = { members: "members", staff: "staff", test: "test", unverified: "unverified", "no-welcome": "noWelcome", "no-terms": "noTerms", candidates: "candidates" };

const SORTS = [
  ["newest", "Newest first"],
  ["oldest", "Oldest first"],
  ["last-sign-in", "Last signed in"],
  ["email", "Email, A to Z"],
  ["most-interviews", "Most interviews"],
];

export function summary(node) {
  return node.querySelector(".pager-count")?.textContent || "";
}

export async function makeTestAccount(api) {
  const made = await formDialog({
    title: "Make a test account",
    intro: "A member account at <name>@example.invalid, its email already checked. Its password is shown once.",
    fields: [
      { name: "name", label: "Name before @example.invalid", hint: "3 to 40 lowercase letters, digits and dashes. Left empty, one is made up.", maxlength: 40 },
      { name: "firstName", label: "First name", maxlength: 60, value: "Test" },
      { name: "credits", label: "Credits to start with", type: "number", min: 0, max: 1000, value: "0" },
      { name: "skipWelcome", label: "Skip the welcome steps", type: "checkbox", value: true },
      { name: "acceptTerms", label: "Accept the current Terms for it", type: "checkbox", value: true },
    ],
    submitLabel: "Make the account",
    submit: (values) =>
      api.post("test-accounts", {
        name: values.name || undefined,
        firstName: values.firstName,
        credits: Number(values.credits || 0),
        skipWelcome: values.skipWelcome,
        acceptTerms: values.acceptTerms,
      }),
  });
  if (!made) return null;
  await showSecretOnce({
    title: "Test account made",
    lines: [`${made.account.email} is ready. Copy the password now: this is the only time it is shown, and it isn't kept anywhere.`],
    label: "Password",
    secret: made.password,
  });
  return made.account;
}

export async function render({ api, params, go, staff }) {
  const q = (params.get("q") || "").slice(0, 200);
  const filter = FILTERS.some(([k]) => k === params.get("filter")) ? params.get("filter") : "members";
  const sort = SORTS.some(([k]) => k === params.get("sort")) ? params.get("sort") : "newest";
  const page = pageFrom(params);
  const data = await api.get("accounts", { q, filter, sort, page });
  const counts = data.counts || {};
  const query = { q, filter, sort };

  const search = h("input", { type: "search", id: "filter-q", name: "q", value: q, autocomplete: "off", spellcheck: "false" });
  const searchForm = h(
    "form",
    { role: "search", class: "search", "aria-label": "Accounts" },
    field("filter-q", "Email or name", search),
    h("button", { type: "submit", class: "btn btn-secondary", id: "filter-q-go" }, "Search"),
  );
  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    go("accounts", { ...query, q: search.value.trim(), page: undefined });
  });

  const filterOptions = FILTERS.map(([key, label]) => [key, COUNT_KEYS[key] && counts[COUNT_KEYS[key]] !== undefined ? `${label} (${f.num(counts[COUNT_KEYS[key]])})` : label]);

  const actions = staff.isSuperuser
    ? h(
        "div",
        { class: "actions" },
        button(
          "Make a test account",
          async () => {
            const made = await makeTestAccount(api);
            if (made) go(`accounts/${made.id}`);
          },
          { kind: "primary", id: "make-test-account" },
        ),
      )
    : null;

  return h(
    "div",
    null,
    pageHeader("Accounts", `${f.num(counts.members)} members, ${f.num(counts.staff)} staff, ${f.num(counts.test)} test accounts.`),
    actions,
    filters(
      searchForm,
      field("filter-show", "Show", select("filter-show", filterOptions, filter, (value) => go("accounts", { ...query, filter: value }))),
      field("filter-sort", "Order", select("filter-sort", SORTS, sort, (value) => go("accounts", { ...query, sort: value }))),
    ),
    h(
      "div",
      { class: "card" },
      table({
        caption: "Accounts",
        empty: q ? `No account matches "${q}".` : "No accounts here.",
        rows: data.rows,
        columns: [
          { label: "Email", wide: true, cell: (r) => [h("a", { href: href(`accounts/${r.id}`), class: "email" }, r.email), accountTags(r)] },
          { label: "Joined", nowrap: true, cell: (r) => f.dateOnly(r.joinedAt) },
          { label: "Email checked", cell: (r) => (r.emailVerified ? "Yes" : "No") },
          { label: "Last sign-in", nowrap: true, cell: (r) => (r.lastSignInAt ? f.ago(r.lastSignInAt) : "Never") },
          { label: "Welcome", cell: (r) => (r.welcomeDoneAt ? "Done" : "Not done") },
          { label: "Terms", cell: termsText },
          { label: "Credits", num: true, cell: (r) => f.num(r.credits) },
          { label: "Resumes", num: true, cell: (r) => f.num(r.resumes) },
          { label: "Interviews", num: true, cell: (r) => f.num(r.interviews) },
          { label: "Last interview", nowrap: true, cell: (r) => (r.lastInterviewAt ? f.dateOnly(r.lastInterviewAt) : null) },
        ],
      }),
      pager(data, (n) => href("accounts", { ...query, page: n }), "account"),
    ),
  );
}
