export type RetryStrategy = "FIXED" | "LINEAR" | "EXPONENTIAL";

export interface BackoffParams {
  strategy: RetryStrategy;
  attemptNumber: number;
  initialIntervalSec: number;
  maxIntervalSec: number;
  backoffFactor: number;
}

/**
 * Calculates backoff delay in seconds capped at maxIntervalSec.
 *
 * FIXED: delay = initialIntervalSec
 * LINEAR: delay = initialIntervalSec * attemptNumber * backoffFactor
 * EXPONENTIAL: delay = initialIntervalSec * (backoffFactor ^ (attemptNumber - 1))
 */
export function calculateBackoffDelaySec(params: BackoffParams): number {
  const { strategy, attemptNumber, initialIntervalSec, maxIntervalSec, backoffFactor } = params;

  if (attemptNumber <= 0 || initialIntervalSec <= 0) {
    return 0;
  }

  let delay = initialIntervalSec;

  switch (strategy) {
    case "FIXED":
      delay = initialIntervalSec;
      break;

    case "LINEAR":
      delay = initialIntervalSec * attemptNumber * backoffFactor;
      break;

    case "EXPONENTIAL":
      delay = initialIntervalSec * Math.pow(backoffFactor, attemptNumber - 1);
      break;

    default:
      delay = initialIntervalSec;
  }

  // Cap calculated delay at maxIntervalSec
  return Math.min(Math.round(delay), maxIntervalSec);
}
