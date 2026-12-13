// Environment helpers for benchmark scripts.
//
// Credentials are NEVER hardcoded in this repository. Every secret is injected
// through the environment so that a checkout contains no usable key and a leak
// of the source tree does not leak access.

/** Read a required environment variable, failing fast with an actionable error. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.length === 0) {
    throw new Error(`${name} is not set. Export it before running this benchmark.`);
  }
  return value;
}

/** Read an optional environment variable, treating blanks as absent. */
export function optionalEnv(name: string): string | undefined {
  const value = process.env[name];
  return value === undefined || value.length === 0 ? undefined : value;
}
