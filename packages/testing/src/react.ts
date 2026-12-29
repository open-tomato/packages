/**
 * The render interface every open-tomato test imports, in place of the
 * library behind it. Keeping one list of names here means the library can
 * change later and the tests stay as they are.
 *
 * The page is registered before the library loads, because Testing Library
 * binds `screen` to the `document` it finds when it loads. The library is a
 * CommonJS module, and bun evaluates a statically imported CommonJS module
 * before the importing module's own code runs, so a static import here would
 * load it before the page exists. A dynamic import after the registration
 * keeps the order. The type-only import below is erased, so it loads nothing.
 */
import type * as Library from '@testing-library/react';

import { registerDom } from './dom';

registerDom();

const library: typeof Library = await import('@testing-library/react');

/** The names this interface offers, in the order the README lists them. */
export const INTERFACE = [
  'render',
  'screen',
  'fireEvent',
  'within',
  'waitFor',
  'act',
  'renderHook',
  'cleanup',
] as const;

/** Draws a React element into the test page. */
export const render: typeof Library.render = library.render;
/** Queries over the whole test page, such as `getByRole`. */
export const screen: typeof Library.screen = library.screen;
/** Sends a DOM event, such as a click, to an element. */
export const fireEvent: typeof Library.fireEvent = library.fireEvent;
/** Queries inside one element. */
export const within: typeof Library.within = library.within;
/** Retries a check until it passes or times out. */
export const waitFor: typeof Library.waitFor = library.waitFor;
/** Applies a React update and its effects before the next line runs. */
export const act: typeof Library.act = library.act;
/** Runs a hook inside a test component and returns its latest result. */
export const renderHook: typeof Library.renderHook = library.renderHook;
/** Removes everything `render` drew; the preload calls it after each test. */
export const cleanup: typeof Library.cleanup = library.cleanup;

export type { RenderHookOptions, RenderHookResult, RenderOptions, RenderResult } from '@testing-library/react';
