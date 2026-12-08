import type { ModuleStatus } from '@/types/events';

// 8px circle. Color per status. Pending = pulsing neutral. Settled = static.
// Per design doc § "Accessibility": "No color-only signals." The card
// renders a text label alongside this dot; the dot itself has an aria-label.

const STATUS_COLORS: Record<ModuleStatus, string> = {
  pass: 'bg-status-pass',
  warn: 'bg-status-warn',
  fail: 'bg-status-fail',
};

export function StatusDot({
  status,
  pending = false,
}: {
  status: ModuleStatus | null;
  pending?: boolean;
}) {
  if (pending || status === null) {
    return (
      <span
        className="w-2 h-2 rounded-full bg-text-tertiary animate-pulse"
        role="status"
        aria-label="pending"
      />
    );
  }
  return (
    <span
      className={`w-2 h-2 rounded-full ${STATUS_COLORS[status]}`}
      role="status"
      aria-label={status}
    />
  );
}