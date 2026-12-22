// Drive45 w12: document.body can be null if the bundle's inline module is
// executed before <body> is parsed (Vite hoists the module into <head>;
// panel hosts that re-inject inline scripts non-deferred run it there).
// That threw "Cannot read properties of null (reading 'append')" at
// main.ts's first append and killed boot on the loading screen.
// appendToBody mounts immediately when body exists; otherwise it queues
// on DOMContentLoaded so the element really appears once parsed.
export function appendToBody(...els: Node[]): void {
  if (document.body) { document.body.append(...els); return; }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded',
      () => { (document.body ?? document.documentElement).append(...els); },
      { once: true });
  } else {
    document.documentElement.append(...els);
  }
}
