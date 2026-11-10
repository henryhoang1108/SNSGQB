import { Alert, Text, View } from "react-native";
import { router } from "expo-router";
import { AppButton, AppCard, Avatar, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useRelationMutation } from "./queries";
import { relationshipError } from "./service";
import type { Person, RelationAction } from "./model";
export const actionLabels: Record<RelationAction, string> = { request: "Gửi lời mời kết bạn", accept: "Chấp nhận", decline: "Từ chối", cancel: "Rút lời mời", unfriend: "Hủy kết bạn", follow: "Theo dõi", unfollow: "Bỏ theo dõi", block: "Chặn người dùng", unblock: "Bỏ chặn" };
export function RelationshipButtons({ owner, userId, actions }: { owner: string; userId: number; actions: RelationAction[] }) {
  const mutation = useRelationMutation();
  const run = (action: RelationAction) => {
    if (mutation.isPending || owner !== questionBankScope()) return;
    const send = () => { if (owner === questionBankScope()) mutation.mutate({ owner, userId, action }); };
    if (action === "block" || action === "unfriend") Alert.alert(`${actionLabels[action]}?`, action === "block" ? "Theo Swagger, backend sẽ hủy quan hệ bạn bè và theo dõi hai chiều. Chỉ cập nhật sau xác nhận server." : "Hủy quan hệ bạn bè với người dùng này?", [
      { text: "Hủy", style: "cancel" }, { text: "Xác nhận", style: "destructive", onPress: send },
    ]); else send();
  };
  return <View style={{ gap: 8 }}>{actions.map(action => <AppButton key={action} title={actionLabels[action]} disabled={mutation.isPending} loading={mutation.isPending && mutation.variables?.action === action}
    variant={action === "block" || action === "unfriend" ? "danger" : "secondary"} onPress={() => run(action)} />)}
    {mutation.error && mutation.variables?.owner === owner && <Feedback tone="error" message={relationshipError(mutation.error)} />}
    {mutation.isSuccess && mutation.variables?.owner === owner && <Feedback tone="success" message="Server đã xác nhận. Đang đồng bộ trạng thái từ backend." />}
  </View>;
}
export function PersonCard({ person, subtitle, details, actions = [], owner }: { person: Person; subtitle?: string; details?: string[]; actions?: RelationAction[]; owner: string }) {
  const { colors: c } = useAppTheme(); const id = person.user_id;
  return <AppCard><View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}><Avatar uri={person.avatar_url} name={person.full_name} size={44} />
    <View style={{ flex: 1, gap: 6 }}><Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: "600" }}>{person.full_name ?? "Chưa có tên người dùng"}</Text>
      {subtitle && <Text style={{ color: c.textMuted }}>{subtitle}</Text>}</View></View>
    {details?.map((text, i) => <Text key={i} style={{ color: c.textMuted, lineHeight: 22 }}>{text}</Text>)}
    <AppButton icon="person" title="Xem hồ sơ" variant="ghost" disabled={id == null || id <= 0} onPress={() => router.push({ pathname: "/social/user", params: { userId: String(id) } })} />
    {id != null && id > 0 && <RelationshipButtons owner={owner} userId={id} actions={actions} />}
  </AppCard>;
}
