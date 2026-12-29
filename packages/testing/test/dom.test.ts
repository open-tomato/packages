import { describe, expect, it } from 'bun:test';

import { isDomRegistered, KEPT_WEB_GLOBALS, registerDom } from '../src/dom';

/** The kept names that are classes; `fetch` is checked by calling a server. */
const KEPT_CLASSES = KEPT_WEB_GLOBALS.filter((name) => name !== 'fetch');

describe('the test page', () => {
  it('is registered before any test runs', () => {
    expect(isDomRegistered()).toBe(true);
    expect(typeof document.createElement).toBe('function');
  });

  it('stays the same page after a second registration', () => {
    const page = document;

    registerDom();

    expect(document).toBe(page);
  });

  it('keeps the network classes of Bun over those of the page', () => {
    // Bun's classes are native; happy-dom's are written in JavaScript.
    const replaced = KEPT_CLASSES.filter((name) => !String(Reflect.get(globalThis, name)).includes('[native code]'));

    expect(replaced).toEqual([]);
  });

  it('sends a JSON body to a Bun server', async () => {
    const server = Bun.serve({
      hostname: '127.0.0.1',
      port: 0,
      fetch: async (request) => Response.json(await request.json()),
    });

    try {
      const response = await fetch(new URL('/echo', server.url), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: '123456' }),
        signal: AbortSignal.timeout(5000),
      });

      expect(await response.json()).toEqual({ code: '123456' });
    } finally {
      await server.stop(true);
    }
  });

  it('lets a Bun server answer a fetch while the page is registered', async () => {
    // happy-dom's own fetch fails against Bun.serve with "Parse Error".
    const server = Bun.serve({
      hostname: '127.0.0.1',
      port: 0,
      fetch: (request) => new Response(new URL(request.url).pathname),
    });

    try {
      const response = await fetch(new URL('/ping', server.url), {
        signal: AbortSignal.timeout(5000),
      });

      expect(response.status).toBe(200);
      expect(await response.text()).toBe('/ping');
    } finally {
      await server.stop(true);
    }
  });
});
