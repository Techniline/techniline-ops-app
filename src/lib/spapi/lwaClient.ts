/**
 * Shared LWA (Login with Amazon) token factory for SP-API clients (server-only).
 * Returns `spFetch` and `spJson` wrappers that inject the access token automatically.
 * Each caller supplies its own credential getter so tokens are cached per-app.
 * Never import from client components.
 */

const HOST = "sellingpartnerapi-eu.amazon.com";
const LWA_TOKEN_URL = "https://api.amazon.com/auth/o2/token";

export interface LwaCredentials {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  label: string;
}

export function makeLwaClient(getCreds: () => LwaCredentials) {
  let cached: { token: string; expiresAt: number } | null = null;

  async function getAccessToken(): Promise<string> {
    if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
    const c = getCreds();
    if (!c.clientId || !c.clientSecret || !c.refreshToken) {
      throw new Error(`${c.label} SP-API is not configured (missing client id / secret / refresh token).`);
    }
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: c.refreshToken,
      client_id: c.clientId,
      client_secret: c.clientSecret,
    });
    const res = await fetch(LWA_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!res.ok) throw new Error(`LWA token ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const j = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!j.access_token) throw new Error("LWA returned no access token.");
    cached = { token: j.access_token, expiresAt: Date.now() + (j.expires_in ?? 3600) * 1000 };
    return j.access_token;
  }

  async function spFetch(path: string, init?: RequestInit): Promise<Response> {
    const token = await getAccessToken();
    return fetch(`https://${HOST}${path}`, {
      ...init,
      headers: { "x-amz-access-token": token, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  }

  async function spJson<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await spFetch(path, init);
    const text = await res.text();
    if (!res.ok) throw new Error(`SP-API ${path} ${res.status}: ${text.slice(0, 300)}`);
    return (text ? JSON.parse(text) : {}) as T;
  }

  return { getAccessToken, spFetch, spJson };
}
