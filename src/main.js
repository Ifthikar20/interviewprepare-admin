// The app: sign-in, the frame (top bar, navigation, main) and the pages, one per address.

import { ApiError, createApi } from "./api.js";
import { clearSession, finishSignIn, loadSession, SIGN_IN_ERRORS, startSignIn } from "./auth.js";
import { loadConfig } from "./config.js";
import { announce, h } from "./dom.js";
import * as f from "./format.js";
import * as account from "./pages/account.js";
import * as accounts from "./pages/accounts.js";
import * as billing from "./pages/billing.js";
import * as companies from "./pages/companies.js";
import * as interview from "./pages/interview.js";
import * as interviews from "./pages/interviews.js";
import * as jobs from "./pages/jobs.js";
import * as overview from "./pages/overview.js";
import * as system from "./pages/system.js";
import * as usage from "./pages/usage.js";
import { href, parseRoute } from "./router.js";
import { button, errorBox, pageHeader } from "./ui.js";

const PAGES = [
  { path: "", label: "Overview", page: overview },
  { path: "accounts", label: "Accounts", page: accounts, detail: account },
  { path: "interviews", label: "Interviews", page: interviews, detail: interview },
  { path: "usage", label: "Usage", page: usage },
  { path: "jobs", label: "Jobs and resumes", page: jobs },
  { path: "billing", label: "Billing", page: billing },
  { path: "companies", label: "Companies", page: companies },
  { path: "system", label: "System", page: system },
];

const app = document.getElementById("app");
const state = { config: null, session: null, api: null, main: null, nav: null, lastKey: null, seq: 0, cache: new Map() };

function signedOut(reason) {
  clearSession();
  state.session = null;
  state.cache.clear();
  showSignIn(reason);
}

function showSignIn(errorCode) {
  const message = errorCode ? SIGN_IN_ERRORS[errorCode] || SIGN_IN_ERRORS.invalid_request : null;
  const site = state.config ? new URL(state.config.apiBase).host : "the site";
  const go = button("Sign in", () => startSignIn(state.config.apiBase, window.location.hash), { kind: "primary" });
  const main = h(
    "main",
    { id: "main", tabindex: "-1", class: "signin" },
    h("h1", { tabindex: "-1" }, "JobPrepping admin"),
    message ? h("div", { class: "notice notice-error", role: "alert" }, h("p", null, message)) : null,
    h("ol", null, h("li", null, `Sign in on ${site} with a staff account and two-factor.`), h("li", null, "You come back here, signed in for up to 8 hours in this tab.")),
    go,
  );
  app.replaceChildren(main);
  document.title = "Sign in · JobPrepping admin";
  (message ? main.querySelector("h1") : go)?.focus();
}

function frame() {
  const staff = state.session.staff;
  const site = new URL(state.config.apiBase).host;
  const navList = h(
    "ul",
    null,
    PAGES.map((p) => h("li", null, h("a", { href: href(p.path), dataset: { path: p.path } }, p.label))),
  );
  const signOut = button("Sign out", async () => {
    try {
      await state.api.del("session");
    } catch {
      // signed out here either way
    }
    signedOut(null);
    announce("Signed out.");
  });
  const skip = h("a", { class: "skip", href: "#main" }, "Skip to content");
  skip.addEventListener("click", (event) => {
    event.preventDefault();
    state.main.focus();
  });
  state.nav = h("nav", { class: "nav", "aria-label": "Pages" }, navList);
  state.main = h("main", { id: "main", tabindex: "-1" });
  app.replaceChildren(
    skip,
    h(
      "header",
      { class: "topbar" },
      h("p", { class: "brand" }, "JobPrepping admin", h("span", { class: "brand-site" }, site)),
      h(
        "p",
        { class: "who" },
        h("span", null, "Signed in as ", h("strong", null, staff.email), staff.isSuperuser ? " (superuser)" : " (staff, read only)"),
        h("span", null, `until ${f.timeOnly(state.session.expiresAt)}`),
        signOut,
      ),
    ),
    h("div", { class: "layout" }, state.nav, state.main),
  );
}

function pick(parts) {
  const [first = "", second] = parts;
  const entry = PAGES.find((p) => p.path === first);
  if (!entry) return null;
  if (second !== undefined) return entry.detail ? { entry, page: entry.detail, id: second } : null;
  return { entry, page: entry.page, id: null };
}

async function route() {
  if (!state.session) return;
  if (window.location.hash === "#main") return;
  const { parts, params } = parseRoute(window.location.hash);
  const found = pick(parts);
  for (const a of state.nav.querySelectorAll("a")) {
    if (found && a.dataset.path === found.entry.path) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  const key = found ? `${found.entry.path}/${found.id ?? ""}` : "missing";
  const samePage = key === state.lastKey;
  const focusedId = samePage && document.activeElement && state.main.contains(document.activeElement) ? document.activeElement.id : null;
  state.lastKey = key;
  const seq = ++state.seq;
  if (!found) {
    state.main.replaceChildren(pageHeader("Not found"), h("p", null, h("a", { href: href("") }, "Back to the overview")));
    document.title = "Not found · JobPrepping admin";
    state.main.querySelector("h1").focus();
    return;
  }
  state.main.setAttribute("aria-busy", "true");
  state.main.classList.add("is-loading");
  const ctx = {
    api: state.api,
    params,
    id: found.id,
    staff: state.session.staff,
    site: state.config.apiBase,
    cache: state.cache,
    go: (path, query) => {
      window.location.hash = href(path, query);
    },
    reload: () => route(),
  };
  try {
    const node = await found.page.render(ctx);
    if (seq !== state.seq) return;
    state.main.replaceChildren(node);
    const title = state.main.querySelector("h1")?.textContent || found.entry.label;
    document.title = `${title} · JobPrepping admin`;
    const again = focusedId ? document.getElementById(focusedId) : null;
    if (again) again.focus();
    else if (!samePage) state.main.querySelector("h1")?.focus();
    if (samePage && typeof found.page.summary === "function") announce(found.page.summary(node));
  } catch (error) {
    if (seq !== state.seq) return;
    if (error instanceof ApiError && error.status === 401) return;
    state.main.replaceChildren(pageHeader(found.entry.label), errorBox(error, () => route()));
    state.main.querySelector("h1")?.focus();
  } finally {
    if (seq === state.seq) {
      state.main.removeAttribute("aria-busy");
      state.main.classList.remove("is-loading");
    }
  }
}

async function boot() {
  try {
    state.config = await loadConfig();
  } catch (error) {
    app.replaceChildren(h("main", { id: "main", class: "signin" }, h("h1", null, "JobPrepping admin"), errorBox(error)));
    return;
  }
  const result = await finishSignIn(state.config.apiBase);
  if (result && result.error) {
    showSignIn(result.error);
    return;
  }
  state.session = loadSession();
  if (!state.session) {
    showSignIn(null);
    return;
  }
  f.setZone(state.session.staff.timeZone);
  state.api = createApi(state.config.apiBase, () => state.session?.key, () => signedOut("signed_out"));
  if (result && result.ok && result.returnTo && result.returnTo.startsWith("#/")) {
    window.history.replaceState(null, "", `${window.location.pathname}${result.returnTo}`);
  }
  frame();
  window.addEventListener("hashchange", route);
  // The key ends on its own: sign out on time instead of failing on the next click.
  const left = new Date(state.session.expiresAt).getTime() - Date.now();
  if (left > 0 && left < 2 ** 31) setTimeout(() => signedOut("signed_out"), left);
  await route();
  if (result && result.ok) announce(`Signed in as ${state.session.staff.email}.`);
}

boot();
