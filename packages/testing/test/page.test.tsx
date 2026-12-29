/**
 * Forms, files and storage on the test page. The first two groups fail if
 * Bun's `FormData`, `Blob` or `File` is put back over the page's, and the
 * last fails if the preload stops resetting the page between tests.
 */
import { describe, expect, it } from 'bun:test';

import { fireEvent, render, screen, waitFor } from '../src/react';

describe('forms on the test page', () => {
  it('reads the fields of a rendered form', () => {
    render(
      <form aria-label="Sign in">
        <input name="code" defaultValue="123456" />
      </form>,
    );
    const form = screen.getByRole('form', { name: 'Sign in' });

    if (!(form instanceof HTMLFormElement)) {
      throw new TypeError('expected a form element');
    }

    expect(new FormData(form).get('code')).toBe('123456');
  });

  it('passes the fields to a React form action', async () => {
    const received: unknown[] = [];
    render(
      <form
        action={(data: FormData) => {
          received.push(data.get('code'));
        }}
      >
        <input name="code" defaultValue="123456" />
        <button type="submit">Sign in</button>
      </form>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(received).toEqual(['123456']);
    });
  });
});

describe('files on the test page', () => {
  it('reads a File with FileReader', async () => {
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener('load', () => {
        resolve(String(reader.result));
      });
      reader.addEventListener('error', () => {
        reject(reader.error ?? new Error('FileReader failed'));
      });
      reader.readAsText(new File(['hello'], 'note.txt'));
    });

    expect(text).toBe('hello');
  });
});

describe('the reset between tests', () => {
  it('leaves things in the page body and storage', () => {
    const note = document.createElement('p');
    note.textContent = 'left behind';
    document.body.append(note);
    localStorage.setItem('kept', 'no');
    sessionStorage.setItem('token', 'no');

    expect(document.body.textContent).toBe('left behind');
  });

  it('finds them gone in the next test', () => {
    expect(document.body.childNodes.length).toBe(0);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
