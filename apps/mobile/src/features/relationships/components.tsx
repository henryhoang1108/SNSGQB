import { Alert, Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useEffect, useState } from "react";
import { router, useIsFocused } from "expo-router";
import { AppButton, AppCard, Avatar, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useRelationMutation } from "./queries";
import { relationshipError } from "./service";
import type { Person, RelationAction } from "./model";
import { Icon, type IconName } from "@/components/design";
import { SocialSheet } from "@/features/social/SocialSheet";
import { confirmAction } from "@/utils/confirm";
export const actionLabels: Record<RelationAction, string> = { request: "Gửi lời mời kết bạn", accept: "Chấp nhận", decline: "Từ chối", cancel: "Rút lời mời", unfriend: "Hủy kết bạn", follow: "Theo dõi", unfollow: "Bỏ theo dõi", block: "Chặn người dùng", unblock: "Bỏ chặn" };
const actionIcons: Record<RelationAction, IconName> = { request: "groupAdd", accept: "check", decline: "close", cancel: "close", unfriend: "people", follow: "plus", unfollow: "check", block: "lock", unblock: "lock" };
export function RelationshipButtons({ owner, userId, actions, compact = false, appearance = "buttons", style, onSuccess }: {
  owner: string; userId: number; actions: RelationAction[]; compact?: boolean; appearance?: "buttons" | "menu"; style?: StyleProp<ViewStyle>; onSuccess?: () => void;
}) {
  const mutation = useRelationMutation();
  const { colors: c } = useAppTheme();
  const run = (action: RelationAction) => {
    if (mutation.isPending || owner !== questionBankScope()) return;
    const send = () => { if (owner !== questionBankScope()) return;
      if (onSuccess) mutation.mutate({ owner, userId, action }, { onSuccess: () => { if (owner === questionBankScope()) onSuccess(); } });
      else mutation.mutate({ owner, userId, action });
    };
    const confirmations: Partial<Record<RelationAction, string>> = {
      cancel: "Rút lại lời mời kết bạn đã gửi?", decline: "Từ chối lời mời kết bạn này?", unfollow: "Bỏ theo dõi người dùng này?" };
    const message = confirmations[action];
    if (message) { confirmAction(`${actionLabels[action]}?`, message, "Xác nhận", send); return; }
    if (action === "block" || action === "unfriend") Alert.alert(`${actionLabels[action]}?`, action === "block" ? "Quan hệ bạn bè và theo dõi sẽ bị hủy. Bạn có thể bỏ chặn sau." : "Hủy quan hệ bạn bè với người dùng này?", [
      { text: "Hủy", style: "cancel" }, { text: "Xác nhận", style: "destructive", onPress: send },
    ]); else send();
  };
  return <View style={[{ gap: 8 }, compact && appearance === "buttons" && { flexDirection: "row", flexWrap: "wrap" }, style]}>{actions.map(action => appearance === "menu" ? <Pressable key={action} accessibilityRole="button" accessibilityLabel={actionLabels[action]} accessibilityState={{ disabled: !!mutation.isPending }} disabled={mutation.isPending} onPress={() => run(action)}
    style={({ pressed }) => ({ minHeight: 52, padding: 12, gap: 12, flexDirection: "row", alignItems: "center", borderRadius: 10, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
    <Icon name={actionIcons[action]} size={20} color={action === "block" || action === "unfriend" ? c.danger : c.textPrimary} />
    <Text style={{ color: action === "block" || action === "unfriend" ? c.danger : c.textPrimary, fontSize: 15, flexShrink: 1 }}>{actionLabels[action]}</Text>
  </Pressable> : <AppButton key={action} compact={compact} icon={compact ? actionIcons[action] : undefined} title={compact && action === "request" ? "Thêm bạn bè" : compact && action === "unfollow" ? "Đang theo dõi" : actionLabels[action]} accessibilityLabel={actionLabels[action]} selected={compact && action === "unfollow" ? true : undefined} disabled={mutation.isPending} loading={mutation.isPending && mutation.variables?.action === action}
    style={compact ? { flexGrow: 1, flexBasis: 100 } : undefined} variant={action === "block" || action === "unfriend" ? "danger" : compact && action === "accept" ? "primary" : "secondary"} onPress={() => run(action)} />)}
    {mutation.error && mutation.variables?.owner === owner && <View style={compact ? { width: "100%" } : undefined}><Feedback tone="error" message={relationshipError(mutation.error)} /></View>}
    {!compact && appearance !== "menu" && mutation.isSuccess && mutation.variables?.owner === owner && <Feedback tone="success" message="Đã lưu thay đổi. Danh sách đang được cập nhật." />}
  </View>;
}
export function PersonCard({ person, subtitle, details, actions = [], owner }: { person: Person; subtitle?: string; details?: string[]; actions?: RelationAction[]; owner: string }) {
  const { colors: c } = useAppTheme(); const id = person.user_id; const focused = useIsFocused();
  const [menu, setMenu] = useState<string | null>(null); const scope = `${owner}:${id}`;
  useEffect(() => { setMenu(null); }, [owner, id, focused]);
  const valid = id != null && Number.isSafeInteger(id) && id > 0;
  const primary = actions.filter(action => action !== "unfriend" && action !== "block");
  const secondary = actions.filter(action => action === "unfriend" || action === "block");
  const currentSession = () => focused && owner === questionBankScope();
  return <AppCard style={{ padding: 14, gap: 12, borderRadius: 14, shadowOpacity: 0, elevation: 0, borderWidth: 0.5, borderColor: c.divider }}>
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Xem hồ sơ ${person.full_name ?? "người dùng"}`} accessibilityState={{ disabled: !valid }} disabled={!valid}
        onPress={() => { if (currentSession() && valid) router.push({ pathname: "/social/user", params: { userId: String(id) } }); }}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.7 : 1, minHeight: 52 })}>
        <Avatar uri={person.avatar_url} frameUri={person.frame_url} name={person.full_name} size={50} />
        <View style={{ flex: 1, gap: 3 }}><Text numberOfLines={2} style={{ color: c.textPrimary, fontSize: 15, lineHeight: 21, fontWeight: "600" }}>{person.full_name ?? "Chưa có tên người dùng"}</Text>
          {!!subtitle && <Text numberOfLines={2} style={{ color: c.textMuted, fontSize: 12, lineHeight: 18 }}>{subtitle}</Text>}
          {!!details?.length && <Text numberOfLines={2} style={{ color: c.textMuted, fontSize: 11, lineHeight: 17 }}>{details.join(" · ")}</Text>}
        </View>
      </Pressable>
      {valid && secondary.length > 0 && <AppButton compact iconOnly icon="more" title="Tùy chọn người dùng" variant="ghost" onPress={() => { if (currentSession()) setMenu(scope); }} />}
    </View>
    {valid && primary.length > 0 && <RelationshipButtons owner={owner} userId={id} actions={primary} compact />}
    {valid && focused && menu === scope && secondary.length > 0 && <SocialSheet title={person.full_name ?? "Tùy chọn người dùng"} compact onClose={() => setMenu(null)}>
      <RelationshipButtons owner={owner} userId={id} actions={secondary} appearance="menu" onSuccess={() => setMenu(null)} />
    </SocialSheet>}
  </AppCard>;
}
