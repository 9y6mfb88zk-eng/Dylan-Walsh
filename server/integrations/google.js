// Google Calendar (OAuth 2.0, offline access). Tokens stay on the backend, encrypted.
import { config } from "../config.js";
import { ask, unreadable } from "./ask.js";

export const SCOPE = "https://www.googleapis.com/auth/calendar.events";
export const googleConfigured = () => !!(config.googleClientId && config.googleClientSecret);

// 401 and 403 from Google are about Google's sign-in, not SABLE's: passed on as they are, the app would think you had been
// signed out of SABLE. They become 409, "not possible at the moment".
export class GoogleError extends Error { constructor(m, status) { super(m); this.status = [401, 403].includes(status) ? 409 : status; this.expose = true; } }

export function authorizeUrl({ state, redirectUri }) {
  const u = new URL(config.googleAuthUrl);
  u.search = new URLSearchParams({
    client_id: config.googleClientId, redirect_uri: redirectUri, response_type: "code", scope: SCOPE,
    access_type: "offline", prompt: "consent", include_granted_scopes: "true", state,
  }).toString();
  return u.toString();
}

async function token(form) {
  const { r, j } = await ask("Google", config.googleTokenUrl, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: config.googleClientId, client_secret: config.googleClientSecret, ...form }),
  }, 15000);
  if (!r.ok) throw new GoogleError(String(j.error_description || j.error || `Google refused to sign in (${r.status})`), r.status);
  if (!j.access_token) throw unreadable("Google");
  return { accessToken: j.access_token, refreshToken: j.refresh_token || null, expiresAt: new Date(Date.now() + (j.expires_in || 3600) * 1000).toISOString(), scope: j.scope };
}
export const exchangeCode = (code, redirectUri) => token({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
export const refresh = (refreshToken) => token({ grant_type: "refresh_token", refresh_token: refreshToken });

async function api(accessToken, path, { method = "GET", params, body } = {}) {
  const u = new URL(`${config.googleApiUrl}/calendar/v3${path}`);
  if (params) for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
  const { r, j } = await ask("Google Calendar", u, {
    method, headers: { authorization: `Bearer ${accessToken}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }, 15000);
  if (r.status === 204) return null;
  if (r.status === 401) throw new GoogleError("Google Calendar access has expired. Reconnect it.", 401);
  if (!r.ok) throw new GoogleError(j.error?.message || `Google Calendar error ${r.status}`, r.status);
  return j;
}

export async function listEvents(accessToken, timeMin, timeMax) {
  const out = [];
  let pageToken;
  for (let i = 0; i < 10; i++) {
    const j = await api(accessToken, "/calendars/primary/events", { params: { timeMin, timeMax, singleEvents: "true", orderBy: "startTime", maxResults: "250", pageToken } });
    // Without a list, "no events" would be a guess, and the copies kept here would be deleted because of it.
    if (!Array.isArray(j?.items) || !j.items.every((e) => e?.id && (e.status === "cancelled" || !Number.isNaN(Date.parse(e.start?.date || e.start?.dateTime)) && !Number.isNaN(Date.parse(e.end?.date || e.end?.dateTime))))) throw unreadable("Google Calendar");
    out.push(...j.items);
    if (!j.nextPageToken) break;
    pageToken = j.nextPageToken;
  }
  return out.filter((e) => e.status !== "cancelled");
}
export const insertEvent = (t, body) => api(t, "/calendars/primary/events", { method: "POST", body });
export const patchEvent = (t, id, body) => api(t, `/calendars/primary/events/${encodeURIComponent(id)}`, { method: "PATCH", body });
export const deleteEvent = (t, id) => api(t, `/calendars/primary/events/${encodeURIComponent(id)}`, { method: "DELETE" });
export async function revoke(tokenValue) {
  try { await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenValue)}`, { method: "POST", signal: AbortSignal.timeout(8000) }); } catch {}
}

/** Convert between Google's event shape and ours. */
export function fromGoogle(e) {
  const allDay = !!e.start?.date;
  return {
    external_id: e.id, title: e.summary || "(no title)", all_day: allDay ? 1 : 0,
    start: allDay ? e.start.date : new Date(e.start.dateTime).toISOString(),
    end: allDay ? e.end.date : new Date(e.end.dateTime).toISOString(),
    location: e.location || "", notes: (e.description || "").slice(0, 2000),
  };
}
export function toGoogle(ev, tz) {
  return ev.all_day
    ? { summary: ev.title, location: ev.location || undefined, description: ev.notes || undefined, start: { date: ev.start.slice(0, 10) }, end: { date: ev.end.slice(0, 10) } }
    : { summary: ev.title, location: ev.location || undefined, description: ev.notes || undefined, start: { dateTime: ev.start, timeZone: tz }, end: { dateTime: ev.end, timeZone: tz } };
}
