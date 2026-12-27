/** Stands in for a page while its records are fetched, so a slow connection never looks like a tap that did nothing. */
export function LoadingPage() {
  return (
    <div role="status" className="motion-safe:animate-pulse">
      <span className="sr-only">Loading</span>
      <div className="h-7 w-44 rounded-md bg-line" />
      <div className="mt-2.5 h-4 w-64 max-w-full rounded-md bg-line" />
      <div className="mt-6 h-44 rounded-lg border border-line bg-surface" />
      <div className="mt-4 h-64 rounded-lg border border-line bg-surface" />
    </div>
  );
}
