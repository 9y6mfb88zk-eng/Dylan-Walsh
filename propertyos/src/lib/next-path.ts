/** A path on this site to go to next, or the fallback. Anything that could lead to another site is ignored. */
export function nextPath(value: unknown, fallback: string): string {
  if (typeof value !== "string" || !/^\/(?![/\\])[\w\-./?=&%]*$/.test(value) || value.includes("..")) return fallback;
  return value.startsWith("/api/") ? fallback : value;
}
