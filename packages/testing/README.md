# @open-tomato/testing

One test page for `bun test`, and the render helpers behind one list of
names. A project's React tests import from this package instead of from
happy-dom and Testing Library, so every project runs the same versions and
the same setup, and the libraries behind it can change in one place.

`bun test` runs inside Bun, which has no page. A React component draws into
`document`, so a component test needs a page model in the test process.
happy-dom is that page model: it builds the elements, events, focus and
storage of a page, with no layout and no painting.

## Install

```bash
bun add -d @open-tomato/testing
```

React and React DOM 19 are peer dependencies, which a React project has
already.

## Set up

Name the preload in the project's `bunfig.toml`:

```toml
[test]
preload = ["@open-tomato/testing/preload"]
```

The preload registers the page before any test file loads. After each test
it unmounts what `render` drew, removes anything else left in the page's
body, and empties `localStorage` and `sessionStorage`. The page's head and
`document.title` stay, so a stylesheet a project's own preload adds lasts
the whole run. A `bunfig.toml` is read from the folder where
`bun test` starts, so a monorepo that runs its tests from the root names the
preload in the root's `bunfig.toml`.

## Write a test

```tsx
import { expect, test } from 'bun:test';
import { fireEvent, render, screen } from '@open-tomato/testing/react';

test('a click on Save calls its handler', () => {
  let saved = 0;
  render(<button type="button" onClick={() => { saved += 1; }}>Save</button>);

  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  expect(saved).toBe(1);
});
```

## The interface

`@open-tomato/testing/react` offers these eight names, the ones the
open-tomato tests use today. It also exports `INTERFACE`, the list of the
eight, and a test in this package checks that the entry offers exactly
that list, so a name added or removed shows in review.

| Name | What it does |
| --- | --- |
| `render` | draws a React element into the test page |
| `screen` | queries over the whole page, such as `getByRole` |
| `fireEvent` | sends a DOM event, such as a click, to an element |
| `within` | queries inside one element |
| `waitFor` | retries a check until it passes or times out |
| `act` | applies a React update and its effects before the next line runs |
| `renderHook` | runs a hook inside a test component and returns its result |
| `cleanup` | unmounts what `render` drew; the preload calls it after each test |

The types `RenderOptions`, `RenderResult`, `RenderHookOptions` and
`RenderHookResult` come with them. Today Testing Library stands behind
every name. A test that imports from this package keeps working when that
changes.

`@open-tomato/testing/dom` holds the registration itself: `registerDom()`,
which registers the page once and does nothing on a second call,
`isDomRegistered()`, and `KEPT_WEB_GLOBALS`.

## What the page keeps from Bun

Registering happy-dom replaces Bun's own `fetch`, `Request`, `Response`,
`Headers` and `URL` with happy-dom's, and happy-dom's `fetch` to a local
`Bun.serve` fails with "Parse Error". The page puts Bun's versions back for
every name in `KEPT_WEB_GLOBALS`:

`fetch`, `Request`, `Response`, `Headers`, `AbortController`,
`AbortSignal`, `WebSocket` and `URL`.

A test of a server and a test of a component can then share one run. The
element classes, events, timers and `navigator` stay happy-dom's, because
the page needs them.

`FormData`, `Blob` and `File` stay happy-dom's too. Bun's `FormData` reads
no fields from a page's `<form>`, and happy-dom's `FileReader` refuses
Bun's `Blob`, so keeping Bun's would break form and file tests. The cost is
one limit: a `fetch` body built from `FormData`, `Blob` or `File` reaches a
Bun server as text: `[object Object]` for a `FormData`, `[object Blob]`
for a `Blob`. Send a string, JSON or `URLSearchParams` instead, which
arrive whole.

## Why it is shaped this way

Three readings, taken with bun 1.3.14 and happy-dom 21.0.4, decide the
shape:

1. **Test files in one run share their globals and their module cache.**
   Testing Library binds `screen` to the first page it sees, so a page
   unregistered and registered again for a second file leaves `screen`
   reading a closed page. The page is registered once per process and never
   removed.
2. **Bun evaluates a statically imported CommonJS module before the
   importing module's own code runs.** Testing Library is CommonJS, so a
   static import would load it before the page exists. The interface
   registers the page, then loads the library with a dynamic import.
3. **A test hook set inside a module that tests import runs for the first
   file only,** because the module loads once per run. The reset after
   each test is therefore set in the preload, which runs for every file.

## What it cannot show

The page has no layout and no painting. Widths, heights and positions are
not real, and there is no canvas. A test can check what the code sets, such
as an attribute, a style value or which element has focus, and never what a
screen draws. A check of the drawn result needs a real browser.

## Moving from a copied preload

A project that carries its own `test/happy-dom.ts` preload moves in four
steps:

1. Add this package, and remove the direct dependencies on
   `@happy-dom/global-registrator`, `@testing-library/react` and
   `@testing-library/dom`.
2. Point `[test] preload` in `bunfig.toml` at
   `@open-tomato/testing/preload`.
3. Change each `from '@testing-library/react'` in the tests to
   `from '@open-tomato/testing/react'`.
4. Delete the copied preload, then run `bun test`.

## The libraries behind it

| Library | Version | Why it is pinned |
| --- | --- | --- |
| `@happy-dom/global-registrator` | 21.0.4 | registers the page as the process's globals |
| `happy-dom` | 21.0.4 | the page; its advisories, all about running untrusted HTML, are fixed by this version |
| `@testing-library/react` | 16.3.3 | the render helpers |
| `@testing-library/dom` | 10.4.2 | the queries under the render helpers |

Each is pinned to one version, so a project moves to a new one through a
release of this package. `happy-dom` is listed although the registrator
already depends on it, because the registrator asks for `^21.0.4` and
would take a newer release. The tests feed the page only the project's own
markup, which keeps it away from the untrusted HTML those advisories are
about.
