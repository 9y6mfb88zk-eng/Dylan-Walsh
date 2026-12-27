"use client";

import { Failed } from "@/components/ui/failed";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <Failed error={error} retry={reset} />;
}
