/**
 * Pins the render interface. A name added or removed here is a change to
 * what every project's tests may use, so it shows in review as a change to
 * this list and to the README's table.
 */
import { describe, expect, it } from 'bun:test';

import * as entry from '../src/react';

describe('the render interface entry', () => {
  it('offers exactly the names of its interface list', () => {
    const offered = Object.keys(entry)
      .filter((name) => name !== 'INTERFACE')
      .sort();

    expect(offered).toEqual([...entry.INTERFACE].sort());
  });

  it('offers each name as something a test can call or read', () => {
    const missing = entry.INTERFACE.filter((name) => {
      const value: unknown = Reflect.get(entry, name);

      return typeof value !== 'function' && (typeof value !== 'object' || value === null);
    });

    expect(missing).toEqual([]);
  });
});
