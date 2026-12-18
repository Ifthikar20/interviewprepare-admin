// Pages live in the address's hash (#/accounts?q=ana), so any static host serves the app as is.

export function parseRoute(hash) {
  const raw = String(hash || "").replace(/^#/, "");
  const [path, query = ""] = raw.split("?");
  const parts = path.split("/").filter(Boolean).map((p) => decodeURIComponent(p));
  return { parts, params: new URLSearchParams(query) };
}

/** "#/accounts?q=ana" from ("accounts", {q: "ana"}); empty values are left out. */
export function href(path, params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "" && value !== false) query.set(key, String(value));
  }
  const clean = String(path || "").split("/").filter(Boolean).map((p) => encodeURIComponent(p)).join("/");
  const text = query.toString();
  return `#/${clean}${text ? `?${text}` : ""}`;
}

/** The params as a plain object, for building the next address from the current one. */
export function paramsObject(params) {
  return Object.fromEntries(params.entries());
}
