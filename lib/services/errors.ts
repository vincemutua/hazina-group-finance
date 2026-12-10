// A rule the treasurer can fix, with the form field it belongs to. Anything else is a bug.

export class ServiceError extends Error {
  constructor(
    message: string,
    public field?: string,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string; field?: string };

/** Run a service call and turn a ServiceError into a result the form can show. */
export async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof ServiceError) return { ok: false, error: e.message, field: e.field };
    throw e;
  }
}

/** Refuse times more than 10 minutes ahead (a phone's clock may drift a little). */
export function requireNotFuture(at: Date, now: Date, field = "paidAt") {
  if (at.getTime() > now.getTime() + 10 * 60_000) throw new ServiceError("That date and time is in the future.", field);
}
