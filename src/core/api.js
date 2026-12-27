export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

const BASE_URL = typeof import.meta !== "undefined" && import.meta.env
  ? (import.meta.env.VITE_API_URL ?? "/api")
  : "/api";

export function createApiClient({ baseUrl = BASE_URL, token = null, timeoutMs = 30000 } = {}) {
  async function request(method, path, body) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const notifyError = code => {
      if (token && path !== "/sync" && path !== "/heartbeat" && !path.startsWith("/client/") && typeof window !== "undefined") window.dispatchEvent(new CustomEvent("mrc-api-error", {detail:{code}}));
    };
    let res;
    try {
      res = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      notifyError("network");
      throw err;
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      notifyError(`HTTP ${res.status}`);
      let message = res.statusText;
      try { message = (await res.json()).error || message; } catch { /* Keep the HTTP status when no JSON body is available. */ }
      throw new ApiError(message, res.status);
    }

    if (res.status === 204) return null;
    return res.json();
  }

  return {
    get:    (path)        => request("GET",    path),
    post:   (path, body)  => request("POST",   path, body),
    patch:  (path, body)  => request("PATCH",  path, body),
    delete: (path)        => request("DELETE", path),
  };
}

// Singleton instance — updated when token changes
let _api = createApiClient();
let _currentToken = null;

export function setApiToken(token) {
  _currentToken = token;
  _api = createApiClient({ token });
}

export function getApiToken() {
  return _currentToken;
}

export const api = {
  get:    (...args) => _api.get(...args),
  post:   (...args) => _api.post(...args),
  patch:  (...args) => _api.patch(...args),
  delete: (...args) => _api.delete(...args),
};
