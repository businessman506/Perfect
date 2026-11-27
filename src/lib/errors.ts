/** Problem-details shaped error used across the app (tech spec 3.4). */
export type ProblemCode =
  | 'bad_request'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'stale_write'
  | 'invalid'
  | 'rate_limited'
  | 'ai_unavailable'
  | 'maintenance'
  | 'not_configured'
  | 'network'
  | 'unknown';

export class AppError extends Error {
  readonly code: ProblemCode;
  readonly retryAfter?: number;
  constructor(code: ProblemCode, message: string, retryAfter?: number) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

/** Calm, user-facing copy. Errors say what happened to the person's data first (spec 13.1 rule 5). */
export function userMessage(err: unknown): string {
  const code = err instanceof AppError ? err.code : 'unknown';
  switch (code) {
    case 'unauthenticated':
      return 'Your session ended. Sign in again to continue.';
    case 'forbidden':
      return "This isn't available to your account.";
    case 'not_found':
      return "We couldn't find that. It may have been removed.";
    case 'conflict':
      return err instanceof AppError ? err.message : 'That changed since you opened it. Refresh and try again.';
    case 'invalid':
      return err instanceof AppError ? err.message : 'Some details need another look.';
    case 'rate_limited':
      return "You've reached today's limit. You can try again later.";
    case 'ai_unavailable':
      return 'Coach is resting. Nothing was lost, so try again shortly.';
    case 'not_configured':
      return err instanceof AppError ? err.message : 'This needs the PERFECT server, which is not set up in this build.';
    case 'network':
      return "You're offline. Your saved data hasn't changed.";
    default:
      return "Something went wrong. Your saved data hasn't changed.";
  }
}

export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const message = err instanceof Error ? err.message : String(err);
  if (/network|fetch failed|Failed to fetch/i.test(message)) return new AppError('network', message);
  return new AppError('unknown', message);
}
