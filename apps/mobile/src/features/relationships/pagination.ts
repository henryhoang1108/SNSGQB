import { nextPageCursor, type CursorPage } from "@/api/pagination";
export { nextPageCursor as nextRelationCursor, type PageCursor as RelationPageParam } from "@/api/pagination";

export function blockPageProgress(data: CursorPage, previous?: unknown, used: readonly unknown[] = []) {
  const next = nextPageCursor(data, previous, used);
  if (next !== undefined) return { state: "more", next } as const;
  const complete = "next_cursor" in data ? data.next_cursor === null : data.pagination?.has_next === false;
  return { state: complete ? "complete" : "incomplete" } as const;
}
