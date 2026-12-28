// Retry helper for hosted design calls whose completion fails validation.
// A chatty or truncated completion is a transient model failure, not a bug in
// the parser: retrying the single design call avoids losing a whole runner job
// over an over-long rule list or a stray unescaped backslash.

/** Number of attempts a hosted design call gets before the error propagates. */
export const DESIGN_RETRY_ATTEMPTS = 3;

function isInvalidDesignCompletion(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'ER_CONFIG_INVALID_INPUT'
  );
}

export interface DesignRetryOptions {
  readonly attempts?: number;
  readonly onRetry?: (attempt: number, error: unknown) => void;
}

/**
 * Call one hosted design request and retry only when its completion fails
 * product validation. Network or configuration errors propagate immediately.
 */
export async function withDesignRetry<T>(
  call: () => Promise<T>,
  options: DesignRetryOptions = {},
): Promise<T> {
  const attempts = options.attempts ?? DESIGN_RETRY_ATTEMPTS;
  if (!Number.isInteger(attempts) || attempts < 1) {
    throw new Error('design retry: attempts must be a positive integer');
  }
  for (let attempt = 1; ; attempt++) {
    try {
      return await call();
    } catch (error) {
      if (!isInvalidDesignCompletion(error) || attempt >= attempts) throw error;
      options.onRetry?.(attempt, error);
    }
  }
}
