import type { Person, RelationAction } from "./model";
import type { getRelationList } from "./service";
import { formatDateTime } from "@/utils/date-time";

const statusLabels = { NONE: "Không có lời mời", PENDING: "Đang chờ phản hồi", ACCEPTED: "Đã chấp nhận", DECLINED: "Đã từ chối" };
const roleLabels = { STUDENT: "Sinh viên", LECTURER: "Giảng viên", ADMIN: "Quản trị viên" };
function dateDetails(value?: string | null, prefix?: string): string[] {
  const date = formatDateTime(value);
  return date ? [prefix ? `${prefix} ${date}` : date] : [];
}
export function relationRows(pages: Awaited<ReturnType<typeof getRelationList>>[]) {
  const rows: { person: Person; subtitle?: string; details: string[]; actions: RelationAction[] }[] = [];
  for (const page of pages) {
    if (page.kind === "sent") page.data.items?.forEach(row => rows.push({
      person: row.receiver ?? {}, subtitle: row.status ? statusLabels[row.status] : "Chưa xác định trạng thái",
      details: dateDetails(row.created_at), actions: row.status === "PENDING" ? ["cancel"] : [],
    }));
    else if (page.kind === "received") page.data.items?.forEach(row => rows.push({
      person: row.requester ?? {}, subtitle: row.status ? statusLabels[row.status] : "Chưa xác định trạng thái",
      details: dateDetails(row.created_at), actions: row.status === "PENDING" ? ["accept", "decline"] : [],
    }));
    else if (page.kind === "friends") page.data.items?.forEach(row => rows.push({
      person: row, subtitle: "Bạn bè", details: dateDetails(row.friends_since, "Kết bạn từ"), actions: ["unfriend"],
    }));
    else if (page.kind === "following") page.data.items?.forEach(row => rows.push({
      person: row, subtitle: row.friend === true ? "Bạn bè · Đang theo dõi" : "Đang theo dõi",
      details: [row.role ? roleLabels[row.role] : null, row.school_faculty, row.code].filter((v): v is string => !!v),
      actions: ["unfollow"],
    }));
    else if (page.kind === "followers") page.data.items?.forEach(row => rows.push({
      person: row, subtitle: row.friend === true ? "Bạn bè · Người theo dõi" : "Người theo dõi",
      details: [row.role ? roleLabels[row.role] : null, row.school_faculty, row.code].filter((v): v is string => !!v),
      actions: row.following_back === true ? ["unfollow"] : row.following_back === false ? ["follow"] : [],
    }));
    else page.data.items?.forEach(row => rows.push({
      person: row, subtitle: "Đã chặn", details: dateDetails(row.blocked_at), actions: ["unblock"],
    }));
  }
  const seen = new Set<number>();
  return rows.filter(row => row.person.user_id == null || (!seen.has(row.person.user_id) && !!seen.add(row.person.user_id)));
}

export type PeopleOrder = "recent" | "name";
/** "Mới nhất" keeps the server order (newest first); "Tên A–Z" sorts by full name the Vietnamese way. */
export function sortPeople<T>(rows: T[], order: PeopleOrder, name: (row: T) => string | null | undefined): T[] {
  if (order === "recent") return rows;
  const collator = new Intl.Collator("vi", { sensitivity: "base", numeric: true });
  return [...rows].sort((a, b) => {
    const x = name(a)?.trim(), y = name(b)?.trim();
    if (!x || !y) return x ? -1 : y ? 1 : 0;
    return collator.compare(x, y);
  });
}
