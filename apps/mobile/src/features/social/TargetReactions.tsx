import { haptics } from "@/utils/haptics";
import { useEffect, useRef, useState } from "react";
import { BackHandler, View } from "react-native";
import { useIsFocused } from "expo-router";
import { AppButton, Feedback } from "@/components/ui";
import { ApiError } from "@/api/client";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { recordReaction, useReactionState, useSocialOwner, useSocialWrite } from "./queries";
import { enqueue } from "@/offline/sync-queue";
import { useNetworkStore } from "@/store/network.store";
import { showToast } from "@/components/Toast";
import { socialError } from "./service";
import type { ReactionResponse, ReactionTarget, ReactionType } from "./model";

import { ReactionPicker, ReactionTotals, reactionOptions, reactionTone } from "./ReactionPicker";
import { useAppTheme } from "@/theme/useAppTheme";
import type { IconName } from "@/components/design";

export function useReactionControls(owner: string | null, target: ReactionTarget, initial: ReactionResponse, enabled: boolean, reactedByMe = false) {
  const response = useReactionState(owner, target);
  const { colors } = useAppTheme();
  const mutation = useSocialWrite();
  const [choosing, setChoosing] = useState(false);
  const lock = useRef(false);
  const active = useRef(enabled); active.current = enabled;
  useEffect(() => { active.current = enabled; if (!enabled) setChoosing(false); return () => { active.current = false; }; }, [enabled, owner, target.type, target.id]);
  useEffect(() => {
    if (!choosing || !enabled) return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => { setChoosing(false); return true; });
    return () => listener.remove();
  }, [choosing, enabled]);

  const offline = useNetworkStore(state => state.online) === false;
  const current = () => active.current && owner != null && owner === questionBankScope();
  const selected = response?.my_reaction !== undefined ? response.my_reaction : initial.my_reaction;
  const option = reactionOptions.find(item => item.value === selected);
  function choose(value: ReactionType) {
    if (!current() || lock.current || mutation.isPending) return;
    lock.current = true;
    setChoosing(false);
    haptics.pop();
    // Offline, a post reaction is shown at once and queued as the wanted final state (the server toggles).
    if (offline && target.type === "POST" && selected !== undefined) {
      const desired = value === selected ? null : value;
      const counts = { ...(response?.reaction_counts ?? initial.reaction_counts ?? {}) } as Record<string, number>;
      if (selected) counts[selected] = Math.max(0, (counts[selected] ?? 0) - 1);
      if (desired) counts[desired] = (counts[desired] ?? 0) + 1;
      const total = Math.max(0, (response?.total_count ?? initial.total_count ?? 0) + (desired ? 1 : 0) - (selected ? 1 : 0));
      recordReaction(owner!, target, { my_reaction: desired, total_count: total, reaction_counts: counts });
      enqueue({ kind: "reaction", target, desired });
      showToast("Đã lưu cảm xúc · sẽ đồng bộ khi có mạng", "info");
      lock.current = false; return;
    }
    mutation.mutate({ owner: owner!, action: { kind: "reaction", target, reaction: value } }, { onSettled: () => { lock.current = false; } });
  }
  const error = mutation.variables?.owner === owner ? mutation.error : null;
  return {
    selected, label: option?.label ?? (selected === undefined && reactedByMe ? "Cảm xúc" : "Thích"), icon: (option?.icon ?? "like") as IconName, tint: option ? reactionTone(option.value, colors) : undefined,
    total: response?.total_count ?? initial.total_count, counts: response?.reaction_counts ?? initial.reaction_counts,
    pending: mutation.isPending, close: () => setChoosing(false),
    togglePicker: () => { if (current()) setChoosing(value => !value); },
    toggle: () => { if (selected === undefined && reactedByMe) { if (current()) setChoosing(true); } else choose(selected ?? "LIKE"); },
    picker: choosing && enabled ? <ReactionPicker selected={selected} pending={mutation.isPending} onSelect={choose} /> : undefined,
    error: error instanceof ApiError && error.status === 400 ? "Cảm xúc hoặc đối tượng không hợp lệ."
      : error instanceof ApiError && error.status === 401 ? "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại."
      : error instanceof ApiError && error.status === 404 ? "Đối tượng tương tác không còn tồn tại."
      : error ? socialError(error) : null,
  };
}

export function TargetReactions({ target, initial }: { target: ReactionTarget; initial?: ReactionResponse }) {
  const owner = useSocialOwner();
  const focused = useIsFocused();
  const enabled = focused && !!owner && Number.isSafeInteger(target.id) && target.id > 0;
  const reaction = useReactionControls(owner, target, initial ?? {}, enabled);
  return <View style={{ gap: 4 }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
      <AppButton compact iconOnly icon={reaction.icon} tint={reaction.tint} title={reaction.label}
        accessibilityLabel={"Cảm xúc: " + reaction.label + ". Chạm để thả hoặc gỡ; giữ để chọn loại"}
        selected={!!reaction.selected} variant="ghost"
        disabled={!enabled || reaction.pending} loading={reaction.pending}
        onPress={reaction.toggle} onLongPress={reaction.togglePicker} />
      <ReactionTotals total={reaction.total} counts={reaction.counts} />
    </View>
    {reaction.picker}
    <Feedback tone="error" message={reaction.error} />
  </View>;
}
