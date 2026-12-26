import { useState } from "react";
import { errorMessage } from "@/utils/errors";
import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { canDisplayCachedRead } from "@/api/cache-access";
import { AppCard, AppTextInput, EmptyState, ErrorState, LoadingState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDate, formatRelativeTime } from "@/utils/date-time";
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
  const { colors: c } = useAppTheme();
  const viewer = useAuthStore(s => s.user?.userId);
  const detail = useTeachingClass(id);
  const roster = useClassRoster(id, !!detail.data && !detail.error);
  const [search, setSearch] = useState("");
  if (detail.isPending) return <ScreenContainer><LoadingState /></ScreenContainer>;
  if (detail.error) return <ScreenContainer><ErrorState message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} /></ScreenContainer>;
  const canEnroll = viewer != null && detail.data.lecturer_id === viewer && canDisplayCachedRead(roster.error);
  const students = canDisplayCachedRead(roster.error) ? (roster.data ?? []).filter(item =>
    searchText([item.student_code, item.full_name, item.email].join(" ")).includes(searchText(search))) : [];
  const header = <View style={{ gap: 14 }}>
    <TeachingClassCard item={detail.data} />
    {canEnroll && <ClassEnrollmentForm classId={id} />}
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
      <Text accessibilityRole="header" style={{ flex: 1, color: c.textPrimary, fontSize: 18, fontWeight: "700" }}>Danh sách sinh viên</Text>
      {roster.data && <Text style={{ color: c.textMuted, fontSize: 13 }}>{search ? `${students.length}/` : ""}{roster.data.length} người</Text>}
    </View>
    <AppTextInput label="Tìm sinh viên trong lớp" placeholder="Họ tên, MSSV hoặc email" value={search} onChangeText={setSearch} />
  </View>;
  return <CatalogList query={roster} items={students} header={header} emptyTitle={search ? "Không tìm thấy sinh viên phù hợp" : "Lớp chưa có sinh viên"}
    itemKey={(item, index) => String(item.user_id ?? `student-${index}`)} renderItem={item => <StudentCard student={item} />}
    onRefresh={() => { void Promise.all([detail.refetch(), roster.refetch()]); }} />;
}

function StudentCard({ student }: { student: ClassStudent }) {
  const { colors: c } = useAppTheme();
  const birth = formatDate(student.date_of_birth);
  const enrolled = formatRelativeTime(student.enrolled_at);
  const initials = (student.full_name ?? "SV").trim().split(/\s+/).slice(-2).map(w => w.charAt(0)).join("").toUpperCase();
  const details = [student.class_name, student.major, student.school_faculty].filter(Boolean).join(" · ");
  return <AppCard style={{ padding: 14, gap: 8, borderRadius: 18 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}>
        <Text style={{ color: c.primaryDark, fontSize: 14, fontWeight: "800" }}>{initials}</Text>
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 15, fontWeight: "700" }}>{student.full_name || "Sinh viên"}</Text>
        {!!student.student_code && <Text selectable style={{ color: c.textMuted, fontSize: 13 }}>MSSV {student.student_code}</Text>}
      </View>
      {!!enrolled && <Text style={{ color: c.textMuted, fontSize: 11 }}>Vào lớp {enrolled.toLowerCase()}</Text>}
    </View>
    {(!!details || !!student.email || !!birth) && <View style={{ gap: 3, paddingLeft: 54 }}>
      {!!student.email && <Text selectable numberOfLines={1} style={{ color: c.textPrimary, fontSize: 13 }}>{student.email}</Text>}
      {!!details && <Text numberOfLines={2} style={{ color: c.textMuted, fontSize: 12 }}>{details}</Text>}
      {!!birth && <Text style={{ color: c.textMuted, fontSize: 12 }}>Ngày sinh {birth}</Text>}
    </View>}
  </AppCard>;
}
