import { EventEmitter } from 'node:events';
import type { CheckEvent } from './types/events.js';

// Singleton bus. One process, one bus. Every SSE client subscribes to
// this bus filtered by checkId. Every orchestrator / probe emits through
// this bus.
//
// setMaxListeners(0) disables Node's default warning at >10 listeners.
// Multiple browser tabs open on different checkIds is expected usage.

const bus = new EventEmitter();
bus.setMaxListeners(0);

export function emitCheckEvent(event: CheckEvent): void {
  bus.emit('check-event', event);
}

export function onCheckEvent(
  checkId: string,
  handler: (event: CheckEvent) => void
): () => void {
  const wrapped = (event: CheckEvent) => {
    if (event.checkId === checkId) handler(event);
  };
  bus.on('check-event', wrapped);
  return () => {
    bus.off('check-event', wrapped);
  };
}
