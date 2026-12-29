/**
 * The test page: one happy-dom window registered as the process's globals,
 * so `document`, `window` and the element classes exist under `bun test`.
 *
 * Three readings decide its shape, both taken with bun 1.3.14 and happy-dom
 * 21.0.4:
 *
 * - The registration replaces Bun's own `fetch`, `Request`, `Response`,
 *   `Headers` and `URL` with happy-dom's, and happy-dom's `fetch` to a
 *   local `Bun.serve` fails with "Parse Error". The names in
 *   `KEPT_WEB_GLOBALS` are therefore put back after the registration, so a
 *   server test and a DOM test can share one run.
 * - `FormData`, `Blob` and `File` stay happy-dom's. Bun's `FormData` reads
 *   no fields from a page's `<form>`, and happy-dom's `FileReader` refuses
 *   Bun's `Blob`, so keeping them would break form and file tests. The cost
 *   is a `fetch` body built from them, which Bun sends as text.
 * - Test files in one run share their globals and their module cache, so
 *   Testing Library binds `screen` to the first page it sees. A page that is
 *   unregistered and registered again leaves `screen` reading a closed page.
 *   The page is therefore registered once per process and never removed.
 */
import { GlobalRegistrator } from '@happy-dom/global-registrator';

/** Bun's network classes, kept in place over the registered page. */
export const KEPT_WEB_GLOBALS = [
  'fetch',
  'Request',
  'Response',
  'Headers',
  'AbortController',
  'AbortSignal',
  'WebSocket',
  'URL',
] as const;

/** Whether the test page is registered in this process. */
export function isDomRegistered(): boolean {
  return GlobalRegistrator.isRegistered;
}

/**
 * Registers the test page, once. A second call changes nothing, so the
 * preload and a test file may both call it.
 */
export function registerDom(): void {
  if (GlobalRegistrator.isRegistered) {
    return;
  }

  const kept = KEPT_WEB_GLOBALS.map((name) => [name, Reflect.get(globalThis, name)] as const);

  GlobalRegistrator.register();

  for (const [name, value] of kept) {
    if (value !== undefined) {
      Reflect.set(globalThis, name, value);
    }
  }
}
