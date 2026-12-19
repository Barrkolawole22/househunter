// Thin fetch wrapper used by every lib/api/*.ts function. Attaches the JWT
// (stored in localStorage after login/register) and points at the backend
// configured via NEXT_PUBLIC_API_URL.

// Env var wins (production). Otherwise the backend is assumed to be on port 4000 of
// whatever host the page was opened from, so localhost and the LAN IP both work.
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== "undefined"
    ? `${window.location.protocol}//${window.location.hostname}:4000`
    : "http://localhost:4000");

const TOKEN_KEY = "hh_token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Runs when the API rejects a token - expired, or revoked by a tokenVersion bump.
 * Now that the backend signs tokens with an expiry this is a normal end-of-life
 * event, not an error state: drop the dead token so the next request goes out clean,
 * and let AuthProvider clear the cached user so RequireAuth can route to /login.
 *
 * Deliberately does not redirect. Public pages (browse, how-it-works, legal) have to
 * keep working for a visitor whose token simply aged out.
 */
let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

async function failFromResponse(res: Response): Promise<never> {
  const message = await parseErrorMessage(res);
  if (res.status === 401) {
    setToken(null);
    if (onUnauthorized) onUnauthorized();
  }
  throw new ApiError(res.status, message);
}

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const body = await res.json();
    return body?.error ?? `Request failed with status ${res.status}`;
  } catch {
    return `Request failed with status ${res.status}`;
  }
}

/** JSON request (GET/POST/PATCH/DELETE with a JSON body). */
export async function apiFetch<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? (options.body !== undefined ? "POST" : "GET"),
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) await failFromResponse(res);
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** Multipart request — for the three post/* file upload endpoints. */
export async function apiUpload<T>(path: string, form: FormData): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: form,
  });
  if (!res.ok) await failFromResponse(res);
  return res.json() as Promise<T>;
}

/**
 * The backend stores/returns uploaded-file URLs as relative paths (e.g.
 * `/uploads/listing-photos/<file>.jpg`), served by the backend's own
 * @fastify/static plugin — not the frontend's origin. A bare `<img src="/uploads/...">`
 * would resolve against the frontend's own host and 404. Absolute URLs (Cloudflare
 * Stream, Paystack, etc.) are returned untouched.
 */
export function resolveUploadUrl(url: string | undefined | null): string {
  if (!url) return "";
  if (/^https?:\/\//.test(url)) return url;
  return `${API_BASE_URL}${url.startsWith("/") ? url : `/${url}`}`;
}
