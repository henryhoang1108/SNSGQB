import { useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { AppButton, Feedback } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { SocialSheet } from "@/features/social/SocialSheet";
import { formatDateTime } from "@/utils/date-time";
import { needsPurchaseCheck, performCosmeticAction, refresh, type CosmeticAction } from "./actions";
import { acquisitionLabels, coinFormat, expired, rarityLabels, typeLabels, type DisplayItem, type Equipped } from "./model";
import { cosmeticIssue } from "./service";

export function CosmeticImage({ url, size = 48 }: { url?: string | null; size?: number }) {
  const { colors } = useAppTheme();
  const [failed, setFailed] = useState<string>();
  const uri = url?.trim();
  return <View style={{ width: size, height: size, borderRadius: 12, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceMuted }}>
    {uri && /^https:\/\//i.test(uri) && failed !== uri ? <Image source={{ uri }} onError={() => setFailed(uri)} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
      : <Icon name="image" size={size * 0.45} color={colors.textMuted} />}
  </View>;
}

export function CosmeticRow({ item, status, onPress }: { item: DisplayItem; status?: string; onPress: () => void }) {
  const { colors, typography } = useAppTheme();
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({
    flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 8, opacity: pressed ? 0.65 : 1,
  })}>
    <CosmeticImage url={item.asset_url} />
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ ...typography.body, color: colors.textPrimary, fontWeight: "600" }}>{item.name}</Text>
      <Text style={{ ...typography.caption, color: colors.textMuted }}>{typeLabels[item.type]}{item.rarity ? ` · ${rarityLabels[item.rarity]}` : ""}</Text>
      {item.price != null && <Text style={{ ...typography.body, color: colors.accent, fontWeight: "700" }}>{coinFormat.format(item.price)} Xu</Text>}
      {status && <Text style={{ ...typography.caption, color: colors.primaryDark }}>{status}</Text>}
    </View>
    <Icon name="chevron" size={16} color={colors.textMuted} />
  </Pressable>;
}

type Command = CosmeticAction["action"];
export function CosmeticDetails({ owner, item, shopping, owned, balance, equipped, canChange, onClose, onRefresh }: {
  owner: string; item: DisplayItem; shopping: boolean; owned: boolean; balance?: number; equipped?: Equipped;
  canChange: boolean; onClose: () => void; onRefresh: () => void;
}) {
  const { colors, typography, spacing } = useAppTheme();
  const mutation = useMutation({ mutationFn: performCosmeticAction, retry: false, networkMode: "always" });
  const sync = useMutation({ mutationFn: (profile: boolean) => refresh(owner, profile), retry: false, networkMode: "always" });
  const [bought, setBought] = useState(false);
  const [confirmPrice, setConfirmPrice] = useState<number>();
  const slot = equipped?.[item.type];
  const inUse = slot?.cosmetic_id === item.cosmetic_id;
  const isOwned = owned || bought || inUse;
  const pastEnd = expired(item);
  const price = item.price;
  const write = mutation.variables?.action;
  const command: Command | undefined = needsPurchaseCheck(owner, item) ? "reconcile" : inUse ? "unequip"
    : isOwned ? "equip" : shopping && price != null ? "buy" : undefined;
  const purchaseDisabled = command === "buy" && (pastEnd || balance == null || price == null || balance < price);
  const unavailable = command === "equip" && !shopping && pastEnd;
  const missingSlots = (command === "equip" || command === "unequip") && equipped == null;
  const canSubmit = command === "reconcile" || (command === "buy" ? canChange && !purchaseDisabled
    : canChange && equipped != null && !unavailable);
  const confirmed = command === "buy" && confirmPrice != null && confirmPrice === price;
  const run = (action: Command) => {
    if (mutation.isPending || sync.isPending || !canSubmit) return;
    sync.reset();
    mutation.mutate({ owner, item, action, slotId: slot?.cosmetic_id }, {
      onSuccess: result => { if (result.status === "bought" || result.status === "owned") setBought(true); },
    });
    setConfirmPrice(undefined);
  };
  const status = [isOwned ? "Đã sở hữu" : shopping ? null : "Chưa mở khóa", inUse ? "Đang trang bị" : null,
    pastEnd ? shopping ? "Hết hạn mở bán" : "Hết hạn sở hữu" : null].filter(Boolean).join(" · ");
  const success = mutation.data?.status;
  const syncFailed = sync.data === false || sync.isError || (sync.data == null && mutation.data?.synced === false);
  const notice = success === "bought" ? "Đã mua vật phẩm." : success === "owned" ? "Đã xác nhận bạn sở hữu vật phẩm."
    : success === "equipped" ? "Đã trang bị." : success === "unequipped" ? "Đã tháo trang bị."
    : success === "unowned" ? "Chưa ghi nhận giao dịch. Bạn có thể xác nhận mua lại." : success === "uncertain" ? "Chưa xác định được giao dịch. Kiểm tra lại trước khi mua." : null;
  const actionTitle = command === "reconcile" ? "Kiểm tra giao dịch" : command === "unequip" ? "Tháo trang bị"
    : command === "equip" ? bought ? "Trang bị ngay" : "Trang bị" : confirmed ? "Xác nhận mua" : "Mua";
  const dated = formatDateTime(item.available_until);
  const unlocked = formatDateTime(item.unlocked_at);
  return <SocialSheet title="Chi tiết vật phẩm" busy={mutation.isPending} onClose={onClose}>
    <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md }} keyboardShouldPersistTaps="handled">
      <View style={{ alignItems: "center", gap: spacing.sm }}>
        <CosmeticImage url={item.asset_url} size={96} />
        <Text accessibilityRole="header" style={{ ...typography.heading, color: colors.textPrimary, textAlign: "center" }}>{item.name}</Text>
        <Text style={{ ...typography.caption, color: colors.textMuted }}>{typeLabels[item.type]}{item.rarity ? ` · ${rarityLabels[item.rarity]}` : ""}</Text>
        {status !== "" && <Text style={{ ...typography.body, color: colors.primaryDark, textAlign: "center" }}>{status}</Text>}
      </View>
      {!!item.description && <Text style={{ ...typography.body, color: colors.textPrimary }}>{item.description}</Text>}
      {shopping && price != null && <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Text style={{ ...typography.heading, color: colors.accent }}>{coinFormat.format(price)} Xu</Text>
        {item.original_price != null && item.original_price > price && <Text style={{ color: colors.textMuted, textDecorationLine: "line-through" }}>{coinFormat.format(item.original_price)} Xu</Text>}
      </View>}
      {dated && <Text style={{ ...typography.body, color: colors.textMuted }}>{shopping ? "Mở bán đến" : "Hạn sở hữu"} · {dated}</Text>}
      {!shopping && item.acquire_method && <Text style={{ ...typography.body, color: colors.textMuted }}>Nguồn nhận · {acquisitionLabels[item.acquire_method]}{unlocked ? ` · ${unlocked}` : ""}</Text>}
      {command === "equip" && slot && <Feedback tone="info" message={`Sẽ thay ${slot.name} ở vị trí ${typeLabels[item.type].toLowerCase()}.`} />}
      {command === "buy" && balance != null && price != null && balance < price && <Feedback tone="info" message="Không đủ Xu để mua vật phẩm." />}
      {confirmed && <Feedback tone="info" message={`Mua ${item.name} với ${coinFormat.format(confirmPrice)} Xu?`} />}
      {mutation.isError && <Feedback tone="error" message={cosmeticIssue(mutation.error, write === "reconcile" ? "buy" : write)} />}
      {notice && <Feedback tone={success === "uncertain" || success === "unowned" ? "info" : "success"} message={notice} />}
      {syncFailed && <Feedback tone="info" message="Dữ liệu mới chưa tải đầy đủ." />}
      {command && <AppButton title={actionTitle} loading={mutation.isPending} disabled={!canSubmit || sync.isPending} onPress={() => {
        if (command === "buy" && !confirmed) setConfirmPrice(price);
        else run(command);
      }} />}
      {confirmed && <AppButton title="Hủy xác nhận" variant="ghost" onPress={() => setConfirmPrice(undefined)} />}
      {((!canChange && command !== "reconcile") || missingSlots || syncFailed) && !mutation.isPending &&
        <AppButton title="Tải lại dữ liệu" variant="secondary" loading={sync.isPending} onPress={() => {
          if (syncFailed) sync.mutate(write === "equip" || write === "unequip");
          else onRefresh();
        }} />}
    </ScrollView>
  </SocialSheet>;
}
