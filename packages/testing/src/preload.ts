/**
 * The `bun test` preload. A project names it in its `bunfig.toml`:
 *
 * ```toml
 * [test]
 * preload = ["@open-tomato/testing/preload"]
 * ```
 *
 * It registers the test page before any test file loads. After each test it
 * unmounts what `render` drew, removes anything else left in the page's
 * body, and empties `localStorage` and `sessionStorage`, so one test's page
 * never shows in the next. The page's head and `document.title` stay as they
 * are, so a stylesheet a project's own preload adds lasts the whole run.
 *
 * A hook set in a preload runs for every test file, while a hook set inside
 * a module that tests import runs only for the first file, because the
 * module loads once per run.
 */
import { afterEach } from 'bun:test';

import { cleanup } from './react';

/** Unmounts what `render` drew, then resets the page body and its storage. */
function resetPage(): void {
  cleanup();
  document.body.replaceChildren();
  localStorage.clear();
  sessionStorage.clear();
}

afterEach(() => {
  resetPage();
});
