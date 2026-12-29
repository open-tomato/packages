import { describe, expect, it, mock } from 'bun:test';
import { useState } from 'react';

import { act, fireEvent, render, renderHook, screen, waitFor, within } from '../src/react';

/** A button whose text changes on the next timer turn after a click. */
function ChangesLater() {
  const [text, setText] = useState('Waiting');

  return (
    <button
      type="button"
      onClick={() => {
        setTimeout(() => {
          setText('Done');
        }, 0);
      }}
    >
      {text}
    </button>
  );
}

describe('the render interface', () => {
  it('renders into the page and finds the result through screen', () => {
    render(<button type="button">Save</button>);

    expect(screen.getByRole('button', { name: 'Save' })).toBeDefined();
  });

  it('starts each test with an empty page', () => {
    expect(document.body.innerHTML).toBe('');
  });

  it('fires a click on a rendered element', () => {
    const onClick = mock(() => undefined);
    render(
      <button type="button" onClick={onClick}>
        Save
      </button>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('moves keyboard focus to an element', () => {
    render(
      <>
        <button type="button">One</button>
        <button type="button">Two</button>
      </>,
    );
    const two = screen.getByRole('button', { name: 'Two' });

    two.focus();

    expect(document.activeElement).toBe(two);
  });

  it('queries inside one element with within', () => {
    render(
      <>
        <section aria-label="First">
          <p>Here</p>
        </section>
        <section aria-label="Second">
          <p>There</p>
        </section>
      </>,
    );

    const second = screen.getByRole('region', { name: 'Second' });

    expect(within(second).getByText('There')).toBeDefined();
    expect(within(second).queryByText('Here')).toBeNull();
  });

  it('waits for a later update', async () => {
    render(<ChangesLater />);

    fireEvent.click(screen.getByRole('button', { name: 'Waiting' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Done' })).toBeDefined();
    });
  });

  it('renders a hook and applies an update inside act', () => {
    const { result } = renderHook(() => useState(1));

    act(() => {
      result.current[1](2);
    });

    expect(result.current[0]).toBe(2);
  });
});
