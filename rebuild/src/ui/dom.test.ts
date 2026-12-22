// Run: node --experimental-strip-types src/ui/dom.test.ts
export {};
let n = 0; const ok = (c: boolean, m: string) => { n++;
  if (!c) throw new Error('FAIL ' + m); };
const mk = () => { const kids: any[] = [];
  return { kids, append(...e: any[]) { kids.push(...e); } }; };
// 1. body present: immediate append, order kept
let body: any = mk();
(globalThis as any).document = { body, readyState: 'complete',
  documentElement: mk(), addEventListener() {} };
const { appendToBody } = await import('./dom.ts');
appendToBody('a' as any, 'b' as any);
ok(body.kids.join() === 'a,b', 'body present appends immediately');
// 2. body null + still parsing (the Drive44 panel case): no throw, queued,
//    element actually mounts on DOMContentLoaded
let listener: any = null; body = mk();
(globalThis as any).document = { body: null, readyState: 'loading',
  documentElement: mk(),
  addEventListener: (_t: string, f: any) => { listener = f; } };
appendToBody('canvas' as any);
ok(body.kids.length === 0 && listener, 'null body queues, does not throw');
(globalThis as any).document.body = body; listener();
ok(body.kids.join() === 'canvas', 'queued element mounts on DOMContentLoaded');
// 3. body null + parsing done: documentElement fallback, no throw
const root: any = mk();
(globalThis as any).document = { body: null, readyState: 'complete',
  documentElement: root, addEventListener() {} };
appendToBody('x' as any);
ok(root.kids.join() === 'x', 'no-body fallback appends to documentElement');
console.log(`dom.test: ${n} checks ok`);
