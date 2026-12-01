import { useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { canDisplayCachedRead } from "@/api/cache-access";
import { AppCard, AppTextInput, EmptyState, ErrorState, LoadingState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDateTime } from "@/utils/date-time";
import { ClassEnrollmentForm } from "./ClassEnrollmentForm";
import { CatalogList } from "./components";
import { routeId, searchText } from "./model";
import { TeachingClassCard } from "./TeachingClassCard";
import type { ClassStudent } from "./teaching-classes.model";
import { useClassRoster, useTeachingClass } from "./teaching-classes.queries";

export default function CourseClassDetailScreen() {
  const params = useLocalSearchParams<{ classId?: string | string[] }>();
  const id = routeId(params.classId);
  if (id == null) return <ScreenContainer><EmptyState title="Mã lớp học phần không hợp lệ" /></ScreenContainer>;
  return <ClassDetail key={id} id={id} />;
}

function ClassDetail({ id }: { id: number }) {
  const viewer = useAuthStore(s => s.user?.userId);
  const detail = useTeachingClass(id);
  const roster = useClassRoster(id, !!detail.data && !detail.error);
  const [search, setSearch] = useState("");
  if (detail.isPending) return <ScreenContainer><LoadingState /></ScreenContainer>;
  if (detail.error) return <ScreenContainer><ErrorState message={detail.error.message} onRetry={() => void detail.refetch()} /></ScreenContainer>;
  const canEnroll = viewer != null && detail.data.lecturer_id === viewer && canDisplayCachedRead(roster.error);
  const students = canDisplayCachedRead(roster.error) ? (roster.data ?? []).filter(item =>
    searchText([item.student_code, item.full_name, item.email].join(" ")).includes(searchText(search))) : [];
  const header = <View style={{ gap: 12 }}>
    <TeachingClassCard item={detail.data} />
    {canEnroll && <ClassEnrollmentForm classId={id} />}
    <AppTextInput label="Tìm sinh viên trong lớp" placeholder="Họ tên, MSSV hoặc email" value={search} onChangeText={setSearch} />
  </View>;
  return <CatalogList query={roster} items={students} header={header} emptyTitle={search ? "Không tìm thấy sinh viên phù hợp" : "Lớp chưa có sinh viên"}
    itemKey={(item, index) => String(item.user_id ?? `student-${index}`)} renderItem={item => <StudentCard student={item} />}
    onRefresh={() => { void Promise.all([detail.refetch(), roster.refetch()]); }} />;
}

function StudentCard({ student }: { student: ClassStudent }) {
  const { colors, typography } = useAppTheme();
  const birth = formatDateTime(student.date_of_birth);
  const enrolled = formatDateTime(student.enrolled_at);
  return <AppCard>
    <Text style={{ ...typography.subheading, color: colors.textPrimary }}>{student.full_name || "Sinh viên"}</Text>
    {!!student.student_code && <Text selectable style={{ color: colors.textMuted }}>MSSV · {student.student_code}</Text>}
    {!!student.email && <Text selectable style={{ color: colors.textMuted }}>{student.email}</Text>}
    {!!student.class_name && <Text style={{ color: colors.textMuted }}>Lớp sinh hoạt · {student.class_name}</Text>}
    {!!student.school_faculty && <Text style={{ color: colors.textMuted }}>{student.school_faculty}</Text>}
    {!!student.major && <Text style={{ color: colors.textMuted }}>Chuyên ngành · {student.major}</Text>}
    {!!birth && <Text style={{ color: colors.textMuted }}>Ngày sinh · {birth}</Text>}
    {!!enrolled && <Text style={{ color: colors.textMuted }}>Ghi danh · {enrolled}</Text>}
  </AppCard>;
}
