// config.json, next to index.html, says which site this app reads: {"apiBase": "https://jobprepping.com"}.

/** The site's origin: https, or plain http only for this computer. Throws on anything else. */
export function normaliseBase(value) {
  let url;
  try {
    url = new URL(String(value));
  } catch {
    throw new Error("config.json: apiBase must be the site's address, such as https://jobprepping.com.");
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) {
    throw new Error("config.json: apiBase must use https (plain http only for localhost).");
  }
  return url.origin;
}

export async function loadConfig() {
  const response = await fetch("config.json", { cache: "no-store", credentials: "omit" });
  if (!response.ok) throw new Error("config.json is missing next to index.html.");
  const data = await response.json();
  return { apiBase: normaliseBase(data.apiBase) };
}
