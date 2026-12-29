/**
 * A second test file in the same run. Test files share their globals and
 * their module cache, so a page registered again for this file would leave
 * `screen` reading the first file's page. This file fails if that happens.
 */
import { describe, expect, it } from 'bun:test';

import { render, screen } from '../src/react';

describe('a second test file', () => {
  it('finds through screen what render drew', () => {
    render(<p>From the second file</p>);

    expect(screen.getByText('From the second file')).toBeDefined();
  });

  it('starts each test with an empty page', () => {
    expect(document.body.innerHTML).toBe('');
  });
});
