import { useEffect, useRef, useState } from 'react';
import type { CheckEvent } from '@/types/events';

function formatTime(ms: number): string {
  const date = new Date(ms);
  return date.toISOString().slice(11, 19);
}

function formatEvent(event: CheckEvent): string {
  const time = formatTime(event.at);
  switch (event.type) {
    case 'check_started':
      return `> [${time}] START: ${event.url}`;
    case 'module_result':
      return `  [${time}] ${event.module.toUpperCase()}: ${event.status.toUpperCase()} (${event.latencyMs}ms)`;
    case 'module_error':
      return `! [${time}] ${event.module.toUpperCase()} ERROR: ${event.error}`;
    case 'verdict':
      return `> [${time}] VERDICT: ${event.verdict.toUpperCase()} (${(event.confidence * 100).toFixed(0)}%)`;
    case 'check_complete':
      return `> [${time}] COMPLETE`;
  }
}

export function TerminalDrawer({ events }: { events: CheckEvent[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const scrollRef = useRef<HTMLPreElement>(null);

  // Auto-scroll to bottom when events change or drawer opens
  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [events, isOpen]);

  if (events.length === 0) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-30 flex flex-col items-end pointer-events-none">
      {/* Toggle Button */}
      <button
        onClick={() => setIsOpen((v) => !v)}
        className="pointer-events-auto m-4 bg-bg-elevated border border-border-subtle rounded-md px-3 py-1.5 font-mono text-xs text-text-secondary hover:text-text-primary hover:border-border-strong transition-colors flex items-center gap-2 shadow-lg"
      >
        <span className="text-status-pass">{'>_'}</span>
        {isOpen ? 'Hide Telemetry' : 'Show Telemetry'}
        <span className="text-[10px] text-text-tertiary ml-1">
          {events.length} events
        </span>
      </button>

      {/* Drawer Panel */}
      <div 
        className={`pointer-events-auto w-full bg-[#080B11] border-t border-border-subtle transition-all duration-300 ease-in-out overflow-hidden flex flex-col ${
          isOpen ? 'h-[300px]' : 'h-0 border-transparent'
        }`}
      >
        <div className="px-4 py-2 bg-bg-elevated border-b border-border-subtle flex items-center justify-between">
          <span className="font-mono text-[10px] text-text-tertiary uppercase tracking-wider">
            Raw Telemetry Stream
          </span>
          <span className="font-mono text-[10px] text-text-tertiary">
            SSE Listener
          </span>
        </div>
        
        <pre 
          ref={scrollRef}
          className="flex-1 p-4 overflow-y-auto font-mono text-xs text-text-secondary leading-relaxed"
        >
          {events.map((event, i) => {
            const line = formatEvent(event);
            const isHighlight = line.startsWith('>');
            const isError = line.startsWith('!');
            return (
              <div 
                key={i} 
                className={`${isHighlight ? 'text-text-primary mt-1' : ''} ${isError ? 'text-status-fail' : ''}`}
              >
                {line}
              </div>
            );
          })}
          <div className="animate-pulse inline-block w-2 h-3 bg-text-tertiary mt-1" />
        </pre>
      </div>
    </div>
  );
}
