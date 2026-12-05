// Design doc § "Component Inventory" § "SubmitButton":
//   accent-colored text, borderless on idle, shows ⌘↵ mono hint
//   beside label, disabled when input empty, spinner during submitting.

export function SubmitButton({
  disabled,
  isSubmitting,
}: {
  disabled: boolean;
  isSubmitting: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="bg-bg-elevated border border-border-subtle hover:border-border-strong text-accent px-4 py-2 rounded-md font-sans text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-[120ms] flex items-center gap-2 min-w-[100px] justify-center"
    >
      {isSubmitting ? (
        <>
          <span className="w-3 h-3 rounded-full border-2 border-accent border-t-transparent animate-spin" />
          <span>Checking…</span>
        </>
      ) : (
        <>
          <span>Check</span>
          <kbd className="font-mono text-xs text-text-tertiary">⌘↵</kbd>
        </>
      )}
    </button>
  );
}