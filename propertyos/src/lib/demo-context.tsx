"use client";

import { createContext, useContext, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { load } from "./persist";
import { createDemoStore, type DemoStore } from "./store";

const StoreContext = createContext<DemoStore | null>(null);

/** `now` comes from the server so the first client render matches the server's HTML. */
export function DemoProvider({ now, children }: { now: string; children: ReactNode }) {
  const [store] = useState(() => createDemoStore(now));
  useLayoutEffect(() => {
    const saved = load();
    if (saved) store.restore(saved);
    window.addEventListener("storage", store.syncFrom);
    return () => window.removeEventListener("storage", store.syncFrom);
  }, [store]);
  return <StoreContext value={store}>{children}</StoreContext>;
}

function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useDemo must be used inside DemoProvider");
  return store;
}

export function useDemo() {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getState, store.getInitial);
}

export const useActions = () => useStore().actions;

export function useToasts() {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getToasts, store.getToasts);
}

export const useUndo = () => useStore().undo;
