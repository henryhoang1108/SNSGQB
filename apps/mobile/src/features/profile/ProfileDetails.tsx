import { ScrollView, Text, View } from "react-native";
import { Icon, type IconName } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { AccountDeletionStatus } from "./AccountDeletionStatus";
import { genderLabels, type Profile } from "./model";

export function ProfileDetails({ profile }: { profile: Profile }) {
  const { colors: c } = useAppTheme();
  const fields: { label: string; value?: string | null; icon: IconName }[] = [
    { label: "Giới thiệu", value: profile.bio, icon: "person" },
    { label: "Email", value: profile.email, icon: "mail" },
    { label: "Vai trò", value: profile.role === "LECTURER" ? "Giảng viên" : "Sinh viên", icon: "identity" },
    { label: profile.role === "LECTURER" ? "Mã giảng viên" : "Mã sinh viên", value: profile.student_lecturer_code, icon: "identity" },
    { label: "Khoa / Trường", value: profile.school_faculty, icon: "school" },
    { label: "Chuyên ngành", value: profile.major, icon: "book" },
    { label: "Lớp", value: profile.class_name, icon: "people" },
    { label: "Ngày sinh", value: profile.date_of_birth?.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1"), icon: "calendar" },
    { label: "Giới tính", value: profile.gender && genderLabels[profile.gender], icon: "person" },
    { label: "Múi giờ", value: profile.timezone === "Asia/Ho_Chi_Minh" ? "Giờ Việt Nam (UTC+7)" : profile.timezone, icon: "clock" },
    { label: "Câu hỏi đã đề xuất", value: profile.total_proposed_questions?.toString(), icon: "book" },
    { label: "Điểm tích lũy", value: profile.gamification_points?.toString(), icon: "school" },
    { label: "Huy hiệu", value: profile.badges_count?.toString(), icon: "identity" },
  ];
  return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}>
    {fields.filter(field => field.value != null && field.value !== "").map(field => <View key={field.label} style={{ flexDirection: "row", gap: 12, paddingVertical: 13, borderBottomWidth: 0.5, borderBottomColor: c.divider }}>
      <View style={{ paddingTop: 3 }}><Icon name={field.icon} size={18} color={c.textMuted} /></View>
      <View style={{ flex: 1, gap: 3 }}><Text style={{ color: c.textMuted, fontSize: 11 }}>{field.label}</Text><Text selectable style={{ color: c.textPrimary, fontSize: 14, lineHeight: 21 }}>{field.value}</Text></View>
    </View>)}
    {profile.verified != null && <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 16 }}><Icon name={profile.verified ? "check" : "info"} size={16} color={c.textMuted} /><Text style={{ color: c.textMuted, fontSize: 13 }}>{profile.verified ? "Tài khoản đã xác minh" : "Tài khoản chưa xác minh"}</Text></View>}
    <AccountDeletionStatus userId={profile.user_id} />
  </ScrollView>;
}
