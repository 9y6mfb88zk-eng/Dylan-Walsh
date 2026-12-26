// One request to an outside service. Whatever goes wrong comes back as a plain sentence naming the service, never as a
// program error and never as an empty answer that could be mistaken for "nothing there".
const problem = (message, status) => Object.assign(new Error(message), { status, expose: true, provider: true });
export const unreadable = (name) => problem(`${name} sent something SABLE couldn't read. Nothing was changed. Try again later.`, 502);

/** Returns { r, j }: the response and its data ({} when an error answer has none). Throws when there is no usable answer. */
export async function ask(name, url, options = {}, timeoutMs = 15_000) {
  let r, text;
  try { r = await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) }); text = await r.text(); }
  catch (e) { throw problem(e?.name === "TimeoutError" ? `${name} didn't answer in time. Try again later.` : `${name} couldn't be reached. Check the internet connection, then try again.`, 502); }
  if (r.status === 429) throw problem(`${name} is limiting requests right now. SABLE will try again later.`, 503);
  if (r.status >= 500) throw problem(`${name} is having problems (${r.status}). Try again later.`, 502);
  let j = {};
  if (text) { try { j = JSON.parse(text); } catch { if (r.ok) throw unreadable(name); } }
  else if (r.ok && r.status !== 204) throw unreadable(name);
  return { r, j: j && typeof j === "object" ? j : {} };
}
