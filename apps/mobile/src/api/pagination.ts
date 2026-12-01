export type PageCursor = string | number;
export type CursorPage = {
  next_cursor?: string | null;
  pagination?: { has_next?: boolean | null; after?: number | null } | null;
};

/** An explicit null ends opaque pagination even if legacy pagination is also present. */
export function nextPageCursor(page: CursorPage, previous?: unknown, used: readonly unknown[] = []) {
  const next = "next_cursor" in page ? page.next_cursor : page.pagination?.has_next ? page.pagination.after : null;
  if (next == null || next === "" || (typeof next === "number" && next <= 0) || next === previous || used.includes(next)) return undefined;
  return next;
}
