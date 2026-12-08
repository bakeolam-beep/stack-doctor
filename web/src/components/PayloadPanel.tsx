// Expandable payload display. Pretty-printed JSON in mono, on a
// slightly recessed background. No syntax highlighting or tree
// widget — the doc says "formatted mono JSON-tree" but Sprint 2
// simplicity is a plain pre block. Users read it like terminal output.

export function PayloadPanel({
  payload,
}: {
  payload: Record<string, unknown>;
}) {
  return (
    <div className="border-t border-border-subtle bg-bg-base">
      <pre className="p-3 font-mono text-xs text-text-secondary overflow-x-auto whitespace-pre">
        {JSON.stringify(payload, null, 2)}
      </pre>
    </div>
  );
}