import { useState } from "react";
import { Switch, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppButton, AppCard, AppTextInput, ErrorState, Feedback, LoadingState } from "@/components/ui";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { retryCatalog } from "@/features/questionbank/queries";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { errorMessage } from "@/utils/errors";
import { categories, getPushSettings, quietTime, updatePushSettings, type PushSettings } from "./settings";

const categoryLabels = { SOCIAL: "Tương tác xã hội", ACADEMIC: "Học tập", GAMIFICATION: "Trò chơi và thành tích", SYSTEM: "Hệ thống" };
const switches = { push_enabled: "Nhận thông báo đẩy", sound_enabled: "Âm thanh", vibration_enabled: "Rung" } as const;

export default function PushPreferences({ owner }: { owner: string }) {
  const { colors, typography } = useAppTheme();
  const online = useNetworkStore(s => s.online);
  const cache = useQueryClient();
  const key = ["push-settings", owner] as const;
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => getPushSettings(owner, signal), enabled: online !== false, retry: retryCatalog });
  const [draft, setDraft] = useState<PushSettings>({});
  const save = useMutation({
    mutationFn: (changes: PushSettings) => updatePushSettings(owner, changes),
    onSuccess: async saved => {
      await cache.cancelQueries({ queryKey: key, exact: true });
      if (owner !== questionBankScope()) return;
      cache.setQueryData(key, saved);
      setDraft({});
    },
  });
  if (query.error) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  if (!query.data) return online === false ? <Feedback tone="info" message="Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại." /> : <LoadingState />;
  const current = query.data;
  const disabled = online === false || save.isPending;
  const hours = { ...current.quiet_hours, ...draft.quiet_hours };
  const validTimes = [draft.quiet_hours?.start_time, draft.quiet_hours?.end_time].every(t => t === undefined || quietTime.safeParse(t).success);
  const toggle = (label: string, value: boolean | undefined, change: (on: boolean) => void) => value === undefined ? null :
    <View key={label} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 }}>
      <Text style={{ color: colors.textPrimary, flex: 1 }}>{label}</Text>
      <Switch accessibilityLabel={label} value={value} disabled={disabled} onValueChange={change} />
    </View>;

  return <AppCard>
    <Text accessibilityRole="header" style={{ ...typography.heading, color: colors.textPrimary }}>Cài đặt thông báo tài khoản</Text>
    {(Object.keys(switches) as (keyof typeof switches)[]).map(field => toggle(switches[field], draft[field] ?? current[field],
      value => setDraft(previous => ({ ...previous, [field]: value }))))}
    {categories.options.map(category => toggle(categoryLabels[category], draft.categories?.[category]?.enabled ?? current.categories?.[category]?.enabled,
      enabled => setDraft(previous => ({ ...previous, categories: { ...previous.categories, [category]: { enabled } } }))))}
    {toggle("Giờ yên tĩnh", hours.enabled, enabled => setDraft(previous => ({
      ...previous,
      quiet_hours: enabled ? { ...previous.quiet_hours, enabled } : { enabled },
    })))}
    {hours.enabled && (["start_time", "end_time"] as const).map(field =>
      <AppTextInput key={field} label={field === "start_time" ? "Giờ bắt đầu" : "Giờ kết thúc"} placeholder="HH:mm" maxLength={5}
        editable={!disabled} value={hours[field] ?? ""} autoCapitalize="none" autoCorrect={false}
        error={draft.quiet_hours?.[field] !== undefined && !quietTime.safeParse(hours[field]).success ? "Nhập giờ theo định dạng HH:mm." : undefined}
        onChangeText={value => setDraft(previous => ({ ...previous, quiet_hours: { ...previous.quiet_hours, [field]: value } }))} />)}
    <AppButton title="Lưu cài đặt" loading={save.isPending} disabled={disabled || !Object.keys(draft).length || !validTimes} onPress={() => save.mutate(draft)} />
    {save.isSuccess && !Object.keys(draft).length && <Feedback message="Đã lưu cài đặt thông báo." />}
    {save.error && <Feedback tone="error" message={errorMessage(save.error)} />}
  </AppCard>;
}
