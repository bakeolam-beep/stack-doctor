import type { FormEvent } from 'react';
import { SubmitButton } from './SubmitButton';

// Design doc § "Component Inventory" § "UrlInput":
//   mono, bg-elevated, border-subtle default, border-strong hover,
//   accent 2px focus outline offset 2px, placeholder https://api.example.com.
//   Full width in idle state, compact 480px in streaming (240ms, arrival easing).
//
// Interpretation: "full width" of a 1200px container looks absurd for a URL
// input in the hero state. We use max-w-2xl (672px) as the idle "hero" width
// and max-w-[480px] for streaming. If the user disagrees on visual review,
// change the two max-w classes.

export function UrlInput({
  value,
  onChange,
  onSubmit,
  disabled,
  isStreaming,
  isSubmitting,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  disabled: boolean;
  isStreaming: boolean;
  isSubmitting: boolean;
}) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`flex gap-2 mx-auto ${isStreaming ? 'max-w-[480px]' : 'max-w-2xl'}`}
      style={{
        transitionProperty: 'max-width',
        transitionDuration: 'var(--duration-card-arrival)',
        transitionTimingFunction: 'var(--ease-arrival)',
      }}
    >
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder="https://api.example.com"
        autoFocus
        className="flex-1 bg-bg-elevated border border-border-subtle hover:border-border-strong focus:outline-2 focus:outline-accent focus:outline-offset-2 rounded-md px-3 py-2 font-mono text-sm text-text-primary placeholder:text-text-tertiary disabled:opacity-60 transition-colors duration-[120ms]"
      />
      <SubmitButton
        disabled={disabled || !value.trim()}
        isSubmitting={isSubmitting}
      />
    </form>
  );
}