const listeners = new Set<() => void>();

export function onDismissReactionPickers(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function dismissReactionPickers() {
  if (!listeners.size) return;
  for (const fn of [...listeners]) fn();
}
