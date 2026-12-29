---
plan: testing-first-release
title: A shared test page and render interface for React tests under bun test
level: minor
package: @open-tomato/testing
---

- preload: `@open-tomato/testing/preload` registers one happy-dom page before any test file loads and keeps Bun's own fetch and network classes; after each test it unmounts what `render` drew and resets the page body, `localStorage` and `sessionStorage`.
- react: `@open-tomato/testing/react` offers `render`, `screen`, `fireEvent`, `within`, `waitFor`, `act`, `renderHook` and `cleanup`, with Testing Library behind them.
- dom: `@open-tomato/testing/dom` offers `registerDom()`, `isDomRegistered()` and `KEPT_WEB_GLOBALS`.
