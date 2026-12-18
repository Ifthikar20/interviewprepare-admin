// Calls to the site's staff API with this tab's key. No cookies go with them.

export class ApiError extends Error {
  constructor(status, body) {
    super((body && typeof body.error === "string" && body.error) || (status === 0 ? "The site didn't answer." : `The site answered ${status}.`));
    this.status = status;
    this.code = body && typeof body.code === "string" ? body.code : null;
    this.body = body || {};
  }
}

/** path plus a query from an object, leaving out empty values. */
export function withQuery(path, query = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "" && value !== false) params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

export function createApi(apiBase, getKey, onSignedOut) {
  async function call(method, path, body) {
    const headers = { Authorization: `Bearer ${getKey()}` };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    let response;
    try {
      response = await fetch(new URL(`/api/staff/${path}`, apiBase), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
      });
    } catch {
      throw new ApiError(0, null);
    }
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (response.status === 401) {
      onSignedOut();
      throw new ApiError(401, data);
    }
    if (!response.ok) throw new ApiError(response.status, data);
    return data;
  }
  return {
    get: (path, query) => call("GET", withQuery(path, query)),
    post: (path, body = {}) => call("POST", path, body),
    del: (path) => call("DELETE", path),
  };
}
