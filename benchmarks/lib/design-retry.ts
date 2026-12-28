// Retry helper for hosted design calls whose completion fails validation.
// A chatty or truncated completion is a transient model failure, not a bug in
// the parser: retrying the single design call avoids losing a whole runner job
// over an over-long rule list or a stray unescaped backslash.

/** Number of attempts a hosted design call gets before the error propagates. */
export const DESIGN_RETRY_ATTEMPTS = 3;

/**
 * Sampling temperature after the deterministic first attempt. A validation
 * failure at temperature 0 is systematic (the model repeats the same
 * over-long completion), so a retry has to escape the deterministic decode
 * rather than resend the identical request.
 */
export const DESIGN_RETRY_TEMPERATURE = 0.3;

/** Temperature for a design attempt: 0 first, then the retry temperature. */
export function designRetryTemperature(attempt: number): number {
  return attempt === 1 ? 0 : DESIGN_RETRY_TEMPERATURE;
}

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
  call: (attempt: number) => Promise<T>,
  options: DesignRetryOptions = {},
): Promise<T> {
  const attempts = options.attempts ?? DESIGN_RETRY_ATTEMPTS;
  if (!Number.isInteger(attempts) || attempts < 1) {
    throw new Error('design retry: attempts must be a positive integer');
  }
  for (let attempt = 1; ; attempt++) {
    try {
      return await call(attempt);
    } catch (error) {
      if (!isInvalidDesignCompletion(error) || attempt >= attempts) throw error;
      options.onRetry?.(attempt, error);
    }
  }
}
