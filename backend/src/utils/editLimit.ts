/** A published listing can be edited this many times in its life. */
export const MAX_LISTING_EDITS = 3;

export const editsLeft = (editCount = 0) => Math.max(MAX_LISTING_EDITS - editCount, 0);

/** Drafts and rejected listings are still being fixed for review, so they don't count. */
export const editsCount = (status: string) => status !== "draft" && status !== "rejected";

/** True if any submitted field differs from what is saved. */
export function changesSomething(saved: object, submitted: object): boolean {
  const current = saved as Record<string, unknown>;
  return Object.entries(submitted).some(
    ([key, value]) => value !== undefined && JSON.stringify(value) !== JSON.stringify(current[key])
  );
}
