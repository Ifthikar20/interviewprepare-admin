// Signing in: an authorization code with PKCE (docs/staff-api.md in the site's repository).
// The site's own sign-in page (with its two-factor step) does the signing in; this app only ever
// holds the short-lived key it gets back, in this tab's sessionStorage.

const PENDING = "jp-admin:pending";
const SESSION = "jp-admin:session";
const PENDING_MAX_MS = 15 * 60 * 1000;

export const SIGN_IN_ERRORS = {
  not_staff: "That account isn't staff. Sign in with a staff account, or ask a superuser to make yours staff.",
  mfa_missing: "Staff need an authenticator app. Add one on the site's Account page, under Two-factor authentication, then sign in again.",
  invalid_request: "The site didn't accept the sign-in request. Try again.",
  state: "That sign-in was started somewhere else or has expired. Try again.",
  invalid_code: "The sign-in code had expired or was already used. Try again.",
  unreachable: "The site didn't answer. Check this app's address is in STAFF_APP_ORIGINS on the site.",
  signed_out: "You were signed out: the key ended or was taken back. Sign in again.",
};

export function base64url(bytes) {
  let text = "";
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function randomString(byteCount) {
  return base64url(crypto.getRandomValues(new Uint8Array(byteCount)));
}

/** The S256 code challenge for a verifier. */
export async function challengeFor(verifier) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

/** Where the site sends the browser back: this page, without its query or hash. */
export function redirectUri(location) {
  return `${location.origin}${location.pathname}`;
}

/** The site's authorize address for a new sign-in, and what to remember until it comes back. */
export async function beginSignIn(apiBase, location, returnTo) {
  const verifier = randomString(48);
  const state = randomString(24);
  const url = new URL("/api/staff/authorize", apiBase);
  url.searchParams.set("redirect_uri", redirectUri(location));
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", await challengeFor(verifier));
  url.searchParams.set("code_challenge_method", "S256");
  return { url: url.href, pending: { verifier, state, returnTo, at: Date.now() } };
}

export async function startSignIn(apiBase, returnTo = "") {
  const { url, pending } = await beginSignIn(apiBase, window.location, returnTo);
  sessionStorage.setItem(PENDING, JSON.stringify(pending));
  window.location.assign(url);
}

/** What came back in the address: null when this isn't a sign-in coming back. */
export function readCallback(search) {
  const params = new URLSearchParams(search);
  if (!params.has("code") && !params.has("error")) return null;
  return { code: params.get("code"), error: params.get("error"), state: params.get("state") };
}

/** Checks a callback against what this tab started: an error code, or null when it matches. */
export function checkCallback(callback, pending, now = Date.now()) {
  if (!pending || !callback.state || callback.state !== pending.state || now - pending.at > PENDING_MAX_MS) return "state";
  if (callback.error) return Object.hasOwn(SIGN_IN_ERRORS, callback.error) ? callback.error : "invalid_request";
  if (!callback.code) return "invalid_request";
  return null;
}

/**
 * Finishes a sign-in coming back from the site: {ok, returnTo} or {error}; null when the address
 * holds no sign-in. The code is taken out of the address straight away.
 */
export async function finishSignIn(apiBase) {
  const callback = readCallback(window.location.search);
  if (!callback) return null;
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.hash}`);
  let pending = null;
  try {
    pending = JSON.parse(sessionStorage.getItem(PENDING) || "null");
  } catch {
    pending = null;
  }
  sessionStorage.removeItem(PENDING);
  const problem = checkCallback(callback, pending);
  if (problem) return { error: problem };
  let response;
  try {
    response = await fetch(new URL("/api/staff/token", apiBase), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: callback.code, codeVerifier: pending.verifier, redirectUri: redirectUri(window.location) }),
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
  } catch {
    return { error: "unreachable" };
  }
  if (!response.ok) return { error: response.status === 400 ? "invalid_code" : "unreachable" };
  const data = await response.json();
  saveSession({ key: data.key, expiresAt: data.expiresAt, staff: data.staff });
  return { ok: true, returnTo: pending.returnTo || "" };
}

export function saveSession(session) {
  sessionStorage.setItem(SESSION, JSON.stringify(session));
}

/** This tab's key, or null when there is none or it has ended. */
export function loadSession(now = Date.now()) {
  let session = null;
  try {
    session = JSON.parse(sessionStorage.getItem(SESSION) || "null");
  } catch {
    session = null;
  }
  if (!session || typeof session.key !== "string" || !session.staff) return null;
  if (!session.expiresAt || new Date(session.expiresAt).getTime() <= now) {
    clearSession();
    return null;
  }
  return session;
}

export function clearSession() {
  sessionStorage.removeItem(SESSION);
}
