/** Display API timestamps in the device timezone, without exposing ISO/offset codes. */
export function formatDateTime(value?: string | null, timeZone?: string): string | null {
  if (!value?.trim()) return null;
  const text = value.trim();
  // Do not let Date.parse turn arbitrary labels or short numeric IDs into dates.
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate() || Number(match[4] ?? 0) > 23 || Number(match[5] ?? 0) > 59 || Number(match[6] ?? 0) > 59) return null;
  if (match[4] == null) return `${match[3]}/${match[2]}/${match[1]}`;
  // Java timestamps may include micro/nanoseconds; normalize for native Date parsers.
  const date = new Date(text.replace(" ", "T").replace(/(\.\d{3})\d+/, "$1")); if (!Number.isFinite(date.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", ...(timeZone ? { timeZone } : {}) }).formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value ?? "";
    return `${part("day")}/${part("month")}/${part("year")} · ${part("hour")}:${part("minute")}`;
  } catch { return null; }
}

export function formatDate(value?: string | null, timeZone?: string): string | null {
  return formatDateTime(value, timeZone)?.split(" · ")[0] ?? null;
}

export function formatTime(value?: string | null, timeZone?: string): string | null {
  const formatted = formatDateTime(value, timeZone);
  return formatted?.split(" · ")[1] ?? null;
}

/**
 * Social-style relative time ("Vừa xong", "5 phút", "3 giờ", "Hôm qua lúc 08:30", "4 ngày"),
 * falling back to the calendar date after a week. Returns null for values formatDateTime rejects.
 */
export function formatRelativeTime(value?: string | null, now: number = Date.now(), timeZone?: string): string | null {
  const full = formatDateTime(value, timeZone);
  if (!full || !value) return full;
  if (!/[T ]\d{2}:\d{2}/.test(value)) return full; // date-only values have no time to compare
  const at = new Date(value.trim().replace(" ", "T").replace(/(\.\d{3})\d+/, "$1")).getTime();
  const diff = now - at;
  if (!Number.isFinite(diff) || diff < -60_000) return full; // clock skew or future dates: show the exact time
  const minutes = Math.floor(Math.max(diff, 0) / 60_000);
  if (minutes < 1) return "Vừa xong";
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ`;
  if (hours < 48) return `Hôm qua lúc ${formatTime(value, timeZone)}`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày`;
  return formatDate(value, timeZone);
}

/** Chat-style day divider: "Hôm nay", "Hôm qua", "Thứ Hai, 08/12", or the full date for other years. */
export function chatDayLabel(value?: string | null, now = new Date()): string | null {
  const day = formatDate(value);
  if (!day || !value) return day;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return day;
  const today = formatDate(now.toISOString());
  const yesterday = formatDate(new Date(now.getTime() - 86_400_000).toISOString());
  if (day === today) return "Hôm nay";
  if (day === yesterday) return "Hôm qua";
  const [d, m, y] = day.split("/");
  if (y && y !== today?.split("/")[2]) return day;
  const weekday = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"][date.getDay()];
  return `${weekday}, ${d}/${m}`;
}
