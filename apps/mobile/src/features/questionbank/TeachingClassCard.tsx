import { Text } from "react-native";
import { AppButton, AppCard } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDateTime } from "@/utils/date-time";
import type { TeachingClass } from "./teaching-classes.model";

export function TeachingClassCard({ item, onOpen }: { item: TeachingClass; onOpen?: () => void }) {
  const { colors, typography } = useAppTheme();
  const title = item.class_code || (item.course_class_id != null ? `Lớp #${item.course_class_id}` : "Lớp học phần");
  const subject = [item.subject_code, item.subject_name].filter(Boolean).join(" · ");
  const created = !onOpen && formatDateTime(item.created_at);
  return <AppCard>
    <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>{title}</Text>
    {!!subject && <Text style={{ ...typography.body, color: colors.textPrimary }}>{subject}</Text>}
    {!!item.semester_name && <Text style={{ color: colors.textMuted }}>Học kỳ {item.semester_name}{item.active_semester ? " · Đang mở" : ""}</Text>}
    {!!item.lecturer_name && <Text style={{ color: colors.textMuted }}>Giảng viên · {item.lecturer_name}</Text>}
    {item.total_students != null && <Text style={{ color: colors.textMuted }}>{item.total_students} sinh viên</Text>}
    {!!created && <Text style={{ color: colors.textMuted }}>Ngày tạo · {created}</Text>}
    {onOpen && <AppButton compact title="Xem lớp" accessibilityLabel={`Xem lớp ${title}`} variant="secondary"
      disabled={item.course_class_id == null} onPress={onOpen} />}
  </AppCard>;
}
