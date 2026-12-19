/**
 * Turns user-supplied text into something safe to hand to `new RegExp()`.
 *
 * GET /api/listings built its area filter as `new RegExp(q.area, "i")` straight from
 * the query string. Two problems with that:
 *
 *   1. The input is a regex, not a string. `?area=.*` matches every listing;
 *      `?area=(a+)+$` is a classic catastrophic-backtracking pattern that pins a CPU
 *      core for as long as the query runs. Mongo evaluates it server-side, so one
 *      request can degrade the database for everyone.
 *   2. An unanchored regex cannot use the areaTag index, so every search is a
 *      collection scan regardless.
 *
 * Escaping fixes (1) outright. (2) wants a text index eventually, but a literal
 * substring match is at least predictable in cost.
 */

/** Escapes every character that carries meaning inside a regular expression. */
export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Case-insensitive "contains this literal text" matcher for a Mongo query.
 *
 * The length cap is a second guard: even fully escaped, a very long alternation of
 * literals is needless work for a search box. 80 characters is far more than any
 * real Nigerian area name.
 */
export function literalContains(input: string, maxLength = 80): RegExp {
  return new RegExp(escapeRegex(input.trim().slice(0, maxLength)), "i");
}
