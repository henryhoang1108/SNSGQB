import { nextCursor } from "@/features/social/model";

export type RelationPageParam = string | number;
type CursorPage = {
  next_cursor?: string | null;
  pagination?: { has_next?: boolean | null; after?: number | null } | null;
};

export function nextRelationCursor(data: CursorPage, previous?: unknown, used: readonly unknown[] = []) {
  if ("next_cursor" in data) {
    const cursor = data.next_cursor;
    return cursor && cursor !== previous && !used.includes(cursor) ? cursor : undefined;
  }
  return nextCursor(data, typeof previous === "number" ? previous : undefined,
    used.filter((page): page is number => typeof page === "number"));
}

export function blockPageProgress(data: CursorPage, previous?: unknown, used: readonly unknown[] = []) {
  const next = nextRelationCursor(data, previous, used);
  if (next !== undefined) return { state: "more", next } as const;
  const complete = "next_cursor" in data ? data.next_cursor === null : data.pagination?.has_next === false;
  return { state: complete ? "complete" : "incomplete" } as const;
}
