import type { Person, RelationAction } from "./model";
import type { getRelationList } from "./service";
export function relationRows(pages: Awaited<ReturnType<typeof getRelationList>>[]) {
  const rows: { person: Person; subtitle?: string; details: string[]; actions: RelationAction[] }[] = [];
  for (const page of pages) {
    if (page.kind === "sent") page.data.items?.forEach(row => rows.push({ person: row.receiver ?? {}, subtitle: row.status ?? "Chưa xác định trạng thái", details: row.created_at ? [row.created_at] : [], actions: row.status === "PENDING" ? ["cancel"] : [] }));
    else if (page.kind === "received") page.data.items?.forEach(row => rows.push({ person: row.requester ?? {}, subtitle: row.status ?? "Chưa xác định trạng thái", details: row.created_at ? [row.created_at] : [], actions: row.status === "PENDING" ? ["accept", "decline"] : [] }));
    else if (page.kind === "friends") page.data.items?.forEach(row => rows.push({ person: row, subtitle: "Trong danh sách bạn bè", details: row.friends_since ? [`Bạn bè từ: ${row.friends_since}`] : [], actions: ["unfriend"] }));
    else if (page.kind === "following") page.data.items?.forEach(row => rows.push({ person: row, subtitle: row.friend === true ? "Bạn bè · Đang theo dõi" : "Đang theo dõi", details: [row.role, row.school_faculty, row.code, row.followed_at].filter((v): v is string => !!v), actions: ["unfollow"] }));
    else if (page.kind === "followers") page.data.items?.forEach(row => rows.push({ person: row, subtitle: row.friend === true ? "Bạn bè · Người theo dõi" : "Người theo dõi", details: [row.role, row.school_faculty, row.code, row.followed_me_at].filter((v): v is string => !!v), actions: row.following_back === true ? ["unfollow"] : row.following_back === false ? ["follow"] : [] }));
    else page.data.items?.forEach(row => rows.push({ person: row, subtitle: "Trong danh sách đã chặn", details: row.blocked_at ? [row.blocked_at] : [], actions: ["unblock"] }));
  }
  const seen = new Set<number>(); return rows.filter(row => row.person.user_id == null || (!seen.has(row.person.user_id) && !!seen.add(row.person.user_id)));
}
