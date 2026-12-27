"use client";

import { useEffect } from "react";
import { Button } from "./button";

/** Shown in place of a page that could not be opened. The details stay on the server, under the code. */
export function Failed({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div role="alert" className="flex min-h-[60dvh] flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-semibold">This page didn&apos;t load</h1>
      <p className="mt-2 max-w-md text-sm text-muted">Nothing you saved has been lost. Try again, and if it keeps happening, contact us{error.digest ? ` and mention code ${error.digest}` : ""}.</p>
      <Button variant="primary" className="mt-6" onClick={retry}>
        Try again
      </Button>
    </div>
  );
}
