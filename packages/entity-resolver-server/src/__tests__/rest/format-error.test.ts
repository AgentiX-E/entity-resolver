// Tests for REST error formatting — the single shaping point for API errors.
import { describe, it, expect } from 'vitest';
import { formatError } from '../../rest/format-error.js';

describe('formatError', () => {
  it('exposes only the message when debug is off', () => {
    expect(formatError(new Error('boom'), false)).toEqual({ error: 'boom' });
  });

  it('attaches the stack when debug is on', () => {
    const err = new Error('boom');
    expect(formatError(err, true)).toEqual({ error: 'boom', detail: err.stack });
  });

  it('omits the detail field when the error carries no stack', () => {
    const err = new Error('no stack');
    Object.defineProperty(err, 'stack', { value: undefined });
    expect(formatError(err, true)).toEqual({ error: 'no stack' });
  });

  it('never echoes non-Error throwables, even in debug mode', () => {
    expect(formatError('string failure', true)).toEqual({ error: 'Internal server error' });
    expect(formatError({ code: 42 }, true)).toEqual({ error: 'Internal server error' });
    expect(formatError(undefined, false)).toEqual({ error: 'Internal server error' });
    expect(formatError(null, false)).toEqual({ error: 'Internal server error' });
  });
});
