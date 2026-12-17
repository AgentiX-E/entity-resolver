// Error formatting for REST responses.
//
// Production mode (debug = false) never leaks stack traces or internal
// implementation details to API clients.

/** Error body returned to API clients. */
export interface FormattedError {
  readonly error: string;
  readonly detail?: string;
}

/**
 * Format an arbitrary thrown value for an API response.
 *
 * With `debug` enabled an `Error`'s stack is attached so failures can be
 * reproduced locally; otherwise only the message is exposed. Non-`Error`
 * throwables never reach the client verbatim — they are indistinguishable from
 * an internal failure and would leak implementation details.
 */
export function formatError(err: unknown, debug: boolean): FormattedError {
  if (!(err instanceof Error)) return { error: 'Internal server error' };
  if (!debug) return { error: err.message };

  const formatted: { error: string; detail?: string } = { error: err.message };
  if (err.stack) formatted.detail = err.stack;
  return formatted;
}
