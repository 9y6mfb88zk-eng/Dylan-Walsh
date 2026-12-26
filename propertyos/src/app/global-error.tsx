"use client";

import "./globals.css";
import { Failed } from "@/components/ui/failed";

/** Used when even the page frame fails, for example when the server can't start properly. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-GB">
      <body>
        <title>PropertyOS</title>
        <Failed error={error} retry={reset} />
      </body>
    </html>
  );
}
