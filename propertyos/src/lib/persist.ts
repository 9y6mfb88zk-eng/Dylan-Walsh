import { daysBetween } from "./format";
import type { DemoState } from "./types";

/**
 * Keeps the demo in this browser's local storage so a refresh does not lose changes.
 * Nothing leaves the device. If storage is blocked or full, the demo carries on in memory.
 */
export const STORAGE_KEY = "propertyos-demo";
const VERSION = 2;
/** Sample dates are relative to the day the demo began, so an old copy is replaced with a fresh one. */
const MAX_DAYS = 14;

const isTemporary = (url?: string) => url?.startsWith("blob:");

export function parse(raw: string | null): DemoState | undefined {
  if (!raw) return undefined;
  try {
    const saved = JSON.parse(raw) as { version: number; startedAt: string; state: DemoState };
    if (saved.version !== VERSION || daysBetween(saved.startedAt, new Date().toISOString()) > MAX_DAYS) return undefined;
    return saved.state;
  } catch {
    return undefined;
  }
}

export function load() {
  try {
    return parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return undefined;
  }
}

export function save(state: DemoState, startedAt: string) {
  const write = (keepPhotos: boolean) => {
    const slim: DemoState = {
      ...state,
      // Links to files opened from disk stop working after a refresh, so only the record is kept.
      documents: state.documents.map((d) => (isTemporary(d.url) ? { ...d, url: undefined } : d)),
      cases: state.cases.map((c) => (c.photos.length ? { ...c, photos: keepPhotos ? c.photos.filter((p) => !isTemporary(p.url)) : [] } : c)),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, startedAt, state: slim }));
  };
  try {
    write(true);
  } catch {
    try {
      write(false);
    } catch {
      // Storage is unavailable. Changes last until the page is refreshed.
    }
  }
}
