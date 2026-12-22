// Shown in place of a screen while its data loads, or when loading it failed.
export default function QueryNotice({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  if (!error) return <p className="mutedText" role="status">Loading…</p>;
  return <p className="checkoutError" role="alert">{error.message} <button type="button" onClick={onRetry}>Try again</button></p>;
}
