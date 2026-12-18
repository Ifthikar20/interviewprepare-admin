// Signing in on this app's own form (docs/staff-api.md "Signing in" in the site's repository): email
// and password, then the authenticator app's code, or setting the app up the first time. The
// password and the ticket between the steps live only in the page while the form is open; this app
// keeps nothing but the short-lived key it gets back, in this tab's sessionStorage.

const SESSION = "jp-admin:session";

const PATHS = { password: "/api/staff/sign-in", code: "/api/staff/sign-in/code", setup: "/api/staff/sign-in/setup" };

export const MESSAGES = {
  unreachable: "The site didn't answer. Check this app's address is in STAFF_APP_ORIGINS on the site.",
  closed: "The site's staff sign-in is off. Check STAFF_APP_ORIGINS and ADMIN_ENABLED on the site.",
  signed_out: "You were signed out: the key ended or was taken back. Sign in again.",
  email: "Enter your email.",
  password: "Enter your password.",
  code: "Enter the code.",
  saved: "Tick the box once the codes are saved.",
};

/** The field an answer from the site is about, so the form can mark it. */
const FIELD_OF = { wrong_password: "password", email_unchecked: "email", wrong_code: "code" };

/** Answers after which the form starts again from the email and password. */
export const START_AGAIN = new Set(["expired", "already_set_up"]);

/** The request for one step of the form; nothing but this JSON goes, and no cookies. */
export function signInRequest(apiBase, step, body) {
  return {
    url: new URL(PATHS[step], apiBase).href,
    init: {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      redirect: "error",
    },
  };
}

/** What the site answered: {data} when it worked, else {code, message, field}. */
export function readAnswer(status, data) {
  if (status >= 200 && status < 300 && data && typeof data === "object") return { data };
  if (status === 404) return { code: "closed", message: MESSAGES.closed, field: null };
  const code = data && typeof data.code === "string" ? data.code : "unreachable";
  const message = data && typeof data.error === "string" && data.error ? data.error : MESSAGES.unreachable;
  return { code, message, field: FIELD_OF[code] ?? null };
}

export async function postSignIn(apiBase, step, body) {
  const { url, init } = signInRequest(apiBase, step, body);
  let response;
  try {
    response = await fetch(url, init);
  } catch {
    return { code: "unreachable", message: MESSAGES.unreachable, field: null };
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return readAnswer(response.status, data);
}

/** The key from an answer, ready for saveSession; null when the answer holds no key. */
export function sessionFrom(data) {
  if (!data || typeof data.key !== "string" || !data.key || !data.staff || !data.expiresAt) return null;
  return { key: data.key, expiresAt: data.expiresAt, staff: data.staff };
}

/** The QR code only as the site makes it: an SVG picture inside the answer, nothing fetched. */
export function safeQr(value) {
  return typeof value === "string" && /^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : null;
}

/** A setup key in groups of four, easier to type into an app. */
export function groupSecret(secret) {
  return (String(secret).replace(/\s+/g, "").match(/.{1,4}/g) || []).join(" ");
}

/** The recovery codes as a text file's contents. */
export function recoveryText(codes, email, site) {
  return [`JobPrepping admin recovery codes for ${email} (${site})`, "Each code signs you in once.", "", ...codes, ""].join("\n");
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
