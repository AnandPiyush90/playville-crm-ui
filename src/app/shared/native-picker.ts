let installed = false;

export function installNativeDateTimePickers() {
  if (installed || typeof document === 'undefined') return;
  installed = true;

  const openPicker = (input: HTMLInputElement) => {
    if (input.disabled || input.readOnly) return;
    if (input.type !== 'date' && input.type !== 'time') return;
    try {
      input.showPicker?.();
    } catch {
      /* picker already open, or the browser blocked a nested open */
    }
  };

  const resolveInput = (event: Event): HTMLInputElement | null => {
    const target = event.target;
    if (!(target instanceof Element)) return null;
    if (target instanceof HTMLInputElement && (target.type === 'date' || target.type === 'time')) {
      return target;
    }
    const fromLabel = target.closest('label')?.querySelector('input[type="date"], input[type="time"]');
    return fromLabel instanceof HTMLInputElement ? fromLabel : null;
  };

  document.addEventListener(
    'pointerdown',
    (event) => {
      const input = resolveInput(event);
      if (input) openPicker(input);
    },
    true,
  );
}
